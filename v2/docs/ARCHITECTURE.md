# SENTINELX 2.0 — Architecture

## 1. Overview

SENTINELX 2.0 is a graph-based financial crime intelligence platform. It moves beyond individual transaction classification to investigate connected financial activity — accounts, money flows, and suspicious networks.

It is a **modular monolith**: a single repository containing a Next.js frontend and a FastAPI backend, sharing configuration via environment variables. No unnecessary microservices.

## 2. Tech Stack

### Frontend (`frontend/`)
- Next.js (App Router), React, TypeScript
- Tailwind CSS + shadcn/ui
- Lucide icons
- Recharts (KPI / distribution charts)
- Cytoscape.js (interactive financial transaction graph)
- Framer Motion (page transitions, counters, hover, loading)

### Backend (`backend/`)
- Python 3.13, FastAPI, Uvicorn
- Pydantic v2 (validation/schemas)
- SQLAlchemy 2.0 (ORM)
- PostgreSQL (port 5432 available locally)
- Pandas, NumPy (data pipeline)
- Scikit-learn + XGBoost (fraud models)
- NetworkX (graph intelligence: degree, PageRank, components, communities)
- python-dotenv (config)

### Optional (added only after baseline works)
- SHAP (explainability)
- torch / torch_geometric (GraphSAGE — NOT advertised unless implemented)

## 3. Data

**Primary dataset:** PaySim (synthetic mobile-money transactions, Kaggle `ealaxi/paysim1`).
- Downloaded manually by the user (Kaggle auth may be required).
- Placed in `backend/data/raw/paysim.csv`.
- A clear SYNTHETIC-DATA disclaimer is shown in the UI; sample data is never represented as live banking data.

**Expected columns:** step, type, amount, nameOrig, nameDest, oldbalanceOrg, newbalanceOrig, oldbalanceDest, newbalanceDest, isFraud.
- Schema validated before processing; missing columns are not fabricated.

## 4. Directory Layout (project root)

```
SENTINELX 2.0/
├── frontend/               # Next.js app
├── backend/                # FastAPI app
│   ├── app/
│   │   ├── api/            # route handlers
│   │   ├── core/           # config, logging, security
│   │   ├── db/             # SQLAlchemy session, base
│   │   ├── models/         # SQLAlchemy models
│   │   ├── schemas/        # Pydantic schemas
│   │   └── services/       # ingestion, transactions, features, graph, risk, alerts, investigations
│   ├── data/               # raw / processed CSVs
│   ├── ml/                 # model training, evaluation, artifacts
│   ├── tests/              # backend tests
│   ├── alembic.ini         # DB migrations
│   └── requirements.txt
├── starter/FraudDetection  # original repo (untouched)
├── references/             # reference repos (read-only reference)
├── docs/                   # ARCHITECTURE.md, BUILD_STATUS.md
├── .env.example
├── .gitignore
└── README.md
```

## 5. Backend Services (modular)

| Service | Responsibility |
|---------|---------------|
| Ingestion | CSV validation, cleaning, schema normalization, missing-value handling |
| Transactions | CRUD + search/filter/sort/pagination for transactions |
| Feature engineering | Velocity, totals, counterparties, amount distribution, pass-through, bursts, cash-out patterns |
| Graph construction | NetworkX DiGraph; in/out-degree, weighted degree, components, communities, PageRank |
| Risk scoring | Logistic Regression / Random Forest / XGBoost; class-imbalance handling; time-aware validation |
| Alerts | Prioritized alert feed (Critical/High/Medium/Low) |
| Investigations | Case status (New/Under Review/Escalated/Closed), notes, report export |
| Model evaluation | Precision, Recall, F1, PR-AUC, ROC-AUC, confusion matrix, leakage checks |

## 6. API Design

RESTful JSON API under `/api`. Key endpoints:

- `GET /api/health` — health check
- `POST /api/ingest` — upload & validate a PaySim CSV
- `GET /api/transactions` — list transactions (search, filter, sort, paginate)
- `GET /api/transactions/{id}` — transaction detail + risk explanation
- `GET /api/graph/subgraph?account=...` — bounded 1-/2-hop subgraph (nodes + edges)
- `GET /api/accounts/{id}` — account profile + risk + connected accounts
- `GET /api/alerts` — prioritized alert feed
- `GET /api/investigations` — investigation cases
- `PATCH /api/investigations/{id}` — update status / notes
- `GET /api/metrics` — KPI values for dashboard
- `GET /api/model/evaluation` — model performance metrics

Input validation via Pydantic; structured errors; structured JSON logging; env-based config.

## 7. Frontend Sections

1. Command Center — dashboard KPIs, charts, recent investigations
2. Transaction Intelligence — transaction explorer (search, filter, sort, paginate)
3. Network Intelligence — interactive Cytoscape.js graph (zoom/pan, search, highlight connected, 1-/2-hop)
4. Investigation Workspace — account profile, history, connected accounts, evidence timeline, case status
5. Alert Center — prioritized alert feed; click opens investigation
6. Model Performance — model comparison, metrics, confusion matrix
7. Data Explorer — dataset profiling, schema validation
8. Settings — configuration

Collapsible sidebar + top navigation; responsive layouts.

## 8. Security

- No hardcoded secrets; `.env` + `.env.example`; `.gitignore` excludes `.env`
- File upload validation
- Parameterized / ORM queries (no raw SQL interpolation)
- API route protection
- Never commit real `.env`; never commit credentials

## 9. Demo Mode

If PostgreSQL is not configured, the app runs in demo mode using embedded sample data so the UI is fully functional immediately. A "DEMO / SIMULATED" badge is shown. No sample activity is ever represented as live banking data.

## 10. Decisions (recorded)

- **Cytoscape.js** chosen for the graph over D3.js: better out-of-the-box zoom/pan, node/edge styling, and bounded subgraph rendering for performance.
- **NetworkX** for graph intelligence first; GraphSAGE/PyTorch Geometric only after baseline is verified.
- **PostgreSQL** used when available; demo mode falls back to in-memory/sample data so the app is runnable without DB setup.
- Original credit-card fraud model (starter/FraudDetection) kept separate; not mixed with PaySim graph experiments (incompatible feature schemas).
