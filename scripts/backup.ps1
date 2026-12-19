[CmdletBinding()]
param(
  [string]$ComposeFile = (Join-Path $PSScriptRoot '..\compose.yaml'),
  [string]$BackupDirectory = (Join-Path $PSScriptRoot '..\.data\backups'),
  [ValidateRange(1, 3650)]
  [int]$KeepCount = 30
)

$ErrorActionPreference = 'Stop'
$compose = [System.IO.Path]::GetFullPath($ComposeFile)
$destination = [System.IO.Path]::GetFullPath($BackupDirectory)
New-Item -ItemType Directory -Path $destination -Force | Out-Null

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$baseName = "foodcurt-$stamp"
$dumpName = "$baseName.dump"
$mediaName = "$baseName.media.tgz"
$tempDump = "/tmp/$dumpName"
$tempMedia = "/tmp/$mediaName"
$logPath = Join-Path $destination 'backup.log'

function Write-BackupLog([string]$Message) {
  $line = "$(Get-Date -Format o) $Message"
  Add-Content -LiteralPath $logPath -Value $line -Encoding UTF8
  Write-Host $line
}

function Invoke-DockerCompose([string[]]$Arguments) {
  & docker compose -f $compose @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "docker compose failed: $($Arguments -join ' ')"
  }
}

$pgContainer = ((& docker compose -f $compose ps -q postgres) | Out-String).Trim()
if (-not $pgContainer) { throw 'PostgreSQL container is not running.' }
$appContainer = ((& docker compose -f $compose ps -q app) | Out-String).Trim()
if (-not $appContainer) { throw 'App container is not running.' }

$dumpPath = Join-Path $destination $dumpName
$mediaPath = Join-Path $destination $mediaName

try {
  Write-BackupLog "backup started: $baseName"

  Invoke-DockerCompose @('exec', '-T', 'postgres', 'sh', '-c', "pg_dump -Fc -U nexora -d nexora -f '$tempDump'")
  Invoke-DockerCompose @('exec', '-T', 'postgres', 'pg_restore', '-l', $tempDump) | Out-Null
  & docker cp "${pgContainer}:$tempDump" $dumpPath
  if ($LASTEXITCODE -ne 0) { throw 'copying database dump failed.' }
  $dumpHash = (Get-FileHash -LiteralPath $dumpPath -Algorithm SHA256).Hash
  [System.IO.File]::WriteAllText("$dumpPath.sha256", "$dumpHash  $dumpName`n")

  Invoke-DockerCompose @('exec', '-T', 'app', 'sh', '-c', "tar czf '$tempMedia' -C /app/.data/media .")
  & docker cp "${appContainer}:$tempMedia" $mediaPath
  if ($LASTEXITCODE -ne 0) { throw 'copying media archive failed.' }
  $mediaHash = (Get-FileHash -LiteralPath $mediaPath -Algorithm SHA256).Hash
  [System.IO.File]::WriteAllText("$mediaPath.sha256", "$mediaHash  $mediaName`n")

  $oldDumps = Get-ChildItem -LiteralPath $destination -Filter 'foodcurt-*.dump' -File |
    Sort-Object Name -Descending |
    Select-Object -Skip $KeepCount
  foreach ($old in $oldDumps) {
    $prefix = $old.Name.Substring(0, $old.Name.Length - '.dump'.Length)
    Get-ChildItem -LiteralPath $destination -Filter "$prefix*" -File |
      Remove-Item -Force
  }

  Write-BackupLog "backup completed: $dumpName"
} catch {
  Write-BackupLog "backup failed: $($_.Exception.Message)"
  if (Test-Path -LiteralPath $dumpPath) { Remove-Item -LiteralPath $dumpPath -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath "$dumpPath.sha256") { Remove-Item -LiteralPath "$dumpPath.sha256" -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath $mediaPath) { Remove-Item -LiteralPath $mediaPath -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath "$mediaPath.sha256") { Remove-Item -LiteralPath "$mediaPath.sha256" -Force -ErrorAction SilentlyContinue }
  throw
} finally {
  try { Invoke-DockerCompose @('exec', '-T', 'postgres', 'rm', '-f', $tempDump) | Out-Null } catch {}
  try { Invoke-DockerCompose @('exec', '-T', 'app', 'rm', '-f', $tempMedia) | Out-Null } catch {}
}
