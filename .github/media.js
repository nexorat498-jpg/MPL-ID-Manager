"use strict";
// ============================================================
// MEDIA.JS — fitur MEDIA & FANS (Update 8) + KEJADIAN ACAK (Update 10).
// Prinsip: TIDAK mengubah logika game. media.js hanya:
//  - membaca data game (S, team(), derbyPair(), myTeam()) untuk nama & skor,
//  - menulis S.morale / S.chem / S.fans / S.cash / p.out saat wawancara/kejadian dijawab
//    (dibatasi: morale & chem 0-100, uang & fans tidak boleh minus),
//  - menyimpan berita & buku kejadian di kunci localStorage TERPISAH "mplMedia_v1"
//    (kunci save game mplManagerSave_v1 tidak disentuh/diubah).
// Match lama dari save lama tidak jadi berita: deteksi event-driven (observer
// di afterMySeries) — hanya match yang selesai SETELAH fitur aktif yang masuk.
//
// UPDATE 10:
//  - Tombol 📰 pindah ke bar atas (strip ikon kanan-atas, muncul di semua layar),
//    di kiri ikon ⚙️ pengaturan; titik merah saat ada berita belum dibuka.
//  - Kejadian acak: maksimal 1x per minggu (1 minggu = 2 matchday), peluang 25%
//    setelah match selesai, tidak mengulang event yang sama di 2 minggu berurutan.
//    Buku kejadian: lastEventWeek/lastEventId/pending dengan nilai default (save lama aman).
// ============================================================
(function(){
const MKEY="mplMedia_v1";
const CAP=60;
let M=null;
function loadM(){
let d=null;
try{d=JSON.parse(localStorage.getItem(MKEY));}catch(e){}
// field baru diberi nilai default agar save/buku lama tetap bisa dimuat
d=Object.assign({v:1,lastId:0,news:[],lastEventWeek:-1,lastEventId:null,pending:null,ckey:null},d||{});
if(!Array.isArray(d.news))d.news=[];
return d;
}
function saveM(){try{localStorage.setItem(MKEY,JSON.stringify(M))}catch(e){}}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function teamInfo(id){
try{const t=team(id);if(t)return{name:t.name,tag:t.tag||id,color:t.color||"#f5c451"};}catch(e){}
const t=(S&&S.teams||[]).find(x=>x.id===id);
return t?{name:t.name,tag:t.tag||id,color:t.color||"#f5c451"}:{name:String(id),tag:String(id),color:"#8b95ab"};
}
/* ---------- data berita & komentar fans ---------- */
const FANS=["FansBerat","MPLKost","BoysTurtle","AnakLane","RooferSejati","WatchPartyID","JagoanMid","KostTurun","FansSetia","OnAir_ID","LateGameSuffer","DraftNerd","CostreamAnab","PercayaDadakan"];
const WIN_C=[
"GG {OPP}! {ME} memang beda kelas hari ini 🔥",
"Draft {ME} dibaca {OPP} kok gagal terus, mantap analisnya",
"Jungler {ME} hari ini layak MVP, solid dari early",
"Nonton sampai tamat, worth it. {ME} MENANG!",
"{OPP} nggak jelek, {ME} cuma lebih siap. Respect",
"Wajah kost {OPP} di game terakhir... maaf ya 😅",
"Macro {ME} rapi, push-nya disiplin. Ini yang kubelajar",
"Objective control {ME} gila, {OPP} selalu telat rotasi"];
const LOSS_C=[
"Nonton {ME} kalah rasanya seperti ditusuk 💔",
"Draft {ME} bocor, {OPP} baca semuanya. Siapa analisnya?",
"Late game {ME} lemah, harus evaluasi item lagi",
"{OPP} deserved menang, jujur mereka solid banget",
"Kapan {ME} berhenti nge-feed di game 1...",
"Masih percaya {ME}, tapi sakit hati hari ini 😭",
"Rotasi {ME} keteledoran, {OPP} free kill terus",
"Semangat {ME}, kalah itu bagian dari proses (katanya)"];
const DERBY_WIN="DERBY SELESAI! {ME} menang atas {OPP}, gengsi aman 😤";
const DERBY_LOSS="Kalah derby dari {OPP}, sepanjang hari mendung ☁️";
const pick3=(arr,me,opp)=>{
const pool=arr.slice();const out=[];
for(let i=0;i<3&&pool.length;i++){const k=Math.random()*pool.length|0;out.push({name:FANS[Math.random()*FANS.length|0],text:pool.splice(k,1)[0].replace(/\{ME\}/g,me).replace(/\{OPP\}/g,opp)});}
return out;
};
/* ---------- UI: strip ikon bar atas + panel feed/wawancara/pengaturan/kejadian ---------- */
let feedEl=null,ivEl=null,evEl=null,setEl=null,newsBtn=null;
function ensureUI(){
if(feedEl)return;
const st=document.createElement("style");
st.textContent=`#mediastrip{position:fixed;top:calc(6px + env(safe-area-inset-top));right:calc(6px + env(safe-area-inset-right));z-index:15;display:flex;gap:6px;pointer-events:none}
#mediastrip button{pointer-events:auto;position:relative;width:40px;height:40px;min-width:40px;min-height:40px;border-radius:20px;background:#131722dd;border:1px solid var(--line,#2a3244);font-size:17px;padding:0;line-height:1;color:var(--text,#e9edf5)}
#mediastrip .mdot{position:absolute;top:-3px;right:-3px;min-width:16px;height:16px;border-radius:8px;background:var(--red,#e5263d);border:1px solid #ffffff33;display:none}
html.lock16 #mediastrip{top:calc(50% - min(50dvh,50vw*9/16) + 6px);right:calc(50% - min(50vw,50dvh*16/9) + 6px)}
html.lock9 #mediastrip{top:calc(50% - min(50dvh,50vw*16/9) + 6px);right:calc(50% - min(50vw,50dvh*9/16) + 6px)}
/* beri ruang untuk strip ikon di ujung kanan bar atas tiap layar */
.head{padding-right:96px}
.lobby-top{padding-right:186px}
.menu-btn{right:98px}
.mediaov{position:fixed;inset:0;z-index:42;display:none;align-items:center;justify-content:center;background:#000c;padding:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left))}
.mediaov.open{display:flex}
.mediapanel{width:min(560px,100%);max-height:88dvh;overflow:auto;background:var(--panel,#131722);border:1px solid rgba(245,196,81,.55);border-radius:14px;padding:10px;box-shadow:0 10px 40px #000;animation:lobbyPop .22s ease both}
.mediapanel h2{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:15px;margin-bottom:8px;color:var(--gold,#f5c451)}
.mediapanel h2 button{width:40px;height:40px;min-height:40px;font-size:18px;border-radius:10px}
.mnews{border:1px solid var(--line,#2a3244);border-radius:10px;padding:7px 9px;margin-bottom:7px;background:var(--panel2,#1b2130)}
.mnews h3{font-size:13px;margin:0 0 3px;line-height:1.25}
.mnews h3.w{color:var(--green,#35c57a)}.mnews h3.l{color:var(--red,#e5263d)}
.mnews .mmeta{font-size:10px;color:var(--muted,#8b95ab);margin-bottom:4px}
.mnews .mcmt{font-size:11px;color:#c6cddd;padding:2px 0;border-top:1px dashed var(--line,#2a3244)}
.mnews .mcmt:first-of-type{border-top:0}
.mnews .mcmt b{color:var(--gold,#f5c451);font-weight:800}
.mnews .meff{margin-top:4px;font-size:10px;font-weight:800;color:var(--muted,#8b95ab)}
.mempty{color:var(--muted,#8b95ab);font-size:12px;text-align:center;padding:14px 4px}
.mnews .mivbtn{width:100%;min-height:42px;margin-top:5px;font-weight:900;color:#fff;background:linear-gradient(135deg,#e5263d,#f5c451);border:0;border-radius:8px}
.mq{font-size:13px;line-height:1.35;margin-bottom:8px}
.mq small{display:block;color:var(--muted,#8b95ab);font-size:10px;margin-top:2px}
.mcho button{display:block;width:100%;min-height:46px;text-align:left;margin-bottom:6px;font-size:12px;font-weight:800;border-radius:9px;background:var(--panel2,#1b2130);border:1px solid var(--line,#2a3244);color:var(--text,#e9edf5);padding:8px 10px}
.mcho button:hover,.mcho button:active{border-color:var(--gold,#f5c451)}
.meffbig{font-size:13px;font-weight:900;color:var(--gold,#f5c451);text-align:center;padding:8px 0 2px}
.mrow{display:flex;align-items:center;gap:8px;justify-content:space-between;border:1px solid var(--line,#2a3244);border-radius:9px;background:var(--panel2,#1b2130);padding:7px 10px;font-size:12px;font-weight:800;color:var(--text,#e9edf5);min-height:42px}
.mrow small{display:block;font-weight:700;color:var(--muted,#8b95ab);font-size:10px}
.mrow button{min-height:34px;min-width:64px;font-size:11px;border-radius:8px;background:var(--panel,#131722);border:1px solid rgba(245,196,81,.5);color:var(--gold,#f5c451)}`;
document.head.appendChild(st);
// strip ikon bar atas: [📰][⚙️] — muncul di semua layar
const strip=document.createElement("div");
strip.id="mediastrip";
newsBtn=document.createElement("button");
newsBtn.id="medianewsbtn";newsBtn.title="Media & Fans";newsBtn.setAttribute("aria-label","Buka feed berita");
newsBtn.innerHTML='📰<span class="mdot"></span>';
newsBtn.addEventListener("click",()=>toggleFeed());
const setBtn=document.createElement("button");
setBtn.id="mediasetbtn";setBtn.title="Pengaturan";setBtn.setAttribute("aria-label","Pengaturan");
setBtn.textContent="⚙️";
setBtn.addEventListener("click",()=>toggleSet());
strip.appendChild(newsBtn);strip.appendChild(setBtn);
window.appMount().appendChild(strip);
feedEl=document.createElement("div");feedEl.className="mediaov";feedEl.id="mediafeed";
feedEl.addEventListener("click",e=>{if(!e.target.closest(".mediapanel"))closeFeed();});
window.appMount().appendChild(feedEl);
ivEl=document.createElement("div");ivEl.className="mediaov";ivEl.id="mediaint";
ivEl.addEventListener("click",e=>{if(!e.target.closest(".mediapanel")){ivEl.classList.remove("open");}});
window.appMount().appendChild(ivEl);
evEl=document.createElement("div");evEl.className="mediaov";evEl.id="mediaev";
evEl.addEventListener("click",e=>{if(!e.target.closest(".mediapanel")){evEl.classList.remove("open");}});
window.appMount().appendChild(evEl);
setEl=document.createElement("div");setEl.className="mediaov";setEl.id="mediaset";
setEl.addEventListener("click",e=>{if(!e.target.closest(".mediapanel"))setEl.classList.remove("open");});
window.appMount().appendChild(setEl);
document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeFeed();ivEl.classList.remove("open");evEl.classList.remove("open");setEl.classList.remove("open");}});
}
function unread(){return M.news.filter(n=>!n.seen).length;}
function refreshBadge(){
if(!newsBtn)return;
const b=newsBtn.querySelector(".mdot");
if(!b)return;
b.style.display=unread()?"block":"none"; // titik merah hilang setelah berita dibuka
}
/* ---------- pengaturan (⚙️) ---------- */
function toggleSet(){
ensureUI();
if(setEl.classList.contains("open")){setEl.classList.remove("open");return;}
setEl.innerHTML=`<div class="mediapanel"><h2><span>⚙️ PENGATURAN</span><button data-msclose="1" aria-label="Tutup">✕</button></h2>
<div class="mrow"><div>🔊 Suara Announcer<small>Firstblood, doublekill, victory, dll.</small></div></div>
<div id="annslot" style="margin-top:7px"></div></div>`;
setEl.classList.add("open");
setEl.querySelectorAll("[data-msclose]").forEach(b=>b.addEventListener("click",()=>setEl.classList.remove("open")));
try{document.dispatchEvent(new Event("mpl-settings-open"));}catch(e){}
}
/* ---------- berita ---------- */
function addNews(n){
n.id=++M.lastId;n.ts=Date.now();n.seen=false;n.answered=false;
M.news.unshift(n);if(M.news.length>CAP)M.news.length=CAP;
saveM();ensureUI();refreshBadge();
setTimeout(()=>{if(!ivEl||!ivEl.classList.contains("open"))maybeInterview();},900);
}
function onMyMatch(opp,my,their,bo,kind,derby,stage){
if(!S)return;
const me=teamInfo(S.myId),op=teamInfo(opp);
const win=my>their;
const score=`${my}-${their}`;
const kindTxt=kind==="po"?"PLAYOFF":kind==="intl"?String(stage||"INTERNASIONAL"):"REGULAR SEASON";
const head=(win?"MENANG! ":"KALAH... ")+`${me.tag} ${score} ${op.tag}`+(derby?" · DERBY 🔥":"");
const label=`${kindTxt}${bo?" · BO"+bo:""} · ${me.name} vs ${op.name}`;
const cmts=pick3(derby?(win?[DERBY_WIN].concat(WIN_C):[DERBY_LOSS].concat(LOSS_C)):(win?WIN_C:LOSS_C),me.tag,op.tag);
addNews({season:S.season,kind:kind||"reg",label,oppId:opp,oppName:op.name,oppTag:op.tag,
myName:me.name,myTag:me.tag,win,score,my,their,bo:bo||0,derby:!!derby,headline:head,comments:cmts});
maybeRollEvent(); // UPDATE 10: peluang kejadian acak setelah match selesai
}
/* ---------- wawancara ---------- */
function choicesFor(n){
return n.win?[
{t:"🎉 Rayakan kemenangan bareng fans!",dM:3,dC:2,dF:.02},
{t:"🤝 Puji permainan lawan (fair play)",dM:4,dC:3,dF:.005},
{t:"😏 Geriak fans lawan di media sosial",dM:1,dC:-2,dF:.03}
]:[
{t:"🙏 Terima kritik, evaluasi terbuka",dM:3,dC:2,dF:-.008},
{t:"🎮 Salahkan patch/meta hari ini",dM:1,dC:-3,dF:-.015},
{t:"💪 Yakin bangkit, janji fans juara",dM:-2,dC:1,dF:.025}
];
}
function fmtPct(f){return (f>=0?"+":"")+Math.round(f*1000)/10+"%";}
function maybeInterview(){
if(!ivEl)return;
if(ivEl.classList.contains("open")||evEl&&evEl.classList.contains("open"))return;
if(typeof S==="undefined"||!S)return;
if(S.series&&S.series.phase==="live")return; // jangan ganggu map yang lagi jalan
const n=M.news.find(x=>!x.answered);
if(n)openInterview(n);
}
function openInterview(n){
ensureUI();
const me=n.myTag,op=n.oppTag;
ivEl.innerHTML=`<div class="mediapanel"><h2><span>🎤 WAWANCARA PASCA-MATCH</span><button data-mclose="1" aria-label="Tutup">✕</button></h2>
<div class="mnews" style="margin-bottom:8px"><h3 class="${n.win?"w":"l"}">${n.headline}</h3><div class="mmeta">${n.label} · skor ${n.myTag} ${n.score} ${n.oppTag}</div></div>
<p class="mq">Reporter: "${n.win?"Kemenangan "+me+" "+n.score+" atas "+op+" tadi, apa kata kamu?":"Mei "+me+" takluk "+n.score+" dari "+op+". Bagaimana responmu?"}"<small>Jawabanmu mengubah morale, chemistry, dan fans tim.</small></p>
<div class="mcho">${choicesFor(n).map((c,i)=>`<button data-miv="${i}">${c.t}</button>`).join("")}</div></div>`;
ivEl.classList.add("open");
ivEl.querySelectorAll("[data-miv]").forEach(b=>b.addEventListener("click",()=>answerInterview(n,+b.dataset.miv)));
ivEl.querySelectorAll("[data-mclose]").forEach(b=>b.addEventListener("click",()=>{ivEl.classList.remove("open");maybeEvent();}));
}
function answerInterview(n,idx){
const c=choicesFor(n)[idx];
const dM=c.dM,dC=c.dC,dF=c.dF*(n.derby?2:1);
S.morale=clamp((+S.morale||0)+dM,0,100);
S.chem=clamp((+S.chem||0)+dC,0,100);
S.fans=Math.max(0,Math.round((+S.fans||0)*(1+dF)));
n.answered=true;n.eff={dM,dC,dF};
saveM();
try{save();}catch(e){} // simpan morale/chem/fans ke save game (kunci tak berubah)
try{if(view==="dash")render();}catch(e){}
ivEl.innerHTML=`<div class="mediapanel"><h2><span>🎤 WAWANCARA</span><button data-mclose="1" aria-label="Tutup">✕</button></h2>
<div class="mnews"><h3 class="w">Jawaban terkirim.</h3>
<div class="meff">Morale ${dM>=0?"+":""}${dM} · Chem ${dC>=0?"+":""}${dC} · Fans ${fmtPct(dF)}</div>
<div class="mmeta" style="margin-top:4px">Morale ${Math.round(S.morale)} · Chem ${Math.round(S.chem)} · Fans ${typeof fmtFans==="function"?fmtFans(S.fans):Math.round(S.fans)}</div></div>
<div class="mcho"><button data-mnext="1">Lanjut</button></div></div>`;
ivEl.querySelectorAll("[data-mclose],[data-mnext]").forEach(b=>b.addEventListener("click",()=>{ivEl.classList.remove("open");maybeEvent();}));
}
/* ---------- feed ---------- */
function openFeed(){
ensureUI();
M.news.forEach(n=>n.seen=true);saveM();refreshBadge();
feedEl.innerHTML=`<div class="mediapanel"><h2><span>📰 MEDIA & FANS</span><button data-mfeedclose="1" aria-label="Tutup">✕</button></h2>
${M.news.length?M.news.map(n=>`<div class="mnews">
<h3 class="${n.win?"w":"l"}">${n.headline}</h3>
<div class="mmeta">${n.label} · Musim ${n.season}${n.eff?` · Wawancara: Morale ${n.eff.dM>=0?"+":""}${n.eff.dM}, Chem ${n.eff.dC>=0?"+":""}${n.eff.dC}, Fans ${fmtPct(n.eff.dF)}`:""}</div>
${n.comments.map(c=>`<div class="mcmt"><b>@${c.name}</b> ${c.text}</div>`).join("")}
${!n.answered?'<button class="mivbtn" data-mopeniv="'+n.id+'">🎤 Jawab wawancara reporter</button>':""}
</div>`).join(""):'<div class="mempty">Belum ada berita.<br>Selesaikan match timmu, headline & komentar fans akan muncul di sini.</div>'}</div>`;
feedEl.classList.add("open");
feedEl.querySelectorAll("[data-mfeedclose]").forEach(b=>b.addEventListener("click",closeFeed));
feedEl.querySelectorAll("[data-mopeniv]").forEach(b=>b.addEventListener("click",()=>{const n=M.news.find(x=>x.id===+b.dataset.mopeniv);if(n){feedEl.classList.remove("open");openInterview(n);}}));
}
function closeFeed(){if(feedEl)feedEl.classList.remove("open");}
function toggleFeed(){if(!feedEl)openFeed();else if(feedEl.classList.contains("open"))closeFeed();else openFeed();}
/* ============================================================
   UPDATE 10: KEJADIAN ACAK — maks 1x per minggu (1 minggu = 2 matchday),
   peluang 25% setelah match selesai, tidak mengulang event yang sama
   di 2 minggu berurutan. Efek kecil & tidak menghukum.
   ============================================================ */
function pickStarter(){
try{const r=myTeam().roster.filter(p=>!p.out);if(r.length)return r[Math.random()*r.length|0];const a=myTeam().roster;return a[Math.random()*a.length|0];}catch(e){return null;}
}
const EVENTS=[
{id:"sakit",icon:"🤒",title:"Pemain sakit sebelum match berikutnya",
needPlayer:true,
text:p=>`${p?p.name:"Seorang pemain inti"} (${p?p.role:"-"}) demam sejak pagi. Tim medis bilang butuh istirahat, tapi match berikutnya penting.`,
choices:[
{t:"😴 Istirahatkan — absen 1 match, tim fokus",dM:4,dC:1,dF:0,out:true},
{t:"💉 Tetap mainkan (performa turun)",dM:-3,dC:-3,dF:0}
]},
{id:"sponsor",icon:"🤝",title:"Sponsor nawar kontrak besar",
text:()=>`Sebuah brand menawarkan kontrak senilai ${1500} jt. Syaratnya: satu pemain tertentu wajib selalu dipasang di setiap match, apapun kondisinya.`,
choices:[
{t:"✍️ Terimakan — dana masuk besar",dM:-2,dC:-2,dF:0,cash:1500},
{t:"🚫 Tolak dengan sopan, jaga kebebasan tim",dM:3,dC:2,dF:.01}
]},
{id:"viral",icon:"📱",title:"Pemainmu viral di sosmed",
needPlayer:true,
text:p=>`Klip ${p?p.name:"pemainmu"} menggila di sosmed — jutaan views semalam. Manajemen khawatir dia jadi besar kepala.`,
choices:[
{t:"🔥 Biarkan viral, gali popularitas",dM:-3,dC:-2,dF:.04},
{t:"🧘 Batasi media sosial, fokus latihan",dM:2,dC:1,dF:.01}
]},
{id:"hadiah",icon:"🎁",title:"Fans datang ke basecamp",
text:()=>`Ratusan fans antre di depan basecamp bawa kue, banner, dan surat-support. Jadwal latihan sore padat.`,
choices:[
{t:"🤗 Terima & foto bareng sebentar",dM:4,dC:1,dF:.02},
{t:"⏰ Tolak karena jadwal latihan",dM:-2,dC:2,dF:-.01}
]},
{id:"rusak",icon:"🛠️",title:"Peralatan gaming rusak",
text:()=>`Dua PC latihan mati total mendadak. Vendor menawarkan penggantian unit baru, harga cukup menguras kas tim.`,
choices:[
{t:"💳 Beli baru pakai uang tim",dM:1,dC:3,dF:0,cash:-800},
{t:"🔩 Pakai peralatan seadanya dulu",dM:-1,dC:-4,dF:0}
]},
{id:"rumor",icon:"📰",title:"Rumor pemainmu mau pindah",
needPlayer:true,
text:p=>`Kabar beredar di komunitas: ${p?p.name:"pemainmu"} dikabarkan sudah berbicara dengan tim lain. Media menunggu konfirmasi.`,
choices:[
{t:"🗣️ Klarifikasi ke media sekarang",dM:2,dC:1,dF:.01},
{t:"🤐 Diam saja, biarkan waktu menjawab",dM:-2,dC:-1,dF:-.02}
]},
{id:"trash",icon:"🎙️",title:"Coach lawan trash talk",
text:()=>`Coach lawan menyatakan di wawancara: "Melawan tim kalian itu pemanasan." Clip-nya menyebar sebelum match.`,
choices:[
{t:"🔥 Balas di media, angkat semangat tim",dM:4,dC:1,dF:.015},
{t:"😌 Cuekin, biarkan hasil bicara",dM:1,dC:2,dF:.005}
]}
];
function maybeRollEvent(){
try{
const wk=Math.floor((S.day||0)/2); // 1 minggu = 2 matchday (ritme weekly() di game)
if(wk<=M.lastEventWeek)return;     // maksimal 1x per minggu
if(Math.random()>=.25)return;      // peluang 25% setelah match selesai
const pool=EVENTS.filter(e=>e.id!==M.lastEventId); // jangan sama dengan minggu lalu
const ev=pool[Math.random()*pool.length|0];
const pl=ev.needPlayer?pickStarter():null;
M.lastEventWeek=wk;M.lastEventId=ev.id;
M.pending={evId:ev.id,pid:pl?pl.uid:null,pname:pl?pl.name:null,prole:pl?pl.role:null};
saveM();
setTimeout(()=>{if(!evEl||!evEl.classList.contains("open"))maybeEvent();},1600);
}catch(e){}
}
function eventById(id){return EVENTS.find(e=>e.id===id);}
function applyEff(c,p){
if(c.dM)S.morale=clamp((+S.morale||0)+c.dM,0,100);
if(c.dC)S.chem=clamp((+S.chem||0)+c.dC,0,100);
if(c.dF)S.fans=Math.max(0,Math.round((+S.fans||0)*(1+c.dF)));
if(c.cash)S.cash=Math.max(0,Math.round((+S.cash||0)+c.cash));
if(c.out&&p){try{const pl=myTeam().roster.find(x=>x.uid===p.pid);if(pl)pl.out=1;}catch(e){}}
}
function maybeEvent(){
if(!evEl)return;
if(evEl.classList.contains("open")||ivEl&&ivEl.classList.contains("open"))return;
if(typeof S==="undefined"||!S||!M.pending)return;
if(S.series&&S.series.phase==="live")return;
openEvent(M.pending);
}
function openEvent(pd){
ensureUI();
const ev=eventById(pd.evId);if(!ev){M.pending=null;saveM();return;}
const p={uid:pd.pid,name:pd.pname,role:pd.prole};
evEl.innerHTML=`<div class="mediapanel"><h2><span>${ev.icon} KEJADIAN TIM</span><button data-mevclose="1" aria-label="Tutup">✕</button></h2>
<div class="mnews" style="margin-bottom:8px"><h3 class="w">${ev.title}</h3><div class="mmeta">Kejadian acak · Musim ${S.season} · Minggu ke-${Math.floor((S.day||0)/2)+1}</div>
<div class="mcmt" style="border:0;padding-top:4px;font-size:12px;color:#e9edf5">${ev.text(p)}</div></div>
<p class="mq">Keputusan ada di tanganmu:<small>Setiap pilihan mengubah kondisi tim dengan efek berbeda.</small></p>
<div class="mcho">${ev.choices.map((c,i)=>`<button data-mev="${i}">${c.t}</button>`).join("")}</div></div>`;
evEl.classList.add("open");
evEl.querySelectorAll("[data-mev]").forEach(b=>b.addEventListener("click",()=>answerEvent(pd,ev,+b.dataset.mev)));
evEl.querySelectorAll("[data-mevclose]").forEach(b=>b.addEventListener("click",()=>{evEl.classList.remove("open");setTimeout(maybeEvent,300);}));
}
function answerEvent(pd,ev,idx){
const c=ev.choices[idx];
applyEff(c,pd);
M.pending=null;saveM();
try{save();}catch(e){}
try{if(view==="dash")render();}catch(e){}
const parts=[];
if(c.dM)parts.push(`Morale ${c.dM>=0?"+":""}${c.dM}`);
if(c.dC)parts.push(`Chem ${c.dC>=0?"+":""}${c.dC}`);
if(c.dF)parts.push(`Fans ${fmtPct(c.dF)}`);
if(c.cash)parts.push(`Kas ${c.cash>=0?"+":"-"}${Math.abs(c.cash)} jt`);
if(c.out)parts.push("Pemain absen 1 match");
evEl.innerHTML=`<div class="mediapanel"><h2><span>${ev.icon} KEJADIAN TIM</span><button data-mevclose="1" aria-label="Tutup">✕</button></h2>
<div class="mnews"><h3 class="w">Keputusan diambil.</h3>
<div class="meff">${parts.join(" · ")||"Tanpa efek"}</div>
<div class="mmeta" style="margin-top:4px">Morale ${Math.round(S.morale)} · Chem ${Math.round(S.chem)} · Kas ${typeof rupiah==="function"?rupiah(S.cash):S.cash} · Fans ${typeof fmtFans==="function"?fmtFans(S.fans):Math.round(S.fans)}</div></div>
<div class="mcho"><button data-mevok="1">Lanjut</button></div></div>`;
evEl.querySelectorAll("[data-mevclose],[data-mevok]").forEach(b=>b.addEventListener("click",()=>{evEl.classList.remove("open");maybeInterview();}));
}
/* ---------- start ---------- */
function careerReset(){ // ganti karier/musim: buku kejadian direset, berita lama tetap sebagai arsip
try{
const key=S.myId+"|"+S.season+"|"+(S.schedule?S.schedule.length:0);
if(M.ckey!==key){M.ckey=key;M.lastEventWeek=-1;M.lastEventId=null;M.pending=null;saveM();}
}catch(e){}
}
function start(){
if(typeof S==="undefined"||!window||typeof window.afterMySeries!=="function")return;
M=loadM();ensureUI();refreshBadge();
if(S)careerReset();
// Observer: jalankan logika game asli PERSIS seperti biasa, lalu catat berita (read-only terhadap logika game).
// afterMySeries dipanggil game tepat 1x untuk SETIAP match tim saya yang selesai (regular, playoff, internasional).
const orig=window.afterMySeries;
window.afterMySeries=function(opp,my,their,bo,kind,derby,stage){
const r=orig.apply(this,arguments);
try{careerReset();onMyMatch(opp,my,their,bo,kind,derby,stage);}catch(e){}
return r;
};
setTimeout(()=>{try{careerReset();}catch(e){}maybeInterview();maybeEvent();},3800); // tertunda (mis. reload di tengah)
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();
