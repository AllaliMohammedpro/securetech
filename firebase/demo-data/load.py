"""Recharge les données de démonstration (catégories, produits, avis) dans l'émulateur Firestore local.
Usage : python load.py   (émulateur démarré sur 127.0.0.1:8085)
Ne touche pas aux utilisateurs : le compte admin est recréé par le backend au démarrage."""
import json, os, urllib.request

EMU = "http://127.0.0.1:8085/v1/projects/securitetech/databases/(default)/documents"
HERE = os.path.dirname(os.path.abspath(__file__))

for col in ("categories", "products", "reviews"):
    with open(os.path.join(HERE, col + ".json"), encoding="utf-8") as f:
        docs = json.load(f)
    for d in docs:
        req = urllib.request.Request("%s/%s/%s" % (EMU, col, d["id"]), data=json.dumps({"fields": d["fields"]}).encode(),
                                     method="PATCH", headers={"Content-Type": "application/json", "Authorization": "Bearer owner"})
        urllib.request.urlopen(req, timeout=30).read()
    print(col, len(docs))
