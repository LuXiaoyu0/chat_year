@echo off
chcp 65001 >nul
title Chat Yearbook Reader
setlocal
cd /d "%~dp0"

if not exist "%~dp0start-reader.ps1" goto missing
if not exist "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" goto no_powershell

set "PS_ARGS="
if /I "%~1"=="--prepare-only" set "PS_ARGS=-PrepareOnly"

"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-reader.ps1" %PS_ARGS%
set "RESULT=%ERRORLEVEL%"
echo.
echo Exit code: %RESULT%
pause
exit /b %RESULT%

:missing
echo.
echo Missing start-reader.ps1.
echo Please extract the whole ZIP to a folder, then double-click start-reader.bat again.
echo.
pause
exit /b 1

:no_powershell
echo.
echo Windows PowerShell was not found.
echo This reader requires Windows 10 or Windows 11.
echo.
pause
exit /b 1
