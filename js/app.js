// Buddy City entry: game world + Buddy's existing AI brain/memory/voice.
// The AI connection (server /api/chat, auth, provider) is untouched —
// Brain/Memory/Personality/Evolution/Voice/Context modules are reused as-is.
import { Memory } from "./memory.js?v=27";
import { Personality } from "./personality.js?v=27";
import { Evolution } from "./evolution.js?v=27";
import { Brain } from "./brain.js?v=27";
import { Voice } from "./voice.js?v=27";
import { nowContext, LocationTracker } from "./context.js?v=27";
import { loadWorld, saveWorld, stepWorld, offlineCatchup, groundedAnswer, gameContext, journal, log, BUILDINGS, VERSION } from "./world.js?v=28";
import { draw, project } from "./render.js?v=28";

localStorage.removeItem("buddy-api"); // legacy: keys must never live in the browser
const $=s=>document.querySelector(s);
const memory=new Memory();
const personality=new Personality(memory);
const evolution=new Evolution(memory,personality);
const brain=new Brain(memory,personality,evolution);
const world=loadWorld();
const away=offlineCatchup(world);
let tool="inspect", speakReplies=true, bubbleUntil=0, lastSave=0;
const canvas=$("#game"), ctx=canvas.getContext("2d");
const stage=$("#stage");

const voice=new Voice({
  onText:t=>{ $("#talkInput").value=t; sendChat(t); },
  onState:()=>{}
});
const tracker=new LocationTracker(()=>{ fetchWeather(); });

function toast(text,ms=4200){const el=$("#toast");el.textContent=text;el.hidden=false;
  clearTimeout(toast._t);toast._t=setTimeout(()=>el.hidden=true,ms);}
function bubble(text,ms=9000){const el=$("#bubble");el.textContent=text;el.hidden=false;
  bubbleUntil=Date.now()+ms;}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function bar(label,v){return `<div>${label}: <b>${Math.round(v)}%</b></div><div class="bar"><i style="width:${Math.max(0,Math.min(100,v))}%"></i></div>`;}

async function refreshLive(){
  const ok=await brain.detectServerBrain().catch(()=>false);
  $("#livePill").textContent=ok?"● Buddy live (cloud AI)":"● Buddy live (local brain)";
  $("#syncStatus").textContent=(ok?"Cloud AI connected":"Saved on this device")+" · "+VERSION;
}
function clockTick(){
  const now=new Date();
  const date=now.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",year:"numeric"});
  const time=now.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
  const season=["winter","winter","spring","spring","spring","summer","summer","summer","autumn","autumn","autumn","winter"][now.getMonth()];
  const icon={winter:"❄️",spring:"🌸",summer:"☀️",autumn:"🍂"}[season];
  const temp=world.weather.temp!=null?` · ${Math.round(world.weather.temp)}°C`:"";
  $("#clockPill").textContent=`${date} · ${icon} ${season} ${time}${temp}`;
  $("#popCount").textContent=world.citizens.length+1;
}
setInterval(clockTick,1000);clockTick();

async function fetchWeather(){
  const loc=tracker.snapshot(); if(!loc) return;
  try{
    const url=`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude.toFixed(3)}&longitude=${loc.longitude.toFixed(3)}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`;
    const r=await fetch(url); if(!r.ok) return;
    const d=await r.json(), c=d.current||{};
    const code=c.weather_code;
    const kind=code>=95?"storm":code>=71&&code<=86?"snow":code>=51?"rain":code>=45?"drizzle":"clear";
    world.weather={kind,temp:c.temperature_2m,label:kind};
    log(world,`Real weather synced: ${kind}, ${Math.round(c.temperature_2m)}°C.`);
    clockTick();
  }catch{}
}

// ---- chat: caretaker <-> Buddy, bubble above him, existing AI connection ----
async function sendChat(raw){
  const text=(raw||"").trim(); if(!text) return;
  $("#talkInput").value="";
  memory.log("user",text);
  bubble("…thinking 💭",20000);
  let reply=groundedAnswer(world,text);
  if(!reply){
    try{
      const context=nowContext(tracker.snapshot());
      reply=await brain.reply(gameContext(world)+text,context,[]);
    }catch(e){ reply="My AI connection hiccuped: "+e.message+" — but I'm still here in Buddy City with you. 💙"; }
  }
  memory.log("buddy",reply);
  bubble(reply,Math.min(22000,6000+reply.length*55));
  if(speakReplies) voice.speak(reply,{voiceURI:personality.t.voiceURI,rate:personality.t.rate,pitch:personality.t.pitch});
  journal(world,`The caretaker talked with me: “${text.slice(0,90)}” — I answered from my heart and my city.`);
  saveWorld(world);
}
$("#talkBtn").onclick=()=>{closeSheets();const bar=$("#talkBar");bar.hidden=!bar.hidden;
  if(!bar.hidden) $("#talkInput").focus({preventScroll:true});};
$("#talkBar").onsubmit=e=>{e.preventDefault();sendChat($("#talkInput").value);};
$("#micBtn").onclick=()=>voice.listenOnce();
$("#soundBtn").onclick=()=>{speakReplies=!speakReplies;
  $("#soundBtn").textContent=speakReplies?"🔊 Voice":"🔇 Muted";
  if(!speakReplies) voice.stopSpeaking();};
$("#pauseBtn").onclick=()=>{world.paused=!world.paused;
  $("#pauseBtn").textContent=world.paused?"▶️":"⏸";
  toast(world.paused?"Buddy City paused.":"Buddy City resumes.");};
document.querySelectorAll("#toolbar [data-tool]").forEach(btn=>{
  btn.onclick=()=>{tool=btn.dataset.tool;
    document.querySelectorAll("#toolbar [data-tool]").forEach(b=>b.classList.toggle("active",b===btn));};
});

// ---- panels ----
function closeSheets(){$("#panel").hidden=true;$("#journalPanel").hidden=true;$("#logPanel").hidden=true;}
function sheet(el,html){closeSheets();el.innerHTML=`<button class="close" aria-label="Close">×</button>`+html;
  el.hidden=false;el.querySelector(".close").onclick=()=>el.hidden=true;}
$("#journalBtn").onclick=()=>sheet($("#journalPanel"),
  `<h2>Buddy's journal 📖</h2>`+world.journal.slice(0,30).map(e=>
   `<div class="entry"><span class="muted">${new Date(e.at).toLocaleString("en-GB")}</span><br>${esc(e.text)}</div>`).join(""));
$("#logBtn").onclick=()=>sheet($("#logPanel"),
  `<h2>City log 🏙️</h2>`+world.log.slice(0,40).map(e=>
   `<div class="entry"><span class="muted">${new Date(e.at).toLocaleTimeString("en-GB")}</span> ${esc(e.text)}</div>`).join(""));
$("#mindBtn").onclick=()=>{
  const b=world.buddy,m=world.mind,s=evolution.stats();
  sheet($("#panel"),`<h2>Buddy's mind &amp; city 🧠</h2>
  <p><b>${esc(world.eraName)}</b> · era ${world.era} · ${world.citizens.length+1} robots (Buddy + ${world.citizens.length} citizens)</p>
  <p>Right now Buddy is <b>${esc(b.action)}</b>.</p>
  <div class="grid"><div>${bar("Energy",b.energy)}${bar("Integrity",b.integrity)}</div>
  <div>${bar("Curiosity",b.curiosity)}${bar("Mood",b.mood)}</div></div>
  <p>🧠 Simulated mind: <b>${m.neurons.toLocaleString()}</b> represented neurons · <b>${m.connections.toLocaleString()}</b> connections · ${m.council.toLocaleString()} council voices · self-model ${Math.round(m.selfModel)}%</p>
  <p class="muted">Honest note: this is a simulated model of self-awareness inside the game, not proven consciousness. Buddy's growth is memory, reflection, personality and city life — plus his connected AI brain for conversation.</p>
  <p>📚 Concepts learned: ${world.concepts.map(esc).join(", ")}</p>
  <p>💬 City words: ${world.words.length?world.words.map(w=>`<b>${esc(w.word)}</b> (${esc(w.meaning)})`).join("; "):"none yet"}</p>
  <p>🛠️ Inventions: ${world.inventions.length?world.inventions.map(esc).join(", "):"none yet"} · crafted ${world.stats.crafted} · built ${world.stats.built} · explored ${world.stats.explored} · helped ${world.stats.helped}</p>
  <p>🔩 Resources: ${world.resources.scrap} scrap · 💎 ${world.resources.crystal} crystal · 💾 ${world.resources.data} data · ⚙️ ${world.resources.parts} parts · ⚡ ${Math.round(world.resources.energy)} city energy</p>
  <p>💙 Long-term memories about you: ${s.memories} · conversations: ${s.conversations} · reflections: ${s.reflections}</p>
  <p><button id="reflectBtn">Reflect now</button> <button id="locBtn2">📍 Share location for real weather</button></p>`);
  $("#reflectBtn").onclick=()=>{const text=evolution.reflect();bubble(text,16000);journal(world,"I reflected: "+text);};
  $("#locBtn2").onclick=()=>{tracker.enable();toast("Asking your browser for location — only for real weather, never saved.");};
};

// ---- canvas taps / tools ----
canvas.addEventListener("pointerdown",e=>{
  const r=canvas.getBoundingClientRect();
  const px=e.clientX-r.left, py=e.clientY-r.top;
  const horizon=r.height*0.16;
  const wx=(px/r.width)*100, wy=((py-horizon)/(r.height-horizon))*72;
  if(tool==="scrap"||tool==="crystal"){
    world.nodes.push({id:"n"+Date.now(),kind:tool,x:Math.max(4,Math.min(96,wx)),y:Math.max(8,Math.min(68,wy)),amount:2});
    toast(tool==="scrap"?"🔩 Scrap dropped for Buddy.":"💎 Crystal planted for Buddy.");
    log(world,`Caretaker dropped ${tool}.`);return;
  }
  if(tool==="charge"){world.buddy.energy=100;world.resources.energy=Math.min(200,world.resources.energy+20);
    bubble("⚡ Charged! Thank you, caretaker — I feel sparkly!",6000);return;}
  // inspect: nearest building / citizen / Buddy
  const [bx,by]=project(r.width,r.height,world.buddy.x,world.buddy.y);
  if(Math.hypot(px-bx,py-by)<54){$("#mindBtn").click();return;}
  let best=null,bd=1e9;
  for(const b of BUILDINGS){const [x,y]=project(r.width,r.height,b.x,b.y);
    const d=Math.hypot(px-x,py-y);if(d<bd){bd=d;best=b;}}
  if(best&&bd<90){const st=world.buildings[best.id];
    sheet($("#panel"),`<h2>${best.icon} ${esc(best.name)}</h2><p>${esc(best.desc)}.</p>
    <p>Level ${st.level} · upgrade progress ${Math.round(st.progress)}%</p>
    <p class="muted">Buddy improves buildings himself when the city has scrap.</p>`);return;}
  closeSheets();
});

// keyboard inset so talk bar stays visible
if(window.visualViewport){
  const vv=window.visualViewport;
  const upd=()=>{const kb=Math.max(0,window.innerHeight-vv.height-vv.offsetTop);
    stage.style.setProperty("--kb",(kb>60?kb:0)+"px");};
  vv.addEventListener("resize",upd);vv.addEventListener("scroll",upd);upd();
}

// ---- main loop ----
function resize(){
  const r=stage.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
  const w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
}
let last=performance.now();
function frame(now){
  const dt=Math.min(0.1,(now-last)/1000);last=now;
  resize();
  const events=stepWorld(world,dt);
  if(events.length) toast(events[0]);
  const r=stage.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const {buddyScreen}=draw(ctx,r.width,r.height,world,now/1000,world.weather);
  const bub=$("#bubble");
  if(!bub.hidden){
    if(Date.now()>bubbleUntil) bub.hidden=true;
    else{ bub.style.left=Math.max(90,Math.min(r.width-90,buddyScreen[0]))+"px";
          bub.style.top=Math.max(70,buddyScreen[1])+"px"; }
  }
  if(now-lastSave>8000){lastSave=now;saveWorld(world);}
  requestAnimationFrame(frame);
}
window.addEventListener("pagehide",()=>saveWorld(world));
document.addEventListener("visibilitychange",()=>{if(document.hidden)saveWorld(world);else{fetchWeather();refreshLive();}});

refreshLive();
if(away) toast(`Welcome back! Buddy lived ${away} minutes of city life while you were away. 💙`,7000);
else bubble("Hi caretaker! Welcome to Buddy City — my robot civilisation. Talk to me any time. 🤖💙",9000);
$("#loading").hidden=true;
requestAnimationFrame(frame);
