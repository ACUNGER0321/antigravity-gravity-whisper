@echo off
echo ========================================================
echo   Gravity Whisper (antigravity-gravity-whisper) Uninstall
echo ========================================================
echo.
echo Please make sure Antigravity Desktop is closed first.
echo.
cd /d "%~dp0"
node setup.cjs --uninstall %*
echo.
pause
