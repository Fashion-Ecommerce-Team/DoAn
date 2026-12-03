@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo ============================================================
echo   DANG DUNG TOAN BO DICH VU (PORTS: 3000, 8080, 8001, 6333)
echo ============================================================
echo.

for %%P in (6333 8001 8080 3000) do (
    set "FOUND=0"
    for /f "tokens=5" %%A in ('netstat -ano ^| findstr ":%%P " ^| findstr "LISTENING" 2^>nul') do (
        if not "%%A"=="0" (
            echo [STOP] Dang tat tien trinh PID %%A tren cong %%P...
            taskkill /F /T /PID %%A >nul 2>&1
            set "FOUND=1"
        )
    )
    if "!FOUND!"=="0" (
        echo [INFO] Khong co dich vu nao dang chay tren cong %%P.
    )
)

echo.
echo Hoan tat dung toan bo dich vu!
pause
