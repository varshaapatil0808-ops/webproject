# MarketMate AI — Smart Neighbourhood Marketing Assistant

> **Tagline (editable placeholder):** *Your marketing, made simple.*

MarketMate AI is a responsive, Instagram-inspired digital marketing workspace designed for local shops, multi-shop brokers, area market experts, and platform admins. Built with **React + TypeScript + Tailwind CSS**, **Flask + SQLAlchemy + Alembic**, and **Neon Postgres (`pgvector`)**, it deploys directly to **Vercel** or runs 100% locally with **zero paid API keys required**.

---

## Key Features

### 1. Role-Based Workspaces (`SELLER`, `BROKER`, `AREA_EXPERT`, `ADMIN`)
- **Seller (`SELLER`):** Full ownership of Shop Profile, Product Catalog, Instagram-style **Content Studio** (human-approved drafts only), Week-by-Week Campaign Planner, Customer Groups, **Offer Lab with Profit Guard**, Honest Numbers Analytics, and Evidence-Linked Improvements.
- **Broker (`BROKER`):** Linked to multiple seller shops via `broker_sellers`, with an interactive **Active Shop** switcher in the header/sidebar, read-mostly catalog/campaign/analytics visibility, Content Studio drafting & approval on behalf of linked shops, and masked **Broker Lead Pipeline** (`/leads`).
- **Area Expert (`AREA_EXPERT`):** Read-only shop browsing plus area-scoped **Local Area Market Insights** (`/insights`) with a **Verified Expert** badge covering demand trends, festivals/seasons, and pricing benchmarks.
- **Admin (`ADMIN`):** Live plan pricing/quota management, prompt templates overview, and abuse review moderation (`/admin`).
- **Route Guards & `/403`:** Enforced both server-side via role tokens/decorators and client-side with role-aware navigation + `/403` access restricted page.

### 2. Two-Compartment Layout & Animated In/Out Carousels
- **`<PageShell>`:** Every workspace page pairs **Compartment A** (primary workflow) and **Compartment B** (tailored insights, RAG recommendations, and role context), each with independent loading, empty, and error states — stacked cleanly inside a `630px` column on mobile and displayed side-by-side on wide screens.
- **`<AutoCarousel>`:** Accessible, theme-aware carousel across every page with autoplay + loop, pause on hover/focus, mobile touch swipe, Left/Right/Home/End keyboard controls, directional in-and-out slide animations, lazy images, and `prefers-reduced-motion` support.

### 3. PGVector RAG Recommendations
- Indexes shops, products, offers, and area insights into Neon Postgres `pgvector` (`rag_embeddings` with cosine similarity `<=>` and automatic SQLite cosine fallback locally).
- Exposes `GET /api/rag/recommendations?surface=...&role=...` with Plain-Words-aware blurbs, DB caching (`rag_cache`), and recent/popular item fallbacks.

### 4. Visual Polish & Zero-Friction Onboarding
- **5-Second 3D Intro Splash:** 3D CSS-perspective MarketMate logo animation with countdown bar and Skip option.
- **Page Loading Animations:** Branded dual-ring loader (`PageLoader`) and route progress transitions.
- **Home Page Trio Cards:** Three role showcase pillars illuminated with a five-color ambient palette (`#14B8A6`, `#10B981`, `#F59E0B`, `#F43F5E`, `#6366F1`).
- **Plain-Words Mode & Dark/Light Theme:** Toggleable across every page.

---

## Project Structure

```text
MarketMate_project/
├── api/
│   └── index.py              # Vercel Python serverless WSGI entrypoint
├── backend/
│   ├── app/
│   │   ├── models.py         # SQLAlchemy models + RBAC & RAG tables
│   │   ├── routes/           # REST API blueprints (/api/v1/*, /api/rag/*)
│   │   ├── services/         # AI adapter, RAG, segmentation, profit guard, PDF
│   │   ├── security.py       # Auth, CSRF, tenant resolution, @require_roles
│   │   └── seed.py           # Idempotent multi-role + catalog + RAG seeder
│   ├── migrations/
│   │   └── versions/
│   │       ├── 0001_initial_schema.py
│   │       ├── 0002_roles.py
│   │       └── 0003_rag_embeddings.py
│   ├── tests/                # pytest test suite
│   └── requirements.txt
├── frontend/
│   ├── public/images/        # Custom role & product SVG illustrations
│   ├── src/
│   │   ├── components/       # Layout, PageShell, AutoCarousel, IntroSplash, PageLoader
│   │   ├── context/          # AuthContext, PlainWordsContext
│   │   └── pages/            # Workspace, Auth, Leads, Insights, Admin, /403
│   └── package.json
├── docs/                     # Setup Guide, Prompt Templates, Demo Walkthrough
├── DEPLOY.md                 # Vercel + Neon Postgres deployment instructions
├── Makefile                  # seed, migrate, test, build shortcuts
├── requirements.txt          # Root Vercel Python dependencies
└── vercel.json               # Vercel SPA rewrites & Python serverless config
```

---

## Quick Local Startup

### Prerequisites
- Python 3.12+
- Node.js 20+

### 1. Install Dependencies
```bash
python -m venv backend/.venv
# Windows PowerShell:
backend/.venv/Scripts/pip install -r requirements.txt
# macOS / Linux:
# backend/.venv/bin/pip install -r requirements.txt

cd frontend
npm install
```

### 2. Migrate & Seed Demo Accounts
```bash
cd backend
alembic upgrade head
# Set DEMO_PASSWORD as needed (defaults to DemoPass123! locally)
python -m app.seed
```

Seeded demo accounts (visible in the `/login` **Demo login** panel when `VITE_DEMO_MODE=true`):
| Role | Email | Default Capabilities |
|---|---|---|
| `SELLER` | `seller@demo` | Full shop catalog, Content Studio, campaigns, customers, offers, analytics |
| `BROKER` | `broker@demo` | Multi-shop switcher, Content Studio draft/approve, lead pipeline (`/leads`) |
| `AREA_EXPERT` | `expert@demo` | Verified regional insights (`/insights`), read-only shop browsing |
| `ADMIN` | `admin@demo` | Platform plans, templates, moderation (`/admin`) + full access |

### 3. Run Locally
- **Windows one-click (built SPA + API on `http://127.0.0.1:5055`):**
  ```bat
  start.bat
  ```
- **Windows dev mode (API `5055` + Vite HMR `5173`):**
  ```powershell
  .\run-local.ps1
  ```

---

## Running Tests

### Backend
```bash
cd backend
ruff check .
pytest -v
```

### Frontend
```bash
cd frontend
npm run lint
npm run build
npm test
```

---

## Deploying to Vercel + Neon Postgres

See [`DEPLOY.md`](DEPLOY.md) for complete steps to provision Neon Postgres (`pgvector`), run `alembic upgrade head`, seed data, and deploy both the Vite SPA and Python serverless API on Vercel.

---

## Additional Documentation

- [Deployment Guide (Vercel + Neon)](DEPLOY.md)
- [Local & Environment Setup](docs/SETUP_GUIDE.md)
- [Prompt Templates Guide](docs/PROMPT_TEMPLATES.md)
- [Demo Walkthrough Script](docs/DEMO_SCRIPT.md)
