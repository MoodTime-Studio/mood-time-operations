@echo off
cd /d "%~dp0"
echo Updating to the latest version...
git pull
call npm install
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\create-shortcut.ps1" >nul
start "MOODTIME Analytics Server" cmd /k npm run dev
timeout /t 5 /nobreak >nul
start "" http://localhost:3000
