@echo off
cd /d "%~dp0"
call npm run match:offline
if errorlevel 1 (pause & exit /b 1)
start "" "dist\Blue Line Match.html"
