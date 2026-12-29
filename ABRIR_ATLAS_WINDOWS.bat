@echo off
cd /d "%~dp0"
echo Atlas termico de Zaragoza V4 - revision local, no publicar.
where py >nul 2>nul
if errorlevel 1 (
  where python >nul 2>nul
  if errorlevel 1 (
    echo Instala Python 3 desde python.org y vuelve a ejecutar este archivo.
    pause
    exit /b 1
  )
  echo Abre http://localhost:8000/ en tu navegador cuando arranque el servidor.
  python -m http.server 8000 --bind 127.0.0.1 --directory docs
) else (
  echo Abre http://localhost:8000/ en tu navegador cuando arranque el servidor.
  py -m http.server 8000 --bind 127.0.0.1 --directory docs
)
pause
