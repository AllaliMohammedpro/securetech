@echo off
echo =========================================================================
echo [AppSec] Demarrage de l'emulateur local Google Cloud Firestore
echo Compatible avec Java 17 LTS (Port 8085)
echo =========================================================================
cd /d "%~dp0\..\..\firebase"
npx -y firebase-tools@13.11.0 emulators:start --only firestore --project securitetech
