@echo off
setlocal
cd /d "%~dp0"
set "runtime=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%runtime%" set "runtime=node.exe"
echo This optional Claude Code Notification hook adds permission alerts to Sidecar.
echo It does not change your settings. See README.md before merging this example.
echo.
"%runtime%" hook-settings.js
echo.
pause
