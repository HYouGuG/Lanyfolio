param([switch]$Offline, [string]$OutputDirectory = 'dist')
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$tools = Join-Path $PSScriptRoot '.build'
$localCargo = Join-Path $tools 'cargo\bin\cargo.exe'
if ((Test-Path -LiteralPath "$tools\portable\bin\cargo.exe") -and (Test-Path -LiteralPath "$tools\portable\bin\dlltool.exe")) {
    $env:CARGO_HOME = "$tools\cargo"
    $env:PATH = "$tools\portable\bin;$env:PATH"
    $env:CARGO_TARGET_DIR = "$tools\target"
    $env:RUSTFLAGS = '-C linker=rust-lld.exe -C linker-flavor=ld.lld -C link-self-contained=yes -C dlltool=dlltool.exe'
} elseif ((Test-Path -LiteralPath $localCargo) -and (Test-Path -LiteralPath "$tools\rustup")) {
    $env:CARGO_HOME = "$tools\cargo"
    $env:RUSTUP_HOME = "$tools\rustup"
    $env:PATH = "$tools\cargo\bin;$env:PATH"
    $llvm = Get-ChildItem -LiteralPath $tools -Directory -Filter 'llvm-mingw-*' | Select-Object -First 1
    if ($llvm) {
        $env:PATH = "$($llvm.FullName)\bin;$env:PATH"
        $env:RUSTFLAGS = '-C linker=rust-lld.exe -C linker-flavor=ld.lld -C link-self-contained=yes'
    }
}
$hostTriple = (rustc -vV | Select-String -Pattern '^host: ').Line.Substring(6)
if ($hostTriple -notin 'x86_64-pc-windows-gnu','x86_64-pc-windows-msvc') { throw 'Choose an x64 Windows Rust toolchain.' }
$flags = @('--locked')
if ($Offline) { $flags += '--offline' }
# Avoid embedding a developer's profile and checkout paths in panic messages.
$localToolchain = $env:CARGO_HOME -eq "$tools\cargo"
$rustArgs = @()
if ($env:CARGO_ENCODED_RUSTFLAGS) { $rustArgs = @($env:CARGO_ENCODED_RUSTFLAGS.Split([char]31)) }
elseif ($env:RUSTFLAGS) { $rustArgs = @($env:RUSTFLAGS -split ' ' | Where-Object { $_ }) }
$rustArgs += "--remap-path-prefix=$PSScriptRoot=/lanyfolio"
if ($env:USERPROFILE -and !$localToolchain) {
    $rustArgs += "--remap-path-prefix=$env:USERPROFILE=/build-user"
}
$env:CARGO_ENCODED_RUSTFLAGS = $rustArgs -join [char]31
cargo build --release @flags
if ($LASTEXITCODE -ne 0) { throw 'Rust build failed' }
$meta = cargo metadata --format-version 1 --filter-platform $hostTriple @flags | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw 'Unable to get Cargo metadata' }
$version = ($meta.packages | Where-Object name -eq 'lanyfolio').version
$manifest = Get-Content -LiteralPath 'extension/manifest.json' -Raw -Encoding UTF8 | ConvertFrom-Json
if ($manifest.version -ne $version -or $manifest.version_name -ne $version) {throw 'Extension version mismatch'}
$dist = Join-Path $PSScriptRoot $OutputDirectory
$dir = Join-Path $dist '览页'
$extension = Join-Path $dir 'extension'
New-Item -ItemType Directory -Force -Path $extension | Out-Null
Copy-Item -LiteralPath (Join-Path $meta.target_directory 'release\lanyfolio.exe') -Destination "$dir\览页.exe" -Force
$docs = @('使用说明.txt','更新日志.txt','LICENSE')
$files = @('览页.exe','THIRD_PARTY.txt') + $docs
foreach ($doc in $docs) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $doc) -Destination $dir -Force
}
foreach ($doc in @('guide.en.txt','changes.en.txt')) {
    Copy-Item -LiteralPath "$PSScriptRoot/docs/$doc" -Destination $dir -Force
    $files += $doc
}
foreach ($locale in @('zh_CN','en')) {
    New-Item -ItemType Directory -Force -Path "$extension/_locales/$locale" | Out-Null
}
foreach ($asset in @('manifest.json','popup.js','popup.html','icon16.png','icon32.png','icon48.png','icon128.png','_locales/zh_CN/messages.json','_locales/en/messages.json')) {
    Copy-Item -LiteralPath "$PSScriptRoot\extension\$asset" -Destination "$extension/$asset" -Force
    $files += "extension/$asset"
}
if ($hostTriple.EndsWith('gnu')) {
    $files += "WebView2Loader.dll"
    $wv = $meta.packages | Where-Object name -eq 'webview2-com-sys' | Select-Object -First 1
    $dll = Join-Path (Split-Path -Parent $wv.manifest_path) 'x64\WebView2Loader.dll'
    Copy-Item -LiteralPath $dll -Destination $dir -Force
}
$notices = [System.Text.StringBuilder]::new()
[void]$notices.AppendLine('Lanyfolio - third-party software notices')
[void]$notices.AppendLine('Microsoft Edge WebView2 Loader - Microsoft Corporation')
[void]$notices.AppendLine('https://www.nuget.org/packages/Microsoft.Web.WebView2/')
$seen = @{}
foreach ($p in $meta.packages) {
    if ($p.name -eq 'lanyfolio') {continue}
    [void]$notices.AppendLine("`n--- $($p.name) $($p.version) | $($p.license) | https://crates.io/crates/$($p.name)/$($p.version)")
    $folder = Split-Path -Parent $p.manifest_path
    foreach ($doc in (Get-ChildItem -LiteralPath $folder -File | Where-Object { $_.Name -match '^(LICENSE|LICENCE|COPYING|NOTICE)' })) {
        $hash = (Get-FileHash -LiteralPath $doc.FullName).Hash
        if (!$seen[$hash]) {
            $seen[$hash] = $p.name
            [void]$notices.AppendLine([System.IO.File]::ReadAllText($doc.FullName))
        } else {
            [void]$notices.AppendLine("$($doc.Name) as included for $($seen[$hash])")
        }
    }
}
[System.IO.File]::WriteAllText("$dir\THIRD_PARTY.txt", $notices.ToString())
# Never archive arbitrary files from an existing installation or profile.
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$stream = [IO.File]::Create("$dist\Lanyfolio-Windows-x64.zip")
try {
    $zip = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create,$true,[Text.Encoding]::UTF8)
    try {
        foreach ($entry in $files) {
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $dir $entry),"览页/$entry")
        }
    } finally { $zip.Dispose() }
} finally { $stream.Dispose() }
Get-ChildItem -LiteralPath $dist
