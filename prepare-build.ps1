# Optional isolated Windows GNU tools for building without Visual Studio.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$tools = Join-Path $PSScriptRoot '.build'
New-Item -Path $tools -ItemType Directory -Force | Out-Null
$env:CARGO_HOME = "$tools\cargo"
$env:RUSTUP_HOME = "$tools\rustup"
function Get-VerifiedBuildTool([string]$Uri, [string]$Path, [string]$Digest) {
    if (!(Test-Path -LiteralPath $Path)) {
        curl.exe -fsSL --retry 3 -o $Path $Uri
        if ($LASTEXITCODE -ne 0) {throw "Download failed: $Uri"}
    }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash -ne $Digest) {
        throw "SHA256 verification failed: $Path"
    }
}
if (!(Test-Path -LiteralPath "$tools\cargo\bin\rustup.exe")) {
    Get-VerifiedBuildTool 'https://static.rust-lang.org/rustup/archive/1.29.4/x86_64-pc-windows-msvc/rustup-init.exe' "$tools\rustup-init.exe" '0DC87B5146CAE6CC2F7DD73BA0C44D5937CDBB50B3937D6A5BB3B9A8F303876B'
    & "$tools\rustup-init.exe" -y --no-modify-path --profile minimal --default-host x86_64-pc-windows-gnu --default-toolchain 1.101.0 --component rustfmt,clippy
    if ($LASTEXITCODE -ne 0) {throw 'Rust installation failed.'}
}
if (!(Test-Path -LiteralPath "$tools\llvm-mingw-20261215-ucrt-x86_64\bin\dlltool.exe")) {
    Get-VerifiedBuildTool 'https://github.com/mstorsjo/llvm-mingw/releases/download/20261215/llvm-mingw-20261215-ucrt-x86_64.zip' "$tools\llvm.zip" '3A8A99A53BA23F48E8F9C41214E3170A97AEB1B0B7D9DD2EB4E2C514669A2797'
    tar.exe -xf "$tools\llvm.zip" -C $tools
    if ($LASTEXITCODE -ne 0) {throw 'LLVM-MinGW extraction failed.'}
}
$env:PATH = "$tools\cargo\bin;$tools\llvm-mingw-20261215-ucrt-x86_64\bin;$env:PATH"
$env:RUSTFLAGS = '-C linker=rust-lld.exe -C linker-flavor=ld.lld -C link-self-contained=yes'
cargo -V
rustc -V
