@echo off
cd /d "%~dp0..\.."
call npm start -- --home --october
if errorlevel 1 pause

