@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

where powershell.exe >nul 2>nul
if errorlevel 1 (
  echo [错误] 当前系统缺少 PowerShell，无法启动便携运行时。
  pause
  exit /b 1
)

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-reader.ps1"
set "RESULT=%ERRORLEVEL%"
echo.
pause
exit /b %RESULT%
