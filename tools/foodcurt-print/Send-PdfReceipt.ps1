#requires -Version 5.1
$ErrorActionPreference = 'Stop'
$doc=$null; $file=$null; $pages=@(); $started=$false
try {
    Add-Type -AssemblyName System.Drawing
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
    $null = [Windows.Data.Pdf.PdfDocument,Windows.Data.Pdf,ContentType=WindowsRuntime]
    $null = [Windows.Data.Pdf.PdfPageRenderOptions,Windows.Data.Pdf,ContentType=WindowsRuntime]
    $null = [Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
    $asTask=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
    function Value($op,[type]$type){$task=$asTask.MakeGenericMethod($type).Invoke($null,@($op)); $task.GetAwaiter().GetResult()}
    $stdin=New-Object IO.StreamReader([Console]::OpenStandardInput(),[Text.Encoding]::UTF8)
    try { $payload=$stdin.ReadToEnd()|ConvertFrom-Json } finally {$stdin.Dispose()}
    if ($payload.id -cnotmatch '^[a-f0-9]{64}$' -or $payload.width -notin @(58,80) -or !$payload.pdf -or $payload.pdf.Length -gt 11184812) {throw 'Invalid PDF job.'}
    if (!$payload.printer -or !([Drawing.Printing.PrinterSettings]::InstalledPrinters -contains $payload.printer)){throw 'Printer unavailable.'}
    $file=Join-Path ([IO.Path]::GetTempPath()) ('FoodCurt-'+[Guid]::NewGuid().ToString('N')+'.pdf')
    $stream=[IO.File]::Open($file,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try { $bytes=[Convert]::FromBase64String($payload.pdf); $stream.Write($bytes,0,$bytes.Length) } finally {$stream.Dispose()}
    $sf=Value ([Windows.Storage.StorageFile]::GetFileFromPathAsync($file)) ([Windows.Storage.StorageFile])
    $pdf=Value ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($sf)) ([Windows.Data.Pdf.PdfDocument])
    if(!$pdf.PageCount -or $pdf.PageCount -gt 40){throw 'Unsupported PDF page count.'}
    $doc=New-Object Drawing.Printing.PrintDocument
    $doc.PrinterSettings.PrinterName=$payload.printer
    if(!$doc.PrinterSettings.IsValid){throw 'Invalid printer.'}
    $doc.PrintController=New-Object Drawing.Printing.StandardPrintController
    $doc.DocumentName='FoodCurt PDF '+$payload.id.Substring(0,12)
    $target=[int][Math]::Round($payload.width*100/25.4)
    $paper=$doc.PrinterSettings.PaperSizes|Where-Object {[Math]::Abs($_.Width-$target) -le 9}|Sort-Object Height|Select-Object -First 1
    for($i=0;$i -lt $pdf.PageCount;$i++){
        $page=$pdf.GetPage([uint32]$i); $mem=$null; $net=$null; $img=$null
        try {
            if([Math]::Abs($page.Size.Width*25.4/96-$payload.width) -gt 1 -or $page.Size.Height -gt 1330){throw 'Unexpected PDF page size.'}
            $mem=[Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
            $opts=[Windows.Data.Pdf.PdfPageRenderOptions]::new()
            $opts.DestinationWidth=[uint32][Math]::Round($page.Size.Width*300/96)
            $opts.DestinationHeight=[uint32][Math]::Round($page.Size.Height*300/96)
            [System.WindowsRuntimeSystemExtensions]::AsTask($page.RenderToStreamAsync($mem,$opts)).GetAwaiter().GetResult()
            $mem.Seek(0)
            $net=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($mem)
            $img=[Drawing.Image]::FromStream($net)
            $pages+=,[Drawing.Bitmap]::new($img)
        } finally {
            if($img){$img.Dispose()};if($net){$net.Dispose()};if($mem){$mem.Dispose()};$page.Dispose()
        }
    }
    # Choose the shortest configured paper that can contain the complete rendered page.
    $pageRatio=[double]($pages[0].Height)/$pages[0].Width
    $paper=$doc.PrinterSettings.PaperSizes|Where-Object {[Math]::Abs($_.Width-$target) -le 9 -and $_.Height -ge $target*$pageRatio}|Sort-Object Height|Select-Object -First 1
    if(!$paper){throw 'Configure a matching paper width and sufficient length in the driver.'}
    $doc.DefaultPageSettings.PaperSize=$paper
    $area=$doc.DefaultPageSettings.PrintableArea
    $drawWidth=[single][Math]::Min($target,$area.Width)
    $drawHeight=[single]($drawWidth*$pageRatio)
    if($drawWidth -lt 60 -or $area.Height -lt $drawHeight){throw 'Printable area is too small.'}
    $state=@{Page=0}
    $doc.add_PrintPage({param($sender,$e)
        $e.Graphics.DrawImage($pages[$state.Page],[single]0,[single]0,$drawWidth,$drawHeight)
        $state.Page++
        $e.HasMorePages=$state.Page -lt $pages.Count
    })
    $started=$true; $doc.Print(); exit 0
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    if($started){exit 4};exit 3
} finally {
    if($doc){$doc.Dispose()};foreach($img in $pages){$img.Dispose()};if($file){Remove-Item -LiteralPath $file -Force -ErrorAction SilentlyContinue}
}
