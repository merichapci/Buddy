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
      memories: [], deletedMemoryIds: [], conversations: [], profile: {}, personality: null,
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
