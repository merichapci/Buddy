#!/usr/bin/env python3
"""BUDDY AI server — Python standard library only, no installs.

Serves the web app, persists state in SQLite (buddy.db), and proxies the
optional LLM brain. The API key lives ONLY in this process's environment:

    BUDDY_LLM_API_KEY=sk-... python3 server.py

Optional: BUDDY_LLM_ENDPOINT (default OpenAI Responses API URL),
BUDDY_LLM_MODEL (default gpt-6.3-astra), PORT, BUDDY_TOKEN (shared token for
/api/*; the bundled UI is for localhost — add HTTPS + real auth before
exposing it to a network). Without a key, /api/chat returns 503 and the
browser falls back to BUDDY's built-in offline brain.

Run:  python3 server.py          -> http://localhost:8765
"""
import json, os, sqlite3, threading, urllib.request, urllib.error, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).parent
DB = ROOT / "buddy.db"
TOKEN = os.environ.get("BUDDY_TOKEN", "").strip()
LLM_KEY = (os.environ.get("BUDDY_LLM_API_KEY") or os.environ.get("OPENAI_API_KEY", "")).strip()
LLM_ENDPOINT = os.environ.get(
    "BUDDY_LLM_ENDPOINT", "https://api.openai.com/v1/responses").strip()
LLM_MODEL = os.environ.get("BUDDY_LLM_MODEL", "gpt-6.3-astra").strip()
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


def build_input(payload):
    """Build multimodal Responses API input. Attachments are request-only."""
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
        if mime in ("image/jpeg", "image/png", "image/webp", "image/gif") or mime == "application/pdf":
            data = item.get("data", "")
            if not isinstance(data, str) or not data.startswith("data:" + mime + ";base64,"):
                raise ValueError("Invalid file data for " + name)
            import base64
            encoded = data.split(",", 1)[1]
            total += len(encoded) * 3 // 4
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


def build_instructions(payload):
    style = str(payload.get("style", ""))[:5000]
    context = str(payload.get("context", ""))[:2000]
    memories = [str(m)[:500] for m in payload.get("memories", [])[:8]]
    instructions = style or "You are BUDDY, a clever, warm robot companion."
    if context:
        instructions += "\nLive context (trust this for time/date/location):\n" + context
    if memories:
        instructions += ("\nVerified memories about the user (use only these; "
                         "never invent others):\n" + "\n".join("- " + m for m in memories))
    return instructions


def _extract_reply(data):
    if isinstance(data.get("output_text"), str) and data["output_text"].strip():
        return data["output_text"].strip()
    parts = []
    for item in data.get("output", []):
        if item.get("type") == "message":
            for content in item.get("content", []):
                if content.get("type") == "output_text" and content.get("text"):
                    parts.append(content["text"])
    if parts:
        return "\\n".join(parts).strip()
    choices = data.get("choices") or []
    if choices:
        message = choices[0].get("message") or {}
        content = message.get("content", "")
        if isinstance(content, str) and content.strip():
            return content.strip()
        if isinstance(content, list):
            return "\\n".join(str(x.get("text", "")) for x in content
                               if isinstance(x, dict) and x.get("text")).strip()
    raise ValueError("AI provider returned no text output")


def _openrouter_chat(payload):
    """Use OpenRouter's chat-completions multimodal format for image requests."""
    endpoint = LLM_ENDPOINT.rstrip("/")
    if endpoint.endswith("/responses"):
        endpoint = endpoint[:-len("/responses")] + "/chat/completions"
    elif not endpoint.endswith("/chat/completions"):
        endpoint = "https://openrouter.ai/api/v1/chat/completions"
    messages = [{"role": "system", "content": build_instructions(payload)}]
    for h in payload.get("history", [])[-10:]:
        if isinstance(h, dict) and h.get("role") in ("user", "assistant"):
            messages.append({"role": h["role"], "content": str(h.get("content", ""))[:4000]})
    content = [{"type": "text", "text": str(payload.get("message", ""))[:8000]}]
    for item in payload.get("attachments", []):
        if not isinstance(item, dict):
            continue
        mime = str(item.get("type", ""))
        name = str(item.get("name", "attachment"))[:180]
        if mime.startswith("image/"):
            data = item.get("data", "")
            if not isinstance(data, str) or not data.startswith("data:" + mime + ";base64,"):
                raise ValueError("Invalid image data for " + name)
            content.append({"type": "image_url", "image_url": {"url": data}})
        elif mime in ("text/plain", "text/markdown", "text/csv", "application/json") or name.lower().endswith((".txt", ".md", ".csv", ".json")):
            content.append({"type": "text", "text": "\\n\\n[File: " + name + "]\\n" + str(item.get("text", ""))[:200000]})
        else:
            raise ValueError("This OpenRouter image route currently supports pictures and text files. PDF files need the Responses API.")
    messages.append({"role": "user", "content": content})
    body = json.dumps({"model": LLM_MODEL, "messages": messages,
                       "max_tokens": 1200}).encode()
    req = urllib.request.Request(endpoint, data=body, headers={
        "Content-Type": "application/json", "Authorization": "Bearer " + LLM_KEY,
        "HTTP-Referer": "https://buddy-ai-production-36b5ce79.up.railway.app/",
        "X-Title": "BUDDY AI"})
    with urllib.request.urlopen(req, timeout=90) as response:
        return _extract_reply(json.loads(response.read()))


def call_llm(payload):
    # OpenRouter's chat-completions multimodal route is more broadly supported
    # for vision than the Responses route. Keep Responses for PDFs and OpenAI.
    is_openrouter = "openrouter.ai" in LLM_ENDPOINT.lower()
    has_images = any(isinstance(x, dict) and str(x.get("type", "")).startswith("image/")
                     for x in payload.get("attachments", []))
    if is_openrouter and has_images:
        return _openrouter_chat(payload)
    body = json.dumps({
        "model": LLM_MODEL,
        "instructions": build_instructions(payload),
        "input": build_input(payload),
        "reasoning": {"effort": "medium"},
        "max_output_tokens": 1200
    }).encode()
    req = urllib.request.Request(LLM_ENDPOINT, data=body, headers={
        "Content-Type": "application/json", "Authorization": "Bearer " + LLM_KEY})
    with urllib.request.urlopen(req, timeout=90) as response:
        return _extract_reply(json.loads(response.read()))
    def do_DELETE(self):
        if urlparse(self.path).path != "/api/state":
            return self._json({"error": "not found"}, 404)
        if not self._auth_ok(): return self._json({"error": "unauthorized"}, 401)
        with lock, db() as c:
            c.execute("DELETE FROM state WHERE id=1")
            c.commit()
        return self._json({"deleted": True})


