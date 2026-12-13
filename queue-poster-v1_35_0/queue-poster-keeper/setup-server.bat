@echo off
title Queue Poster - one-time server setup
set "PYX="
py -3 -c "import sys" >nul 2>nul && set "PYX=py -3"
if not defined PYX python -c "import sys" >nul 2>nul && set "PYX=python"
if not defined PYX (
  echo Python 3 was not found. Install it from python.org ^(tick "Install for me only", no admin needed^), then run this again.
  pause
  exit /b 1
)
%PYX% "%~dp0setup-server.py" %*
echo.
pause
