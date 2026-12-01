@echo off
cd /d "%~dp0"
title Marketing OS
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1" -Root "%~dp0." -Port 8765 -Open
echo.
pause
