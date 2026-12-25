import { getServerToken, authHeaders } from "./auth.js?v=26";
// BUDDY long-term memory: localStorage + optional private SQLite sync.
// Retrieval is TF-IDF cosine similarity, not a neural embedding.
const KEY = "buddy-ai-v1";
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const STOP = new Set("the a an and or to of in is are was i you my me it that this for on with as at be do does what when how".split(" "));
export const tokenize = s => (s.toLowerCase().match(/[a-z0-9']+/g) || []).filter(w => !STOP.has(w) && w.length > 2);

export class Memory {
  constructor() {
    this.data = JSON.parse(localStorage.getItem(KEY) || "null") || {
      memories: [], deletedMemoryIds: [], conversations: [], profile: {}, personality: null,
      reflections: [], feedback: [], plans: [], created: new Date().toISOString()
    };
    if (!Array.isArray(this.data.deletedMemoryIds)) this.data.deletedMemoryIds = [];
    this.syncFromServer();
  }
  save() {
    localStorage.setItem(KEY, JSON.stringify(this.data));
    const snapshot = JSON.stringify(this.data);
    this.syncQueue = (this.syncQueue || Promise.resolve()).catch(() => {}).then(() =>
      fetch("/api/state", { method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }), body: snapshot })
    ).catch(() => {});
  }
  async syncFromServer() {
    if (this.syncing) return;
    this.syncing = true;
    try {
      const health = await fetch("/api/health").then(r => r.json()).catch(() => ({}));
      if (health.auth_required && !getServerToken(true)) return;
      const r = await fetch("/api/state", { headers: authHeaders() });
      if (!r.ok) return;
      const server = await r.json();
      if (!server || !Array.isArray(server.memories)) return;
      const mergeItems = (local = [], remote = []) => {
        const map = new Map();
        [...remote, ...local].forEach((item, index) => {
          if (!item) return;
          const key = item.id || item.at || item.created ||
            (item.role ? item.role + ":" + item.text : "entry:" + index);
          const previous = map.get(key);
          const itemTime = Date.parse(item.updated || item.at || item.created || 0) || 0;
          const previousTime = previous ? (Date.parse(previous.updated || previous.at || previous.created || 0) || 0) : -1;
          if (!previous || itemTime >= previousTime) map.set(key, item);
        });
        return [...map.values()];
      };
      const deleted = [...new Set([...(server.deletedMemoryIds || []), ...(this.data.deletedMemoryIds || [])])];
      const merged = {
        ...server, ...this.data, deletedMemoryIds: deleted,
        memories: mergeItems(this.data.memories, server.memories).filter(m => !deleted.includes(m.id)),
        conversations: mergeItems(this.data.conversations, server.conversations),
        reflections: mergeItems(this.data.reflections, server.reflections),
        feedback: mergeItems(this.data.feedback, server.feedback),
        plans: mergeItems(this.data.plans, server.plans),
        profile: { ...(server.profile || {}), ...(this.data.profile || {}) },
        personality: { ...(server.personality || {}), ...(this.data.personality || {}) }
      };
      this.data = merged;
      localStorage.setItem(KEY, JSON.stringify(merged));
      const saved = await fetch("/api/state", { method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(merged) });
      if (!saved.ok) throw new Error("Cloud memory sync failed");
      document.dispatchEvent(new CustomEvent("buddy:synced"));
    } catch { /* local data remains available when the server is offline */ }
    finally { this.syncing = false; }
  }
  add(text, kind = "fact", source = "user") {
    text = text.trim(); if (!text) return null;
    const subj = text.match(/^(.{3,40}?)\s+(?:is|are)\s+/i)?.[1]?.toLowerCase();
    let replaced = null;
    if (subj) {
      const old = this.data.memories.find(m =>
        m.text.toLowerCase().startsWith(subj + " is") || m.text.toLowerCase().startsWith(subj + " are"));
      if (old && old.text.toLowerCase() !== text.toLowerCase()) {
        replaced = old.text; old.text = text; old.updated = new Date().toISOString(); old.kind = kind;
        this.save(); return { memory: old, replaced };
      }
    }
    if (this.data.memories.some(m => m.text.toLowerCase() === text.toLowerCase()))
      return { memory: null, duplicate: true };
    const memory = { id: uid(), text, kind, source, uses: 0,
      created: new Date().toISOString(), updated: new Date().toISOString(),
      links: this.search(text, 3).map(x => x.memory.id) };
    this.data.memories.push(memory);
    this.data.deletedMemoryIds = (this.data.deletedMemoryIds || []).filter(id => id !== memory.id);
    this.save();
    return { memory, replaced };
  }
  remove(id) {
    this.data.deletedMemoryIds = [...new Set([...(this.data.deletedMemoryIds || []), id])];
    this.data.memories = this.data.memories.filter(m => m.id !== id);
    this.save();
  }
  edit(id, text) {
    const m = this.data.memories.find(x => x.id === id);
    if (m && text.trim()) { m.text = text.trim(); m.updated = new Date().toISOString(); this.save(); }
  }
  search(query, limit = 5) {
    const docs = this.data.memories; if (!docs.length) return [];
    const df = {};
    docs.forEach(d => new Set(tokenize(d.text)).forEach(w => df[w] = (df[w] || 0) + 1));
    const vec = text => {
      const v = {};
      tokenize(text).forEach(w => v[w] = (v[w] || 0) + Math.log(1 + docs.length / (1 + (df[w] || 0))));
      return v;
    };
    const q = vec(query), qn = Math.hypot(...Object.values(q)) || 1;
    return docs.map(memory => {
      const v = vec(memory.text), vn = Math.hypot(...Object.values(v)) || 1;
      const dot = Object.keys(q).reduce((sum, w) => sum + q[w] * (v[w] || 0), 0);
      const recency = 1 + Math.max(0, 0.15 - (Date.now() - Date.parse(memory.updated || memory.created)) / 864e8);
      return { memory, score: (dot / (qn * vn)) * recency };
    }).filter(x => x.score > 0.04).sort((a, b) => b.score - a.score).slice(0, limit);
  }
  log(role, text) {
    this.data.conversations.push({ id: uid(), role, text, at: new Date().toISOString() });
    this.data.conversations = this.data.conversations.slice(-2000);
    this.save();
  }
  exportJSON() {
    const clean = JSON.parse(JSON.stringify(this.data, (k, v) =>
      ["apikey", "api_key", "key", "buddy-api", "location"].includes(k.toLowerCase()) ? undefined : v));
    return JSON.stringify(clean, null, 2);
  }
  importJSON(json) {
    const d = JSON.parse(json);
    if (!Array.isArray(d.memories)) throw new Error("Not a BUDDY backup");
    if (!Array.isArray(d.deletedMemoryIds)) d.deletedMemoryIds = [];
    this.data = d; this.save();
  }
  async wipe() {
    if (this.wiping) return;
    this.wiping = true;
    let serverCleared = false;
    try {
      await (this.syncQueue || Promise.resolve());
      const r = await fetch("/api/state", { method: "DELETE", headers: authHeaders() });
      serverCleared = r.ok;
    } catch {}
    localStorage.removeItem(KEY);
    if (!serverCleared) alert("Device data deleted, but Railway data deletion could not be confirmed.");
    location.reload();
  }
}
