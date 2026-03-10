# Backend (patch)

Ce backend est aligné avec la base PostgreSQL fournie (tables: rapport, version_rapport, message, notification).

## Fonctionnalités ajoutées / corrigées
- ✅ Accès fichiers rapports (étudiant + encadrant)
  - Liste des rapports inclut la dernière version
  - Endpoints pour lister les versions
  - Endpoints sécurisés pour consulter (inline PDF) et télécharger (PDF/DOC/DOCX)
- ✅ Messagerie étudiant ↔ encadrant
  - Conversations, messages, envoi, lecture (lu)
  - Notifications automatiques sur chaque nouveau message
- ✅ Notifications sur dépôt de rapport
- ✅ Reset password **sans table supplémentaire** (token JWT lié au hash du mot de passe)

## Endpoints principaux
### Étudiant
- `GET /etudiant/rapports`
- `GET /etudiant/rapports/:id`
- `GET /etudiant/rapports/:id/versions`
- `GET /etudiant/rapports/:id/file?disposition=inline|download`
- `GET /etudiant/versions/:id/file?disposition=inline|download`
- `GET /etudiant/conversations`
- `GET /etudiant/messages?with=<id_encadrant>`
- `POST /etudiant/messages { id_encadrant, texte_message }`
- `PUT /etudiant/messages/read-all?with=<id_encadrant>`
- `GET /etudiant/notifications`

### Encadrant
- `GET /encadrant/rapports`
- `GET /encadrant/rapports/:id`
- `GET /encadrant/rapports/:id/versions`
- `GET /encadrant/rapports/:id/file?disposition=inline|download`
- `GET /encadrant/versions/:id/file?disposition=inline|download`
- `GET /encadrant/conversations`
- `GET /encadrant/messages?with=<id_etudiant>`
- `POST /encadrant/messages { id_etudiant, texte_message }`
- `PUT /encadrant/messages/read-all?with=<id_etudiant>`
- `GET /encadrant/notifs`

## Notes
- Les fichiers sont stockés dans `uploads/rapports/` et le chemin est sauvegardé dans `version_rapport.fichier_path`.
- `app.js` expose aussi `GET /uploads/...` en statique, mais les dashboards doivent utiliser **les endpoints sécurisés** ci-dessus.
