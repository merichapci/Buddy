# Capability matrix — real vs simulated (honest labels)

| Feature | Status | How it actually works |
|---|---|---|
| Persistent memory across sessions | ✅ Real | localStorage + SQLite via `server.py` |
| Inspect / correct / delete memories | ✅ Real | Memory dashboard; corrections replace old values |
| Semantic search | ⚠️ Real but lightweight | TF-IDF cosine similarity locally — not neural embeddings. Swap in a vector DB (see ARCHITECTURE) for true embeddings |
| Knowledge graph | ✅ Real (simple) | Edges auto-created between similar memories, shown in Mind tab |
| Learning from feedback | ✅ Real (bounded) | 👍/👎 nudges personality traits; approval rate tracked |
| Reflection / consolidation / gap detection | ✅ Real | Deterministic analysis of stored data; dedupes + expires temporary memories |
| "Retraining the AI model" | ❌ Not claimed | Growth = memory + personality + retrieval. No fake self-retraining |
| Complex open-ended reasoning | 🔌 Optional | Built-in local brain covers memory/maths/planning/emotion cues; full reasoning needs your LLM key in the **server** environment (`BUDDY_LLM_API_KEY`) — never in the browser |
| Knows the time/date/timezone | ✅ Real | Device clock read fresh on every message; live clock in the UI; passed to the LLM as context |
| Knows your location | ⚠️ Opt-in | Browser geolocation after you tap Share location + grant permission. Coordinates + accuracy only — no invented place names, never saved/exported. Off by default |
| Voice replies + voice choice | ✅ Real | Browser speech synthesis; voices depend on OS/browser |
| Speech recognition | ✅ Real | Web Speech API (Chrome/Edge); needs mic permission |
| Wake word "Buddy…" | ⚠️ Real with limits | Continuous recognition after opt-in; browsers forbid true background always-on listening, and it uses battery/CPU |
| Hands-free / interruptible | ✅ Real | Auto re-listens after speaking; 🎙 cuts off speech |
| Autonomous actions on accounts/services | ❌ Deliberately absent | No unrestricted access; consequential actions need permission |
| Auth | ⚠️ Basic | Optional shared token for local server; add real auth + HTTPS before hosting publicly |
| Backup / recovery | ✅ Real | JSON export/import + server-side backup table |
