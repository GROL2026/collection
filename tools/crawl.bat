@echo off
rem Full pipeline: build DB, crawl TTB COLA (resumable), rebuild the site catalog.
cd /d "%~dp0.."
python tools\init_db.py
python tools\cola_fetch.py %*
python tools\export_site.py
echo.
echo Done. To publish: git add data\bottles.json ^& git commit -m "Update catalog" ^& git push
