// Continuous evolution without fake "self-retraining": consolidation,
// reflection, gap detection, self-evaluation from explicit feedback.
import { tokenize } from "./memory.js?v=10";
export class Evolution {
  constructor(memory, personality) { this.m = memory; this.p = personality; }
  stats() { const d = this.m.data;
    const good = d.feedback.filter(f => f.good).length;
    return { memories: d.memories.length, conversations: d.conversations.length,
      reflections: d.reflections.length, plans: d.plans.filter(p => !p.done).length,
      approval: d.feedback.length ? Math.round(100 * good / d.feedback.length) + "%" : "—",
      links: d.memories.reduce((s, m) => s + (m.links?.length || 0), 0) }; }
  consolidate() { // merge exact/near duplicates, expire "temporary" > 7 days
    const d = this.m.data, seen = new Map(); let removed = 0;
    d.memories = d.memories.filter(m => {
      const key = tokenize(m.text).sort().join(" ");
      const stale = m.kind === "temporary" && Date.now() - Date.parse(m.created) > 7 * 864e5;
      if (seen.has(key) || stale) { removed++; return false; }
      seen.set(key, m); return true; });
    // rebuild graph edges
    d.memories.forEach(m => m.links = this.m.search(m.text, 4)
      .map(x => x.memory.id).filter(id => id !== m.id));
    this.m.save(); return removed; }
  gaps() { const d = this.m.data, out = [];
    const kinds = new Set(d.memories.map(m => m.kind));
    if (!d.profile.name) out.push("I don't know your name yet — tell me “my name is …”.");
    if (!kinds.has("preference")) out.push("No preferences stored. Teach me what you like.");
    if (!kinds.has("project")) out.push("No projects tracked. Say “remember that I'm working on …”.");
    const freq = {}; d.conversations.filter(c => c.role === "user")
      .forEach(c => tokenize(c.text).forEach(w => freq[w] = (freq[w] || 0) + 1));
    const known = new Set(d.memories.flatMap(m => tokenize(m.text)));
    Object.entries(freq).filter(([w, n]) => n >= 3 && !known.has(w)).slice(0, 3)
      .forEach(([w]) => out.push(`You mention “${w}” often but I have no memory about it. Teach me?`));
    return out.length ? out : ["No obvious gaps — keep teaching me and I'll keep connecting the dots."]; }
  reflect() { const d = this.m.data, s = this.stats();
    const recent = d.conversations.slice(-30).filter(c => c.role === "user");
    const topics = {}; recent.forEach(c => tokenize(c.text)
      .forEach(w => topics[w] = (topics[w] || 0) + 1));
    const top = Object.entries(topics).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]);
    const removed = this.consolidate();
    const text = `I've stored ${s.memories} memories across ${s.conversations} messages, ` +
      `with ${s.links} connections between them. Recent themes: ${top.join(", ") || "none yet"}. ` +
      `Your approval rating for my replies: ${s.approval}. ` +
      (removed ? `I consolidated ${removed} duplicate/stale memor${removed > 1 ? "ies" : "y"}. ` : "") +
      `Next, I'd like to learn: ${this.gaps()[0]}`;
    d.reflections.push({ at: new Date().toISOString(), text }); this.m.save();
    return text; }
  recordFeedback(good, reply) { this.m.data.feedback.push(
    { good, at: new Date().toISOString(), reply: reply.slice(0, 200) });
    this.p.learnFromFeedback(good, reply); this.m.save(); }
}
