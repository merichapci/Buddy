#!/usr/bin/env python3
"""BUDDY AI server — Python standard library only, no installs.

Serves the web app, persists state in SQLite (buddy.db), and proxies the
optional LLM brain. The API key lives ONLY in this process's environment:

    BUDDY_LLM_API_KEY=sk-... python3 server.py

Optional: BUDDY_LLM_ENDPOINT (default OpenAI chat completions URL),
BUDDY_LLM_MODEL (default gpt-4o-mini), PORT, BUDDY_TOKEN (shared token for
/api/*; the bundled UI is for localhost — add HTTPS + real auth before
exposing it to a network). Without a key, /api/chat returns 503 and the
browser falls back to BUDDY's built-in offline brain.

Run:  python3 server.py          -> http://localhost:8765
"""
import json, os, sqlite3, threading, urllib.request, urllib.error
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).parent
DB = ROOT / "buddy.db"
TOKEN = os.environ.get("BUDDY_TOKEN", "")
LLM_KEY = os.environ.get("BUDDY_LLM_API_KEY") or os.environ.get("OPENAI_API_KEY", "")
LLM_ENDPOINT = os.environ.get(
    "BUDDY_LLM_ENDPOINT", "https://api.openai.com/v1/chat/completions")
LLM_MODEL = os.environ.get("BUDDY_LLM_MODEL", "gpt-4o-mini")
lock = threading.Lock()
BLOCKED = {".env", "buddy.db", "server.py"}  # never served over HTTP


def llm_configured():
    return bool(LLM_KEY)


def scrub(obj):
    """Drop anything key-like before state is stored or exported."""
    if isinstance(obj, dict):
        return {k: scrub(v) for k, v in obj.items()
                if k.lower() not in ("apikey", "api_key", "key", "buddy-api")}
    if isinstance(obj, list):
        return [scrub(v) for v in obj]
    return obj


def build_messages(payload):
    """Assemble the LLM prompt. Context (time/location) and memories are
    supplied by the browser; the key is added server-side only."""
    style = str(payload.get("style", ""))[:2000]
    context = str(payload.get("context", ""))[:2000]
    memories = [str(m)[:500] for m in payload.get("memories", [])[:8]]
    system = style or "You are BUDDY, a friendly robot companion."
    if context:
        system += "\nLive context (trust this for time/date/location):\n" + context
    if memories:
        system += ("\nVerified memories about the user (use only these; "
                   "never invent others):\n" + "\n".join("- " + m for m in memories))
    msgs = [{"role": "system", "content": system}]
    for h in payload.get("history", [])[-10:]:
        if isinstance(h, dict) and h.get("role") in ("user", "assistant"):
            msgs.append({"role": h["role"], "content": str(h.get("content", ""))[:4000]})
    msgs.append({"role": "user", "content": str(payload.get("message", ""))[:8000]})
    return msgs


def call_llm(payload):
    body = json.dumps({"model": LLM_MODEL,
                       "messages": build_messages(payload)}).encode()
    req = urllib.request.Request(LLM_ENDPOINT, data=body, headers={
        "Content-Type": "application/json",
        "Authorization": "Bearer " + LLM_KEY})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = json.loads(r.read())
    return data["choices"][0]["message"]["content"].strip()


def db():
    conn = sqlite3.connect(DB)
    conn.execute("CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, json TEXT)")
    conn.execute("CREATE TABLE IF NOT EXISTS backups (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, json TEXT)")
    return conn


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def _auth_ok(self):
        return not TOKEN or self.headers.get("X-Buddy-Token") == TOKEN

    def _json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers(); self.wfile.write(body)

    def _body(self):
        return json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            return self._json({"ok": True, "app": "BUDDY AI",
                               "brain": "llm" if llm_configured() else "local",
                               "model": LLM_MODEL if llm_configured() else None})
        if path in ("/api/state", "/api/backup"):
            if not self._auth_ok(): return self._json({"error": "unauthorized"}, 401)
            with lock, db() as c:
                row = c.execute("SELECT json FROM state WHERE id=1").fetchone()
                if path == "/api/backup":
                    if row:
                        c.execute("INSERT INTO backups(at,json) VALUES(datetime('now'),?)", (row[0],))
                        c.commit()
                    return self._json({"backed_up": bool(row)})
            return self._json(scrub(json.loads(row[0])) if row else {})
        if Path(path).name in BLOCKED or "/." in path:
            return self._json({"error": "not found"}, 404)
        return super().do_GET()

    def do_PUT(self):
        if urlparse(self.path).path != "/api/state":
            return self._json({"error": "not found"}, 404)
        if not self._auth_ok(): return self._json({"error": "unauthorized"}, 401)
        try:
            data = scrub(self._body())
            assert isinstance(data.get("memories"), list)
        except Exception:
            return self._json({"error": "invalid state"}, 400)
        with lock, db() as c:
            c.execute("INSERT INTO state(id,json) VALUES(1,?) "
                      "ON CONFLICT(id) DO UPDATE SET json=excluded.json",
                      (json.dumps(data),))
            c.commit()
        return self._json({"saved": True, "memories": len(data["memories"])})

    def do_POST(self):
        if urlparse(self.path).path != "/api/chat":
            return self._json({"error": "not found"}, 404)
        if not self._auth_ok(): return self._json({"error": "unauthorized"}, 401)
        if not llm_configured():
            return self._json({"error": "no LLM key configured on the server",
                               "fallback": "local"}, 503)
        try:
            payload = self._body()
            assert str(payload.get("message", "")).strip()
        except Exception:
            return self._json({"error": "invalid request"}, 400)
        try:
            return self._json({"reply": call_llm(payload), "brain": "llm",
                               "model": LLM_MODEL})
        except urllib.error.HTTPError as e:
            return self._json({"error": f"LLM provider HTTP {e.code}",
                               "fallback": "local"}, 502)
        except Exception as e:
            return self._json({"error": f"LLM unreachable: {e}",
                               "fallback": "local"}, 502)

    def log_message(self, fmt, *args):  # quieter logs; never log headers/keys
        if "/api/" not in (args[0] if args else ""):
            super().log_message(fmt, *args)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8765"))
    print(f"BUDDY AI at http://localhost:{port}  "
          f"(brain: {'LLM ' + LLM_MODEL if llm_configured() else 'local offline'})")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
