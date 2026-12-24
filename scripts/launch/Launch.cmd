@echo off
cd /d "%~dp0..\.."
call npm start -- --home
if errorlevel 1 pause

