@echo off
cd /d "%~dp0"
echo Starte SecondHeart Live-Server auf http://127.0.0.1:5500 ...
echo Zum Beenden Strg+C druecken.
echo.
where npx >nul 2>&1
if %errorlevel%==0 (
  npx --yes live-server --port=5500
) else (
  start "" http://127.0.0.1:5500
  python -m http.server 5500
)
pause
