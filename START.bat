@echo off
title Hitster Happy Hardcore - Server
echo.
echo  Hitster Happy Hardcore Edition
echo  ================================
echo  De server wordt gestart...
echo  Open daarna: http://localhost:8888
echo.

:: Probeer Python 3
where python >nul 2>&1
if %ERRORLEVEL% == 0 (
    python server.py
    goto :end
)

:: Probeer python3
where python3 >nul 2>&1
if %ERRORLEVEL% == 0 (
    python3 server.py
    goto :end
)

:: Probeer py launcher
where py >nul 2>&1
if %ERRORLEVEL% == 0 (
    py server.py
    goto :end
)

echo  FOUT: Python niet gevonden!
echo  Installeer Python van https://python.org
echo  Of open index.html via VS Code Live Server.
echo.
pause
:end
