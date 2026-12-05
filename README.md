# AI Script Writer

AI Script Writer is a generative-AI application for turning creative ideas
into structured scripts through an outline-first workflow. It has a FastAPI
backend and a React + Tailwind CSS frontend (Vite).

## Project structure

```text
AiScriptWriter/
├── backend/
│   ├── app/             # FastAPI application and business logic
│   ├── alembic/         # Database migrations
│   ├── scripts/         # Backend maintenance scripts
│   ├── tests/           # Backend tests
│   ├── requirements.txt
│   └── README.md        # Backend setup, configuration, and API details
└── frontend/
    ├── src/             # React pages, components, and API client
    └── package.json
```

The backend has its own detailed setup, configuration, migration, Docker, and
API instructions in [`backend/README.md`](backend/README.md). Run backend
commands from the `backend/` directory.

## Local backend setup

From the project root:

```bash
cd backend
# If a venv exists from before relocating this project, preserve it as .venv
# until the replacement environment is installed and verified.
mv venv .venv
python3 -m venv venv
source venv/bin/activate
python -m pip install -r requirements.txt
```

The checked-in commands assume there is an existing `venv/` to preserve. On a
fresh checkout, omit the `mv` command. Keep the old `.venv/` until the new
environment has been verified.

Configure local settings in `backend/.env`; use `backend/.env.example` as a
reference. Do not commit `.env` or other credentials.

## Frontend

From the project root, with the backend running on http://localhost:8000:

```bash
cd frontend
cp .env.example .env   # sets VITE_API_BASE_URL
npm ci
npm run dev
```

Open http://localhost:5173. Run only one dev server: if 5173 is busy, Vite
moves to another port, and the backend rejects it unless that origin is listed
in `CORS_ALLOWED_ORIGINS` in `backend/.env`.
