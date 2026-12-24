@echo off
cd /d "%~dp0"
call npm run franchise
if errorlevel 1 pause
