@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"

echo ============================================================
echo   KHOI DONG TOAN BO HE THONG FASHION E-COMMERCE
echo ============================================================
echo.

:: 1. Kiem tra va tu dong thiet lap JAVA_HOME neu chua co
if "%JAVA_HOME%"=="" (
    for /f "delims=" %%D in ('dir /b /ad /o-n "C:\Program Files\Java\jdk-*" 2^>nul') do (
        set "JAVA_HOME=C:\Program Files\Java\%%D"
        goto :found_java
    )
)
:found_java
if not "%JAVA_HOME%"=="" (
    set "PATH=%JAVA_HOME%\bin;%PATH%"
    echo [INFO] JAVA_HOME: %JAVA_HOME%
) else (
    echo [CANH BAO] Khong tim thay JAVA_HOME, se dung java mac dinh trong PATH.
)

:: 2. Khoi dong Qdrant Vector DB (Port 6333)
netstat -ano | findstr ":6333 " | findstr "LISTENING" >nul
if %errorlevel%==0 (
    echo [SKIP] Qdrant da chay san tren cong 6333.
) else (
    if exist "C:\qdrant\qdrant.exe" (
        echo [1/4] Dang khoi dong Qdrant Vector DB (Port 6333)...
        start "Qdrant Vector DB (Port 6333)" /D "C:\qdrant" cmd /k "qdrant.exe"
    ) else (
        echo [CANH BAO] Khong tim thay C:\qdrant\qdrant.exe.
    )
)

:: 3. Khoi dong AI Service (Python FastAPI - Port 8001)
netstat -ano | findstr ":8001 " | findstr "LISTENING" >nul
if %errorlevel%==0 (
    echo [SKIP] AI Service da chay san tren cong 8001.
) else (
    set "AI_PYTHON=python"
    if exist "%ROOT_DIR%\ai-service\venv\Scripts\python.exe" set "AI_PYTHON=%ROOT_DIR%\ai-service\venv\Scripts\python.exe"
    if exist "%ROOT_DIR%\ai-service\.venv\Scripts\python.exe" set "AI_PYTHON=%ROOT_DIR%\ai-service\.venv\Scripts\python.exe"
    echo [2/4] Dang khoi dong AI Service (Port 8001)...
    start "AI Service (Port 8001)" /D "%ROOT_DIR%\ai-service" cmd /k ""!AI_PYTHON!" run.py"
)

:: 4. Khoi dong Backend (Spring Boot - Port 8080)
netstat -ano | findstr ":8080 " | findstr "LISTENING" >nul
if %errorlevel%==0 (
    echo [SKIP] Backend Spring Boot da chay san tren cong 8080.
) else (
    echo [3/4] Dang khoi dong Backend Spring Boot (Port 8080)...
    start "Backend Spring Boot (Port 8080)" /D "%ROOT_DIR%\backend" cmd /k "mvnw.cmd spring-boot:run"
)

:: 5. Khoi dong Frontend (Next.js - Port 3000)
netstat -ano | findstr ":3000 " | findstr "LISTENING" >nul
if %errorlevel%==0 (
    echo [SKIP] Frontend Next.js da chay san tren cong 3000.
) else (
    echo [4/4] Dang khoi dong Frontend Next.js (Port 3000)...
    if exist "%ROOT_DIR%\frontend\node_modules" (
        start "Frontend Next.js (Port 3000)" /D "%ROOT_DIR%\frontend" cmd /k "npm run dev"
    ) else (
        start "Frontend Next.js (Port 3000)" /D "%ROOT_DIR%\frontend" cmd /k "npm install && npm run dev"
    )
)

echo.
echo ============================================================
echo   DA MO 4 CUA SO DICH VU THANH CONG!
echo ------------------------------------------------------------
echo   - Frontend Web   : http://localhost:3000
echo   - Backend API    : http://localhost:8080
echo   - AI Service API : http://localhost:8001/docs
echo   - Qdrant Vector  : http://localhost:6333/dashboard
echo ------------------------------------------------------------
echo   Luu y: Dam bao MariaDB/MySQL (cong 3306) da duoc bat.
echo   De tat toan bo dich vu, hay chay file: stop-all.bat
echo ============================================================
echo.
pause
