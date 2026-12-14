@echo off
cd /d %~dp0
call node tools\stop-old-server.js %1
if errorlevel 3 (pause & exit /b)
if not exist node_modules call npm install
call npm start
pause
