param(
    [ValidateSet("all", "backend", "frontend", "test", "eval", "migrate")]
    [string]$Target = "all"
)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$VenvPython = Join-Path $Root ".venv\Scripts\python.exe"
$VenvUvicorn = Join-Path $Root ".venv\Scripts\uvicorn.exe"
$VenvAlembic = Join-Path $Root ".venv\Scripts\alembic.exe"
$VenvPytest = Join-Path $Root ".venv\Scripts\pytest.exe"
$FrontendDir = Join-Path $Root "frontend"

function Assert-BackendReady {
    if (-not (Test-Path $VenvPython)) {
        throw "Python virtual environment not found at '.venv\Scripts\python.exe'. Create it and install 'backend/requirements.txt' first."
    }
}

function Assert-FrontendReady {
    if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
        throw "Frontend dependencies not found at 'frontend\node_modules'. Run 'cd frontend; npm install' first."
    }
}

switch ($Target) {
    "backend" {
        Assert-BackendReady
        Write-Host "[SmartSOP] Starting FastAPI backend on http://localhost:8000/docs" -ForegroundColor Cyan
        & $VenvUvicorn app.main:app --app-dir backend --reload --port 8000
    }
    "frontend" {
        Assert-FrontendReady
        Write-Host "[SmartSOP] Starting Vite frontend on http://localhost:5173" -ForegroundColor Cyan
        Push-Location $FrontendDir
        try {
            npm run dev
        }
        finally {
            Pop-Location
        }
    }
    "migrate" {
        Assert-BackendReady
        Write-Host "[SmartSOP] Running Alembic migrations and seed script..." -ForegroundColor Cyan
        & $VenvAlembic -c (Join-Path $Root "backend\alembic.ini") upgrade head
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        & $VenvPython (Join-Path $Root "backend\scripts\seed_data.py")
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    "test" {
        Assert-BackendReady
        Assert-FrontendReady
        Write-Host "[SmartSOP] Running backend pytest suite..." -ForegroundColor Cyan
        & $VenvPytest -v (Join-Path $Root "backend\tests")
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        Write-Host "[SmartSOP] Checking frontend TypeScript & Vite build..." -ForegroundColor Cyan
        Push-Location $FrontendDir
        try {
            npm run build
            if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        }
        finally {
            Pop-Location
        }
    }
    "eval" {
        Assert-BackendReady
        Write-Host "[SmartSOP] Running 50-question offline RAG benchmark..." -ForegroundColor Cyan
        & $VenvPython (Join-Path $Root "backend\scripts\eval_rag_benchmark.py") --mode offline
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    "all" {
        Assert-BackendReady
        Assert-FrontendReady

        Write-Host "=====================================================" -ForegroundColor DarkCyan
        Write-Host " SmartSOP AI Dev Environment" -ForegroundColor Cyan
        Write-Host " - Web UI:      http://localhost:5173" -ForegroundColor Green
        Write-Host " - Backend API: http://localhost:8000/docs" -ForegroundColor Green
        Write-Host " Press Ctrl+C to stop both services." -ForegroundColor Yellow
        Write-Host "=====================================================" -ForegroundColor DarkCyan

        $backendProc = Start-Process -FilePath $VenvUvicorn `
            -ArgumentList "app.main:app", "--app-dir", "backend", "--reload", "--port", "8000" `
            -WorkingDirectory $Root `
            -NoNewWindow `
            -PassThru

        Push-Location $FrontendDir
        try {
            npm run dev
        }
        finally {
            Pop-Location
            if ($backendProc -and -not $backendProc.HasExited) {
                Write-Host "`n[SmartSOP] Stopping backend process tree..." -ForegroundColor Yellow
                & taskkill /PID $backendProc.Id /T /F 2>$null | Out-Null
            }
        }
    }
}
