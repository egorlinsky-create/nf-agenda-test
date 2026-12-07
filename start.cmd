@echo off
rem Local preview: http://localhost:5199/?scene=agenda-live  (variant B: add &v=period)
cd /d "%~dp0src"
if not exist node_modules mklink /J node_modules "C:\NF\node_modules" >nul
title NF test stand 5199
node "C:\NF\node_modules\vite\bin\vite.js" --config vite.config.mjs
pause
