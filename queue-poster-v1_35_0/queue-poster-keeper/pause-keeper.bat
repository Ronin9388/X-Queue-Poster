@echo off
title Queue Poster - pause the keeper
set "PYX="
py -3 -c "import sys" >nul 2>nul && set "PYX=py -3"
if not defined PYX python -c "import sys" >nul 2>nul && set "PYX=python"
if not defined PYX (
  echo Python 3 was not found. Install it from python.org ^(tick "Install for me only", no admin needed^).
  pause
  exit /b 1
)
set "M=%~1"
if "%M%"=="" set "M=60"
%PYX% "%~dp0nqp_keeper.py" --pause %M%
echo.
pause
