@echo off
setlocal
title Character Builder - 3D laptop setup
echo.
echo  Character Builder - 3D laptop setup
echo  This will ask for administrator rights and open a new window.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','\"%~dp0setup.ps1\"'"
if errorlevel 1 (
  echo.
  echo Could not start the setup with administrator rights.
  echo Right-click Setup.bat and choose "Run as administrator".
  pause
)
endlocal
