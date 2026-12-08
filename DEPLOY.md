# Deploying MarketMate AI to Vercel + Neon Postgres (`pgvector`)

MarketMate AI deploys as a unified **Vercel** project:
- **Frontend:** Static Vite React SPA built from `frontend/dist` (rewritten to `/index.html`).
- **Backend:** Python 3.12 Flask API served via Vercel Serverless Function [`api/index.py`](api/index.py).
- **Database & Vector Search:** **Neon Serverless Postgres** with `pgvector` (`rag_embeddings.embedding_vec`).

---

## 1. Provision Neon Postgres

1. Create a free Neon Postgres project at [neon.tech](https://neon.tech).
2. Copy the pooled or direct connection string (`postgresql://USER:PASSWORD@HOST/neondb?sslmode=require`).
3. Ensure your SQL client or Alembic user can enable extensions (Alembic migration `0003_rag_embeddings.py` runs `CREATE EXTENSION IF NOT EXISTS vector`).

---

## 2. Run Database Migrations & Initial Seed

From your local machine (or CI runner) with `DATABASE_URL` pointing to Neon:

```bash
cd backend
pip install -r ../requirements.txt
alembic upgrade head
DEMO_PASSWORD="ChooseAStrongDemoPassword!" python -m app.seed
```

This creates all tables (`0001_initial_schema` -> `0002_roles` -> `0003_rag_embeddings`), seeds all four roles (`seller@demo`, `broker@demo`, `expert@demo`, `admin@demo`), populates sample catalog/analytics/leads/area insights, and computes initial `pgvector` embeddings in `rag_embeddings`.

---

## 3. Configure Vercel Project & Environment Variables

Connect the repository to Vercel. [`vercel.json`](vercel.json) automatically configures:
- `buildCommand`: `cd frontend && npm install && npm run build`
- `outputDirectory`: `frontend/dist`
- `/api/(.*)` and `/uploads/(.*)` -> `/api/index.py`
- SPA fallback -> `/index.html`

Set these Environment Variables in **Vercel Project Settings -> Environment Variables**:

| Variable | Recommended Value | Notes |
|---|---|---|
| `DATABASE_URL` | `postgresql://...sslmode=require` | Neon Postgres URI (`postgresql+psycopg://` also accepted) |
| `SECRET_KEY` | 48+ random chars | Required for signed Flask sessions & role tokens |
| `SESSION_COOKIE_SECURE` | `true` | Auto-enabled on Vercel Production/Preview |
| `FRONTEND_ORIGIN` | `https://your-app.vercel.app` | Matches deployment origin |
| `VITE_DEMO_MODE` | `true` or `false` | Set `true` only when showing the Demo Login panel |
| `DEMO_PASSWORD` | Strong secret | Used by `python -m app.seed` |
| `AI_PROVIDER` | `local` (or `gemini`) | Zero-cost local template AI works without external keys |
| `GEMINI_API_KEY` | Optional | Server-side only |

---

## 4. Serverless Architecture Notes & Trade-Offs

- **Synchronous CSV Imports:** Because Vercel Functions are stateless request/response handlers rather than an always-on container running `worker.py`, product/customer/analytics CSV imports execute synchronously inside the HTTP request (`<= 2 MB` cap).
- **Ephemeral File Uploads:** On Vercel, local disk is read-only outside `/tmp`, so `UPLOAD_DIR` automatically falls back to `/tmp/marketmate_uploads`. Uploaded product images are ephemeral across cold starts unless paired with external object storage (e.g., Vercel Blob or S3) in a future phase.
- **Database Connections:** Ensure Neon connection pooling (`-pooler` hostname) is used in `DATABASE_URL` so concurrent serverless invocations stay well within connection limits.
