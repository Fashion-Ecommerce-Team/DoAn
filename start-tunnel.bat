@echo off
chcp 65001 >nul
setlocal

set "CF_EXE=cloudflared"
if exist "C:\ngrok\cloudflared.exe" set "CF_EXE=C:\ngrok\cloudflared.exe"

where "%CF_EXE%" >nul 2>&1
if not %errorlevel%==0 (
    if not exist "C:\ngrok\cloudflared.exe" (
        echo [LOI] Khong tim thay cloudflared.exe. Vui long cai dat truoc.
        pause
        exit /b 1
    )
)

echo ============================================================
echo   MO LINK WEB CONG KHAI BANG CLOUDFLARE TUNNEL
echo ============================================================
echo   1. Mo Frontend Web - cong 3000
echo   2. Mo Backend API  - cong 8080 - SePay Webhook
echo   3. Mo ca hai - Frontend 3000 + Backend 8080 trong 2 cua so
echo ============================================================
set /p CHOICE="Chon che do (1/2/3, mac dinh 1): "
if "%CHOICE%"=="" set "CHOICE=1"

if "%CHOICE%"=="1" goto :mode1
if "%CHOICE%"=="2" goto :mode2
if "%CHOICE%"=="3" goto :mode3

echo [LOI] Lua chon khong hop le!
pause
exit /b 1

:mode1
echo [INFO] Dang mo tunnel cho Frontend cong 3000...
"%CF_EXE%" tunnel --url http://127.0.0.1:3000
goto :eof

:mode2
echo [INFO] Dang mo tunnel cho Backend cong 8080...
"%CF_EXE%" tunnel --url http://127.0.0.1:8080
goto :eof

:mode3
echo [INFO] Dang mo 2 cua so tunnel cho Frontend 3000 va Backend 8080...
start "Cloudflare Tunnel - Frontend 3000" cmd /k ""%CF_EXE%" tunnel --url http://127.0.0.1:3000"
start "Cloudflare Tunnel - Backend 8080" cmd /k ""%CF_EXE%" tunnel --url http://127.0.0.1:8080"
echo [DONE] Hay sao chep link https://...trycloudflare.com trong 2 cua so vua mo!
pause
goto :eof
