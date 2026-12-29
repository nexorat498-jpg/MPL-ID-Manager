"use strict";
// ============================================================
// GAME.JS — logika musim, draft, seri, playoff, transfer/training/keuangan, lobby, menu,
//           suara (dimatikan sejak Update 7), event handler, save (kunci: mplManagerSave_v1).
// Edit di sini kalau mau ubah LOGIKA manajemen/draft/tampilan layar non-map.
// ============================================================
let S=null,view="dash",viewTeam=null,setup={mode:null},saveOk=true;
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));saveOk=true}catch(e){saveOk=false}}
function load(){try{const d=JSON.parse(localStorage.getItem(KEY));if(d&&d.v===1&&d.teams&&d.schedule)return d}catch(e){}return null}
function startGame(teams,myId,budgetKey,cash){
S={v:1,season:1,myId,budgetKey,cash,day:0,teams,schedule:makeSchedule(teams.map(t=>t.id))};
migrate();view="dash";viewTeam=myId;save();render();
}
/* ===== SIMULASI ===== */
const team=id=>S.teams.find(t=>t.id===id)||FOREIGN.find(t=>t.id===id);
const strength=t=>lineup(t).reduce((s,p)=>s+ovr(p),0)/t.roster.length;
function playSeries(a,b,bo,sa=0,sb=0){
const base=power(a)-power(b),need=Math.ceil(bo/2);
while(sa<need&&sb<need){
const form=(Math.random()-.5)*8; // performa naik-turun tiap game
const pA=1/(1+Math.exp(-(base+form)/5));
Math.random()<pA?sa++:sb++;
}
return [sa,sb];
}
const playBO3=(a,b)=>playSeries(a,b,3);
function simulateDay(){
if(S.day>=S.schedule.length||S.series)return;
const mm=S.schedule[S.day].find(mine);if(mm&&!ready())return;
const derby=!!mm&&derbyPair(mm.a,mm.b);
S.schedule[S.day].forEach(m=>[m.sa,m.sb]=playBO3(m.a,m.b));
if(mm){const A=mm.a===S.myId;afterMySeries(A?mm.b:mm.a,A?mm.sa:mm.sb,A?mm.sb:mm.sa,3,"reg",derby);}
S.day++;afterMatchday();save();render();
}
function standings(){
const r={};
S.teams.forEach(t=>r[t.id]={id:t.id,m:0,w:0,l:0,gw:0,gl:0});
S.schedule.flat().filter(m=>m.sa!==null).forEach(m=>{
const A=r[m.a],B=r[m.b];
A.m++;B.m++;A.gw+=m.sa;A.gl+=m.sb;B.gw+=m.sb;B.gl+=m.sa;
if(m.sa>m.sb){A.w++;B.l++}else{B.w++;A.l++}
});
return Object.values(r).sort((x,y)=>y.w-x.w||(y.gw-y.gl)-(x.gw-x.gl)||y.gw-x.gw||team(x.id).name.localeCompare(team(y.id).name));
}
/* ===== DRAFT (format turnamen 5 ban 5 pick) ===== */
const ORDER=[["ban","blue"],["ban","red"],["ban","blue"],["ban","red"],["ban","blue"],["ban","red"],
["pick","blue"],["pick","red"],["pick","red"],["pick","blue"],["pick","blue"],["pick","red"],
["ban","red"],["ban","blue"],["ban","red"],["ban","blue"],
["pick","red"],["pick","blue"],["pick","blue"],["pick","red"]];
const ALL=ROLES.flatMap(r=>HEROES[r]);
const roleOf=h=>ROLES.find(r=>HEROES[r].includes(h));
const H=h=>{const [pow,phase,dmg,cc,tank,beats]=HINFO[h];return{pow:S?.meta?.pow?.[h]??pow,phase,dmg,cc,tank,beats}};
const other=c=>c==="blue"?"red":"blue";
const newDraft=()=>({step:0,bans:{blue:[],red:[]},picks:{blue:[],red:[]}});
const used=d=>[...d.bans.blue,...d.bans.red,...d.picks.blue,...d.picks.red];
const openRoles=(d,c)=>ROLES.filter(r=>!d.picks[c].some(h=>roleOf(h)===r));
function legal(d,h){
if(d.step>=ORDER.length||used(d).includes(h))return false;
const [type,c]=ORDER[d.step],r=roleOf(h);
if(type==="pick")return openRoles(d,c).includes(r);
return HEROES[r].filter(x=>!used(d).includes(x)).length>2; // sisakan 2 hero per role
}
const pById=(t,r)=>lineup(t).find(p=>p.role===r);
function aiChoice(d,teams){
const [type,c]=ORDER[d.step],me=teams[c],foe=teams[other(c)],mine=d.picks[c],theirs=d.picks[other(c)];
let best=null,bv=-1e9;
ALL.filter(h=>legal(d,h)).forEach(h=>{
const i=H(h),r=roleOf(h);let v=i.pow+Math.random()*7;
if(type==="ban"){
if(openRoles(d,other(c)).includes(r)){if(pById(foe,r).heroes.includes(h))v+=5;}else v-=20;
v+=mine.filter(x=>i.beats.includes(x)).length*4;
}else{
if(pById(me,r).heroes.includes(h))v+=6;
v+=theirs.filter(x=>i.beats.includes(x)).length*4-theirs.filter(x=>H(x).beats.includes(h)).length*4;
if(i.dmg==="M"&&!mine.some(x=>H(x).dmg==="M"))v+=3;
if(mine.reduce((a,x)=>a+H(x).tank,0)<4)v+=i.tank*1.2;
if(mine.reduce((a,x)=>a+H(x).cc,0)<5)v+=i.cc;
}
if(v>bv){bv=v;best=h;}
});
return best;
}
function applyDraft(d,h){const [type,c]=ORDER[d.step];(type==="ban"?d.bans:d.picks)[c].push(h);d.step++;}
/* Nilai draft: dipakai untuk analisis dan ikut menentukan hasil game */
function evalDraft(d,c,t){
const picks=d.picks[c],foe=d.picks[other(c)],n=picks.length||1;
const meta=picks.reduce((a,h)=>a+H(h).pow-83,0)/n*.6;
const mastery=picks.filter(h=>pById(t,roleOf(h)).heroes.includes(h));
const counters=[];picks.forEach(h=>foe.forEach(x=>{if(H(h).beats.includes(x))counters.push(`${h} > ${x}`)}));
const sum=k=>picks.reduce((a,h)=>a+H(h)[k],0),magic=picks.filter(h=>H(h).dmg==="M").length;
const phase={E:0,M:0,L:0};picks.forEach(h=>phase[H(h).phase]++);
const good=[],bad=[];let comp=0;
if(picks.length===5){
if(magic>=1&&magic<=3){comp+=1;good.push("Damage fisik dan magic seimbang")}else{comp-=2;bad.push(magic?"Terlalu banyak damage magic":"Tidak ada damage magic, mudah ditangkal item")}
if(sum("tank")>=5){comp+=1;good.push("Frontline kokoh")}else if(sum("tank")<=3){comp-=1.5;bad.push("Frontline tipis")}
if(sum("cc")>=7){comp+=1;good.push("Crowd control kuat untuk teamfight")}else if(sum("cc")<=4){comp-=1.5;bad.push("Crowd control minim")}
}
const strong=picks.filter(h=>H(h).pow>=86),weak=picks.filter(h=>H(h).pow<80);
if(strong.length)good.push("Meta tier S: "+strong.join(", "));
if(weak.length)bad.push("Di luar meta (tier C): "+weak.join(", "));
if(mastery.length)good.push("Hero andalan: "+mastery.join(", "));
if(counters.length)good.push("Counter: "+counters.join(", "));
return{score:meta+mastery.length*.9+counters.length*.7+comp,phase,good,bad};
}
/* ===== SERI BO3 / BO5 / BO7 ===== */
let timer=null,speed=1,filter="Semua",paused=false,draftPaused=false;
const need=x=>Math.ceil(x.bo/2);
const sideTeam=(x,c)=>x.gameNo%2===(c==="blue"?1:0)?x.a:x.b; // ganti side tiap game
const myColor=x=>sideTeam(x,"blue")===S.myId?"blue":"red";
const sideTeams=x=>({blue:team(sideTeam(x,"blue")),red:team(sideTeam(x,"red")),derby:x.derby});
function startSeries(kind,key,a,b,bo,auto){
S.series={kind,key,a,b,bo,derby:derbyPair(a,b),sa:0,sb:0,gameNo:1,phase:"draft",draft:newDraft(),live:null,auto:!!auto,aiLog:[],aiSay:"",tactic:null};
view="match";filter="Semua";paused=false;draftPaused=false;save();render();
}
function draftStep(h){
const x=S.series;if(!x||x.phase!=="draft"||!legal(x.draft,h))return;
const [type,c]=ORDER[x.draft.step];
if(x.auto){const reason=aiReason(x.draft,sideTeams(x),h);x.aiSay=`AI Coach ${sideTeams(x)[c].tag}: ${reason}`;(x.aiLog=x.aiLog||[]).push(x.aiSay);}
applyDraft(x.draft,h);
sfx(type==="ban"?"ban":"pick");
const left=ORDER.length-x.draft.step;if(left>0&&left<=3)sfx("count");
if(x.draft.step===ORDER.length){x.phase="analysis";x.chance=winChance(x.draft,sideTeams(x));
if(x.auto){const t=sideTeams(x);x.tactic={blue:pickTactic(x.draft,t,"blue"),red:pickTactic(x.draft,t,"red")};}}
if(x.draft.step<ORDER.length){const [t,c]=ORDER[x.draft.step];if(t==="pick"&&c===myColor(x))filter="Semua";}
save();rerender();
}
/* Pertandingan TIDAK lagi di-random di awal: map yang mensimulasikan, event lahir dari map */
function startLive(){
const x=S.series;if(!x||x.phase!=="analysis")return;
const teams=sideTeams(x),lock=lockOf(x.draft,teams);
if(x.tactic)lock.tactic=x.tactic;
x.live={seed:(Math.random()*2147483647)|0,t:0,lock,result:null};
x.phase="live";paused=false;mapSim=null;sfx("start");save();render();
}
function finishGame(){
const x=S.series;if(!x||x.phase!=="live")return;
const sim=(mapSim&&mapSim.seed===x.live.seed)?mapSim:restoreSim(x);
const wasOver=sim.over;
if(!sim.over)runHeadless(sim,STEP,HARDMIN);
mapSim=sim;
x.live.t=sim.t;x.live.result=resultOf(sim);
sideTeam(x,sim.winner)===x.a?x.sa++:x.sb++;
x.phase=(x.sa>=need(x)||x.sb>=need(x))?"done":"result";
paused=false;if(!wasOver)sfx(sim.winner===myColor(x)?"victory":"defeat");save();render();
}
function nextGame(){const x=S.series;x.gameNo++;x.phase="draft";x.draft=newDraft();x.live=null;x.aiLog=[];x.aiSay="";x.tactic=null;filter="Semua";paused=false;draftPaused=false;mapSim=null;save();render();}
function quickSeries(){
const x=S.series;if(x.phase==="live")finishGame();
if(x.phase!=="done"){[x.sa,x.sb]=playSeries(x.a,x.b,x.bo,x.sa,x.sb);x.phase="done";x.live=null;mapSim=null;}
save();render();
}
function closeSeries(){
const x=S.series;
if(x.kind==="intl")intlResult(x.key,x.sa,x.sb);
else if(x.kind==="reg"){
const A=x.a===S.myId;afterMySeries(A?x.b:x.a,A?x.sa:x.sb,A?x.sb:x.sa,3,"reg",x.derby);
S.schedule[S.day].forEach(m=>{if(mine(m)){m.sa=x.sa;m.sb=x.sb}else[m.sa,m.sb]=playBO3(m.a,m.b)});
S.day++;afterMatchday();
}else setPlayoff(x.key,x.sa,x.sb);
S.series=null;mapSim=null;view="dash";save();render();
}
/* ===== PLAYOFF TOP 6 ===== */
/* Sumber peserta: angka = seed, "W:"/"L:" = pemenang/kalah match lain */
const PO=[
["r1a","Round 1 · 3 vs 6",5,2,5],["r1b","Round 1 · 4 vs 5",5,3,4],
["ub1","Upper Semifinal 1",5,0,"W:r1b"],["ub2","Upper Semifinal 2",5,1,"W:r1a"],
["lbs","Lower Semifinal",5,"L:ub1","L:ub2"],["ubf","Upper Final",5,"W:ub1","W:ub2"],
["lbf","Lower Final",5,"L:ubf","W:lbs"],["gf","Grand Final",7,"W:ubf","W:lbf"]
];
function who4(src){
if(typeof src==="number")return S.po.seeds[src];
const [t,k]=src.split(":"),r=S.po.res[k];if(!r)return null;
const def=PO.find(x=>x[0]===k),a=who4(def[3]),b=who4(def[4]);
return (r[0]>r[1])===(t==="W")?a:b;
}
const poNext=()=>PO.find(x=>!S.po.res[x[0]]);
const champion=()=>S.po&&S.po.res.gf?who4("W:gf"):null;
function setPlayoff(k,sa,sb){
const def=PO.find(x=>x[0]===k),a=who4(def[3]),b=who4(def[4]),derby=derbyPair(a,b);
S.po.res[k]=[sa,sb];S.po.last=k;
if(a===S.myId||b===S.myId){const A=a===S.myId;afterMySeries(A?b:a,A?sa:sb,A?sb:sa,def[2],"po",derby);}
if(k==="gf"){recordSeason();championBonus();}
}
function startPlayoff(){S.po={seeds:standings().slice(0,6).map(r=>r.id),res:{},last:null};view="dash";save();render();}
function simPO(){const n=poNext();if(!n||S.series)return;if([who4(n[3]),who4(n[4])].includes(S.myId)&&!ready())return;setPlayoff(n[0],...playSeries(who4(n[3]),who4(n[4]),n[2]));save();rerender();}
function alive(id){
if(!S.po.seeds.includes(id))return false;
let losses=0;
for(const [k,,,a,b] of PO){const r=S.po.res[k];if(!r)continue;const l=r[0]>r[1]?who4(b):who4(a);if(l===id){if(k.startsWith("r1")||k.startsWith("lb")||k==="gf")return false;losses++;}}
return losses<2;
}
function poCard(def){
const [k,label,bo,a,b]=def,r=S.po.res[k],A=who4(a),B=who4(b);
const nm=(id,src)=>id?`${badge(team(id),1)}<span>${esc(team(id).tag)}</span>`:`<span class="muted">${typeof src==="string"?(src[0]==="W"?"Pemenang ":"Kalah ")+PO.find(x=>x[0]===src.slice(2))[1]:""}</span>`;
const me=A===S.myId||B===S.myId,nx=poNext();
return `<div class="card" ${nx&&nx[0]===k?'style="border-color:var(--red)"':""}><div class="muted">${label} · BO${bo}</div><div class="match ${me?"me":""}"><div class="t">${nm(A,a)}</div><div class="score">${r?r[0]+" - "+r[1]:"vs"}${A&&B&&derbyPair(A,B)?"<br>"+DTAG:""}</div><div class="t b">${nm(B,b)}</div></div></div>`;
}
function viewPlayoff(){
if(!S.po)return head("Playoff Top 6")+`<div class="body"><div class="card">Bracket muncul setelah Regular Season selesai. Peringkat 1-2 langsung ke Upper Semifinal, peringkat 3-6 mulai dari Round 1 (kalah langsung gugur).</div></div>`;
const c=champion(),g=(t,ids)=>`<div><h2>${t}</h2>${PO.filter(x=>ids.includes(x[0])).map(poCard).join("")}</div>`;
return head("Playoff Top 6")+`<div class="body" data-scroll="po">`+intlView()+(c?`<div class="card" style="text-align:center;border-color:var(--gold)">🏆 <b style="font-size:16px">${esc(team(c).name)}</b> <span class="muted">Juara MPL ID Musim ${S.season}</span></div>`:"")+
`<div class="muted">Seed: ${S.po.seeds.map((id,i)=>`${i+1}. ${esc(team(id).tag)}`).join(" · ")}</div><div class="bracket">${g("Round 1",["r1a","r1b"])}${g("Upper Bracket",["ub1","ub2","ubf"])}${g("Lower Bracket",["lbs","lbf"])}${g("Grand Final",["gf"])}</div></div>`;
}
/* ===== LAYAR PERTANDINGAN ===== */
let showInfo=false;
function seriesHead(x){
const quick=x.phase==="draft"&&x.draft.picks.blue.length+x.draft.picks.red.length?`<button data-act="info">${showInfo?"Hero":"Analisis"}</button>`:"";
return `<div class="head"><button class="backlobby" data-nav="dash" title="Kembali ke lobby">← Lobby</button>${badge(team(x.a),1)}<b>${esc(team(x.a).tag)}</b><span class="score">${x.sa} - ${x.sb}</span><b>${esc(team(x.b).tag)}</b>${badge(team(x.b),1)}<div class="grow muted">${x.auto?"🤖 AUTO AI · ":""}${x.derby?DTAG+" ":""}${x.kind==="po"?PO.find(p=>p[0]===x.key)[1]:x.kind==="intl"?S.intl.list[x.key].label:dayLabel(S.day)} · BO${x.bo} · Game ${x.gameNo}</div>${quick}${ratioPick("Auto","16:9","9:16")}</div>`;
}
function sidePanel(x,c){
const d=x.draft,t=sideTeams(x),turn=d.step<ORDER.length?ORDER[d.step]:null;
return `<div class="side ${c} ${turn&&turn[1]===c?"turn":""}"><div class="row" style="gap:5px">${badge(t[c],1)}<b class="grow">${esc(t[c].tag)}${c===myColor(x)?" (kamu)":""}</b><span class="muted">${c==="blue"?"BLUE SIDE":"RED SIDE"}</span></div>
<div class="bans">${[0,1,2,3,4].map(i=>`<div class="ban ${d.bans[c][i]?"on":""}" title="${d.bans[c][i]||""}">${d.bans[c][i]||"·"}</div>`).join("")}</div>
<div class="slots">${ROLES.map(r=>{const h=d.picks[c].find(v=>roleOf(v)===r);return `<div class="slot rolecolor-${r}"><small>${r} · ${esc(pById(t[c],r).name)}</small>${h?`<b>${h}</b>`:"-"}</div>`}).join("")}</div></div>`;
}
function analysisCard(x){
const t=sideTeams(x);
return ["blue","red"].map(c=>{const e=evalDraft(x.draft,c,t[c]);return `<div class="card"><b>${esc(t[c].tag)}</b> · Nilai draft <b style="color:var(--gold)">${e.score>=0?"+":""}${e.score.toFixed(1)}</b>
<div class="muted">Puncak hero: Early ${e.phase.E} · Mid ${e.phase.M} · Late ${e.phase.L}</div>${e.good.map(v=>`<div class="win">✔ ${v}</div>`).join("")}${e.bad.map(v=>`<div class="lose">✖ ${v}</div>`).join("")}</div>`}).join("");
}
function draftView(x){
const d=x.draft,[type,c]=ORDER[Math.min(d.step,ORDER.length-1)],t=sideTeams(x),me=myColor(x),my=c===me&&!x.auto&&d.step<ORDER.length;
const list=ALL.filter(h=>filter==="Semua"||roleOf(h)===filter);
const info=showInfo&&d.picks.blue.length+d.picks.red.length;
const left=Math.max(0,ORDER.length-d.step);
/* UPDATE 5: timer draft = hitung mundur detik nyata, besar & menyala di tengah; habis → auto pilih terbaik */
const tleft=draftKey===x.gameNo+":"+d.step?Math.max(0,Math.ceil(draftLeft)):draftTurnSec(x);
return `<div class="draft">
<div class="draft-top">
<div class="grow"><div class="draft-turn" style="color:${my?"var(--gold)":"var(--muted)"}">${my?`⚔️ GILIRAN KAMU — ${type==="ban"?"BAN HERO 🚫":"PICK HERO ✅"}`:`⏳ ${esc(t[c].tag)} ${type==="ban"?"memilih BAN":"memilih PICK"}...`}</div>
<div class="muted">${d.step>=ORDER.length?"DRAFT SELESAI":`${type==="ban"?"FASE BAN":"FASE PICK"} ${d.step+1}/20`} · ★ = hero andalan ${type==="ban"?"lawan":"pemainmu"}</div>${x.autoPick&&x.autoPick.step===d.step-1&&!x.auto?`<div style="color:var(--gold);font-size:11px;font-weight:800;margin-top:2px">⏰ Waktu habis! AI Coach otomatis ${x.autoPick.type==="ban"?"BAN":"PICK"} <b>${x.autoPick.hero}</b> untuk kamu.</div>`:""}</div>
<div class="draft-timer big ${my?"mine":""} ${tleft<=5?"low":""}" id="dtimer" title="Hitung mundur waktu draft. Kalau habis, hero/ban terbaik dipilih otomatis."><b id="dtnum">${tleft}</b><span>DETIK</span></div>
<div class="grow tr"><div class="muted">Langkah <b style="color:var(--text)">${d.step}</b>/20<br>sisa <b style="color:var(--text)">${left}</b> langkah</div></div>
</div>
${sidePanel(x,me)}
<div class="pool">${x.auto?`<div class="aireason">🧠 ${esc(x.aiSay||"AI Coach menyusun draft...")}</div>
<div class="aictl"><button data-act="dpause" class="${draftPaused?"on":""}">${draftPaused?"▶ Lanjut":"⏸ Pause"}</button>${[1,2,4].map(v=>`<button class="${speed===v?"on":""}" data-speed="${v}">${v}x</button>`).join("")}<button data-act="takeover">🖐 Ambil Alih</button></div>`:""}
${info?`<div class="body" data-scroll="dinfo">${analysisCard(x)}</div>`:`<div class="filters">${["Semua",...ROLES].map(r=>`<button class="${r===filter?"on":""}" data-filter="${r}">${r}</button>`).join("")}</div>
<div class="body" data-scroll="heroes"><div class="heroes">${list.map(h=>{const r=roleOf(h),i=H(h),star=pById(t[type==="ban"?other(me):me],r).heroes.includes(h);const ban=d.bans.blue.includes(h)||d.bans.red.includes(h);const pick=!ban&&used(d).includes(h);return `<button class="rolecolor-${r} ${star?"star":""} ${ban?"banned":""} ${pick?"picked":""}" data-hero="${h}" ${my&&legal(d,h)?"":"disabled"}><b>${star?"★ ":""}${h}</b><small>${r} · Tier ${TIERS[tierOf(i.pow)]} · ${{E:"Early",M:"Mid",L:"Late"}[i.phase]}</small></button>`}).join("")}</div></div>`}</div>
${sidePanel(x,other(me))}</div>`;
}
function liveView(x){
const t=sideTeams(x),over=x.phase!=="live";
let end="";
if(over){const r=liveResult(x),w=t[r.winner];end=`<div class="card endcard" style="text-align:center;border-color:var(--gold)"><b style="font-size:15px">${esc(w.name)} menang game ${x.gameNo}!</b><div class="muted">Menit ${r.minute} · MVP: ${mvp(x)}</div>${finalStatsHTML(x)}<button class="primary" style="margin-top:5px" data-act="${x.phase==="done"?"close":"next"}">${x.phase==="done"?"Selesaikan seri":"Draft game "+(x.gameNo+1)}</button></div>`;}
return `<div class="body cols livewrap ${over?"over":""}" data-scroll="live">
<div class="col mapcol"><canvas id="mapcv"></canvas>${over?"":`<div class="mapbtns"><button data-act="pause" class="${paused?"on":""}" aria-label="Jeda">${paused?"▶":"⏸"}</button>${[1,2,4].map(v=>`<button class="${speed===v?"on":""}" data-speed="${v}">${v}x</button>`).join("")}<button data-act="skip" title="Loncat ke hasil (pilihanmu)">⏭ Skip Hasil</button></div>`}</div>
<div class="col sidecol" data-scroll="l2">${end}<div class="card" id="mapscore"></div><div class="card killfeed" id="mapfeed"><h2>⚔️ Kill Feed</h2><div class="muted">Belum ada kill.</div></div><div class="card log" id="maplog"><h2>🎙️ Komentator</h2><div id="maploglist"></div></div></div></div>`;
}
function finalStatsHTML(x){
const r=liveResult(x),rows=r.players.slice().sort((a,b)=>b.k-a.k||a.d-b.d);
if(!rows.length)return"";
return `<div class="es-stat" style="margin-top:6px;text-align:left"><h2>Statistik akhir</h2><table><tr><th class="l">Pemain</th><th>Hero</th><th>K</th><th>D</th><th>A</th></tr>${rows.map(p=>`<tr><td class="l"><b style="color:${p.c==="blue"?"#3b82f6":"var(--red)"}">${esc(p.name)}</b> <span class="muted">${p.role}</span></td><td class="muted">${p.hero}</td><td class="win">${p.k}</td><td class="lose">${p.d}</td><td>${p.a}</td></tr>`).join("")}</table></div>`;
}
function viewMatch(){
const x=S.series;if(!x){view="dash";return viewDash();}
let body;
if(x.phase==="draft")body=draftView(x);
else if(x.phase==="analysis"){const t=sideTeams(x),me=myColor(x);body=`<div class="body cols" data-scroll="an"><div class="col" data-scroll="a1"><div class="card">Prediksi menang<div style="font-size:15px;text-align:center"><b>${esc(t.blue.tag)} ${x.chance}%</b> · <b>${100-x.chance}% ${esc(t.red.tag)}</b></div><div class="goldbar"><i style="width:${x.chance}%"></i></div></div>${x.tactic?`<div class="card"><b>🧠 Taktik AI</b>${["blue","red"].map(c=>`<div class="muted" style="margin-top:3px"><b style="color:${sideCol(c)}">${esc(t[c].tag)}</b>: ${TACTICS[x.tactic[c]].name}</div>`).join("")}<div class="muted" style="margin-top:3px">Taktik memengaruhi rotasi & objektif di map.</div></div>`:""}<button class="primary" data-act="live">▶ Mulai pertandingan</button>${x.auto?'<div class="muted" style="margin-top:4px">🤖 Auto AI: pertandingan dimulai otomatis, kamu menonton.</div>':""}<div style="height:6px"></div>${sidePanel(x,me)}<div style="height:6px"></div>${sidePanel(x,other(me))}</div><div class="col wide" data-scroll="a2"><h2>Analisis draft</h2>${analysisCard(x)}</div></div>`;}
else if(x.live)body=liveView(x);
else{const w=team(x.sa>x.sb?x.a:x.b);body=`<div class="card" style="text-align:center"><b style="font-size:16px">${esc(w.name)} memenangkan seri ${Math.max(x.sa,x.sb)}-${Math.min(x.sa,x.sb)}</b><button class="primary" style="margin-top:6px" data-act="close">Selesaikan seri</button></div>`;}
return seriesHead(x)+body;
}
/* ===== UPDATE 5: TIMER DRAFT — hitung mundur detik nyata, habis → otomatis pilih hero/ban terbaik ===== */
const DRAFT_SEC_ME=30,DRAFT_SEC_AI=10;   // detik untuk giliran kamu / giliran AI (mode manual)
let draftLeft=0,draftTimer=null,draftKey="",draftLastN=-1;
function draftTurnSec(x){const step=ORDER[x.draft.step];if(!step)return DRAFT_SEC_AI;if(x.auto)return 5;return step[1]===myColor(x)?DRAFT_SEC_ME:DRAFT_SEC_AI;}
function draftTimerStart(){
clearTimeout(draftTimer);draftTimer=null;
const x=S&&S.series;if(!x||x.phase!=="draft"||view!=="match")return;
const key=x.gameNo+":"+x.draft.step;
if(draftKey!==key){draftKey=key;draftLeft=draftTurnSec(x);draftLastN=-1;}
draftTimerTick();
}
function draftTimerTick(){
clearTimeout(draftTimer);
const x=S&&S.series;
if(!x||x.phase!=="draft"||view!=="match"||x.draft.step>=ORDER.length){draftTimer=null;return;}
if(!draftPaused){
draftLeft=Math.max(0,draftLeft-.1);
const n=Math.ceil(draftLeft),num=$("#dtnum"),box=$("#dtimer");
if(n!==draftLastN){draftLastN=n;if(num)num.textContent=n;if(box)box.classList.toggle("low",n<=5);if(n>0&&n<=5)sfx("count");}
if(draftLeft<=0){autoDraft();return;}
}
draftTimer=setTimeout(draftTimerTick,100);
}
/* Waktu habis: pilih hero/ban terbaik (keputusan AI Coach) */
function autoDraft(){
draftTimer=null;
const x=S&&S.series;if(!x||x.phase!=="draft"||x.draft.step>=ORDER.length)return;
const h=aiChoice(x.draft,sideTeams(x));if(!h)return;
if(!x.auto){const [tp]=ORDER[x.draft.step];x.autoPick={step:x.draft.step,type:tp,hero:h};}
draftStep(h);
}
/* Jalankan giliran AI / jam pertandingan */
function schedule(){
clearTimeout(timer);
const x=S&&S.series;
/* UPDATE 5: timer draft detik nyata */
clearTimeout(draftTimer);draftTimer=null;
if(!x||view!=="match")return;
if(x.phase==="draft"){draftTimerStart();
if((x.auto||ORDER[x.draft.step][1]!==myColor(x))&&!draftPaused)
timer=setTimeout(()=>draftStep(aiChoice(x.draft,sideTeams(x))),x.auto?1300/speed:650); // UPDATE 5: AI coach berpikir 1,3 detik agar hitung mundur terlihat
}else if(x.phase==="analysis"&&x.auto)timer=setTimeout(startLive,2600/speed);
else if(x.phase==="result"&&x.auto)timer=setTimeout(nextGame,3400/speed);
if(x.live)startMapLoop();
}
/* ===== TAHAP 3: TRANSFER, KONTRAK, KEUANGAN, TRAINING, AKADEMI, FASILITAS, JERSEY ===== */
const STATS=[["mek","Mekanik"],["mak","Makro"],["tf","Teamfight"],["men","Mental"]];
const FAC={gh:["🏠","Gaming House","+7% peluang naik stat tiap level"],an:["📊","Analyst Room","+0,5 kekuatan bertanding tiap level"],gym:["🏋️","Gym","+0,3 kekuatan dan training Mental lebih efektif"],media:["🎥","Media Room","+10% uang sponsor dan bonus menang tiap level"]};
const FAC_COST=[400,900,1800];
const SPONSORS=[
{id:"kopi",name:"KopiNusa",weekly:170,bonus:400,goal:"Menang minimal 6 match di Regular Season"},
{id:"volta",name:"VoltaGear",weekly:130,bonus:1500,goal:"Finis 6 besar (lolos playoff)"},
{id:"awan",name:"Awan Seluler",weekly:90,bonus:4000,goal:"Juara MPL"}
];
const salaryFor=p=>Math.max(5,Math.round(price(p)*.025/5)*5);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const offseason=()=>!!champion();
const ctShow=p=>offseason()?p.ct-1:p.ct; // season tersisa
const newCt=n=>offseason()?n+1:n;
const ctText=p=>ctShow(p)>0?ctShow(p)+" season":"Habis";
const myTeam=()=>team(S.myId);
const squad=()=>[...myTeam().roster,...S.bench];
const salaryTotal=()=>squad().reduce((a,p)=>a+p.sal,0);
const news=t=>{S.news.unshift(`M${S.season} · ${t}`);S.news.length=Math.min(S.news.length,25)};
function stamp(p,ct){
if(!p.uid)p.uid=S.nextId++;
if(!p.sal)p.sal=salaryFor(p);
if(p.age===undefined)p.age=18+hash(p.name)%9;
if(p.ct===undefined)p.ct=ct||1+(hash(p.name)%2);
return p;
}
function newYouth(role){
const first=["Aksa","Raka","Dimas","Fajar","Gilang","Rizky","Bayu","Arya","Naufal","Farel","Iqbal","Yoga"],last=["Kecil","Muda","XD","MDL","Jr","Zero","Nova"];
let name;const taken=new Set([...S.teams.flatMap(t=>t.roster),...S.bench,...S.fa,...S.academy].map(p=>p.name));
do{name=rnd(first)+" "+rnd(last)+(taken.size>150?" "+S.nextId:"")}while(taken.has(name));
const p=stamp(fromOvr(name,role,55+(Math.random()*13|0),"Akademi"),2);
p.pot=72+(Math.random()*21|0);p.age=18+(Math.random()*2|0);return p;
}
const rnd=a=>a[Math.random()*a.length|0];
/* Lengkapi data save lama / game baru */
function migrate3(){
S.nextId=S.nextId||1;
S.teams.forEach(t=>t.roster.forEach(p=>stamp(p)));
if(S.eco)return;
S.eco=true;
if(!S.budgetKey)S.cash=5000;
S.bench=[];S.academy=[];S.fa=[];
const names=new Set(S.teams.flatMap(t=>t.roster).map(p=>p.name));
TEAMS.forEach(t=>t.sub.forEach(s=>{if(!names.has(s[1]))S.fa.push(stamp(fromOvr(s[1],ROLES[s[0]],s[2],"Free agent")))}));
ROOKIES.forEach((l,i)=>l.forEach(r=>{if(!names.has(r[0]))S.fa.push(stamp(fromOvr(r[0],ROLES[i],r[1],"Free agent")))}));
ROLES.forEach(r=>S.academy.push(newYouth(r)));
S.fac={gh:0,an:0,gym:0,media:0};S.train=["mek","tf"];S.sponsor=null;S.reports=[];S.news=[];S.neg={};
const me=myTeam();
S.jersey={style:"polos",c1:me.color,c2:"#111111"};
}
const bonusPower=id=>S&&S.eco&&id===S.myId?S.fac.an*.5+S.fac.gym*.3+(S.v4?(S.morale-70)/20+(S.chem-70)/25+(S.stamina-75)/30+S.pressure:0):0;
const power=id=>strength(team(id))+bonusPower(id);
/* ---------- Siklus mingguan ---------- */
function afterMatchday(){
if(S.day%2===0)weekly();
if(S.day===6||S.day===14)doPatch();
if(S.day===S.schedule.length)seasonBonus();
}
function weekly(){
const inc=[],out=[],notes=[],mult=1+S.fac.media*.1;
const sp=SPONSORS.find(x=>x.id===S.sponsor);
if(sp)inc.push(["Sponsor "+sp.name,Math.round(sp.weekly*mult)]);
const wins=S.schedule.slice(S.day-2,S.day).flat().filter(m=>mine(m)&&(m.a===S.myId)===(m.sa>m.sb)).length;
if(wins)inc.push([`Bonus ${wins} kemenangan`,Math.round(wins*80*mult)]);
inc.push(["Tiket & merchandise",Math.round((40+Math.min(600,S.fans/20000))*mult)]);
out.push(["Gaji "+squad().length+" pemain",salaryTotal()]);
const up=Object.values(S.fac).reduce((a,b)=>a+b,0)*10;if(up)out.push(["Perawatan fasilitas",up]);
S.cash+=inc.reduce((a,x)=>a+x[1],0)-out.reduce((a,x)=>a+x[1],0);
/* training 2 fokus */
squad().forEach(p=>S.train.forEach(k=>{
const chance=.18+S.fac.gh*.07+(k==="men"?S.fac.gym*.08:0)-(ovr(p)>=90?.1:0);
if(p[k]<99&&Math.random()<chance){p[k]++;notes.push(`${p.name} +1 ${STATS.find(s=>s[0]===k)[1]}`)}
}));
S.academy.forEach(p=>{if(ovr(p)<p.pot&&Math.random()<.55+S.fac.gh*.1){const k=rnd(STATS)[0];p[k]=Math.min(99,p[k]+2)}});
S.neg={};
weekExtras();
S.reports.unshift({season:S.season,week:S.day/2,inc,out,notes,cash:S.cash});S.reports.length=Math.min(S.reports.length,12);
if(S.cash<0)news("⚠️ Kas minus! Jual pemain atau cari sponsor.");
}
function seasonBonus(){
const tbl=standings(),rank=tbl.findIndex(x=>x.id===S.myId),row=tbl[rank];
if((S.sponsor==="kopi"&&row.w>=6)||(S.sponsor==="volta"&&rank<6)){const sp=SPONSORS.find(x=>x.id===S.sponsor);S.cash+=sp.bonus;news(`💰 Target ${sp.name} tercapai, bonus ${rupiah(sp.bonus)}`);}
}
function championBonus(){
const c=champion();news(`🏆 ${team(c).name} juara MPL ID!`);
if(c===S.myId){S.cash+=3000;news("💰 Hadiah juara "+rupiah(3000));
if(S.sponsor==="awan"){S.cash+=4000;news("💰 Bonus juara Awan Seluler "+rupiah(4000));}}
}
/* ---------- Pergerakan pemain ---------- */
function bestReplacement(role){
let p=S.academy.find(x=>x.role===role);
if(p){S.academy[S.academy.indexOf(p)]=newYouth(role);return p;}
return newYouth(role);
}
function fillMine(i){ // isi starter kosong dari cadangan, lalu akademi
const role=ROLES[i],c=S.bench.filter(p=>p.role===role).sort((a,b)=>ovr(b)-ovr(a))[0];
if(c){S.bench.splice(S.bench.indexOf(c),1);return c;}
const p=bestReplacement(role);p.from=myTeam().name;news(`${p.name} (akademi) naik mengisi ${role}`);return p;
}
function fillAI(t,i){
const role=ROLES[i],pool=S.fa.filter(p=>p.role===role).sort((a,b)=>ovr(b)-ovr(a));
const p=pool[1]||pool[0]||newYouth(role);
if(S.fa.includes(p))S.fa.splice(S.fa.indexOf(p),1);
p.from=t.name;p.ct=newCt(1+(Math.random()<.5));return p;
}
function findPlayer(uid){
uid=+uid;let p;
for(const t of S.teams){p=t.roster.find(x=>x.uid===uid);if(p)return{p,where:t.id===S.myId?"main":"ai",t};}
if(p=S.bench.find(x=>x.uid===uid))return{p,where:"bench"};
if(p=S.fa.find(x=>x.uid===uid))return{p,where:"fa"};
if(p=S.academy.find(x=>x.uid===uid))return{p,where:"academy"};
return null;
}
const feeFor=(p,where)=>where==="fa"?Math.round(price(p)*.3):ctShow(p)<=0?0:Math.round(price(p)*1.25);
function canSign(){return !S.series&&S.bench.length<6}
function sign(uid,fee,sal,years){
const f=findPlayer(uid);if(!f||(f.where!=="ai"&&f.where!=="fa")||!canSign()||fee>S.cash)return false;
const p=f.p,i=ROLES.indexOf(p.role),me=myTeam(),old=me.roster[i];
if(f.where==="ai")f.t.roster[i]=fillAI(f.t,i);else S.fa.splice(S.fa.indexOf(p),1);
S.cash-=fee;p.sal=sal;p.ct=newCt(years);p.from=me.name;
if(ovr(p)>=ovr(old)){me.roster[i]=p;S.bench.push(old);}else S.bench.push(p);
S.chem=clamp((S.chem??70)-3,10,100);news(`✍️ ${p.name} bergabung (${fee?rupiah(fee):"gratis"})`);save();return true;
}
function removeMine(uid){
const f=findPlayer(uid);if(!f||(f.where!=="main"&&f.where!=="bench"))return null;
if(f.where==="bench")S.bench.splice(S.bench.indexOf(f.p),1);
else{const i=ROLES.indexOf(f.p.role);myTeam().roster[i]=fillMine(i);}
return f.p;
}
const sellValue=p=>ctShow(p)<=0?0:Math.round(price(p)*.8);
function sell(uid){
const p=removeMine(uid);if(!p)return;
const v=sellValue(p),i=ROLES.indexOf(p.role);S.cash+=v;
const buyers=S.teams.filter(t=>t.id!==S.myId&&ovr(t.roster[i])<ovr(p));
if(buyers.length){const t=rnd(buyers),old=t.roster[i];old.from="Free agent";S.fa.push(old);p.from=t.name;p.ct=newCt(2);t.roster[i]=p;news(`🔁 ${p.name} dijual ke ${t.name} (${rupiah(v)})`);}
else{p.from="Free agent";S.fa.push(p);news(`🔁 ${p.name} dijual (${rupiah(v)})`);}
}
function release(uid){
const f=findPlayer(uid);if(!f)return;
const sev=ctShow(f.p)<=0?0:f.p.sal*2,p=removeMine(uid);if(!p)return;
S.cash-=sev;p.from="Free agent";S.fa.push(p);news(`👋 ${p.name} dilepas`);
}
function swapStarter(uid){
const f=findPlayer(uid);if(!f||f.where!=="bench")return;
const i=ROLES.indexOf(f.p.role),me=myTeam(),old=me.roster[i];
me.roster[i]=f.p;S.bench[S.bench.indexOf(f.p)]=old;
}
function promote(uid){
const f=findPlayer(uid);if(!f||f.where!=="academy"||!canSign())return;
const p=f.p,i=ROLES.indexOf(p.role),me=myTeam();
S.academy[S.academy.indexOf(p)]=newYouth(p.role);
p.from=me.name;p.ct=newCt(2);p.sal=salaryFor(p);
S.bench.push(me.roster[i]);me.roster[i]=p;news(`⬆️ ${p.name} promosi ke tim utama`);
}
function newSeason(){
/* kontrak berkurang satu season; yang habis pergi */
const me=myTeam();
squad().forEach(p=>p.ct--);
const gone=squad().filter(p=>p.ct<=0);
gone.filter(p=>S.bench.includes(p)).forEach(p=>S.bench.splice(S.bench.indexOf(p),1));
me.roster.forEach((p,i)=>{if(p.ct<=0)me.roster[i]=fillMine(i);});
S.teams.filter(t=>t.id!==S.myId).forEach(t=>t.roster.forEach(p=>{p.ct--;if(p.ct<=0)p.ct=1+(Math.random()<.5);}));
gone.forEach(p=>{ // direbut tim lain secara gratis, kalau lebih bagus
const i=ROLES.indexOf(p.role),t=S.teams.filter(t=>t.id!==S.myId&&ovr(t.roster[i])<ovr(p)).sort((a,b)=>ovr(a.roster[i])-ovr(b.roster[i]))[0];
p.ct=2;
if(t){t.roster[i].from="Free agent";S.fa.push(t.roster[i]);t.roster[i]=p;p.from=t.name;news(`🚨 ${p.name} habis kontrak, direbut ${t.name}`);}
else{p.from="Free agent";S.fa.push(p);news(`${p.name} habis kontrak`);}
});
if(S.fa.length>60)S.fa=S.fa.sort((a,b)=>ovr(b)-ovr(a)).slice(0,60);
offseasonExtras();S.season++;S.day=0;S.po=null;S.series=null;mapSim=null;S.sponsor=null;S.neg={};S.schedule=makeSchedule(S.teams.map(t=>t.id));
}
/* ---------- Jendela nego ---------- */
let nego=null,roleFilter="Semua",trainTab="train";
function openNego(uid){
const f=findPlayer(uid);if(!f)return;
const renew=f.where==="main"||f.where==="bench",fee=renew?0:feeFor(f.p,f.where),sal=Math.round(salaryFor(f.p)*(renew?1:1.1)/5)*5;
nego={uid:f.p.uid,renew,askFee:fee,askSal:sal,fee,sal,years:renew&&!offseason()?2:1,msg:""};drawModal();
}
function drawModal(){
const m=$("#modal");if(!nego){m.style.display="none";return;}
const {p}=findPlayer(nego.uid);
m.style.display="flex";
m.innerHTML=`<div><div class="row"><span class="role">${p.role}</span><div class="grow"><b>${esc(p.name)}</b><div class="muted">${nego.renew?"Perpanjang kontrak":esc(p.from)} · Kas ${rupiah(S.cash)}</div></div><div class="ovr">${ovr(p)}</div></div>
<div class="two">${nego.renew?"<div></div>":`<div><label for="nFee">Tawaran transfer (jt) · diminta ${nego.askFee}</label><input id="nFee" type="number" inputmode="numeric" min="0" value="${nego.fee}" ${nego.askFee?"":"disabled"}></div>`}
<div><label for="nSal">Gaji/minggu (jt) · diminta ${nego.askSal}</label><input id="nSal" type="number" inputmode="numeric" min="0" value="${nego.sal}"></div></div>
<label>${nego.renew?"Kontrak baru":"Lama kontrak"}</label><div class="btns">${(nego.renew&&!offseason()?[2]:[1,2]).map(y=>`<button class="${nego.years===y?"on":""}" data-years="${y}">${y} season</button>`).join("")}</div>
<div style="margin:6px 0;min-height:17px;color:var(--gold)">${nego.msg}</div>
<div class="btns"><button data-act="nclose">Tutup</button><button data-act="noffer">Ajukan nego</button><button class="primary" style="width:auto" data-act="ntake">${nego.renew?"Setujui permintaan":"Beli harga diminta"}</button></div></div>`;
}
function offer(accept){
const f=findPlayer(nego.uid),n=nego;
const fee=accept?n.askFee:Math.max(0,+n.fee||0),sal=accept?n.askSal:Math.max(0,+n.sal||0);
if((S.neg[n.uid]||0)>=3){n.msg="Negosiasi ditutup. Coba lagi minggu depan.";return drawModal();}
const score=n.askFee?fee/n.askFee*.6+sal/n.askSal*.4:sal/n.askSal;
if(!accept&&score<.97){
S.neg[n.uid]=(S.neg[n.uid]||0)+1;
if(score>=.85){n.askFee=Math.round((n.askFee+fee)/2);n.askSal=Math.round((n.askSal+sal)/2);n.msg=`Tawar balik: ${n.renew?"":"transfer "+n.askFee+" jt, "}gaji ${n.askSal} jt.`;}
else n.msg=`Ditolak, terlalu rendah. Sisa kesempatan ${3-S.neg[n.uid]}.`;
save();return drawModal();
}
if(n.renew){f.p.sal=sal;f.p.ct=newCt(n.years);news(`📝 ${f.p.name} perpanjang kontrak`);}
else if(fee>S.cash){n.msg="Kas tidak cukup.";return drawModal();}
else if(!sign(n.uid,fee,sal,n.years)){n.msg="Cadangan penuh (maks 6). Jual atau lepas dulu.";return drawModal();}
nego=null;save();drawModal();rerender();
}
/* ---------- Tampilan baru ---------- */
function jerseySVG(size){
const j=S.jersey,me=myTeam(),body="M35 8 L50 16 L65 8 L92 24 L82 44 L73 40 L73 102 L27 102 L27 40 L18 44 L8 24 Z";
const fill=j.style==="gradasi"?"url(#jg)":j.style==="garis"?"url(#js)":j.c1;
return `<svg class="jersey" ${size?`style="max-width:${size}px"`:""} viewBox="0 0 100 110"><defs><linearGradient id="jg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${j.c1}"/><stop offset="1" stop-color="${j.c2}"/></linearGradient><pattern id="js" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${j.c1}"/><rect width="6" height="14" fill="${j.c2}"/></pattern></defs><path d="${body}" fill="${fill}" stroke="#fff6" stroke-width="1.5"/><text x="50" y="62" text-anchor="middle" font-size="17" font-weight="900" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">${me.icon||esc(me.tag)}</text></svg>`;
}
const head=(title,extra="")=>{const me=myTeam();return `<div class="head"><button class="backlobby" data-nav="dash" title="Kembali ke lobby">← Lobby</button>${badge(me)}<div class="grow"><b>${title}</b><div class="muted">${esc(me.name)} · Musim ${S.season} · Kas <b class="${S.cash<0?"lose":"win"}">${S.cash<0?"-":""}${rupiah(Math.abs(S.cash))}</b></div></div>${extra}</div>`};
function viewTransfer(){
const rows=[...S.teams.filter(t=>t.id!==S.myId).flatMap(t=>t.roster.map(p=>({p,team:t.tag,where:"ai"}))),...S.fa.map(p=>({p,team:"Free",where:"fa"}))]
.filter(x=>roleFilter==="Semua"||x.p.role===roleFilter).sort((a,b)=>ovr(b.p)-ovr(a.p));
return head("Transfer Market",`<span class="muted">Cadangan ${S.bench.length}/6</span>`)+
`<div class="filters">${["Semua",...ROLES].map(r=>`<button class="${r===roleFilter?"on":""}" data-rf="${r}">${r}</button>`).join("")}</div>
${offseason()?`<div class="muted win">Bursa bebas: pemain yang kontraknya habis bisa direkrut GRATIS sebelum musim baru.</div>`:""}
<div class="body card market" data-scroll="market" style="padding:0;margin:0"><table><tr><th class="l">Nama</th><th>Role</th><th>Tim</th><th>Stat (OVR · Mek/Mak/TF/Men)</th><th>Harga</th><th>Gaji/mg</th><th>Kontrak</th><th></th></tr>
${rows.map(({p,team:tg,where})=>{const fee=feeFor(p,where);return `<tr><td class="l"><b>${esc(p.name)}</b></td><td><span class="role">${p.role}</span></td><td>${esc(tg)}</td><td><b style="color:var(--gold)">${ovr(p)}</b> <span class="muted">${p.mek}/${p.mak}/${p.tf}/${p.men}</span></td><td>${fee?rupiah(fee):'<b class="win">GRATIS</b>'}</td><td>${rupiah(Math.round(salaryFor(p)*1.1/5)*5)}</td><td>${where==="fa"?"-":ctText(p)}</td><td><button data-nego="${p.uid}" ${canSign()?"":"disabled"}>Nego</button> <button data-buy="${p.uid}" ${canSign()&&fee<=S.cash?"":"disabled"}>Beli</button></td></tr>`}).join("")}</table></div>`;
}
function viewMoney(){
const r=S.reports,locked=S.day>=6||!!S.sponsor;
const sum=l=>l.reduce((a,x)=>a+x[1],0);
return head("Sponsor & Keuangan")+`<div class="body cols" data-scroll="money">
<div class="col" data-scroll="m1"><h2>Sponsor musim ini</h2>${SPONSORS.map(s=>`<div class="card" ${S.sponsor===s.id?'style="border-color:var(--gold)"':""}><b>${s.name}</b> · ${rupiah(s.weekly)}/minggu<div class="muted">Target: ${s.goal}. Bonus ${rupiah(s.bonus)}</div><button data-sponsor="${s.id}" style="width:100%;margin-top:4px" ${locked?"disabled":""}>${S.sponsor===s.id?"✔ Dikontrak":"Pilih"}</button></div>`).join("")}<div class="muted">Pilih satu, paling lambat sebelum Week 4. Tidak bisa diganti sampai musim depan.</div></div>
<div class="col" data-scroll="m2"><h2>Proyeksi mingguan</h2><div class="card">Gaji ${squad().length} pemain: <b class="lose">${rupiah(salaryTotal())}</b><br>Perawatan: ${rupiah(Object.values(S.fac).reduce((a,b)=>a+b,0)*10)}<br>Sponsor: <b class="win">${rupiah(Math.round((SPONSORS.find(x=>x.id===S.sponsor)?.weekly||0)*(1+S.fac.media*.1)))}</b></div>
<h2>Gaji pemain</h2><div class="card">${squad().sort((a,b)=>b.sal-a.sal).map(p=>`<div class="row"><span class="grow">${esc(p.name)}</span><span class="muted">${ctText(p)}</span><b>${rupiah(p.sal)}</b></div>`).join("")}</div></div>
<div class="col" data-scroll="m3"><h2>Laporan mingguan</h2>${r.length?r.map(w=>`<div class="card"><b>Musim ${w.season} · Week ${w.week}</b>${w.inc.map(x=>`<div class="row"><span class="grow">${esc(x[0])}</span><span class="win">+${rupiah(x[1])}</span></div>`).join("")}${w.out.map(x=>`<div class="row"><span class="grow">${esc(x[0])}</span><span class="lose">-${rupiah(x[1])}</span></div>`).join("")}<div class="row"><span class="grow"><b>Bersih</b></span><b>${sum(w.inc)-sum(w.out)<0?"-":"+"}${rupiah(Math.abs(sum(w.inc)-sum(w.out)))}</b></div></div>`).join(""):'<div class="card muted">Laporan pertama keluar setelah Week 1 (2 hari pertandingan).</div>'}</div></div>`;
}
function viewTrain(){
const last=S.reports[0];
return head("Training mingguan")+`<div class="body cols" data-scroll="train">
<div class="col" data-scroll="t1"><h2>Pilih 2 fokus</h2><div class="two">${STATS.map(([k,n])=>`<button class="${S.train.includes(k)?"on":""}" data-focus="${k}">${S.train.includes(k)?"✔ ":""}${n}</button>`).join("")}</div><div class="muted" style="margin-top:6px">Berlaku otomatis tiap akhir week. Memilih fokus ketiga akan mengganti yang paling lama. Gaming House dan Gym menaikkan peluang.</div></div>
<div class="col wide" data-scroll="t2"><h2>Skuad</h2><div class="card">${squad().map(p=>`<div class="row"><span class="role">${p.role}</span><span class="grow">${esc(p.name)}</span><span class="muted">${p.mek}/${p.mak}/${p.tf}/${p.men}</span><span class="ovr">${ovr(p)}</span></div>`).join("")}</div></div>
<div class="col" data-scroll="t3"><h2>Hasil latihan terakhir</h2><div class="card">${last?(last.notes.length?last.notes.map(n=>`<div>📈 ${esc(n)}</div>`).join(""):"Belum ada stat yang naik minggu lalu."):"Belum ada sesi latihan."}</div></div></div>`;
}
function viewAcademy(){
return head("Akademi MDL",`<span class="muted">Cadangan ${S.bench.length}/6</span>`)+`<div class="body" data-scroll="academy"><div class="grid five">${S.academy.map(p=>`<div class="card"><span class="role">${p.role}</span><div class="row"><b class="grow">${esc(p.name)}</b><span class="ovr">${ovr(p)}</span></div><div class="muted">Potensi ${p.pot} · Gaji ${rupiah(salaryFor(p))}</div>${statBars(p)}<button data-promote="${p.uid}" style="width:100%;margin-top:5px" ${canSign()?"":"disabled"}>⬆ Promosi</button></div>`).join("")}</div><div class="muted" style="margin-top:6px">Pemain yang dipromosikan jadi starter (kontrak 2 season), starter lama pindah ke cadangan.</div></div>`;
}
function viewClub(){
const j=S.jersey;
return head("Fasilitas & Jersey")+`<div class="body cols" data-scroll="club">
<div class="col wide" data-scroll="c1"><h2>Fasilitas</h2><div class="two">${Object.entries(FAC).map(([k,[ic,n,d]])=>{const l=S.fac[k];return `<div class="card" style="margin:0"><b>${ic} ${n}</b><div>Level ${"★".repeat(l)}${"☆".repeat(3-l)}</div><div class="muted">${d}</div><button data-up="${k}" style="width:100%;margin-top:4px" ${l<3&&S.cash>=FAC_COST[l]?"":"disabled"}>${l<3?"Upgrade "+rupiah(FAC_COST[l]):"Maksimal"}</button></div>`}).join("")}</div></div>
<div class="col" data-scroll="c2"><h2>Custom jersey</h2><div class="card"><div id="jprev">${jerseySVG()}</div><div class="btns">${[["polos","Polos"],["garis","Garis"],["gradasi","Gradasi"]].map(([k,n])=>`<button class="${j.style===k?"on":""}" data-jstyle="${k}">${n}</button>`).join("")}</div><div class="two"><div><label for="jc1">Warna 1</label><input type="color" id="jc1" value="${j.c1}"></div><div><label for="jc2">Warna 2</label><input type="color" id="jc2" value="${j.c2}"></div></div></div></div></div>`;
}
/* ===== TAMPILAN ===== */
function badge(t,sm){
if(t.foreign&&t.logo)return `<span class="badge ${sm?"sm":""}" style="background:${t.color};color:#fff"><img src="${t.logo}" alt="${t.tag}" onerror="this.replaceWith('${t.tag}')"></span>`;
const h=t.color.slice(1),lum=parseInt(h.slice(0,2),16)*.3+parseInt(h.slice(2,4),16)*.59+parseInt(h.slice(4,6),16)*.11;
return `<span class="badge ${sm?"sm":""} ${t.icon?"ico":""}" style="background:${t.color};color:${lum>140?"#111":"#fff"}">${t.icon||esc(t.tag)}</span>`;
}
let _cg=0;
function crestSVG(t,size=76){
const h=t.color.slice(1),lum=parseInt(h.slice(0,2),16)*.3+parseInt(h.slice(2,4),16)*.59+parseInt(h.slice(4,6),16)*.11;
const fg=lum>148?"#120b14":"#ffffff",gid="cg"+(++_cg);
const inner=t.icon?`<text x="50" y="59" text-anchor="middle" font-size="38">${t.icon}</text>`
:(t.foreign&&t.logo?`<image href="${t.logo}" x="18" y="18" width="64" height="64"/>`
:`<text x="50" y="59" text-anchor="middle" font-size="${t.tag.length>3?20:26}" font-weight="900" font-style="italic" fill="${fg}" stroke="#0009" stroke-width="2.5" paint-order="stroke" letter-spacing="1">${esc(t.tag)}</text>`);
return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${t.color}"/><stop offset="60%" stop-color="${t.color}" stop-opacity=".86"/><stop offset="100%" stop-color="#140812"/></linearGradient></defs><polygon points="50,4 90,20 82,72 50,96 18,72 10,20" fill="url(#${gid})" stroke="#f5c451" stroke-width="3.2"/><polygon points="50,10 84,24 77,69 50,89 23,69 16,24" fill="none" stroke="#ffffff44" stroke-width="1.5"/><polygon points="50,10 84,24 50,44 16,24" fill="#ffffff26"/><path d="M22,71 L78,28" stroke="#f5c45144" stroke-width="2"/>${inner}</svg>`;
}
const TILE_ICO={
sched:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
table:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M8 21h8M12 17v4M7 4h10v6a5 5 0 0 1-10 0V4zM4 6h3M17 6h3"/></svg>',
roster:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3l8 4v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V7l8-4z"/></svg>',
transfer:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M7 16l-4-4 4-4M3 12h14M17 8l4 4-4 4M21 12H7"/></svg>',
po:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M6.5 17.5L11 13M18 3h3v3l-4.5 4.5"/></svg>'
};
const header=sub=>`<div class="head"><div class="grow"><h1>MPL <span>ID</span> Manager</h1><div class="muted">${sub}</div></div>${setup.mode?'<button data-act="back">← Kembali</button>':'<button class="primary" style="width:auto" data-act="custom">+ Buat Tim Sendiri</button>'}</div>`;
function renderSetup(){
const app=$("#app");
if(!setup.mode){
const teams=baseTeams();
app.innerHTML=`<div class="mpl-arena">
<div class="setup-head">
<div class="grow"><div class="es-title">PILIH <span>TIM</span> MPL</div><div class="es-sub">MPL ID Manager · Pilih klub atau bangun tim baru</div></div>
<button class="btn-es-sec" data-act="custom">+ BUAT TIM SENDIRI</button>
</div>
<div class="setup-body" data-scroll="setup"><div class="teams-pro">${teams.map((t,idx)=>{
const ovrAvg=Math.round(strength(t));
return `<button class="teambtn-pro" data-pick="${t.id}" style="--tc:${t.color};animation-delay:${idx*35}ms">
<span class="tp-bgtag">${esc(t.tag)}</span>
<div class="tp-top"><div>${crestSVG(t,56)}</div><div class="tp-ovr"><b>${ovrAvg}</b><span>OVR TIM</span></div></div>
<div class="tp-bot"><div class="tp-name">${esc(t.name)}</div><div class="tp-meta">TAG [${esc(t.tag)}] · 5 PEMAIN INTI</div></div>
</button>`;
}).join("")}</div></div></div>`;
return;
}
const c=setup;
app.innerHTML=`<div class="mpl-arena">
<div class="setup-head">
<div class="grow"><div class="es-title">BUAT <span>TIM</span> SENDIRI</div><div class="es-sub">Rakit identitas klub, budget, dan roster awal</div></div>
<button data-act="back">← Kembali</button>
</div>
<div class="setup-body"><div class="cols" data-scroll="custom" style="height:100%">
<div class="col" data-scroll="f1"><div class="card">
<label for="fName">Nama tim</label><input id="fName" maxlength="24" value="${esc(c.name)}" placeholder="Contoh: Garuda Esports">
<div class="two"><div><label for="fTag">Tag (2-4)</label><input id="fTag" maxlength="4" value="${esc(c.tag)}" placeholder="GRD"></div><div><label for="fColor">Warna tim</label><input id="fColor" type="color" value="${c.color}"></div></div>
<label>Logo</label><div class="wrapx">${ICONS.map(i=>`<button class="${i===c.icon?"on":""}" data-icon="${i}" style="font-size:18px;padding:2px">${i}</button>`).join("")}</div>
<label>Budget</label><div class="btns">${Object.entries(BUDGETS).map(([k,b])=>`<button class="${k===c.budget?"on":""}" data-budget="${k}"><b>${b.n}</b><br><span class="muted">${rupiah(b.v)}</span></button>`).join("")}</div>
</div></div>
<div class="col" data-scroll="f2"><h2>Roster awal</h2>
${ROLES.map(r=>`<div class="card"><span class="role">${r}</span><select aria-label="Pemain ${r}" data-role="${r}" style="margin-top:4px">${market(r).map(p=>`<option value="${esc(p.name)}" ${c.pick[r]===p.name?"selected":""}>${esc(p.name)} · ${ovr(p)} · ${rupiah(price(p))} · ${esc(p.from)}</option>`).join("")}</select><div class="muted" id="info${r}"></div></div>`).join("")}</div>
<div class="col" data-scroll="f3"><h2>Ringkasan</h2><div class="card" id="summary"></div></div></div></div></div>`;
updateSummary();
}
const chosen=()=>ROLES.map(r=>market(r).find(p=>p.name===setup.pick[r]));
function updateSummary(){
const list=chosen(),left=BUDGETS[setup.budget].v-list.reduce((s,p)=>s+price(p),0);
list.forEach(p=>$("#info"+p.role).textContent=`Mekanik ${p.mek} · Makro ${p.mak} · Teamfight ${p.tf} · Mental ${p.men}`);
let err="";
const tag=setup.tag.trim().toUpperCase(),name=setup.name.trim();
if(left<0)err="Budget kurang "+rupiah(-left);
else if(!name)err="Isi nama tim dulu";
else if(!/^[A-Z0-9]{2,4}$/.test(tag))err="Tag harus 2-4 huruf/angka";
else if(TEAMS.some(t=>t.tag===tag||t.name.toLowerCase()===name.toLowerCase()))err="Nama/tag sudah dipakai tim MPL";
$("#summary").innerHTML=`<div class="row"><div class="grow">Sisa budget<br><b class="${left<0?"lose":"win"}" style="font-size:17px">${left<0?"-":""}${rupiah(Math.abs(left))}</b></div><div>OVR tim<div class="ovr">${Math.round(list.reduce((s,p)=>s+ovr(p),0)/5)}</div></div></div>
${err?`<div class="lose" style="margin:5px 0">${err}</div>`:""}<button class="primary" data-act="create" ${err?"disabled":""} style="margin-top:5px">Mulai Musim</button>`;
}
function createCustom(){
const list=chosen(),teams=baseTeams();
refill(teams,list);
const mine={id:"custom",name:setup.name.trim(),tag:setup.tag.trim().toUpperCase(),color:setup.color,icon:setup.icon,roster:list};
teams.push(mine);
startGame(teams,"custom",setup.budget,BUDGETS[setup.budget].v-list.reduce((s,p)=>s+price(p),0));
}
function matchRow(m){
const A=team(m.a),B=team(m.b),done=m.sa!==null;
return `<div class="match ${m.a===S.myId||m.b===S.myId?"me":""}"><div class="t">${badge(A,1)}<span>${esc(A.tag)}</span></div><div class="score">${done?m.sa+" - "+m.sb:"vs"}${derbyPair(m.a,m.b)?"<br>"+DTAG:""}</div><div class="t b"><span>${esc(B.tag)}</span>${badge(B,1)}</div></div>`;
}
const dayLabel=i=>`Week ${Math.floor(i/2)+1} · Hari ${i%2+1}`;
const mine=m=>m.a===S.myId||m.b===S.myId;
function playButtons(act="play"){
return `<div class="btns"><button class="primary ${matchMode==="manual"?"on":""}" style="width:auto" data-act="${act}" data-mode="manual">🎮 MANUAL${matchMode==="manual"?" ✔":""}</button><button class="primary ${matchMode==="auto"?"on":""}" style="width:auto;background:linear-gradient(135deg,#3b82f6,#1e40af)" data-act="${act}" data-mode="auto">🤖 AUTO AI NONTON${matchMode==="auto"?" ✔":""}</button></div><div class="muted" style="margin-top:4px">Manual: ban/pick sendiri. Auto AI: AI draft & main, kamu nonton live. Pilihan terakhir diingat.</div>`;
}
function viewDash(){
const me=team(S.myId),tbl=standings(),rank=tbl.findIndex(x=>x.id===S.myId),row=tbl[rank],over=S.day>=S.schedule.length;
const ovrMe=Math.round(strength(me));
const stageDay=S.series?"LIVE SERI":(!over?dayLabel(S.day):(S.po&&!champion()?"PLAYOFF TOP 6":(intlLive()?INTL[S.intl.type].name:"OFFSEASON")));
let matchBadge="MATCH BERIKUTNYA",stageTxt=over?"REGULAR SEASON SELESAI":`${dayLabel(S.day)} · BO3`,versusHtml="",actionHtml="";
if(S.series){
const A=team(S.series.a),B=team(S.series.b);
matchBadge="SERI BERLANGSUNG";stageTxt=`BO${S.series.bo} · GAME ${S.series.gameNo}`;
versusHtml=`<div class="lc-team" style="--tc:${A.color}"><div class="lc-team-glow"></div><div class="lc-crest">${crestSVG(A,76)}</div><div class="lc-tname ${A.id===S.myId?"me":""}">${esc(A.tag)}</div><div class="lc-tpow">PWR ${power(A.id).toFixed(1)}</div></div>
<div class="lc-vs">${S.series.sa}-${S.series.sb}</div>
<div class="lc-team" style="--tc:${B.color}"><div class="lc-team-glow"></div><div class="lc-crest">${crestSVG(B,76)}</div><div class="lc-tname ${B.id===S.myId?"me":""}">${esc(B.tag)}</div><div class="lc-tpow">PWR ${power(B.id).toFixed(1)}</div></div>`;
actionHtml=`<div class="cta-wrap"><button class="cta-main" data-act="resume">▶ LANJUTKAN SERI</button></div>`;
}else if(!over){
const day=S.schedule[S.day],m=day.find(mine);
if(m){
const A=team(m.a),B=team(m.b);
versusHtml=`<div class="lc-team" style="--tc:${A.color}"><div class="lc-team-glow"></div><div class="lc-crest">${crestSVG(A,78)}</div><div class="lc-tname ${A.id===S.myId?"me":""}">${esc(A.name)}</div><div class="lc-tpow">OVR ${Math.round(strength(A))} · PWR ${power(A.id).toFixed(1)}</div></div>
<div class="lc-vs">VS</div>
<div class="lc-team" style="--tc:${B.color}"><div class="lc-team-glow"></div><div class="lc-crest">${crestSVG(B,78)}</div><div class="lc-tname ${B.id===S.myId?"me":""}">${esc(B.name)}</div><div class="lc-tpow">OVR ${Math.round(strength(B))} · PWR ${power(B.id).toFixed(1)}</div></div>`;
actionHtml=`<div class="cta-wrap ${matchMode==="manual"?"on":""}"><button class="cta-main" data-act="play" data-mode="manual">⚔️ DRAFT & MAIN LIVE${matchMode==="manual"?" · AKTIF":""}</button></div>
<div class="cta-wrap auto ${matchMode==="auto"?"on":""}"><button class="cta-sub" data-act="play" data-mode="auto">🤖 AUTO AI · TONTON LIVE${matchMode==="auto"?" ✔":""}</button></div>`;
}else{
stageTxt=`${dayLabel(S.day)} · BYE DAY`;
versusHtml=`<div style="grid-column:1/-1;text-align:center;padding:12px 6px"><div style="font-size:14px;font-weight:800;color:var(--gold)">TIM KAMU LIBUR HARI INI</div><div class="muted" style="margin-top:4px">Tim lain tetap bertanding. Lanjut ke hari berikutnya.</div></div>`;
actionHtml=`<div class="cta-wrap"><button class="cta-main" data-act="sim">▶ SIMULASIKAN HARI INI</button></div>`;
}
}else if(!S.po){
stageTxt=`FINIS PERINGKAT #${rank+1} · ${row.w}-${row.l}`;
versusHtml=`<div style="grid-column:1/-1;text-align:center;padding:10px 6px"><div class="es-title" style="font-size:20px">REGULAR <span>SELESAI</span></div><div style="margin-top:4px;color:#e8dce3">Peringkat <b style="color:var(--gold)">#${rank+1}</b> (${row.w}-${row.l}) · ${rank<6?"Lolos Playoff Top 6!":"Gagal masuk 6 besar."}</div></div>`;
actionHtml=`<div class="cta-wrap"><button class="cta-main" data-act="po">🏆 MULAI PLAYOFF</button></div>`;
}else if(!champion()){
const n=poNext(),A=team(who4(n[3])),B=team(who4(n[4])),inIt=[A.id,B.id].includes(S.myId);
matchBadge="MATCH PLAYOFF";stageTxt=`${n[1].toUpperCase()} · BO${n[2]}`;
versusHtml=`<div class="lc-team" style="--tc:${A.color}"><div class="lc-team-glow"></div><div class="lc-crest">${crestSVG(A,76)}</div><div class="lc-tname ${A.id===S.myId?"me":""}">${esc(A.tag)}</div><div class="lc-tpow">PWR ${power(A.id).toFixed(1)}</div></div>
<div class="lc-vs">VS</div>
<div class="lc-team" style="--tc:${B.color}"><div class="lc-team-glow"></div><div class="lc-crest">${crestSVG(B,76)}</div><div class="lc-tname ${B.id===S.myId?"me":""}">${esc(B.tag)}</div><div class="lc-tpow">PWR ${power(B.id).toFixed(1)}</div></div>`;
actionHtml=inIt
?`<div class="cta-wrap ${matchMode==="manual"?"on":""}"><button class="cta-main" data-act="play" data-mode="manual">⚔️ DRAFT & MAIN LIVE${matchMode==="manual"?" · AKTIF":""}</button></div>
<div class="cta-wrap auto ${matchMode==="auto"?"on":""}"><button class="cta-sub" data-act="play" data-mode="auto">🤖 AUTO AI · TONTON LIVE${matchMode==="auto"?" ✔":""}</button></div>`
:`<div class="cta-wrap"><button class="cta-main" data-act="simpo">▶ SIMULASIKAN MATCH</button></div>${alive(S.myId)?"":`<button class="cta-sub" style="margin-top:4px" data-act="simall">⏩ SIMULASIKAN SAMPAI JUARA</button>`}`;
}else{
matchBadge=intlLive()?INTL[S.intl.type].name:"OFFSEASON";
stageTxt=intlLive()?"TURNAMEN INTERNASIONAL":"JUARA MPL ID";
versusHtml=`<div style="grid-column:1/-1;width:100%">${offseasonBox()}</div>`;
}
/* Info berjalan bawah: hasil terakhir, rival/lawan berikutnya, kondisi tim */
let lastTxt="";
if(S.po&&S.po.last){
const ld=PO.find(p=>p[0]===S.po.last),r=S.po.res[S.po.last],A=team(who4(ld[3])),B=team(who4(ld[4]));
lastTxt=`HASIL PLAYOFF: ${esc(A.tag)} ${r[0]}-${r[1]} ${esc(B.tag)}`;
}else if(S.day>0){
const d=S.schedule[S.day-1],m=d.find(mine);
if(m){const A=team(m.a),B=team(m.b),win=(m.a===S.myId)===(m.sa>m.sb);lastTxt=`HASIL TERAKHIR: ${esc(A.tag)} ${m.sa}-${m.sb} ${esc(B.tag)} (${win?"MENANG":"KALAH"})`;}
else{const s=d[0];lastTxt=`HASIL TERAKHIR: ${esc(team(s.a).tag)} ${s.sa}-${s.sb} ${esc(team(s.b).tag)}`;}
}else{
const s=S.schedule[0][0];lastTxt=`PEKAN PEMBUKA: ${esc(team(s.a).tag)} vs ${esc(team(s.b).tag)}`;
}
let nextTxt="";
if(!over){
const m=S.schedule[S.day].find(mine);
if(m){const opp=team(m.a===S.myId?m.b:m.a);nextTxt=`LAWAN BERIKUTNYA: ${esc(opp.name)} (OVR ${Math.round(strength(opp))})`;}
else nextTxt="JADWAL HARI INI: BYE DAY";
}else if(S.po&&!champion()){
const n=poNext();nextTxt=`PLAYOFF BERIKUTNYA: ${esc(team(who4(n[3])).tag)} vs ${esc(team(who4(n[4])).tag)}`;
}else nextTxt=champion()?`JUARA BERTAHAN: ${esc(team(champion()).name)}`:"REGULAR SEASON SELESAI";
const rivId=mainRival();
const rivTxt=rivId?`RIVAL UTAMA: ${esc(team(rivId).name)} (PANAS ${S.riv[rivId]}%)`:"";
const condTxt=`KONDISI TIM: MORALE ${S.morale} · CHEM ${S.chem} · STAMINA ${S.stamina} · FANS ${fmtFans(S.fans)}`;
const newsTxt=S.news.length?`INFO: ${esc(S.news[0])}`:(SPONSORS.find(x=>x.id===S.sponsor)?`SPONSOR: ${SPONSORS.find(x=>x.id===S.sponsor).name}`:"SPONSOR: BELUM ADA");
const tickerItems=[lastTxt,nextTxt,rivTxt,condTxt,newsTxt].filter(Boolean).map(x=>`<span>${x}</span>`).join('<span class="tsep">◆</span>');
const tiles=[
["sched","Jadwal",stageDay],
["table","Klasemen",row.m?`#${rank+1} · ${row.w}W ${row.l}L`:"Regular Season"],
["roster","Skuad",`5 Inti · OVR ${ovrMe}`],
["transfer","Transfer","Bursa & Nego"],
["po","Playoff",S.po?"Bracket Aktif":"Top 6"]
];
const subs=[["train","💪","Training"],["academy","🎓","Akademi"],["money","💰","Keuangan"],["club","🏢","Klub"],["history","📜","Sejarah"]];
return `<div class="mpl-arena"><div class="lobby-wrap" data-scroll="dash">
<div class="lobby-top">
<span class="lt-tag">${crestSVG(me,22)} [${esc(me.tag)}]</span>
<span class="lt-club">${esc(me.name)}</span>
<button class="menu-btn" data-act="menu" aria-haspopup="dialog" aria-controls="menuov">☰ MENU</button>
${ratioPick("Otomatis","16:9","9:16")}
<div class="lt-meta">
<span class="lt-pill">MUSIM <b>${S.season}</b></span>
<span class="lt-pill"><b>${esc(stageDay)}</b></span>
<span class="lt-pill cash ${S.cash<0?"neg":""}">DANA <b>${S.cash<0?"-":""}${rupiah(Math.abs(S.cash))}</b></span>
</div>
</div>
<div class="lobby-stage">
<div class="lobby-left"><div class="es-frame" style="height:100%"><div class="es-inner" style="--mc:${me.color}">
<div class="ll-glow"></div><div class="ll-slash"></div>
<div class="ll-crest">${crestSVG(me,108)}</div>
<div class="ll-hero-txt">
<div class="ll-tag">CLUB IDENTITY · [${esc(me.tag)}]</div>
<div class="ll-name">${esc(me.name)}</div>
<div class="ll-stats">
<div class="ll-stat"><small>OVR TIM</small><b>${ovrMe}</b></div>
<div class="ll-stat"><small>PERINGKAT</small><b>${row.m?"#"+(rank+1):"-"}</b></div>
</div>
<div class="ll-subrow"><span class="ll-chip">REKOR ${row.w}-${row.l}</span><span class="ll-chip">FANS ${fmtFans(S.fans)}</span></div>
</div>
</div></div></div>
<div class="lobby-center"><div class="es-frame"><div class="es-inner">
<div class="lc-head"><span class="lc-badge">${matchBadge}</span><span class="lc-stage">${stageTxt}</span></div>
<div class="lc-versus">${versusHtml}</div>
<div class="lc-actions">${actionHtml}</div>
</div></div></div>
<div class="lobby-right">
<div class="tile-list">${tiles.map(([k,nm,sub],i)=>`<button class="tile-btn" data-nav="${k}" style="animation-delay:${i*55}ms">
<span class="tile-ico">${TILE_ICO[k]}</span>
<span class="tile-txt"><b>${nm}</b><small>${esc(sub)}</small></span>
<span class="tile-arr">›</span>
</button>`).join("")}</div>
<div class="sub-tiles">${subs.map(([k,ic,nm])=>`<button class="sub-tile" data-nav="${k}">${ic} ${nm}</button>`).join("")}<button class="sub-tile" data-act="reset" title="Hapus save & mulai baru">↻ Reset</button></div>
</div>
</div>
<div class="lobby-ticker">
<div class="ticker-label">ARENA INFO</div>
<div class="ticker-view"><div class="ticker-track"><div class="ticker-seq">${tickerItems}<span class="tsep">◆</span></div><div class="ticker-seq">${tickerItems}<span class="tsep">◆</span></div></div></div>
</div>
</div></div>`;
}
const statBars=p=>`<div class="stats">${STATS.map(([k,n])=>`<div>${n} <b style="color:var(--text)">${p[k]}</b><div class="bar"><i style="width:${p[k]}%"></i></div></div>`).join("")}</div>`;
function playerCard(p,own,bench){
return `<div class="card"><div class="row"><div class="grow"><span class="role">${p.role}</span><div><b>${esc(p.name)}</b></div></div><div class="ovr">${ovr(p)}</div></div>${statBars(p)}
${p.heroes.map(h=>`<span class="chip">${h}</span>`).join("")}
<div class="muted">${p.age} th · ${rupiah(p.sal)}/mg · ${ctText(p)}</div>${p.out?`<div class="lose"><b>ABSEN ${p.out} match</b></div>`:""}
${own?`<div class="btns" style="margin-top:4px">${bench?`<button data-swap="${p.uid}">Jadikan inti</button>`:""}<button data-renew="${p.uid}" ${ctShow(p)<2?"":"disabled"}>Perpanjang</button><button data-sell="${p.uid}" ${S.series?"disabled":""}>Jual</button><button data-release="${p.uid}" ${S.series?"disabled":""}>Lepas</button></div>`:""}</div>`;
}
function viewRoster(){
const t=team(viewTeam)||team(S.myId),own=t.id===S.myId;
return head("Roster",`<div style="width:44%;max-width:230px"><select id="teamSel" aria-label="Pilih tim">${S.teams.map(x=>`<option value="${x.id}" ${x.id===t.id?"selected":""}>${esc(x.name)}${x.id===S.myId?" (timmu)":""}</option>`).join("")}</select></div>`)+
`<div class="body" data-scroll="roster"><div class="row" style="margin-bottom:4px">${badge(t,1)}<b class="grow">${esc(t.name)} · 5 pemain inti</b><span class="ovr">${Math.round(strength(t))}</span></div>
<div class="grid five">${t.roster.map(p=>playerCard(p,own)).join("")}</div>
${own?`<h2 style="margin-top:8px">Cadangan (${S.bench.length}/6)</h2>${S.bench.length?`<div class="grid five">${S.bench.map(p=>playerCard(p,true,true)).join("")}</div>`:'<div class="muted">Belum ada cadangan.</div>'}`:""}</div>`;
}
function viewTable(){
return head("Klasemen Regular Season")+`<div class="body card" data-scroll="table" style="padding:0;margin:0"><table><tr><th>#</th><th class="l">Tim</th><th>Main</th><th>M-K</th><th>Game</th><th>+/-</th></tr>${standings().map((r,i)=>{const t=team(r.id),d=r.gw-r.gl;return `<tr class="${r.id===S.myId?"me":""} ${i===5?"cut":""}"><td>${i+1}</td><td class="l">${badge(t,1)} <b>${esc(t.tag)}</b></td><td>${r.m}</td><td><b>${r.w}-${r.l}</b></td><td>${r.gw}-${r.gl}</td><td>${d>0?"+":""}${d}</td></tr>`}).join("")}</table></div><div class="muted">Garis merah = batas 6 besar. Urutan: match menang, selisih game, game menang.</div>`;
}
function viewSchedule(){
let out="";
S.schedule.forEach((d,i)=>{
const bye=S.teams.length%2&&!d.some(mine);
out+=`<div class="card" ${i===S.day?'id="today" style="border-color:var(--red)"':""}><div class="muted">${dayLabel(i)}${i===S.day?" · berikutnya":""}${bye?" · timmu libur":""}</div>${d.map(matchRow).join("")}</div>`;
});
return head("Jadwal")+`<div class="body" data-scroll="sched"><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(190px,1fr))">${out}</div></div>`;
}
const MENU=[["dash","🏠","Dashboard"],["roster","👥","Roster"],["transfer","🔁","Transfer"],["train","💪","Training"],["academy","🎓","Akademi"],["money","💰","Keuangan"],["club","🏢","Klub"],["table","🏆","Klasemen"],["sched","📅","Jadwal"],["po","⚔️","Playoff"],["history","📜","Sejarah"]];
function rerender(){render();}
let lastView="";
function render(){
clearTimeout(timer);cancelAnimationFrame(mapRAF);persistLive();
const nav=$("#nav"),app=$("#app"),keep={},navPos=[nav.scrollTop,nav.scrollLeft];
const key=S?view+(S.series&&view==="match"?S.series.phase+S.series.gameNo:""):"setup"+setup.mode;
if(key===lastView)app.querySelectorAll("[data-scroll]").forEach(e=>keep[e.dataset.scroll]=[e.scrollTop,e.scrollLeft]);
lastView=key;
nav.hidden=true;nav.style.display="none"; // UPDATE 7: bar menu atas dihapus total
if(!S){renderSetup();}
else{
app.innerHTML=({dash:viewDash,roster:viewRoster,table:viewTable,sched:viewSchedule,po:viewPlayoff,match:viewMatch,transfer:viewTransfer,money:viewMoney,train:viewTrain,academy:viewAcademy,club:viewClub,history:viewHistory})[view]();
[nav.scrollTop,nav.scrollLeft]=navPos;
}
app.querySelectorAll("[data-scroll]").forEach(e=>{const k=keep[e.dataset.scroll];if(k)[e.scrollTop,e.scrollLeft]=k;});
if(S)schedule();
renderPop();
}
/* ===== TAHAP 4: META, RIVALITAS, WAWANCARA, EVENT, INTERNASIONAL, SEJARAH ===== */
const rint=(a,b)=>a+(Math.random()*(b-a+1)|0);
const fmtFans=n=>n>=1e6?(n/1e6).toFixed(2).replace(".",",")+" jt":Math.round(n/1000)+" rb";
const START_FANS={rrq:2200000,evos:2000000,onic:1800000,btr:1200000,ae:900000,geek:700000,tlid:900000,dewa:500000,navi:400000,custom:50000};
/* ---------- Tim luar negeri (nama pemain fiktif). Isi "logo" dengan URL gambar kalau punya. ---------- */
const FOREIGN=[
["f_aur","Aurora PH","AUR","#19c2b3",92,["Frost","Comet","Halo","Vortex","Anchor"]],
["f_onph","ONIC PH","ONPH","#ffcf00",91,["Bolt","Tala","Kidlat","Agila","Bato"]],
["f_fcap","Falcons AP.Bren","FCAP","#00b86b",91,["Talon","Skye","Merlin","Sniper","Bastion"]],
["f_srg","Selangor Red Giants","SRG","#e02424",90,["Gergasi","Harimau","Bayu","Peluru","Kubu"]],
["f_hb","HomeBois","HB","#ff7a00",88,["Abang","Kilat","Angin","Panah","Tembok"]],
["f_tf","Team Flash","FL","#8a2be2",88,["Ray","Dash","Nova","Spark","Wall"]]
].map(([id,name,tag,color,o,n])=>({id,name,tag,color,icon:"",logo:"",foreign:true,
roster:n.map((nm,i)=>fromOvr(nm,ROLES[i],o+[0,1,0,-1,0][i],name))}));
/* ---------- Data ---------- */
function migrate(){
migrate3();
/* Save lama: live format frame lama → engine timeline baru (progres menit tetap dipakai) */
if(S.series&&S.series.live&&S.series.live.frames){
const at=Math.max(0,Math.min(MAXMIN-.5,(S.series.live.t||1)-1));
S.series.live={seed:(Math.random()*2147483647)|0,t:at,lock:lockOf(S.series.draft,sideTeams(S.series)),result:null};
mapSim=null;
}
const all=[...S.teams.flatMap(t=>t.roster),...S.bench,...S.fa,...S.academy];
all.forEach(p=>{if(p.age===undefined)p.age=18+hash(p.name)%9;});
if(S.v4)return;
S.v4=true;
S.meta={pow:{}};S.morale=70;S.chem=70;S.stamina=85;S.pressure=0;S.fans=START_FANS[S.myId]||100000;
S.riv={};S.h2h={};S.queue=[];S.sub={};S.world={};S.intl=null;S.history=[];S.trophies=[];S.patchLog=[];
S.teams.forEach(t=>{if(t.id!==S.myId)S.riv[t.id]=0;});
const classic={rrq:["evos",40],evos:["rrq",40],onic:["rrq",30]}[S.myId];
if(classic)S.riv[classic[0]]=classic[1];
if(champion())recordSeason();
}
/* ---------- 1. Patch & meta ---------- */
const TIERS=["C","B","A","S"];
const tierOf=pow=>pow>=86?3:pow>=83?2:pow>=80?1:0;
function doPatch(){
const pool=ALL.slice().sort(()=>Math.random()-.5),n=rint(5,8),nBuff=rint(2,n-2),buff=[],nerf=[];
pool.forEach(h=>{
const t=tierOf(H(h).pow);
if(buff.length<nBuff&&t<3){const nt=t+1;S.meta.pow[h]=[76,80,83,86][nt]+rint(0,2);buff.push([h,TIERS[t],TIERS[nt]]);}
else if(nerf.length<n-nBuff&&t>0){const nt=t-1;S.meta.pow[h]=[77,80,83,86][nt]+rint(0,1);nerf.push([h,TIERS[t],TIERS[nt]]);}
});
const week=S.day/2+1;
S.queue.push({type:"patch",week,buff,nerf});
S.patchLog.unshift({season:S.season,week,buff,nerf});S.patchLog.length=Math.min(S.patchLog.length,4);
news(`🛠️ PATCH Week ${week}: ${buff.map(x=>x[0]).join(", ")} di-buff, meta berubah!`);
}
function newMeta(){S.meta={pow:{}};ALL.forEach(h=>S.meta.pow[h]=clamp(HINFO[h][0]+rint(-4,4),76,90));S.patchLog=[];}
/* ---------- 2. Rivalitas ---------- */
function mainRival(){
if(!S.riv)return null;
const top=Object.entries(S.riv).sort((a,b)=>b[1]-a[1])[0];
return top&&top[1]>0?top[0]:null;
}
const isDerby=opp=>mainRival()===opp&&S.riv[opp]>=20;
const derbyPair=(a,b)=>(a===S.myId&&isDerby(b))||(b===S.myId&&isDerby(a));
const DTAG='<span class="derby">DERBY</span>';
const addRiv=(id,v)=>{if(id in S.riv)S.riv[id]=clamp(S.riv[id]+v,0,100)};
const mood=k=>{S.morale=clamp(S.morale,10,100);S.chem=clamp(S.chem,10,100);S.stamina=clamp(S.stamina,10,100);S.fans=Math.max(1000,Math.round(S.fans))};
/* Dipanggil setiap kali seri tim saya selesai (cepat maupun live) */
function afterMySeries(opp,my,their,bo,kind,derby,stage){
const win=my>their,need=Math.ceil(bo/2),gap=strength(myTeam())-strength(team(opp));
S.morale+=win?3:derby?-15:-4;S.chem+=win?1:-1;S.stamina-=3+my+their;if(kind!=="reg")S.stamina+=7;S.pressure=0;
let fans=win?Math.max(800,S.fans*.012):-S.fans*.003;
if(derby&&win){fans*=2;S.cash+=160;news(`🔥 Menang DERBY lawan ${team(opp).name}! Fans dan pemasukan 2x lipat (+${rupiah(160)})`);}
if(derby&&!win)news(`💔 Kalah DERBY dari ${team(opp).name}, morale tim anjlok`);
S.fans+=fans;
if(opp in S.riv){
addRiv(opp,2+(Math.min(my,their)===need-1?12:0)+(S.h2h[opp]&&S.h2h[opp]!==(win?"W":"L")?10:0));
S.h2h[opp]=win?"W":"L";
}
squad().forEach(p=>{if(p.out>0&&--p.out===0){delete S.sub[p.role];news(`✅ ${p.name} sudah bisa bermain lagi`);}});
if(derby||kind==="po"||(kind==="intl"&&stage!=="g")||(!win&&gap>=3))S.queue.push({type:"interview",opp,win,ctx:derby?"derby":kind==="reg"?"upset":kind});
mood();
}
/* ---------- 3. Wawancara ---------- */
const QUESTIONS={
derby:[["Derby panas barusan! Apa pesanmu untuk fans mereka?","Derby ini bikin satu arena bergetar. Komentarmu?"]],
po:[["Ini babak playoff. Seberapa siap timmu melangkah lebih jauh?"]],
intl:[["Seluruh Indonesia menonton. Apa kata-katamu di panggung dunia?"]],
upset:[["Banyak yang kaget kalian kalah. Apa yang sebenarnya terjadi?"]]
};
const TONES=[["humble","🙏","Rendah Hati"],["pro","💼","Profesional"],["trash","🔥","Trash Talk"]];
function answer(q,tone){
const o=team(q.opp).name,w=q.win,fx={morale:0,fans:0,riv:0,press:0,chem:0};
if(tone==="humble"){fx.morale=4;fx.fans=.01;fx.riv=-5;fx.press=.4;}
if(tone==="pro"){fx.morale=2;fx.fans=.005;fx.chem=4;}
if(tone==="trash"){fx.morale=w?8:3;fx.fans=w?.04:.02;fx.riv=20;fx.press=w?-.8:-1.3;fx.chem=w?0:-4;}
const head={
humble:w?`"${o} lawan yang berat," coach merendah usai menang`:`Coach legawa: "Kami belajar dari ${o}" 👏`,
pro:w?`Coach: "Fokus kami sudah ke match berikutnya"`:`Coach: "Evaluasi dulu, tidak ada yang perlu disalahkan"`,
trash:w?`🔥 PANAS! Coach sindir ${o}: "Segitu doang?"`:`🔥 Kalah tapi galak! Coach: "${o} cuma hoki"`
}[tone];
S.morale+=fx.morale;S.chem+=fx.chem;S.fans*=1+fx.fans;S.pressure=fx.press;addRiv(q.opp,fx.riv);mood();news("🎙️ "+head);
const sign=v=>(v>0?"+":"")+v;
const rows=[["Morale pemain",sign(fx.morale)],["Fans",`+${(fx.fans*100).toFixed(1)}%`],["Chemistry",sign(fx.chem)],
["Rivalitas",q.opp in S.riv?sign(fx.riv):"tidak berlaku"],["Mental match berikutnya",fx.press>0?`tenang, kekuatan +${fx.press}`:fx.press<0?`tertekan, kekuatan ${fx.press}`:"normal"]];
return{title:head,rows};
}
/* ---------- 4. Event pemain ---------- */
const EVENTS={
sakit:{ic:"🤒",t:"Pemain Sakit",d:n=>`${n} demam tinggi menjelang match.`,o:[
["Istirahat total","Absen 2 match, stamina +10",{out:2,stamina:10}],
["Panggil dokter","Rp100 jt, absen 1 match",{cash:-100,out:1}],
["Paksa main","Stamina -15, morale -6",{stamina:-15,morale:-6}]]},
cedera:{ic:"🤕",t:"Cedera Pergelangan",d:n=>`${n} merasakan nyeri di tangan setelah scrim.`,o:[
["Rehab profesional","Rp200 jt, absen 1 match",{cash:-200,out:1}],
["Istirahat biasa","Absen 2 match",{out:2}],
["Tetap main","Stamina -20, Mekanik pemain -2",{stamina:-20,mek:-2}]]},
homesick:{ic:"🏡",t:"Homesick",d:n=>`${n} kangen rumah dan susah fokus.`,o:[
["Izinkan pulang","Absen 1 match, morale +8",{out:1,morale:8}],
["Undang keluarga","Rp80 jt, morale +10",{cash:-80,morale:10}],
["Minta tetap fokus","Morale -8",{morale:-8}]]},
gaji:{ic:"💸",t:"Minta Naik Gaji",d:n=>`${n} merasa layak dibayar lebih.`,o:[
["Setujui +20%","Gaji naik, morale +8",{sal:1.2,morale:8}],
["Tawar +10%","Gaji naik sedikit, morale +1",{sal:1.1,morale:1}],
["Tolak","Morale -10, chemistry -4",{morale:-10,chem:-4}]]},
viral:{ic:"📱",t:"Viral di TikTok",d:n=>`Video ${n} tembus jutaan views!`,o:[
["Bikin konten lanjutan","Fans +6%, stamina -8",{fans:.06,stamina:-8}],
["Ambil endorse","Rp150 jt, fans +2%, chemistry -3",{cash:150,fans:.02,chem:-3}],
["Fokus latihan","Fans +1%, Mekanik +1",{fans:.01,mek:1}]]},
scrim:{ic:"🕵️",t:"Scrim Bocor",d:()=>`Strategi draft tim bocor ke lawan.`,o:[
["Rombak strategi","Stamina -10",{stamina:-10}],
["Sewa konsultan","Rp120 jt, chemistry +3",{cash:-120,chem:3}],
["Biarkan saja","Kekuatan -1 di match berikutnya",{press:-1}]]},
berantem:{ic:"😤",t:"Pemain Berantem",d:n=>`${n} adu mulut dengan rekan setim. Chemistry turun 10!`,pre:{chem:-10},o:[
["Mediasi coach","Chemistry +8, stamina -5",{chem:8,stamina:-5}],
["Bonding trip","Rp150 jt, chemistry +15, morale +5",{cash:-150,chem:15,morale:5}],
["Denda keduanya","Kas +30 jt, morale -8",{cash:30,morale:-8}]]}
};
function applyFx(fx,p){
["cash","morale","chem","stamina"].forEach(k=>{if(fx[k])S[k]+=fx[k]});
if(fx.press)S.pressure=fx.press;if(fx.fans)S.fans*=1+fx.fans;
if(p){if(fx.mek)p.mek=clamp(p.mek+fx.mek,1,99);if(fx.sal)p.sal=Math.round(p.sal*fx.sal);if(fx.out){p.out=fx.out;delete S.sub[p.role];}}
mood();
}
function rollEvent(){
if(Math.random()>.65)return;
const ready=myTeam().roster.filter(p=>!p.out);if(!ready.length)return;
const key=rnd(Object.keys(EVENTS)),p=rnd(ready);
if(EVENTS[key].pre)applyFx(EVENTS[key].pre);
S.queue.push({type:"event",key,uid:p.uid});
}
/* Susunan yang benar-benar bermain (pemain absen diganti cadangan) */
function subFor(role){
const f=S.sub[role]&&findPlayer(S.sub[role]);
return f&&(f.where==="bench"||f.where==="academy")&&!f.p.out?f.p:null;
}
function lineup(t){
if(!S||!S.v4||t.id!==S.myId||!S.teams.includes(t))return t.roster;
return t.roster.map(p=>{
const s=p.out>0&&subFor(p.role);if(!s)return p;
return s.role===p.role?s:{...s,role:p.role,mek:s.mek-6,mak:s.mak-6,tf:s.tf-6,men:s.men-6};
});
}
function needSub(){
const picked=new Set();
return myTeam().roster.filter(p=>{if(!p.out)return false;const s=subFor(p.role);if(!s||picked.has(s.uid))return true;picked.add(s.uid);return false;});
}
/* true = boleh bertanding. Kalau belum ada pengganti, popup wajib pilih dibuka */
function ready(){
if(!needSub().length)return true;
S.queue=S.queue.filter(q=>q.type!=="sub");S.queue.unshift({type:"sub"});renderPop();return false;
}
/* ---------- Siklus mingguan tambahan ---------- */
function weekExtras(){
S.stamina+=9;S.chem+=1;S.morale+=S.morale<70?3:S.morale>70?-2:0;mood();
if(S.day<S.schedule.length)rollEvent();
}
/* ---------- 6. Sejarah ---------- */
function recordSeason(){
if(S.history.some(h=>h.season===S.season))return;
const c=champion(),tbl=standings(),rank=tbl.findIndex(x=>x.id===S.myId)+1;
let best=null,bv=-1;
S.teams.forEach(t=>{const r=tbl.find(x=>x.id===t.id);t.roster.forEach(p=>{const v=ovr(p)+r.w*1.2+(t.id===c?5:0)+Math.random()*4;if(v>bv){bv=v;best=`${p.name} (${t.tag})`;}});});
S.history.push({season:S.season,champ:team(c).name,rank,mvp:best,msc:"-",m:"-"});
if(c===S.myId)S.trophies.push({season:S.season,name:"Juara MPL Indonesia"});
}
function viewHistory(){
return head("Sejarah & Trofi")+`<div class="body cols" data-scroll="hist"><div class="col" data-scroll="h1"><h2>Lemari trofi (${S.trophies.length})</h2>${S.trophies.length?S.trophies.slice().reverse().map(t=>`<div class="card row"><span style="font-size:24px">🏆</span><div><b>${esc(t.name)}</b><div class="muted">Season ${t.season}</div></div></div>`).join(""):'<div class="card muted">Belum ada trofi.</div>'}</div>
<div class="col wide" data-scroll="h2"><h2>Riwayat season</h2>${S.history.length?S.history.slice().reverse().map(h=>`<div class="card"><b>Season ${h.season}</b><div>Juara MPL: <b>${esc(h.champ)}</b></div><div>Posisi timmu (regular): <b>#${h.rank}</b></div><div>MVP: ${esc(h.mvp)}</div><div class="muted">Juara MSC: ${esc(h.msc)} · Juara M-Series: ${esc(h.m)}</div></div>`).join(""):'<div class="card muted">Riwayat muncul setelah juara MPL pertama ditentukan.</div>'}</div></div>`;
}
/* ---------- 5. Internasional ---------- */
const INTL={msc:{name:"MSC",win:8000,second:4000,semi:1500,join:500,fans:.3},m:{name:"M-Series",win:20000,second:9000,semi:3000,join:1000,fans:.6}};
const runnerUp=()=>{const r=S.po.res.gf;return r[0]>r[1]?who4("W:lbf"):who4("W:ubf")};
const nextIntl=()=>!champion()?null:!S.world.msc?"msc":!S.world.m?"m":null;
const intlLive=()=>S.intl&&!S.intl.done;
const intlNext=()=>intlLive()?S.intl.list.findIndex(x=>x.sa===null):-1;
function startIntl(type){
if(intlLive()||nextIntl()!==type)return;
const local=type==="msc"?[champion(),runnerUp()]:[champion()];
const others=FOREIGN.map(t=>t.id).sort(()=>Math.random()-.5),groups=[[],[]];
local.forEach((id,i)=>groups[i%2].push(id));
others.forEach(id=>groups[groups[0].length<=groups[1].length?0:1].push(id));
const list=[];
groups.forEach((g,gi)=>g.forEach((a,i)=>g.slice(i+1).forEach(b=>list.push({stage:"g",g:gi,a,b,bo:3,sa:null,sb:null,label:`${INTL[type].name} · Grup ${"AB"[gi]}`}))));
list.sort(()=>Math.random()-.5);
S.intl={type,groups,list,done:false,champ:null};
if(local.includes(S.myId)){S.cash+=INTL[type].join;news(`✈️ Timmu tampil di ${INTL[type].name}! Uang partisipasi ${rupiah(INTL[type].join)}`);}
else{while(intlLive())simIntl(true);}
save();render();
}
function groupTable(gi){
const r=S.intl.groups[gi].map(id=>({id,w:0,l:0,d:0}));
S.intl.list.filter(m=>m.stage==="g"&&m.g===gi&&m.sa!==null).forEach(m=>{
const A=r.find(x=>x.id===m.a),B=r.find(x=>x.id===m.b);A.d+=m.sa-m.sb;B.d+=m.sb-m.sa;
if(m.sa>m.sb){A.w++;B.l++}else{B.w++;A.l++}
});
return r.sort((a,b)=>b.w-a.w||b.d-a.d||strength(team(b.id))-strength(team(a.id)));
}
function intlResult(i,sa,sb){
const I=S.intl,m=I.list[i],derby=derbyPair(m.a,m.b);m.sa=sa;m.sb=sb;
if(m.a===S.myId||m.b===S.myId){const mineA=m.a===S.myId;afterMySeries(mineA?m.b:m.a,mineA?sa:sb,mineA?sb:sa,m.bo,"intl",derby,m.stage);}
if(I.list.some(x=>x.sa===null))return;
const nm=INTL[I.type].name,add=(stage,a,b,bo,label)=>I.list.push({stage,a,b,bo,sa:null,sb:null,label:`${nm} · ${label}`});
if(m.stage==="g"){const A=groupTable(0),B=groupTable(1);add("sf",A[0].id,B[1].id,5,"Semifinal 1");add("sf",B[0].id,A[1].id,5,"Semifinal 2");}
else if(m.stage==="sf"){const w=I.list.filter(x=>x.stage==="sf").map(x=>x.sa>x.sb?x.a:x.b);add("f",w[0],w[1],7,"Grand Final");}
else finishIntl();
}
function finishIntl(){
const I=S.intl,f=I.list[I.list.length-1],champ=f.sa>f.sb?f.a:f.b,second=champ===f.a?f.b:f.a,c=INTL[I.type];
I.done=true;I.champ=champ;S.world[I.type]=champ;
const h=S.history.find(x=>x.season===S.season);if(h)h[I.type]=team(champ).name;
news(`🌍 ${team(champ).name} juara ${c.name}!`);
const semi=I.list.some(x=>x.stage==="sf"&&(x.a===S.myId||x.b===S.myId));
const prize=champ===S.myId?c.win:second===S.myId?c.second:semi?c.semi:0;
if(prize){S.cash+=prize;const g=S.fans*(champ===S.myId?c.fans:c.fans/4)+(champ===S.myId?200000:20000);S.fans+=g;news(`💰 Hadiah ${c.name} ${rupiah(prize)}, fans +${fmtFans(g)}`);}
if(champ===S.myId){S.trophies.push({season:S.season,name:I.type==="m"?"Juara Dunia M-Series":"Juara MSC"});S.queue.push({type:"world",name:c.name});}
}
function simIntl(silent){
const i=intlNext();if(i<0||S.series)return;
const m=S.intl.list[i];
if((m.a===S.myId||m.b===S.myId)&&!ready())return;
intlResult(i,...playSeries(m.a,m.b,m.bo));
if(!silent){save();render();}
}
function skipToMine(){
let i;while((i=intlNext())>=0){const m=S.intl.list[i];if(m.a===S.myId||m.b===S.myId)break;simIntl(true);}
save();render();
}
const amIn=()=>{const I=S.intl,m=I.list[I.list.length-1];if(I.list.some(x=>x.sa===null&&(x.a===S.myId||x.b===S.myId)))return true;return m.stage==="g"&&I.groups.flat().includes(S.myId)&&I.list.some(x=>x.sa===null)};
function intlCard(m){return `<div class="card" style="margin-bottom:5px"><div class="muted">${m.label} · BO${m.bo}</div>${matchRow({a:m.a,b:m.b,sa:m.sa,sb:m.sb})}</div>`}
function offseasonBox(){
const c=champion(),exp=squad().filter(p=>ctShow(p)<=0),n=nextIntl();
if(intlLive()){
const m=S.intl.list[intlNext()],mineM=m.a===S.myId||m.b===S.myId;
return intlCard(m)+(mineM?playButtons("iplay")
:`<button class="primary" data-act="isim">▶ Simulasikan Match</button><button data-act="${amIn()?"iskip":"iall"}" style="width:100%;margin-top:5px">⏩ ${amIn()?"Lompat ke match timmu":"Simulasikan sampai selesai"}</button>`);
}
const warn=exp.length?`<p class="lose">Kontrak habis: ${exp.map(p=>esc(p.name)).join(", ")}. Perpanjang di Roster.</p>`:"";
const qualify=n&&(n==="msc"?[c,runnerUp()]:[c]).includes(S.myId);
return `<div class="card" style="text-align:center;border-color:var(--gold)"><b style="font-size:15px">🏆 ${esc(team(c).name)} juara MPL!</b>
${n?`<p>${qualify?`Timmu lolos ke ${INTL[n].name}!`:`Timmu tidak lolos ke ${INTL[n].name}.`}</p><button class="primary" data-intl="${n}" style="margin-top:5px">${qualify?"✈️ Mulai "+INTL[n].name:"Simulasikan "+INTL[n].name}</button>`
:`<p>MSC: <b>${esc(team(S.world.msc).name)}</b><br>M-Series: <b>${esc(team(S.world.m).name)}</b></p>${warn}<button class="primary" data-act="season" style="margin-top:5px">Lanjut Season Berikutnya</button>`}</div>`;
}
function intlView(){
if(!S.intl)return"";
const I=S.intl,nm=INTL[I.type].name;
return `<h2>🌍 ${nm}${I.done?` · Juara ${esc(team(I.champ).name)}`:""}</h2><div class="two">${[0,1].map(g=>`<div class="card"><b>Grup ${"AB"[g]}</b>${groupTable(g).map((r,i)=>`<div class="row ${r.id===S.myId?"me":""}" style="padding:2px 0">${badge(team(r.id),1)}<span class="grow">${i+1}. ${esc(team(r.id).name)}</span><b>${r.w}-${r.l}</b></div>`).join("")}</div>`).join("")}</div><div class="grid ko">${I.list.filter(m=>m.stage!=="g").map(intlCard).join("")}</div><h2>MPL Playoff</h2>`;
}
/* ---------- Offseason: umur, pensiun, rookie, meta ---------- */
function rookie(role,o,from){
const p=newYouth(role);const d=o-ovr(p);STATS.forEach(([k])=>p[k]=clamp(p[k]+d,30,95));
p.from=from;p.age=18+rint(0,1);p.sal=salaryFor(p);return p;
}
function agePlayers(){
const retired=[],quit=p=>p.age>=27&&Math.random()<(p.age-26)*.12;
[...S.teams.flatMap(t=>t.roster),...S.bench,...S.fa,...S.academy].forEach(p=>{
p.age++;p.out=0;
const k=rnd(STATS)[0];if(p.age<=22)p[k]=Math.min(99,p[k]+2);else if(p.age>=28)p[k]=Math.max(40,p[k]-2);
});
S.teams.filter(t=>t.id!==S.myId).forEach(t=>t.roster.forEach(p=>{if(p.age<=25)STATS.forEach(([k])=>p[k]=Math.min(95,p[k]+rint(0,2)));})); // tim AI juga berkembang
S.bench=S.bench.filter(p=>!quit(p)||!retired.push(p.name));
myTeam().roster.forEach((p,i)=>{if(quit(p)){retired.push(p.name);myTeam().roster[i]=fillMine(i);}});
S.teams.filter(t=>t.id!==S.myId).forEach(t=>t.roster.forEach((p,i)=>{if(quit(p)){retired.push(p.name);t.roster[i]=rookie(ROLES[i],Math.max(74,ovr(p)-rint(0,6)),t.name);t.roster[i].ct=2;}}));
S.fa=S.fa.filter(p=>!quit(p)||!retired.push(p.name));
S.academy=S.academy.map(p=>p.age>22?newYouth(p.role):p);
const fresh=ROLES.map(r=>rookie(r,rint(62,76),"Free agent"));fresh.forEach(p=>S.fa.push(p));
return{retired,fresh:fresh.map(p=>`${p.name} (${p.role}, ${ovr(p)})`)};
}
function offseasonExtras(){
const r=agePlayers();newMeta();
S.world={};S.intl=null;S.sub={};S.stamina=85;S.pressure=0;Object.keys(S.riv).forEach(k=>S.riv[k]=Math.round(S.riv[k]*.8));
S.queue.push({type:"offseason",...r});
r.retired.slice(0,4).forEach(n=>news(`👴 ${n} pensiun`));news("🆕 Season baru: meta diacak ulang");
}
/* ---------- Popup ---------- */
let popResult=null;
const popShell=(title,body,foot="",cls="")=>`<div class="pop ${cls}"><div class="pophead"><b class="grow">${title}</b><button data-pop="close" aria-label="Tutup">✕</button></div><div class="popbody">${body}</div>${foot?`<div class="popfoot">${foot}</div>`:""}</div>`;
const ok='<button class="primary" data-pop="ok">Lanjut</button>';
function popHTML(q){
if(popResult)return popShell("Dampak jawabanmu",`<p style="margin-bottom:6px"><b>${esc(popResult.title)}</b></p><div class="card">${popResult.rows.map(([a,b])=>`<div class="row"><span class="grow">${a}</span><b>${b}</b></div>`).join("")}</div>`,ok);
if(q.type==="patch"){
const col=(t,l,c)=>`<div><h2>${t}</h2>${l.map(([h,a,b])=>`<div class="card row"><div class="grow"><b>${h}</b><div class="muted">${roleOf(h)}</div></div><b class="${c}">${a} → ${b}</b></div>`).join("")||'<div class="muted">Tidak ada.</div>'}</div>`;
return popShell(`🛠️ PATCH UPDATE · Week ${q.week}`,`<div class="two">${col("⬆ Buff",q.buff,"win")}${col("⬇ Nerf",q.nerf,"lose")}</div>`,ok,"full");
}
if(q.type==="interview"){
const list=QUESTIONS[q.ctx]?QUESTIONS[q.ctx][0]:QUESTIONS.po[0],text=list[(q.opp.length+S.day)%list.length];
return popShell("🎙️ Wawancara Wartawan",`<p class="muted">${q.win?"Usai menang":"Usai kalah"} lawan ${esc(team(q.opp).name)}</p><p style="font-size:15px;margin:6px 0"><b>"${text}"</b></p><div class="choices">${TONES.map(([k,i,n])=>`<button data-tone="${k}"><span style="font-size:22px">${i}</span><br><b>${n}</b></button>`).join("")}</div>`);
}
if(q.type==="event"){
const e=EVENTS[q.key],p=findPlayer(q.uid).p;
return popShell(`${e.ic} ${e.t}`,`<p style="font-size:14px;margin-bottom:6px">${e.d("<b>"+esc(p.name)+"</b>")}</p><div class="muted" style="margin-bottom:6px">Kas ${rupiah(S.cash)} · Morale ${S.morale} · Chemistry ${S.chem} · Stamina ${S.stamina}</div><div class="choices">${e.o.map(([n,d,fx],i)=>`<button data-choice="${i}" ${fx.cash<0&&S.cash<-fx.cash?"disabled":""}><b>${n}</b><br><span class="muted">${d}</span></button>`).join("")}</div>`);
}
if(q.type==="sub"){
const used=new Set(myTeam().roster.filter(p=>p.out).map(p=>S.sub[p.role]).filter(Boolean));
return popShell("🔄 Wajib Pilih Pengganti",needSub().map(p=>`<h2>${p.role}: ${esc(p.name)} absen ${p.out} match</h2><div class="choices">${[...S.bench.filter(b=>!b.out),...S.academy.filter(a=>a.role===p.role)].filter(c=>!used.has(c.uid)).map(c=>`<button data-subrole="${p.role}" data-subid="${c.uid}"><b>${esc(c.name)}</b> · ${ovr(c)}<br><span class="muted">${S.academy.includes(c)?"Akademi":"Cadangan"} · ${c.role}${c.role!==p.role?" (beda role -6)":""}</span></button>`).join("")}</div>`).join(""),"<div class='muted'>Match tidak bisa dimulai sebelum pengganti dipilih.</div>");
}
if(q.type==="world")return popShell("",`<div style="text-align:center"><div style="font-size:min(84px,18dvh)">🏆</div><h1>JUARA <span>${q.name==="M-Series"?"DUNIA":"MSC"}</span></h1><p style="font-size:17px"><b>${esc(myTeam().name)}</b></p><p>Juara ${q.name} · Season ${S.season}</p><p class="muted">Trofi tersimpan di menu Sejarah.</p></div>`,ok,"full world");
if(q.type==="offseason")return popShell("📅 Offseason",`<div class="two"><div><h2>Pensiun</h2><div class="card">${q.retired.map(esc).join("<br>")||"Tidak ada."}</div></div><div><h2>Rookie baru</h2><div class="card">${q.fresh.map(esc).join("<br>")}</div></div></div><p class="muted">Umur pemain +1, kontrak berkurang 1 season, meta hero diacak ulang.</p>`,ok);
return popShell("Info","",ok);
}
function renderPop(){
const el=$("#pop");
if(S&&S.queue){while(S.queue[0]&&((S.queue[0].type==="event"&&!(f=>f&&(f.where==="main"||f.where==="bench"))(findPlayer(S.queue[0].uid)))||(S.queue[0].type==="sub"&&!needSub().length)))S.queue.shift();}
const q=S&&S.queue&&S.queue[0];
if(!q&&!popResult||view==="match"&&S&&S.series){el.style.display="none";return;}
el.style.display="flex";el.innerHTML=popHTML(q);
}
function popClick(d){
const q=S.queue[0];
if(popResult){popResult=null;S.queue.shift();}
else if(d.tone){popResult=answer(q,d.tone);}
else if(d.choice!==undefined){
const e=EVENTS[q.key],[n,desc,fx]=e.o[+d.choice],p=findPlayer(q.uid).p;
applyFx(fx,p);news(`${e.ic} ${e.t}: ${p.name} — ${n.toLowerCase()}`);S.queue.shift();
if(fx.out)S.queue.unshift({type:"sub"});
}
else if(d.subrole){S.sub[d.subrole]=+d.subid;}
else{ // tutup / lanjut
if(q.type==="event"){S.morale-=3;mood();news(`${EVENTS[q.key].ic} ${EVENTS[q.key].t} diabaikan, morale -3`);}
if(q.type==="interview")news("🎙️ Coach menolak diwawancarai");
S.queue.shift();
}
save();render();
}
/* ===== SOUND: WebAudio murni, tanpa file eksternal ===== */
const SND={ctx:null,master:null,noise:null,muted:false,last:{},voices:0};
try{SND.muted=localStorage.getItem("mplMuted")==="1"}catch(e){}
function audioUnlock(){return; // UPDATE 7: suara dimatikan total
if(SND.ctx){if(SND.ctx.state==="suspended")SND.ctx.resume();return;}
const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
try{
SND.ctx=new AC();SND.master=SND.ctx.createGain();SND.master.gain.value=.24;SND.master.connect(SND.ctx.destination);
const len=SND.ctx.sampleRate*.5|0,buf=SND.ctx.createBuffer(1,len,SND.ctx.sampleRate),d=buf.getChannelData(0);
for(let i=0;i<len;i++)d[i]=Math.random()*2-1;SND.noise=buf;
}catch(e){SND.ctx=null;}
}
function tone(f0,f1,delay,dur,type,vol){
const c=SND.ctx,t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();
o.type=type;o.frequency.setValueAtTime(Math.max(1,f0),t);
if(f1!==f0)o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t+dur);
g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
o.connect(g);g.connect(SND.master);o.start(t);o.stop(t+dur+.05);
SND.voices++;o.onended=()=>SND.voices--;
}
function boom(delay,dur,vol,freq){
const c=SND.ctx,t=c.currentTime+delay,s=c.createBufferSource(),g=c.createGain(),f=c.createBiquadFilter();
s.buffer=SND.noise;s.loop=true;f.type="lowpass";f.frequency.value=freq;
g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
s.connect(f);f.connect(g);g.connect(SND.master);s.start(t);s.stop(t+dur+.05);
SND.voices++;s.onended=()=>SND.voices--;
}
function sfx(name){return; // UPDATE 7: tidak ada suara sama sekali
if(SND.muted)return;audioUnlock();
const c=SND.ctx;if(!c||c.state!=="running"||!SND.noise)return;
const now=performance.now(),gap=name==="kill"?110:name==="click"?60:180;
if(now-(SND.last[name]||0)<gap)return;SND.last[name]=now;
if(SND.voices>7&&(name==="kill"||name==="click"))return;
switch(name){
case"click":tone(760,520,0,.06,"square",.10);break;
case"ban":tone(300,120,0,.16,"sawtooth",.16);boom(0,.1,.06,900);break;
case"pick":tone(440,440,0,.07,"triangle",.16);tone(660,660,.07,.1,"triangle",.16);break;
case"count":tone(980,980,0,.07,"square",.12);break;
case"start":tone(220,660,0,.3,"sawtooth",.14);tone(440,880,.12,.25,"triangle",.14);boom(0,.25,.08,1400);break;
case"first":boom(0,.18,.2,700);tone(180,60,0,.22,"square",.2);tone(1200,300,.02,.18,"sawtooth",.12);break;
case"kill":boom(0,.07,.14,2200);tone(240,90,0,.09,"square",.16);break;
case"turtle":tone(392,392,0,.12,"triangle",.18);tone(523,523,.11,.14,"triangle",.18);tone(659,659,.24,.22,"triangle",.16);boom(0,.2,.06,600);break;
case"lord":tone(262,262,0,.14,"triangle",.2);tone(392,392,.13,.14,"triangle",.2);tone(523,523,.26,.16,"triangle",.2);tone(784,784,.4,.34,"triangle",.18);boom(0,.4,.12,400);break;
case"turret":boom(0,.22,.18,1000);tone(320,80,0,.2,"sawtooth",.14);break;
case"throne":boom(0,.55,.26,500);tone(160,40,0,.5,"sine",.24);boom(.1,.4,.14,250);break;
case"victory":[523,659,784,1047].forEach((f,i)=>tone(f,f,i*.13,.22,"triangle",.2));tone(1047,1568,.55,.4,"triangle",.16);break;
case"defeat":[440,349,294,220].forEach((f,i)=>tone(f,f,i*.18,.3,"sine",.2));tone(110,55,.7,.5,"sine",.16);break;
}
}
function setMute(m){SND.muted=m;try{localStorage.setItem("mplMuted",m?"1":"0")}catch(e){}const b=$("#mutebtn");if(b)b.textContent=m?"🔇":"🔊";}
/* ===== MODE MATCH: MANUAL vs AUTO AI NONTON (ingat pilihan terakhir) ===== */
const MODEKEY="mplMatchMode_v1";let matchMode="manual";
try{matchMode=localStorage.getItem(MODEKEY)==="auto"?"auto":"manual"}catch(e){}
function setMatchMode(m){matchMode=m;try{localStorage.setItem(MODEKEY,m)}catch(e){}}
/* ===== TAKTIK AI: memengaruhi rencana gerak di map (tersimpan di lock agar replay identik) ===== */
const TACTICS={
lord:{name:"Fokus Lord + Cover Gold Lane",lane:"Gold",obj:{lord:1.3,turtle:.9}},
turtle:{name:"Kuasai Turtle Early + Rotasi Mid",lane:"Mid",obj:{lord:1,turtle:1.35}},
push:{name:"Split Push EXP + Hindari Kontes",lane:"EXP",obj:{lord:.7,turtle:.7}},
fight:{name:"Teamfight Mid + Cari War",lane:"Mid",obj:{lord:1.2,turtle:1.2}},
late:{name:"Farm Aman sampai Late Game",lane:null,obj:{lord:.85,turtle:.8}}
};
function pickTactic(d,teams,c){
const ev=evalDraft(d,c,teams[c]),foe=evalDraft(d,other(c),teams[other(c)]);
const cc=d.picks[c].reduce((a,h)=>a+H(h).cc,0);
if(ev.phase.E>=3)return"turtle";
if(foe.phase.L>=3&&ev.phase.E>=2)return"push";
if(ev.phase.L>=3)return"late";
if(cc>=8)return"fight";
if(ev.score-foe.score>1.5)return"lord";
return rnd(Object.keys(TACTICS));
}
function aiReason(d,teams,h){
const [type,c]=ORDER[d.step],me=teams[c],foe=teams[other(c)],i=H(h),r=roleOf(h);
if(type==="ban"){
if(openRoles(d,other(c)).includes(r)&&pById(foe,r).heroes.includes(h))return`Ban ${h}, jangan kasih ${r} lawan hero andalannya.`;
if(d.picks[c].some(x=>i.beats.includes(x)))return`Ban ${h}, hero ini meng-counter pick kita.`;
if(i.pow>=86)return`Ban ${h}, tier S meta terlalu berbahaya.`;
return`Ban ${h}, mengamankan komposisi kita.`;
}
const p=pById(me,r);
if(p.heroes.includes(h))return`Pick ${h}, hero andalan ${p.name}.`;
const cnt=d.picks[other(c)].find(x=>i.beats.includes(x));
if(cnt)return`Pick ${h}, counter ${cnt} lawan.`;
if(i.dmg==="M"&&!d.picks[c].some(x=>H(x).dmg==="M"))return`Pick ${h}, menambah damage magic.`;
if(d.picks[c].reduce((a,x)=>a+H(x).tank,0)<4&&i.tank>=2)return`Pick ${h}, mempertebal frontline.`;
if(d.picks[c].reduce((a,x)=>a+H(x).cc,0)<5&&i.cc>=2)return`Pick ${h}, menambah crowd control.`;
return`Pick ${h}, nilai meta terbaik tersisa.`;
}
/* ===== UPDATE 6: RASI TAMPILAN (Otomatis / 16:9 Landscape / 9:16 Portrait) — tersimpan di save ===== */
const RATIOKEY="mplRatio_v1";
const ratio=()=>((S&&S.ratio)||(()=>{try{return localStorage.getItem(RATIOKEY)}catch(e){return null}})())||"auto";
const ratioPick=(a,b,c)=>`<div class="ratio-pick" role="group" aria-label="Rasio tampilan">${[["auto",a],["land",b],["port",c]].map(([k,n])=>`<button data-ratio="${k}" class="${ratio()===k?"on":""}" title="${k==="auto"?"Otomatis: ikut orientasi HP":k==="land"?"Kunci 16:9 Landscape":"Kunci 9:16 Portrait"}">${n}</button>`).join("")}</div>`;
function setRatio(r){
if(S){S.ratio=r;save();}
try{localStorage.setItem(RATIOKEY,r)}catch(e){}
applyRatio();
document.querySelectorAll("[data-ratio]").forEach(b=>b.classList.toggle("on",b.dataset.ratio===r));
const cv=$("#mapcv");if(cv)sizeCanvas(cv); // hanya resize kanvas, match tetap jalan
}
/* Kelas di <html> menentukan tata letak: port/land (efektif), narrow/wide/short (ukuran kotak game), lock16/lock9 */
function applyRatio(){
const r=ratio(),iw=Math.max(1,window.innerWidth),ih=Math.max(1,window.innerHeight),physPort=ih>iw;
const port=r==="port"||(r==="auto"&&physPort);
let bw=iw,bh=ih;
if(r==="land"){bw=Math.min(iw,ih*16/9);bh=Math.min(ih,iw*9/16);}
if(r==="port"){bw=Math.min(iw,ih*9/16);bh=Math.min(ih,iw*16/9);}
const cl=document.documentElement.classList;
cl.toggle("port",port);cl.toggle("land",!port);
cl.toggle("narrow",bw<=700);cl.toggle("wide",bw>=701);cl.toggle("short",bh<=460);cl.toggle("tiny",bh<300);
cl.toggle("lock16",r==="land");cl.toggle("lock9",r==="port");
}
window.addEventListener("resize",()=>{applyRatio();const cv=$("#mapcv");if(cv)sizeCanvas(cv);});
window.addEventListener("orientationchange",()=>setTimeout(applyRatio,120));
/* ===== UPDATE 7: PANEL MENU (pengganti bar atas) ===== */
function openMenu(){
const ov=$("#menuov");if(!ov)return;
ov.innerHTML=`<div class="menupanel"><h2><span>☰ MENU</span><button data-act="menuclose" aria-label="Tutup menu">✕</button></h2>
<div class="menu-grid">${MENU.map(([k,i,n])=>`<button class="${k===view?"on":""}" data-nav="${k}"><span>${i}</span>${n}</button>`).join("")}</div></div>`;
ov.classList.add("open");
}
function closeMenu(){const ov=$("#menuov");if(ov){ov.classList.remove("open");ov.innerHTML="";}}
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMenu();});
document.addEventListener("click",e=>{ // pencet di luar panel = tutup
const ov=$("#menuov");if(!ov||!ov.classList.contains("open"))return;
if(e.target.closest(".menupanel")||e.target.closest('[data-act="menu"]'))return;
closeMenu();
});
/* ===== EVENT ===== */
document.addEventListener("click",e=>{
const b=e.target.closest("button");if(!b||b.disabled)return;
const d=b.dataset;
if(d.mute!==undefined){setMute(!SND.muted);if(!SND.muted)sfx("click");return;}
if(d.ratio){setRatio(d.ratio);sfx("click");return;}
if(d.act==="menu"){openMenu();return;}
if(d.act==="menuclose"){closeMenu();return;}
if(!d.hero)sfx("click");
if(b.closest("#pop"))return popClick(d);
if(d.intl)startIntl(d.intl);
else if(d.act==="isim")simIntl();
else if(d.act==="iskip")skipToMine();
else if(d.act==="iall"){while(intlLive())simIntl(true);save();render();}
else if(d.act==="iplay"){const i=intlNext();if(i>=0&&!S.series&&ready()){const mode=d.mode||matchMode;setMatchMode(mode);const m=S.intl.list[i];startSeries("intl",i,m.a,m.b,m.bo,mode==="auto");}}
else if(d.pick){const t=baseTeams();startGame(t,d.pick,null,0);}
else if(d.nav){closeMenu();view=d.nav;if(view==="roster")viewTeam=S.myId;render();if(view==="sched")$("#today")?.scrollIntoView({block:"nearest"});}
else if(d.icon){setup.icon=d.icon;render();}
else if(d.budget){setup.budget=d.budget;render();}
else if(d.act==="custom"){const pick={};ROLES.forEach(r=>pick[r]=market(r)[0].name);setup={mode:"custom",name:"",tag:"",color:"#e5263d",icon:ICONS[0],budget:"normal",pick};render();}
else if(d.act==="back"){setup={mode:null};render();}
else if(d.act==="create")createCustom();
else if(d.act==="sim")simulateDay();
else if(d.act==="play"){
if(S.series||!ready())return;
const mode=d.mode||matchMode;setMatchMode(mode);
if(S.po){const n=poNext();startSeries("po",n[0],who4(n[3]),who4(n[4]),n[2],mode==="auto");}
else{const m=S.schedule[S.day].find(mine);startSeries("reg",null,m.a,m.b,3,mode==="auto");}
}
else if(d.act==="resume"){view="match";render();}
else if(d.hero){if(S.series&&!S.series.auto&&ORDER[S.series.draft.step]&&ORDER[S.series.draft.step][1]===myColor(S.series))draftStep(d.hero);}
else if(d.filter){filter=d.filter;render();}
else if(d.speed){speed=+d.speed;if(S&&S.series&&S.series.live&&$("#mapcv")){document.querySelectorAll("[data-speed]").forEach(b=>b.classList.toggle("on",+b.dataset.speed===speed));}else render();}
else if(d.act==="pause"){paused=!paused;b.textContent=paused?"▶":"⏸";b.classList.toggle("on",paused);persistLive();if(mapSim)refreshPanels(mapSim);}
else if(d.act==="dpause"){draftPaused=!draftPaused;render();}
else if(d.act==="takeover"){const x=S.series;if(x&&x.auto){x.auto=false;draftPaused=false;setMatchMode("manual");save();render();}}
else if(d.act==="info"){showInfo=!showInfo;render();}
else if(d.act==="live")startLive();
else if(d.act==="skip")finishGame();
else if(d.act==="next")nextGame();
else if(d.act==="quick")quickSeries();
else if(d.act==="close")closeSeries();
else if(d.act==="po")startPlayoff();
else if(d.act==="simpo")simPO();
else if(d.act==="simall"){while(poNext())simPO();}
else if(d.act==="season"){newSeason();save();render();}
else if(d.act==="reset"&&confirm("Hapus save dan mulai dari awal?")){try{localStorage.removeItem(KEY)}catch(err){}S=null;popResult=null;mapSim=null;setup={mode:null};render();}
else if(d.rf){roleFilter=d.rf;render();}
else if(d.nego||d.renew)openNego(d.nego||d.renew);
else if(d.buy){const f=findPlayer(d.buy),fee=feeFor(f.p,f.where),sal=Math.round(salaryFor(f.p)*1.1/5)*5;
if(confirm(`Beli ${f.p.name}: ${fee?rupiah(fee):"gratis"}, gaji ${rupiah(sal)}/minggu, 1 season?`)){sign(d.buy,fee,sal,1);render();}}
else if(d.sell){const f=findPlayer(d.sell);if(confirm(`Jual ${f.p.name} seharga ${rupiah(sellValue(f.p))}?`)){sell(d.sell);save();render();}}
else if(d.release){const f=findPlayer(d.release);if(confirm(`Lepas ${f.p.name}? Pesangon ${rupiah(ctShow(f.p)<=0?0:f.p.sal*2)}.`)){release(d.release);save();render();}}
else if(d.swap){swapStarter(d.swap);save();render();}
else if(d.promote){promote(d.promote);save();render();}
else if(d.years){nego.years=+d.years;drawModal();}
else if(d.act==="nclose"){nego=null;drawModal();}
else if(d.act==="noffer")offer(false);
else if(d.act==="ntake")offer(true);
else if(d.sponsor){if(!S.sponsor&&S.day<6){S.sponsor=d.sponsor;news("🤝 Kontrak sponsor "+SPONSORS.find(x=>x.id===d.sponsor).name);save();render();}}
else if(d.focus){if(!S.train.includes(d.focus)){S.train.push(d.focus);S.train.shift();save();render();}}
else if(d.up){const l=S.fac[d.up];if(l<3&&S.cash>=FAC_COST[l]){S.cash-=FAC_COST[l];S.fac[d.up]++;news(`🏗️ ${FAC[d.up][1]} naik ke level ${l+1}`);save();render();}}
else if(d.jstyle){S.jersey.style=d.jstyle;save();render();}
});
document.addEventListener("input",e=>{
const el=e.target,map={fName:"name",fTag:"tag",fColor:"color"};
if(map[el.id]){setup[map[el.id]]=el.value;updateSummary();}
else if(el.dataset.role){setup.pick[el.dataset.role]=el.value;updateSummary();}
else if(el.id==="teamSel"){viewTeam=el.value;render();}
else if(el.id==="nFee")nego.fee=el.value;
else if(el.id==="nSal")nego.sal=el.value;
else if(el.id==="jc1"||el.id==="jc2"){S.jersey[el.id.slice(1)]=el.value;save();$("#jprev").innerHTML=jerseySVG();} // tanpa render ulang agar picker tetap terbuka
});
/* Cegah zoom cubit / geser halaman (iOS) */
["gesturestart","dblclick"].forEach(n=>document.addEventListener(n,e=>e.preventDefault(),{passive:false}));
document.addEventListener("touchmove",e=>{if(e.touches.length>1)e.preventDefault();},{passive:false});
S=load();if(S){migrate();viewTeam=S.myId;save();}
applyRatio();
setMute(SND.muted);
render();
/* ===== UPDATE 4: LOADING SCREEN (sekali per sesi, tidak tiap pindah menu) ===== */
const LOAD_TIPS=["Tips: Roamer yang bagus bisa membuka map sebelum Turtle muncul.","Tips: Jangan war Lord kalau Jungler kamu masih mati.","Tips: Draft counter bisa mengalahkan tim dengan OVR lebih tinggi.","Tips: Lane kosong harus di-push, jangan semua numpuk di tengah.","Tips: Setelah menit 15 fokus buka turret lane, jangan farming terus.","Tips: Perhatikan countdown Turtle dan Lord di HUD pertandingan."];
(function(){
const el=$("#load");if(!el)return;
let seen=false;try{seen=sessionStorage.getItem("mplLoaded")==="1"}catch(e){}
if(seen){el.remove();return;}
const bar=$("#loadbar"),pct=$("#loadpct"),stat=$("#loadstat"),tipEl=$("#loadtip");
const stats=["Memuat tim...","Menyiapkan jadwal...","Memuat save..."];
let tip=0;tipEl.textContent=LOAD_TIPS[0];
const tipIv=setInterval(()=>{tipEl.textContent=LOAD_TIPS[++tip%LOAD_TIPS.length];},1500);
const t0=performance.now(),DUR=3400;
const iv=setInterval(()=>{
const k=Math.min(1,(performance.now()-t0)/DUR),p=Math.round(k*100);
bar.style.width=p+"%";pct.textContent=p+"%";
stat.textContent=stats[Math.min(2,Math.floor(k*3))];
if(k>=1){clearInterval(iv);clearInterval(tipIv);
setTimeout(()=>{el.classList.add("hide");setTimeout(()=>el.remove(),600);try{sessionStorage.setItem("mplLoaded","1")}catch(e){}},300);}
},90);
})();
