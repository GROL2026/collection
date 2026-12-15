@echo off
rem Refresh the bourbon label registry and publish it to the site folder.
rem   tools\refresh.bat          fix damaged rows, finish the crawl, rebuild, copy to collection-git   (first time)
rem   tools\refresh.bat update   weekly: fetch the last 60 days, rebuild, copy to collection-git
cd /d "%~dp0.."

if /i "%1"=="update" goto weekly

echo.
echo === Step 1 of 4: clean up damaged rows ===
py tools\cola_fetch.py repair
if errorlevel 1 goto fail

echo.
echo === Step 2 of 4: re-fetch from TTB (about 10 to 30 minutes; it retries by itself if TTB drops the connection; Ctrl+C is safe, run this again to resume) ===
py tools\cola_fetch.py run
if errorlevel 1 goto fail
goto build

:weekly
echo.
echo === Step 1 of 4: fetch the last 60 days from TTB ===
py tools\cola_fetch.py update
if errorlevel 1 goto fail
echo === Step 2 of 4: (not needed) ===

:build
echo.
echo === Step 3 of 4: build data\cola.json ===
py tools\export_cola.py
if errorlevel 1 goto fail

echo.
echo === Step 4 of 4: copy to the site folder (collection-git) ===
if not exist "..\collection-git\data" goto nosite
copy /Y data\cola.json ..\collection-git\data\cola.json
if errorlevel 1 goto fail
echo.
echo DONE. The site folder now has the new data\cola.json. Commit and push collection-git to publish it.
goto end

:nosite
echo Could not find ..\collection-git\data - copy data\cola.json there yourself.
goto end

:fail
echo.
echo STOPPED: a step failed (see the message above). Run tools\refresh.bat again to continue.
exit /b 1

:end
