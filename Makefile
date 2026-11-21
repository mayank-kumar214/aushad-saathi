# ─────────────────────────────────────────────────────────
# Aushadhi Setu — Makefile (GNU make 3.82+; works in Git Bash / MinGW / WSL)
#
# The two quick starts:
#   make setup         → create .env, install deps, create/seed the database
#   make demo          → run the whole stack (backend, ai-engine, voice-engine,
#                        frontend) with the live demo available
# ─────────────────────────────────────────────────────────

SHELL := /bin/bash
PY    := .venv/Scripts/python.exe
PIP   := $(PY) -m pip

BOLD := \033[1m
GRN  := \033[32m
RESET:= \033[0m

.PHONY: help venv install db-check migrate seed seed-force reset rebuild backend ai-engine voice-engine frontend demo demo-reset fetch-data frontend-build typecheck lint clean setup demo-scenario voices

help: ## Show this help
	@echo "Aushadhi Setu targets:"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  ${BOLD}%-16s${RESET} %s\n", $$1, $$2}'

# ── Environment ─────────────────────────────────────────
venv: ## Create the shared Python virtualenv
	@test -d .venv || python -m venv .venv
	@$(PIP) install --upgrade pip >/dev/null 2>&1 || true

install: venv ## Install all Python dependencies into .venv
	@echo "=> installing all Python dependencies from requirements.txt"
	@$(PIP) install -r requirements.txt
	@echo "=> installing frontend deps"
	@cd frontend && (bun install --frozen-lockfile || bun install)
	@cp -n .env.example .env 2>/dev/null || true
	@echo "${GRN}Dependencies installed. Configure .env with your API keys.${RESET}"

# ── Database (hosted: Supabase Postgres + Upstash Redis) ──
db-check: ## Verify DATABASE_URL / REDIS_URL connectivity (hosted infra)
	@test -f .env || (cp .env.example .env && echo "${BOLD}Created .env from template — fill in your Supabase & Upstash values, then re-run.${RESET}" && exit 1)
	@set -a && . ./.env && set +a && $(PY) -c "import os; from sqlalchemy import create_engine, text; e=create_engine(os.environ['DATABASE_URL']); e.connect().execute(text('select 1')); print('${GRN}Postgres OK (Supabase pooler)${RESET}')"
	@set -a && . ./.env && set +a && $(PY) -c "import os; from backend.app.integrations.redis import redis_client; assert redis_client().ping(); print('${GRN}Redis OK (Upstash / REDIS_URL)${RESET}')"

migrate: ## Run alembic migrations (against Supabase)
	@cd backend && set -a && . ../.env && set +a && ../$(PY) -m alembic upgrade head

seed: ## Seed the database with demo data (idempotent)
	@set -a && . ./.env && set +a && $(PY) scripts/seed_db.py

seed-force: ## Force-reseed core reference tables
	@set -a && . ./.env && set +a && $(PY) scripts/seed_db.py --force

reset: ## Reset demo data (downgrade base -> migrate -> force reseed; infra stays up)
	@cd backend && set -a && . ../.env && set +a && ../$(PY) -m alembic downgrade base
	@$(MAKE) migrate seed-force

rebuild: ## DESTRUCTIVE — drop all tables, re-migrate from current models, seed + ingest
	@echo "${BOLD}Rebuilding database schema from current models (drops ALL tables).${RESET}"
	@echo "You must have copied .env with real Supabase/Upstash values first."
	@$(PY) scripts/reset_schema.py --yes-drop-all
	@$(MAKE) migrate seed fetch-data
	@echo "${GRN}Database rebuilt. Run 'make demo' to start the stack.${RESET}"

fetch-data: ## Fetch/export reference data (Kaggle PHC, OGD, NLEM...)
	@set -a && . ./.env && set +a && $(PY) scripts/ingest_data.py

# ── Services ────────────────────────────────────────────
backend: ## Run the backend API (uvicorn :8000)
	@set -a && . ./.env && set +a && cd backend && ../$(PY) -m uvicorn app.main:app --reload --port 8000

ai-engine: ## Run the AI engine (:8001)
	@set -a && . ./.env && set +a && $(PY) -m uvicorn ai_engine.main:app --reload --port 8001

voice-engine: ## Run the voice engine (:8002)
	@set -a && . ./.env && set +a && $(PY) -m uvicorn voice_engine.main:app --reload --port 8002

frontend: ## Run the Next.js dev server (:3000)
	@cd frontend && bun dev

# ── All services (live demo) ────────────────────────────
demo: ## Run the full stack with the live demo scenario
	@echo "${GRN}Starting backend, ai-engine, voice-engine, frontend...${RESET}"
	@echo "${GRN}Then run 'make demo-scenario' in another terminal to start the live feed.${RESET}"
	@"$(MAKE)" backend &
	@sleep 2
	@"$(MAKE)" ai-engine &
	@sleep 2
	@"$(MAKE)" voice-engine &
	@sleep 2
	@"$(MAKE)" frontend &

demo-scenario: ## Run the Nagpur dengue demo scenario (seeds 12mo history + AI pass)
	@set -a && . ./.env && set +a && $(PY) scripts/run_demo_scenario.py --force

demo-reset: ## Reset demo data to the known scenario
	@set -a && . ./.env && set +a && $(PY) scripts/reset_demo.py
	@echo "${GRN}Demo reset complete — re-run 'make demo' to restart.${RESET}"

# ── Build / QA ──────────────────────────────────────────
frontend-build: ## Build the Next.js app
	@cd frontend && bun run build
typecheck:
	@cd frontend && bun run typecheck
lint:
	@cd frontend && bun run lint

# ── Misc ────────────────────────────────────────────────
voices: ## List available edge-tts voices
	@$(PY) -c "import edge_tts,asyncio,json; print('\n'.join(v['ShortName'] for v in asyncio.run(edge_tts.list_voices())))"
clean: ## Reset local build artefacts (keep .env and hosted infra)
	@rm -rf .venv frontend/node_modules frontend/.next data/raw/* 2>/dev/null || true
	@echo "Cleaned local artefacts. Run 'make setup' to rebuild."
setup: install db-check migrate seed ## Full setup: deps + hosted-infra check + migrate + seed