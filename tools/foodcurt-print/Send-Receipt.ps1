#requires -Version 5.1
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$doc = $null
$started = $false
try {
    Add-Type -AssemblyName System.Drawing
    $stdin = New-Object IO.StreamReader([Console]::OpenStandardInput(), [Text.Encoding]::UTF8)
    try { $payload = $stdin.ReadToEnd() | ConvertFrom-Json } finally { $stdin.Dispose() }
    if ($payload.width -notin @(58,80) -or @($payload.rows).Count -notin (1..3000) -or $payload.id -cnotmatch '^[a-f0-9]{64}$') { throw 'Invalid job.' }
    if (-not $payload.printer -or -not ([Drawing.Printing.PrinterSettings]::InstalledPrinters -contains $payload.printer)) { throw 'Printer is not installed for this Windows user.' }
    $doc = New-Object Drawing.Printing.PrintDocument
    $doc.PrinterSettings.PrinterName = $payload.printer
    if (-not $doc.PrinterSettings.IsValid) { throw 'Printer or driver is unavailable.' }
    $doc.DocumentName = 'FoodCurt ' + $payload.id.Substring(0,12)
    $doc.PrintController = New-Object Drawing.Printing.StandardPrintController
    $width = [int][Math]::Round($payload.width * 100 / 25.4)
    $matches = @($doc.PrinterSettings.PaperSizes | Where-Object { [Math]::Abs($_.Width - $width) -le 9 } | Sort-Object Height -Descending)
    if (-not $matches.Count) { throw 'No matching thermal paper size is configured in the printer driver.' }
    $doc.DefaultPageSettings.PaperSize = $matches[0]
    $fmt = New-Object Drawing.StringFormat
    $fmt.FormatFlags = [Drawing.StringFormatFlags]::DirectionRightToLeft -bor [Drawing.StringFormatFlags]::LineLimit
    $brush = [Drawing.Brushes]::Black
    $rows = @($payload.rows)
    $fonts = @{
        title = New-Object Drawing.Font('Tahoma',14,[Drawing.FontStyle]::Bold)
        group = New-Object Drawing.Font('Tahoma',10,[Drawing.FontStyle]::Bold)
        strong = New-Object Drawing.Font('Tahoma',10,[Drawing.FontStyle]::Bold)
        body = New-Object Drawing.Font('Tahoma',10,[Drawing.FontStyle]::Regular)
    }
    $state = @{ Index=0; Text=$null }
    $doc.add_PrintPage({
        param($sender, $e)
        $area = $e.PageSettings.PrintableArea
        $left = [single]8
        $usable = [single]([Math]::Min($width,$area.Width)-16)
        $bottom = [single]([Math]::Min($area.Height,$e.PageBounds.Height)-8)
        $y = [single]8
        if ($usable -lt 60 -or $bottom -lt 65) { throw 'Printable area is too small.' }
        while ($state.Index -lt $rows.Count) {
            $row = $rows[$state.Index]
            $font = $fonts[[string]$row.style]
            if (-not $font) { throw 'Invalid row style.' }
            if ($null -eq $state.Text) { $state.Text = [string]$row.text }
            $fit = 0; $lines = 0
            $size = New-Object Drawing.SizeF($usable,([single][Math]::Max(0,$bottom-$y)))
            if ($size.Height -lt 16) { break }
            $measured = $e.Graphics.MeasureString($state.Text,$font,$size,$fmt,[ref]$fit,[ref]$lines)
            if ($fit -le 0) { break }
            $box = New-Object Drawing.RectangleF($left,$y,$usable,$size.Height)
            $e.Graphics.DrawString($state.Text.Substring(0,$fit),$font,$brush,$box,$fmt)
            $y += [single]($measured.Height + 3)
            if ($fit -ge $state.Text.Length) { $state.Index++; $state.Text = $null } else { $state.Text = $state.Text.Substring($fit) }
        }
        if ($y -eq 8 -and $state.Index -lt $rows.Count) { throw 'No receipt text fits on the configured media.' }
        $e.HasMorePages = $state.Index -lt $rows.Count
    })
    $started = $true
    $doc.Print()
    exit 0
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    if ($started) { exit 4 } else { exit 3 }
} finally {
    if ($doc) { $doc.Dispose() }
    if ($fmt) { $fmt.Dispose() }
    if ($fonts) { foreach ($font in $fonts.Values) { $font.Dispose() } }
}
