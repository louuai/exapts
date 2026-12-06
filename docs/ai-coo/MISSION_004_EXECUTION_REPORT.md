# MISSION_004_EXECUTION_REPORT.md — Exécution zéro-coût (LesExpats / OMEGA)

**Date :** 2026-12-06 · **Branche locale :** `infra/zero-cost-beta` (créée depuis `main` @ `6d0dc6e`)
**Opérations externes effectuées :** aucune (pas de push, pas de compte, pas de déploiement, pas de migration distante). Supabase n'a pas été touché.

## 1. Audit du code réel : état constaté

| Domaine | Constat | Statut |
|---|---|---|
| Dépôt GitHub | **Public**. `backend/.env.example` contient une vraie URL Redis Upstash avec mot de passe (commit `918fc3c`, 21/05/2026) | **Bloquant sécurité.** Retirée de la branche ; **révocation à faire par le CEO** |
| Persistance | PostgreSQL via Prisma 5.22 ; schéma appliqué par `db push --accept-data-loss` à chaque boot, aucune migration | Corrigé |
| Seed | Exécuté à chaque boot ; `upsert` qui réinitialise `admin@omega.mu` / `admin1234` | Corrigé |
| Docker | `NODE_ENV=production` avant `npm install`, donc la CLI Prisma (devDependency) manquait et `npx prisma` récupérait une version non verrouillée ; pas de lockfile dans le contexte `backend/` | Corrigé |
| Variables booléennes | `z.coerce.boolean()` transformait `"false"` en `true` | Corrigé |
| Health | `/api/health` interrogeait la base (réveil de Neon) et renvoyait le texte de l'erreur DB | Corrigé (`/api/live` ajouté) |
| CORS | Tout `*.vercel.app` était accepté ; Socket.io lisait la variable sans contrôle | Corrigé |
| Cache sans Redis | Store mémoire sans TTL ; `invalidate()` sans effet, donc facettes et catégories figées | Corrigé |
| Jobs sans Redis | Notifications « nouveau bien » et « onboarding » perdues | Corrigé (exécution inline) |
| Chat des leads | `/my-chats` se basait sur l'email non vérifié du compte (fuite) ; le chat public était accessible avec id + email | Corrigé (jeton secret + propriétaire du lead) |
| Notes admin des leads | Modifier les notes **écrasait la conversation** lead ↔ partenaire | Corrigé |
| Inscription admin | Le frontend appelait `/api/admin/register` alors que la route est `/api/auth/admin/register`, donc **404** | Corrigé |
| Données mock | Fausses annonces affichées quand l'API est injoignable | Désactivées en production |
| Réveil du backend gratuit | Aucun retour visuel | Bandeau + nouvelles tentatives ajoutés |
| Emails | Resend non configuré ; tous les emails sont journalisés seulement | Limitation acceptée (voir §5) |
| Images | Data-URL en base sans Cloudinary | Inchangé (Cloudinary après accord du CEO) |
| Inutile pour la bêta | `backend/src/data/store.js` (code mort), `backend/vercel.json`, application mobile | Non modifiés (pas de suppression sans autorisation) |

## 2. Modifications effectuées (48 fichiers)

**Backend**
- `prisma/schema.prisma` : `directUrl`, `Lead.userId` (relation vers `User`), `Lead.chatToken @unique`.
- `prisma/migrations/20261206000000_init` : schéma de `main`, identique à l'existant.
- `prisma/migrations/20261206000100_lead_chat_privacy` : colonnes, index, FK, et un jeton aléatoire pour chaque lead existant.
- `prisma/seed.js` : refuse la production sauf `ALLOW_PROD_SEED=true`. Il ne fait plus que créer (`update: {}`), et en production n'insère que du contenu : ni admin, ni démo, ni leads.
- `Dockerfile` : `npm ci --omit=dev`, `prisma generate` épinglé, `CMD node src/server.js`, HEALTHCHECK sur `/api/live`. **Aucune migration ni aucun seed au démarrage.** `.dockerignore` mis à jour.
- `package.json` : versions exactes, `prisma` passé en dépendance, scripts `db:migrate:deploy` / `db:migrate:status` / `test`, suppression de `db:setup`. Nouveau `package-lock.json` autonome.
- `src/lib/env.js` : `parseBool` strict, `DIRECT_URL`, `CORS_ORIGIN_REGEX`, `LEAD_CHAT_ALLOW_EMAIL_ONLY`.
- `src/lib/cors.js` (nouveau) : liste d'origines unique pour Express et Socket.io.
- `src/server.js` : `/api/live` (sans DB, avant la redirection HTTPS), `/api/health` qui renvoie 503 sans détail en cas d'échec, arrêt propre sur SIGTERM.
- `src/lib/redis.js` : store mémoire avec TTL et motifs glob.
- `src/lib/queue.js` et `src/workers/notification-jobs.js` (nouveau) : jobs de notification exécutés inline quand Redis est désactivé.
- `src/routes/leads.js` : jeton de chat, `userId` du créateur, `/my-chats` par propriétaire, fusion des notes admin.
- `src/lib/socket.js` : secret JWT validé et CORS partagé.
- `.env.example` : réécrit, sans aucun secret.
- `test/helpers.js`, `test/api.test.js`, `test/ops.test.js` (nouveaux) : 20 tests d'intégration.

**Frontend**
- `lib/api.js` : bandeau de réveil, nouvelles tentatives sur les GET, route admin corrigée, `createLead` authentifié si l'utilisateur est connecté, chat par jeton.
- `components/feature/ApiStatusBanner.jsx` (nouveau), ajouté dans `app/layout.jsx`.
- `lib/mock-fallback.js` : données vides en production (sauf `NEXT_PUBLIC_ENABLE_MOCKS=true`).
- `app/lead-chat/[id]/page.jsx`, `app/(app)/messages/page.jsx`, `app/partner/dashboard/page.jsx`, `components/feature/ServiceQuoteModal.jsx` : liens `?token=` au lieu de `?email=`.
- `package.json` (versions exactes), nouveau `package-lock.json` autonome (pour Netlify), `.env.example`.

**Déploiement / ops** : `render.yaml`, `netlify.toml`, `.github/workflows/{ci,db-migrate,health,db-backup}.yml`, `scripts/backup-neon.ps1`, `docker-compose.yml` (service `migrate` séparé, secrets locaux valides, health sur `/api/live`), `DEPLOYMENT.md`, `README.md` (comptes démo réservés au local), `docs/ai-coo/BETA_DEPLOYMENT_RUNBOOK.md`.

## 3. Tests réellement exécutés

Environnement : Node 22, PostgreSQL 16 local, API lancée en **`NODE_ENV=production`** avec `REDIS_DISABLED=true`, `TRUST_PROXY`, `FORCE_HTTPS` et `BCRYPT_ROUNDS=10`.

| Test | Résultat |
|---|---|
| `npm ci` backend (lockfile racine + lockfile autonome) | ✅ |
| `prisma validate` / `generate` / `migrate deploy` sur base neuve / dérive schéma ↔ migrations | ✅ (aucune dérive) |
| Migration d'une base existante créée par `db push` (resolve init + deploy), lead conservé et jeton attribué | ✅ |
| Suite d'intégration : **20/20** (live, health, redirection HTTPS, inscription/connexion/JWT, doublon, autorisations admin + step-up, CORS, chat par jeton, `/my-chats`, notes admin, notifications inline + cache sans Redis, mot de passe oublié sans email, erreurs sans stack, persistance après redémarrage, refus des secrets faibles, base injoignable, garde-fous du seed, absence de dérive) | ✅ **20 pass, 0 fail** (exécutée deux fois, dont une sur base neuve) |
| Socket.io : JWT valide accepté, JWT falsifié et absence de JWT refusés | ✅ (vérification manuelle) |
| Install `--omit=dev` + `prisma generate` + démarrage production depuis le lockfile autonome (étapes du Dockerfile) | ✅ |
| Build frontend (workspace) + `next lint` | ✅ (1 avertissement `<img>` existant) |
| Build frontend isolé depuis `frontend/package-lock.json` (simulation Netlify) | ✅ |
| Garde-fous CI (pas de `db push`/seed dans l'image, pas de secret) ; le garde-fou secret détecte bien la fuite de `main` | ✅ |
| **`docker build`** | ❌ **Non exécuté** : Docker Hub est bloqué par le proxy de l'environnement de travail. Le job `backend-image` de la CI GitHub le fera |
| Déploiement Render / Netlify / Neon | Non exécutés (opérations externes, confirmation du CEO requise) |

## 4. Fonctionnalités opérationnelles (bêta)

Inscription, connexion et profil ; admin avec step-up ; portail partenaire ; immobilier (liste, filtres, détail, favoris, visites, demandes) ; guides ; annuaire de services et devis ; communauté (posts, commentaires, likes, follows) ; événements, bons plans, location de voitures ; leads avec scoring et notification admin ; chat lead ↔ partenaire sécurisé ; onboarding et matching ; notifications in-app (y compris « nouveau bien ») ; messagerie temps réel (Socket.io) tant que le serveur est éveillé.

## 5. Fonctionnalités limitées par les offres gratuites

- **Réveil Render Free** : environ 1 min après 15 min d'inactivité. Le bandeau s'affiche et les GET sont retentés.
- **Emails** : aucun envoi (bienvenue, suivi de lead, réinitialisation). **La réinitialisation du mot de passe nécessite une intervention manuelle** tant qu'aucun expéditeur n'est configuré.
- Pas de worker ni de Redis : notifications inline, cache en mémoire réinitialisé à chaque redémarrage, compteurs de rate-limit remis à zéro au redémarrage (le verrouillage de compte est en base, donc conservé).
- Neon Free : 100 CU-heures/mois et 1 GB. Les health checks n'utilisent pas la base.
- Images en data-URL dans la base tant que Cloudinary n'est pas autorisé.

## 6. Blocages restants

1. 🔐 Révoquer la base Upstash exposée (CEO).
2. `docker build` à valider dans la CI GitHub (impossible ici).
3. Paramètre `channel_binding=require` de Neon à valider avec Prisma 5.22 lors du premier essai sur staging.
4. Comportement de Netlify avec Next 14.2.35 à valider sur un premier déploiement de prévisualisation.
5. Bundle frontend : les données mock restent dans le JS (code mort, non affiché). Optimisation non bloquante.
6. Pas d'expéditeur email (domaine requis).

## 7. Étapes nécessitant la confirmation du CEO

Push de la branche et PR ; révocation Upstash ; comptes Neon, Render et Netlify ; secrets et environnements GitHub ; migrations staging puis production ; seed de contenu ; création de l'admin ; activation des workflows health et backup ; changement de configuration Vercel (environnement de test privé uniquement).

## 8. Coût mensuel prévu

**0 USD** avant le premier paiement client : Netlify Free, Render Free, Neon Free, GitHub Actions (dépôt public), n8n local, abonnement Claude existant.

## 9. Procédure de finalisation

Voir `docs/ai-coo/BETA_DEPLOYMENT_RUNBOOK.md` §1 à §9, dans l'ordre : révocation Upstash, PR/CI, Neon, secrets GitHub, migrations, Render, admin, Netlify, sauvegardes et surveillance.

## 10. Travail restant estimé

| Lot | Estimation |
|---|---|
| Revue et merge de la PR (CEO) | 30 min |
| Création des comptes Neon / Render / Netlify et saisie des variables (CEO, guidé) | 1 h à 1 h 30 |
| Migrations staging puis prod, seed, admin, vérifications | 45 min |
| Correctifs éventuels issus de la CI ou du premier déploiement | 0,5 à 1 j |
| Optionnel : Cloudinary, réinitialisation de mot de passe assistée par l'admin, nettoyage du code mort | 0,5 à 1 j |
