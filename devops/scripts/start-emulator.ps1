# =========================================================================
# [AppSec] Démarrage de l'émulateur local Google Cloud Firestore
# Compatible avec Java 17 LTS (Port 8085)
# Recharge automatiquement le catalogue de démonstration (firebase/demo-data)
# =========================================================================
Write-Host "[AppSec] Démarrage de l'émulateur Firestore local..." -ForegroundColor Cyan

# Chargement des données de démonstration en arrière-plan dès que l'émulateur répond
Start-Process powershell -WindowStyle Hidden -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "$PSScriptRoot\load-demo-data.ps1"

Set-Location -Path "$PSScriptRoot\..\..\firebase"
if (Get-Command firebase -ErrorAction SilentlyContinue) {
    firebase emulators:start --only firestore --project securitetech
} else {
    npx -y firebase-tools@13.11.0 emulators:start --only firestore --project securitetech
}
