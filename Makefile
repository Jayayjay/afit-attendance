.PHONY: help fabric-up fabric-down fabric-smoke app-up app-down \
        dev-backend dev-frontend logs clean all

FABRIC_DIR := fabric-network

help:
	@echo ""
	@echo "  AFIT Blockchain Attendance — make targets"
	@echo ""
	@echo "  Fabric network:"
	@echo "    make fabric-up        Bootstrap Fabric, create channel, deploy chaincode"
	@echo "    make fabric-smoke     Smoke-test the chaincode (OpenSession + query)"
	@echo "    make fabric-down      Stop and clean Fabric containers + volumes"
	@echo ""
	@echo "  App stack (Docker):"
	@echo "    make app-up           Build and start postgres + backend + frontend"
	@echo "    make app-down         Stop app containers"
	@echo "    make logs             Tail all app container logs"
	@echo ""
	@echo "  Local dev (no Docker for app):"
	@echo "    make dev-backend      Run uvicorn with hot-reload (needs local postgres)"
	@echo "    make dev-frontend     Run Vite dev server"
	@echo ""
	@echo "  Full startup:"
	@echo "    make all              fabric-up → register-wallet → app-up"
	@echo "    make clean            fabric-down + app-down"
	@echo ""

# ── Fabric ────────────────────────────────────────────────────────────────────

fabric-up:
	@echo "→ Bootstrapping Fabric network..."
	cd $(FABRIC_DIR) && chmod +x network.sh && ./network.sh up

fabric-smoke:
	cd $(FABRIC_DIR) && ./network.sh smoke

fabric-down:
	cd $(FABRIC_DIR) && ./network.sh down

register-wallet:
	@echo "→ Creating appUser wallet identity..."
	cd $(FABRIC_DIR) && chmod +x register-app-user.sh && ./register-app-user.sh

# ── App stack ─────────────────────────────────────────────────────────────────

app-up:
	@echo "→ Starting application stack..."
	docker compose up -d --build

app-down:
	docker compose down

logs:
	docker compose logs -f backend frontend postgres

# ── Local dev ─────────────────────────────────────────────────────────────────

dev-backend:
	cd backend && uvicorn main:app --reload --port 8000

dev-frontend:
	cd frontend && npm run dev

# ── Compound ──────────────────────────────────────────────────────────────────

all: fabric-up register-wallet app-up
	@echo ""
	@echo "✓ Stack is up."
	@echo "  Frontend  →  http://localhost"
	@echo "  API docs  →  http://localhost:8000/docs"
	@echo ""

clean: app-down fabric-down
