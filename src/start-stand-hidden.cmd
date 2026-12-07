@echo off
cd /d "%~dp0"
rem Hidden start of the stand: no window, log in vite.log. Stop: Task Manager - node.exe
start "" /min cmd /c "node "C:\NF\node_modules\vite\bin\vite.js" --config vite.config.mjs > vite.log 2>&1"
