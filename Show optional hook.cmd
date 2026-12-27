@echo off
setlocal
cd /d "%~dp0"
set "runtime=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%runtime%" set "runtime=node.exe"
"%runtime%" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" >nul 2>nul
if errorlevel 1 (
  echo Sidecar needs Node.js 22 or newer.
  echo Install the LTS release from https://nodejs.org/ and open this file again.
  echo No npm install or API key is needed.
  pause
  exit /b 1
)
echo This optional Claude Code Notification hook adds permission alerts to Sidecar.
echo It does not change your settings. See README.md before merging this example.
echo.
"%runtime%" hook-settings.js
echo.
pause
