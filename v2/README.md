# SENTINELX 2.0

**Graph-Based Financial Crime Intelligence**

> "Detect suspicious transactions. Uncover connected accounts. Investigate financial networks."

A professional fraud investigation platform that moves beyond individual transaction
classification to investigate connected financial activity — accounts, money flows,
and suspicious networks.

---

## ⚠️ Synthetic Data Disclaimer

This platform uses the **PaySim** synthetic mobile-money dataset (Kaggle:
`ealaxi/paysim1`). All transactions, accounts, risk scores, and alerts are
**synthetic/simulated**. Nothing in this application represents live banking data,
real customer information, or actual financial activity. A "DEMO / SIMULATED"
indicator is shown when sample data is in use.

---

## Architecture

Modular monolith:

- **Frontend:** Next.js, React, TypeScript, Tailwind CSS, shadcn/ui, Lucide,
  Recharts, Cytoscape.js, Framer Motion
- **Backend:** Python, FastAPI, SQLAlchemy, Pydantic, Pandas, NumPy,
  Scikit-learn, XGBoost, NetworkX
- **Database:** PostgreSQL (runs on port 5432). Falls back to demo mode when
  unavailable.

See `docs/ARCHITECTURE.md` for the full design.

The **Payment Replay** page runs deterministic synthetic payments through
versioned rules. PostgreSQL stores each payment and its review case once.
See [cloud deployment](docs/CLOUD_DEPLOYMENT.md) for Neon, Render, Vercel and AWS setup.

---

## Repository Layout

```
SENTINELX 2.0/
├── frontend/              # Next.js application
├── backend/               # FastAPI application
│   ├── app/               # API, services, models, schemas, db
│   ├── data/raw/          # Place PaySim CSV here (paysim.csv)
│   ├── ml/                # Model artifacts
│   ├── tests/             # Backend tests
│   └── requirements.txt
├── starter/FraudDetection # original SentinelX v1 repo (untouched)
├── references/            # reference repos (read-only)
├── docs/                  # ARCHITECTURE.md, BUILD_STATUS.md
├── .env.example
├── .gitignore
└── README.md
```

---

## Installation

### 1. Clone / open this folder

This is the project root. `starter/FraudDetection` and `references/` contain
reference material only and are not part of the running application.

### 2. Backend

```powershell
# Create and activate a virtual environment
python -m venv backend/venv
./backend/venv/Scripts/Activate.ps1

# Install dependencies
pip install -r backend/requirements.txt

# Configure environment
copy .env.example .env
# (edit .env if you want to point at a real PostgreSQL)

# Run the backend
cd backend
# Required for Payment Replay after setting DATABASE_URL in .env
python -m alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Backend API docs: `http://localhost:8000/docs`

### 3. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Frontend: `http://localhost:3000`

Open `/replay` and enter the `OPERATOR_TOKEN` from the backend environment. Seed
42 creates eight payments and three review cases. Submitting the same seed
again reports eight duplicates. Use a separate disposable PostgreSQL database
in `REPLAY_TEST_DATABASE_URL` to run the integration checks with `python -m pytest -q`.

### 4. Dataset (PaySim)

PaySim is not bundled. Download it manually from Kaggle
(`https://www.kaggle.com/datasets/ealaxi/paysim1`) and place it at:

```
backend/data/raw/paysim.csv
```

Then call `POST /api/ingest` with the file to load it. Until then, the app runs
in demo mode with embedded sample data.

### 5. PostgreSQL (optional)

PostgreSQL is detected on port 5432 in this environment. To use it:

1. Create a database `sentinelx` and user `sentinel`/`sentinel`.
2. Set `DATABASE_URL` in `.env` and `DEMO_MODE=false`.
3. Run `alembic upgrade head` (from `backend/`) to create tables.

The app works without PostgreSQL using demo mode.

---

## Key Features

| Section | What it does |
|---------|--------------|
| Command Center | KPIs, transaction volume, risk distribution, recent investigations |
| Transaction Intelligence | Searchable, filterable, sortable, paginated transaction explorer |
| Network Intelligence | Interactive Cytoscape.js money-flow graph, 1-/2-hop exploration |
| Investigation Workspace | Account profile, case status, notes, evidence timeline, report export |
| Alert Center | Prioritized Critical/High/Medium/Low alert feed |
| Model Performance | Logistic Regression / Random Forest / XGBoost comparison |
| Data Explorer | Dataset profiling and schema validation |
| Settings | Configuration |

---

## Security

- No hardcoded secrets; configuration via `.env`.
- `.env` is gitignored; `.env.example` is provided.
- Uploaded CSV files are validated before processing.
- Parameterized ORM queries (no raw SQL interpolation).

The original `FraudDetection` repository exposed a hardcoded API key
(`prod-super-secret-key-999`) in its README. That key is **not** used or stored
in SentinelX 2.0. If you still use that repository, rotate the key.

---

## Status

See `docs/BUILD_STATUS.md` for implementation progress and test results.
