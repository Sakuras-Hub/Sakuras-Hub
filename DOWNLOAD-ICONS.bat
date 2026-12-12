@echo off
REM ============================================================
REM  Sakura's Hub - download every site icon (double-click this)
REM  Needs Python 3 from https://www.python.org (tick "Add to PATH").
REM  Takes 20-60 minutes the first time. Safe to stop and run again:
REM  it continues where it stopped and only fetches what is missing.
REM ============================================================
cd /d "%~dp0"
where py >nul 2>nul && (set PY=py) || (set PY=python)
echo Installing the one tool it needs (Pillow)...
%PY% -m pip install --quiet --upgrade pillow
if errorlevel 1 ( echo Could not install Pillow. Is Python installed? & pause & exit /b 1 )
echo.
echo Downloading icons (sites first, then public icon services for the ones that hide)...
%PY% scripts\tools\build_favicons.py --retry-failed
echo.
echo Rebuilding the section pages so they show the new icons...
%PY% scripts\tools\build-sections.py
echo.
echo Done. Upload / commit the "assets\favicons" and "sections" folders.
pause
