@echo off
chcp 65001 >nul
title CalcCraft - Higher Math Intuition Lab
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [CalcCraft] Node.js was not found in PATH. Please install Node.js 18+ first.
  pause
  exit /b 1
)

if not exist "%~dp0node_modules" (
  echo [CalcCraft] Installing dependencies for the first time...
  call npm install
  if errorlevel 1 (
    echo [CalcCraft] npm install failed.
    pause
    exit /b 1
  )
)

node "%~dp0scripts\launch.mjs" %*
if errorlevel 1 (
  echo.
  echo [CalcCraft] Launcher exited with an error.
  pause
)
