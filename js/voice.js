// Voice: Web Speech API (Chrome/Edge best). Wake word = continuous
// recognition scanning for "buddy", only after explicit opt-in + mic grant.
// Browsers cannot do true always-on background wake-word; we don't fake it.
export class Voice {
  constructor({ onText, onState }) {
    this.onText = onText; this.onState = onState;
    this.SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.wake = false; this.handsFree = false; this.speaking = false;
  }
  voices() { return speechSynthesis.getVoices(); }
  speak(text, { voiceURI, rate = 1, pitch = 1.05 } = {}) {
    if (!("speechSynthesis" in window)) return;
    this.stopSpeaking();
    const u = new SpeechSynthesisUtterance(text.replace(/[*_#`🤖😄]/g, ""));
    u.voice = this.voices().find(v => v.voiceURI === voiceURI) || null;
    u.rate = rate; u.pitch = pitch;
    u.onstart = () => { this.speaking = true; this.onState("speaking"); };
    u.onend = u.onerror = () => { this.speaking = false; this.onState("idle");
      if (this.handsFree) this.listenOnce(); };
    speechSynthesis.speak(u);
  }
  stopSpeaking() { speechSynthesis?.cancel(); this.speaking = false; }
  listenOnce() {
    if (!this.SR) { alert("Speech recognition isn't supported in this browser — try Chrome or Edge."); return; }
    this.stopSpeaking(); // interruptible: talking to BUDDY cuts its speech
    const r = new this.SR(); r.lang = "en-GB"; r.interimResults = false;
    r.onresult = e => this.onText(e.results[0][0].transcript);
    r.onstart = () => this.onState("listening");
    r.onend = () => this.onState("idle");
    r.onerror = e => this.onState("idle", e.error);
    r.start();
  }
  setWake(on) {
    this.wake = on;
    if (!on) { this.wakeRec?.stop(); return; }
    if (!this.SR) { alert("Wake word needs Chrome/Edge speech recognition."); this.wake = false; return; }
    const r = new this.SR(); this.wakeRec = r;
    r.lang = "en-GB"; r.continuous = true; r.interimResults = true;
    r.onresult = e => {
      const heard = [...e.results].map(x => x[0].transcript).join(" ").toLowerCase();
      const m = heard.match(/\bbuddy\b[,.]?\s*(.*)$/);
      if (m && e.results[e.results.length - 1].isFinal) {
        const command = (m[1] || "").trim();
        if (command) this.onText(command); else this.listenOnce();
      }
    };
    r.onend = () => { if (this.wake) try { r.start(); } catch {} };
    r.onerror = e => { if (e.error === "not-allowed") { this.wake = false;
      this.onState("idle", "Microphone permission denied"); } };
    r.start(); this.onState("listening", "Wake word on — say “Buddy …”");
  }
}
