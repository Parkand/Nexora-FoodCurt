[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$DumpPath,
  [string]$TargetDatabase = ("foodcurt_restore_" + (Get-Date -Format 'yyyyMMdd_HHmmss')),
  [string]$ComposeFile = (Join-Path $PSScriptRoot '..\compose.yaml'),
  [switch]$DropAfter
)

$ErrorActionPreference = 'Stop'
$compose = [System.IO.Path]::GetFullPath($ComposeFile)
$dumpFile = [System.IO.Path]::GetFullPath($DumpPath)
if (-not (Test-Path -LiteralPath $dumpFile -PathType Leaf)) {
  throw "Dump file not found: $dumpFile"
}
if ($TargetDatabase -notmatch '^[a-z][a-z0-9_]{2,50}$') {
  throw 'TargetDatabase must be lowercase letters, digits, and underscores only.'
}
if ($TargetDatabase -in @('nexora', 'postgres', 'template0', 'template1')) {
  throw 'Refusing to restore into an existing system database.'
}

function Invoke-DockerCompose([string[]]$Arguments) {
  & docker compose -f $compose @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "docker compose failed: $($Arguments -join ' ')"
  }
}

$pgContainer = ((& docker compose -f $compose ps -q postgres) | Out-String).Trim()
if (-not $pgContainer) { throw 'PostgreSQL container is not running.' }

$tempDump = "/tmp/foodcurt-restore-$PID-$([System.IO.Path]::GetFileName($dumpFile))"
$created = $false
$succeeded = $false

try {
  & docker cp $dumpFile "${pgContainer}:$tempDump"
  if ($LASTEXITCODE -ne 0) { throw 'copying dump into PostgreSQL container failed.' }

  Invoke-DockerCompose @('exec', '-T', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'nexora', '-d', 'postgres', '-c', "CREATE DATABASE `"$TargetDatabase`"")
  $created = $true

  Invoke-DockerCompose @('exec', '-T', 'postgres', 'pg_restore', '--exit-on-error', '-U', 'nexora', '-d', $TargetDatabase, $tempDump)
  $counts = (& docker compose -f $compose exec -T postgres psql -U nexora -d $TargetDatabase -Atc "SELECT 'accounts='||count(*) FROM accounts UNION ALL SELECT 'orders='||count(*) FROM orders UNION ALL SELECT 'stalls='||count(*) FROM stalls")
  if ($LASTEXITCODE -ne 0) { throw 'verification query failed.' }
  $succeeded = $true
  Write-Host "Restored to database: $TargetDatabase"
  $counts | ForEach-Object { Write-Host $_ }
  if (-not $DropAfter) {
    Write-Host "Database kept for inspection. Drop it manually or rerun with -DropAfter on a fresh target."
  }
} finally {
  try { Invoke-DockerCompose @('exec', '-T', 'postgres', 'rm', '-f', $tempDump) | Out-Null } catch {}
  if ($created -and ($DropAfter -or -not $succeeded)) {
    try {
      Invoke-DockerCompose @('exec', '-T', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'nexora', '-d', 'postgres', '-c', "DROP DATABASE IF EXISTS `"$TargetDatabase`" WITH (FORCE)") | Out-Null
    } catch {
      Write-Warning "Could not drop temporary restore database $TargetDatabase."
    }
  }
}
