#requires -Version 5.1
[CmdletBinding()]
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$root = 'F:\Nexora foodcurt'
$version = 'settings-report-accordion-v1'
$baseCommit = '53d96c0'
$target = 'app/settings/page.tsx'
$prefix = '.foodcurt-report-accordion-v1-backup-'
$dependencies = @('server/health.ts', 'domain/health.ts', 'app/api/health/route.ts', 'components/health/ReportDesk.tsx', 'components/health/shared.tsx', 'components/health/health.module.css')

function SafeItem([string]$Path, [bool]$Directory) {
    $item = Get-Item -LiteralPath $Path -Force -ErrorAction Stop
    if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $item.PSIsContainer -ne $Directory) { throw "Unsupported file, directory, or link: $Path" }
}
function SafeFile([string]$Base, [string]$Relative) {
    SafeItem $Base $true
    $parts = $Relative.Split('/')
    $path = $Base
    for ($i = 0; $i -lt $parts.Length; $i++) {
        $part = $parts[$i]
        if ($part -notmatch '^[A-Za-z0-9_-][A-Za-z0-9_.-]*$' -or $part.EndsWith('.') -or $part -match '^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)') { throw "Unsafe relative path: $Relative" }
        $path = [IO.Path]::Combine($path, $part)
        SafeItem $path ($i -lt $parts.Length - 1)
    }
    return $path
}
function Digest([byte[]]$Bytes) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($Bytes)).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
}
function RawHash([string]$Path) { return (Digest ([IO.File]::ReadAllBytes($Path))) }
function TextHash([string]$Path) {
    $text = [IO.File]::ReadAllText($Path).Replace("`r`n", "`n")
    return (Digest ([Text.Encoding]::UTF8.GetBytes($text)))
}
function ReplaceFrom([string]$Source, [string]$ExpectedSource, [string]$ExpectedCurrent, [string]$BackupDir) {
    SafeItem $BackupDir $true
    $stage = Join-Path $BackupDir ('stage-' + [Guid]::NewGuid().ToString('N') + '.tmp')
    try {
        [IO.File]::Copy($Source, $stage, $false)
        if ((RawHash $stage) -ne $ExpectedSource) { throw 'Staged file checksum mismatch.' }
        $dest = SafeFile $root $target
        if ((RawHash $dest) -ne $ExpectedCurrent) { throw "File changed before replacement: $target" }
        [IO.File]::Replace($stage, $dest, [NullString]::Value)
        if ((RawHash (SafeFile $root $target)) -ne $ExpectedSource) { throw "Verification after replacement failed: $target" }
    } finally {
        if (Test-Path -LiteralPath $stage -PathType Leaf) { Remove-Item -LiteralPath $stage -Force }
    }
}

SafeItem ([IO.Path]::GetPathRoot($root)) $true
SafeItem $root $true
$project = Get-Content -LiteralPath (SafeFile $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($project.name -cne 'nexora-foodhall') { throw "Not the FoodCurt project: $root" }
$null = SafeFile $root 'scripts/local.mjs'
$dest = SafeFile $root $target
if ($Undo) {
    if ([IO.Path]::GetDirectoryName($PSScriptRoot) -ne $root -or [IO.Path]::GetFileName($PSScriptRoot) -notmatch '^\.foodcurt-report-accordion-v1-backup-[a-f0-9]{32}$') { throw 'Run Undo.ps1 -Undo from the backup directory printed by the installer.' }
    $record = Get-Content -LiteralPath (SafeFile $PSScriptRoot 'undo.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($record.version -cne $version -or $record.target -cne $target -or $record.beforeRaw -cnotmatch '^[a-f0-9]{64}$' -or $record.afterRaw -cnotmatch '^[a-f0-9]{64}$') { throw 'Invalid undo record.' }
    $saved = SafeFile $PSScriptRoot 'page.tsx.original'
    if ((RawHash $saved) -ne $record.beforeRaw) { throw "Backup checksum mismatch: $saved" }
    $current = RawHash $dest
    if ($current -eq $record.beforeRaw) { Write-Host 'Already restored. No changes.'; return }
    if ($current -ne $record.afterRaw) { throw "File changed since installation; undo stopped: $target" }
    ReplaceFrom $saved $record.beforeRaw $record.afterRaw $PSScriptRoot
    Write-Host 'Undo complete. No service or database changes.'
    return
}

$manifest = Get-Content -LiteralPath (SafeFile $PSScriptRoot 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($manifest.version -cne $version -or $manifest.base -cne $baseCommit -or $manifest.requires -cne 'hygiene-reports-v1' -or @($manifest.files).Count -ne 1 -or @($manifest.dependencies).Count -ne $dependencies.Count) { throw 'Unexpected package metadata.' }
$file = @($manifest.files)[0]
if ($file.rel -cne $target -or $file.before -cnotmatch '^[a-f0-9]{64}$' -or $file.after -cnotmatch '^[a-f0-9]{64}$' -or $file.sha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Unexpected package target or checksum.' }
$source = SafeFile $PSScriptRoot ('payload/' + $target)
$installer = SafeFile $PSScriptRoot 'Install.ps1'
if ((RawHash $source) -ne $file.sha256 -or (TextHash $source) -ne $file.after) { throw "Package checksum mismatch: $target" }
foreach ($rel in $dependencies) {
    $entry = @($manifest.dependencies | Where-Object { $_.rel -ceq $rel })
    if ($entry.Count -ne 1) { throw "Invalid prerequisite entry: $rel" }
    try { $path = SafeFile $root $rel }
    catch { throw "Prerequisite HygieneReports v1 missing or unsafe: $rel. $($_.Exception.Message)" }
    if ((TextHash $path) -notin @($entry[0].hashes)) { throw "Prerequisite version is not recognized: $rel. No files changed." }
}
$beforeRaw = RawHash $dest
$beforeText = TextHash $dest
if ((RawHash $dest) -ne $beforeRaw) { throw "File changed during preflight: $target" }
if ($beforeText -eq $file.after) { Write-Host 'Already installed. No changes.'; return }
if ($beforeText -ne $file.before) { throw "Local baseline differs: $target. No files changed." }

$backup = Join-Path $root ($prefix + [Guid]::NewGuid().ToString('N'))
$null = New-Item -Path $backup -ItemType Directory -ErrorAction Stop
SafeItem $backup $true
$saved = Join-Path $backup 'page.tsx.original'
$undoScript = Join-Path $backup 'Undo.ps1'
[IO.File]::Copy($dest, $saved, $false)
if ((RawHash $saved) -ne $beforeRaw) { throw "Backup checksum mismatch. Project file not replaced. Backup directory: $backup" }
[IO.File]::Copy($installer, $undoScript, $false)
@{version=$version; target=$target; beforeRaw=$beforeRaw; afterRaw=$file.sha256} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $backup 'undo.json') -Encoding UTF8
try {
    ReplaceFrom $source $file.sha256 $beforeRaw $backup
} catch {
    $failure = $_.Exception.Message
    try {
        $actual = RawHash (SafeFile $root $target)
        if ($actual -eq $file.sha256) { ReplaceFrom $saved $beforeRaw $file.sha256 $backup }
        elseif ($actual -ne $beforeRaw) { throw 'Destination changed unexpectedly; it was not overwritten during recovery.' }
    } catch {
        throw "Install failed: $failure. Recovery: $($_.Exception.Message) Inspect '$dest' and backup '$saved'."
    }
    throw "Install failed: $failure. The original project file is intact or was restored. Backup: $backup"
}
Write-Host "Install complete. Backup: $backup"
Write-Host "Undo: & '$undoScript' -Undo"
Write-Host 'No site, worker, database, or firewall operations were performed.'
