# OMEGA — Posture sécurité

## 🛡️ Vue d ensemble

Ce projet est un SaaS B2C/B2B avec des données utilisateur sensibles (profils, leads, conversations chat, transactions partenaires). Cette page documente les contrôles de sécurité en place, ce qui doit être configuré côté hébergeur, et la procédure en cas d incident.

---

## 1. Authentification

| Mécanisme | Détails |
|---|---|
| Hashing mot de passe | **bcrypt rounds=12** (configurable via `BCRYPT_ROUNDS`, min 10) |
| JWT user | HS256, secret 32+ chars, expire 7 jours |
| JWT partner | secret séparé `PARTNER_JWT_SECRET`, expire 7 jours |
| Admin step-up | session courte 30 min, secret séparé `ADMIN_SESSION_SECRET` |
| Lockout | **5 tentatives échouées → blocage 15 min** (configurable) |
| Google OAuth | id_token vérifié via `oauth2.googleapis.com/tokeninfo`, audience optionnellement strict via `GOOGLE_CLIENT_ID` |
| Password reset | Token aléatoire 32 octets, **hashé en DB (sha256)**, expire 1h, single-use |
| Anti-énumération | `/forgot-password` répond toujours 200 |

## 2. Validation des entrées

- **Zod** sur toutes les routes (`backend/src/lib/validators.js`)
- **Sanitizer custom** (`backend/src/lib/sanitize.js`) strip HTML tags + caractères de contrôle sur tout contenu user-generated (posts, comments, profile bio)
- **URLs validées** : rejet de `javascript:`, `data:`, `vbscript:`
- **Images** : type MIME whitelisté (png/jpg/gif/webp/avif), max 4 MB
- **Prisma** : pas de SQL raw — toutes les requêtes paramétrées

## 3. Rate limiting (par IP)

| Endpoint | Window | Max | But |
|---|---|---|---|
| login / signup | 10 min | 20 (échecs seulement) | Credential stuffing |
| admin step-up | 10 min | 8 (échecs) | Privilege escalation |
| password reset | 15 min | 5 | Email spam + énumération |
| Google OAuth | 10 min | 30 | Popup retries OK |
| lead capture | 1 min | 5 | Form spam |
| create post | 1 min | 10 | Content spam |
| upload | 1 min | 20 | Bandwidth abuse |
| global API | 1 min | 600 | DDoS layer |

## 4. Headers HTTP (Helmet + Next.js)

- `Content-Security-Policy` — strict, whitelist des CDN connus
- `Strict-Transport-Security` — `max-age=31536000; includeSubDomains; preload`
- `X-Frame-Options: DENY` — anti-clickjacking
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin` — protège les reset tokens
- `Permissions-Policy` — camera/microphone/cohort tracking bloqués
- `X-DNS-Prefetch-Control: off`

## 5. CORS

- Whitelist exacte via `CORS_ORIGIN` (comma-separated)
- Auto-accept des `*.vercel.app` (previews)
- Erreurs CORS sans throw (évite les 500 opaques)
- Handler OPTIONS prioritaire (avant tout middleware qui peut crasher)

## 6. Secrets

- **Jamais committés** : `.gitignore` couvre `.env`, `.env.*`, `*.pem`, `*.key`, etc.
- **Validation à l initialisation** : `lib/env.js` refuse de booter si :
  - Un secret < 32 chars
  - Un secret correspond à un placeholder connu
  - Entropy < 128 bits en production
  - `APP_URL` ou `CORS_ORIGIN` n est pas HTTPS en production
- **Rotation** : doc dans `docs/key-rotation.md` (à créer si besoin)

## 7. Logs

- Pino structured logging
- **Scrubber automatique** : `password`, `token`, `secret`, `apiKey`, `authorization`, `cookie`, `credential` → `[REDACTED]`
- Stack traces : jamais retournés au client en prod (Internal Server Error générique)
- Errors 5xx : capturés via Sentry (si `SENTRY_DSN` configuré)

## 8. Base de données

- **Prisma** — pas de SQL raw, ORM paramétrise
- **PostgreSQL 18** chez Render — SSL forcé (rejette les connexions non-TLS)
- Internal URL utilisée (pas l externe publique) → traffic chiffré + intranet
- Indexes sur les colonnes sensibles (email, leadScore.userId)
- **Backups** : Render PG free tier = 1 backup/jour, payant = continu (recommandé en prod)

## 9. Frontend

- **React** : XSS-safe par défaut (auto-escape de `{string}`)
- Aucun `dangerouslySetInnerHTML` dans le code
- localStorage uniquement pour les tokens (consciemment — pas de cookies httpOnly pour rester stateless). À envisager si compromission XSS devient un risque.
- CSP côté Next.js + côté backend (defense in depth)

---

## 🚀 Checklist de production

Avant de mettre en ligne :

### Backend (Render)
- [ ] `JWT_SECRET` généré par `openssl rand -hex 32` (64 chars)
- [ ] `PARTNER_JWT_SECRET` séparé et distinct
- [ ] `ADMIN_SESSION_SECRET` séparé et distinct
- [ ] `CORS_ORIGIN` = URL exacte du frontend (sans `*`)
- [ ] `APP_URL` = URL https du frontend
- [ ] `NODE_ENV=production`
- [ ] `TRUST_PROXY=true` (derrière Render LB)
- [ ] `FORCE_HTTPS=true`
- [ ] `BCRYPT_ROUNDS=12`
- [ ] `REDIS_DISABLED=true` OU `REDIS_URL` avec creds valides
- [ ] `DATABASE_URL` = **internal URL** Render (pas l externe)
- [ ] `GOOGLE_CLIENT_ID` configuré si Google login activé
- [ ] `SENTRY_DSN` configuré (optionnel mais recommandé)

### Frontend (Vercel)
- [ ] `NEXT_PUBLIC_API_URL` = URL https du backend Render
- [ ] `NEXT_PUBLIC_GOOGLE_CLIENT_ID` = client OAuth Web (origins autorisés)
- [ ] Domain custom configuré avec HTTPS auto

### GitHub
- [ ] Branch protection sur `main` (require PR review)
- [ ] Secrets scanning activé (Settings → Security)
- [ ] Dependabot alerts activé
- [ ] Pas de secret committé dans l historique (audité via `git log --all -p | grep -E "JWT_|API_KEY|PASSWORD"`)

### DNS / Domain (quand acheté)
- [ ] HTTPS obligatoire (HSTS pré-loadé)
- [ ] CAA record limitant les autorités de certification
- [ ] DMARC + SPF + DKIM pour les emails (si on envoie depuis le domaine)

---

## 🚨 Réponse à incident

### En cas de fuite suspectée d un secret
1. Rotate immédiatement le secret côté Render/Vercel
2. **Invalider tous les JWT** : change `JWT_SECRET` → toutes les sessions sont invalidées
3. Forcer reset password sur les comptes admin/partner critiques
4. Auditer les `AdminLog` pour activités anormales

### En cas de compromission de compte user
1. Reset password via `/api/auth/forgot-password`
2. Vérifier `failedLoginAttempts` et `lastLoginAt` de l user
3. Examiner les conversations / messages envoyés depuis le compte

### Reporting vulnérabilité
Pour signaler une faille, contacter directement : `security@<domain>` (à configurer).
Délai de réponse cible : 48h. Pas de bug bounty pour le moment.

---

## 🔧 Audit automatique

Lance `node backend/scripts/security-audit.js` (à venir) pour vérifier :
- Variables d environnement présentes et fortes
- Pas de secrets en clair dans le code source
- Versions des dépendances connues vulnérables (`npm audit`)
