$desktop = [Environment]::GetFolderPath('Desktop')
$archive = Join-Path $desktop 'archive'

if (-not (Test-Path $desktop)) {
    Write-Error "Desktop directory not found: $desktop"
    exit 1
}

New-Item -ItemType Directory -Force -Path $archive | Out-Null

$nonEssentialExts = @('tmp', 'log', 'bak', 'old', 'swp', 'lnk', 'url', 'crdownload', 'part')

$moved = 0
foreach ($ext in $nonEssentialExts) {
    Get-ChildItem -Path $desktop -Filter "*.$ext" -File | ForEach-Object {
        Move-Item -Path $_.FullName -Destination $archive
        Write-Host "Moved: $($_.Name)"
        $moved++
    }
}

if ($moved -eq 0) {
    Write-Host "No non-essential files found on Desktop."
} else {
    Write-Host "Done. $moved file(s) moved to $archive"
}
