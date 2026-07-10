# Thoughtverse — Implementation Plan (Phase 1 MVP)

> **Product name:** Thoughtverse — your thoughts, as their own universe.
> Companion to [docs/requirements.md](docs/requirements.md). This plan covers Phase 1 only;
> Phase 2/3 (clarification, reflection, insights) are deliberately out of scope but the
> architecture leaves room for them.

## What we're building first

The Phase 1 loop from §10: **capture (text + voice) → automatic split & sort → private
per-user storage → calm night-sky review → login, export, delete.** Cheap to run,
no talk-back, no reflection.

## Stack

Aligned with the proven StartupIQ / Patisserie AI stack (Nebius Token Factory for LLMs,
FastAPI backend, central model factory), upgraded to production-grade storage.

| Layer | Choice | Why |
|---|---|---|
| Backend | **FastAPI (Python 3.12) + PostgreSQL via SQLAlchemy** | Production-grade from day one. Local dev via Docker Postgres; deploys cleanly to any managed Postgres (Neon/Supabase/RDS). `pgvector` extension available later for semantic thought search — no separate vector DB needed at this scale. |
| Auth | Email + password, bcrypt hashes, JWT in httpOnly cookie | Simple, standard, no third-party dependency for a privacy-first product. |
| Encryption | Thought text encrypted at rest (AES via `cryptography.Fernet`, key from env) | §8.5 requires content protection. Per-user derived keys can come later. |
| LLM provider | **Nebius Token Factory** (OpenAI-compatible, `api.studio.nebius.ai/v1`) | Same provider as StartupIQ and Patisserie AI — one billing surface, familiar patterns. Central `llm_config.py` factory with env-overridable models, mirroring StartupIQ's `_nebius()` pattern. |
| Sorting model | **`deepseek-ai/DeepSeek-V3.2-fast`** (default; env-swappable) | Fast + cheap — right profile for high-volume split/classify. StartupIQ already uses it for extraction/decision work. `Qwen3-235B-A22B-Instruct` as the quality-upgrade option. JSON output enforced via response_format + the `clean_llm_output` guard pattern from StartupIQ. |
| Voice capture (STT) | **ElevenLabs Scribe** (speech→text) | Best-in-class transcription accuracy. Audio uploaded to backend → transcribed → discarded (never stored), disclosed in the privacy copy per §8.5. |
| Voice talk-back (TTS) | **ElevenLabs TTS** — *Phase 2, opt-in + capped* | Reserved for clarification/reflection voice. Deferred per §9 cost NFR ("expensive chatty capabilities opt-in and capped"). |
| Frontend | **React + Vite + TypeScript + Tailwind** | Best ecosystem for the interaction-heavy canvas UI. |
| Starfield | **Canvas 2D** (single `<canvas>`, rAF loop, culling) | Handles thousands of stars with glow at 60fps; far simpler than WebGL/three.js. Upgrade path to WebGL exists if depth/parallax effects demand it. |

### Environment variables

```
DATABASE_URL=postgresql+psycopg://...
NEBIUS_API_KEY=...
NEBIUS_BASE_URL=https://api.studio.nebius.ai/v1
NEBIUS_SORT_MODEL=deepseek-ai/DeepSeek-V3.2-fast
ELEVENLABS_API_KEY=...
THOUGHT_ENCRYPTION_KEY=...
JWT_SECRET=...
```

## Data model

- `users` — id, email, password_hash, created_at
- `thoughts` — id, user_id, text (encrypted), life_area, thought_type, confidence,
  user_corrected (bool), source (text|voice), created_at, released_at (nullable — future
  shooting-star), position_seed (stable star placement)

Confidence is stored from day one even though MVP files silently — it's the hook for
Phase 2 clarification.

## The sorting call

One chat-completion request to Nebius per dump, JSON-shaped output:

```
input:  raw dump text
output: [{ text, life_area (enum §7A), thought_type (enum §7B), confidence (0–1) }]
```

Rules: never block capture on the LLM — store the raw dump immediately, classify in the
background (FastAPI background task), and let the star "drift into place" when the result
lands. If the call fails or returns malformed JSON (guarded by `clean_llm_output`-style
stripping), the thought lands in Miscellaneous/Note and is flagged for retry.
This satisfies "capture must feel instant" + "thoughts are never lost" (§9).

## Voice capture flow

1. Mic button → record in browser (MediaRecorder, webm/opus)
2. POST audio to backend → ElevenLabs Scribe STT → transcript
3. Audio buffer discarded immediately; transcript enters the same dump pipeline as text
4. Clear recording states in UI (idle / listening / transcribing); text capture always
   available as fallback

## Cosmos design guardrails (baked in, not bolted on)

- **Reduced motion**: respect `prefers-reduced-motion` automatically + an explicit
  in-app "calm mode" toggle. Calm mode = static sky, instant transitions, no drift.
- **Contrast/legibility**: thought text always rendered as UI text (HTML overlay), never
  canvas-painted; palette checked against WCAG AA on the dark background.
- **Density at scale**: stars cluster by constellation with collision-relaxed layout;
  zoomed out, constellations render as soft glows with counts; focus tools = per-
  constellation view, time filter, and full-text search from day one.
- **Restraint**: star type differences are subtle (size/warmth/pull), animation speeds slow,
  nothing blinks. Metaphor never blocks reading, finding, or capturing (§12 risk).

## Build order

1. **Scaffold** — repo layout (`backend/`, `frontend/`), Docker Postgres, env config, README.
2. **Backend core** — DB models + migrations (Alembic), auth (signup/login/logout), thought CRUD.
3. **Sorting engine** — `llm_config.py` Nebius factory; dump endpoint → background
   split/classify → structured storage; correction endpoint (`PATCH /thoughts/{id}`).
4. **Frontend functional shell** — login, capture bar, plain list view. *Verify the whole
   loop end-to-end here, before any cosmos work.*
5. **Night sky** — canvas starfield, constellation layout, pan/zoom, star detail panel
   (read + correct + delete), new-star arrival animation.
6. **Guardrails pass** — calm mode, contrast audit, density behavior with seeded
   1,000+ thoughts, search & filters.
7. **Voice capture** — MediaRecorder → ElevenLabs Scribe pipeline with clear mic states.
8. **Privacy surface** — export all thoughts (JSON), delete account, plain-language
   disclosure of where thought text/audio is processed (Nebius, ElevenLabs).
9. **Polish & verify** — run the app, capture/review/correct/export/delete pass.

## Deferred (Phase 2/3) — and the hooks already in place

- Clarification (spoken via ElevenLabs TTS) → confidence already stored per thought.
- Reflection / travel-to-a-star (voice conversation) → worry is a first-class thought
  type; star detail panel is the natural entry point.
- Shooting-star release → `released_at` column exists from day one.
- Insights → all thoughts timestamped and categorized; semantic search via pgvector +
  Nebius embeddings (`BAAI/bge-en-icl`, as in Patisserie AI) when needed.

## Decisions to confirm with Roopa

1. **App name** — now **Thoughtverse** (folder `thoughtverse`). Runner-ups with "thought":
   Thoughtscape, ThoughtSky, Thought Cosmos, Thoughtstellar.
2. **Sorting model** — DeepSeek-V3.2-fast default vs Qwen3-235B for quality; both on
   Nebius, env-swappable, cheap at MVP scale.
3. **Hero surface** (open question §13) — capture vs review; affects where polish time
   goes in steps 5–6.
