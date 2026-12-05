#!/usr/bin/env bash
# Publication unique « Soroban : à télécharger » (tag derniere-version) : créée si elle manque, et son titre
# et sa description remis à jour à chaque fois (appelé par chaque job). Elle ne garde que deux fichiers :
# le .exe Windows de la version courante et Soroban.html.
TITRE="Soroban : à télécharger"
NOTES="Les deux fichiers de la dernière version, reconstruits à chaque mise à jour. Windows : Soroban-…-Windows.exe (double-clic, aucune installation). Tous systèmes : Soroban.html (s'ouvre dans le navigateur)."
for essai in 1 2 3; do
  if gh release view derniere-version >/dev/null 2>&1 || gh release create derniere-version --title "$TITRE" --notes "$NOTES"; then
    gh release edit derniere-version --title "$TITRE" --notes "$NOTES" >/dev/null 2>&1 || true
    exit 0
  fi
  sleep 5
done
gh release view derniere-version >/dev/null 2>&1
