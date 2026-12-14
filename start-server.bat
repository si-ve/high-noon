@echo off
cd /d %~dp0
call node tools\stop-old-server.js
if not exist node_modules call npm install
call npm start
pause
