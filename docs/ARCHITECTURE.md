# BUDDY AI architecture

Modular by design — each module is replaceable without touching the rest.

```
┌──────────────────────── Browser ────────────────────────┐
│ index.html + css    animated robot, dashboards          │
│ js/app.js           UI wiring                           │
│ js/brain.js   ──► local rules  OR  POST /api/chat       │
│ js/context.js       clock/timezone + opt-in location    │
│ js/memory.js        store + TF-IDF retrieval + graph    │
│ js/personality.js   traits, style prompt, flavour       │
│ js/evolution.js     reflection, consolidation, gaps     │
│ js/voice.js         Web Speech API, wake word           │
└──────────────┬──────────────────────────────────────────┘
               │ PUT/GET /api/state (optional)
┌──────────────▼──────────────────────────────────────────┐
│ server.py (stdlib)  static + SQLite + LLM proxy;        │
│                     API key from env, never sent to UI  │
│ state table = full JSON snapshot · backups table        │
└─────────────────────────────────────────────────────────┘
```

## Scaling path

1. **True vector memory:** replace TF-IDF in `memory.js#search` with an
   embedding model (e.g. a hosted embeddings API or local model) and a
   vector store (sqlite-vec, pgvector, Qdrant). Interface stays `search(q)`.
2. **Better brain:** any OpenAI-compatible model plugs in via
   `BUDDY_LLM_*` environment variables; the server proxies requests so
   the key never reaches the browser.
3. **Multi-user:** add real auth (sessions/OAuth), per-user rows instead of
   the single state snapshot, HTTPS reverse proxy.
4. **Native wake word:** wrap in Electron/Tauri or a mobile shell with a
   dedicated wake-word engine (e.g. Porcupine) for genuine always-on.
5. **Tools/actions:** add a permission-gated tool layer to `brain.js`;
   every consequential action requires explicit user confirmation.

## Data model

`{ memories[], conversations[], profile{}, personality{}, reflections[],
   feedback[], plans[] }` — one JSON document, mirrored in localStorage
and SQLite, exportable as a single backup file.
