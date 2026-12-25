# BUDDY AI 🤖

An evolving digital robot companion: animated robot face, long-term memory,
voice interaction, reflection, and an optional LLM brain. **No dependencies,
no build step.**

## Run it

**Option A — full app with SQLite persistence (recommended):**

```bash
python3 server.py
# open http://localhost:8765
```

That alone gives you the complete offline BUDDY: robot face, memory,
clock/location awareness, voice, reflection and personality. No key,
no network, no cost.

**Option B — instant, no server:** open `index.html` in Chrome/Edge.
Memory still persists (browser localStorage); only SQLite sync is off.

Voice recognition needs Chrome or Edge and microphone permission.

## Try this conversation

1. `My name is Meric`
2. `Remember that I love building robots`
3. `Remember that my favourite colour is blue` → then `…is teal` (watch it correct itself)
4. `What do you remember about me?`
5. `What time is it?` — BUDDY always knows your local date/time/timezone
6. Tap **📍 Share location**, grant permission, then `Where am I?`
   (coordinates only; BUDDY never invents a place name, and location is
   never saved or exported)
7. `Reflect on our conversations`
8. `What should you learn next?`
9. Rate replies with 👍/👎 — personality traits genuinely drift from feedback.

## Advanced brain (optional, server-side key)

For OpenAI-powered conversation and reasoning, give the **server** your API key via its environment. BUDDY now uses the OpenAI Responses API with GPT-6.3 Astra by default. The key is never typed into the browser, stored in localStorage, included in exports, or present in this source code:

```bash
export BUDDY_LLM_API_KEY=sk-your-own-key      # required for LLM tier
export BUDDY_LLM_MODEL=gpt-6.3-astra            # optional
export BUDDY_LLM_ENDPOINT=https://api.openai.com/v1/responses  # optional, any OpenAI-compatible API
python3 server.py
```

The status pill then shows “LLM brain live”. Relevant memories and live
time/location context are sent with each message; the model is instructed
never to invent memories or location, and it cannot write memories itself —
only your explicit “remember that…” commands do. If the provider is unreachable, BUDDY tells you clearly and does not
substitute an unrelated Wikipedia result or pretend it answered your question. API usage may cost money with your provider.

## File and picture uploads

Use the **＋** button beside the chat box to attach up to five images, PDFs,
or text-based files (TXT, Markdown, CSV and JSON). Ask BUDDY to describe an
image, read a document, extract details or summarise it. Images and PDFs are
sent to the configured OpenAI Responses API; text files are read by the
browser and included with that request. Attachments are request-only and
are not added to BUDDY's long-term memory or stored by the app. The feature
requires the server-side OpenAI brain to be configured. Each file is limited
to 12 MB and combined encoded attachments to 25 MB. API usage may incur charges.

## Tests

```bash
node tests/memory.test.mjs
node tests/context.test.mjs
python3 tests/server_test.py
```

## Structure

```
index.html          robot interface (chat / memory / mind / personality)
css/styles.css      white-and-blue futuristic theme, animated face
js/app.js           UI wiring, dashboards
js/brain.js         reasoning: local brain + optional LLM tier
js/memory.js        long-term memory, TF-IDF retrieval, knowledge graph
js/personality.js   traits that evolve slowly from feedback
js/evolution.js     reflection, consolidation, gap detection, self-evaluation
js/voice.js         speech recognition/synthesis, wake word, hands-free
js/context.js       live clock/timezone + opt-in geolocation
server.py           stdlib-only server + SQLite + LLM proxy (key in env only)
docs/               architecture + honest capability matrix
tests/              node tests for memory logic
```

## Privacy & safety

- Everything is local by default. Nothing leaves your machine unless you
  set a server LLM key (then your message, relevant memories and live
  time/location context go to that provider).
- Location is opt-in per session, held in memory only, and excluded from
  storage and exports.
- Wake word only runs after you switch it on and grant mic permission.
- BUDDY takes no autonomous action on accounts or external services.
- Export/import/delete all data from the Memory tab.
- Optional API auth for the server: `BUDDY_TOKEN=secret python3 server.py`
  (header `X-Buddy-Token`). Keep it on localhost unless you add HTTPS.
