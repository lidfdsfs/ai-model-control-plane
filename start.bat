@echo off
cd /d "%~dp0"
node server.js
if errorlevel 1 (
  echo.
  echo [!] 未检测到 Node.js，请安装 Node 18+ 后重试。
  pause
)
