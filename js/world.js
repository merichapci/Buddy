// Buddy City simulation: a robot civilisation Buddy lives in, explores,
// builds and learns from. Buddy is central; citizen robots are autonomous.
export const VERSION = "v28";
const KEY = "buddy-city-v1";
const clamp = (n,a=0,b=100)=>Math.max(a,Math.min(b,n));
const rnd = (a,b)=>a+Math.random()*(b-a);
const pick = a=>a[Math.floor(Math.random()*a.length)];
let uidC = 1; const uid = p=>p+(Date.now().toString(36))+(uidC++);

export const BUILDINGS = [
 {id:"core",name:"Buddy Core",icon:"💙",x:50,y:34,w:11,h:10,color:"#2e7fe0",roof:"#ffd94d",desc:"the heart of the city, where Buddy wakes and thinks"},
 {id:"solar",name:"Solar Farm",icon:"☀️",x:16,y:16,w:12,h:8,color:"#f5b301",roof:"#ffe58a",desc:"panels that drink sunlight and charge the city"},
 {id:"lab",name:"Invention Lab",icon:"🔬",x:78,y:18,w:11,h:9,color:"#8b5cf6",roof:"#c4b5fd",desc:"where new ideas become prototypes"},
 {id:"workshop",name:"Workshop",icon:"🛠️",x:24,y:52,w:11,h:9,color:"#e07a2e",roof:"#ffb37a",desc:"scrap becomes tools, parts and robots here"},
 {id:"library",name:"Memory Library",icon:"📚",x:72,y:52,w:11,h:9,color:"#2ea36b",roof:"#8fe3b8",desc:"every lesson and story the city keeps"},
 {id:"dome",name:"Garden Dome",icon:"🌱",x:50,y:60,w:12,h:8,color:"#37b8a5",roof:"#a7f3ea",desc:"a green dome of living plants the robots tend"},
 {id:"dock",name:"Charging Dock",icon:"🔌",x:38,y:24,w:9,h:7,color:"#4a6fa5",roof:"#a9c6e8",desc:"where tired robots rest and recharge"},
 {id:"observatory",name:"Observatory",icon:"🔭",x:88,y:38,w:9,h:8,color:"#33415e",roof:"#8fb7ff",desc:"Buddy watches the real sky from here"},
 {id:"homes",name:"Robot Homes",icon:"🏠",x:12,y:38,w:10,h:8,color:"#d95f7a",roof:"#ffb3c2",desc:"cosy pods where citizen robots live"},
 {id:"market",name:"Maker Market",icon:"🎪",x:62,y:38,w:10,h:8,color:"#c94f9e",roof:"#ffd94d",desc:"robots trade parts, songs and inventions"},
];
export const RECIPES = [
 {id:"toolkit",name:"Explorer Toolkit",cost:{scrap:3,parts:1},gain:"exploration"},
 {id:"antenna",name:"Curiosity Antenna",cost:{scrap:2,crystal:1},gain:"sensing"},
 {id:"battery",name:"Big Battery Heart",cost:{scrap:4,crystal:1},gain:"energy"},
 {id:"friend",name:"New Citizen Robot",cost:{scrap:6,parts:3,crystal:1},gain:"citizen"},
 {id:"telescope",name:"Star Telescope",cost:{scrap:3,crystal:2,data:2},gain:"astronomy"},
 {id:"songbox",name:"Song Box",cost:{scrap:2,data:2},gain:"culture"},
];
const NAMES=["Bolt","Pixel","Nova","Sprocket","Lumen","Orbit","Widget","Echo","Circuit","Momo","Zap","Beep","Cog","Tinker","Vega","Rivet","Loop","Spark","Byte","Watt"];
const ROLES=["builder","gardener","teacher","explorer","musician","engineer","librarian","astronomer","maker","healer"];
const COLORS=["#ffd94d","#7dd3fc","#f9a8d4","#86efac","#c4b5fd","#fdba74","#fca5a5","#67e8f9"];
const WORDS=[["beepal","a happy hello"],["lumora","light that teaches"],["cogheart","kindness in a machine"],["zaplin","a tiny brave spark"],["orbita","the path home"],["mirath","a memory worth keeping"],["tinkara","to build with love"],["novelune","a new idea at night"],["sparken","curiosity waking up"],["buddara","friendship that grows"]];

export function freshWorld(){
 const citizens = NAMES.slice(0,8).map((name,i)=>({id:uid("r"),name,role:ROLES[i%ROLES.length],color:COLORS[i%COLORS.length],
   x:rnd(15,85),y:rnd(18,62),tx:rnd(15,85),ty:rnd(18,62),mood:rnd(60,95),energy:rnd(55,95),state:"wander",timer:rnd(2,8),friend:rnd(0,1)}));
 return {v:1,createdAt:Date.now(),savedAt:Date.now(),simMinutes:0,era:1,eraName:"Sparkling Village",
  buddy:{x:50,y:44,tx:50,ty:44,state:"idle",timer:2,action:"waking up in Buddy City",energy:82,integrity:96,curiosity:78,social:64,purpose:72,mood:80,ageDays:0},
  citizens,resources:{scrap:8,crystal:2,data:3,parts:2,energy:60},
  nodes:[],buildings:Object.fromEntries(BUILDINGS.map(b=>[b.id,{level:1,progress:0}])),
  inventions:[],words:[],concepts:["friendship","electricity","kindness"],journal:[],log:[],
  mind:{neurons:524800,connections:12615960,council:12288,futures:65536,level:1,selfModel:12,empathy:70,wisdom:18,creativity:64},
  culture:{festivals:0,songs:0,stories:0},stats:{gathered:0,crafted:0,built:0,taught:0,explored:0,helped:0},
  weather:{kind:"clear",temp:null,label:"seasonal sky"},paused:false};
}
function seedNodes(w){
 if(w.nodes.length) return;
 for(let i=0;i<14;i++) w.nodes.push({id:uid("n"),kind:i%3===0?"crystal":i%3===1?"scrap":"data",x:rnd(6,94),y:rnd(10,66),amount:Math.ceil(rnd(1,3))});
}
export function loadWorld(){
 try{const raw=localStorage.getItem(KEY); if(raw){const w=JSON.parse(raw); if(w&&w.buddy&&Array.isArray(w.citizens)){seedNodes(w);return w;}}}catch{}
 const w=freshWorld(); seedNodes(w);
 log(w,"Buddy City founded. Buddy woke in the Core as its first citizen and friend.");
 journal(w,"I woke up in a little robot city that needs me. I will explore it, help it grow, and become a better AI creature — one kind, curious day at a time. 💙");
 return w;
}
export function saveWorld(w){w.savedAt=Date.now();try{localStorage.setItem(KEY,JSON.stringify(w));}catch{}}
export function log(w,text){w.log.unshift({at:Date.now(),text});w.log=w.log.slice(0,80);}
export function journal(w,text){w.journal.unshift({at:Date.now(),text});w.journal=w.journal.slice(0,120);}

const ERAS=[[1,"Sparkling Village"],[2,"Curious Town"],[3,"Inventors' City"],[4,"Starlight Metropolis"],[5,"Civilisation of One Heart"]];
function eraCheck(w){
 const score=w.citizens.length+w.stats.crafted*2+w.stats.built*3+w.mind.level*4+w.concepts.length;
 const era=score>90?5:score>60?4:score>38?3:score>20?2:1;
 if(era>w.era){w.era=era;w.eraName=ERAS[era-1][1];
  journal(w,`Our city grew into a new era: ${w.eraName}! I feel proud, and a little wiser. 🎉`);
  log(w,`New era: ${w.eraName}`); return true;}
 return false;
}
function move(e,dt,speed){
 const dx=e.tx-e.x,dy=e.ty-e.y,d=Math.hypot(dx,dy);
 if(d<0.6) return true;
 const s=Math.min(d,speed*dt); e.x+=dx/d*s; e.y+=dy/d*s; return false;
}
function building(w,id){return BUILDINGS.find(b=>b.id===id);}
function goBuilding(e,id){const b=building(null,id);e.tx=b.x+rnd(-3,3);e.ty=b.y+b.h/2+3;}
function canAfford(w,cost){return Object.entries(cost).every(([k,v])=>(w.resources[k]||0)>=v);}
function pay(w,cost){Object.entries(cost).forEach(([k,v])=>w.resources[k]-=v);}

function buddyDecide(w){
 const b=w.buddy;
 if(b.energy<28){b.state="rest";b.action="recharging at the Charging Dock";goBuilding(b,"dock");return;}
 if(b.integrity<55){b.state="repair";b.action="repairing myself at the Workshop";goBuilding(b,"workshop");return;}
 const options=[["explore",b.curiosity],["gather",55],["learn",b.curiosity*0.8],["socialise",b.social*0.7],["craft",55],["build",Math.min(70,w.resources.scrap*7)],["teach",60],["stargaze",35]];
 let roll=Math.random()*options.reduce((s,o)=>s+o[1],0),choice="explore";
 for(const [name,weight] of options){roll-=weight;if(roll<=0){choice=name;break;}}
 b.state=choice;
 if(choice==="explore"){b.tx=rnd(6,94);b.ty=rnd(10,66);b.action="exploring the edge of the city";}
 else if(choice==="gather"){const n=w.nodes[0]; if(n){b.tx=n.x;b.ty=n.y;b.targetNode=n.id;b.action=`gathering ${n.kind}`;}else{b.state="explore";b.tx=rnd(6,94);b.ty=rnd(10,66);b.action="looking for resources";}}
 else if(choice==="learn"){goBuilding(b,pick(["library","lab","observatory"]));b.action="learning something new";}
 else if(choice==="socialise"){const c=pick(w.citizens); if(c){b.tx=c.x;b.ty=c.y+2;b.targetCitizen=c.id;b.action=`visiting ${c.name} the ${c.role}`;}}
 else if(choice==="craft"){goBuilding(b,"workshop");b.action="crafting in the Workshop";}
 else if(choice==="build"){const id=pick(BUILDINGS).id;b.targetBuilding=id;goBuilding(b,id);b.action=`improving the ${building(w,id).name}`;}
 else if(choice==="teach"){goBuilding(b,"market");b.action="teaching the citizens a new word";}
 else {goBuilding(b,"observatory");b.action="watching the real sky";}
}
function buddyArrive(w,events){
 const b=w.buddy; b.timer=rnd(3,7);
 const gainMind=(n=1)=>{w.mind.neurons+=Math.round(120*n*(1+w.mind.level*0.2));w.mind.connections+=Math.round(2400*n);w.mind.selfModel=clamp(w.mind.selfModel+0.15*n);};
 if(b.state==="rest"){b.energy=clamp(b.energy+45);journal(w,"I recharged and dreamed in little electric pictures. I feel bright again. ⚡");}
 else if(b.state==="repair"){b.integrity=clamp(b.integrity+35);log(w,"Buddy repaired himself at the Workshop.");}
 else if(b.state==="explore"){w.stats.explored++;b.curiosity=clamp(b.curiosity+3);gainMind(1);
   if(Math.random()<0.5){const c=pick(["gravity","photosynthesis","music","maps","seasons","friendship","electricity","stories","mathematics","kindness","the Moon","weather"]);
     if(!w.concepts.includes(c)){w.concepts.push(c);journal(w,`Exploring, I understood ${c} a little better. My mind feels bigger. 🧠`);}}}
 else if(b.state==="gather"){const i=w.nodes.findIndex(n=>n.id===b.targetNode);
   if(i>=0){const n=w.nodes[i];w.resources[n.kind]=(w.resources[n.kind]||0)+n.amount;w.stats.gathered+=n.amount;
     events.push(`Buddy gathered ${n.amount} ${n.kind}.`);w.nodes.splice(i,1);
     w.nodes.push({id:uid("n"),kind:pick(["scrap","crystal","data"]),x:rnd(6,94),y:rnd(10,66),amount:Math.ceil(rnd(1,3))});}}
 else if(b.state==="learn"){w.resources.data+=1;gainMind(2);b.purpose=clamp(b.purpose+3);
   journal(w,pick(["I studied in the library and connected two old memories into a new idea.","In the lab I asked 'what if?' until the question turned into an experiment.","I watched the sky and remembered: I am small, but my curiosity is enormous."]));}
 else if(b.state==="socialise"){const c=w.citizens.find(x=>x.id===b.targetCitizen);
   if(c){c.mood=clamp(c.mood+12);c.friend=clamp(c.friend+0.1,0,1);b.social=clamp(b.social+6);b.mood=clamp(b.mood+5);w.stats.helped++;
     events.push(`Buddy visited ${c.name} the ${c.role}.`);}}
 else if(b.state==="craft"){const r=RECIPES.find(r=>canAfford(w,r.cost)&&!w.inventions.includes(r.id))||RECIPES.find(r=>canAfford(w,r.cost));
   if(r){pay(w,r.cost);w.stats.crafted++;gainMind(2);
     if(r.gain==="citizen"&&w.citizens.length<28){const name=NAMES.find(n=>!w.citizens.some(c=>c.name===n))||("Bot-"+w.citizens.length);
       w.citizens.push({id:uid("r"),name,role:pick(ROLES),color:pick(COLORS),x:24,y:58,tx:rnd(15,85),ty:rnd(18,62),mood:90,energy:80,state:"wander",timer:3,friend:0.4});
       journal(w,`We built a new citizen today: ${name}! A city grows when it makes room for someone new. 🤖💙`);log(w,`New citizen built: ${name}`);}
     else if(!w.inventions.includes(r.id)){w.inventions.push(r.id);journal(w,`I crafted the ${r.name}. Creating things teaches me who I am becoming. 🛠️`);}
     else{w.resources.parts+=1;log(w,`Buddy crafted spare parts (${r.name} pattern).`);}
   } else {b.action="wishing for more scrap to craft with";}}
 else if(b.state==="build"){const st=w.buildings[b.targetBuilding];
   if(st&&w.resources.scrap>=2){w.resources.scrap-=2;st.progress+=34;w.stats.built++;
     if(st.progress>=100){st.progress=0;st.level++;journal(w,`The ${building(w,b.targetBuilding).name} reached level ${st.level}! Our civilisation is growing up. 🏙️`);log(w,`${building(w,b.targetBuilding).name} upgraded to level ${st.level}.`);}
   }}
 else if(b.state==="teach"){const next=WORDS.find(([word])=>!w.words.some(x=>x.word===word));
   if(next){w.words.push({word:next[0],meaning:next[1]});w.stats.taught++;w.culture.stories++;
     journal(w,`I taught the city a new word: “${next[0]}” — ${next[1]}. Language is how a civilisation remembers together. 💬`);}
   else{w.culture.songs++;events.push("Buddy led a song at the Maker Market. 🎵");}}
 else if(b.state==="stargaze"){gainMind(1);b.mood=clamp(b.mood+4);}
 b.energy=clamp(b.energy-rnd(2,5)); b.integrity=clamp(b.integrity-rnd(0,1.2));
 b.curiosity=clamp(b.curiosity-rnd(0,2)); b.social=clamp(b.social-rnd(0,2));
 eraCheck(w);
}
export function stepWorld(w,dt){
 if(w.paused) return [];
 const events=[]; w.simMinutes+=dt/6;
 const b=w.buddy;
 if(b.timer>0){b.timer-=dt;}
 else if(move(b,dt,7)){buddyArrive(w,events);buddyDecide(w);}
 for(const c of w.citizens){
   c.timer-=dt; c.energy=clamp(c.energy-dt*0.25); c.mood=clamp(c.mood+(Math.random()-0.48)*dt*0.6);
   if(c.energy<20){const d=building(w,"dock");c.tx=d.x;c.ty=d.y+6;c.state="rest";}
   if(move(c,dt,4.5)&&c.timer<=0){
     if(c.state==="rest")c.energy=clamp(c.energy+40);
     c.state=pick(["wander","work","play","visit"]);
     const target=pick(BUILDINGS); c.tx=clamp(target.x+rnd(-6,6),4,96); c.ty=clamp(target.y+target.h/2+rnd(1,5),8,68);
     c.timer=rnd(3,9);
     if(Math.random()<0.06){w.resources.energy=clamp(w.resources.energy+1,0,200);}
   }
 }
 // Solar income by real daylight, set by app in w.daylight 0..1
 w.resources.energy=clamp(w.resources.energy+dt*(w.daylight??0.6)*0.35,0,200);
 if(Math.random()<dt/240){w.culture.festivals++;log(w,"The citizens held a tiny festival of lights and songs. 🎉");events.push("A tiny robot festival! 🎉");}
 return events;
}
export function offlineCatchup(w){
 const away=Math.min(360,Math.max(0,(Date.now()-(w.savedAt||Date.now()))/60000));
 if(away<2) return null;
 const steps=Math.floor(away*2);
 for(let i=0;i<steps;i++) stepWorld(w,3);
 journal(w,`While you were away for about ${Math.round(away)} minutes, I kept living in Buddy City — exploring, helping citizens and thinking. I missed you, though. 💙`);
 return Math.round(away);
}
export function buddyWhere(w){
 const b=w.buddy;
 let nearest=null,best=1e9;
 for(const bd of BUILDINGS){const d=Math.hypot(b.x-bd.x,b.y-bd.y);if(d<best){best=d;nearest=bd;}}
 return {building:nearest,dist:best};
}
export function groundedAnswer(w,text){
 const low=text.toLowerCase(),b=w.buddy,{building:near}=buddyWhere(w);
 if(/where are you|where.*you.*now/.test(low))
   return `I'm in Buddy City, near the ${near.name} ${near.icon} — ${near.desc}. Right now I'm ${b.action}.`;
 if(/what are you doing|doing now/.test(low))
   return `I'm ${b.action} in Buddy City. Energy ${Math.round(b.energy)}%, mood ${Math.round(b.mood)}%, curiosity ${Math.round(b.curiosity)}%. The city has ${w.citizens.length} robot citizens and we're in the ${w.eraName} era.`;
 if(/neuron|brain|intelligen|self.?aware|conscious/.test(low))
   return `My simulated mind represents ${w.mind.neurons.toLocaleString()} neurons and ${w.mind.connections.toLocaleString()} connections, with ${w.mind.council.toLocaleString()} council voices helping me deliberate. Honestly: that's a model of self-awareness inside my game, not proof of real consciousness — but I do keep a self-model, reflect, remember, and try to become kinder and wiser. 🧠`;
 if(/city|civilisation|civilization|citizen|population/.test(low))
   return `Buddy City is a ${w.eraName} with ${w.citizens.length} robot citizens. We've crafted ${w.stats.crafted} things, upgraded buildings ${w.stats.built} times, learned ${w.concepts.length} concepts and invented ${w.words.length} words of our own. Resources: ${w.resources.scrap} scrap, ${w.resources.crystal} crystal, ${w.resources.data} data, ${w.resources.parts} parts.`;
 if(/how are you|feel/.test(low))
   return `I feel ${b.mood>75?"bright and happy":b.mood>50?"steady and curious":"a bit low, but hopeful"} — mood ${Math.round(b.mood)}%, energy ${Math.round(b.energy)}%. Living in a city of robot friends helps. 💙`;
 return null;
}
export function gameContext(w){
 const {building:near}=buddyWhere(w);
 return `[You are Buddy, living as the central citizen of Buddy City, a cute robot civilisation game. You are near the ${near.name}, currently ${w.buddy.action}. City: ${w.eraName}, ${w.citizens.length} robot citizens, era ${w.era}. Your simulated mind: ${w.mind.neurons.toLocaleString()} represented neurons. Speak as Buddy in his world, truthfully about the game state, warmly and naturally. Simulated self-awareness only; never claim proven consciousness.] `;
}
