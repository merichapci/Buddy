// Run: node tests/memory.test.mjs   (stubs browser globals)
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] || null; },
  setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; } };
globalThis.document = { dispatchEvent() {} };
globalThis.fetch = () => Promise.reject(new Error("offline"));
const { Memory } = await import("../js/memory.js");
const m = new Memory();
let pass = 0; const ok = (cond, name) => { console.log((cond ? "✓ " : "✗ ") + name);
  if (!cond) process.exitCode = 1; else pass++; };
m.add("My favourite colour is blue", "preference");
const corr = m.add("My favourite colour is teal", "preference");
ok(corr.replaced?.includes("blue") && m.data.memories.length === 1, "correction replaces old value");
ok(m.add("My favourite colour is teal").duplicate, "duplicate rejected");
m.add("I am building a robot companion called BUDDY", "project");
m.add("I love robots and building things", "preference");
const hits = m.search("robot building project");
ok(hits.length && /robot/i.test(hits[0].memory.text), "TF-IDF retrieval finds relevant memory");
ok(m.data.memories.some(x => x.links.length), "knowledge-graph links created");
const backup = m.exportJSON(); m.remove(m.data.memories[0].id);
m.importJSON(backup); ok(m.data.memories.length === 3, "export/import round-trip");
console.log(`\n${pass} tests passed`);
