@echo off
cd /d "%~dp0"
node server.js --mode=development --open
if errorlevel 1 pause
