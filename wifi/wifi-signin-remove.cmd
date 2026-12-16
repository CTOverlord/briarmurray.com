@echo off
setlocal EnableExtensions
title Remove Wi-Fi sign-in
rem Takes Wi-Fi sign-in off this laptop (projects/wifi-signin/README.md in the brain). If a sign-in is still open it puts
rem the lock back first, and if that fails it removes nothing. The lock itself stays exactly as it is.
set "SELF=%~f0"
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
"%SystemRoot%\System32\fltmc.exe" >nul 2>&1
if errorlevel 1 goto elevate
set "DEST=%ProgramFiles%\WiFi Sign-in"
if not exist "%DEST%\WiFiSignIn.ps1" goto notthere
"%PS%" -NoProfile -ExecutionPolicy Bypass -File "%DEST%\WiFiSignIn.ps1" -Uninstall
if errorlevel 1 goto kept
rd /s /q "%DEST%"
echo.
echo   Done. Wi-Fi sign-in is gone from this laptop. The lock is unchanged.
goto end

:notthere
echo.
echo   Wi-Fi sign-in is not on this laptop, so there was nothing to remove.
goto end

:kept
echo.
echo   Nothing was removed. Take a photo of this window for Claude.
goto end

:elevate
echo.
echo   Remove Wi-Fi sign-in
echo   --------------------
echo   Windows will now ask for the Dad password.
"%PS%" -NoProfile -ExecutionPolicy Bypass -Command "try { Unblock-File -LiteralPath $env:SELF } catch {}; try { Start-Process -FilePath $env:SELF -Verb RunAs -ErrorAction Stop } catch { exit 1 }"
if errorlevel 1 goto noadmin
exit /b 0

:noadmin
echo.
echo   Nothing was changed: Windows did not get the Dad password.

:end
echo.
echo   Press any key to close this window.
pause >nul
exit /b 0
