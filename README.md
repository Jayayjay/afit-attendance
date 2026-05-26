# AFIT Blockchain Attendance System

A tamper-proof university attendance system backed by Hyperledger Fabric 2.5. Every attendance record is written as an immutable blockchain transaction. Anti-spoofing is enforced on-chain: the smart contract validates nonce freshness (30-second window), GPS geofence, and duplicate detection before writing any record.

---

## Architecture

```
Student/Lecturer/Admin
       │  HTTPS
       ▼
  React (Vite + Tailwind)          ← port 80 (nginx in Docker)
       │  /api/*
       ▼
  FastAPI (Python)                 ← port 8000
   ├── PostgreSQL (off-chain PII)  ← port 5432
   └── Fabric Gateway SDK
          │  gRPC (TLS)
          ▼
  Hyperledger Fabric 2.5
   ├── orderer.afit.edu            ← RAFT orderer
   ├── peer0.studentsorg.afit.edu  + CouchDB
   └── peer0.adminorg.afit.edu     + CouchDB
```

---

## Prerequisites

| Tool | Version | Install |
|---|---|---|
| Docker + Docker Compose | 24+ | https://docs.docker.com/get-docker |
| Go | 1.21+ | https://go.dev/dl |
| Hyperledger Fabric binaries | 2.5.x | See step 1 below |
| Node.js | 20+ | https://nodejs.org |
| Python | 3.12+ | https://python.org |

---

## Quick Start (everything via make)

```bash
# Clone / enter the project
cd afit-attendance

# 1. Download Fabric 2.5 binaries into fabric-network/bin/
curl -sSL https://bit.ly/2ysbOFE | bash -s -- 2.5.9 1.5.12 -d -s
mv fabric-samples/bin fabric-network/bin
rm -rf fabric-samples

# 2. Full bootstrap (Fabric network + wallet + app containers)
make all

# Frontend  →  http://localhost
# API docs  →  http://localhost:8000/docs
```

---

## Step-by-Step Setup

### Step 1 — Fabric binaries

```bash
# Download and place the peer, cryptogen, configtxgen binaries
curl -sSL https://bit.ly/2ysbOFE | bash -s -- 2.5.9 1.5.12 -d -s
mv fabric-samples/bin fabric-network/bin
rm -rf fabric-samples

export PATH="$PWD/fabric-network/bin:$PATH"
```

### Step 2 — Start the Fabric network

```bash
cd fabric-network
./network.sh up
# Expected output:
#   [AFIT] Generating crypto material...
#   [AFIT] Generating channel artifacts...
#   [AFIT] Starting Docker containers...
#   [AFIT] Creating channel attendance-channel...
#   [AFIT] Packaging chaincode...
#   [AFIT] Installing chaincode...
#   [AFIT] Approving chaincode...
#   [AFIT] Committing chaincode...
#   [AFIT] Network is UP. Channel: attendance-channel  Chaincode: attendance
```

### Step 3 — Smoke-test the chaincode

```bash
cd fabric-network
./network.sh smoke
# Should see "Smoke test passed."
```

### Step 4 — Register the application wallet identity

```bash
cd fabric-network
./register-app-user.sh
# Writes wallet/appUser.json
```

### Step 5 — Configure environment

Edit `.env` at the project root:

```dotenv
# Change the JWT secret before any real deployment
JWT_SECRET=your-64-char-random-secret

# Leave FABRIC_STUB_MODE=false to use the real chain
FABRIC_STUB_MODE=false
```

### Step 6 — Start the application stack

```bash
# From project root
docker compose up -d --build

# Verify containers
docker compose ps
```

### Step 7 — Seed initial data

Use the API docs at `http://localhost:8000/docs` or curl:

```bash
BASE=http://localhost:8000/api

# Create admin
curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' -d \
  '{"full_name":"AFIT Admin","email":"admin@afit.edu","password":"Admin123!","role":"admin","staff_id":"ADMIN001"}' | jq .

# Login as admin
TOKEN=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d \
  '{"email":"admin@afit.edu","password":"Admin123!"}' | jq -r .access_token)

# Create a lecturer
curl -s -X POST $BASE/admin/users -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d \
  '{"full_name":"Prof Emeka","email":"emeka@afit.edu","password":"Pw123!","role":"lecturer","staff_id":"LEC001"}' | jq .

# Create a student
curl -s -X POST $BASE/admin/users -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d \
  '{"full_name":"Ada Student","email":"ada@afit.edu","password":"Pw123!","role":"student","matric_no":"CSC/2024/001"}' | jq .

# Get lecturer ID then create a course
LEC_ID=$(curl -s $BASE/admin/users -H "Authorization: Bearer $TOKEN" | jq -r '.[] | select(.role=="lecturer") | .id')
COURSE=$(curl -s -X POST $BASE/admin/courses -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d \
  "{\"title\":\"Computer Networks\",\"course_code\":\"CSC301\",\"lecturer_id\":\"$LEC_ID\",\"total_sessions\":30}")
echo $COURSE | jq .

# Enroll student
COURSE_ID=$(echo $COURSE | jq -r .id)
STU_ID=$(curl -s $BASE/admin/users -H "Authorization: Bearer $TOKEN" | jq -r '.[] | select(.role=="student") | .id')
curl -s -X POST "$BASE/admin/courses/$COURSE_ID/enroll/$STU_ID" -H "Authorization: Bearer $TOKEN" | jq .
```

### Step 8 — Run the golden path

1. **Lecturer logs in** → Open Session → sets GPS geofence → session opens → QR code appears (rotates every 30s)
2. **Student logs in** on phone → Scan QR → camera opens → scans code → GPS fetched automatically → attendance marked
3. **Lecturer** → View Roster → sees student appear in real-time (10s poll)
4. **Admin** → Eligibility Report → sees percentage and pass/fail → Export CSV
5. **Admin** → Audit Trail → enter record ID (`ATT_{sessionId}_{studentId}`) → blockchain history with TX IDs

---

## Development (no Docker for app layer)

```bash
# Terminal 1 — Fabric (if not already up)
cd fabric-network && ./network.sh up

# Terminal 2 — Backend with stub mode (no Fabric needed)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
FABRIC_STUB_MODE=true uvicorn main:app --reload

# Terminal 3 — Frontend
cd frontend && npm install && npm run dev

# Terminal 4 — Tests
cd backend && pytest tests/ -v
```

---

## Stopping the stack

```bash
# Stop app containers (keep Fabric running)
docker compose down

# Stop everything including Fabric
make clean
```

---

## Project structure

```
afit-attendance/
├── Makefile
├── docker-compose.yml           ← full-stack compose
├── .env                         ← environment config
│
├── fabric-network/
│   ├── crypto-config.yaml       org topology
│   ├── configtx.yaml            channel + orderer config
│   ├── docker-compose.yaml      Fabric containers
│   ├── connection-profile.json  Gateway SDK connection info
│   ├── network.sh               bootstrap / teardown script
│   └── register-app-user.sh     creates backend wallet identity
│
├── chaincode/attendance/
│   ├── go.mod
│   └── attendance.go            6 chaincode functions (Go)
│
├── backend/
│   ├── main.py                  FastAPI app
│   ├── models.py                SQLAlchemy ORM
│   ├── schemas.py               Pydantic I/O shapes
│   ├── deps.py                  JWT + role guards
│   ├── fabric_service.py        stub / real gateway toggle
│   ├── routes/                  auth · sessions · attendance · admin
│   ├── tests/test_api.py
│   ├── Dockerfile
│   └── requirements.txt
│
└── frontend/
    ├── src/
    │   ├── App.jsx              role-gated routes
    │   ├── AuthContext.jsx
    │   ├── api.js               axios + JWT
    │   ├── components/          Layout · PrivateRoute
    │   └── pages/
    │       ├── student/         Dashboard · MyCourses · ScanQR · CourseAttendance
    │       ├── lecturer/        Dashboard · OpenSession · LiveQR · SessionRoster
    │       └── admin/           Dashboard · Users · Courses · Eligibility · AuditTrail
    ├── Dockerfile
    └── nginx.conf
```

---

## Chaincode functions

| Function | Caller | Anti-spoofing |
|---|---|---|
| `OpenSession` | Lecturer | Generates nonce, sets geofence + 30s expiry |
| `CloseSession` | Lecturer | Marks session inactive |
| `MarkAttendance` | Student | ① session active ② nonce match + not expired ③ haversine ≤ radius ④ no duplicate |
| `GetSessionAttendance` | Lecturer/Admin | Read-only CouchDB query |
| `GetCourseAttendanceSummary` | Student/Admin | Counts records, returns %, eligibility flag |
| `GetAuditTrail` | Admin | Full `GetHistoryForKey` with TX IDs |

---

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `postgresql://afit:afitpass@postgres:5432/afit_attendance` | Postgres connection string |
| `JWT_SECRET` | *(must set)* | HS256 signing secret — use ≥64 random chars in prod |
| `JWT_EXPIRE_MINUTES` | `480` | Token lifetime |
| `FABRIC_STUB_MODE` | `true` | `false` to use real Fabric network |
| `FABRIC_PEER_ENDPOINT` | — | `host:port` of the peer's Gateway service |
| `FABRIC_PEER_TLS_CERT` | — | Path to peer TLS CA cert |
| `FABRIC_WALLET_PATH` | — | Directory containing `appUser.json` |
| `FABRIC_CHANNEL` | `attendance-channel` | Fabric channel name |
| `FABRIC_CHAINCODE` | `attendance` | Chaincode name |
| `CORS_ORIGINS` | `http://localhost` | Comma-separated allowed origins |

---

## Troubleshooting

**`cryptogen: command not found`**
→ Add `fabric-network/bin` to your `PATH` before running `network.sh up`.

**`docker: Error response — network afit-net not found`**
→ Run `cd fabric-network && ./network.sh up` first; the Fabric compose creates the `afit-net` network that `docker-compose.yml` joins.

**Backend 500 on attendance mark in real mode**
→ Check that `register-app-user.sh` ran successfully and `fabric-network/wallet/appUser.json` exists with valid cert/key content.

**QR scanner not working on desktop browser**
→ `html5-qrcode` requires a camera. Use a mobile browser on the same local network, or test via Chrome with a virtual camera extension.

**Nonce expired error**
→ The lecturer's QR code auto-rotates every 25 seconds. If the student scans after the nonce has cycled, they must re-scan the refreshed code.
