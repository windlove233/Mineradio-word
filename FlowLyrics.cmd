@echo off
setlocal
cd /d "%~dp0"
echo FlowLyrics 1.2.1-rc.1 for Mineradio
echo [1] Install or update    [2] Check installation    [3] Uninstall    [4] Exit
choice /C 1234 /N
if errorlevel 4 exit /b
if errorlevel 3 goto remove
if errorlevel 2 goto check
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0install.ps1"
goto done
:check
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0install.ps1" -Check
goto done
:remove
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0install.ps1" -Remove
:done
pause
