@echo off
title Automaticky organizator souboru
cd /d "%~dp0"

set "PY="
python --version >nul 2>nul && set "PY=python"
if not defined PY ( py --version >nul 2>nul && set "PY=py" )
if not defined PY (
  echo Python nebyl nalezen. Nainstaluj ho z https://www.python.org/downloads/
  echo a pri instalaci zaskrtni "Add Python to PATH".
  pause
  exit /b 1
)

%PY% -c "import flask" >nul 2>nul
if errorlevel 1 (
  echo Instaluji potrebne knihovny ^(Flask^)...
  %PY% -m pip install -r requirements.txt
  if errorlevel 1 (
    echo Instalace selhala. Zkontroluj pripojeni k internetu.
    pause
    exit /b 1
  )
)

%PY% -c "import PIL" >nul 2>nul
if errorlevel 1 %PY% -m pip install pillow >nul 2>nul

%PY% app.py
if errorlevel 1 pause
