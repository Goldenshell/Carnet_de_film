@echo off
rem Lance le Carnet de films (double-clic ou "lancer.cmd" dans un terminal).
rem Options : -SansNavigateur, -Arreter. Voir scripts\lancer.ps1.
rem ExecutionPolicy Bypass ne vaut que pour ce script : aucun reglage de Windows n'est modifie.
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\lancer.ps1" %*
if errorlevel 1 pause
