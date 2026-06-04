# =====================================================================
# OMEGA — Setup complet de la base de donnees locale
# Lance ce script depuis PowerShell dans le dossier du projet :
#   cd C:\Users\Administrator\Documents\Claude\Projects\expats
#   .\setup-db.ps1
# =====================================================================

$ErrorActionPreference = "Stop"

$PG_USER     = "postgres"
$PG_PASSWORD = $env:PGPASSWORD
if (-not $PG_PASSWORD) {
    $securePassword = Read-Host "Mot de passe PostgreSQL pour l'utilisateur $PG_USER" -AsSecureString
    $PG_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    )
}
$PG_HOST     = "localhost"
$PG_PORT     = "5432"
$DB_NAME     = "expats"

# Detecte ou se trouve psql (PostgreSQL 18)
$psqlPath = $null
$candidates = @(
    "C:\Program Files\PostgreSQL\18\bin\psql.exe",
    "C:\Program Files\PostgreSQL\17\bin\psql.exe",
    "C:\Program Files\PostgreSQL\16\bin\psql.exe"
)
foreach ($p in $candidates) {
    if (Test-Path $p) { $psqlPath = $p; break }
}
if (-not $psqlPath) {
    # Cherche dans le PATH
    $psqlPath = (Get-Command psql -ErrorAction SilentlyContinue).Source
}
if (-not $psqlPath) {
    Write-Host "ERREUR: psql.exe introuvable. Verifie que PostgreSQL 18 est installe." -ForegroundColor Red
    exit 1
}
Write-Host "psql trouve : $psqlPath" -ForegroundColor Green

# Le password est passe via la variable d'environnement PGPASSWORD pour eviter le prompt
$env:PGPASSWORD = $PG_PASSWORD

# ---------------------------------------------------------------------
# 1. Cree la base de donnees si elle n existe pas deja
# ---------------------------------------------------------------------
Write-Host "`n[1/5] Creation de la base '$DB_NAME'..." -ForegroundColor Cyan
$check = & $psqlPath -h $PG_HOST -p $PG_PORT -U $PG_USER -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'"
if ($check -eq "1") {
    Write-Host "  Base '$DB_NAME' deja existante — OK" -ForegroundColor Yellow
} else {
    & $psqlPath -h $PG_HOST -p $PG_PORT -U $PG_USER -d postgres -c "CREATE DATABASE $DB_NAME WITH ENCODING='UTF8'"
    if ($LASTEXITCODE -ne 0) { Write-Host "ERREUR de creation" -ForegroundColor Red; exit 1 }
    Write-Host "  Base '$DB_NAME' creee" -ForegroundColor Green
}

# ---------------------------------------------------------------------
# 2. Installe les dependances backend si manquantes
# ---------------------------------------------------------------------
Write-Host "`n[2/5] Installation des dependances backend..." -ForegroundColor Cyan
Set-Location backend
if (-not (Test-Path "node_modules\@prisma\client")) {
    npm install --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { Write-Host "ERREUR npm install" -ForegroundColor Red; exit 1 }
} else {
    Write-Host "  node_modules deja present — OK" -ForegroundColor Yellow
}

# ---------------------------------------------------------------------
# 3. Genere le client Prisma
# ---------------------------------------------------------------------
Write-Host "`n[3/5] Generation du client Prisma..." -ForegroundColor Cyan
npx prisma generate
if ($LASTEXITCODE -ne 0) { Write-Host "ERREUR prisma generate" -ForegroundColor Red; exit 1 }

# ---------------------------------------------------------------------
# 4. Pousse le schema dans la DB (cree toutes les tables)
# ---------------------------------------------------------------------
Write-Host "`n[4/5] Push du schema Prisma (toutes les tables)..." -ForegroundColor Cyan
npx prisma db push --accept-data-loss
if ($LASTEXITCODE -ne 0) { Write-Host "ERREUR prisma db push" -ForegroundColor Red; exit 1 }

# ---------------------------------------------------------------------
# 5. Seed (donnees de demo : users, guides, services, partners, etc.)
# ---------------------------------------------------------------------
Write-Host "`n[5/5] Insertion des donnees seed..." -ForegroundColor Cyan
node prisma/seed.js
if ($LASTEXITCODE -ne 0) { Write-Host "ERREUR seed" -ForegroundColor Red; exit 1 }

# ---------------------------------------------------------------------
Set-Location ..
Remove-Item Env:\PGPASSWORD

Write-Host "`n=========================================" -ForegroundColor Green
Write-Host " DONE. Base 'expats' prete a l'emploi." -ForegroundColor Green
Write-Host "=========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Comptes de demo :" -ForegroundColor Cyan
Write-Host "  admin@omega.mu / admin1234   (admin)"
Write-Host "  demo@omega.mu  / demo1234    (user)"
Write-Host ""
Write-Host "Pour lancer le backend :" -ForegroundColor Cyan
Write-Host "  cd backend ; npm run dev"
Write-Host ""
Write-Host "Pour lancer le frontend :" -ForegroundColor Cyan
Write-Host "  cd frontend ; npm install ; npm run dev"
