# RoleReady: 3D AI job-role & interview coach

A web app where you ask about any job and an animated 3D HR robot coach (**Nova**) explains the role and prepares you for its interview:

- **Role profile:** summary, responsibilities, must-have and nice-to-have skills, tools, experience level, career path and related roles.
- **Interview prep:** 9–10 technical, behavioural (STAR) and HR questions as flip cards with model answers and "what they look for", plus a preparation checklist.
- **Follow-ups:** "harder questions", "only behavioural", "explain the tools". The conversation remembers the role and never repeats questions.

Answers are grounded in **O\*NET 31.0** (U.S. Department of Labor) data on 923 occupations through a RAG pipeline. The project grew out of the Week 5 Day 1 AutoGen assignment (Social Eagle), and that terminal agent still works (see [CLI](#cli-original-assignment)).

## Architecture

```
frontend/ (React + Vite + react-three-fiber)        backend/ (FastAPI + AutoGen)
┌──────────────────────────────┐   POST /api/chat   ┌───────────────────────────────────────────┐
│ 3D avatar stage   │ chat UI  │ ─────────────────▶ │ router agent  → intent + role title       │
│ (Idle/Wave/Yes,   │ role card│ ◀── SSE events ─── │ retriever     → O*NET shortlist (title +   │
│  head tracking,   │ Q&A deck │  status, say,      │                 Chroma vector search)      │
│  lip-sync, voice) │ saved    │  role_profile,     │ matcher agent → picks the right occupation │
└──────────────────────────────┘  interview_prep    │ role analyst ┐ run in parallel, grounded   │
                                                     │ interview    ┘ in the O*NET data + Q bank  │
                                                     │ SQLite: sessions, messages, saved preps    │
                                                     └───────────────────────────────────────────┘
```

| Layer | Choice | Why |
|---|---|---|
| API | FastAPI, Server-Sent Events | Streams progress so the avatar reacts live (thinking → talking). |
| Agents | AutoGen `AssistantAgent` with pydantic `output_content_type` | Typed JSON that the UI renders as cards; one retry on bad or overlong output. |
| RAG | O\*NET roles.json + ChromaDB + `text-embedding-3-small` | Grounds answers in real occupation data. An LLM matcher picks from the shortlist because short titles embed poorly ("Prompt Engineer" ≠ "Industrial Engineers"). |
| Database | SQLite via SQLModel | Chat history for follow-ups and saved prep sheets. Swap `DATABASE_URL` for Postgres. |
| Knowledge graph | Not used | Related roles and skills come from O\*NET metadata. A graph would only pay off for a future career-path or skill-gap feature. |
| 3D | three.js, @react-three/fiber, drei | Procedural HR robot (no model download): glossy shell, visor with glowing arc eyes, antenna and ear lights that react to its state; idle bob, listening/thinking/talking poses, wave/nod/shrug/point gestures, speech-synced mouth, blinking, head tracking; orbiting clickable skills. |

## Setup

Requirements: Python 3.10+ (tested on 3.13), Node 20+ (tested on 24), and an OpenAI API key.

```bash
# 1. Backend
python -m venv venv
venv\Scripts\Activate.ps1            # Windows PowerShell (macOS/Linux: source venv/bin/activate)
pip install -r backend/requirements.txt

# 2. API key: create .env in the repository root
echo OPENAI_API_KEY=your-key > .env

# 3. Build the vector index (embeds 923 roles + 440 questions, takes about a minute and costs about $0.01)
cd backend
python -m app.rag.ingest

# 4. Frontend
cd ../frontend
npm install
```

`backend/data/onet/roles.json` and `backend/data/interview_bank/*.json` are committed, so steps 3–4 are all you need. Without step 3 the app still works with title-only matching.

## Run

Two terminals:

```bash
# Terminal 1: API on http://127.0.0.1:8000
cd backend
uvicorn app.main:app --reload

# Terminal 2: UI on http://localhost:5173 (proxies /api to the backend)
cd frontend
npm run dev
```

Open http://localhost:5173. For a single-server setup, run `npm run build` in `frontend/`; FastAPI then serves `frontend/dist` at http://127.0.0.1:8000.

### Using the app

- Type a role or a question, pick from the O\*NET autocomplete, or click a quick-start card.
- Click a question card to flip it and see the model answer. Filter by category and difficulty, and tick off the checklist.
- Click an orbiting skill around Nova, or a related-role chip, to ask about it.
- Nova waves hello, nods, shrugs, points, follows your cursor, glows while thinking and lights up a mouth while speaking.
- **🔊 Voice on** makes the coach speak with a matching voice (Web Speech API). 🎙 dictates your question (Chrome and Edge).
- **★ Save prep sheet** stores it (open it from **Saved**). **⤓ Markdown** and **⎙ Print / PDF** export it.
- **History** reopens past chats. A chat can also be opened by link with `?session=<id>`.

## Configuration (`.env`)

| Variable | Default | |
|---|---|---|
| `OPENAI_API_KEY` | *(required)* | |
| `MODEL` | `gpt-4o-mini` | Chat model for all agents |
| `TEMPERATURE` | `0.3` | |
| `MAX_TOKENS` | `5000` | Caps runaway generations |
| `EMBED_MODEL` | `text-embedding-3-small` | Rebuild the index after changing it |
| `DATABASE_URL` | `sqlite:///backend/data/hr_assistant.db` | |
| `CORS_ORIGINS` | `["http://localhost:5173", ...]` | JSON list |

## Data pipeline

```bash
cd backend
python scripts/import_onet.py --version 31_0   # download O*NET → data/onet/roles.json
python scripts/seed_interview_bank.py          # draft question banks for 40 popular occupations
python -m app.rag.ingest                       # (re)build data/chroma
```

The interview bank is **drafted by the LLM** (see `generated_by` in each file). Review or edit the JSON files before relying on them, then re-run the ingest.

## Tests

```bash
cd backend
pytest
```

16 tests cover title matching, orchestration event order and failure handling (with fake agents), and the chat SSE, sessions, roles and prep-sheet APIs. They make no network calls.

## CLI (original assignment)

```bash
python backend/cli.py
```

This prints the 5-line Junior Python Developer job description from the original Week 5 Day 1 AutoGen exercise (system message `You are an HR assistant.`).

## Project structure

```
backend/
  app/
    main.py              FastAPI app (also serves frontend/dist if built)
    config.py            settings from .env
    api/                 chat (SSE) · roles · prep · sessions
    agents/              router, matcher, role analyst, interview coach, team orchestration
    rag/                 retriever (title + vector), ingest
    db/                  SQLModel tables
  data/onet/roles.json   O*NET occupations (generated)
  data/interview_bank/   question banks (LLM-drafted)
  scripts/               import_onet.py, seed_interview_bank.py
  tests/
  cli.py                 original terminal agent
frontend/
  src/three/             AvatarStage, Robot (procedural 3D HR robot), speech (voice + lip-sync)
  src/components/        ChatPanel, Composer, RoleCard, InterviewDeck, Drawer, ...
  src/store/             zustand chat state
```

## Credits

- Occupation data: [O\*NET 31.0 Database](https://www.onetcenter.org/database.html) by the U.S. Department of Labor, Employment and Training Administration, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). O\*NET® is a trademark of USDOL/ETA. The data was reformatted for this app.


## Changing the robot

The robot is built from three.js primitives in `frontend/src/three/Robot.tsx` (colours, proportions, poses and gestures are constants at the top and in its frame loop). Its name and preferred voices are in `frontend/src/coaches.ts`.
