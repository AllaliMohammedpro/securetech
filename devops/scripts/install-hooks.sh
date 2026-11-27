#!/usr/bin/env bash
# ==============================================================================
# SECURETECH — Installation du Hook Pre-commit Gitleaks
# ==============================================================================
set -e

HOOKS_DIR=".git/hooks"
PRE_COMMIT_FILE="${HOOKS_DIR}/pre-commit"

if [ ! -d ".git" ]; then
  echo "[-] Erreur : Ce script doit être exécuté à la racine du dépôt git."
  exit 1
fi

mkdir -p "${HOOKS_DIR}"

cat << 'EOF' > "${PRE_COMMIT_FILE}"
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
EOF

chmod +x "${PRE_COMMIT_FILE}"
echo "[+] Hook pre-commit installé avec succès dans ${PRE_COMMIT_FILE}"
