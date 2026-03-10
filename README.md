# Backend PFE-Rapports (Express + PostgreSQL)

## 1) Prérequis
- Node.js 18+
- PostgreSQL 13+

## 2) Restaurer la base de données (dump `data.sql`)
> Ton fichier `data.sql` est un dump **Custom (PGDMP)**.

### Option A — pgAdmin (le plus simple)
1. Crée une base **vide** (ex: `pfe_rapports`).
2. Clic droit sur la base → **Restore...**
3. Choisis le fichier `data.sql`
4. Lance Restore.

### Option B — Ligne de commande
```bash
createdb -U postgres pfe_rapports
pg_restore -U postgres -d pfe_rapports -c data.sql
```

## 3) Configuration
1. Copie `.env.example` → `.env`
2. Remplis : `DB_*`, `JWT_SECRET`, `FRONTEND_BASE_URL`.

## 4) Installer / Lancer
```bash
npm install
npm run dev
# ou
npm start
```
API: `http://localhost:3000`

## 5) Upload rapports (dépôt)
- Champ fichier: **file** (multipart/form-data)
- Formats acceptés: **PDF / DOC / DOCX**
- Taille max: **20MB**

Le backend crée automatiquement le dossier: `uploads/rapports`.

## 6) Endpoints ajoutés
### Auth
- `POST /auth/forgot-password` `{ email }`
- `POST /auth/reset-password` `{ token, password }`

> Reset password **stateless**: aucun ajout de table DB.

### Étudiant
- `GET /etudiant/conversations`
- `GET /etudiant/messages?with=<id_encadrant>`
- `POST /etudiant/messages` `{ id_encadrant, texte_message }`
- `PUT /etudiant/messages/:id/read`
- `PUT /etudiant/messages/read-all?with=<id_encadrant>`
- `GET /etudiant/notifications`

### Encadrant
- `GET /encadrant/conversations`
- `GET /encadrant/messages?with=<id_etudiant>`
- `POST /encadrant/messages` `{ id_etudiant, texte_message }`
- `PUT /encadrant/messages/:id/read`
- `PUT /encadrant/messages/read-all?with=<id_etudiant>`
- `GET /encadrant/notifs`

## 7) Notes
- Notifications créées automatiquement sur:
  - nouveau message
  - nouveau dépôt de rapport
  - validation/retour d'un rapport (déjà présent)

