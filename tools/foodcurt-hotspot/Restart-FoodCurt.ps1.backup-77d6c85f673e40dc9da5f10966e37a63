[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = 'F:\Nexora foodcurt'
if (-not (Test-Path -LiteralPath (Join-Path $root 'scripts\local.mjs') -PathType Leaf)) { throw "Project launcher not found: $root" }
$pgPort = if ($env:LOCAL_PG_PORT) { [int]$env:LOCAL_PG_PORT } else { 55439 }
$busy = @(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object { $_.LocalPort -in @(3000, $pgPort) })
if ($busy.Count) {
    $busy | Format-Table LocalAddress, LocalPort, OwningProcess -AutoSize | Out-Host
    throw 'A web or local database port is occupied. Stop only the known old launcher with Ctrl+C in its original window; do not kill unknown processes.'
}
Write-Host "Project: $root"
Write-Warning 'npm run dev may start local PostgreSQL, run migrations and seed, and start the worker.'
if ((Read-Host 'Verify this is your approved local test environment. Type RESTART to authorize these effects') -cne 'RESTART') { Write-Host 'Cancelled.'; return }
$npm = (Get-Command npm.cmd -CommandType Application | Select-Object -First 1).Source
Push-Location -LiteralPath $root
try {
    & $npm run dev
    if ($LASTEXITCODE -ne 0) { throw "npm run dev exited with code $LASTEXITCODE" }
} finally {
    Pop-Location
}
