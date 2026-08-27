@echo off
setlocal EnableExtensions

REM Descarga backups MySQL desde Marte a esta PC (copia fuera del servidor).
REM Usar en Programador de tareas: dias 1 y 15 de cada mes, ~04:00.

set "REPO=D:\Chamba\Repuestos\web"
set "LOG=%REPO%\backups\pull-backup.log"

if not exist "%REPO%\backups" mkdir "%REPO%\backups" 2>nul

cd /d "%REPO%" || (
  echo [%date% %time%] ERROR: no existe %REPO%>> "%LOG%"
  exit /b 1
)

where python >nul 2>&1
if errorlevel 1 (
  echo [%date% %time%] ERROR: python no esta en PATH>> "%LOG%"
  exit /b 1
)

echo.>> "%LOG%"
echo ===== %date% %time% =====>> "%LOG%"
python "%REPO%\scripts\pull-backup-from-marte.py" >> "%LOG%" 2>&1
set "ERR=%ERRORLEVEL%"

if %ERR% neq 0 (
  echo [%date% %time%] ERROR exit=%ERR%>> "%LOG%"
  exit /b %ERR%
)

echo [%date% %time%] OK>> "%LOG%"
exit /b 0
