# SanSpo — Suivi sport et santé

Web app installable (PWA) pour suivre le sport et la santé sur un Pixel 8, entièrement hors ligne.
Les données restent sur le téléphone (IndexedDB) : aucun serveur, aucun compte, aucune ressource externe.

## Organisation du dossier

```
docs/                  ← l'app elle-même (le seul dossier publié sur GitHub Pages)
  index.html           page unique
  version.js           numéro de version : À AUGMENTER À CHAQUE PUBLICATION
  sw.js                service worker (fonctionnement hors ligne, mises à jour)
  manifest.webmanifest description pour l'installation
  css/app.css          styles (mode clair et sombre automatiques)
  icons/               icônes (générées par tools/make_icons.py)
  js/
    app.js             démarrage, navigation, bandeaux
    store.js, db.js    données (mémoire + IndexedDB)
    migrations.js      conversions de données entre versions
    time.js            dates à l'heure de Paris
    model.js           règles métier (poids, repères, traitements, références)
    exporter.js        export Markdown pour Claude coach
    backup.js          sauvegarde / restauration JSON versionnée
    ui.js, nav.js      composants d'interface
    views/             écrans : cardio, muscu, sports, sante, plus
tests/logic.test.mjs   tests de la logique (Node, déjà installé)
tools/serve.py         serveur local de test (Python, déjà installé)
tools/make_icons.py    génération des icônes PNG
```

## Tester sur le PC

```bash
python tools/serve.py
```

Puis ouvrir http://localhost:8000/ dans Chrome. Avec les outils de développement (F12), le mode
« appareil » (Ctrl+Maj+M) simule le téléphone. Le serveur n'écoute que sur le PC lui-même.

Tests automatiques de la logique (dates, export, sauvegarde…) :

```bash
node --test tests/logic.test.mjs
```

## Publier sur GitHub Pages

Première fois (compte GitHub nécessaire) :

1. Sur github.com, créer un dépôt **public** (ex. `sanspo`), sans README.
2. Dans ce dossier :
   ```bash
   git init
   git add .
   git commit -m "SanSpo 1.0.0"
   git branch -M main
   git remote add origin https://github.com/VOTRE-COMPTE/sanspo.git
   git push -u origin main
   ```
3. Sur GitHub : **Settings › Pages › Build and deployment** : Source « Deploy from a branch »,
   branche `main`, dossier **`/docs`**, puis Save.
4. Après une à deux minutes, l'app est à l'adresse `https://VOTRE-COMPTE.github.io/sanspo/`.

Le cahier des charges est exclu du dépôt par `.gitignore` (un dépôt public est visible de tous).
Seul le code est publié, jamais les données.

## Installer sur le Pixel

Ouvrir l'adresse dans Chrome, puis menu ⋮ › **Installer l'application** (ou « Ajouter à l'écran d'accueil »).

## Publier une mise à jour

1. Modifier le code, tester sur le PC.
2. Augmenter le numéro dans `docs/version.js` (ex. `1.0.0` → `1.0.1`). **Indispensable** : c'est ce
   changement qui fait télécharger la nouvelle version par le téléphone.
3. `git commit -am "…"` puis `git push`.

Au lancement suivant, le téléphone télécharge la nouvelle version en arrière-plan ; un bandeau propose
de recharger, sinon elle s'applique au lancement d'après. Les données ne sont jamais touchées.

Si la structure des données change : augmenter `SCHEMA_VERSION` dans `docs/js/migrations.js` et y
ajouter une étape de conversion. Elle s'applique au démarrage et aux anciennes sauvegardes restaurées.
