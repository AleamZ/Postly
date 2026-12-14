@echo off
setlocal
cd /d "%~dp0"
set "POSTLY_NODE=node"
if exist "%LOCALAPPDATA%\nvm\v22.22.2\node.exe" set "POSTLY_NODE=%LOCALAPPDATA%\nvm\v22.22.2\node.exe"
"%POSTLY_NODE%" launch.js
if errorlevel 1 pause
