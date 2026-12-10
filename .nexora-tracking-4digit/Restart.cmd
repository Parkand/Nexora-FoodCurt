@echo off
setlocal
cd /d "F:\Nexora foodcurt" || exit /b 1
if not exist "package.json" exit /b 1
if not exist ".data\postgres-utf8\PG_VERSION" (
    echo Existing PostgreSQL data directory was not found. Site was not started.
    exit /b 1
)
if not exist ".data\dev-secret" (
    echo Existing local database configuration was not found. Site was not started.
    exit /b 1
)
call npm.cmd run dev
exit /b %errorlevel%
