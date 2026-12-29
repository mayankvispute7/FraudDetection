# SENTINELX 2.0 — Project Architecture

## 1. Overview

SENTINELX 2.0 is a graph-based financial crime intelligence platform that moves beyond individual transaction classification to investigate connected financial activity — accounts, money flows, and suspicious networks.

**Core differentiator:** Connected-account and transaction-network intelligence, not just per-transaction fraud scoring.

## 2. Repository Layout (project root)

```
SENTINELX 2.0/
├── frontend/               # Next.js 14 application (App Router, TypeScript)
├── backend/                # FastAPI application (Python 3.13)
│   ├── app/
│   │   ├── api/            # REST route handlers (routes.py)
│   │   ├── core/           # Configuration (config.py)
│   │   ├── db/             # SQLAlchemy session + base (session.py, base.py)
│   │   ├── models/         # SQLAlchemy ORM models (transaction.py)
│   │   ├── schemas/        # Pydantic v2 request/response schemas
│   │   └── services/       # Business logic (ingestion, features, graph, risk, alerts, transactions, investigations)
│   ├── data/               # raw / processed / ml artifacts
│   ├── tests/              # pytest unit tests
│   ├── requirements.txt
│   └── alembic.ini
├── starter/FraudDetection  # original SentinelX v1 repo (PRESERVED, untouched)
├── references/             # reference repos (read-only study material)
│   ├── MoneyTrail-AI       # graph investigation patterns (React + D3.js, Flask, PaySim)
│   └── mule_detection      # graph mule detection on PaySim (NetworkX, RF/GB/GraphSAGE)
├── docs/                   # ARCHITECTURE.md, PROJECT_ARCHITECTURE.md, BUILD_STATUS.md, etc.
├── .env.example            # safe example (no real secrets)
├── .gitignore              # excludes .env, node_modules, __pycache__, etc.
└── README.md
```

## 3. Tech Stack

### Frontend
| Technology | Purpose |
|------------|---------|
| Next.js 14 (App Router) | React framework, SSR/SSG, routing |
| React 18 | UI library |
| TypeScript | Type safety |
| Tailwind CSS | Styling |
| shadcn/ui (custom) | Button, Card, Badge, Input, Table primitives |
| Lucide React | Icons |
| Framer Motion | Animations, transitions |
| Recharts | Data charts |
| Cytoscape.js | Interactive financial transaction graph |

### Backend
| Technology | Purpose |
|------------|---------|
| FastAPI | Web framework, automatic OpenAPI docs |
| Python 3.13 | Runtime |
| SQLAlchemy 2.0 | ORM, database models |
| PostgreSQL | Primary database (port 5432, demo mode fallback) |
| Pydantic v2 | Request/response validation |
| Pandas, NumPy | Data processing |
| Scikit-learn | Logistic Regression, Random Forest, train/test split, metrics |
| XGBoost | Gradient boosting classifier |
| NetworkX | Graph construction, degree, PageRank, components |
| python-dotenv | Environment configuration |
| python-multipart | File upload handling |

### Optional (not advertised unless implemented)
- SHAP (explainability)
- PyTorch Geometric / GraphSAGE (GNN — kept as experimental only)

## 4. Backend Architecture

### 4.1 Services (modular)

| Service | Responsibility |
|---------|---------------|
| `ingestion.py` | CSV validation, schema normalization, missing-value handling, column renaming |
| `features.py` | Behavioral features per account: volume, velocity, counterparties, pass-through ratio, cash-out rate, burst score |
| `graph.py` | NetworkX DiGraph construction, bounded subgraph extraction (1-/2-hop), graph statistics |
| `risk.py` | ML model training (LR/RF/XGB), account risk scoring, feature importance |
| `alerts.py` | Alert generation from scored accounts, evidence text |
| `transactions.py` | DB CRUD for transactions and accounts |
| `investigations.py` | Case management: status (new/under_review/escalated/closed), notes |

### 4.2 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check, demo mode status |
| POST | `/api/ingest` | Upload and validate a CSV dataset |
| GET | `/api/transactions` | List transactions (search, filter, sort, paginate) |
| GET | `/api/transactions/{id}` | Transaction detail |
| GET | `/api/graph/subgraph?account=&hops=` | Bounded subgraph around an account |
| GET | `/api/graph/stats` | Global graph statistics |
| GET | `/api/accounts/{id}` | Account profile with risk score |
| GET | `/api/accounts/{id}/risk` | Account risk score |
| POST | `/api/model/train` | Train and evaluate baseline models |
| GET | `/api/model/evaluation` | Model performance metrics |
| GET | `/api/alerts` | Prioritized alert feed |
| GET | `/api/investigations` | List investigation cases |
| GET | `/api/investigations/{case_id}` | Get investigation case |
| POST | `/api/investigations` | Create investigation case |
| PATCH | `/api/investigations/{case_id}` | Update investigation status/notes |
| GET | `/api/metrics` | KPI values for dashboard |

### 4.3 Database Models (SQLAlchemy)

| Model | Key Fields |
|-------|-----------|
| `Transaction` | id, step, type, amount, name_orig, name_dest, balances, is_fraud, risk_score, risk_category, created_at |
| `Account` | account_id, incoming_volume, outgoing_volume, transaction_count, risk_score, degree, activity_level |
| `Alert` | alert_id, account_id, transaction_id, risk_score, category, evidence, timestamp, investigation_status |
| `Investigation` | case_id, account_id, status, risk_score, notes, created_at, updated_at |

### 4.4 Demo Mode

When PostgreSQL is unavailable or no dataset is loaded, the backend runs in demo mode using an embedded 500-row synthetic PaySim-like dataset. A `demo_mode` flag is returned by `/api/health`.

## 5. Frontend Architecture

### 5.1 Pages (8 sections)
1. **Command Center** — KPIs, charts, recent investigations, top suspicious accounts
2. **Transaction Intelligence** — searchable, filterable, sortable, paginated transaction table
3. **Network Intelligence** — interactive Cytoscape.js money-flow graph
4. **Investigation Workspace** — account profile, case management, evidence timeline
5. **Alert Center** — prioritized alert feed (Critical/High/Medium/Low)
6. **Model Performance** — LR/RF/XGB comparison, metrics, leakage notes
7. **Data Explorer** — dataset profile, schema, ingestion UI
8. **Settings** — configuration, security, system status

### 5.2 Layout
- Collapsible sidebar navigation with DEMO/SIMULATED indicator
- Topbar with search and user profile
- Responsive design (mobile sidebar toggle)

### 5.3 UI Design Language
- Deep midnight navy (`#020617`) and charcoal backgrounds
- Restrained cyan/blue accents (`#22d3ee`, `#06b6d4`)
- Amber warnings, red critical-risk indicators
- Premium typography, fine borders, clear information hierarchy
- Framer Motion for page transitions and animations

## 6. Data Flow

1. User uploads a PaySim CSV via `/api/ingest`
2. Backend validates schema (required: step, type, amount, nameOrig, nameDest, isFraud)
3. Backend cleans data (renames columns, handles missing values, type coercion)
4. Backend builds NetworkX graph from account relationships
5. Backend engineers behavioral features per account
6. Backend trains/evaluates ML models (time-aware split, class imbalance handling)
7. Backend generates risk scores and alerts
8. Frontend reads from the active dataset via REST API
9. All modules (dashboard, transactions, graph, investigation, alerts) display the same active dataset

## 7. Leakage Prevention

Post-transaction balance fields (`oldbalanceOrg`, `newbalanceOrig`, `oldbalanceDest`, `newbalanceDest`) are **excluded** from ML features to prevent target leakage. Features are computed from pre-transaction behavioral data only (volumes, counts, ratios, patterns).

## 8. Repositories Studied

| Repository | Purpose | Code Reused? |
|------------|---------|--------------|
| `starter/FraudDetection` | Original SentinelX v1 | NO — preserved untouched, studied for patterns only |
| `references/MoneyTrail-AI` | Graph investigation UI patterns | NO — studied for 2-hop subgraph, risk scoring, alert feed patterns |
| `references/mule_detection` | Graph mule detection on PaySim | NO — studied for feature engineering (passthrough, cashout, burst), PageRank, communities |

No code was copied from any reference repository. All implementation is original, built specifically for SentinelX 2.0.

## 9. Implementation Decisions

- **Cytoscape.js** chosen over D3.js for the graph: better out-of-the-box zoom/pan, node/edge styling, and bounded subgraph rendering
- **NetworkX** for graph intelligence first; GNNs only as separate experimental models if benchmarked
- **PostgreSQL** used when available; demo mode falls back to in-memory/sample data
- Original credit-card fraud model kept separate from PaySim graph experiments (incompatible feature schemas)
- No hardcoded secrets; configuration via `.env` + `.env.example`
- No GraphSAGE/PyTorch Geometric advertised unless implemented and benchmarked
