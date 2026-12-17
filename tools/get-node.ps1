# get-node.ps1 - fetch a private copy of Node.js into .runtime\node (used by "Play (Windows).bat"
# when no Node.js is installed). Nothing is installed system-wide; the download is checked
# against the checksums nodejs.org publishes.
param([string]$Line = "22")
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$arch = if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "arm64" } else { "x64" }
$base = "https://nodejs.org/dist/latest-v$Line.x"
$root = Join-Path (Split-Path -Parent $PSScriptRoot) ".runtime"
New-Item -ItemType Directory -Force -Path $root | Out-Null

$sumsFile = Join-Path $root "SHASUMS256.txt"
Invoke-WebRequest -UseBasicParsing "$base/SHASUMS256.txt" -OutFile $sumsFile
$line = Get-Content $sumsFile | Where-Object { $_ -match "\s+node-v[\d.]+-win-$arch\.zip$" } | Select-Object -First 1
if (-not $line) { throw "No Node.js build found for win-$arch" }
$parts = $line.Trim() -split "\s+"
$want = $parts[0].ToLower()
$file = $parts[1]

$zip = Join-Path $root $file
Invoke-WebRequest -UseBasicParsing "$base/$file" -OutFile $zip
$got = (Get-FileHash -Algorithm SHA256 $zip).Hash.ToLower()
if ($got -ne $want) {
  Remove-Item $zip
  throw "The Node.js download is damaged (checksum mismatch)"
}

$unpack = Join-Path $root "unpack"
if (Test-Path $unpack) { Remove-Item -Recurse -Force $unpack }
Expand-Archive -Path $zip -DestinationPath $unpack
$node = Join-Path $root "node"
if (Test-Path $node) { Remove-Item -Recurse -Force $node }
Move-Item (Join-Path $unpack ($file -replace "\.zip$", "")) $node
Remove-Item -Recurse -Force $unpack
Remove-Item $zip, $sumsFile
