import { getServerToken, authHeaders } from "./auth.js?v=26";
// BUDDY long-term memory: localStorage + optional SQLite sync via server.py.
// Retrieval is TF-IDF cosine similarity (real, local, no model download).
// It is "semantic-ish", not a neural embedding — see docs/CAPABILITIES.md.
const KEY = "buddy-ai-v1";
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const STOP = new Set("the a an and or to of in is are was i you my me it that this for on with as at be do does what when how".split(" "));
export const tokenize = s => (s.toLowerCase().match(/[a-z0-9']+/g) || []).filter(w => !STOP.has(w) && w.length > 2);

export class Memory {
  constructor() {
    this.data = JSON.parse(localStorage.getItem(KEY) || "null") || {
      memories: [], conversations: [], profile: {}, personality: null,
      reflections: [], feedback: [], plans: [], created: new Date().toISOString()
    };
    this.syncFromServer();
  }
  save() {
    localStorage.setItem(KEY, JSON.stringify(this.data));
    fetch("/api/state", { method: "PUT", headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(this.data) }).catch(() => {}); // file:// mode: local only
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
      const mergeById = (local = [], remote = []) => {
        const map = new Map();
        [...remote, ...local].forEach(item => {
          if (!item || !item.id) return;
          const prior = map.get(item.id);
          const newer = !prior || Date.parse(item.updated || item.at || item.created || 0) >=
            Date.parse(prior.updated || prior.at || prior.created || 0);
          if (newer) map.set(key, item);
        });
        return [...map.values()];
      };
      const merged = {
        ...server, ...this.data,
        deletedMemoryIds: [...new Set([...(server.deletedMemoryIds || []), ...(this.data.deletedMemoryIds || [])])],
        memories: mergeById(this.data.memories, server.memories).filter(m =>
          ![...(server.deletedMemoryIds || []), ...(this.data.deletedMemoryIds || [])].includes(m.id)),
        conversations: mergeById(this.data.conversations, server.conversations),
        reflections: mergeById(this.data.reflections, server.reflections),
        feedback: mergeById(this.data.feedback, server.feedback),
        plans: mergeById(this.data.plans, server.plans),
        profile: { ...(server.profile || {}), ...(this.data.profile || {}) },
        personality: { ...(server.personality || {}), ...(this.data.personality || {}) }
      };
      this.data = merged;
      localStorage.setItem(KEY, JSON.stringify(merged));
      await fetch("/api/state", { method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(merged) });
      document.dispatchEvent(new CustomEvent("buddy:synced"));
    } catch { /* opened as a file or server unavailable: local data remains safe */ }
    finally { this.syncing = false; }
  }
