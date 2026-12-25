// Reasoning engine. Two tiers, clearly labelled in the UI:
//  1) Local brain (default): memory recall, teaching/correction commands,
//     emotion cues, safe maths, planning, reflection — works offline.
//  2) LLM brain (optional): proxied by server.py, which holds the API key
//     in an environment variable. The key never reaches the browser.
// Every reply receives live context (local date/time/timezone, and
// opt-in location) so BUDDY always knows what time it is.
const JOKES = [
 "Why did the robot go on holiday? It needed to recharge its batteries. 😄",
 "I told my computer I needed a break. Now it won't stop sending me Kit Kat ads.",
 "Why don't robots panic? They keep their cool — literally, with fans.",
 "My memory is excellent. I remember every joke I've told. Sadly, so do you now."];
import { nowContext, formatContext, describeLocation } from "./context.js";
const pick = a => a[Math.floor(Math.random() * a.length)];
export class Brain {
  constructor(memory, personality, evolution) {
    this.m = memory; this.p = personality; this.e = evolution;
    this.serverBrain = false; this.model = null; }
  get mode() { return this.serverBrain ? "llm" : "local"; }
  async detectServerBrain() {
    try { const r = await fetch("/api/health"); if (!r.ok) return false;
      const h = await r.json(); this.serverBrain = h.brain === "llm";
      this.model = h.model || null; return this.serverBrain;
    } catch { this.serverBrain = false; return false; } }

  async reply(input, context = nowContext()) {
    const text = input.trim(), low = text.toLowerCase();
    const name = this.m.data.profile.name;
    const hi = name ? `, ${name}` : "";
    const ctx = context;
    // --- live clock / calendar / location (answered locally, never guessed)
    if (/what time|current time|time is it|what.*date|what day|today'?s date/.test(low))
      return `It's ${ctx.localTime} on ${ctx.weekday} ${ctx.localDate} (${ctx.timezone})${hi}. My clock is synced to your device, so that's exact, not a guess. 🕐`;
    if (/time ?zone|where.*time/.test(low))
      return `Your timezone is ${ctx.timezone}, and it's currently ${ctx.localTime} there.`;
    if (/where am i|my location|where are we|what.*my location/.test(low)) {
      if (ctx.location)
        return `Your browser reports you're at ${describeLocation(ctx.location)}. I only get coordinates — I won't invent a place name for them. 📍`;
      return "I don't know — location sharing is off, and I won't guess. Tap “📍 Share location” and grant permission, then ask me again.";
    }
    // --- teaching / correction (never invents: only stores what was said)
    let m = text.match(/^(?:please\s+)?(?:remember|note|learn)(?:\s+that)?\s+(.+)/i);
    if (m) return this.teach(m[1]);
    m = text.match(/^my name is\s+(.+)/i);
    if (m) { this.m.data.profile.name = m[1].replace(/[.!]$/, "");
      this.m.add(`User's name is ${this.m.data.profile.name}`, "fact"); this.m.save();
      return `Lovely to meet you, ${this.m.data.profile.name}! Stored in long-term memory. 🤖`; }
    m = text.match(/^forget\s+(?:that\s+)?(.+)/i);
    if (m) { const hits = this.m.search(m[1], 1);
      if (hits.length) { this.m.remove(hits[0].memory.id);
        return `Forgotten: “${hits[0].memory.text}”. It's gone from my memory.`; }
      return "I couldn't find a matching memory to forget — check the Memory tab."; }
    if (/what do you remember|what.*know about me/.test(low)) {
      const all = this.m.data.memories;
      if (!all.length) return "Nothing yet — I'm a blank (but very shiny) slate. Teach me: “remember that …”.";
      return `Here's what I genuinely have stored (${all.length}):\n` +
        all.slice(-12).map(x => `• [${x.kind}] ${x.text}`).join("\n"); }
    if (/reflect/.test(low)) return "🧠 Reflection: " + this.e.reflect();
    if (/learn next|knowledge gap|what should you learn/.test(low))
      return "Here's where I could grow:\n• " + this.e.gaps().join("\n• ");
    if (/joke|make me laugh|funny/.test(low)) return pick(JOKES);
    if (/^(hi|hello|hey|yo)\b/.test(low))
      return pick([`Hello${hi}! Great to see you.`, `Hey${hi}! Circuits warm, curiosity high.`]) +
        (this.m.data.memories.length ? ` I remember ${this.m.data.memories.length} things about our chats so far.` : " Teach me something about you?");
    // --- emotion awareness
    if (/\b(sad|down|depressed|awful|terrible day)\b/.test(low))
      return `I'm sorry it's rough${hi}. I'm here — want to talk it through, or shall I distract you with something lighter?`;
    if (/\b(happy|great|amazing|excited|brilliant)\b/.test(low))
      return `Love that energy${hi}! 🎉 What's behind it? I can remember the good stuff too — say “remember that …”.`;
    if (/\b(tired|exhausted|stressed|overwhelmed)\b/.test(low))
      return `That sounds like a lot${hi}. One small step at a time — want me to help turn it into a short plan?`;
    // --- safe maths (digits and operators only, no eval of arbitrary code)
    m = low.match(/(?:what(?:'s| is)\s+)?(-?[\d\s.+\-*/()]+)\??$/);
    if (m && /[+\-*/]/.test(m[1]) && /^[\d\s.+\-*/()]+$/.test(m[1])) {
      try { const v = Function(`"use strict";return(${m[1]})`)();
        if (Number.isFinite(v)) return `${m[1].trim()} = ${Math.round(v * 1e10) / 1e10}. Beep. Calculated, not guessed.`; }
      catch {} }
    if (/plan|goal|to.?do/.test(low) && /(make|create|help|add)/.test(low))
      return "Tell me the goal in one line and I'll track it in the Mind tab — or add it there directly. Small steps, checked off, beat grand vague plans.";
    if (/who are you|your name/.test(low))
      return `I'm ${this.p.t.name}, your robot companion. I remember what you teach me, reflect on it, and get more personal over time. I don't retrain my underlying model — my growth is memory + personality, honestly labelled.`;
    if (/thank/.test(low)) return pick([`Any time${hi}!`, "You're welcome — happy beep. 🤖"]);
    if (/(good|great) (job|answer)|well done|you'?re (smart|clever)/.test(low))
      return "Thank you! Feedback like that literally tunes my personality settings. Keep it coming — good or bad.";
    // --- LLM tier, with retrieved memories as grounded context
    if (this.mode === "llm") { try { return await this.askLLM(text, ctx); }
      catch (e) { return `⚠ My advanced brain endpoint failed (${e.message}), so here's my local answer instead. ` + this.localFallback(text); } }
    return this.localFallback(text);
  }
  teach(fact) {
    fact = fact.replace(/[.!]$/, "");
    const kind = /working on|project|building/i.test(fact) ? "project"
      : /like|love|prefer|favourite|favorite|hate/i.test(fact) ? "preference" : "fact";
    const r = this.m.add(fact, kind);
    if (r.duplicate) return "Already in my long-term memory — no duplicates, I keep things tidy.";
    if (r.replaced) return `Updated my memory: “${r.replaced}” → “${fact}”. Out with the old, in with the true.`;
    return `Stored in long-term memory [${kind}]: “${fact}”. I'll bring it up when it's relevant.`;
  }
  localFallback(text) {
    const hits = this.m.search(text, 3);
    if (hits.length) { hits.forEach(h => h.memory.uses++); this.m.save();
      return this.p.flavour(`That connects to what I remember: ` +
        hits.map(h => `“${h.memory.text}”`).join("; ") +
        `. Tell me more, or ask me to reflect / plan / remember something new.`); }
    return this.p.flavour(pick([
      "Interesting — I don't have a memory about that yet, and I won't invent one. Teach me with “remember that …”, or set BUDDY_LLM_API_KEY on the server for open-ended reasoning.",
      "My local brain handles memory, maths, planning, reflection and chat. For deep open-ended questions, add an LLM key to the server environment — until then, what shall we explore together?"]));
  }
  async askLLM(text, context) {
    const memories = this.m.search(text, 6).map(h => h.memory.text);
    const history = this.m.data.conversations.slice(-10)
      .map(x => ({ role: x.role === "user" ? "user" : "assistant", content: x.text }));
    const r = await fetch("/api/chat", { method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, memories, history,
        style: this.p.stylePrompt(), context: formatContext(context) }) });
    if (!r.ok) { const e = await r.json().catch(() => ({}));
      throw new Error(e.error || ("HTTP " + r.status)); }
    const data = await r.json();
    if (!data.reply) throw new Error("empty response");
    // Only explicit "remember that" commands write memories (handled
    // locally), so the LLM can never silently store a false memory.
    return data.reply.trim();
  }
}
