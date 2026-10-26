# ==============================================================================
# SECURETECH — Installation du Hook Pre-commit Gitleaks (PowerShell)
# ==============================================================================
$ErrorActionPreference = "Stop"

if (-not (Test-Path ".git")) {
    Write-Error "[-] Ce script doit être exécuté à la racine du dépôt git."
    exit 1
}

$hooksDir = ".git/hooks"
$preCommitFile = "$hooksDir/pre-commit"

if (-not (Test-Path $hooksDir)) {
    New-Item -ItemType Directory -Path $hooksDir -Force | Out-Null
}

$hookContent = @'
#!/usr/bin/env bash
# Pre-commit hook: scan de secrets avec Gitleaks avant commit
echo "[*] [AppSec] Exécution du scan de secrets pre-commit..."

if command -v gitleaks &> /dev/null; then
  gitleaks protect --staged --config="devops/security/.gitleaks.toml" --verbose
  if [ $? -ne 0 ]; then
    echo "[-] [AppSec ALERTE] Commit refusé : Gitleaks a détecté un secret ou une clé sensible !"
    exit 1
  fi
  echo "[+] [AppSec] Aucun secret détecté dans le commit."
else
  echo "[!] [AppSec AVERTISSEMENT] Gitleaks n'est pas installé sur votre machine."
  echo "    Veuillez installer gitleaks pour empêcher la fuite accidentelle de clés."
fi
exit 0
'@

Set-Content -Path $preCommitFile -Value $hookContent -NoNewline
Write-Host "[+] Hook pre-commit installé avec succès dans $preCommitFile" -ForegroundColor Green
