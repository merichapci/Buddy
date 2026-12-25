// Evolving-but-consistent personality. Traits drift slowly from feedback;
// they never flip overnight, and the user can set them directly.
export const DEFAULTS = { friendliness: 85, humour: 70, curiosity: 75,
  formality: 25, energy: 70, name: "BUDDY", voiceURI: "", rate: 1, pitch: 1.05 };
export class Personality {
  constructor(memory) { this.m = memory;
    this.t = { ...DEFAULTS, ...(memory.data.personality || {}) }; }
  save() { this.m.data.personality = this.t; this.m.save(); }
  learnFromFeedback(good, lastReply = "") {
    // Tiny, bounded nudges: humour up if a joke landed, down if it didn't.
    const joke = /😄|haha|joke|beep|boop/i.test(lastReply);
    if (joke) this.t.humour = clamp(this.t.humour + (good ? 2 : -3));
    this.t.friendliness = clamp(this.t.friendliness + (good ? 0.5 : -0.5));
    this.save();
  }
  stylePrompt() { const t = this.t; return [
    `You are ${t.name}, a friendly robot companion.`,
    `Friendliness ${t.friendliness}/100, humour ${t.humour}/100, curiosity ${t.curiosity}/100,`,
    `formality ${t.formality}/100, energy ${t.energy}/100.`,
    "Be concise unless asked for depth. Never claim a memory you were not given.",
    "If unsure, say so and ask. You learn by storing memories, not by retraining."
  ].join(" "); }
  flavour(text) { // local-brain garnish, scaled by traits
    if (this.t.humour > 55 && Math.random() < this.t.humour / 220)
      text += [" *happy beep* 🤖", " (my circuits approve)", " — beep boop, but make it wisdom."][Math.floor(Math.random() * 3)];
    if (this.t.curiosity > 65 && Math.random() < 0.22 && !text.includes("?"))
      text += " What part shall we explore next?";
    return text;
  }
}
const clamp = n => Math.max(0, Math.min(100, Math.round(n * 10) / 10));
