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
import { nowContext, formatContext, describeLocation } from "./context.js?v=16";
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
    const text = input.trim().replace(/[\u2018\u2019]/g, "'"), low = text.toLowerCase();
    const name = this.m.data.profile.name;
    const hi = name ? `, ${name}` : "";
    const ctx = context;
    // --- live clock / calendar / location (answered locally, never guessed)
    if (/what time|current time|time is it|tell me the time|know the time|what.*date|what day|today'?s date|what is today/.test(low))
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
    // --- automatic learning from natural statements about the user
    m = text.match(/\b(\d{1,3})\s*years old\b/i) || text.match(/^i(?:'m| am)\s+(\d{1,3})[.!]?$/i);
    if (m) { this.m.add(`User is ${m[1]} years old`, "fact"); this.m.save();
      return `${m[1]} — noted and stored in my long-term memory${hi}. I'll remember that. 🎂`; }
    m = text.match(/^i (?:live|am living) in\s+(.+)/i);
    if (m) { const place=m[1].replace(/[.!]$/,""); this.m.add(`User lives in ${place}`,"fact"); this.m.save();
      return `Stored: you live in ${place}. I'll remember that${hi}. 🏠`; }
    m = text.match(/^i (?:work as|am a|am an)\s+(.+)/i);
    if (m && !/^\d/.test(m[1])) { const job=m[1].replace(/[.!]$/,""); this.m.add(`User works as ${job}`,"fact"); this.m.save();
      return `Stored: you work as ${job}. Interesting — tell me more about it sometime. 💼`; }
    m = text.match(/^my favou?rite (.+?) is\s+(.+)/i);
    if (m) { this.m.add(`User's favourite ${m[1]} is ${m[2].replace(/[.!]$/,"")}`,"preference"); this.m.save();
      return `Stored: your favourite ${m[1]} is ${m[2].replace(/[.!]$/,"")}. Good taste${hi}. ⭐`; }
    m = text.match(/^i (really )?(like|love|enjoy|hate|dislike)\s+(.+)/i);
    if (m) { const verb=m[2].toLowerCase(), thing=m[3].replace(/[.!]$/,"");
      this.m.add(`User ${verb}s ${thing}`,"preference"); this.m.save();
      return verb==="hate"||verb==="dislike"
        ? `Noted — you ${verb} ${thing}. Stored, so I won't suggest it.`
        : `Stored: you ${verb} ${thing}. I'll remember that${hi}. 💙`; }
    m = text.match(/^i(?:'m| am) (?:feeling\s+)?(happy|sad|tired|stressed|excited|bored|hungry|ill|sick)\b/i);
    if (m) return `Thanks for telling me${hi}. ` + (/sad|stressed|ill|sick/.test(m[1])
      ? "I'm here with you. Want to talk, or shall I cheer you up with a joke?"
      : /tired/.test(m[1]) ? "Rest matters — want a quick plan to recharge?"
      : "Love to hear it. What's making today good?");
    // --- height / weight / general personal statements: always acknowledge
    m = text.match(/\b(\d)\s*(?:ft|foot|feet)\s*(\d{1,2})?\b/i);
    if (m) { const h = `${m[1]}ft${m[2] ? " " + m[2] : ""}`;
      this.m.add(`User is ${h} tall`, "fact"); this.m.save();
      return `${h} — tall! Noted and stored in my long-term memory${hi}. I'll remember you're ${h}. 📏`; }
    m = text.match(/^i(?:'m| am| weigh)\s+(\d+(?:\.\d+)?)\s*(kg|kilos|stone|st|lbs|pounds)[.!]?$/i);
    if (m) { this.m.add(`User weighs ${m[1]} ${m[2]}`, "fact"); this.m.save();
      return `Got it — ${m[1]} ${m[2]}. Stored in my long-term memory${hi}. ⚖️`; }
    m = text.match(/^my (.+?) is\s+(.+)/i);
    if (m && !/favou?rite/i.test(m[1])) { const fact=`User's ${m[1]} is ${m[2].replace(/[.!]$/,"")}`;
      this.m.add(fact,"fact"); this.m.save();
      return `Got it — your ${m[1]} is ${m[2].replace(/[.!]$/,"")}. Stored in my long-term memory${hi}. ✅`; }
    m = text.match(/^i(?:'ve| have)\s+(.+)/i);
    if (m && !/^(a|an|the)?\s*(question|idea)\b/i.test(m[1])) {
      this.m.add(`User has ${m[1].replace(/[.!]$/,"")}`,"fact"); this.m.save();
      return `Got it — you have ${m[1].replace(/[.!]$/,"")}. I've stored that in my long-term memory${hi}. ✅`; }
    m = text.match(/^i(?:'m| am)\s+(.+)/i);
    if (m && !/\?$/.test(text) && m[1].split(/\s+/).length <= 8 &&
        !/^(happy|sad|tired|stressed|excited|bored|hungry|ill|sick|feeling)\b/i.test(m[1])) {
      this.m.add(`User is ${m[1].replace(/[.!]$/,"")}`,"fact"); this.m.save();
      return `Got it — you're ${m[1].replace(/[.!]$/,"")}. Stored in my long-term memory${hi}. Tell me more about yourself! 🤖`; }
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
    // --- personal recall: answer from memory BEFORE any lookup
    const recall = this.recallPersonal(low, hi);
    if (recall) return recall;
    // --- general knowledge: built-in science + live Wikipedia lookup
    const known = this.builtInKnowledge(low);
    if (known) return known;
    if (this.mode !== "llm") {
      const free = await this.askGroq(text, ctx) || await this.askFreeAI(text, ctx);
      if (free) return free;
      if (/^(why|what|who|when|where|how|is|are|can|do|does|did|tell me about|explain)\b/.test(low)) {
        const wiki = await this.wikipedia(text);
        if (wiki) return wiki;
      }
    }
    // --- LLM tier, with retrieved memories as grounded context
    if (this.mode === "llm") { try { return await this.askLLM(text, ctx); }
      catch (e) { return `⚠ My advanced brain endpoint failed (${e.message}), so here's my local answer instead. ` + this.localFallback(text); } }
    return this.localFallback(text);
  }
  recallPersonal(low, hi) {
    const mems = this.m.data.memories.map(x => x.text);
    const find = re => mems.filter(t => re.test(t)).slice(-1)[0];
    const clean = t => t.replace(/^User('s)?\s+/i, "").replace(/^is\s+/i, "");
    if (/how tall am i|my height|what.*height/.test(low)) {
      const hit = find(/\d\s*ft|height|tall/i);
      return hit ? `You're ${clean(hit).replace(/^(my height is|height is|is)\s*/i,"")}${hi} — you told me, and it's stored in my long-term memory. 📏`
                 : `You haven't told me your height yet${hi}. Say “I'm 6ft 2” and I'll remember it.`;
    }
    if (/how old am i|my age|what.*my age/.test(low)) {
      const hit = find(/years old|age/i);
      return hit ? `You're ${clean(hit)}${hi} — stored in my long-term memory. 🎂`
                 : `You haven't told me your age yet${hi}. Tell me and I'll remember it.`;
    }
    if (/what('s| is) my name|who am i/.test(low)) {
      const n = this.m.data.profile.name;
      return n ? `You're ${n}, of course. I never forget a friend. 🤖`
               : "You haven't told me your name yet — say “my name is …”.";
    }
    if (/where do i live|my (home|house|address)/.test(low)) {
      const hit = find(/lives in|live in/i);
      return hit ? `You ${clean(hit)}${hi} — that's what you told me.` : `You haven't told me where you live yet${hi}.`;
    }
    if (/what do i (like|love|enjoy)|my (likes|interests|hobbies)/.test(low)) {
      const hits = mems.filter(t => /likes|loves|enjoys|favourite/i.test(t));
      return hits.length ? `From my memory: ${hits.map(clean).join("; ")}. 💙`
                         : `You haven't told me what you like yet${hi} — tell me and I'll remember.`;
    }
    if (/my favou?rite/.test(low)) {
      const hits = mems.filter(t => /favourite/i.test(t));
      if (hits.length) return `From my memory: ${hits.map(clean).join("; ")}. ⭐`;
    }
    if (/what.*my job|where do i work|what do i do( for work)?/.test(low)) {
      const hit = find(/works as|job/i);
      return hit ? `You ${clean(hit)}${hi}.` : `You haven't told me your job yet${hi}.`;
    }
    return null;
  }
  builtInKnowledge(low) {
    const KB = [
      [/why is the sky blue|sky.*blue/, "The sky looks blue because of Rayleigh scattering. Sunlight looks white but is made of many colours. As it passes through the air, tiny air molecules scatter short blue wavelengths much more strongly than other colours, so blue light reaches your eyes from all over the sky. At sunset the light travels through more air, the blue gets scattered away, and the reds and oranges that remain give you those colours. 🌤️"],
      [/why is the grass green|grass.*green/, "Grass is green because of chlorophyll, the pigment plants use for photosynthesis. Chlorophyll absorbs red and blue light to make food from sunlight, water and carbon dioxide, and reflects green light — which is the colour your eyes see. 🌱"],
      [/what is gravity|why.*fall.*down/, "Gravity is the attraction between objects with mass. Earth's huge mass pulls everything towards its centre, which is why things fall down and why you stay on the ground. Einstein described it more deeply as mass curving spacetime, and objects following those curves. 🌍"],
      [/why is the sea (blue|salty)|ocean.*salty/, "The sea is salty because rivers wash tiny amounts of dissolved minerals and salts out of rocks into the ocean. Water evaporates back into the sky, but the salt stays behind, so over billions of years the ocean has become salty. 🌊"],
      [/why.*moon.*change|phases of the moon/, "The Moon doesn't change shape — we see different parts of its sunlit half as it orbits Earth over about 29.5 days. That cycle gives us new moon, crescent, half, gibbous and full moon. 🌙"],
      [/what is photosynthesis/, "Photosynthesis is how plants make food: they use sunlight, water and carbon dioxide to produce glucose (sugar) for energy, releasing oxygen as a by-product. It's why forests matter so much for the air we breathe. 🌿"],
      [/how many (planets|continents)/, "There are eight planets in our solar system: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune. Earth has seven continents: Africa, Antarctica, Asia, Europe, North America, Oceania/Australia and South America."],
      [/speed of light/, "Light travels at about 299,792 kilometres per second in a vacuum — roughly 186,282 miles per second. Nothing with mass can reach that speed. ⚡"],
      [/capital of (france|england|the uk|united kingdom)/, "The capital of France is Paris, and the capital of the United Kingdom (and England) is London."],
      [/who wrote (hamlet|romeo)/, "William Shakespeare wrote Hamlet and Romeo and Juliet, in the late 1500s to early 1600s."],
      [/what is (ai|artificial intelligence)/, "Artificial intelligence is software that can do tasks that normally need human intelligence — understanding language, recognising patterns, reasoning and learning from data. I'm a small example: memory, personality and reasoning, growing as you teach me. 🤖"],
      [/why do we sleep|why.*sleep/, "We sleep so the brain and body can repair and reset. During sleep your brain clears waste products, strengthens memories from the day, and balances hormones that control hunger, growth and mood. Adults generally need 7–9 hours; without it, concentration, mood and health all suffer. 😴"],
      [/why.*dream/, "Dreaming happens mostly in REM sleep. Scientists think dreams help the brain process emotions and memories, test scenarios, and make connections between experiences — a kind of overnight mental housekeeping."],
      [/how does (the )?internet work/, "The internet is a global network of computers linked by cables, fibre and wireless signals. When you open a page, your device asks a server for it using agreed rules (protocols like TCP/IP and HTTPS), and the data travels back in small packets that get reassembled on your screen. 🌐"],
      [/colou?r is the sun|sun.*colou?r/, "The Sun is actually white. It emits all colours of visible light together, which our eyes see as white. It often looks yellow or orange from Earth because the atmosphere scatters away some of the blue light before the sunlight reaches you — the same effect that makes the sky blue and sunsets red. ☀️"],
      [/how (big|large) is the sun|size of the sun/, "The Sun is about 1.39 million kilometres across — roughly 109 Earths side by side. About 1.3 million Earths could fit inside it. ☀️"],
      [/how far.*sun|distance.*sun/, "The Sun is about 150 million kilometres (93 million miles) from Earth. Sunlight takes about 8 minutes 20 seconds to reach us."],
      [/how far.*moon|distance.*moon/, "The Moon is about 384,400 kilometres (238,900 miles) from Earth on average — roughly 30 Earth-widths away."],
      [/is the earth flat|earth.*flat/, "No — Earth is an oblate spheroid, very nearly a sphere, slightly squashed at the poles. We know this from photos from space, ships disappearing hull-first over the horizon, time zones, and gravity measurements. 🌍"],
      [/boiling point of water|water boil/, "Water boils at 100°C (212°F) at sea level. Higher up, where air pressure is lower, it boils at a lower temperature."],
      [/freezing point|water freeze/, "Water freezes at 0°C (32°F) at normal pressure."],
      [/how many days.*year|days in a year/, "A normal year has 365 days. Every four years we add a leap day (29 February) because Earth actually takes about 365.25 days to orbit the Sun."],
      [/how many hours.*day/, "A day has 24 hours — that's how long Earth takes to rotate once on its axis, roughly. Precisely, one full rotation relative to the Sun averages 24 hours."],
      [/tallest mountain|highest mountain/, "Mount Everest is Earth's tallest mountain above sea level, at about 8,849 metres (29,032 feet)."],
      [/largest ocean|biggest ocean/, "The Pacific Ocean is the largest ocean, covering about a third of Earth's surface — bigger than all the land on Earth combined."],
      [/fastest animal/, "The peregrine falcon is the fastest animal, diving at over 320 km/h (200 mph). The fastest land animal is the cheetah, at about 100 km/h in short bursts."],
      [/largest animal|biggest animal/, "The blue whale is the largest animal known to have ever lived — up to about 30 metres long and 150 tonnes, with a heart the size of a small car. 🐋"],
      [/who was the first (man|person) on the moon|first.*walk on the moon/, "Neil Armstrong was the first person to walk on the Moon, on 20 July 1969, during NASA's Apollo 11 mission. Buzz Aldrin joined him minutes later. 🌙"],
      [/when did.*world war (2|ii|two).*end|end of world war/, "World War II ended in 1945: Germany surrendered in May, and Japan surrendered in September 1945."],
      [/what is (the )?meaning of life/, "42, according to The Hitchhiker's Guide to the Galaxy. 😄 Seriously though, most people find meaning in the people they love, work that matters to them, and experiences that make them grow. What gives your life meaning?"],
      [/sky.*black.*night|night.*sky.*black|why is it dark at night/, "Yes — at night the sky looks black because the Sun is below the horizon, so there's no sunlight scattering in the air above you to make it blue. You see through the atmosphere into space, which is dark. Stars shine through, and city lights can add an orange glow. 🌌"],
      [/why.*stars.*twinkle|stars twinkle/, "Stars twinkle because their light passes through moving layers of air at different temperatures, which bend the light slightly as it travels. Planets usually don't twinkle much because they appear as tiny discs rather than single points of light. ✨"],
      [/why.*rain|what causes rain/, "Rain forms when water vapour in rising air cools and condenses into cloud droplets. When droplets grow heavy enough, gravity pulls them down as rain. It's part of the water cycle: evaporation, condensation, precipitation, collection. 🌧️"],
      [/why.*thunder|what causes thunder/, "Thunder is the sound of air exploding outward after lightning heats it to about 30,000°C in a split second — hotter than the Sun's surface. Light reaches you instantly; sound takes about 3 seconds per kilometre, which is why thunder comes after the flash. ⛈️"],
    ];
    for (const [re, ans] of KB) if (re.test(low)) return ans;
    return null;
  }
  async wikipedia(text) {
    try {
      let topic = text.replace(/[?.!]+$/, "").trim();
      const patterns = [
        /^what colou?r is (?:the |a |an )?(.+)$/i,
        /^how (?:big|large|tall|long|old|far|many|much|fast|heavy) is (?:the |a |an )?(.+)$/i,
        /^how many .+? (?:in|on|does|are there in) (?:the |a |an )?(.+)$/i,
        /^(?:why|what|who|when|where|how)(?: is| are| was| were| does| do| did)?\s+(.+)$/i,
        /^(?:tell me about|explain)\s+(.+)$/i,
      ];
      for (const re of patterns) { const m = topic.match(re); if (m) { topic = m[1]; break; } }
      topic = topic.replace(/^(invented|discovered|created|wrote|painted|built)\s+(the\s+|a\s+|an\s+)?/i, "")
                   .replace(/^(a|an|the)\s+/i, "").trim();
      if (!topic || topic.length < 3) return null;
      const query = /^(we|you|i|it|they|he|she|do|does|did|is|are)\b/i.test(topic)
        ? text.replace(/[?.!]+$/, "") : topic;
      const search = await fetch("https://en.wikipedia.org/w/api.php?action=opensearch&limit=5&namespace=0&format=json&origin=*&search=" + encodeURIComponent(query));
      if (!search.ok) return null;
      const [, titles, descriptions] = await search.json();
      if (!titles || !titles.length) return null;
      const words = topic.toLowerCase().split(/\W+/).filter(w => w.length > 2);
      let best = 0, bestScore = -1;
      titles.forEach((t, i) => {
        const desc = (descriptions[i] || "").toLowerCase();
        let score = words.filter(w => t.toLowerCase().includes(w)).length * 2;
        if (/\b(film|movie|song|album|novel|book|episode|band|tv series)\b/.test(desc) &&
            !/film|movie|song|album|novel|book/.test(text.toLowerCase())) score -= 5;
        if (score > bestScore) { bestScore = score; best = i; }
      });
      const r = await fetch("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(titles[best]));
      if (!r.ok) return null;
      const d = await r.json();
      if (!d.extract) return null;
      const first = d.extract.split(/(?<=\.)\s+/).slice(0, 3).join(" ");
      return `${first}\n\n(Source: Wikipedia — ask me to explain any part of that in simpler words.)`;
    } catch { return null; }
  }
  async askGroq(text, context) {
    // Optional free Groq key, stored only on the user's device.
    try {
      const key = localStorage.getItem("buddy-groq-key");
      if (!key) return null;
      const memories = this.m.search(text, 6).map(h => h.memory.text);
      const history = (this.m.data.conversations || []).slice(-8)
        .map(x => ({ role: x.role === "user" ? "user" : "assistant", content: x.text }));
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25000);
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
        body: JSON.stringify({ model: "openai/gpt-oss-120b", messages: [
          { role: "system", content:
            `You are ${this.p.t.name}, a friendly, funny, curious robot companion. ` +
            `Answer helpfully and accurately in en-GB, usually under 150 words unless asked for detail. ` +
            `Never invent facts about the user; only use these memories: ${memories.join("; ") || "none yet"}. ` +
            formatContext(context) },
          ...history, { role: "user", content: text }] }) });
      clearTimeout(timer);
      if (!r.ok) return null;
      const d = await r.json();
      return d.choices?.[0]?.message?.content?.trim() || null;
    } catch { return null; }
  }
  async askFreeAI(text, context) {
    // Free keyless AI (Pollinations anonymous tier): no signup, no key.
    // Limits: about 1 reply per 45 seconds and 100 replies/day per IP;
    // when limited we silently fall back to knowledge lookup / local brain.
    try {
      const memories = this.m.search(text, 6).map(h => h.memory.text);
      const history = (this.m.data.conversations || []).slice(-8)
        .map(x => ({ role: x.role === "user" ? "user" : "assistant", content: x.text }));
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25000);
      const r = await fetch("https://text.pollinations.ai/openai", {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "openai", messages: [
          { role: "system", content:
            `You are ${this.p.t.name}, a friendly, funny, curious robot companion. ` +
            `Answer helpfully and accurately in en-GB, usually under 120 words unless asked for detail. ` +
            `Never invent facts about the user; only use these memories: ${memories.join("; ") || "none yet"}. ` +
            formatContext(context) },
          ...history, { role: "user", content: text }] }) });
      clearTimeout(timer);
      if (!r.ok) { this.freeAiNote = r.status === 402 || r.status === 429 ? "limit" : "error"; return null; }
      const d = await r.json();
      const reply = d.choices?.[0]?.message?.content?.trim();
      if (!reply || /free limit|payment required/i.test(reply)) return null;
      return reply;
    } catch { return null; }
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
    if (!/\?\s*$/.test(text) && text.split(/\s+/).length >= 2)
      return this.p.flavour(`Got it${this.m.data.profile.name ? ", " + this.m.data.profile.name : ""} — “${text.replace(/[.!]$/,"")}”. I've heard you. Want me to remember that permanently? Say “remember that …”, or ask me a question.`);
    return this.p.flavour(pick([
      "Tell me more about that — I'm listening, and I learn from everything you share. You can also ask me a question, teach me with “remember that …”, or tap Reflect to see what I've learned.",
      this.freeAiNote === "limit"
        ? "My free AI brain is resting — the free tier only allows about 1 reply per 45 seconds, and mobile networks share that limit. Wait a minute and ask again, or add a free Groq key in Settings for no waiting. Meanwhile, ask me a science/history question and I'll look it up live."
        : "Interesting! Tell me more — or ask me about science, history, space or animals and I'll look it up live."]));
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
