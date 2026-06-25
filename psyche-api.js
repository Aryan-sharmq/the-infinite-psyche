// Psyche API — single file, zero dependencies.
// Local:  node psyche-api.js          (runs open, no key needed)
// Prod:   set API_KEY (and optionally RATE_LIMIT) as env vars.
//
// Phase 1: POST /analyze                  -> full computed reading
// Phase 2: POST /share / GET /result/:code-> save & fetch a reading
// Phase 3: POST /compatibility            -> two codes -> a match reading
// Phase 4: GET  /reading/:code[/:area]    -> life-area passages
// Phase 6: GET  /archetypes               -> all 21
//          GET  /archetypes/:key          -> one archetype + life areas
//          + API key (x-api-key header or ?key=) and rate limiting.
//
// Engine, compatibility, LENS, archetypes are your ACTUAL v25 logic,
// ported verbatim from index.html.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/* ======================  EMBEDDED APP (served at /)  ====================== */
const APP_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<title>Psyche — refract yourself</title>
<meta name="theme-color" content="#F7F7F4" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="default" />
<meta name="apple-mobile-web-app-title" content="Psyche" />
<link rel="manifest" href="/manifest.webmanifest" />
<link rel="apple-touch-icon" href="/icon-192.png" />
<link rel="icon" href="/icon-192.png" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Spectral:ital,wght@0,400;0,500;0,600;1,400&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
<style>
  :root {
    --bg:#F7F7F4; --bg2:#FFFFFF; --line:#E6E6E1; --ink:#17171B; --muted:#62626C; --faint:#9A9AA2;
    --P:#7c3aed; --R:#2563eb; --I:#d97706; --S:#e11d48; --M:#059669;
    --spectrum:linear-gradient(90deg,var(--P),var(--R),var(--I),var(--S),var(--M));
  }
  * { box-sizing:border-box; margin:0; padding:0; }
  body { background:var(--bg); color:var(--ink); font-family:'Inter',system-ui,sans-serif; line-height:1.6; min-height:100dvh; -webkit-font-smoothing:antialiased; display:flex; flex-direction:column; align-items:center; padding:0 20px 64px; }
  body::before { content:""; position:fixed; inset:0; pointer-events:none; z-index:0; background:radial-gradient(70% 45% at 50% 0%, rgba(124,58,237,0.06), transparent 70%); }
  .stage { width:100%; max-width:620px; position:relative; z-index:1; margin:auto 0; }
  .display { font-family:'Spectral',Georgia,serif; font-weight:500; letter-spacing:-0.01em; }
  .thread { height:2px; width:100%; background:var(--spectrum); border-radius:2px; opacity:0.9; }
  .screen { animation:rise .5s ease both; }
  @keyframes rise { from{opacity:0;transform:translateY(8px);} to{opacity:1;transform:none;} }
  [hidden] { display:none !important; }

  /* top bar */
  .topbar { width:100%; max-width:620px; position:relative; z-index:1; display:flex; align-items:center; padding:22px 0 8px; }
  .brand { background:none; border:none; color:var(--ink); font-size:20px; cursor:pointer; padding:0; }
  .brand:hover { color:#000; }
  .navback { background:none; border:1px solid var(--line); color:var(--ink); width:34px; height:34px; border-radius:50%; cursor:pointer; font-size:17px; line-height:1; margin-right:14px; display:flex; align-items:center; justify-content:center; transition:border-color .15s,background .15s; }
  .navback:hover { border-color:#cfcfc8; background:var(--bg2); }
  .navback:focus-visible { outline:2px solid var(--R); outline-offset:2px; }
  .diml { display:flex; gap:13px; align-items:flex-start; padding:14px 0; border-top:1px solid var(--line); font-size:15.5px; color:var(--muted); }
  .diml:last-child { border-bottom:1px solid var(--line); }
  .diml b { color:var(--ink); font-weight:600; }
  .diml .d { width:10px; height:10px; border-radius:50%; flex:none; margin-top:7px; }
  .spacer { height:32px; }

  .eyebrow { font-size:12px; letter-spacing:0.22em; text-transform:uppercase; color:var(--faint); }
  .wordmark { font-size:clamp(44px,11vw,72px); line-height:1; }
  .lede { color:var(--muted); font-size:17px; margin-top:18px; max-width:46ch; }
  .meta { color:var(--faint); font-size:13px; margin-top:28px; letter-spacing:0.02em; }

  .btn { font:500 15px 'Inter',sans-serif; color:var(--ink); background:var(--bg2); border:1px solid var(--line); border-radius:999px; padding:13px 28px; cursor:pointer; transition:border-color .2s,transform .1s,background .2s; }
  .btn:hover { border-color:#cfcfc8; }
  .btn:active { transform:translateY(1px); }
  .btn-primary { border-color:transparent; background:var(--ink); color:#fff; }
  .btn-primary:hover { background:#000; }
  .btn:disabled { opacity:.5; cursor:default; }
  .btn:focus-visible, .link:focus-visible, .opt:focus-visible, .field:focus-visible, .card:focus-visible { outline:2px solid var(--R); outline-offset:3px; }

  .navlinks { margin-top:34px; display:flex; flex-wrap:wrap; gap:6px 18px; }
  .link { background:none; border:none; color:var(--muted); font:inherit; font-size:14px; cursor:pointer; padding:4px 0; }
  .link:hover { color:var(--ink); }

  /* assessment */
  .progress { height:2px; width:100%; background:var(--line); border-radius:2px; overflow:hidden; }
  .progress>i { display:block; height:100%; width:0; background:var(--spectrum); transition:width .45s ease; }
  .qnum { font-size:12px; letter-spacing:0.2em; text-transform:uppercase; color:var(--faint); margin-top:40px; }
  .qtext { font-size:clamp(24px,5.5vw,32px); line-height:1.28; margin-top:14px; min-height:2.4em; }
  .scale { display:grid; gap:10px; margin-top:36px; }
  .opt { text-align:left; font:inherit; color:var(--ink); background:var(--bg2); border:1px solid var(--line); border-radius:12px; padding:14px 18px; cursor:pointer; transition:border-color .15s,background .15s,transform .08s; display:flex; align-items:center; gap:14px; }
  .opt:hover { border-color:#cfcfc8; background:#F2F2EE; }
  .opt:active { transform:translateY(1px); }
  .opt .dot { width:9px; height:9px; border-radius:50%; border:1px solid var(--faint); flex:none; transition:background .15s,border-color .15s; }
  .opt[aria-pressed="true"] { border-color:var(--ink); }
  .opt[aria-pressed="true"] .dot { background:var(--ink); border-color:var(--ink); }
  .navrow { margin-top:26px; display:flex; align-items:center; gap:18px; }

  /* result + shared bits */
  .res-eyebrow { font-size:12px; letter-spacing:0.22em; text-transform:uppercase; color:var(--faint); }
  .archetype { font-size:clamp(40px,9vw,60px); line-height:1.05; margin-top:10px; }
  .tag { color:var(--muted); font-size:16px; margin-top:8px; }
  .conf { color:var(--faint); font-size:13px; margin-top:6px; letter-spacing:0.02em; }
  .dims { margin-top:40px; display:grid; gap:16px; }
  .dim { display:grid; grid-template-columns:92px 1fr 38px; align-items:center; gap:14px; }
  .dim .name { font-size:13px; color:var(--muted); }
  .dim .track { height:6px; background:var(--line); border-radius:6px; overflow:hidden; }
  .dim .fill { height:100%; width:0; border-radius:6px; transition:width .9s cubic-bezier(.2,.7,.2,1); }
  .dim .val { font-size:13px; color:var(--faint); text-align:right; font-variant-numeric:tabular-nums; }
  .section { margin-top:36px; }
  .section h3 { font-size:12px; letter-spacing:0.18em; text-transform:uppercase; color:var(--faint); font-weight:600; margin-bottom:12px; }
  .reading { font-family:'Spectral',Georgia,serif; font-size:20px; line-height:1.55; color:var(--ink); }
  .prose { color:var(--muted); font-size:15.5px; }
  .chips { display:flex; flex-wrap:wrap; gap:8px; }
  .chip { font-size:13px; color:var(--ink); background:var(--bg2); border:1px solid var(--line); border-radius:999px; padding:6px 14px; }
  .divider { height:1px; background:var(--line); margin:40px 0; }
  .lifeblock { margin-top:18px; }
  .lifeblock .lbl { font-size:12px; letter-spacing:.14em; text-transform:uppercase; color:var(--faint); }
  .lifeblock p { font-family:'Spectral',serif; font-size:17px; color:var(--ink); margin-top:4px; }

  .share-box { background:var(--bg2); border:1px solid var(--line); border-radius:14px; padding:20px; margin-top:14px; }
  .code { font-family:'Spectral',serif; font-size:30px; letter-spacing:0.12em; }

  /* inputs */
  .field { width:100%; font:inherit; font-size:16px; color:var(--ink); background:var(--bg2); border:1px solid var(--line); border-radius:12px; padding:13px 16px; margin-top:10px; }
  .field::placeholder { color:var(--faint); }
  .two { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
  .pagetitle { font-size:clamp(30px,7vw,44px); line-height:1.05; margin-top:8px; }
  .sub { color:var(--muted); font-size:15.5px; margin-top:12px; max-width:48ch; }

  /* compatibility */
  .bigscore { font-family:'Spectral',serif; font-size:64px; line-height:1; margin-top:8px; }
  .pair { color:var(--muted); font-size:15px; margin-top:10px; }
  .note { border:1px solid var(--line); border-radius:12px; padding:16px 18px; margin-top:12px; }
  .note .t { font-size:12px; letter-spacing:.14em; text-transform:uppercase; color:var(--faint); }
  .note .p { margin-top:6px; }

  /* catalog */
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-top:28px; }
  .card { text-align:left; font:inherit; color:var(--ink); background:var(--bg2); border:1px solid var(--line); border-radius:14px; padding:16px; cursor:pointer; transition:border-color .15s,transform .08s; }
  .card:hover { border-color:#cfcfc8; }
  .card:active { transform:translateY(1px); }
  .card .cname { font-family:'Spectral',serif; font-size:19px; }
  .card .ctag { color:var(--muted); font-size:13px; margin-top:4px; }

  .toast { position:fixed; left:50%; bottom:26px; transform:translateX(-50%) translateY(20px); background:#1c1c24; border:1px solid rgba(255,255,255,0.12); color:#fff; padding:11px 18px; border-radius:10px; font-size:14px; opacity:0; transition:opacity .25s,transform .25s; z-index:5; }
  .toast.show { opacity:1; transform:translateX(-50%) translateY(0); }
  .errbox { color:var(--muted); font-size:15px; border:1px solid var(--line); border-radius:12px; padding:18px; margin-top:24px; }
  .errbox code { color:var(--ink); font-family:ui-monospace,monospace; font-size:13px; }

  @media (prefers-reduced-motion:reduce){ *,*::before{ animation:none!important; transition:none!important; } }
  @media (max-width:480px){ .dim{ grid-template-columns:76px 1fr 32px; gap:10px; } .grid{ grid-template-columns:1fr; } .two{ grid-template-columns:1fr; } }
</style>
</head>
<body>

<header class="topbar" id="topbar" hidden><button class="navback" id="navBack" aria-label="Go back">←</button><button class="brand display" id="home">Psyche</button></header>

<main class="stage">

  <!-- INTRO -->
  <section id="intro" class="screen">
    <div class="spacer"></div>
    <p class="eyebrow">A PRISM assessment</p>
    <h1 class="wordmark display">Psyche</h1>
    <div class="thread" style="margin-top:18px;max-width:200px;"></div>
    <p class="lede">Forty questions. Five dimensions of how you perceive, respond, hold a self, relate, and drive. Light goes in; a spectrum comes out.</p>
    <div style="margin-top:32px;display:flex;flex-wrap:wrap;gap:10px;"><button id="begin" class="btn btn-primary">Begin</button><button class="btn" data-nav="about1">What is Psyche?</button></div>
    <div class="navlinks">
      <button class="link" data-go="compat">Compare two people</button>
      <button class="link" data-go="lookup">Look up a code</button>
      <button class="link" data-go="catalog">Browse the 21</button>
    </div>
    <p class="meta">40 questions · about 5 minutes · nothing saved unless you choose to</p>
    <p class="meta" style="margin-top:10px;letter-spacing:.06em;">Built by Aryan .s</p>
    <div id="errslot"></div>
  </section>

  <!-- ABOUT 1 -->
  <section id="about1" class="screen" hidden>
    <div class="spacer"></div>
    <p class="eyebrow">What is Psyche</p>
    <h2 class="pagetitle display">Not a box. A spectrum.</h2>
    <p class="lede" style="margin-top:18px;">Most personality tests hand you a label and a box to live in. Psyche does the opposite. It treats you as light through a prism — a single beam that refracts into a spectrum of five distinct dimensions.</p>
    <p class="lede" style="margin-top:16px;">Where you land on each one, and the way they combine, is your signature. Not a type you share with millions — a texture that's specifically yours.</p>
    <p class="lede" style="margin-top:16px;">Forty questions. Five minutes. A reading that goes deeper than four letters ever could.</p>
    <div style="margin-top:30px;"><button class="btn btn-primary" data-nav="about2">How it works →</button></div>
    <p class="meta" style="margin-top:26px;letter-spacing:.06em;">Built by Aryan .s</p>
  </section>

  <!-- ABOUT 2 -->
  <section id="about2" class="screen" hidden>
    <div class="spacer"></div>
    <p class="eyebrow">The PRISM framework</p>
    <h2 class="pagetitle display">Five dimensions of you.</h2>
    <p class="sub" style="margin-top:16px;">PRISM measures five independent dimensions. Together they describe not just what you do, but how you're built.</p>
    <div style="margin-top:22px;">
      <div class="diml"><span class="d" style="background:var(--P)"></span><div><b>Perception</b> — how you take in the world: concrete and proven, or abstract and full of what-ifs.</div></div>
      <div class="diml"><span class="d" style="background:var(--R)"></span><div><b>Response</b> — how you move: fast and improvised, or measured and deliberate.</div></div>
      <div class="diml"><span class="d" style="background:var(--I)"></span><div><b>Identity</b> — how you hold a self: independent and defined, or fluid and adaptable.</div></div>
      <div class="diml"><span class="d" style="background:var(--S)"></span><div><b>Social</b> — how you turn toward others: warm and connective, or self-contained and reserved.</div></div>
      <div class="diml"><span class="d" style="background:var(--M)"></span><div><b>Motivation</b> — what fuels you: the drive, discipline, and ambition behind your effort.</div></div>
    </div>
    <p class="sub" style="margin-top:20px;">Your two strongest dimensions name your <b style="color:var(--ink);">archetype</b> — one of 21, from The Architect to The Catalyst to the rare, evenly-balanced Prism.</p>
    <div style="margin-top:28px;"><button class="btn btn-primary" id="aboutBegin">Begin the assessment →</button></div>
    <p class="meta" style="margin-top:26px;letter-spacing:.06em;">Built by Aryan .s</p>
  </section>

  <!-- QUIZ -->
  <section id="quiz" class="screen" hidden>
    <div class="progress"><i id="bar"></i></div>
    <p class="qnum" id="qnum">Question 1 of 40</p>
    <p class="qtext display" id="qtext">…</p>
    <div class="scale" id="scale"></div>
    <div class="navrow"><button class="link" id="back" hidden>← Back</button></div>
  </section>

  <!-- RESULT -->
  <section id="result" class="screen" hidden>
    <p class="res-eyebrow" id="resEyebrow">Your archetype</p>
    <h2 class="archetype display" id="archName">…</h2>
    <p class="tag" id="archTag"></p>
    <p class="conf" id="archConf"></p>
    <div class="dims" id="dims"></div>
    <div class="section"><p class="reading" id="reading"></p></div>
    <div class="section" id="detailWrap" hidden><h3>In depth</h3><div id="detail"></div></div>
    <div class="section" id="lifeWrap" hidden><h3>Across life</h3><div id="life"></div></div>
    <div class="section" id="careerWrap" hidden><h3>Career</h3><div id="career"></div><div id="careerFields"></div></div>
    <div class="section" id="relWrap" hidden><h3>Relationships</h3><div id="rel"></div></div>
    <div class="section" id="blindWrap" hidden><h3>Blind spots</h3><div id="blind"></div></div>
    <div class="section" id="signatureWrap" hidden><h3>Signature traits</h3><div class="chips" id="signature"></div></div>
    <div class="section"><h3>Strengths</h3><div class="chips" id="strengths"></div></div>
    <div class="section"><h3>Shadow</h3><p class="prose" id="shadow"></p></div>
    <div class="section"><h3>Under stress</h3><p class="prose" id="stress"></p></div>
    <div class="section"><h3>Growth</h3><p class="prose" id="growth"></p></div>
    <div id="keepWrap">
    <div class="divider"></div>
    <h3 style="font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:var(--faint);font-weight:600;">Keep &amp; share</h3>
    <p class="prose" style="margin-top:8px;">Save this reading and get a link anyone can open.</p>
    <button class="btn" id="share" style="margin-top:16px;">Save &amp; get a link</button>
    <div class="share-box" id="shareBox" hidden>
      <p class="prose" style="font-size:13px;">Your share code</p>
      <p class="code" id="shareCode"></p>
      <button class="btn" id="copyLink" style="margin-top:16px;">Share link</button>
      <p class="prose" style="font-size:12px;margin-top:12px;color:var(--faint);">Anyone with the link opens straight to this reading.</p>
    </div>
    </div>
    <div id="sharedCta" hidden>
      <div class="divider"></div>
      <p class="prose">This is a shared reading. Curious about your own?</p>
      <button class="btn btn-primary" id="takeOwn" style="margin-top:14px;">Take the test yourself →</button>
    </div>
    <div class="navrow" style="margin-top:36px;">
      <button class="link" id="goCompare">Compare with a friend →</button>
      <button class="link" id="retake">Take it again</button>
    </div>
    <p class="meta" style="margin-top:28px;letter-spacing:.06em;">Built by Aryan .s</p>
  </section>

  <!-- COMPATIBILITY -->
  <section id="compat" class="screen" hidden>
    <p class="eyebrow">Compatibility</p>
    <h2 class="pagetitle display">Compare two people</h2>
    <p class="sub">Two share codes in, one reading out. Pure PRISM math across all five dimensions.</p>
    <div class="two" style="margin-top:20px;">
      <div><input class="field" id="cName1" placeholder="First name (optional)" /><input class="field" id="cCode1" placeholder="Code A (e.g. 89XQ9B)" /></div>
      <div><input class="field" id="cName2" placeholder="Second name (optional)" /><input class="field" id="cCode2" placeholder="Code B" /></div>
    </div>
    <button class="btn btn-primary" id="doCompat" style="margin-top:18px;">Compare</button>
    <div class="divider"></div>
    <p class="eyebrow">Or by archetype</p>
    <p class="sub">Compare any two of the 21 directly — no codes needed.</p>
    <div class="two" style="margin-top:14px;">
      <select class="field" id="aSelA"></select>
      <select class="field" id="aSelB"></select>
    </div>
    <button class="btn" id="doArchCompat" style="margin-top:14px;">Compare archetypes</button>
    <div id="compatOut"></div>
  </section>

  <!-- LOOKUP -->
  <section id="lookup" class="screen" hidden>
    <p class="eyebrow">Look up</p>
    <h2 class="pagetitle display">Open a reading by code</h2>
    <p class="sub">Got a share code from someone? Enter it to see their archetype.</p>
    <input class="field" id="lCode" placeholder="Share code (e.g. 89XQ9B)" style="margin-top:18px;" />
    <button class="btn btn-primary" id="doLookup" style="margin-top:14px;">Look up</button>
    <div id="lookupOut"></div>
  </section>

  <!-- CATALOG -->
  <section id="catalog" class="screen" hidden>
    <p class="eyebrow">The framework</p>
    <h2 class="pagetitle display">The 21 archetypes</h2>
    <p class="sub">Every combination of a leading and supporting dimension — plus the rare Prism.</p>
    <div id="catalogList"></div>
    <div id="catalogDetail" hidden></div>
  </section>

</main>

<div class="toast" id="toast"></div>

<script>
  const API_BASE = "";          // same origin — the server below serves this page
  const API_KEY  = "";          // public app: leave empty (the app needs the endpoints open)

  const $ = (id) => document.getElementById(id);
  const SCALE = [["Strongly disagree",1],["Disagree",2],["Neutral",3],["Agree",4],["Strongly agree",5]];
  const DIM_META = [["P","Perception","var(--P)"],["R","Response","var(--R)"],["I","Identity","var(--I)"],["S","Social","var(--S)"],["M","Motivation","var(--M)"]];
  const SCREENS = ["intro","about1","about2","quiz","result","compat","lookup","catalog"];
  let current="intro", navStack=[];

  function headers(json){ const h={}; if(json) h["Content-Type"]="application/json"; if(API_KEY) h["x-api-key"]=API_KEY; return h; }
  function toast(msg){ const t=$("toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(toast._t); toast._t=setTimeout(()=>t.classList.remove("show"),2400); }
  function show(screen){ SCREENS.forEach(s=>$(s).hidden=(s!==screen)); $("topbar").hidden=(screen==="intro"); current=screen; window.scrollTo({top:0,behavior:"auto"}); }
  function go(screen){ if(current && current!==screen) navStack.push(current); show(screen); }
  function back(){ show(navStack.pop()||"intro"); }
  function home(){ navStack=[]; show("intro"); }
  function renderDims(container, scores){ container.innerHTML=""; DIM_META.forEach(([key,name,color])=>{ const v=scores[key]; const row=document.createElement("div"); row.className="dim"; row.innerHTML='<span class="name">'+name+'</span><span class="track"><span class="fill" style="background:'+color+'"></span></span><span class="val">'+v+'</span>'; container.appendChild(row); requestAnimationFrame(()=>{ row.querySelector(".fill").style.width=v+"%"; }); }); }
  function renderTraits(wrapId, listId, arr){ arr=arr||[]; $(wrapId).hidden=arr.length===0; $(listId).innerHTML=arr.map(t=>'<div class="lifeblock"><div class="lbl">'+t.label+'</div><p>'+t.desc+'</p></div>').join(""); }
  function renderCareerFields(cf){ const box=$("careerFields"); if(!cf||!cf.examples||!cf.examples.length){ box.innerHTML=""; return; } box.innerHTML='<p class="prose" style="margin-top:10px;">'+cf.summary+'</p><div class="chips" style="margin-top:10px;">'+cf.examples.map(e=>'<span class="chip">'+e+'</span>').join("")+'</div>'; $("careerWrap").hidden=false; }

  /* ---- state ---- */
  let questions=[], answers=[], idx=0, lastCode=null, lastArchetypeKey=null, shareUrl="";

  async function loadQuestions(){ const r=await fetch(API_BASE+"/questions",{headers:headers(false)}); if(!r.ok) throw new Error("questions"); const d=await r.json(); questions=d.questions; answers=new Array(questions.length).fill(null); }

  function renderQuestion(){
    const q=questions[idx];
    $("qnum").textContent="Question "+(idx+1)+" of "+questions.length;
    $("qtext").textContent=q.text;
    $("bar").style.width=(idx/questions.length)*100+"%";
    $("back").hidden=idx===0;
    const scale=$("scale"); scale.innerHTML="";
    SCALE.forEach(([label,value])=>{ const b=document.createElement("button"); b.className="opt"; b.setAttribute("aria-pressed",answers[idx]===value?"true":"false"); b.innerHTML='<span class="dot"></span><span>'+label+'</span>'; b.addEventListener("click",()=>choose(value)); scale.appendChild(b); });
  }
  function choose(value){ answers[idx]=value; if(idx<questions.length-1){ idx++; renderQuestion(); } else { $("bar").style.width="100%"; submit(); } }
  $("back").addEventListener("click",()=>{ if(idx>0){ idx--; renderQuestion(); } });

  async function submit(){
    try{
      const r=await fetch(API_BASE+"/analyze",{method:"POST",headers:headers(true),body:JSON.stringify({answers})});
      if(!r.ok){ const e=await r.json().catch(()=>({})); throw new Error(e.error||"analyze"); }
      renderResult(await r.json()); go("result");
    }catch(err){ toast("Couldn't read that — check the engine is running."); }
  }

  function renderResult(r, shared){
    lastArchetypeKey=r.archetypeKey; lastCode=null;
    $("resEyebrow").textContent = shared ? "A shared reading" : "Your archetype";
    $("archName").textContent=r.archetype;
    $("archTag").textContent=r.tag||"";
    $("archConf").textContent=(r.confidence?r.confidence+"% confidence":"")+(r.intensity?"  ·  "+r.intensity:"");
    renderDims($("dims"), r.scores);
    $("reading").textContent=r.reading||"";
    renderTraits("detailWrap","detail",r.detail);
    renderTraits("careerWrap","career",r.career);
    renderCareerFields(r.careerFields);
    renderTraits("relWrap","rel",r.relationships);
    renderTraits("blindWrap","blind",r.blindspots);
    const sig=r.signatureTraits||[]; $("signatureWrap").hidden=sig.length===0;
    $("signature").innerHTML=sig.map(t=>'<span class="chip">'+t.name+'</span>').join("");
    $("strengths").innerHTML=(r.strengths||[]).map(s=>'<span class="chip">'+s+'</span>').join("");
    $("shadow").textContent=r.shadow||""; $("stress").textContent=r.stress||""; $("growth").textContent=r.growth||"";
    $("keepWrap").hidden=!!shared; $("sharedCta").hidden=!shared;
    $("shareBox").hidden=true; $("share").hidden=false;
    $("lifeWrap").hidden=true;
    loadLifeAreas(r.archetypeKey);
  }

  async function loadLifeAreas(key){
    if(!key) return;
    try{
      const r=await fetch(API_BASE+"/archetypes/"+key,{headers:headers(false)});
      if(!r.ok) return; const d=await r.json(); const a=d.lifeAreas; if(!a) return;
      $("life").innerHTML=["work","love","conflict"].map(k=>'<div class="lifeblock"><div class="lbl">'+k+'</div><p>'+a[k]+'</p></div>').join("");
      $("lifeWrap").hidden=false;
    }catch(e){}
  }

  $("share").addEventListener("click",async()=>{
    try{ $("share").disabled=true;
      const r=await fetch(API_BASE+"/share",{method:"POST",headers:headers(true),body:JSON.stringify({answers})});
      if(!r.ok) throw new Error("share"); const d=await r.json();
      lastCode=d.code; shareUrl=location.origin+location.pathname+"?r="+d.code;
      $("shareCode").textContent=d.code;
      $("shareBox").hidden=false; $("share").hidden=true;
    }catch(err){ toast("Couldn't save right now."); } finally { $("share").disabled=false; }
  });

  $("retake").addEventListener("click",()=>{ idx=0; answers=new Array(questions.length).fill(null); renderQuestion(); navStack=["intro"]; show("quiz"); });
  $("goCompare").addEventListener("click",()=>{ if(lastCode) $("cCode1").value=lastCode; go("compat"); fillArchSelects(); });
  $("copyLink").addEventListener("click",async()=>{
    const url=shareUrl; if(!url){ toast("Save first."); return; }
    try{ if(navigator.share){ await navigator.share({title:"My Psyche reading",url}); } else { await navigator.clipboard.writeText(url); toast("Link copied"); } }
    catch(e){ try{ await navigator.clipboard.writeText(url); toast("Link copied"); }catch(_){ toast("Couldn\\u2019t copy — long-press to copy"); } }
  });
  $("takeOwn").addEventListener("click",()=>{ history.replaceState(null,"",location.pathname); home(); });
  async function loadSharedResult(code){
    try{ const r=await fetch(API_BASE+"/result/"+encodeURIComponent(code),{headers:headers(false)}); if(!r.ok) throw new Error(); const d=await r.json(); navStack=["intro"]; renderResult(d.result,true); show("result"); }
    catch(e){ toast("That shared reading wasn\\u2019t found."); show("intro"); }
  }

  /* ---- compatibility ---- */
  function renderCompat(d){
    const a=d.between.a, b=d.between.b;
    const la=(a.name?a.name+' · ':'')+a.archetype, lb=(b.name?b.name+' · ':'')+b.archetype;
    $("compatOut").innerHTML=
      '<div class="section"><p class="eyebrow">Compatibility</p>'+
      '<p class="bigscore display">'+d.score+'</p>'+
      '<p class="pair">'+la+'  ⟷  '+lb+'</p></div>'+
      d.notes.map(n=>'<div class="note"><div class="t">'+n.t+'</div><div class="p">'+n.p+'</div></div>').join("");
  }
  $("doCompat").addEventListener("click",async()=>{
    const codeA=$("cCode1").value.trim(), codeB=$("cCode2").value.trim();
    if(!codeA||!codeB){ toast("Enter both codes."); return; }
    try{ $("doCompat").disabled=true;
      const r=await fetch(API_BASE+"/compatibility",{method:"POST",headers:headers(true),body:JSON.stringify({codeA,codeB,nameA:$("cName1").value.trim(),nameB:$("cName2").value.trim()})});
      const d=await r.json();
      if(!r.ok){ $("compatOut").innerHTML='<div class="errbox">'+(d.error||"Couldn\\u2019t compare.")+'</div>'; return; }
      renderCompat(d);
    }catch(err){ $("compatOut").innerHTML='<div class="errbox">Can\\u2019t reach the engine.</div>'; } finally { $("doCompat").disabled=false; }
  });
  let ARCHLIST=null;
  async function ensureArchetypes(){ if(ARCHLIST) return ARCHLIST; const r=await fetch(API_BASE+"/archetypes",{headers:headers(false)}); ARCHLIST=(await r.json()).archetypes; return ARCHLIST; }
  async function fillArchSelects(){ try{ const list=await ensureArchetypes(); const opts=list.map(a=>'<option value="'+a.key+'">'+a.name+'</option>').join(""); if(!$("aSelA").options.length){ $("aSelA").innerHTML=opts; $("aSelB").innerHTML=opts; if(list[1]) $("aSelB").value=list[1].key; } }catch(e){} }
  $("doArchCompat").addEventListener("click",async()=>{
    const a=$("aSelA").value, b=$("aSelB").value; if(!a||!b){ toast("Pick two archetypes."); return; }
    try{ $("doArchCompat").disabled=true;
      const r=await fetch(API_BASE+"/compatibility/"+a+"/"+b,{headers:headers(false)});
      const d=await r.json();
      if(!r.ok){ $("compatOut").innerHTML='<div class="errbox">'+(d.error||"Couldn\\u2019t compare.")+'</div>'; return; }
      renderCompat(d);
    }catch(err){ $("compatOut").innerHTML='<div class="errbox">Can\\u2019t reach the engine.</div>'; } finally { $("doArchCompat").disabled=false; }
  });

  /* ---- lookup ---- */
  $("doLookup").addEventListener("click",async()=>{
    const code=$("lCode").value.trim(); if(!code){ toast("Enter a code."); return; }
    try{ $("doLookup").disabled=true;
      const r=await fetch(API_BASE+"/result/"+encodeURIComponent(code),{headers:headers(false)});
      const d=await r.json();
      if(!r.ok){ $("lookupOut").innerHTML='<div class="errbox">'+(d.error||"No reading found.")+'</div>'; return; }
      const res=d.result;
      let html='<div class="section"><p class="res-eyebrow">Archetype</p><h2 class="archetype display">'+res.archetype+'</h2><p class="tag">'+(res.tag||"")+'</p></div>';
      html+='<div class="dims" id="luDims"></div>';
      html+='<div class="section"><p class="reading">'+(res.reading||"")+'</p></div>';
      $("lookupOut").innerHTML=html;
      renderDims($("luDims"), res.scores);
    }catch(err){ $("lookupOut").innerHTML='<div class="errbox">Can\\u2019t reach the engine.</div>'; } finally { $("doLookup").disabled=false; }
  });

  /* ---- catalog ---- */
  let catalogLoaded=false;
  async function openCatalog(){
    go("catalog"); $("catalogDetail").hidden=true; $("catalogList").hidden=false;
    if(catalogLoaded) return;
    try{
      const r=await fetch(API_BASE+"/archetypes",{headers:headers(false)}); const d=await r.json();
      $("catalogList").innerHTML='<div class="grid">'+d.archetypes.map(a=>'<button class="card" data-key="'+a.key+'"><div class="cname">'+a.name+'</div><div class="ctag">'+a.tag+'</div></button>').join("")+'</div>';
      $("catalogList").querySelectorAll(".card").forEach(c=>c.addEventListener("click",()=>openArchetype(c.dataset.key)));
      catalogLoaded=true;
    }catch(err){ $("catalogList").innerHTML='<div class="errbox">Can\\u2019t reach the engine.</div>'; }
  }
  async function openArchetype(key){
    try{
      const r=await fetch(API_BASE+"/archetypes/"+key,{headers:headers(false)}); const a=await r.json();
      let h='<button class="link" id="catBack">← All archetypes</button>';
      h+='<h2 class="archetype display" style="margin-top:14px;">'+a.name+'</h2><p class="tag">'+a.tag+'</p>';
      h+='<div class="section"><p class="reading">'+a.desc+'</p></div>';
      h+='<div class="section"><h3>Strengths</h3><div class="chips">'+(a.strengths||[]).map(s=>'<span class="chip">'+s+'</span>').join("")+'</div></div>';
      h+='<div class="section"><h3>Shadow</h3><p class="prose">'+a.shadow+'</p></div>';
      h+='<div class="section"><h3>Under stress</h3><p class="prose">'+a.stress+'</p></div>';
      h+='<div class="section"><h3>Growth</h3><p class="prose">'+a.growth+'</p></div>';
      if(a.lifeAreas){ h+='<div class="section"><h3>Across life</h3>'+["work","love","conflict"].map(k=>'<div class="lifeblock"><div class="lbl">'+k+'</div><p>'+a.lifeAreas[k]+'</p></div>').join("")+'</div>'; }
      $("catalogDetail").innerHTML=h; $("catalogDetail").hidden=false; $("catalogList").hidden=true;
      $("catBack").addEventListener("click",openCatalog);
      window.scrollTo({top:0,behavior:"auto"});
    }catch(err){ toast("Couldn't load that one."); }
  }

  /* ---- nav ---- */
  document.querySelectorAll("[data-go]").forEach(el=>el.addEventListener("click",()=>{
    const dest=el.dataset.go;
    if(dest==="catalog") openCatalog(); else if(dest==="compat"){ go("compat"); fillArchSelects(); } else go(dest);
  }));
  document.querySelectorAll("[data-nav]").forEach(el=>el.addEventListener("click",()=>go(el.dataset.nav)));
  $("navBack").addEventListener("click", back);
  $("home").addEventListener("click", home);
  $("aboutBegin").addEventListener("click", startQuiz);

  async function startQuiz(){
    try{ if(!questions.length) await loadQuestions(); idx=0; answers=new Array(questions.length).fill(null); renderQuestion(); go("quiz"); }
    catch(err){ home(); showErr(); }
  }
  $("begin").addEventListener("click",async()=>{
    $("begin").disabled=true; $("begin").textContent="Loading…";
    await startQuiz();
    $("begin").disabled=false; $("begin").textContent="Begin";
  });
  function showErr(){ $("errslot").innerHTML='<div class="errbox">Can\\u2019t reach the Psyche engine at <code>'+(API_BASE||"this server")+'</code>. Start it with <code>node psyche-api.js</code>, then reload.</div>'; }

  // Open a shared reading directly when the URL carries ?r=CODE
  (function(){ const code=new URLSearchParams(location.search).get("r"); if(code) loadSharedResult(code.toUpperCase()); })();
</script>
</body>
</html>
`;

/* ======================  PSYCHE v25 ENGINE  ====================== */

/* ---- DATA: dimensions + facets ---- */
var DIM_ORDER = ['P', 'R', 'I', 'S', 'M'];
var DIMS = {
  P: { name: 'Perception', color: '#7c3aed', blurb: 'How you take in the world.', facets: {
    abstraction:   { name: 'Abstraction',   hi: ['Conceptual', 'Lives in ideas, models, and what-could-be.'],          lo: ['Concrete', 'Trusts the tangible, the literal, the proven.'] },
    curiosity:     { name: 'Curiosity',     hi: ['Explorer', 'Pulled toward the new and the unknown.'],                 lo: ['Settled', 'Content within the known and familiar.'] },
    attention:     { name: 'Attention',     hi: ['Panoramic', 'Scans wide; sees the whole field at once.'],            lo: ['Focused', 'Narrows in; one thing, fully.'] },
    intuition:     { name: 'Intuition',     hi: ['Pattern-reader', 'Reads between the lines, senses the whole.'],      lo: ['Literalist', 'Takes things at face value, as stated.'] }
  }},
  R: { name: 'Response', color: '#2563eb', blurb: 'How you react and move.', facets: {
    tempo:         { name: 'Tempo',         hi: ['Quick', 'Decides on the move and adjusts as you go.'],               lo: ['Measured', 'Pauses, weighs, then acts.'] },
    expression:    { name: 'Expression',    hi: ['Expressive', 'Shows what is inside, openly.'],                       lo: ['Reserved', 'Keeps the inner world inner.'] },
    adaptability:  { name: 'Adaptability',  hi: ['Fluid', 'Bends with the moment, improvises.'],                       lo: ['Steady', 'Holds the plan, resists the swerve.'] },
    risk:          { name: 'Risk',          hi: ['Bold', 'Leans into the bet and the leap.'],                          lo: ['Cautious', 'Protects the downside first.'] }
  }},
  I: { name: 'Identity', color: '#d97706', blurb: 'Your sense of self.', facets: {
    autonomy:      { name: 'Autonomy',      hi: ['Independent', 'Steers by an inner compass.'],                        lo: ['Yielding', 'Defers to the lead and judgment of others.'] },
    conviction:    { name: 'Conviction',    hi: ['Resolute', 'Holds beliefs firmly; hard to move.'],                   lo: ['Open', 'Holds beliefs loosely; easily revised.'] },
    distinct:      { name: 'Distinctiveness', hi: ['Singular', 'Wants to stand apart, unmistakable.'],                 lo: ['Belonging', 'Wants to fit and to be of the group.'] },
    stability:     { name: 'Stability',     hi: ['Grounded', 'A stable, continuous sense of self.'],                   lo: ['Fluid', 'A self that shifts with context.'] }
  }},
  S: { name: 'Social', color: '#e11d48', blurb: 'How you relate to others.', facets: {
    warmth:        { name: 'Warmth',        hi: ['Warm', 'Leads with care and openness.'],                            lo: ['Detached', 'Keeps a cool, measured distance.'] },
    gregarious:    { name: 'Gregariousness', hi: ['Sociable', 'Energized by people and gathering.'],                  lo: ['Solitary', 'Restored by space and solitude.'] },
    empathy:       { name: 'Empathy',       hi: ['Attuned', 'Feels what others feel, quickly.'],                       lo: ['Objective', 'Reads situations head over heart.'] },
    harmony:       { name: 'Harmony',       hi: ['Accommodating', 'Smooths friction; seeks the peace.'],               lo: ['Frank', 'Says the hard thing; holds the line.'] }
  }},
  M: { name: 'Motivation', color: '#059669', blurb: 'What drives you forward.', facets: {
    drive:         { name: 'Drive',         hi: ['Striving', 'Always reaching for the next rung.'],                    lo: ['Content', 'At ease with enough.'] },
    discipline:    { name: 'Discipline',    hi: ['Structured', 'Runs on systems, plans, and order.'],                  lo: ['Spontaneous', 'Runs on impulse and the open day.'] },
    ambition:      { name: 'Ambition',      hi: ['Ambitious', 'Aims big; thinks in empires.'],                         lo: ['Modest', 'Aims true; thinks in enough.'] },
    persistence:   { name: 'Persistence',   hi: ['Relentless', 'Finishes what starts; outlasts.'],                     lo: ['Mercurial', 'Chases the spark; moves on fast.'] }
  }}
};

/* ---- QUESTIONS (40) ---- */
function Q(t, f, d) { return { t: t, f: f, d: d }; }
var QUESTIONS = [
  Q("I'd rather explore a theory than work through a checklist of facts.", 'P.abstraction', 1),
  Q("I trust what I can see and touch over what I can imagine.", 'P.abstraction', -1),
  Q("New and unfamiliar things pull me in.", 'P.curiosity', 1),
  Q("I'm happiest sticking with what I already know works.", 'P.curiosity', -1),
  Q("I naturally take in the whole situation, not just one part.", 'P.attention', 1),
  Q("I lock onto one thing and tune everything else out.", 'P.attention', -1),
  Q("I often sense the pattern before I can explain it.", 'P.intuition', 1),
  Q("I take things literally, exactly as they're said.", 'P.intuition', -1),

  Q("I decide quickly and adjust as I go.", 'R.tempo', 1),
  Q("I like to sit with a decision before I make it.", 'R.tempo', -1),
  Q("People can easily tell what I'm feeling.", 'R.expression', 1),
  Q("I keep my reactions to myself.", 'R.expression', -1),
  Q("I improvise comfortably when plans change.", 'R.adaptability', 1),
  Q("I prefer to stick to the plan once it's set.", 'R.adaptability', -1),
  Q("I'm drawn to bold bets, even risky ones.", 'R.risk', 1),
  Q("I protect against the downside before I act.", 'R.risk', -1),

  Q("I steer by my own judgment, not the crowd's.", 'I.autonomy', 1),
  Q("I usually defer to what others think is best.", 'I.autonomy', -1),
  Q("Once I believe something, I'm hard to move.", 'I.conviction', 1),
  Q("I change my mind easily when I hear a good point.", 'I.conviction', -1),
  Q("I want to stand apart from everyone else.", 'I.distinct', 1),
  Q("I'd rather blend in and belong.", 'I.distinct', -1),
  Q("Who I am stays the same across every situation.", 'I.stability', 1),
  Q("I feel like a different person depending on where I am.", 'I.stability', -1),

  Q("I lead with warmth toward people I meet.", 'S.warmth', 1),
  Q("I keep a cool distance until people earn closeness.", 'S.warmth', -1),
  Q("Being around people energizes me.", 'S.gregarious', 1),
  Q("I recharge best when I'm alone.", 'S.gregarious', -1),
  Q("I feel other people's emotions almost as my own.", 'S.empathy', 1),
  Q("I read situations with my head before my heart.", 'S.empathy', -1),
  Q("I'll smooth over conflict to keep the peace.", 'S.harmony', 1),
  Q("I'll say the hard thing even if it causes friction.", 'S.harmony', -1),

  Q("I'm always reaching for the next goal.", 'M.drive', 1),
  Q("I'm content once I have enough.", 'M.drive', -1),
  Q("I run my life on systems and plans.", 'M.discipline', 1),
  Q("I'd rather keep my days open and spontaneous.", 'M.discipline', -1),
  Q("I think big — I want to build something large.", 'M.ambition', 1),
  Q("I aim for what's enough, not what's grand.", 'M.ambition', -1),
  Q("I finish what I start, even when it drags.", 'M.persistence', 1),
  Q("I chase what excites me and move on quickly.", 'M.persistence', -1)
];

/* ---- ARCHETYPES (21) ---- */
function A(name, tag, desc, str, shadow, stress, growth) {
  return { name: name, tag: tag, desc: desc, strengths: str, shadow: shadow, stress: stress, growth: growth };
}
var ARCH = {
  P: {
    R: A('The Oracle', 'Perception-led · Response-driven', "You read the room before it speaks and act on what others haven't noticed yet. Insight arrives fast, and you move on it.", ['Pattern recognition', 'Fast read of people', 'Timely instinct'], "Can leap on a hunch before it's checked.", "retreats into overthinking and second-guessing.", "Slow down just enough to verify the signal."),
    I: A('The Visionary', 'Perception-led · Identity-driven', "You see futures others can't, and you're certain enough to chase them. Inner conviction turns vision into direction.", ['Big-picture sight', 'Conviction', 'Originality'], "May dismiss feedback that doesn't fit the vision.", "becomes rigid and isolated when challenged.", "Pressure-test the vision against reality."),
    S: A('The Empath', 'Perception-led · Social-driven', "You perceive what people feel before they say it, and you move to meet them there. Attunement is your instrument.", ['Emotional radar', 'Deep listening', 'Reads subtext'], "Absorbs others' states until your own blur.", "withdraws or over-gives when overwhelmed.", "Guard the line between their feelings and yours."),
    M: A('The Seeker', 'Perception-led · Motivation-driven', "You're driven by the hunt for understanding — always one question deeper. Curiosity is the engine; insight is the prize.", ['Relentless curiosity', 'Synthesis', 'Self-direction'], "Starts more threads than you finish.", "scatters across too many open questions.", "Convert questions into one finished answer.")
  },
  R: {
    P: A('The Improviser', 'Response-led · Perception-driven', "You think on your feet and read the moment to do it. Plans are optional; presence is everything.", ['Adaptability', 'Quick wit', 'Grace under change'], "Allergic to the structure that would help you.", "reacts instead of choosing.", "Build a little scaffolding before the jump."),
    I: A('The Catalyst', 'Response-led · Identity-driven', "You move first and you mean it. Action plus conviction makes you the spark others follow.", ['Initiative', 'Decisiveness', 'Momentum'], "Acts before the room is ready.", "pushes harder the moment it's resisted.", "Pair the push with a pause."),
    S: A('The Performer', 'Response-led · Social-driven', "You light up a room and feed off the exchange. Expression and people are your current.", ['Charisma', 'Expressiveness', 'Read of an audience'], "Can need the spotlight to feel real.", "performs even when you should rest.", "Find a self that exists off-stage."),
    M: A('The Striker', 'Response-led · Motivation-driven', "You convert drive into immediate action. When others deliberate, you've already started.", ['Bias to action', 'Drive', 'Execution speed'], "Moves so fast you skip the map.", "burns out chasing the next hit.", "Aim before you fire.")
  },
  I: {
    P: A('The Philosopher', 'Identity-led · Perception-driven', "You're anchored in who you are and forever examining why. Conviction meets contemplation.", ['Depth', 'Principled', 'Independent thought'], "Lives in the head, late to act.", "detaches into pure analysis.", "Let an idea touch the world."),
    R: A('The Maverick', 'Identity-led · Response-driven', "You know who you are and you act on it — rules be damned. Independence with a motor.", ['Boldness', 'Authenticity', 'Self-trust'], "Breaks things that didn't need breaking.", "doubles down when cornered.", "Pick which rules are worth the fight."),
    S: A('The Sovereign', 'Identity-led · Social-driven', "You hold a strong center and gather people around it. Self-defined, yet built to lead.", ['Presence', 'Inspires loyalty', 'Steady identity'], "Can mistake your way for the only way.", "controls rather than trusts.", "Lead by widening, not narrowing."),
    M: A('The Architect', 'Identity-led · Motivation-driven', "You build systems others end up living inside. A strong sense of self plus long-range drive — you design the future, then construct it.", ['Systems thinking', 'Long-horizon vision', 'Self-reliant drive'], "Can over-build and under-ship; perfection delays the launch.", "withdraws into the blueprint when overwhelmed.", "Ship the imperfect version — completion compounds.")
  },
  S: {
    P: A('The Diplomat', 'Social-led · Perception-driven', "You sense the currents between people and steer them gently. Harmony guided by insight.", ['Tact', 'Mediation', 'Social foresight'], "Avoids the conflict that's necessary.", "goes quiet and accommodates too much.", "Let honesty share the wheel with peace."),
    R: A('The Host', 'Social-led · Response-driven', "You bring people together and keep the energy moving. Connection is your craft, in real time.", ['Warmth', 'Brings people in', 'Lively presence'], "Finds it hard to be alone with yourself.", "over-extends to keep everyone happy.", "Host yourself sometimes, too."),
    I: A('The Anchor', 'Social-led · Identity-driven', "You're the steady one others orbit — warm, but rooted in a clear self.", ['Reliability', 'Loyalty', 'Calm in others\u2019 storms'], "Carries weight that isn't yours to carry.", "suppresses your own needs.", "Let people anchor you back."),
    M: A('The Mobilizer', 'Social-led · Motivation-driven', "You rally people toward a goal and won't let the group lose heart. Connection in service of a mission.", ['Galvanizing', 'Team drive', 'Follow-through with people'], "Pushes the group past its limits.", "takes the mission's setbacks personally.", "Pace the people, not just the goal.")
  },
  M: {
    P: A('The Strategist', 'Motivation-led · Perception-driven', "You play several moves ahead and act on the read. Ambition guided by a wide, sharp eye.", ['Foresight', 'Planning', 'Calm calculation'], "Can wait too long for the perfect moment.", "over-plans and under-commits.", "Trade some certainty for momentum."),
    R: A('The Driver', 'Motivation-led · Response-driven', "You want it and you go get it — now. Pure forward force.", ['Energy', 'Decisiveness', 'Closing power'], "Runs over nuance and people.", "equates rest with failure.", "Let the engine idle without guilt."),
    I: A('The Founder', 'Motivation-led · Identity-driven', "You're built to start things and stake your identity on them. Ambition fused with self.", ['Vision', 'Ownership', 'Resilience'], "Ties self-worth to the outcome.", "isolates under the load.", "Separate who you are from what you build."),
    S: A('The Champion', 'Motivation-led · Social-driven', "You chase big goals and bring everyone with you. Drive that lifts the room.", ['Inspiring drive', 'Generous ambition', 'Team lift'], "Overcommits to too many causes.", "depletes giving more than you have.", "Choose the few worth your fire.")
  },
  PRISM: A('The Prism', 'Evenly refracted', "No single dimension owns you — you flex across all five. Rare, versatile, and hard to pin down; your strength is range itself.", ['Versatility', 'Balance', 'Range'], "Without a clear center, focus can drift.", "spreads thin trying to be everything.", "Choose a lead dimension for each season.")
};

/* ---- LENS: archetype across life (work/love/conflict) ---- */
var LENS = {
  PR: { work: "You spot the shift before the dashboard does \u2014 wasted in a silo, vital in the room. Put yourself where decisions get made.", love: "You sense the mood change before a word is said. Resist answering the question they haven\u2019t asked yet.", conflict: "You see the real issue under the stated one. Name it gently, or you\u2019ll seem to read minds and unsettle people." },
  PI: { work: "You\u2019re the one who sees the five-year version. Pair with an operator who ships the one-month version.", love: "You commit hard once you\u2019re convinced \u2014 make sure your partner is a person, not a projection of the vision.", conflict: "You dig in when challenged. Ask whether you\u2019re defending the idea or your certainty about it." },
  PS: { work: "You read the team\u2019s morale like a gauge. Don\u2019t let absorbing everyone\u2019s stress become your unpaid second job.", love: "You love by attunement \u2014 you feel them before they speak. Guard the line so their bad day doesn\u2019t become yours.", conflict: "You feel the other side too well to fight cleanly. State your own need first, before you dissolve into theirs." },
  PM: { work: "You go three questions deeper than the brief \u2014 brilliant for research, fatal for deadlines. Set a stop.", love: "You want to understand your partner endlessly. Let them stay a little unsolved.", conflict: "You\u2019d rather analyze the fight than have it. Some things resolve by talking, not theorizing." },
  RP: { work: "You shine when the plan breaks. Build just enough structure that you\u2019re not always firefighting your own week.", love: "You keep it spontaneous and alive. Your partner may want a plan now and then \u2014 give them one.", conflict: "You improvise out of tension, sometimes past the point that needed addressing. Sit in it once." },
  RI: { work: "You create momentum others follow. Check the room is ready before you light the fuse.", love: "You move toward what you want without hesitation. Slow down enough to let them move too.", conflict: "You push harder the moment you\u2019re resisted. Try one pause before the next push." },
  RS: { work: "You sell, present, and energize like few can. Find the quieter work that proves it wasn\u2019t just charm.", love: "You\u2019re magnetic in company. Let them see the unperformed you when the room empties.", conflict: "You can charm past a real problem. Don\u2019t perform the apology \u2014 mean it." },
  RM: { work: "You start before others finish deliberating. Aim the energy, or you\u2019ll sprint the wrong way fast.", love: "You show love by doing, not deliberating. Some moments ask for stillness, not action.", conflict: "You move to fix before you\u2019ve heard. Listen fully first \u2014 speed isn\u2019t always care." },
  IP: { work: "You bring depth and principle. Set a deadline to leave the head and ship the thought.", love: "You love thoughtfully and loyally, but late to show it. Let an idea become a gesture.", conflict: "You retreat into analysis when hurt. Say the feeling, not just the framework." },
  IR: { work: "You break what\u2019s broken \u2014 and sometimes what wasn\u2019t. Pick which rules are worth the fight.", love: "You need a partner who respects your independence, not one you have to defy.", conflict: "You double down when cornered. Ask if you\u2019re right, or just unwilling to fold." },
  IS: { work: "People follow your clarity. Lead by widening the circle, not narrowing it to your way.", love: "You\u2019re steady and self-defined. Make space for a second center beside your own.", conflict: "You can mistake your way for the only way. Trust before you reach for control." },
  IM: { work: "You design the system others live inside. Your risk isn\u2019t vision \u2014 it\u2019s shipping. Launch the imperfect version.", love: "You build a life on purpose. Don\u2019t engineer the relationship so tightly there\u2019s no room to be surprised.", conflict: "You withdraw into the blueprint when overwhelmed. Stay in the room \u2014 people aren\u2019t a system to debug." },
  SP: { work: "You mediate what others can\u2019t. Don\u2019t let conflict-avoidance pass for harmony.", love: "You keep the peace instinctively. Let honesty share the wheel, even when it ruffles.", conflict: "You go quiet and accommodate too much. The hard sentence said kindly beats the resentment left unsaid." },
  SR: { work: "You\u2019re the connective tissue of a team. Make sure your own work ships, not just everyone\u2019s mood.", love: "You give warmth generously. Let yourself receive it without hosting.", conflict: "You over-extend to keep everyone happy. You\u2019re allowed to be the one who needs tending." },
  SI: { work: "You\u2019re who the team leans on. Carry your own weight, not everyone\u2019s, or you\u2019ll quietly burn down.", love: "You\u2019re the reliable one. Let them anchor you back sometimes.", conflict: "You suppress your own needs to hold steady. Steadiness includes saying what you need." },
  SM: { work: "You move groups toward a mission like few can. Pace the people, not just the target.", love: "You bring drive into the relationship. Don\u2019t turn the partnership into a project to optimize.", conflict: "You take the group\u2019s setbacks personally. Separate the mission\u2019s failure from your worth." },
  MP: { work: "You see the board several moves out. Trade some certainty for momentum, or the perfect moment passes.", love: "You plan; love sometimes asks you to be unprepared. Let one thing be unscripted.", conflict: "You over-plan and under-commit. Say the thing now, not in the perfectly-timed later." },
  MR: { work: "You close what others let drift. Let the engine idle sometimes \u2014 rest isn\u2019t failure.", love: "You pursue hard. Make sure you\u2019re chasing them, not just the win of them.", conflict: "You run over nuance to reach the point. Slow to the speed of the person in front of you." },
  MI: { work: "You own outcomes like few will. Separate who you are from what you build, or every setback turns existential.", love: "You pour yourself into what you start. Leave enough of yourself for the people, not just the projects.", conflict: "You isolate under load. Let someone in before the breaking point, not after." },
  MS: { work: "You lift the whole room toward the goal. Choose the few causes worth your fire \u2014 you can\u2019t carry them all.", love: "Your generosity is real. Don\u2019t give more than you have and call it love.", conflict: "You overcommit and deplete. Saying no to a cause isn\u2019t abandoning the people in it." },
  PRISM: { work: "Your range slots into any role \u2014 which is the trap. Pick a lane each season, or you\u2019ll be useful everywhere and indispensable nowhere.", love: "You flex to meet whoever you\u2019re with. Make sure the relationship knows your real center, not just the adaptation.", conflict: "With no fixed pole you can argue any side \u2014 including out of your own conviction. Decide what you actually believe first." }
};

/* ---- engine functions: verbatim from your Engine ---- */
function facetKeys() {
  var out = [];
  DIM_ORDER.forEach(function (d) { Object.keys(DIMS[d].facets).forEach(function (f) { out.push(d + '.' + f); }); });
  return out;
}
function score(answers) {
  var facets = {};
  facetKeys().forEach(function (key) {
    var qs = QUESTIONS.filter(function (q) { return q.f === key; });
    var raw = 0;
    qs.forEach(function (q) { var v = answers[QUESTIONS.indexOf(q)]; if (v == null) v = 3; raw += (v - 3) * q.d; });
    var max = qs.length * 2;
    facets[key] = Math.round(((raw + max) / (2 * max)) * 100);
  });
  var dims = {};
  DIM_ORDER.forEach(function (d) {
    var fk = Object.keys(DIMS[d].facets).map(function (f) { return d + '.' + f; });
    var sum = fk.reduce(function (a, k) { return a + facets[k]; }, 0);
    dims[d] = Math.round(sum / fk.length);
  });
  return { dims: dims, facets: facets };
}
function match(dims) {
  var ranked = DIM_ORDER.slice().sort(function (a, b) { return dims[b] - dims[a]; });
  var hi = dims[ranked[0]], lo = dims[ranked[4]], spread = hi - lo;
  var primary = ranked[0], secondary = ranked[1];
  var key, arche;
  if (spread < 10) { key = 'PRISM'; arche = ARCH.PRISM; }
  else { key = primary + secondary; arche = ARCH[primary][secondary]; }
  var conf = Math.max(35, Math.min(99, Math.round((dims[primary] - dims[secondary]) * 2 + spread + 30)));
  return { key: key, arche: arche, primary: primary, secondary: secondary, code: key === 'PRISM' ? 'BALANCED' : (primary + '·' + secondary), confidence: conf };
}
function signatureTraits(facets) {
  var out = [];
  facetKeys().forEach(function (key) {
    var parts = key.split('.'), dim = parts[0], fk = parts[1];
    var s = facets[key], dev = s - 50, fac = DIMS[dim].facets[fk];
    if (Math.abs(dev) >= 14) out.push({ dim: dim, facet: fac.name, name: (dev > 0 ? fac.hi[0] : fac.lo[0]), note: (dev > 0 ? fac.hi[1] : fac.lo[1]), dev: Math.abs(dev) });
  });
  out.sort(function (a, b) { return b.dev - a.dev; });
  return out.slice(0, 6);
}
function compatibility(a, b, an, bn) {
  var diffs = {}, sum = 0;
  DIM_ORDER.forEach(function (d) { diffs[d] = Math.abs(a[d] - b[d]); sum += diffs[d]; });
  var avg = sum / 5;
  var sc = Math.round(Math.max(32, Math.min(97, 100 - avg * 0.72)));
  var notes = [];
  var shared = DIM_ORDER.filter(function (d) { return a[d] >= 60 && b[d] >= 60; })
    .sort(function (x, y) { return (a[y] + b[y]) - (a[x] + b[x]); });
  if (shared.length) notes.push({ t: 'Shared ground', p: 'You both run high on ' + DIMS[shared[0]].name + '. It\u2019s easy, instinctive territory between you.' });
  var comp = DIM_ORDER.slice().sort(function (x, y) { return diffs[y] - diffs[x]; })[0];
  if (diffs[comp] >= 22) {
    var hi = a[comp] >= b[comp] ? an : bn, loN = a[comp] >= b[comp] ? bn : an;
    notes.push({ t: 'Natural division', p: hi + ' leads in ' + DIMS[comp].name + ' where ' + loN + ' steps back — complementary, if you let it be.' });
  }
  if (a.I >= 66 && b.I >= 66) notes.push({ t: 'Watch: two centers', p: 'Strong identities on both sides — give each other room to lead.' });
  else if (a.S < 42 && b.S < 42) notes.push({ t: 'Watch: distance', p: 'Neither of you reaches out first. Someone has to make the call.' });
  else if (diffs.R >= 26) notes.push({ t: 'Watch: pace', p: 'One moves fast, one moves measured. Name the tempo gap early.' });
  if (notes.length < 2) notes.push({ t: 'Quiet balance', p: 'No loud clashes here — the work is keeping it from going flat.' });
  return { score: sc, notes: notes.slice(0, 3) };
}

// Flatten all 21 archetypes into a list.
function allArchetypes() {
  var out = [];
  DIM_ORDER.forEach(function (p) {
    DIM_ORDER.forEach(function (s) {
      if (p !== s && ARCH[p] && ARCH[p][s]) {
        var a = ARCH[p][s];
        out.push({ key: p + s, name: a.name, tag: a.tag, desc: a.desc, strengths: a.strengths, shadow: a.shadow, stress: a.stress, growth: a.growth });
      }
    });
  });
  var pr = ARCH.PRISM;
  out.push({ key: 'PRISM', name: pr.name, tag: pr.tag, desc: pr.desc, strengths: pr.strengths, shadow: pr.shadow, stress: pr.stress, growth: pr.growth });
  return out;
}
function oneArchetype(key) {
  key = String(key).toUpperCase();
  var a = null;
  if (key === 'PRISM') a = ARCH.PRISM;
  else if (key.length === 2 && ARCH[key[0]] && ARCH[key[0]][key[1]]) a = ARCH[key[0]][key[1]];
  if (!a) return { status: 404, body: { error: 'Unknown archetype key. Try GET /archetypes for the full list.' } };
  return { status: 200, body: { key: key, name: a.name, tag: a.tag, desc: a.desc, strengths: a.strengths, shadow: a.shadow, stress: a.stress, growth: a.growth, lifeAreas: LENS[key] || null } };
}

function analyze(answers) {
  if (!Array.isArray(answers) || answers.length !== 40) return { status: 400, body: { error: 'Need exactly 40 answers.' } };
  if (!answers.every(function (a) { return Number.isInteger(a) && a >= 1 && a <= 5; })) return { status: 400, body: { error: 'Each answer must be an integer 1-5.' } };
  var s = score(answers), m = match(s.dims);
  var intensity = m.confidence >= 72 ? 'Strongly expressed' : m.confidence >= 52 ? 'Clearly present' : 'Lightly held — more of a blend';
  return { status: 200, body: {
    scores: s.dims, facets: s.facets, signatureTraits: signatureTraits(s.facets),
    archetype: m.arche.name, archetypeKey: m.key, tag: m.arche.tag, code: m.code,
    confidence: m.confidence, intensity: intensity, reading: m.arche.desc,
    detail: detailTraits(s.facets),
    career: areaTraits(s.facets, CAREER_FACETS),
    careerFields: careerFields(s.dims),
    relationships: areaTraits(s.facets, REL_FACETS),
    blindspots: blindspots(s.facets),
    strengths: m.arche.strengths,
    shadow: m.arche.shadow, stress: m.arche.stress, growth: m.arche.growth } };
}

// ---- Personalised prose, assembled from the person's own facet scores ----
// Uses the hi/lo descriptions already written into DIMS. Each person gets
// different text driven by where they actually land.
var CAREER_FACETS = ['M.ambition', 'M.drive', 'M.discipline', 'M.persistence', 'I.autonomy', 'I.conviction', 'P.abstraction'];
var REL_FACETS = ['S.warmth', 'S.empathy', 'S.gregarious', 'S.harmony', 'R.expression', 'I.distinct'];

function facetPhrase(facets, key) {
  var p = key.split('.'), dim = p[0], fk = p[1], s = facets[key], dev = s - 50, fac = DIMS[dim].facets[fk];
  return { dev: Math.abs(dev), label: (dev >= 0 ? fac.hi[0] : fac.lo[0]), desc: (dev >= 0 ? fac.hi[1] : fac.lo[1]) };
}
function areaTraits(facets, keys, n) {
  return keys.map(function (k) { return facetPhrase(facets, k); })
    .filter(function (it) { return it.dev >= 8; })
    .sort(function (a, b) { return b.dev - a.dev; })
    .slice(0, n || 3)
    .map(function (it) { return { label: it.label, desc: it.desc }; });
}
function detailTraits(facets) {
  return facetKeys().map(function (k) { return facetPhrase(facets, k); })
    .filter(function (it) { return it.dev >= 12; })
    .sort(function (a, b) { return b.dev - a.dev; })
    .slice(0, 4)
    .map(function (it) { return { label: it.label, desc: it.desc }; });
}

// ---- Blind spots: the shadow side of the person's strongest tendencies ----
var OVERPLAY = {
  'P.abstraction': { hi: 'Ideas can outrun execution — the concept excites you more than the finish.', lo: 'So anchored in the proven that you can miss what could be.' },
  'P.curiosity':   { hi: 'Novelty pulls you off before things are done.', lo: 'Comfort in the familiar can harden into resistance to change.' },
  'P.attention':   { hi: 'Seeing the whole field, you can spread thin and lose the detail.', lo: 'Locked onto one thing, you can miss the wider context.' },
  'P.intuition':   { hi: 'You may trust a hunch past the point the evidence supports it.', lo: 'Taking things at face value, you can miss the subtext.' },
  'R.tempo':       { hi: 'Deciding on the move, you sometimes act before weighing it.', lo: 'Weighing carefully, you can stall past the open window.' },
  'R.expression':  { hi: 'What you feel shows — including under pressure, when you might not want it to.', lo: 'Holding it in, others struggle to read where you stand.' },
  'R.adaptability':{ hi: 'You bend so readily that plans and consistency can slip.', lo: 'Holding the plan, you can stay rigid when the ground shifts.' },
  'R.risk':        { hi: 'Leaning into the leap, you can jump without a net.', lo: 'Protecting the downside, you can hesitate and miss the upside.' },
  'I.autonomy':    { hi: 'Steering by your own compass can make collaboration feel like friction.', lo: 'Deferring to others, you can lose your own line.' },
  'I.conviction':  { hi: 'Holding firm, you can be slow to update when you are wrong.', lo: 'Holding loosely, you can struggle to commit and stay the course.' },
  'I.distinct':    { hi: 'Wanting to stand apart, you can resist fitting in even when it would help.', lo: 'Wanting to belong, you can mute your own voice.' },
  'I.stability':   { hi: 'A fixed sense of self can resist the reinvention a moment calls for.', lo: 'A shifting self can feel inconsistent to the people around you.' },
  'S.warmth':      { hi: 'Leading with care, you can over-give and under-protect your own boundaries.', lo: 'Keeping distance, you can read as cold and hold people at arm\u2019s length.' },
  'S.gregarious':  { hi: 'Energized by people, solitude can leave you restless.', lo: 'Restored by space, you can withdraw and miss connection.' },
  'S.empathy':     { hi: 'Feeling what others feel, you can absorb it until you are drained.', lo: 'Reading head over heart, you can miss the emotional truth in a room.' },
  'S.harmony':     { hi: 'Smoothing friction, you can dodge the conflict that actually needs to happen.', lo: 'Saying the hard thing, you can bruise more than you mean to.' },
  'M.drive':       { hi: 'Always reaching, you can struggle to feel that anything is ever enough.', lo: 'At ease with enough, you can under-reach what you are capable of.' },
  'M.discipline':  { hi: 'Running on systems, you can seize up when the plan breaks.', lo: 'Running on impulse, your follow-through can wobble.' },
  'M.ambition':    { hi: 'Aiming big, you can overcommit and let scope balloon.', lo: 'Aiming modest, you can sell yourself short.' },
  'M.persistence': { hi: 'Outlasting everything, you can flog a path long after it is dead.', lo: 'Chasing the next spark, you can abandon things right before they pay off.' }
};
function blindspots(facets) {
  return facetKeys().map(function (k) {
    var p = k.split('.'), dim = p[0], fk = p[1], dev = facets[k] - 50, entry = OVERPLAY[k];
    if (!entry) return null;
    var fac = DIMS[dim].facets[fk];
    return { dev: Math.abs(dev), label: (dev >= 0 ? fac.hi[0] : fac.lo[0]), desc: (dev >= 0 ? entry.hi : entry.lo) };
  }).filter(function (it) { return it && it.dev >= 10; })
    .sort(function (a, b) { return b.dev - a.dev; })
    .slice(0, 3)
    .map(function (it) { return { label: it.label, desc: it.desc }; });
}

// ---- Career fields: example directions from the two strongest dimensions ----
var CAREER_FIELDS = {
  P: ['research', 'strategy', 'design', 'writing', 'systems architecture', 'data science'],
  R: ['operations', 'product', 'journalism', 'emergency response', 'trading', 'live performance'],
  I: ['founding a venture', 'independent creative work', 'consulting', 'law', 'investigative work'],
  S: ['teaching', 'counseling', 'people leadership', 'healthcare', 'community building', 'client-facing roles'],
  M: ['building and scaling ventures', 'competitive fields', 'project leadership', 'sales', 'coaching or training']
};
function careerFields(scores) {
  var order = Object.keys(scores).sort(function (a, b) { return scores[b] - scores[a]; });
  var d1 = order[0], d2 = order[1];
  var pool = (CAREER_FIELDS[d1] || []).concat(CAREER_FIELDS[d2] || []), seen = {}, picks = [];
  for (var i = 0; i < pool.length && picks.length < 5; i++) { if (!seen[pool[i]]) { seen[pool[i]] = 1; picks.push(pool[i]); } }
  return { summary: 'Your blend of ' + DIMS[d1].name + ' and ' + DIMS[d2].name + ' tends to find traction in directions like:', examples: picks };
}

// The 40 questions, in the exact order the engine scores them.
function handleQuestions() {
  return { status: 200, body: { count: QUESTIONS.length, questions: QUESTIONS.map(function (q, i) { return { id: i, text: q.t }; }) } };
}

/* ======================  STORAGE (plain JSON file)  ====================== */

// Storage: Supabase (durable) when SUPABASE_URL + SUPABASE_KEY are set,
// otherwise a local JSON file. Everything else calls Store.get / Store.set
// and never needs to know which backend is live. No new dependencies —
// Supabase is reached over its REST API with the built-in fetch.
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_KEY || '';
const USE_SUPABASE = !!(SUPABASE_URL && SUPABASE_KEY);

const STORE_FILE = path.join(__dirname, 'psyche-store.json');
var fileStore = {};
try { fileStore = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')); } catch (e) { fileStore = {}; }
function saveFileStore() {
  try { fs.writeFileSync(STORE_FILE, JSON.stringify(fileStore, null, 2)); }
  catch (e) { console.error('Could not write store:', e.message); }
}
function sbHeaders(extra) {
  return Object.assign({ apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' }, extra || {});
}
var Store = {
  get: function (code) {
    if (USE_SUPABASE) {
      return fetch(SUPABASE_URL + '/rest/v1/readings?select=*&code=eq.' + encodeURIComponent(code), { headers: sbHeaders() })
        .then(function (res) { return res.ok ? res.json() : []; })
        .then(function (rows) {
          if (!rows || !rows[0]) return null;
          var row = rows[0];
          return { code: row.code, createdAt: row.created_at, result: row.result };
        })
        .catch(function () { return null; });
    }
    return Promise.resolve(fileStore[code] || null);
  },
  set: function (entry) {
    if (USE_SUPABASE) {
      return fetch(SUPABASE_URL + '/rest/v1/readings', {
        method: 'POST',
        headers: sbHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify({ code: entry.code, created_at: entry.createdAt, result: entry.result })
      }).then(function (res) { return res.ok; }).catch(function () { return false; });
    }
    fileStore[entry.code] = entry; saveFileStore(); return Promise.resolve(true);
  }
};

var ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function makeCode() { var b = crypto.randomBytes(6), c = ''; for (var i = 0; i < 6; i++) c += ALPHABET[b[i] % ALPHABET.length]; return c; }
function handleShare(answers) {
  var r = analyze(answers);
  if (r.status !== 200) return Promise.resolve(r);
  var code = makeCode();
  var entry = { code: code, createdAt: new Date().toISOString(), result: r.body };
  return Store.set(entry).then(function () { return { status: 200, body: { code: code, result: r.body } }; });
}
function handleResult(code) {
  return Store.get(code).then(function (e) {
    if (!e) return { status: 404, body: { error: 'No result found for that code.' } };
    return { status: 200, body: e };
  });
}
function handleCompatibility(codeA, codeB, nameA, nameB) {
  if (!codeA || !codeB) return Promise.resolve({ status: 400, body: { error: 'Need two codes: codeA and codeB.' } });
  return Promise.all([Store.get(String(codeA).toUpperCase()), Store.get(String(codeB).toUpperCase())]).then(function (arr) {
    var A = arr[0], B = arr[1];
    if (!A) return { status: 404, body: { error: 'No result found for codeA.' } };
    if (!B) return { status: 404, body: { error: 'No result found for codeB.' } };
    nameA = (nameA && String(nameA).trim()) || 'Person A';
    nameB = (nameB && String(nameB).trim()) || 'Person B';
    var c = compatibility(A.result.scores, B.result.scores, nameA, nameB);
    return { status: 200, body: { score: c.score, notes: c.notes,
      between: { a: { code: A.code, name: nameA, archetype: A.result.archetype },
                 b: { code: B.code, name: nameB, archetype: B.result.archetype } } } };
  });
}

// Compatibility between two archetypes (no codes needed) — uses a canonical
// score profile for each archetype: lead dimension high, support moderate.
function archetypeScores(key) {
  if (key === 'PRISM') return { P: 50, R: 50, I: 50, S: 50, M: 50 };
  var base = { P: 42, R: 42, I: 42, S: 42, M: 42 };
  base[key[0]] = 74; base[key[1]] = 60;
  return base;
}
function archetypeName(key) {
  if (key === 'PRISM') return ARCH.PRISM.name;
  var a = ARCH[key[0]] && ARCH[key[0]][key[1]];
  return a ? a.name : null;
}
function handleArchetypeCompat(keyA, keyB) {
  keyA = String(keyA).toUpperCase(); keyB = String(keyB).toUpperCase();
  var nA = archetypeName(keyA), nB = archetypeName(keyB);
  if (!nA) return { status: 404, body: { error: 'Unknown archetype: ' + keyA } };
  if (!nB) return { status: 404, body: { error: 'Unknown archetype: ' + keyB } };
  var c = compatibility(archetypeScores(keyA), archetypeScores(keyB), nA, nB);
  return { status: 200, body: { score: c.score, notes: c.notes,
    between: { a: { key: keyA, archetype: nA }, b: { key: keyB, archetype: nB } } } };
}
function lensKey(result) {
  if (result.archetypeKey && LENS[result.archetypeKey]) return result.archetypeKey;
  if (result.code === 'BALANCED') return 'PRISM';
  return String(result.code || '').replace(/[^A-Z]/g, '');
}
var AREAS = ['work', 'love', 'conflict'];
function handleReading(code, area) {
  return Store.get(code).then(function (e) {
    if (!e) return { status: 404, body: { error: 'No result found for that code.' } };
    var lens = LENS[lensKey(e.result)];
    if (!lens) return { status: 500, body: { error: 'No life-area passages for that archetype.' } };
    if (!area) return { status: 200, body: { code: e.code, archetype: e.result.archetype, areas: lens } };
    area = String(area).toLowerCase();
    if (AREAS.indexOf(area) === -1) return { status: 400, body: { error: 'Unknown area. Try one of: ' + AREAS.join(', ') + '.' } };
    return { status: 200, body: { code: e.code, archetype: e.result.archetype, area: area, passage: lens[area] } };
  });
}

/* ======================  AUTH + RATE LIMIT  ====================== */

const API_KEY = process.env.API_KEY || '';                       // unset => open (local dev)
const RATE_LIMIT = parseInt(process.env.RATE_LIMIT || '60', 10); // requests per window
const RATE_WINDOW = 60 * 1000;                                   // 1 minute
var hits = {};
function rateLimited(ip) {
  var now = Date.now();
  var arr = (hits[ip] || []).filter(function (t) { return now - t < RATE_WINDOW; });
  arr.push(now);
  hits[ip] = arr;
  return arr.length > RATE_LIMIT;
}
function authed(pathname, key) {
  if (pathname === '/' || pathname === '/health' || pathname === '/index.html') return true; // app shell + health always open
  if (pathname === '/manifest.webmanifest' || pathname === '/icon-192.png' || pathname === '/icon-512.png') return true; // PWA assets open
  if (!API_KEY) return true;           // no key configured => open
  return key === API_KEY;
}

/* ======================  THE API  ====================== */

var SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()'
};
var CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; img-src 'self' data:; base-uri 'self'; form-action 'self'";
var MAX_BODY = 64 * 1024; // 64 KB — answers are tiny; anything bigger is abuse
var ICON_512 = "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rl93Ka/q6qqf/OTHNTU1qYe03jPPPJvjP6gjABmbPHlK6gltcv311wwceFzqFemNGnXN8ccPTL2iTZ544l9ST6A1BCBjTz75L6kntEl1dfXdd//vrl27pB6S0sknf/q6665JvaJNli9f8frrc1OvoDUEIGPLl6+YNevV1Cva5Oijj/rbv834qy9t1L1797vv/knun4U88sijqSfQSgKQtwcf/EXqCW01dOj53/jGsNQrEujYseNPf3pnnz69Uw9pk127dj322KTUK2glAcjb1KnT16xZm3pFW91++/dPOeWk1CsOtBtuuG7w4C+mXtFWU6Y8u3HjptQraCUByFtTU/PDD09MvaKtampqJkwYl+kd0Frn/PPP+853RqVeUQYPPvhw6gm0ngBk75FHHt29e3fqFW3Vo8cRDz/8QM+ePVMPORC+8IXP/f3f35F6RRksWPDWvHnzU6+g9QQge/X19VOmPJt6RRn07fvxiRMfrK3tkXpI+zr99EH33z8u62/9/8H48f+UegJtIgBFcM8944pxG97+/T/5xBOP9unTJ/WQ9nL22Wc+9ND9xbgX3vLlK55+ughnHpEJQBEsXrzkuecyvj/of3T00Uc988yTp58+KPWQMuvUqdOoUSPHj7/n4IMPTr2lPP7hH8Y3NzenXkGbCEBB/Pzn96aeUDY9ehwxceJDY8bc2q1bt9RbyqN//09OmvTI6NE3dOpUkFfcmjVrf/nLJ1KvoK0K8nRkwYK3Z858MfWKsunUqdNll13ym9/86pZbRp900omHHNI19aKSderUqba29uyzz7zvvrunTXvmtNNOTb2onMaPn1CArx7Qsa4u7/9D4Q9OOunEp556PPUKim/t2nWf//yXduzYkXoIbeUKoDjeeGNeYT4JoJLddddPHf2LwRVAoRx99FEvvPBc7veWoZItWbJ08OAv+/i3GFwBFMqyZe9PnPhY6hUU2R133OnoXxgCUDR33fWzbdu2p15BMb322htTp05PvYKyEYCiqa+vv/vu4nwllMqxZ8+e738/7r27C0kACmjcuAmLFy9JvYKieeihRxYseCv1CsrJh8DFNGjQaZMm/XPqFRRHfX39F75w5tatW1MPoZxcARTTK6/MfvzxyalXUBy33z7W0b94XAEUVo8eR8ycOe3www9PPYTsvfTSb4YNG5F6BeXnCqCwNmzYeOutf5N6BdlraGi46aabU6+gXQhAkU2Z8syUKc+kXkHexoz54apVH6ReQbsQgIK75ZYxBfjRYFKZPv2FX/7SDaYKSwAKbvPmzTfe+D+L8XMxHGAbN24aPfrW1CtoRwJQfC+++NKECf8n9Qoy09LScsMNo+vr61MPoR0JQAg/+tH/mjPn9dQryMk999z3wgu/Sr2C9uVroFHU1R353HNTamtrUw8hA7NmvTps2Ag3fSs8VwBRrF27buTI672k2ad16zxVohCAQGbNenXs2B+nXkFF271791VXXeet/yAEIJb77pvw6KOTUq+gco0efcucOa+lXsEBIgDh3Hzzbb/+9UupV1CJfvaze9xCKhQBCKepqfmKK65dtOi91EOoLE8//eydd/4k9QoOKAGIqKGhYcSIb69duy71ECrFnDmvf/e7o/3DYDQCENSHH64ePvybmzb9LvUQ0nv33YXf+tblO3fuTD2EA00A4nrvvcUXX3xpQ8O21ENIafnyFRdddMmWLVtSDyEBAQht/vw3L7nk8sbGxtRDSGPdunXDho1Yv3596iGkIQDRvfLK7CuvvHb37t2ph3Cgbdr0u+HDv7Vy5arUQ0hGAOgwY8ZMDYhm06bfXXjhxb4MFpwA0KFDhw7Tp79w5ZXXaEAQmzdvHj58xDvvvJt6CIkJAL83ffqMK67QgOLbvHnzsGEj3nrrndRDSE8A+HfPPz/jssuu9plwgW3YsHHYsBELFrydeggVQQD4T2bMmHnRRZc0NDSkHkL5rV69ZujQYY7+/IEA8F/Nnj3ngguGb9iwMfUQymn58hVDhly4ZMnS1EOoIALAH/HWW+8MGfL1Vas+SD2E8nj33YXnn//1Vat845P/RAD445Yte/+rXx365psLUg+hrV588aUhQ77uv734/wkAf9L69euHDh0+bdrzqYfQeo8+Oumb3/y2G37wRwkAe7Njx47LLx85YcIDqYdQspaWlr/7u7tuuunmpiY/7sgf50fh2S9f+9rQsWNvP+igg1IPYb80NGy7/vobXb2xdwLA/jrhhOPHj7/nox/9SOoh7MPSpcsuu+xqX/hhn7wFxP6aP//Nc8/9H7NmvZp6CHszbdrzX/nKEEd/9ocAUIL6+g3Dho24666fNTd7W7ni7Nq1a8yYH3z721f5Pz72k7eAaI1TTz3l5z+/q3fvj6Yewu8tXbrsmmuuf/tt93ejBK4AaI05c147++y/fOqpp1MPoUNLS8vDD0/88pfPc/SnVK4AaJOzzhp8xx0/6NmzZ+ohQa1ateqv/urml1+elXoIWXIFQJtMm/b8GWecM2nSk6mHhLNnz54HH3x48OAvO/rTaq4AKI/TTjv1hz8cc+yxA1IPCeH11+f+9V//jft60kYCQNlUVVV94xvDbrrpu4cddljqLYW1fv36sWPvfPzxJ1taWlJvIXsCQJkddthhV199+aWXfrNLly6ptxTKli1bxo2bcP/9D2zfviP1FgpCAGgXtbW111038qKLLnT3iLbbtm37Aw88NG7cP27evDn1FgpFAGhHtbW1l1464uKLhx9++OGpt2RpzZq1Dzzw0C9+8c9bt25NvYUCEgDaXZcuXS64YMhFF134qU8dm3pLNubMef2RRyY+9dQzTU1NqbdQWALAgTNw4HEXXnjBV796rguCP2X16jWTJz/12GOPL1v2fuotFJ8AcKBVV1cNGvSZc84566yzBn/kI71Sz6kIS5YsnTp1+nPPTZ8//01f7+GAEQBS6tfvE5/97GcGDTrtlFNODnWj6T179ixb9v7s2a+9+ursV16Z/eGHq1MvIiIBoFJ07959wID+AwZ8sm/fvr161fXqVVdXd2TXrl07d+7cuXPn6uqq1ANLtmvXrsbGxsbGxi1btq5du27NmrVr1qxZuvT9hQsXLV68pLGxMfVAohMA8jB37iu1tbWpV5Tg3nvvGzv2x6lXwN64FxBAUAIAEJQAAAQlAABBCQBAUAIAEJQAAAQlAABBCQBAUAIAEJQAAAQlAABBCQBAUAIAEJQAAAQlAABBCQBAUAIAEJQAAAQlAABBCQBAUAIAEJQAAAQlAABBCQBAUAIAEJQAAAQlAABBCQBAUAIAEJQAAAQlAABBCQBAUAIAEJQAAAQlAABBCQBAUAIAEJQAAAQlAABBCQBAUAIAEJQAAAQlAABBCQBAUAIAEJQAAATVsa6ud+oNACTgCgAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICgBAAgKAEACEoAAIISAICg/h9DLeSSeYFDDgAAAABJRU5ErkJggg==";
var ICON_192 = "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";

function send(res, status, body) {
  res.writeHead(status, Object.assign({ 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }, SEC_HEADERS));
  res.end(JSON.stringify(body));
}
function readJson(req, cb) {
  var raw = '', done = false;
  function finish(err, val) { if (done) return; done = true; cb(err, val); }
  req.on('data', function (c) { raw += c; if (raw.length > MAX_BODY) { finish(new Error('too large')); req.destroy(); } });
  req.on('end', function () { if (!raw) return finish(null, {}); try { finish(null, JSON.parse(raw)); } catch (e) { finish(e); } });
  req.on('error', function () { finish(new Error('read error')); });
}

function sendP(res, p) { p.then(function (r) { send(res, r.status, r.body); }).catch(function () { send(res, 500, { error: 'Server error.' }); }); }

const server = http.createServer(function (req, res) {
  var u;
  try { u = new URL(req.url, 'http://localhost'); } catch (e) { return send(res, 400, { error: 'Bad URL.' }); }
  var pathname = u.pathname;
  var ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  var key = req.headers['x-api-key'] || u.searchParams.get('key') || '';

  // CORS preflight — let browsers call this API from a frontend
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, x-api-key' });
    return res.end();
  }

  if (rateLimited(ip)) return send(res, 429, { error: 'Too many requests — slow down a moment.' });
  if (!authed(pathname, key)) return send(res, 401, { error: 'Missing or invalid API key. Send header x-api-key or ?key=...' });

  if (req.method === 'POST' && pathname === '/analyze') {
    return readJson(req, function (err, b) { if (err) return send(res, 400, { error: 'Body must be valid JSON.' }); var r = analyze(b.answers); send(res, r.status, r.body); });
  }
  if (req.method === 'POST' && pathname === '/share') {
    return readJson(req, function (err, b) { if (err) return send(res, 400, { error: 'Body must be valid JSON.' }); sendP(res, handleShare(b.answers)); });
  }
  if (req.method === 'POST' && pathname === '/compatibility') {
    return readJson(req, function (err, b) { if (err) return send(res, 400, { error: 'Body must be valid JSON.' }); sendP(res, handleCompatibility(b.codeA, b.codeB, b.nameA, b.nameB)); });
  }
  var acm = req.method === 'GET' && pathname.match(/^\/compatibility\/([A-Za-z]+)\/([A-Za-z]+)$/);
  if (acm) { var acr = handleArchetypeCompat(acm[1], acm[2]); return send(res, acr.status, acr.body); }
  if (req.method === 'GET' && pathname === '/questions') { var rq = handleQuestions(); return send(res, rq.status, rq.body); }
  if (req.method === 'GET' && pathname === '/archetypes') return send(res, 200, { count: 21, archetypes: allArchetypes() });
  var am = req.method === 'GET' && pathname.match(/^\/archetypes\/([A-Za-z]+)$/);
  if (am) { var ar = oneArchetype(am[1]); return send(res, ar.status, ar.body); }
  var rm = req.method === 'GET' && pathname.match(/^\/reading\/([A-Za-z0-9]+)(?:\/([A-Za-z]+))?$/);
  if (rm) { return sendP(res, handleReading(rm[1].toUpperCase(), rm[2])); }
  var m = req.method === 'GET' && pathname.match(/^\/result\/([A-Za-z0-9]+)$/);
  if (m) { return sendP(res, handleResult(m[1].toUpperCase())); }
  if (req.method === 'GET' && pathname === '/manifest.webmanifest') {
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/manifest+json' }, SEC_HEADERS));
    return res.end(JSON.stringify({ name: 'Psyche', short_name: 'Psyche', description: 'Refract yourself across five dimensions.', start_url: '/', scope: '/', display: 'standalone', orientation: 'portrait', background_color: '#F7F7F4', theme_color: '#F7F7F4', icons: [ { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' } ] }));
  }
  if (req.method === 'GET' && (pathname === '/icon-192.png' || pathname === '/icon-512.png')) {
    var b64 = pathname === '/icon-512.png' ? ICON_512 : ICON_192;
    res.writeHead(200, Object.assign({ 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' }, SEC_HEADERS));
    return res.end(Buffer.from(b64, 'base64'));
  }
  if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
    res.writeHead(200, Object.assign({ 'Content-Type': 'text/html; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Content-Security-Policy': CSP }, SEC_HEADERS));
    return res.end(APP_HTML);
  }
  if (req.method === 'GET' && pathname === '/health') {
    return send(res, 200, { ok: true, store: USE_SUPABASE ? 'supabase' : 'file', app: '/', endpoints: ['/questions','/analyze','/share','/result/:code','/compatibility','/reading/:code/:area','/archetypes'] });
  }
  send(res, 404, { error: 'Not found.' });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, function () { console.log('Psyche API listening on :' + PORT + (API_KEY ? ' (key required)' : ' (open)') + ' [store: ' + (USE_SUPABASE ? 'Supabase' : 'local file') + ']'); });
