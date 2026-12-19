@echo off
echo ========================================================
echo   Gravity Whisper (antigravity-gravity-whisper) Setup
echo ========================================================
echo.
echo Please make sure Antigravity Desktop is closed first.
echo.
cd /d "%~dp0"
node setup.cjs %*
if errorlevel 1 (
  echo.
  echo Setup encountered an error. If app.asar is locked, close Antigravity and retry.
  echo Tip: run "node setup.cjs --no-notify" to install without patching app.asar.
)
echo.
pause
