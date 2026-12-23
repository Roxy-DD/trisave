@echo off
cd /d "%~dp0"
node server.js --mode=production --open
if errorlevel 1 pause
