# MarketMate AI — Local & Cloud Setup Guide

## 1. Local Development (Python + Vite, SQLite or Neon Postgres)

### Backend setup
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r ../requirements.txt
alembic upgrade head
DEMO_PASSWORD=DemoPass123! python -m app.seed
flask --app "app:create_app()" run --host 127.0.0.1 --port 5055
```

### Frontend setup
```bash
cd frontend
npm install
VITE_DEMO_MODE=true VITE_API_PROXY_TARGET=http://127.0.0.1:5055 npm run dev
```

Or use `.\run-local.ps1` / `start.bat` on Windows for one-command local launch.

## 2. Optional Free Local LLM (Ollama)

If you run Ollama locally (`ollama pull llama3.2`), set:
```env
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2
```

## 3. Optional Gemini API

If you later choose to connect a Gemini API key on the server only:
```env
AI_PROVIDER=gemini
GEMINI_API_KEY=your_server_only_key
```

## 4. Running Tests

Backend (`pytest`):
```bash
cd backend
pytest -v
ruff check .
```

Frontend (`Vitest`):
```bash
cd frontend
npm run lint
npm run build
npm test
```

## 5. Production Deployment

See [DEPLOY.md](../DEPLOY.md) for step-by-step instructions to deploy to **Vercel** + **Neon Postgres (`pgvector`)**.
