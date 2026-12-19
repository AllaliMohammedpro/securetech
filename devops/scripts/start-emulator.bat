@echo off
echo =========================================================================
echo [AppSec] Demarrage de l'emulateur local Google Cloud Firestore
echo Compatible avec Java 17 LTS (Port 8085)
echo Le catalogue de demonstration (firebase\demo-data) est recharge automatiquement
echo =========================================================================
start "" /b powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0load-demo-data.ps1"
cd /d "%~dp0\..\..\firebase"
where firebase >nul 2>nul
if %errorlevel%==0 (
  firebase emulators:start --only firestore --project securitetech
) else (
  npx -y firebase-tools@13.11.0 emulators:start --only firestore --project securitetech
)
