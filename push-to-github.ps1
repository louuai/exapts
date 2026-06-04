# =====================================================================
# OMEGA — Push toutes les modifs sur GitHub
#   Render va auto-redeployer le backend dans la foulee.
#   Vercel va auto-redeployer le frontend.
# =====================================================================

$ErrorActionPreference = "Stop"
Set-Location C:\Users\Administrator\Documents\Claude\Projects\expats

Write-Host "[1/4] Verifie l'etat git..." -ForegroundColor Cyan
git status --short

Write-Host "`n[2/4] Ajoute tous les fichiers..." -ForegroundColor Cyan
git add -A

Write-Host "`n[3/4] Commit..." -ForegroundColor Cyan
$msg = "feat: prod fixes (CORS preflight, Redis tolerant) + events/bons-plans/car-rentals + partner dashboard + onboarding 9 steps + guides 2026"
git commit -m $msg

Write-Host "`n[4/4] Push vers origin/main..." -ForegroundColor Cyan
git push origin main

Write-Host "`n=========================================" -ForegroundColor Green
Write-Host " DONE. Render va redeployer dans ~30s." -ForegroundColor Green
Write-Host " Surveille https://dashboard.render.com/" -ForegroundColor Green
Write-Host "=========================================" -ForegroundColor Green
