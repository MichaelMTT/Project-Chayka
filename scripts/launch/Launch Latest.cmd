@echo off
cd /d "%~dp0..\.."
call npm start -- --latest-checkpoint
if errorlevel 1 pause
