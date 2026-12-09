param([Parameter(Mandatory=$true)][ValidateSet('Install','Undo')][string]$Mode)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = 'F:\Nexora foodcurt'
$backup = Join-Path $root '.nexora-ui-backup-bee86f3-kitchen-cards'
$paths = @('components/kitchen/KitchenForm.tsx','components/orders/OrderBoard.tsx','components/orders/OrderControls.tsx')
function Safe-Path([string]$path, [string]$kind) {
    $full = [IO.Path]::GetFullPath($path)
    $part = $full
    while ($part) {
        if (Test-Path -LiteralPath $part) {
            $item = Get-Item -LiteralPath $part -Force
            if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
                throw "Reparse point refused: $part"
            }
        }
        $part = [IO.Path]::GetDirectoryName($part)
    }
    if (-not (Test-Path -LiteralPath $full -PathType $kind)) { throw "Missing $($kind): $full" }
    return $full
}
function Hash([string]$path) { (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash }
function Assert-Hash([string]$path, [string]$expected) {
    if ((Hash $path) -ne $expected) { throw "SHA-256 mismatch; file left untouched: $path" }
}
function Replace-Checked([string]$source, [string]$target, [string]$from, [string]$to) {
    $null = Safe-Path $target Leaf
    $null = Safe-Path $source Leaf
    Assert-Hash $source $to
    $temp = Join-Path ([IO.Path]::GetDirectoryName($target)) ('.nexora-' + [guid]::NewGuid().ToString('N') + '.tmp')
    try {
        [IO.File]::Copy($source, $temp, $false)
        Assert-Hash $temp $to
        Assert-Hash $target $from
        [IO.File]::Replace($temp, $target, [NullString]::Value)
        Assert-Hash $target $to
    } finally {
        if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) }
    }
}
$mutex = [System.Threading.Mutex]::new($false, 'Local\NexoraFoodCurtOpsCards')
$locked = $false
try {
    try { $locked = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $locked = $true }
    if (-not $locked) { throw 'Another install or undo is in progress.' }
    $null = Safe-Path $root Container
    $null = Safe-Path (Join-Path $root 'package.json') Leaf
    $manifestPath = Safe-Path (Join-Path $PSScriptRoot 'Manifest.json') Leaf
    $manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
    if ($manifest.baseCommit -ne 'bee86f396e25de08d4b050ec91a9a4ec7bd92f1f' -or @($manifest.files).Count -ne $paths.Count) { throw 'Invalid release manifest.' }
    $releaseHash = Hash $manifestPath
    $records = @(
        foreach ($rel in $paths) {
            $entries = @($manifest.files | Where-Object { $_.path -ceq $rel })
            if ($entries.Count -ne 1 -or $entries[0].before -notmatch '^[0-9a-f]{64}$' -or $entries[0].after -notmatch '^[0-9a-f]{64}$') { throw "Invalid manifest entry: $rel" }
            $entry = $entries[0]
            [pscustomobject]@{
                path = $rel
                target = (Safe-Path (Join-Path $root $rel) Leaf)
                source = (Join-Path (Join-Path $PSScriptRoot 'files') $rel)
                saved = (Join-Path (Join-Path $backup 'originals') $rel)
                before = $entry.before
                after = $entry.after
            }
        }
    )
    $receipt = Join-Path $backup 'InstallManifest.json'
    if ($Mode -eq 'Install') {
        $style = Safe-Path (Join-Path $root 'app/stall-cards.css') Leaf
        Assert-Hash $style 'b906c4109a7587560d4afe104828dbe53802cbfbc9c8805f7b55877e82a01fd1'
        if (Test-Path -LiteralPath $backup) { throw "Backup already exists; nothing replaced: $backup" }
        foreach ($r in $records) {
            $null = Safe-Path $r.source Leaf
            Assert-Hash $r.source $r.after
            Assert-Hash $r.target $r.before
        }
        $null = New-Item -ItemType Directory -Path $backup
        foreach ($r in $records) {
            $folder = [IO.Path]::GetDirectoryName($r.saved)
            [void][IO.Directory]::CreateDirectory($folder)
            [IO.File]::Copy($r.target, $r.saved, $false)
            Assert-Hash $r.saved $r.before
        }
        [pscustomobject]@{ root=$root; utc=[DateTime]::UtcNow.ToString('o'); manifestSHA256=$releaseHash; baseCommit=$manifest.baseCommit; files=$manifest.files } |
            ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $receipt -Encoding UTF8
        try {
            foreach ($r in $records) { Replace-Checked $r.source $r.target $r.before $r.after }
        } catch {
            Write-Warning "Installation stopped. Backup: $backup. Run Undo.ps1 to restore any files already replaced; Undo refuses files whose hashes are unknown."
            throw
        }
        Write-Output "Installed. Backup and manifest: $backup"
    } else {
        $null = Safe-Path $receipt Leaf
        $installed = Get-Content -LiteralPath $receipt -Raw | ConvertFrom-Json
        if ($installed.root -ne $root -or $installed.manifestSHA256 -ne $releaseHash) { throw 'Backup manifest does not match this release.' }
        foreach ($r in $records) {
            $null = Safe-Path $r.saved Leaf
            Assert-Hash $r.saved $r.before
            $current = Hash $r.target
            if ($current -ne $r.after -and $current -ne $r.before) { throw "Local changes detected; nothing restored: $($r.target)" }
        }
        foreach ($r in $records) {
            if ((Hash $r.target) -ne $r.before) { Replace-Checked $r.saved $r.target $r.after $r.before }
        }
        Write-Output "Original files restored. Backup preserved: $backup"
    }
} finally {
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
