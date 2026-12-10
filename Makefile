.PHONY: help backend frontend migrate seed test eval build docker-up docker-down

PYTHON ?= .venv/bin/python
UVICORN ?= .venv/bin/uvicorn
ALEMBIC ?= .venv/bin/alembic
PYTEST ?= .venv/bin/pytest

help:
	@echo "SmartSOP AI Developer Commands:"
	@echo "  make backend      Start FastAPI backend (http://localhost:8000/docs)"
	@echo "  make frontend     Start Vite React frontend (http://localhost:5173)"
	@echo "  make migrate      Apply Alembic database migrations"
	@echo "  make seed         Load initial sample data (4 roles, lines, machines, SOPs)"
	@echo "  make test         Run backend pytest suite and frontend build check"
	@echo "  make eval         Run 50-question offline RAG retrieval benchmark"
	@echo "  make build        Run TypeScript check and Vite production build"
	@echo "  make docker-up    Start PostgreSQL + Backend + Frontend via Docker Compose"
	@echo "  make docker-down  Stop Docker Compose stack"

backend:
	$(UVICORN) app.main:app --app-dir backend --reload --port 8000

frontend:
	cd frontend && npm run dev

migrate:
	$(ALEMBIC) -c backend/alembic.ini upgrade head

seed:
	$(PYTHON) backend/scripts/seed_data.py

test:
	$(PYTEST) -v backend/tests && cd frontend && npm run build

eval:
	$(PYTHON) backend/scripts/eval_rag_benchmark.py --mode offline

build:
	cd frontend && npm run build

docker-up:
	docker compose up --build -d

docker-down:
	docker compose down
