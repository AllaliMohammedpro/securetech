# =========================================================================
# [AppSec] Démarrage de l'émulateur local Google Cloud Firestore
# Compatible avec Java 17 LTS (Port 8085)
# =========================================================================
Write-Host "[AppSec] Démarrage de l'émulateur Firestore local..." -ForegroundColor Cyan
Set-Location -Path "$PSScriptRoot\..\..\firebase"
npx -y firebase-tools@13.11.0 emulators:start --only firestore --project securitetech
