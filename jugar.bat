@echo off
title Kerstspel
cd /d "%~dp0"
set PIN=1234
echo Arrancando Kerstspel... (no cierres esta ventana durante la fiesta)
node server.js
pause
