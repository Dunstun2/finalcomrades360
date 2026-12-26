@echo off
echo.
echo ============================================
echo   Comrades360 - Kill Ports and Restart
echo ============================================
echo.

echo [1/4] Killing all Node.js processes...
taskkill /F /IM node.exe /T >nul 2>&1
taskkill /F /IM nodemon.exe /T >nul 2>&1
echo       Done!

echo.
echo [2/4] Waiting for ports to be released...
timeout /t 3 /nobreak >nul
echo       Done!

echo.
echo [3/4] Checking port availability...
netstat -ano | findstr :6001 >nul
if %errorlevel% equ 0 (
    echo       WARNING: Port 6001 still in use
    echo       Waiting 5 more seconds...
    timeout /t 5 /nobreak >nul
) else (
    echo       Port 6001 is free!
)

echo.
echo [4/4] Starting application...
echo.
echo ============================================
echo   Starting Frontend, Backend, and WhatsApp
echo ============================================
echo.

npm run dev
