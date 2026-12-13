[CmdletBinding()]
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$root = 'F:\Nexora foodcurt'
$backupPrefix = '.foodcurt-office-image-attachments-v1-backup-'
function Safe([string]$Base, [string]$Relative, [switch]$Missing) {
    $baseItem = Get-Item -LiteralPath $Base -Force
    if (!$baseItem.PSIsContainer -or ($baseItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Unsafe directory: $Base" }
    $parts = $Relative.Split('/')
    $path = $Base
    for ($i = 0; $i -lt $parts.Length; $i++) {
        if ($parts[$i] -notmatch '^(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*|\[action\])$' -or $parts[$i].EndsWith('.') -or $parts[$i] -match '^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)') { throw "Unsafe path: $Relative" }
        $path = [IO.Path]::Combine($path, $parts[$i])
        $item = Get-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
        if (!$item) { if (!$Missing) { throw "Missing: $path" }; continue }
        if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or ($item.PSIsContainer -ne ($i -lt $parts.Length - 1))) { throw "Unsafe item: $path" }
    }
    return $path
}
function Hash([string]$Path) {
    $bytes = [Text.Encoding]::UTF8.GetBytes([IO.File]::ReadAllText($Path).Replace("`r`n", "`n"))
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
}
function SaveFile([string]$Source, [string]$Dest, [bool]$Overwrite) {
    $null = [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($Dest))
    [IO.File]::Copy($Source, $Dest, $Overwrite)
}
$project = Get-Content -LiteralPath (Safe $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($project.name -ne 'nexora-foodhall') { throw "Unexpected project: $root" }
$null = Safe $root 'scripts/local.mjs'
if ($Undo) {
    $parent = [IO.Path]::GetDirectoryName($PSScriptRoot)
    if ($parent -ne $root -or [IO.Path]::GetFileName($PSScriptRoot) -notmatch '^\.foodcurt-office-image-attachments-v1-backup-[0-9a-f]{32}$') { throw 'Run Undo from the backup directory printed by Install.' }
    $records = Get-Content -LiteralPath (Safe $PSScriptRoot 'Undo.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $restore = @()
    foreach ($r in $records) {
        $dest = Safe $root $r.rel -Missing
        if (!(Test-Path -LiteralPath $dest -PathType Leaf)) { if (!$r.original) { continue }; throw "Missing installed file; undo stopped: $($r.rel)" }
        $actual = Hash $dest
        if ($actual -eq $r.original) { continue }
        if ($actual -ne $r.after) { throw "Later edits detected; undo stopped: $($r.rel)" }
        $src = $null
        if ($r.original) {
            $src = Safe $PSScriptRoot ('originals/' + $r.rel)
            if ((Hash $src) -ne $r.original) { throw "Backup mismatch: $($r.rel)" }
        }
        $restore += [pscustomobject]@{ Source = $src; Dest = $dest }
    }
    foreach ($r in $restore) {
        if ($r.Source) { SaveFile $r.Source $r.Dest $true }
        else { Remove-Item -LiteralPath $r.Dest -Force }
    }
    Write-Host 'Undo complete. No database or service changes.'
    return
}
$manifest = Get-Content -LiteralPath (Safe $PSScriptRoot 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($manifest.version -ne 'office-image-attachments-v1') { throw 'Unexpected package version' }
$plan = @()
foreach ($r in $manifest.files) {
    $src = Safe $PSScriptRoot ('payload/' + $r.rel)
    $dest = Safe $root $r.rel -Missing
    if ((Hash $src) -ne $r.after) { throw "Corrupt payload: $($r.rel)" }
    $current = $null
    if (Test-Path -LiteralPath $dest -PathType Leaf) { $current = Hash $dest }
    if ($current -eq $r.after) { continue }
    if (($current -and $current -notin $r.before) -or (!$current -and $r.required)) { throw "Local baseline differs; no files changed: $($r.rel)" }
    $plan += [pscustomobject]@{ rel = $r.rel; Dest = $dest; Source = $src; original = $current; after = $r.after }
}
if (!$plan.Count) { Write-Host 'Already installed. No changes.'; return }
$backup = Join-Path $root ($backupPrefix + [Guid]::NewGuid().ToString('N'))
$null = New-Item -Path $backup -ItemType Directory
foreach ($r in $plan) {
    if ($r.original) {
        $copy = Safe $backup ('originals/' + $r.rel) -Missing
        SaveFile $r.Dest $copy $false
        if ((Hash $copy) -ne $r.original) { throw "File changed during backup; no project files changed: $($r.rel)" }
    }
}
$plan | Select-Object -Property @('rel', 'original', 'after') | ConvertTo-Json -Depth 3 | Set-Content -LiteralPath (Join-Path $backup 'Undo.json') -Encoding UTF8
SaveFile (Safe $PSScriptRoot 'Install.ps1') (Join-Path $backup 'Undo.ps1') $false
$started = @()
try {
    foreach ($r in $plan) {
        $null = Safe $root $r.rel -Missing
        if ($r.original -and (Hash $r.Dest) -ne $r.original) { throw "File changed during installation: $($r.rel)" }
        if (!$r.original -and (Test-Path -LiteralPath $r.Dest)) { throw "File appeared during installation: $($r.rel)" }
        $started += $r
        SaveFile $r.Source $r.Dest ([bool]$r.original)
        if ((Hash $r.Dest) -ne $r.after) { throw "Verification failed: $($r.rel)" }
    }
} catch {
    $failure = $_.Exception.Message
    foreach ($r in $started) {
        try {
            $null = Safe $root $r.rel -Missing
            if ($r.original) { SaveFile (Safe $backup ('originals/' + $r.rel)) $r.Dest $true }
            elseif (Test-Path -LiteralPath $r.Dest -PathType Leaf) { Remove-Item -LiteralPath $r.Dest -Force }
        } catch { Write-Warning "Check manually: $($r.rel)" }
    }
    throw "Install failed. Recovery files: $backup. $failure"
}
Write-Host "Install complete. Backup: $backup"
Write-Host "Undo: & '$backup\Undo.ps1' -Undo"
