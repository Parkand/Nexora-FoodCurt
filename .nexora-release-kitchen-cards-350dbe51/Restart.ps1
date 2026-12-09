[CmdletBinding()]
param([switch]$External)
$ErrorActionPreference = 'Stop'
$root = 'F:\Nexora foodcurt'
if (-not (Test-Path -LiteralPath (Join-Path $root 'package.json') -PathType Leaf)) {
    throw "Project not found: $root"
}
$npm = Get-Command npm.cmd -CommandType Application -ErrorAction Stop
Push-Location -LiteralPath $root
try {
    if ($External) { & $npm.Source run dev:external -- --hostname 127.0.0.1 }
    else { & $npm.Source run dev }
    if ($LASTEXITCODE -ne 0) { throw "npm exited with code $LASTEXITCODE" }
} finally {
    Pop-Location
}
