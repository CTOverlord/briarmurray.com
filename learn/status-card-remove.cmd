@echo off
setlocal EnableExtensions
title Remove Briar's Learning status card
rem Takes the status card off for whoever is signed in: stops it, puts her own background back, and removes its
rem start-up entry and its folder. Briar's Learning, her progress and the YouTube and Roblox lock are not touched.
set "DEST=%LOCALAPPDATA%\BriarsLearning\StatusCard"
set "EXE=%DEST%\BriarsStatusCard.exe"
echo.
echo   Removing the status card. Briar's Learning, her progress and the
echo   lock on YouTube and Roblox are not touched.
taskkill /f /im BriarsStatusCard.exe >nul 2>&1
timeout /t 2 /nobreak >nul
if exist "%EXE%" start "" /wait "%EXE%" /remove
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v "BriarsStatusCard" /f >nul 2>&1
if exist "%DEST%" rmdir /s /q "%DEST%"
echo.
echo   Done. Her own background is back. Press any key to close this window.
pause >nul
