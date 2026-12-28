$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$tempRoot = [System.IO.Path]::GetTempPath().TrimEnd('\')
$stage = Join-Path $tempRoot ('lavberries-build-' + [guid]::NewGuid().ToString('N'))
if ($stage -match '[^\x00-\x7F]') { throw 'Docker build requires an ASCII temporary path.' }
$data = Join-Path $root '.docker-local/data'
New-Item -ItemType Directory -Force -Path $data | Out-Null
$python = Join-Path $root '.venv/Scripts/python.exe'
if (!(Test-Path -LiteralPath $python)) { $python = (Get-Command python -ErrorAction Stop).Source }
$env:LAV_LOCAL_DATA = $data
Push-Location $root
try {
    @'
import os, sqlite3
from pathlib import Path
src = Path("backend/lavzon.db").resolve()
dest = Path(os.environ["LAV_LOCAL_DATA"]) / "lavzon.db"
if not dest.exists():
    if not src.is_file(): raise SystemExit("Local database not found")
    with sqlite3.connect(src.as_uri() + "?mode=ro", uri=True) as a, sqlite3.connect(dest) as b:
        a.backup(b)
'@ | & $python -
    if ($LASTEXITCODE -ne 0) { throw 'Database snapshot failed.' }
    if (!(Test-Path -LiteralPath (Join-Path $data 'uploads')) -and (Test-Path -LiteralPath 'backend/uploads')) {
        Copy-Item -LiteralPath 'backend/uploads' -Destination (Join-Path $data 'uploads') -Recurse
    }
    New-Item -ItemType Directory -Force -Path $stage,"$stage/backend","$stage/frontend","$stage/deploy" | Out-Null
    foreach ($pair in @(@('backend/app',"$stage/backend/app"),@('backend/migrations',"$stage/backend/migrations"),@('frontend/src',"$stage/frontend/src"),@('frontend/public',"$stage/frontend/public"))) {
        & robocopy $pair[0] $pair[1] /E /XD __pycache__ .pytest_cache node_modules .git /XF '*.pyc' '*.db*' '.env*' /NFL /NDL /NJH /NJS /NP | Out-Null
        if ($LASTEXITCODE -ge 8) { throw "Copy failed: $($pair[0])" }
    }
    Copy-Item backend/Dockerfile,backend/requirements.txt,backend/alembic.ini -Destination "$stage/backend"
    Get-ChildItem frontend -File | Where-Object { $_.Extension -in '.json','.ts','.html' } | Copy-Item -Destination "$stage/frontend"
    Copy-Item deploy/Dockerfile,deploy/Caddyfile -Destination "$stage/deploy"
    Copy-Item .dockerignore -Destination $stage
    Push-Location $stage
    try {
        & docker build -f backend/Dockerfile -t lavberries-local-backend .
        if ($LASTEXITCODE -ne 0) { throw 'Backend build failed.' }
        & docker build -f deploy/Dockerfile -t lavberries-local-proxy .
        if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
    } finally { Pop-Location }
    & docker compose -f compose.local.yaml up -d --no-build
    if ($LASTEXITCODE -ne 0) { throw 'Container startup failed.' }
    & docker compose -f compose.local.yaml ps
} finally {
    Pop-Location
    if (Test-Path -LiteralPath $stage) {
        $resolved = (Resolve-Path -LiteralPath $stage).Path
        if ((Split-Path -Parent $resolved) -eq $tempRoot -and (Split-Path -Leaf $resolved) -match '^lavberries-build-[a-f0-9]{32}$') {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
}
