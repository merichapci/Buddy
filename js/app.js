// BUDDY AI front-end wiring: views, chat, dashboards, settings.
import { Memory } from "./memory.js?v=21";
import { Personality } from "./personality.js?v=21";
import { Evolution } from "./evolution.js?v=21";
import { Brain } from "./brain.js?v=23";
import { Voice } from "./voice.js?v=21";
import { nowContext, LocationTracker, describeLocation } from "./context.js?v=21";
localStorage.removeItem("buddy-api"); // legacy: keys must never live in the browser
const $ = s => document.querySelector(s);
const memory = new Memory();
const personality = new Personality(memory);
const evolution = new Evolution(memory, personality);
const brain = new Brain(memory, personality, evolution);
const robot = $("#robot"), stateEl = $("#robotState");
let speakReplies = true;
let pendingAttachments = [];
const fileInput = $("#fileInput");
const attachmentList = $("#attachments");
$("#attachBtn").onclick = () => fileInput.click();
function renderAttachments() {
  attachmentList.innerHTML = "";
  pendingAttachments.forEach((file, index) => {
    const chip = document.createElement("span"); chip.className = "attachment-chip";
    chip.textContent = (file.type.startsWith("image/") ? "🖼 " : file.type === "application/pdf" ? "📕 " : "📄 ") + file.name;
    const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "×";
    remove.title = "Remove " + file.name;
    remove.onclick = () => { pendingAttachments.splice(index, 1); renderAttachments(); };
    chip.append(remove); attachmentList.append(chip);
  });
}
fileInput.onchange = async () => {
  const selected = [...fileInput.files]; fileInput.value = "";
  for (const file of selected) {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) || file.type === "application/pdf" ||
      /\.(txt|md|csv|json)$/i.test(file.name);
    if (!allowed) { addMsg("buddy", "I can't read that file type yet. Please use an image, PDF, TXT, Markdown, CSV or JSON file."); continue; }
    if (file.size > 12 * 1024 * 1024) { addMsg("buddy", file.name + " is over the 12 MB per-file limit."); continue; }
    if (pendingAttachments.length >= 5) { addMsg("buddy", "You can attach up to 5 files per message."); break; }
    try {
      let item = { name: file.name, type: file.type || "text/plain" };
      if (item.type.startsWith("image/") || item.type === "application/pdf") {
        item.data = await new Promise((resolve, reject) => {
          const reader = new FileReader(); reader.onload = () => resolve(reader.result);
          reader.onerror = reject; reader.readAsDataURL(file);
        });
      } else item.text = await file.text();
      pendingAttachments.push(item);
    } catch { addMsg("buddy", "I couldn't read " + file.name + ". Try another copy."); }
  }
  renderAttachments();
};
function setRobot(mode, label) { robot.className = "robot " + mode;
  if (label) stateEl.textContent = label; }
const voice = new Voice({
  onText: t => { $("#input").value = t; send(); },
  onState: (mode, note) => setRobot(mode === "speaking" ? "speaking happy" : mode,
    note || { speaking: "Speaking… 🎙", listening: "Listening…",
      idle: "Hi, I’m BUDDY. Say “Buddy” or type below." }[mode]) });
const tracker = new LocationTracker(renderLocation);
function renderLocation() {
  const btn = $("#locBtn");
  btn.textContent = tracker.enabled ? "📍 Location on (tap to stop)" : "📍 Share location";
  const text = tracker.error ? "📍 " + tracker.error
    : tracker.location ? "📍 " + describeLocation(tracker.location)
    : tracker.enabled ? "📍 Asking your browser for location…"
    : "📍 Location off — I won’t guess where you are.";
  $("#locState").textContent = text; $("#locState2").textContent = text;
}
function tickClock() { const c = nowContext(tracker.snapshot());
  $("#clock").textContent = `🕐 ${c.weekday} ${c.localDate} · ${c.localTime} (${c.timezone})`; }
setInterval(tickClock, 1000); tickClock(); renderLocation();

function addMsg(role, text, { feedback = false } = {}) {
  const div = document.createElement("div");
  div.className = "msg " + role; div.textContent = text;
  const meta = document.createElement("small");
  meta.textContent = (role === "buddy" ? "🤖 BUDDY · " + (brain.mode === "llm" ? "advanced" : "smart") + " brain · " : "You · ") +
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  div.append(meta);
  if (feedback) { const fb = document.createElement("span"); fb.className = "fb";
    [["👍", true], ["👎", false]].forEach(([icon, good]) => {
      const b = document.createElement("button"); b.textContent = icon;
      b.title = good ? "Good reply — learn from this" : "Poor reply — learn from this";
      b.onclick = () => { evolution.recordFeedback(good, text);
        meta.textContent += good ? " · 👍 learned" : " · 👎 noted, I'll adjust";
        fb.remove(); renderMind(); };
      fb.append(b); });
    div.append(fb); }
  $("#messages").append(div);
  $("#messages").scrollTop = $("#messages").scrollHeight;
  return div;
}
async function send() {
  const input = $("#input"), text = input.value.trim();
  if (!text && !pendingAttachments.length) return;
  const attachments = pendingAttachments.slice();
  pendingAttachments = []; renderAttachments(); input.value = "";
  const shown = (text || "Please inspect these attachments.") +
    (attachments.length ? "\n\nAttached: " + attachments.map(x => x.name).join(", ") : "");
  addMsg("user", shown); memory.log("user", shown);
  $("#thinking").hidden = false; setRobot("thinking", "Thinking…");
  await new Promise(r => setTimeout(r, 350)); // let the thinking state show
  let reply;
  const context = nowContext(await tracker.ensureFresh());
  try { reply = await brain.reply(text || "Please inspect the attached files and pictures. Describe what they contain and ask what I want to know if needed.", context, attachments); }
  catch (e) { reply = "⚠ Something glitched in my circuits: " + e.message; }
  $("#thinking").hidden = true; setRobot("happy", "Here you go:");
  addMsg("buddy", reply, { feedback: true }); memory.log("buddy", reply);
  if (speakReplies) voice.speak(reply, personality.t);
  renderMemory(); renderMind();
}
$("#chatForm").onsubmit = e => { e.preventDefault(); send(); };
document.querySelectorAll("[data-say]").forEach(b =>
  b.onclick = () => { $("#input").value = b.dataset.say; send(); });
document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  document.querySelectorAll("nav button,.view").forEach(x => x.classList.remove("active"));
  b.classList.add("active"); $("#view-" + b.dataset.view).classList.add("active");
  renderMemory(); renderMind(); });
$("#micBtn").onclick = () => voice.listenOnce();
$("#locBtn").onclick = () => tracker.enabled ? tracker.disable() : tracker.enable();
$("#stopBtn").onclick = () => { voice.stopSpeaking(); setRobot("idle"); };
$("#wakeBtn").onclick = e => { voice.setWake(!voice.wake);
  e.target.textContent = "Wake word: " + (voice.wake ? "on" : "off"); };
$("#handsBtn").onclick = e => { voice.handsFree = !voice.handsFree;
  e.target.textContent = "Hands-free: " + (voice.handsFree ? "on" : "off");
  if (voice.handsFree) voice.listenOnce(); };

// ---- Memory dashboard ----
function renderMemory() {
  const q = $("#memSearch").value.trim();
  const list = q ? memory.search(q, 50).map(h => h.memory)
    : [...memory.data.memories].reverse();
  const s = evolution.stats();
  $("#memStats").innerHTML = [["Memories", s.memories], ["Messages", s.conversations],
    ["Graph links", s.links], ["Approval", s.approval]]
    .map(([k, v]) => `<div class="card"><b>${v}</b>${k}</div>`).join("");
  $("#memList").innerHTML = list.length ? "" :
    `<p class="muted">${q ? "No memories match that search." : "No memories yet — teach BUDDY in chat or add one above."}</p>`;
  list.forEach(m => {
    const row = document.createElement("div"); row.className = "mem";
    const left = document.createElement("div");
    const tag = document.createElement("span"); tag.className = "tag"; tag.textContent = m.kind;
    const txt = document.createElement("span"); txt.textContent = " " + m.text;
    const sub = document.createElement("div"); sub.className = "muted";
    sub.style.fontSize = "12px";
    sub.textContent = `stored ${new Date(m.created).toLocaleDateString()} · used ${m.uses}× · ${m.links?.length || 0} links`;
    left.append(tag, txt, sub); row.append(left);
    const btns = document.createElement("div");
    const edit = Object.assign(document.createElement("button"), { textContent: "✏️" });
    edit.onclick = () => { const t = prompt("Correct this memory:", m.text);
      if (t) { memory.edit(m.id, t); renderMemory(); } };
    const del = Object.assign(document.createElement("button"), { textContent: "🗑" });
    del.onclick = () => { if (confirm("Delete this memory forever?")) {
      memory.remove(m.id); renderMemory(); renderMind(); } };
    btns.append(edit, del); row.append(btns); $("#memList").append(row);
  });
}
$("#memForm").onsubmit = e => { e.preventDefault();
  memory.add($("#memInput").value, $("#memKind").value, "dashboard");
  $("#memInput").value = ""; renderMemory(); renderMind(); };
$("#memSearch").oninput = renderMemory;
$("#exportBtn").onclick = () => { const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([memory.exportJSON()], { type: "application/json" }));
  a.download = "buddy-backup.json"; a.click(); };
$("#importFile").onchange = async e => { try {
    memory.importJSON(await e.target.files[0].text());
    alert("Backup restored."); renderMemory(); renderMind(); }
  catch (err) { alert("Restore failed: " + err.message); } };
$("#wipeBtn").onclick = () => { if (confirm("Delete ALL BUDDY data on this device?")) memory.wipe(); };
// ---- Mind dashboard ----
function renderMind() {
  const s = evolution.stats();
  $("#mindStats").innerHTML = [["Memories", s.memories], ["Reflections", s.reflections],
    ["Active plans", s.plans], ["Reply approval", s.approval]]
    .map(([k, v]) => `<div class="card"><b>${v}</b>${k}</div>`).join("");
  const last = memory.data.reflections.at(-1);
  if (last) $("#reflection").textContent = last.text;
  $("#gaps").innerHTML = evolution.gaps().map(g => `<li></li>`).join("");
  [...$("#gaps").children].forEach((li, i) => li.textContent = evolution.gaps()[i]);
  $("#plans").innerHTML = "";
  memory.data.plans.forEach((p, i) => { const li = document.createElement("li");
    const cb = Object.assign(document.createElement("input"), { type: "checkbox", checked: p.done });
    cb.onchange = () => { p.done = cb.checked; memory.save(); renderMind(); };
    li.append(cb, " " + p.text); $("#plans").append(li); });
  const byId = Object.fromEntries(memory.data.memories.map(m => [m.id, m.text]));
  const edges = memory.data.memories.flatMap(m => (m.links || [])
    .filter(id => byId[id]).map(id => `“${m.text}” ↔ “${byId[id]}”`)).slice(0, 8);
  $("#graph").textContent = edges.length ? edges.join("\n") :
    "Links appear automatically as related memories accumulate.";
  $("#graph").style.whiteSpace = "pre-wrap";
}
$("#reflectBtn").onclick = () => { $("#reflection").textContent = evolution.reflect(); renderMind(); };
$("#planForm").onsubmit = e => { e.preventDefault();
  memory.data.plans.push({ text: $("#planInput").value, done: false,
    created: new Date().toISOString() });
  memory.save(); $("#planInput").value = ""; renderMind(); };

// ---- Personality / voice / brain settings ----
const TRAITS = ["friendliness", "humour", "curiosity", "formality", "energy"];
$("#sliders").innerHTML = TRAITS.map(t =>
  `<label>${t[0].toUpperCase() + t.slice(1)} <span id="v-${t}"></span>
   <input type="range" min="0" max="100" id="s-${t}"></label>`).join("");
TRAITS.forEach(t => { const el = $("#s-" + t); el.value = personality.t[t];
  $("#v-" + t).textContent = Math.round(personality.t[t]);
  el.oninput = () => { personality.t[t] = +el.value;
    $("#v-" + t).textContent = el.value; personality.save(); }; });
function loadVoices() { const vs = voice.voices();
  $("#voiceSel").innerHTML = vs.map(v =>
    `<option value="${v.voiceURI}">${v.name} (${v.lang})</option>`).join("");
  if (personality.t.voiceURI) $("#voiceSel").value = personality.t.voiceURI; }
loadVoices(); speechSynthesis?.addEventListener?.("voiceschanged", loadVoices);
$("#voiceSel").onchange = e => { personality.t.voiceURI = e.target.value; personality.save(); };
[["rate", "#rate"], ["pitch", "#pitch"]].forEach(([k, sel]) => {
  $(sel).value = personality.t[k];
  $(sel).oninput = e => { personality.t[k] = +e.target.value; personality.save(); }; });
$("#voiceTest").onclick = () => voice.speak(
  "Hello! I'm BUDDY, your robot companion. Beep boop, delighted to meet you.", personality.t);
async function brainStatus() { await brain.detectServerBrain();
  $("#status").textContent = brain.mode === "llm"
    ? `● LLM brain live (${brain.model})` : "● local brain + optional AI";
  $("#apiState").textContent = brain.mode === "llm"
    ? `Advanced brain live via the server (${brain.model}). Relevant memories + live time/location context are sent with each message; the key stays on the server.`
    : "Local brain active: memory, clock, built-in knowledge and basic chat. Connect an AI provider for stronger general answers. If the provider is unavailable, BUDDY will say so rather than guess."; }
// ---- Boot ----
document.addEventListener("buddy:synced", () => { renderMemory(); renderMind(); });
const groqInput = $("#groqKey");
if (groqInput) {
  groqInput.value = localStorage.getItem("buddy-groq-key") ? "••••••••••••" : "";
  $("#groqSave").onclick = () => { const v = groqInput.value.trim();
    if (v && !v.startsWith("•")) { localStorage.setItem("buddy-groq-key", v);
      groqInput.value = "••••••••••••"; $("#apiState").textContent = "✅ Groq key saved on this device — BUDDY's advanced free brain is on."; } };
  $("#groqClear").onclick = () => { localStorage.removeItem("buddy-groq-key");
    groqInput.value = ""; $("#apiState").textContent = "Key removed. BUDDY is back on the free AI brain."; };
}
brainStatus(); renderMemory(); renderMind();
const returning = memory.data.conversations.length > 0;
const name = memory.data.profile.name;
addMsg("buddy", returning
  ? `Welcome back${name ? ", " + name : ""}! I remember ${memory.data.memories.length} things and ${memory.data.conversations.length} past messages. Where did we leave off?`
  : "Hello! I'm BUDDY 🤖 — a robot companion with long-term memory. Try: “my name is …”, “remember that I love …”, then ask “what do you remember about me?”");
speakReplies = false; // don't talk until the user interacts (browser policy + manners)
document.addEventListener("pointerdown", () => speakReplies = true, { once: true });
document.addEventListener("keydown", () => speakReplies = true, { once: true });
