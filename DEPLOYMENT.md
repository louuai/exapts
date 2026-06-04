# OMEGA — Notes de déploiement (Render + Vercel)

## 🔧 Corriger les "Failed to fetch" en production

Le problème vient **toujours** d'une de ces 3 causes :

### 1. `NEXT_PUBLIC_API_URL` non défini sur Vercel
Sur le projet **frontend** dans Vercel → **Settings → Environment Variables** :

```
NEXT_PUBLIC_API_URL = https://VOTRE-BACKEND.onrender.com
```

⚠️ **Sans `/api` à la fin** — le code ajoute déjà `/api/...` sur chaque endpoint.
Redéployer le frontend après avoir ajouté la variable (rebuild requis).

### 2. `CORS_ORIGIN` côté Render trop strict
Sur le projet **backend** dans Render → **Environment** :

```
CORS_ORIGIN = https://VOTRE-FRONT.vercel.app,https://VOTRE-DOMAINE.com
```

Séparer par virgule, sans espace après. Le code accepte aussi automatiquement
**toutes les URL `*.vercel.app`** (preview deploys) grâce au nouveau code dans
`backend/src/server.js`.

### 3. Backend en sleep (Render free tier)
Le tier gratuit Render éteint le service après 15 min d'inactivité — la
première requête prend 30-60 s. Le frontend voit alors un timeout → "Failed to fetch".

Solutions :
- Upgrader vers le tier payant ($7/mois) — recommandé en prod.
- Ou mettre en place un cron de réveil (UptimeRobot, gratuit) qui ping
  `https://VOTRE-BACKEND.onrender.com/api/health` toutes les 10 min.

## Variables d'environnement complètes

### Backend (Render)
```
DATABASE_URL=postgresql://...
REDIS_URL=redis://...    # optionnel, defaults to redis://redis:6379
JWT_SECRET=<64 chars random>
PARTNER_JWT_SECRET=<32+ chars random>
ADMIN_SESSION_SECRET=<32+ chars random>
CORS_ORIGIN=https://votre-front.vercel.app
APP_URL=https://votre-front.vercel.app
TRUST_PROXY=true
FORCE_HTTPS=true
NODE_ENV=production
OMEGA_STANDARD_FEE=29
OMEGA_PREMIUM_FEE=79
```

### Frontend (Vercel)
```
NEXT_PUBLIC_API_URL=https://votre-backend.onrender.com
```

## Migrations Prisma (nouvelles tables)

Après chaque déploiement backend, lancez :
```
npx prisma migrate deploy
npx prisma generate
```

Nouvelles tables dans cette release :
- `Event` — évènements communauté
- `BonPlan` — bons plans partagés
- `CarRental` — annonces de location auto
- Nouveaux champs sur `UserOnboardingProfile` : `originCountry`, `professionalStatus`, `preferredZones`

Sur Render, le script `prepare` ou un build hook peut exécuter la migration.

## Diagnostic rapide

Ouvrir la console du navigateur. Le code log maintenant :
```
[omega] API base: https://...
```

Si le base URL est `http://localhost:4000` en prod → `NEXT_PUBLIC_API_URL` n'est
pas pris en compte (rebuild manquant).

Si la requête échoue avec "Network error contacting API at ...", le message
indique l'URL utilisée et inclut un hint si l'URL est suspecte.
