@echo off
setlocal
cd /d "%~dp0"

if not exist .env (
  copy .env.example .env >nul
  echo Created .env. Please set ADMIN_TOKEN before using /admin.
)

call npm config set registry https://registry.npmmirror.com
call npm install
if errorlevel 1 exit /b %errorlevel%

call npm run build
if errorlevel 1 exit /b %errorlevel%

call npm run start
