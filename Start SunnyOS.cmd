@echo off
setlocal
cd /d "%~dp0"
title SunnyOS - Startup Diagnostics
echo ==========================================
echo   SUNNYOS MAGI - STARTUP DIAGNOSTICS
echo ==========================================
echo.
echo Running the launcher visibly so errors stay on screen.
echo A detailed log will be saved as Sunny-build.log.
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -NoExit -File "%~dp0Launch SunnyOS.ps1"
echo.
echo PowerShell exited. Press any key to close this window.
pause >nul
