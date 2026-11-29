<#
  Lance le Carnet de films en développement.
  - arrête d'abord un ancien serveur Vite de CE projet resté ouvert (cause de l'erreur
    « Found another Vite dev process ») : on peut donc relancer autant de fois qu'on veut ;
  - installe les dépendances si besoin ;
  - démarre Vite et ouvre le navigateur. Ctrl+C pour arrêter.

  Usage : lancer.cmd                    (double-clic ou terminal)
          lancer.cmd -SansNavigateur    (ne pas ouvrir le navigateur)
          lancer.cmd -Arreter           (arrêter seulement, sans relancer)

  Fichier enregistré en UTF-8 avec BOM : sans BOM, PowerShell 5.1 abîme les accents.
#>
param(
  [switch]$SansNavigateur,
  [switch]$Arreter
)

$ErrorActionPreference = "Stop"
$racine = Split-Path -Parent $PSScriptRoot
# -LiteralPath partout : un dossier contenant [ ] ne doit pas être lu comme un joker.
Set-Location -LiteralPath $racine

function Write-Erreur($message) { Write-Host $message -ForegroundColor Red }

function Get-ServeursVite {
  # Serveurs Vite de ce projet uniquement (on ne touche pas aux autres projets ni à vitest).
  # 1) Ligne de commande contenant le chemin complet du projet (lancement par ce script ou npm run dev).
  # 2) PID inscrit dans le verrou que Vite lui-même consulte (node_modules\.vite\lock\*.json) :
  #    couvre un serveur lancé avec un chemin relatif ou depuis un autre outil.
  $motif = [regex]::Escape($racine) + '\\node_modules\\.*vite[\\/]bin[\\/]vite\.js'
  $pidsVerrou = @()
  $dossierVerrou = Join-Path $racine "node_modules\.vite\lock"
  if (Test-Path -LiteralPath $dossierVerrou) {
    foreach ($f in Get-ChildItem -LiteralPath $dossierVerrou -Filter *.json -ErrorAction SilentlyContinue) {
      try {
        $v = Get-Content -LiteralPath $f.FullName -Raw | ConvertFrom-Json
        if ($v.command -in "dev", "preview" -and $v.pid) { $pidsVerrou += [int]$v.pid }
      } catch {}
    }
  }
  # Seulement des processus node.exe : un PID réutilisé par un autre programme n'est jamais arrêté.
  Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
    Where-Object { ($_.CommandLine -and $_.CommandLine -match $motif) -or ($pidsVerrou -contains $_.ProcessId) }
}

function Stop-ServeursVite {
  $serveurs = @(Get-ServeursVite)
  foreach ($s in $serveurs) {
    Write-Host "Arrêt de l'ancien serveur (PID $($s.ProcessId))…" -ForegroundColor Yellow
    Stop-Process -Id $s.ProcessId -Force -ErrorAction SilentlyContinue
  }
  if ($serveurs.Count -gt 0) {
    # Attendre la fin réelle des processus : Vite nettoie alors tout seul son verrou périmé.
    $limite = (Get-Date).AddSeconds(10)
    while (@(Get-ServeursVite).Count -gt 0 -and (Get-Date) -lt $limite) { Start-Sleep -Milliseconds 200 }
    if (@(Get-ServeursVite).Count -gt 0) {
      Write-Erreur "Impossible d'arrêter l'ancien serveur (lancé en administrateur ?). Ferme sa fenêtre puis relance."
      exit 1
    }
  }
  return $serveurs.Count
}

$arretes = Stop-ServeursVite
if ($Arreter) {
  Write-Host ($(if ($arretes) { "Serveur arrêté." } else { "Aucun serveur en cours." })) -ForegroundColor Green
  exit 0
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Erreur "Node.js est introuvable. Installe-le depuis https://nodejs.org puis relance."
  exit 1
}

# Dépendances absentes ou package-lock.json plus récent que la dernière installation.
$lock = Join-Path $racine "package-lock.json"
$marqueur = Join-Path $racine "node_modules\.package-lock.json"
$aInstaller = -not (Test-Path -LiteralPath $marqueur) -or
  ((Test-Path -LiteralPath $lock) -and
   (Get-Item -LiteralPath $lock).LastWriteTime -gt (Get-Item -LiteralPath $marqueur).LastWriteTime)
if ($aInstaller) {
  if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    Write-Erreur "npm est introuvable. Réinstalle Node.js depuis https://nodejs.org puis relance."
    exit 1
  }
  Write-Host "Installation des dépendances…" -ForegroundColor Cyan
  & npm.cmd install
  if ($LASTEXITCODE -ne 0) { Write-Erreur "npm install a échoué."; exit 1 }
}

if (-not (Test-Path -LiteralPath (Join-Path $racine ".env.local"))) {
  Write-Host "Pas de .env.local : l'appli démarre en mode démo (voir README pour le jeton TMDB)." -ForegroundColor Yellow
}

$vite = Join-Path $racine "node_modules\vite\bin\vite.js"
if (-not (Test-Path -LiteralPath $vite)) {
  Write-Erreur "Vite est introuvable dans node_modules. Supprime le dossier node_modules puis relance."
  exit 1
}

Write-Host "Démarrage du Carnet de films… (Ctrl+C pour arrêter)" -ForegroundColor Green
$options = @()
if (-not $SansNavigateur) { $options += "--open" }
& node $vite @options
# Un arrêt par Ctrl+C (0xC000013A ou 130) n'est pas une erreur : pas de pause à la fermeture.
if ($LASTEXITCODE -in 0, 130, -1073741510, 3221225786) { exit 0 }
exit $LASTEXITCODE
