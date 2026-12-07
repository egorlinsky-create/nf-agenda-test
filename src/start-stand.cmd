@echo off
cd /d "%~dp0"
title NF stand 5199
echo Stand: http://localhost:5199/?scene=agenda-live
echo Close this window to stop. Log: vite.log
node "C:\NF\node_modules\vite\bin\vite.js" --config vite.config.mjs > vite.log 2>&1
pause
