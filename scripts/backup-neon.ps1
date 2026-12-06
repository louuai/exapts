# =====================================================================
# LesExpats — sauvegarde locale de la base Neon (à lancer sur le PC du CEO)
#
#   1. Définir une fois la variable d'environnement UTILISATEUR (pas dans un fichier) :
#        [Environment]::SetEnvironmentVariable("NEON_DIRECT_URL", "postgresql://...", "User")
#      (URL DIRECTE Neon, hôte SANS "-pooler", avec ?sslmode=require)
#   2. Lancer :  powershell -ExecutionPolicy Bypass -File scripts\backup-neon.ps1
#   3. Planifier chaque semaine via le Planificateur de tâches Windows (optionnel).
#
# Le fichier .dump contient des données personnelles : ne jamais le committer.
# Restauration : docs/ai-coo/BETA_DEPLOYMENT_RUNBOOK.md §8
# =====================================================================
param(
  [string]$OutDir = "$env:USERPROFILE\Documents\backups\lesexpats"
)
$ErrorActionPreference = "Stop"

$url = [Environment]::GetEnvironmentVariable("NEON_DIRECT_URL", "User")
if (-not $url) { $url = $env:NEON_DIRECT_URL }
if (-not $url) { throw "NEON_DIRECT_URL n'est pas défini (variable d'environnement utilisateur)." }

$pgdump = $null
foreach ($v in 18, 17) {
  $p = "C:\Program Files\PostgreSQL\$v\bin\pg_dump.exe"
  if (Test-Path $p) { $pgdump = $p; break }
}
if (-not $pgdump) { $pgdump = (Get-Command pg_dump -ErrorAction SilentlyContinue).Source }
if (-not $pgdump) { throw "pg_dump introuvable (PostgreSQL 18 client requis pour un serveur Neon PG 18)." }

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmm"
$file = Join-Path $OutDir "lesexpats-$stamp.dump"

& $pgdump --format=custom --no-owner --no-privileges --file $file $url
if ($LASTEXITCODE -ne 0) { throw "pg_dump a échoué (code $LASTEXITCODE)" }

$size = (Get-Item $file).Length
Write-Host "Sauvegarde OK : $file ($([math]::Round($size/1KB)) Ko)" -ForegroundColor Green
Write-Host "Pensez à copier ce fichier vers un second emplacement (OneDrive / disque externe)."
