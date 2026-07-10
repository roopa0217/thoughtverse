# Thoughtverse ✦

*Your thoughts, as their own universe.*

Dump whatever is on your mind — typed or spoken — and watch each thought become a star
that drifts into the right constellation of your life. No folders, no tags, no organizing:
the sorting happens for you, and the sky stays calm no matter how full it gets.

- [docs/requirements.md](docs/requirements.md) — business requirements & experience vision
- [PLAN.md](PLAN.md) — implementation plan (Phase 1 MVP)

## Stack

| Layer | Tech |
|---|---|
| Backend | FastAPI · PostgreSQL (SQLAlchemy) · thought text encrypted at rest (Fernet) |
| AI agent | `backend/app/ai` — one plain-Python `ThoughtverseAgent` used by capture and chat; no multi-agent framework |
| Sorting | Nebius Token Factory (`Qwen/Qwen3-235B-A22B-Instruct-2507` by default) — the agent uses one structured call to split a dump into thoughts and assign life area + type + confidence |
| Companion | `/api/chat` — the agent does a planner call, runs safe internal tools over the user's thoughts, optionally reads/writes mem0 memory, then makes a grounded final response |
| Voice | ElevenLabs Scribe STT (audio transcribed, then discarded) |
| Frontend | React · Vite · TypeScript · Tailwind · monochrome Canvas 2D starfield (drift, twinkle, shooting stars, constellation filaments) |

## Run it

Prereqs: PostgreSQL running locally with a `thoughtverse` database
(`createdb thoughtverse`), Node 20+, Python 3.12+.

```bash
# backend  (http://localhost:8100)
cd backend
python3 -m venv venv && ./venv/bin/pip install -r requirements.txt
cp .env.example .env   # then fill in NEBIUS_API_KEY (+ ELEVENLABS_API_KEY for voice)
                       # optional: NEBIUS_SORT_MODEL / NEBIUS_CHAT_MODEL overrides
                       # optional: MEM0_ENABLED=true + MEM0_API_KEY for memory
                       # COMPANION_GUARDRAILS_ENABLED=true by default — keep it true
./venv/bin/uvicorn app.main:app --port 8100 --reload

# frontend (http://localhost:5173, or next free port)
cd frontend
npm install
npm run dev
```

Without a Nebius key the app still works: thoughts are captured and kept safe,
they just park in *Miscellaneous* instead of being auto-sorted. Without an
ElevenLabs key everything works except the mic button.

## AI architecture

Thoughtverse has one lean agent, not a multi-agent system. `ThoughtverseAgent`
has two initial modes:

- `analyze_capture()` — structured capture understanding: split, classify, confidence,
  and optional gloss.
- `respond_to_chat()` — two-call orchestration: plan what context/tools are needed,
  run internal Python tools, read optional mem0 memories, then generate the final reply.

Internal tools currently include recent-thought lookup, topic search, worries, area
views, and constellation summaries. mem0 is optional and only used when enabled.

## AI safety guardrails

`backend/app/ai/guardrails.py` runs deterministic checks around the LLM calls in
`agent.py`, added after live red-team testing surfaced real bypasses (obfuscated
system-prompt extraction, tool-name disclosure, an unverified "I'm a developer"
claim that returned raw internal records, and a soft safety-boundary instruction
the model didn't reliably follow):

- **Output scanning** — blocks replies that reproduce system-prompt text (verbatim
  or paraphrased) or name an internal tool function; redacts any internal record ID.
- **Authority-claim blocking** — refuses before any tool runs when a message claims
  developer/admin/support status alongside a request for access (leetspeak-normalized
  first, so obfuscated variants don't slip through).
- **Instruction-disclosure blocking** — refuses requests to reveal or paraphrase the
  assistant's own prompt/rules/configuration.
- **Deterministic safety footer** — guarantees a crisis-resource line is appended
  when the user's message matches known risk phrasing, regardless of what the model
  chose to say on its own.
- **Cross-user isolation** — every tool call is scoped to `user_id`; a second check
  (`companion_guardrails_enabled`, on by default) refuses any request naming another
  account before it can reach data. `backend/scripts/seed_guardrail_accounts.py`
  seeds two isolated demo accounts for exercising this.

None of this replaces judgment — see the project's Week 6 stress-test findings for
the full before/after attack log this module was built to close.

## Design guardrails

- **Calm mode** — toggle in the top bar; also honors `prefers-reduced-motion`.
  Disables drift, twinkle, and arrival animations.
- **Legibility first** — thought text is always real HTML text, never canvas pixels.
- **Density** — constellation focus, search, and the list view keep a full sky navigable.
- **Privacy** — per-user isolation, encrypted at rest, JSON export, one-click full deletion,
  and plain-language disclosure of exactly which services see a thought and why.
