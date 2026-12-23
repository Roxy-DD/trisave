@echo off
cd /d "%~dp0"
node server.js --mode=development --scenario=stress --open
if errorlevel 1 pause
