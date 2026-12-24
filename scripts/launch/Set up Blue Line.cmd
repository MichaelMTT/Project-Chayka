@echo off
setlocal
cd /d "%~dp0..\.."
where node >nul 2>&1 || goto missing
where py >nul 2>&1 || goto missing
if not exist ".venv\Scripts\python.exe" py -3.12 -m venv .venv
if errorlevel 1 goto failed
.venv\Scripts\python.exe -m pip install -r requirements.txt
if errorlevel 1 goto failed
py -m pip install Pillow
if errorlevel 1 goto failed
call npm ci
if errorlevel 1 goto failed
where pwsh >nul 2>&1 || echo Install PowerShell 7 for simulation.
where tesseract >nul 2>&1 || echo Install Tesseract OCR for simulation.
call npm start
if errorlevel 1 goto failed
exit /b 0
:missing
echo Install Node 24 and Python 3.12 with the Windows py launcher.
:failed
echo Setup or launch stopped. See messages above.
pause
exit /b 1
