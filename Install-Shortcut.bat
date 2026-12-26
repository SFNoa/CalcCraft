@echo off
chcp 65001 >nul
title Install CalcCraft Shortcut
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-shortcut.ps1"
echo.
pause
