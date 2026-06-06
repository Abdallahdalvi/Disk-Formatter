@echo off
title DiskRescue Pro Launcher

:: Check for administrative privileges
>nul 2>&1 "%SYSTEMROOT%\system32\cacls.exe" "%SYSTEMROOT%\system32\config\system"

if '%errorlevel%' NEQ '0' (
    echo [Info] Requesting administrative privileges...
    goto UACPrompt
) else ( goto gotAdmin )

:UACPrompt
    echo Set UAC = CreateObject^("Shell.Application"^) > "%temp%\getadmin.vbs"
    echo UAC.ShellExecute "cmd.exe", "/c %~s0", "", "runas", 1 >> "%temp%\getadmin.vbs"
    "%temp%\getadmin.vbs"
    del "%temp%\getadmin.vbs"
    exit /B

:gotAdmin
    pushd "%~dp0"
    echo =======================================================
    echo               DiskRescue Pro App Launcher
    echo =======================================================
    echo.
    echo [1/3] Checking dependencies...
    if not exist node_modules (
        echo [Info] Installing Express node modules (first-time setup)...
        call npm install
    ) else (
        echo [Info] Dependencies already installed.
    )
    
    echo.
    echo [2/3] Opening application in your web browser...
    timeout /t 2 /nobreak >nul
    start msedge --app=http://localhost:3005
    
    echo.
    echo [3/3] Starting Express Server...
    node server.js
    
    echo.
    echo [Info] Server stopped.
    pause
