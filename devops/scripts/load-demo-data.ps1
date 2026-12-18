# =========================================================================
# [Demo] Recharge automatiquement le catalogue de démonstration
# (catégories, produits, avis) dans l'émulateur Firestore local.
# Attend que l'émulateur réponde sur 127.0.0.1:8085, puis lance load.py.
# Les données sont dans firebase/demo-data/*.json (aucun secret, aucun utilisateur).
# =========================================================================
$demo = Join-Path $PSScriptRoot "..\..\firebase\demo-data"
$log = Join-Path $demo "load.log"

$python = Get-Command python -ErrorAction SilentlyContinue
if (-not $python) { $python = Get-Command py -ErrorAction SilentlyContinue }
if (-not $python) {
    "Python introuvable : données de démonstration non chargées." | Out-File $log -Encoding utf8
    exit 1
}

for ($i = 0; $i -lt 120; $i++) {
    try {
        $c = New-Object System.Net.Sockets.TcpClient
        $c.Connect("127.0.0.1", 8085)
        $c.Close()
        break
    } catch { Start-Sleep -Seconds 2 }
}

& $python.Source (Join-Path $demo "load.py") *>&1 | Out-File $log -Encoding utf8
