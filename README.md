# SmartSOP AI — Industrial SOP Management & RAG Assistant

SmartSOP AI is a full-stack FastAPI + React + RAG platform designed for electronics manufacturing and SMT (Surface-Mount Technology) assembly lines. It centralizes factory Standard Operating Procedures (SOPs), enforces role-based equipment and incident ticket workflows, ingests complex multi-page PDF manuals into table-aware chunks in ChromaDB, and delivers grounded SSE-streaming troubleshooting answers with verifiable PDF page citations.

* Architecture & Database Schema: [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
* Industrial SOP & Manual Dataset: [data/sops/README.md](./data/sops/README.md) (`15 PDFs` | `155 pages` | `97 Markdown tables` | `642 chunks`)
* RAG Benchmark Report (50 Ground-Truth Q&A): [data/eval/benchmark_report.md](./data/eval/benchmark_report.md)

---

## Key Features

1. **SOP Document Management & Authenticated PDF Streaming:**
   * PDF upload with automatic SHA-256 checksum deduplication and async vector re-ingestion triggers.
   * Authenticated binary PDF streaming (`GET /api/v1/sop_documents/{id}/file`) rendered inline in a modal PDF citation viewer (`#page={N}`).
2. **Table-Aware PDF Ingestion Pipeline (`pdfplumber` + `BAAI/bge-m3` + ChromaDB):**
   * Separates prose and tables cleanly via bounding-box filtering, exports structured Markdown tables (`| ... |`) with cross-page header inheritance, and detects section headings.
   * Repeats column headers across split table chunks (`TableAwareChunker`) so error codes and corrective steps never lose context.
3. **Dual-Retrieval Anti-Hallucination RAG & SSE Chat:**
   * Combines dense cosine similarity search with extended regex error-code boosting (`E-*`, `ALM-*`, `ERR-*`, `SP-*`, `ESD-*`, `SPI-*`, `PCB-D*`).
   * Fast out-of-domain refusal without calling the LLM when similarity falls below threshold, dual LLM provider support (`Gemini` / `Ollama`), verified citation extraction, and `ChatAuditLog` telemetry (TTFT, total latency).
4. **Incident Ticket Workflow & AI SOP Auto-Suggestion:**
   * Real-time SOP suggestions (`GET /api/v1/incident_tickets/suggest-sop`) as engineers type equipment fault codes.
   * Strict state-machine transitions (`OPEN` -> `IN_PROGRESS` -> `RESOLVED` -> `CLOSED`, blocking direct `OPEN` -> `RESOLVED`) with MTTR computation.
5. **Dark Industrial Operations Console (React 18 + Vite + Tailwind CSS):**
   * 4-role RBAC UI (`ADMIN`, `FACTORY_MANAGER`, `SHIFT_ENGINEER`, `OPERATOR`), SSE streaming Markdown chat with safety callouts, Recharts KPI analytics, and Admin system/audit panels.

---

## Quantitative Benchmark (`data/eval/benchmark_report.md`)

Evaluated across **50 curated ground-truth queries** spanning `explicit_error_code`, `descriptive_symptom`, `safety_maintenance`, and `out_of_domain` traps against the **15-PDF / 642-chunk** SMT corpus (`python backend/scripts/eval_rag_benchmark.py --mode offline`):

| Metric | Observed Result |
| :--- | :---: |
| **Context Recall@5 (Doc + Keywords)** | **95.00%** |
| **Document Recall@5 (File Match)** | **95.00%** |
| **Error-Code Exact Hit Rate** | **100.00%** |
| **Out-of-Domain Refusal Accuracy** | **100.00%** |
| **Retrieval Latency (Mean / P50 / P95)** | **13.78 / 2.92 / 36.21 ms** |

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend API** | Python 3.12, FastAPI, Uvicorn, Pydantic v2 |
| **Database & ORM** | SQLAlchemy 2.0 (Async), `asyncpg` (PostgreSQL) / `aiosqlite` (Local Dev), Alembic |
| **Auth & Security** | PyJWT (HS256), Passlib + Bcrypt, 4-Role RBAC |
| **RAG & Ingestion** | `pdfplumber`, `langchain-text-splitters`, `BAAI/bge-m3`, ChromaDB, Gemini API / Ollama |
| **Frontend Client** | React 18, TypeScript, Vite, Tailwind CSS, Zustand, Axios, `react-markdown`, Recharts, Lucide |
| **Deployment & QA** | Docker, Docker Compose, Nginx SSE Reverse Proxy, Pytest (`76/76` passing) |

---

## Repository Structure

```text
.
├── backend/
│   ├── alembic/                  # Async SQLAlchemy database migrations
│   ├── app/
│   │   ├── core/                 # Settings, async DB engine, JWT security, RBAC dependencies
│   │   ├── models/               # 7 SQLAlchemy ORM models
│   │   ├── rag/                  # Embeddings, ChromaDB, dual-retrieval, guardrails, LLM & SSE
│   │   ├── routers/              # REST & SSE API routers (auth, users, lines, machines, SOPs, tickets, chat, dashboard, admin)
│   │   ├── schemas/              # Pydantic v2 schemas
│   │   ├── services/             # Dashboard KPI analytics & ticket SOP auto-suggestion
│   │   ├── utils/                # pdf_parser.py & chunker.py (table-aware PDF ingestion)
│   │   └── main.py               # FastAPI entrypoint
│   ├── scripts/                  # seed_data.py, generate_additional_sops.py, eval_rag_benchmark.py
│   ├── tests/                    # Automated pytest suite (76 tests)
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/                  # Axios clients & SSE ReadableStream consumer
│   │   ├── components/           # AppShell, ProtectedRoute, MarkdownMessage, PdfViewerModal
│   │   ├── hooks/                # useChatStream hook
│   │   ├── pages/                # Login, Chat, SOPs, Tickets, Dashboard KPI, Admin
│   │   ├── store/                # Zustand authStore
│   │   └── types/                # TypeScript domain contracts
│   ├── Dockerfile
│   └── nginx.conf
├── data/
│   ├── eval/                     # 50-question ground_truth_qa.json & benchmark reports
│   └── sops/                     # 15 SMT technical manuals & factory SOP PDFs (155 pages)
├── docs/                         # System architecture & database schema documentation
└── docker-compose.yml            # PostgreSQL 16 + FastAPI Backend + Nginx React Frontend
```

---

## Engineering Roadmap

| Phase | Milestone | Focus Area | Status |
| :---: | :--- | :--- | :---: |
| **Phase 1** | **M1.1–1.3** | 7-table async ORM, Alembic migrations, seed data, JWT auth, RBAC & CRUD APIs | **Done** |
| **Phase 2** | **M2.1–2.2** | `pdfplumber` Markdown tables, `TableAwareChunker`, `BAAI/bge-m3`, ChromaDB ingestion | **Done** |
| **Phase 3** | **M3.x** | Dual-retrieval, anti-hallucination citations, Gemini/Ollama SSE chat, Dashboard & Admin APIs | **Done** |
| **Phase 4** | **M4.1–4.4** | React 18 + Vite UI: Auth, SSE Chat, PDF Citation Viewer, SOPs, Tickets, Recharts KPI, Admin | **Done** |
| **Phase 5** | **M5.1–5.2** | 50-question RAG evaluation benchmark & Docker Compose production packaging | **Done** |

---

## Getting Started

### Option A: Docker Compose (PostgreSQL + Backend + Frontend)
```powershell
# Copy and customize environment variables as needed (e.g. GEMINI_API_KEY)
docker compose up --build -d
```
* Frontend Web Client: `http://localhost:3000`
* Backend Swagger Docs: `http://localhost:8000/docs`

### Option B: Local Development
#### 1. Backend
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
copy backend\.env.example backend\.env

alembic -c backend/alembic.ini upgrade head
python backend/scripts/seed_data.py
uvicorn app.main:app --app-dir backend --reload --port 8000
```

#### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```
* Frontend Dev Server: `http://localhost:5173` (proxies `/api` and `/health` to `http://127.0.0.1:8000`)

#### One-Command Shortcuts
```powershell
# Windows PowerShell (runs Backend + Frontend together)
.\dev.ps1

# Other targets: backend | frontend | migrate | test | eval
.\dev.ps1 backend
.\dev.ps1 test
```
On Linux/macOS/WSL, `Makefile` provides `make backend`, `make frontend`, `make migrate`, `make seed`, `make test`, `make eval`, and `make docker-up`.

#### Seeded Demo Accounts
| Role | Username | Password |
| :--- | :--- | :--- |
| **System Admin** | `admin` | `Admin@2026` |
| **Factory Manager** | `manager` | `Manager@2026` |
| **Shift Engineer** | `engineer` | `Engineer@2026` |
| **Operator** | `operator` | `Operator@2026` |

### Running Tests & Benchmarks
```powershell
# Run full backend pytest suite (76 tests)
.venv\Scripts\pytest -v backend/tests

# Run reproducible offline RAG retrieval benchmark
.venv\Scripts\python backend/scripts/eval_rag_benchmark.py --mode offline

# Type-check and build frontend
cd frontend; npm run build
```
