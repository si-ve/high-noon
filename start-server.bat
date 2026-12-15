@echo off
cd /d %~dp0
call node tools\stop-old-server.js %1
if errorlevel 3 (pause & exit /b)
if not exist node_modules call npm install
rem after an update the list of libraries may have changed: install again when the lock file is newer
powershell -NoProfile -Command "if ((Get-Item package-lock.json).LastWriteTime -gt (Get-Item node_modules\.package-lock.json).LastWriteTime) { exit 1 }"
if errorlevel 1 call npm install
call npm start
pause
