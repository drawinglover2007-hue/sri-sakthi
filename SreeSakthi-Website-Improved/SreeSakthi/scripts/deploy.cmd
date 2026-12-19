@echo off
cd /d "%~dp0.."

echo [1/4] Checking Cloudflare login...
call npx wrangler whoami >nul 2>&1
if errorlevel 1 (
  call npx wrangler login
  if errorlevel 1 exit /b 1
)

echo [2/4] Building latest UI into Worker...
node scripts\embed.mjs
if errorlevel 1 exit /b 1

echo [3/4] Running D1 database migrations...
call npx wrangler d1 execute sreesakthi-dby --remote --yes --file=drizzle\0001_review.sql
call npx wrangler d1 execute sreesakthi-dby --remote --yes --file=drizzle\0002_accounts.sql
call npx wrangler d1 execute sreesakthi-dby --remote --yes --file=drizzle\0003_google.sql

echo [4/4] Deploying to Cloudflare Workers...
call npx wrangler deploy
pause
