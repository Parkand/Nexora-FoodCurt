#requires -Version 5.1
[CmdletBinding(DefaultParameterSetName='Install')]
param([Parameter(Mandatory,ParameterSetName='Verify')][switch]$Verify,[Parameter(Mandatory,ParameterSetName='Undo')][switch]$Undo)
$ErrorActionPreference = 'Stop'
$root = 'F:\Nexora foodcurt'
$version = 'live-receipt-preview-v10-local'
$base = 'd6ee0101a7df05ed6b9f4046a55bb336f144bfa4'
$prefix = '.foodcurt-live-receipt-preview-v10-local-backup-'
$history = @('before')
$files = @(
    'domain/live-receipt-preview.ts'
    'server/live-receipt-preview.ts'
    'app/api/live-receipt-preview/route.ts'
    'app/receipt-preview/page.tsx'
    'scripts/receipt-preview-local.mjs'
    'tests/live-receipt-preview.test.ts'
    'public/foodcurt-pdfme/approved-v9/Booth-DineIn-New.json'
    'public/foodcurt-pdfme/approved-v9/Booth-DineIn-Edited.json'
    'public/foodcurt-pdfme/approved-v9/Booth-DineIn-Return.json'
    'public/foodcurt-pdfme/approved-v9/Booth-DineIn-ReturnFull.json'
    'public/foodcurt-pdfme/approved-v9/Booth-DineIn-Reprint.json'
    'public/foodcurt-pdfme/approved-v9/Booth-DineIn-Cancel.json'
    'public/foodcurt-pdfme/approved-v9/Booth-DineIn-Unclaimed.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Takeaway-New.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Takeaway-Edited.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Takeaway-Return.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Takeaway-ReturnFull.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Takeaway-Reprint.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Takeaway-Cancel.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Takeaway-Unclaimed.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Delivery-New.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Delivery-Edited.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Delivery-Return.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Delivery-ReturnFull.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Delivery-Reprint.json'
    'public/foodcurt-pdfme/approved-v9/Booth-Delivery-Cancel.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Pickup-New.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Pickup-Edited.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Pickup-Return.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Pickup-ReturnFull.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Pickup-Reprint.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Pickup-Cancel.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Pickup-Unclaimed.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Delivery-New.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Delivery-Edited.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Delivery-Return.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Delivery-ReturnFull.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Delivery-Reprint.json'
    'public/foodcurt-pdfme/approved-v9/CallCenter-Delivery-Cancel.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Pickup-New.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Pickup-Edited.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Pickup-Return.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Pickup-ReturnFull.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Pickup-Reprint.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Pickup-Cancel.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Pickup-Unclaimed.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Delivery-New.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Delivery-Edited.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Delivery-Return.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Delivery-ReturnFull.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Delivery-Reprint.json'
    'public/foodcurt-pdfme/approved-v9/Kiosk-Delivery-Cancel.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-DineIn-New.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-DineIn-Edited.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-DineIn-Return.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-DineIn-ReturnFull.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-DineIn-Reprint.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-DineIn-Cancel.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-DineIn-Unclaimed.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Takeaway-New.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Takeaway-Edited.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Takeaway-Return.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Takeaway-ReturnFull.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Takeaway-Reprint.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Takeaway-Cancel.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Takeaway-Unclaimed.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Delivery-New.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Delivery-Edited.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Delivery-Return.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Delivery-ReturnFull.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Delivery-Reprint.json'
    'public/foodcurt-pdfme/approved-v9/Kitchen-Delivery-Cancel.json'
    'public/foodcurt-pdfme/approved-v9/Courier-Delivery-Collect.json'
    'public/foodcurt-pdfme/approved-v9/Courier-Delivery-Paid.json'
    'public/foodcurt-pdfme/approved-v9/Courier-Delivery-Edited.json'
    'public/foodcurt-pdfme/approved-v9/Courier-Delivery-Reprint.json'
    'tools/foodcurt-pdfme/generate-approved-v9.py'
    'tools/foodcurt-pdfme/designer.ts'
    'public/foodcurt-pdfme/designer.js'
    'public/foodcurt-pdfme/index.html'
)
$anchors = @('public/foodcurt-pdfme/workspace.js','app/api/pdf-print/route.ts','tools/foodcurt-pdfme/render.cjs')
function Item([string]$path) {
    try { return [int][IO.File]::GetAttributes($path) }
    catch [IO.FileNotFoundException] { return $null }
    catch [IO.DirectoryNotFoundException] { return $null }
}
function AssertItem($item,[bool]$dir,[string]$path) {
    if ($null -eq $item -or ($item -band [IO.FileAttributes]::ReparsePoint) -or [bool]($item -band [IO.FileAttributes]::Directory) -ne $dir) { throw "Missing, linked or wrong item: $path" }
}
function ResolveSafe([string]$from,[string]$relative,[switch]$Optional,[switch]$CreateParents) {
    AssertItem (Item $from) $true $from
    $path = $from; $parts = $relative.Split('/')
    for ($i=0; $i -lt $parts.Count; $i++) {
        $p = $parts[$i]
        if ($p -cnotmatch '^[A-Za-z0-9_-][A-Za-z0-9_.-]*$' -or $p.EndsWith('.') -or $p -match '^(CON|NUL|AUX|PRN|COM[1-9]|LPT[1-9])(?:\.|$)') { throw "Invalid path: $relative" }
        $path = [IO.Path]::Combine($path,$p)
        $isDir = $i -lt ($parts.Count-1)
        $node = Item $path
        if ($null -eq $node -and $isDir -and $CreateParents) {
            AssertItem (Item ([IO.Path]::GetDirectoryName($path))) $true ([IO.Path]::GetDirectoryName($path))
            $null = [IO.Directory]::CreateDirectory($path)
            $node = Item $path
        }
        if ($null -eq $node -and $Optional) { return $null }
        AssertItem $node $isDir $path
    }
    return $path
}
function Digest([byte[]]$bytes) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-','').ToLowerInvariant() } finally { $sha.Dispose() }
}
function Hash([string]$path) { return (Digest ([IO.File]::ReadAllBytes($path))) }
function TextHash([string]$path) { return (Digest ([Text.Encoding]::UTF8.GetBytes([IO.File]::ReadAllText($path).Replace("`r`n","`n")))) }
function IsSha($value) { return ($value -is [string] -and $value -cmatch '^[a-f0-9]{64}$') }
function Current([string]$rel) { $path = ResolveSafe $root $rel -Optional; if ($path) { return (Hash $path) }; return $null }
function Change([string]$rel,$old,[string]$source,$new,[string]$work) {
    if ((Current $rel) -cne $old) { throw "Destination changed: $rel" }
    if ($null -eq $new) {
        $dst = ResolveSafe $root $rel
        if ((Hash $dst) -cne $old) { throw "Destination changed: $rel" }
        [IO.File]::Delete($dst)
        return
    }
    if ((Hash $source) -cne $new) { throw "Source verification failed: $rel" }
    AssertItem (Item $work) $true $work
    $stage = Join-Path $work ([Guid]::NewGuid().ToString('N') + '.tmp')
    try {
        [IO.File]::Copy($source,$stage,$false)
        if ((Hash $stage) -cne $new) { throw "Staging verification failed: $rel" }
        $dst = ResolveSafe $root $rel -Optional -CreateParents
        if ((Current $rel) -cne $old) { throw "Destination changed: $rel" }
        if ($null -eq $old) { [IO.File]::Move($stage, [IO.Path]::Combine($root,$rel.Replace('/',[IO.Path]::DirectorySeparatorChar))) }
        else { [IO.File]::Replace($stage,$dst,[NullString]::Value) }
        if ((Current $rel) -cne $new) { throw "Post-write verification failed: $rel" }
    } finally { if ($null -ne (Item $stage)) { [IO.File]::Delete($stage) } }
}
function Revert($entries,[string]$backup) {
    for ($i=$entries.Count-1; $i -ge 0; $i--) {
        $e=$entries[$i]; $now=Current $e.rel
        if ($now -ceq $e.old) { continue }
        if ($now -cne $e.new) { throw "Undo refused for changed file: $($e.rel)" }
        $src = if ($e.old) { ResolveSafe $backup ('original/' + $e.rel) } else { '' }
        Change $e.rel $e.new $src $e.old $backup
    }
}
AssertItem (Item ([IO.Path]::GetPathRoot($root))) $true ([IO.Path]::GetPathRoot($root))
AssertItem (Item $root) $true $root
$project = Get-Content -LiteralPath (ResolveSafe $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($project.name -cne 'nexora-foodhall') { throw "Not the FoodCurt project: $root" }
$null = ResolveSafe $root 'scripts/local.mjs'
# Hold an exclusive cooperating installer lock. Never remove a path left by another process.
$lockName = '.foodcurt-approved-receipts-v8.lock'
$lockPath = Join-Path $root $lockName
function AcquireLock {
    try { return [IO.FileStream]::new($lockPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None,4096,[IO.FileOptions]::DeleteOnClose) }
    catch { throw "Cannot acquire installer lock: $lockPath. If a previous installer stopped unexpectedly, inspect backups before removing a stale lock." }
}
$gate = $null
try {
    if ($Undo) {
        if ([IO.Path]::GetDirectoryName($PSScriptRoot) -cne $root -or [IO.Path]::GetFileName($PSScriptRoot) -cnotmatch ('^' + [regex]::Escape($prefix) + '[a-f0-9]{32}$')) { throw 'Run the Undo.ps1 from the backup path printed by Install.ps1.' }
        $record = Get-Content -LiteralPath (ResolveSafe $PSScriptRoot 'undo.json') -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($record.version -cne $version -or @($record.entries).Count -lt 1 -or @($record.entries).Count -gt $files.Count) { throw 'Invalid undo metadata.' }
        $seen = @{}
        foreach ($e in $record.entries) {
            if ($e.rel -cnotin $files -or $seen.ContainsKey($e.rel) -or !(IsSha $e.new) -or ($null -ne $e.old -and !(IsSha $e.old))) { throw 'Invalid undo entry.' }
            $seen[$e.rel] = $true
            if ($e.old -and (Hash (ResolveSafe $PSScriptRoot ('original/' + $e.rel))) -cne $e.old) { throw "Backup hash mismatch: $($e.rel)" }
            $now = Current $e.rel
            if ($now -cne $e.old -and $now -cne $e.new) { throw "Undo refused: $($e.rel) was modified since installation." }
        }
        $gate = AcquireLock
        Revert @($record.entries) $PSScriptRoot
        Write-Host 'Undo completed. No services or database operations.'
        return
    }
    $manifest = Get-Content -LiteralPath (ResolveSafe $PSScriptRoot 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($manifest.version -cne $version -or $manifest.base -cne $base -or @($manifest.files).Count -ne $files.Count -or @($manifest.prerequisites).Count -ne $anchors.Count) { throw 'Unexpected package metadata.' }
    foreach($a in $anchors) {
        $match = @($manifest.prerequisites | Where-Object { $_.rel -ceq $a })
        if ($match.Count -ne 1 -or !(IsSha $match[0].hash)) { throw "Invalid prerequisite metadata: $a" }
        $actual = TextHash (ResolveSafe $root $a)
        $accepted = @($match[0].hash)
        if ($a -ceq 'app/api/pdf-print/route.ts') { $accepted += '5554d3ea3faf373b37c5fedd41ba9d45f6d2a77d223f0a08a7becf4ca341a2e8' }
        if ($actual -cnotin $accepted) { throw "Unsupported project prerequisite: $a" }
    }
    $changes = @()
    foreach ($rel in $files) {
        $match = @($manifest.files | Where-Object { $_.rel -ceq $rel })
        if ($match.Count -ne 1) { throw "Missing or duplicate entry: $rel" }
        $e=$match[0]
        if (!(IsSha $e.sha256) -or !(IsSha $e.after)) { throw "Invalid entry: $rel" }
        $accepted = @(foreach ($revision in $history) {
            $property = $e.PSObject.Properties[$revision]
            if (!$property) { throw "Missing checksum metadata: $rel ($revision)" }
            $digest = $property.Value
            if (IsSha $digest) { $digest }
            elseif ($null -ne $digest) { throw "Invalid historical checksum: $rel ($revision)" }
        })
        $source = ResolveSafe $PSScriptRoot ('payload/' + $rel)
        if ((Hash $source) -cne $e.sha256 -or (TextHash $source) -cne $e.after) { throw "Damaged payload: $rel" }
        $target = ResolveSafe $root $rel -Optional
        $old = $null
        if ($target) {
            $old = Hash $target
            $value = TextHash $target
            if ((Hash $target) -cne $old) { throw "Local file changed during preflight: $rel" }
            if ($value -ceq $e.after) { continue }
            if ($value -cnotin $accepted) { throw "Local file differs; no source files were changed: $rel" }
        } elseif ($null -ne $e.before) { throw "Missing base file: $rel" }
        $changes += [pscustomobject]@{rel=$rel; old=$old; new=$e.sha256; source=('payload/' + $rel)}
    }
    if ($changes.Count -eq 0) { Write-Host 'Verified: all package files are installed.'; return }
    if ($Verify) { throw "Verification incomplete: $($changes.Count) file(s) are not installed." }
    $gate = AcquireLock
    foreach ($e in $changes) { if ((Current $e.rel) -cne $e.old) { throw "Destination changed since preflight: $($e.rel)" } }
    $backup = Join-Path $root ($prefix + [Guid]::NewGuid().ToString('N'))
    $null = New-Item -Path $backup -ItemType Directory
    AssertItem (Item $backup) $true $backup
    foreach ($e in $changes) {
        if ($e.old) {
            $saveRel = 'original/' + $e.rel
            $null = ResolveSafe $backup $saveRel -Optional -CreateParents
            $src = ResolveSafe $root $e.rel
            [IO.File]::Copy($src,[IO.Path]::Combine($backup,$saveRel.Replace('/',[IO.Path]::DirectorySeparatorChar)),$false)
            if ((Hash (ResolveSafe $backup $saveRel)) -cne $e.old) { throw "Backup hash mismatch: $($e.rel); no source files were changed." }
        }
    }
    [IO.File]::Copy((ResolveSafe $PSScriptRoot 'Install.ps1'),(Join-Path $backup 'Undo.ps1'),$false)
    @{version=$version; entries=@($changes)} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $backup 'undo.json') -Encoding UTF8
    Write-Host "Backup: $backup"
    try {
        foreach ($e in $changes) { Change $e.rel $e.old (ResolveSafe $PSScriptRoot $e.source) $e.new $backup }
    } catch {
        $failure = $_.Exception.Message
        try { Revert $changes $backup } catch { throw "Installation failed: $failure. Recovery incomplete: $($_.Exception.Message). Backup: $backup" }
        throw "Installation failed; file changes rolled back. $failure. Backup: $backup"
    }
    Write-Host 'Installed and checksums verified. No services or database operations.'
    Write-Host "Undo: & '$(Join-Path $backup 'Undo.ps1')' -Undo"
} finally {
    # On Windows delete-on-close holds the exact file handle until close; only our newly created name is removed.
    if ($null -ne $gate) { $gate.Dispose() }
}
