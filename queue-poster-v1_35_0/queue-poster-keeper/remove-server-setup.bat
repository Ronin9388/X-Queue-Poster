@echo off
title Queue Poster - remove server setup
set "PYX="
py -3 -c "import sys" >nul 2>nul && set "PYX=py -3"
if not defined PYX python -c "import sys" >nul 2>nul && set "PYX=python"
if not defined PYX (
  echo Python 3 was not found, so there is nothing to undo.
  pause
  exit /b 1
)
%PYX% "%~dp0nqp_keeper.py" --stop
%PYX% "%~dp0nqp_keeper.py" --startup off
%PYX% "%~dp0setup-server.py" --remove
echo.
pause
