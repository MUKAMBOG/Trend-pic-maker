@echo off
title Trend Pic Maker - Local Studio
cd /d "%~dp0"
echo Starting Trend Pic Maker on http://localhost:8080 ...
start "" http://localhost:8080
python -m http.server 8080
pause
