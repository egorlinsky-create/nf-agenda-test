@echo off
cd /d "%~dp0"
title NF test build
echo Building test site to dist-test ...
node "C:\NF\node_modules\vite\bin\vite.js" build --config vite.test.config.mjs > build-test.log 2>&1
if errorlevel 1 (echo FAILED, see build-test.log) else (echo DONE: dist-test)
pause
