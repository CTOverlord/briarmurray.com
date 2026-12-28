@echo off
setlocal EnableExtensions
title Remove Wi-Fi sign-in
rem Takes Wi-Fi sign-in off this laptop (projects/wifi-signin/README.md in the brain). If a sign-in is still open it puts
rem the lock back first, and if that fails it removes nothing. The lock itself stays exactly as it is.
set "SELF=%~f0"
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
set "ISADMIN="
"%SystemRoot%\System32\fltmc.exe" >nul 2>&1
if not errorlevel 1 set "ISADMIN=1"
"%SystemRoot%\System32\whoami.exe" /groups 2>nul | "%SystemRoot%\System32\find.exe" "S-1-16-12288" >nul 2>&1
if not errorlevel 1 set "ISADMIN=1"
"%SystemRoot%\System32\whoami.exe" /groups 2>nul | "%SystemRoot%\System32\find.exe" "S-1-16-16384" >nul 2>&1
if not errorlevel 1 set "ISADMIN=1"
if not defined ISADMIN goto elevate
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
if /i "%~1"=="/elevated" goto stuck
echo.
echo   Remove Wi-Fi sign-in
echo   --------------------
echo   Windows will now ask for the Dad password.
"%PS%" -NoProfile -ExecutionPolicy Bypass -Command "try { Unblock-File -LiteralPath $env:SELF } catch {}; try { Start-Process -FilePath $env:SELF -ArgumentList '/elevated' -Verb RunAs -ErrorAction Stop } catch { exit 1 }"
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

:stuck
echo.
echo   Windows opened this again without administrator rights, so nothing was changed
echo   and it has stopped here instead of trying again.
echo.
echo   Sign in to the laptop as Dad and open the file from there.
echo   If this shows in the Dad login too, take a photo of this window for Claude:
echo.
echo   Login: %USERNAME%
"%SystemRoot%\System32\whoami.exe" /groups | "%SystemRoot%\System32\find.exe" "Mandatory Label"
"%SystemRoot%\System32\reg.exe" query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System" /v EnableLUA 2>nul | "%SystemRoot%\System32\find.exe" "EnableLUA"
"%SystemRoot%\System32\reg.exe" query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System" /v ConsentPromptBehaviorUser 2>nul | "%SystemRoot%\System32\find.exe" "Consent"
echo.
echo   Press any key to close this window.
pause >nul
exit /b 1
