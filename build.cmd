@echo off
rem Test build into docs. Product components are read from C:\NF (read-only).
cd /d "%~dp0src"
if not exist node_modules mklink /J node_modules "C:\NF\node_modules" >nul
title NF test build
echo Building to docs ...
node "C:\NF\node_modules\vite\bin\vite.js" build --config vite.test.config.mjs > ..\build.log 2>&1
if errorlevel 1 (echo FAILED, see build.log) else (echo DONE: docs)
pause
