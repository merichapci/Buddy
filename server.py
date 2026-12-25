#!/usr/bin/env python3
"""BUDDY AI server. API credentials remain in environment variables."""
import json, os, sqlite3, threading, urllib.request, urllib.error, base64
from contextlib import closing
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).parent
DB = ROOT / "buddy.db"
TOKEN = os.environ.get("BUDDY_TOKEN", "").strip()
LLM_KEY = (os.environ.get("BUDDY_LLM_API_KEY") or os.environ.get("OPENAI_API_KEY", "")).strip()
LLM_ENDPOINT = os.environ.get("BUDDY_LLM_ENDPOINT", "https://api.openai.com/v1/responses").strip()
LLM_MODEL = os.environ.get("BUDDY_LLM_MODEL", "gpt-6.3-astra").strip()
VISION_MODEL = os.environ.get("BUDDY_VISION_MODEL", "nvidia/nemotron-3.5-super-vl:free").strip()
LOCK = threading.Lock()
BLOCKED = {"server.py", "buddy.db", "buddy.db-shm", "buddy.db-wal", ".env"}


def db():
    conn = sqlite3.connect(DB, timeout=15)
    conn.execute("CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, json TEXT)")
    conn.execute("CREATE TABLE IF NOT EXISTS backups (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, json TEXT)")
    return conn


def scrub(obj):
    if isinstance(obj, dict):
        return {k: scrub(v) for k, v in obj.items()
                if k.lower() not in ("apikey", "api_key", "key", "buddy-api")}
    if isinstance(obj, list):
        return [scrub(v) for v in obj]
    return obj


def build_instructions(payload):
    style = str(payload.get("style", ""))[:5000]
    context = str(payload.get("context", ""))[:2000]
    memories = [str(m)[:500] for m in payload.get("memories", [])[:8]]
    instructions = style or "You are BUDDY, a clever, warm robot companion."
    if context:
        instructions += "\nLive context (trust this for time/date/location):\n" + context
    if memories:
        instructions += "\nVerified memories about the user (use only these; never invent others):\n" + "\n".join("- " + m for m in memories)
    return instructions


def build_input(payload):
    items = []
    for h in payload.get("history", [])[-10:]:
        if isinstance(h, dict) and h.get("role") in ("user", "assistant"):
            items.append({"role": h["role"], "content": str(h.get("content", ""))[:4000]})
    content = [{"type": "input_text", "text": str(payload.get("message", ""))[:8000]}]
    attachments = payload.get("attachments", [])
    if not isinstance(attachments, list) or len(attachments) > 5:
        raise ValueError("Attach up to 5 files per message")
    total = 0
    for item in attachments:
        if not isinstance(item, dict):
            raise ValueError("Invalid attachment")
        name = str(item.get("name", "attachment"))[:180]
        mime = str(item.get("type", ""))
        if mime.startswith("image/") or mime == "application/pdf":
            data = item.get("data", "")
            if not isinstance(data, str) or not data.startswith("data:" + mime + ";base64,"):
                raise ValueError("Invalid file data for " + name)
            encoded = data.split(",", 1)[1]
            try:
                raw_size = len(base64.b64decode(encoded, validate=True))
            except Exception:
                raise ValueError("Invalid base64 file data for " + name)
            total += raw_size
            if total > 25 * 1024 * 1024:
                raise ValueError("Combined attachments exceed 25 MB")
            if mime.startswith("image/"):
                content.append({"type": "input_image", "image_url": data, "detail": "auto"})
            else:
                content.append({"type": "input_file", "filename": name, "file_data": data})
        elif mime in ("text/plain", "text/markdown", "text/csv", "application/json") or name.lower().endswith((".txt", ".md", ".csv", ".json")):
            text = str(item.get("text", ""))
            if len(text) > 200000:
                raise ValueError(name + " is too large to process")
            content.append({"type": "input_text", "text": "\n\n[File: " + name + "]\n" + text})
        else:
            raise ValueError("Unsupported attachment type: " + name)
    items.append({"role": "user", "content": content})
    return items


def extract_reply(data):
    output_text = data.get("output_text")
    if isinstance(output_text, str) and output_text.strip():
        return output_text.strip()
    parts = []
    for item in data.get("output", []):
        if item.get("type") == "message":
            for content in item.get("content", []):
                if content.get("type") == "output_text" and content.get("text"):
                    parts.append(content["text"])
    if parts:
        return "\n".join(parts).strip()
    choices = data.get("choices") or []
    if choices:
        message = choices[0].get("message") or {}
        content = message.get("content", "")
        if isinstance(content, str) and content.strip():
            return content.strip()
        if isinstance(content, list):
            text = "\n".join(str(x.get("text", "")) for x in content
                              if isinstance(x, dict) and x.get("text"))
            if text.strip():
                return text.strip()
    raise ValueError("AI provider returned no text output")


def call_openrouter_vision(payload):
    endpoint = LLM_ENDPOINT.rstrip("/")
    if endpoint.endswith("/responses"):
        endpoint = endpoint[:-len("/responses")] + "/chat/completions"
    elif not endpoint.endswith("/chat/completions"):
        endpoint = "https://openrouter.ai/api/v1/chat/completions"
    messages = [{"role": "system", "content": build_instructions(payload)}]
    for h in payload.get("history", [])[-10:]:
        if isinstance(h, dict) and h.get("role") in ("user", "assistant"):
            messages.append({"role": h["role"], "content": str(h.get("content", ""))[:4000]})
    attachments = payload.get("attachments", [])
    if not isinstance(attachments, list) or len(attachments) > 5:
        raise ValueError("Attach up to 5 files per message")
    total_bytes = 0
    content = [{"type": "text", "text": str(payload.get("message", ""))[:8000]}]
    for item in attachments:
        if not isinstance(item, dict):
            continue
        mime = str(item.get("type", ""))
        name = str(item.get("name", "attachment"))[:180]
        if mime.startswith("image/"):
            data = item.get("data", "")
            if not isinstance(data, str) or not data.startswith("data:" + mime + ";base64,"):
                raise ValueError("Invalid image data for " + name)
            try:
                total_bytes += len(base64.b64decode(data.split(",", 1)[1], validate=True))
            except Exception:
                raise ValueError("Invalid image data for " + name)
            if total_bytes > 25 * 1024 * 1024:
                raise ValueError("Combined attachments exceed 25 MB")
            content.append({"type": "image_url", "image_url": {"url": data}})
        elif mime in ("text/plain", "text/markdown", "text/csv", "application/json") or name.lower().endswith((".txt", ".md", ".csv", ".json")):
            content.append({"type": "text", "text": "\n\n[File: " + name + "]\n" + str(item.get("text", ""))[:200000]})
        else:
            raise ValueError("OpenRouter vision route accepts pictures and text files. PDFs use the Responses API route.")
    messages.append({"role": "user", "content": content})
    body = json.dumps({"model": VISION_MODEL, "messages": messages, "max_tokens": 1200}).encode()
    req = urllib.request.Request(endpoint, data=body, headers={
        "Content-Type": "application/json", "Authorization": "Bearer " + LLM_KEY,
        "HTTP-Referer": "https://buddy-ai-production-36b5ce79.up.railway.app/",
        "X-Title": "BUDDY AI"})
    with urllib.request.urlopen(req, timeout=90) as response:
        return extract_reply(json.loads(response.read()))


def call_llm(payload):
    is_openrouter = "openrouter.ai" in LLM_ENDPOINT.lower()
    has_images = any(isinstance(x, dict) and str(x.get("type", "")).startswith("image/")
                     for x in payload.get("attachments", []))
    if is_openrouter and has_images:
        return call_openrouter_vision(payload)
    body = json.dumps({
        "model": LLM_MODEL, "instructions": build_instructions(payload),
        "input": build_input(payload), "reasoning": {"effort": "medium"},
        "max_output_tokens": 1200
    }).encode()
    req = urllib.request.Request(LLM_ENDPOINT, data=body, headers={
        "Content-Type": "application/json", "Authorization": "Bearer " + LLM_KEY})
    with urllib.request.urlopen(req, timeout=90) as response:
        return extract_reply(json.loads(response.read()))


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def _auth_ok(self):
        return bool(TOKEN) and self.headers.get("X-Buddy-Token") == TOKEN

    def _json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        length = int(self.headers.get("Content-Length", 0))
        if length < 0 or length > 35 * 1024 * 1024:
            raise ValueError("Request body is too large")
        return json.loads(self.rfile.read(length))

    def do_HEAD(self):
        path = urlparse(self.path).path
        if Path(path).name in BLOCKED or "/." in path:
            return self.send_error(404)
        return super().do_HEAD()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            configured = bool(LLM_KEY)
            return self._json({"ok": True, "app": "BUDDY AI",
                "brain": "llm" if configured else "local",
                "model": LLM_MODEL if configured else None,
                "auth_required": True, "token_configured": bool(TOKEN),
                "setup": "missing_api_key" if not configured else "missing_token" if not TOKEN else "ready"})
        if path in ("/api/state", "/api/backup"):
            if not self._auth_ok():
                return self._json({"error": "unauthorized"}, 401)
            with LOCK, closing(db()) as conn:
                row = conn.execute("SELECT json FROM state WHERE id=1").fetchone()
                if path == "/api/backup":
                    if row:
                        conn.execute("INSERT INTO backups(at,json) VALUES(datetime('now'),?)", (row[0],))
                        conn.commit()
                    return self._json({"backed_up": bool(row)})
            return self._json(scrub(json.loads(row[0])) if row else {})
        if Path(path).name in BLOCKED or "/." in path:
            return self._json({"error": "not found"}, 404)
        return super().do_GET()

    def do_PUT(self):
        if urlparse(self.path).path != "/api/state":
            return self._json({"error": "not found"}, 404)
        if not self._auth_ok():
            return self._json({"error": "unauthorized"}, 401)
        try:
            data = scrub(self._body())
            if not isinstance(data, dict) or not isinstance(data.get("memories"), list):
                raise ValueError("invalid state")
        except Exception:
            return self._json({"error": "invalid state"}, 400)
        with LOCK, closing(db()) as conn:
            conn.execute("INSERT INTO state(id,json) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json",
                         (json.dumps(data),))
            conn.commit()
        return self._json({"saved": True, "memories": len(data["memories"])})

    def do_DELETE(self):
        if urlparse(self.path).path != "/api/state":
            return self._json({"error": "not found"}, 404)
        if not self._auth_ok():
            return self._json({"error": "unauthorized"}, 401)
        with LOCK, closing(db()) as conn:
            conn.execute("DELETE FROM state WHERE id=1")
            conn.commit()
        return self._json({"deleted": True})

    def do_POST(self):
        if urlparse(self.path).path != "/api/chat":
            return self._json({"error": "not found"}, 404)
        if not self._auth_ok():
            return self._json({"error": "unauthorized"}, 401)
        if not LLM_KEY:
            return self._json({"error": "No AI provider key is configured on the server"}, 503)
        try:
            payload = self._body()
            if not isinstance(payload, dict) or not (str(payload.get("message", "")).strip() or payload.get("attachments")):
                raise ValueError("empty message")
        except Exception:
            return self._json({"error": "Invalid chat request"}, 400)
        try:
            reply = call_llm(payload)
            return self._json({"reply": reply, "brain": "llm", "model": LLM_MODEL})
        except urllib.error.HTTPError as error:
            try:
                provider = json.loads(error.read().decode("utf-8", "replace"))
                detail_obj = provider.get("error", {})
                detail = detail_obj.get("message", "") if isinstance(detail_obj, dict) else str(detail_obj)
            except Exception:
                detail = ""
            message = "AI provider HTTP " + str(error.code)
            if detail:
                message += ": " + detail[:500]
            return self._json({"error": message}, 502)
        except Exception as error:
            return self._json({"error": "AI provider request failed: " + str(error)[:500]}, 502)

    def log_message(self, fmt, *args):
        if "/api/" not in (args[0] if args else ""):
            super().log_message(fmt, *args)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8765"))
    host = os.environ.get("HOST", "0.0.0.0")
    print("BUDDY AI listening on port " + str(port))
    ThreadingHTTPServer((host, port), Handler).serve_forever()
