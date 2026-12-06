# Déploiement — LesExpats / OMEGA (bêta zéro-coût)

La procédure complète et à jour est dans **[docs/ai-coo/BETA_DEPLOYMENT_RUNBOOK.md](docs/ai-coo/BETA_DEPLOYMENT_RUNBOOK.md)**.

Résumé de l'architecture (0 USD/mois avant le premier paiement client) :

| Composant | Service | Fichier |
|---|---|---|
| Frontend Next.js | Netlify Free (usage commercial autorisé) | `netlify.toml` |
| API Express + Socket.io | Render Free, Frankfurt (Docker) | `render.yaml`, `backend/Dockerfile` |
| PostgreSQL | Neon Free, Frankfurt (PG 18) | `backend/prisma/migrations/` |
| CI / migrations / santé / sauvegardes | GitHub Actions | `.github/workflows/*.yml` |

Règles :
- **Jamais** de `prisma db push --accept-data-loss` ni de seed au démarrage. Les migrations
  s'appliquent explicitement (workflow manuel « DB migrate » ou `npm run db:migrate:deploy`).
- Le seed ne s'exécute qu'à la main, et refuse la production sauf `ALLOW_PROD_SEED=true`
  (contenu uniquement, aucun compte admin/démo).
- Les health checks utilisent `/api/live` (sans base de données) pour laisser Neon s'endormir.
- Aucun secret dans le dépôt (il est **public**).

Développement local : voir `README.md` (Docker Compose lance un service `migrate` avant l'API).
