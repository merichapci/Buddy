// Run: node tests/context.test.mjs
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] || null; },
  setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; } };
globalThis.document = { dispatchEvent() {} };
globalThis.fetch = () => Promise.reject(new Error("offline"));
const { nowContext, formatContext, describeLocation } = await import("../js/context.js");
const { Memory } = await import("../js/memory.js");
const { Personality } = await import("../js/personality.js");
const { Evolution } = await import("../js/evolution.js");
const { Brain } = await import("../js/brain.js");
let pass = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n);
  if (!c) process.exitCode = 1; else pass++; };

const ctx = nowContext(null, new Date("2026-12-25T16:56:11Z"));
ok(ctx.localTime && ctx.weekday && ctx.timezone, "context has time, weekday, timezone");
ok(/not shared/.test(formatContext(ctx)), "no location -> context says not shared, never invented");
const loc = { latitude: 51.5074, longitude: -0.1278, accuracy: 25, reportedAt: "16:56" };
ok(/51\.5074° N/.test(describeLocation(loc)) && /0\.1278° W/.test(describeLocation(loc)),
   "coordinates formatted with hemispheres");

const m = new Memory(), p = new Personality(m);
const brain = new Brain(m, p, new Evolution(m, p));
const timeReply = await brain.reply("What time is it?", ctx);
ok(timeReply.includes(ctx.localTime) && timeReply.includes(ctx.timezone),
   "offline brain answers the time from live context");
const noLoc = await brain.reply("Where am I?", ctx);
ok(/location sharing is off/.test(noLoc), "offline brain refuses to invent location");
const withLoc = await brain.reply("Where am I?", nowContext(loc));
ok(/51\.5074/.test(withLoc), "offline brain reports shared coordinates");
ok(brain.mode === "local", "no server key -> local brain mode");
const christmas = await brain.reply("What does Christmas mean?", ctx);
ok(/can't reach an AI answer service/.test(christmas),
   "offline general-knowledge questions fail honestly instead of returning an unrelated Wikipedia page");
brain.serverBrain = true;
const serverFailure = await brain.reply("What does Christmas mean?", ctx);
ok(/couldn't reach my advanced AI brain/.test(serverFailure),
   "failed advanced AI requests do not fall through to unrelated local sources");
console.log(`\n${pass} tests passed`);
