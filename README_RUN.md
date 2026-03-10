# Exécution (Windows / Linux)

## 1) Préparer la base PostgreSQL (EXISTANTE)
- Importer ton `data.sql` dans PostgreSQL (pgAdmin ou psql).
- Vérifie que la DB contient les tables : `rapport`, `version_rapport`, `message`, `notification`, `etudiant`, `encadrant`.

## 2) Config Backend (port 3000)
Dans le dossier racine (backend), édite `.env` :
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`

### Lancer le backend
```bash
cd nom_projet_backend
npm install
npm run dev
```
Le backend écoute sur `http://127.0.0.1:3000`.

## 3) Config Frontend (port 5173)
Dans `vue-project`, tu as un `.env` :
- `VITE_API_BASE_URL=http://127.0.0.1:3000`

### Lancer le frontend
```bash
cd vue-project
npm install
npm run dev
```
Ouvrir `http://localhost:5173`.

## 4) Les fonctionnalités ajoutées
- ✅ Consultation / téléchargement des PDF (étudiant + encadrant) via endpoints sécurisés.
- ✅ Historique des versions + consultation/téléchargement par version.
- ✅ Dépôt d'une nouvelle version (PDF) quand statut = `retour` (étudiant).
- ✅ Messagerie étudiant ↔ encadrant + notifications sur nouveaux messages.
- ✅ Notifications sur dépôt de rapport (déjà câblé côté backend).
- ✅ Reset password (sans création de table): lien signé JWT (TTL configurable).

## 5) Reset Password (PRO)
- Depuis l'écran **Connexion** → “Mot de passe oublié ?”
- Étape 1: entre ton email → le backend répond toujours “Si un compte existe…”.
- En mode DEV, le backend affiche le lien dans la console, et peut aussi renvoyer `debugResetLink`.

Variables optionnelles `.env` (backend):
- `FRONTEND_BASE_URL=http://localhost:5173`
- `RESET_TOKEN_TTL_MIN=30`
- `RESET_DEBUG=1` (pour exposer `debugResetLink` dans la réponse)

## 6) Important
- Les rapports sont **PDF uniquement**.
- L'accès direct à `/uploads/rapports/*` est bloqué (pro).
  Il faut passer par les routes sécurisées (`/etudiant/.../file` ou `/encadrant/.../file`).
