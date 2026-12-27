# Run with PowerShell 7. Never pack a working browser profile or user library.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$ext = Join-Path $root 'extension'
$manifest = Get-Content -LiteralPath "$ext/manifest.json" -Raw -Encoding utf8 | ConvertFrom-Json
if ($manifest.manifest_version -ne 3 -or $manifest.version -notmatch '^[0-9]+(\.[0-9]+){2}$' -or
    $manifest.version_name -ne $manifest.version -or !$manifest.key) {
    throw 'Expected a versioned local MV3 manifest with its development key'
}
if (($manifest.permissions -join ',') -ne 'activeTab,nativeMessaging' -or
    $manifest.host_permissions -or $manifest.optional_permissions -or $manifest.optional_host_permissions) {
    throw 'Review permissions and privacy disclosures before packaging'
}
# The two stores sign their own builds. Do not change the key used by the bundled unpacked build.
$manifest.PSObject.Properties.Remove('key')
# Partner Center infers en-US for literal manifest strings, even if they are Chinese.
$messages = [ordered]@{
    extensionName = @{ message = $manifest.name }
    extensionDescription = @{ message = '配合 Windows 版览页 Lanyfolio，将当前网页保存到本地书签库，或从常用分组打开网页。需安装桌面端并开启浏览器接入。' }
}
$manifest | Add-Member -NotePropertyName default_locale -NotePropertyValue 'zh_CN'
$manifest.name = '__MSG_extensionName__'
$manifest.description = '__MSG_extensionDescription__'
$manifest.action.default_title = $manifest.name
$localePath = "_locales/$($manifest.default_locale)/messages.json"
$folder = Join-Path $root "dist/store/v$($manifest.version)"
$null = New-Item -ItemType Directory -Force -Path $folder
$name = "Lanyfolio-Extension-v$($manifest.version).zip"
$file = Join-Path $folder $name
$inputs = [ordered]@{
    'manifest.json' = $null
    $localePath = $null
    'popup.html' = "$ext/popup.html"
    'popup.js' = "$ext/popup.js"
    'icon16.png' = "$ext/icon16.png"
    'icon32.png' = "$ext/icon32.png"
    'icon48.png' = "$ext/icon48.png"
    'icon128.png' = "$ext/icon128.png"
    'LICENSE' = "$root/LICENSE"
    'PRIVACY.md' = "$root/PRIVACY.md"
}
$tmp = "$file.part"
$stream = [IO.File]::Create($tmp)
try {
    $zip = [IO.Compression.ZipArchive]::new($stream, 'Create', $true)
    try {
        foreach ($key in $inputs.Keys) {
            $entry = $zip.CreateEntry($key)
            $entry.LastWriteTime = [DateTimeOffset]::Parse('2000-01-01T00:00:00Z')
            $data = if ($key -eq 'manifest.json') {
                [Text.Encoding]::UTF8.GetBytes(($manifest | ConvertTo-Json -Depth 10).Replace("`r`n","`n"))
            } elseif ($key -eq $localePath) {
                [Text.Encoding]::UTF8.GetBytes(($messages | ConvertTo-Json -Depth 5).Replace("`r`n","`n"))
            } else {
                [IO.File]::ReadAllBytes($inputs[$key])
            }
            $dest = $entry.Open()
            try { $dest.Write([byte[]]$data,0,$data.Length) } finally { $dest.Dispose() }
        }
    } finally { $zip.Dispose() }
} finally { $stream.Dispose() }
$check = [IO.Compression.ZipFile]::OpenRead($tmp)
try {
    if ($check.Entries.Count -ne $inputs.Count) { throw 'Package incomplete' }
    foreach ($key in $inputs.Keys) {
        if (!$check.GetEntry($key).Length) { throw "Missing asset $key" }
    }
    $reader = [IO.StreamReader]::new($check.GetEntry('manifest.json').Open())
    try { $packed = $reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
    if ($packed.key -or $packed.version -ne $manifest.version -or !$check.GetEntry($packed.action.default_popup)) {
        throw 'Incorrect store manifest'
    }
    $reader = [IO.StreamReader]::new($check.GetEntry("_locales/$($packed.default_locale)/messages.json").Open())
    try { $locale = $reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
    foreach ($field in @($packed.name, $packed.description, $packed.action.default_title)) {
        if ($field -cnotmatch '^__MSG_([A-Za-z0-9_]+)__$' -or !$locale.($Matches[1]).message) {
            throw "Invalid localized field: $field"
        }
    }
    foreach ($icon in @($packed.icons, $packed.action.default_icon)) {
        foreach ($item in $icon.PSObject.Properties) {
            if (!$check.GetEntry($item.Value)) { throw "Missing icon $($item.Value)" }
        }
    }
} finally { $check.Dispose() }
[IO.File]::Move($tmp,$file,$true)
$hash = (Get-FileHash -LiteralPath $file).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$file.sha256","$hash  $name`n")
Write-Output $file
