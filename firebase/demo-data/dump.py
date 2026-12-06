"""Sauvegarde les produits, catégories et avis de l'émulateur Firestore local dans des fichiers JSON.
Usage : python dump.py   (émulateur démarré sur 127.0.0.1:8085)"""
import json, os, urllib.request

EMU = "http://127.0.0.1:8085/v1/projects/securitetech/databases/(default)/documents"
HERE = os.path.dirname(os.path.abspath(__file__))

for col in ("categories", "products", "reviews"):
    docs, token = [], None
    while True:
        url = "%s/%s?pageSize=300" % (EMU, col) + ("&pageToken=" + token if token else "")
        req = urllib.request.Request(url, headers={"Authorization": "Bearer owner"})
        data = json.load(urllib.request.urlopen(req, timeout=30))
        docs += [{"id": d["name"].rsplit("/", 1)[1], "fields": d["fields"]} for d in data.get("documents", [])]
        token = data.get("nextPageToken")
        if not token:
            break
    with open(os.path.join(HERE, col + ".json"), "w", encoding="utf-8") as f:
        json.dump(docs, f, ensure_ascii=False, indent=1)
    print(col, len(docs))
