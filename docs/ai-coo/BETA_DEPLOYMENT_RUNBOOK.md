# BETA_DEPLOYMENT_RUNBOOK.md — Déploiement bêta zéro-coût (LesExpats / OMEGA)

**Branche :** `infra/zero-cost-beta` · **Coût cible :** 0 USD/mois · **Date :** 2026-12-06
Chaque étape marquée 🔐 est une **opération externe** : elle exige l'accord explicite du CEO.
Aucune étape ne demande de carte bancaire. Si un écran en demande une, **arrêter**.

---

## 0. Pré-requis (déjà faits dans la branche)

- Migrations Prisma versionnées : `backend/prisma/migrations/20261206000000_init` (schéma actuel de `main`) et `20261206000100_lead_chat_privacy` (`Lead.userId`, `Lead.chatToken`, avec remplissage des leads existants).
- Image Docker sans `db push`, sans seed et sans migration au démarrage. Health check sur `/api/live`.
- `render.yaml`, `netlify.toml`, workflows GitHub (`ci`, `db-migrate`, `health`, `db-backup`).
- 20 tests d'intégration backend (voir `MISSION_004_EXECUTION_REPORT.md`).

## 1. 🔐 Urgence sécurité : révoquer la base Redis Upstash exposée

`backend/.env.example` sur `main` (dépôt **public**) contient depuis le 21/05/2026 une URL `rediss://…@magnetic-pony-133429.upstash.io`, mot de passe compris.
1. Console Upstash : supprimer cette base, ou réinitialiser son mot de passe. Elle n'est pas utilisée par l'architecture zéro-coût.
2. La branche retire l'URL du fichier. L'historique Git garde l'ancienne version, mais **une fois la base révoquée, le mot de passe ne sert plus à rien**. La réécriture de l'historique est optionnelle et déconseillée.

## 2. 🔐 Publier la branche et ouvrir la Pull Request

```powershell
cd C:\Users\Administrator\Documents\Claude\Projects\expats
git push -u origin infra/zero-cost-beta
```
Ouvrir la PR `infra/zero-cost-beta → main` sur GitHub. La CI (gratuite pour un dépôt public) exécute les garde-fous, les migrations et les tests sur une base PostgreSQL éphémère, le build Docker et le build frontend. **Ne merger que si tout est vert.**

## 3. 🔐 Neon (gratuit, sans carte)

1. Créer un compte sur console.neon.tech, puis un projet `lesexpats` avec **Postgres 18** dans la région **AWS Europe Central 1 (Frankfurt)**.
2. Base `omega`. Compute : **min 0.25 / max 0.25 CU** (scale-to-zero de 5 min, fixe en Free).
3. Créer une branche `staging` depuis `main`.
4. Récupérer pour chaque branche (bouton *Connect*) :
   - l'URL **poolée** (hôte `…-pooler…`), utilisée par Render : ajouter `&connect_timeout=15` ;
   - l'URL **directe** (sans `-pooler`), utilisée pour les migrations et sauvegardes.
   - Les conserver dans un gestionnaire de mots de passe. Ne jamais les coller dans le chat ni dans le dépôt.
   - Si Prisma rejette `channel_binding=require`, retirer ce paramètre (garder `sslmode=require`).

## 4. 🔐 Secrets GitHub (gratuit)

Repository → Settings → Environments :
- `staging` : secret `NEON_DIRECT_URL` = URL directe de la branche staging.
- `production` : secret `NEON_DIRECT_URL` = URL directe de `main`. Cocher **Required reviewers = vous-même**.

Repository → Settings → Variables :
- `API_BASE_URL` : à renseigner après l'étape 6.
- `BACKUP_AGE_RECIPIENT` : clé publique `age` (voir §8).

## 5. 🔐 Migrations (manuelles, jamais au démarrage)

GitHub → Actions → **DB migrate (manual)** :
1. `target=staging`, `dry_run=true` : affiche l'état (2 migrations en attente).
2. `target=staging`, `dry_run=false` : applique les migrations.
3. Seed de contenu sur staging (depuis votre PC, PowerShell, dans `backend/`, après `git checkout infra/zero-cost-beta`, `npm install` à la racine et `npx prisma generate` dans `backend/`) :
   ```powershell
   $env:DATABASE_URL="<URL directe staging>"; $env:DIRECT_URL=$env:DATABASE_URL
   $env:NODE_ENV="production"; $env:ALLOW_PROD_SEED="true"
   npm run db:seed
   ```
   Cette commande crée biens, services, guides et posts, sans compte admin ni compte démo connectable.
4. Même chose pour `production` : prendre d'abord un *snapshot* dans Neon, puis lancer le workflow (approbation requise).

## 6. 🔐 Render (Free, sans carte)

1. Créer un compte Render (workspace Hobby). **Ne pas ajouter de moyen de paiement.**
2. Créer le service depuis le Blueprint : *New → Blueprint*, dépôt `louuai/exapts`, fichier `render.yaml`. Le service `omega-api` est en Docker, plan **free**, région **frankfurt**, avec health check `/api/live`.
3. Les secrets JWT sont générés par Render. Saisir :
   - `DATABASE_URL` : URL **poolée** de la production ;
   - `CORS_ORIGIN` et `APP_URL` : URL Netlify (étape 7). Mettre provisoirement `https://placeholder.invalid`, puis corriger après l'étape 7.
4. Lancer un *Manual Deploy*. Vérifier :
   - `https://<service>.onrender.com/api/live` renvoie `{"status":"ok"}` ;
   - `/api/health` renvoie `"db":"ok"`.
5. Créer **immédiatement** votre compte admin. L'endpoint n'est ouvert que tant qu'aucun admin n'existe :
   ```powershell
   curl -X POST https://<service>.onrender.com/api/auth/admin/register -H "Content-Type: application/json" -d '{"email":"<vous>","password":"<mot de passe fort>","name":"CEO"}'
   ```
   Vous pouvez aussi passer par la page `/admin-register` du frontend.

## 7. 🔐 Netlify (Free, usage commercial autorisé, sans carte)

1. Créer un compte Netlify, puis importer le dépôt GitHub. `netlify.toml` fixe la base `frontend` et Node 20.
2. Variables d'environnement : `NEXT_PUBLIC_API_URL=https://<service>.onrender.com` (sans `/api`). Ajouter si besoin `NEXT_PUBLIC_WHATSAPP_NUMBER` et `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
3. Déployer, puis reporter l'URL Netlify dans Render : `CORS_ORIGIN`, `APP_URL`, et optionnellement `CORS_ORIGIN_REGEX=^https://deploy-preview-\d+--<site>\.netlify\.app$`. Redéployer Render.
4. Vercel Hobby reste un **environnement de test privé** (usage non commercial). Ne pas y publier la bêta.

## 8. Sauvegardes et restauration (gratuit)

**Hebdomadaire, GitHub** (`db-backup.yml`) : un `pg_dump` **chiffré avec age**, obligatoire car le dépôt est public, conservé 30 jours comme artefact.
- Générer la clé une fois sur votre PC avec `age-keygen -o lesexpats-backup.key`. Garder ce fichier privé hors du dépôt et en mettre une copie hors-ligne.
- Mettre la ligne `public key: age1…` dans la variable `BACKUP_AGE_RECIPIENT`.

**Locale** : `scripts\backup-neon.ps1` (PostgreSQL 18 client du PC). Planifiable via le Planificateur de tâches.

**Avant chaque migration de production** : prendre un snapshot manuel dans Neon (1 inclus en Free). Neon Free offre aussi une restauration instantanée sur 6 h.

**Restauration testée** (à faire 1×/mois) :
```powershell
age -d -i lesexpats-backup.key lesexpats-AAAAMMJJ-HHMM.dump.age > restore.dump   # si sauvegarde GitHub
pg_restore --no-owner --no-privileges --clean --if-exists -d "<URL directe branche restore-test>" restore.dump
```
Restaurer d'abord dans une **branche Neon de test**, vérifier, puis seulement repointer la production si nécessaire.

## 9. Surveillance gratuite

- `health.yml` : 1×/jour, il réveille l'API, vérifie la base et envoie un email GitHub en cas d'échec. Renseigner `API_BASE_URL`.
- Hebdomadaire : consulter Neon *Usage* (CU-hours sur 100, stockage sur 1 GB) et le tableau de bord Render.
- **Ne pas** configurer de ping toutes les 5 minutes : cela empêcherait Render et Neon de s'endormir et viderait les heures de calcul Neon.

## 10. Base locale existante du CEO (PostgreSQL 18, créée par `db push`)

Pour passer aux migrations sans perte de données (procédure testée sur une copie) :
```powershell
cd backend
$env:DATABASE_URL="postgresql://postgres:<mdp>@localhost:5432/expats?schema=public"; $env:DIRECT_URL=$env:DATABASE_URL
npx prisma migrate resolve --applied 20261206000000_init
npx prisma migrate deploy
```
La seconde commande ajoute `Lead.userId` et `Lead.chatToken`, et attribue un jeton à chaque lead existant.

## 11. Rollback

| Problème | Action |
|---|---|
| PR rouge | Ne pas merger, `main` reste intact |
| Migration ratée | Snapshot Neon, ou restauration instantanée sur 6 h |
| Déploiement Render KO | Render → *Rollback* vers le déploiement précédent |
| Déploiement Netlify KO | Netlify → *Publish deploy* sur le build précédent |
| Quota gratuit épuisé | Attendre la réinitialisation mensuelle, ou passer en payant avec accord du CEO |

## 12. Après le premier paiement client (accord CEO requis)

Render : Free → Starter, ajouter `preDeployCommand: npx --no-install prisma migrate deploy` et passer `BCRYPT_ROUNDS=12`. Ajouter ensuite Key Value et un worker, puis renseigner `REDIS_URL` et supprimer `REDIS_DISABLED`. Configurer le domaine et Resend. Neon Free → Launch si besoin (simple changement de facturation). Aucune réécriture du code n'est nécessaire.
