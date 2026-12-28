# Run with PowerShell 7. Never pack a working browser profile or user library.
param([string]$OutputDirectory = 'dist/store')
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
# Both the unpacked and store builds use the same localized manifest.
if ($manifest.default_locale -ne 'zh_CN') { throw 'Missing default locale' }
$folder = Join-Path $root "$OutputDirectory/v$($manifest.version)"
$null = New-Item -ItemType Directory -Force -Path $folder
$name = "Lanyfolio-Extension-v$($manifest.version).zip"
$file = Join-Path $folder $name
$inputs = [ordered]@{
    'manifest.json' = $null
    '_locales/zh_CN/messages.json' = "$ext/_locales/zh_CN/messages.json"
    '_locales/en/messages.json' = "$ext/_locales/en/messages.json"
    'popup.html' = "$ext/popup.html"
    'popup.js' = "$ext/popup.js"
    'icon16.png' = "$ext/icon16.png"
    'icon32.png' = "$ext/icon32.png"
    'icon48.png' = "$ext/icon48.png"
    'icon128.png' = "$ext/icon128.png"
    'LICENSE' = "$root/LICENSE"
    'PRIVACY.md' = "$root/PRIVACY.md"
    'PRIVACY.en.md' = "$root/PRIVACY.en.md"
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
    foreach ($lang in @('zh_CN','en')) {
        $reader = [IO.StreamReader]::new($check.GetEntry("_locales/$lang/messages.json").Open())
        try { $locale = $reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
        foreach ($field in @($packed.name, $packed.description, $packed.action.default_title)) {
            if ($field -cnotmatch '^__MSG_([A-Za-z0-9_]+)__$' -or !$locale.($Matches[1]).message) {
                throw "Invalid localized field for $lang - $field"
            }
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
