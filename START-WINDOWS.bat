@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Node.js is required for the local server. Install Node.js LTS from https://nodejs.org/ and run this file again.
 pause
 exit /b 1
)
set PORT=4173
start "Personal Exam Browser" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:4173/"
node server.mjs
pause
