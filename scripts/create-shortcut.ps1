$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Desktop = [Environment]::GetFolderPath("Desktop")
$ShortcutPath = Join-Path $Desktop "Moodscope.lnk"

$OldShortcutPath = Join-Path $Desktop "MOODTIME Analytics.lnk"
if (Test-Path $OldShortcutPath) {
    Remove-Item $OldShortcutPath -Force
}

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = Join-Path $ProjectRoot "start.bat"
$Shortcut.WorkingDirectory = $ProjectRoot
$Shortcut.IconLocation = Join-Path $ProjectRoot "public\app-icon.ico"
$Shortcut.Description = "MOODTIME YouTube Analytics Dashboard"
$Shortcut.Save()

Write-Output "Shortcut ready: $ShortcutPath"
