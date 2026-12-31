"use strict";
// ============================================================
// MAINMENU.JS — layar MAIN MENU sebelum pilih tim (Update 13).
// Alur: Loading awal -> Main Menu -> [LANJUT (kalau ada save) -> lobby]
//       atau [GAME BARU -> pilih tim (konfirmasi timpa save kalau ada save)].
// Tidak mengubah logika game: hanya mengatur layar pembuka. Cara kerja:
//  - render() dibungkus: selama menu aktif, render game dilewati (layar menu yang tampil).
//  - Timer draft & loop map dihentikan sementara saat menu aktif, lanjut normal setelah pilih.
//  - Musik: main menu memakai lobby.mp3 (uiaudio.js membaca window.__mmActive).
//  - Gambar opsional: assets/img/background/arena.webp — kalau tidak ada, fallback ke CSS.
// ============================================================
(function(){
const VER="v1.2.0";
const USE_IMAGES=location.protocol!=="file:"; // file://: gambar opsional dimatikan agar konsol bersih (fallback CSS)
window.__mmUseImages=USE_IMAGES;
let active=false,confirmOpen=false;
/* daftar gambar opsional via assets/img/manifest.json (JSON array of path, lowercase) — dimuat sekali & di-cache */
let imgSetP=null;
window.mmImgSet=function(){
if(!imgSetP)imgSetP=fetch("assets/img/manifest.json").then(r=>r.json()).then(l=>new Set((Array.isArray(l)?l:[]).map(x=>String(x).toLowerCase()))).catch(()=>new Set());
return imgSetP;
};
window.mmTryImg=function(wrap,url,cls){
if(!USE_IMAGES)return;
window.mmImgSet().then(set=>{
if(!set.has(url.toLowerCase()))return;
const img=new Image();img.src=url;img.className=cls;img.alt="";
img.onload=()=>{try{wrap.prepend(img);}catch(e){}};
});};
const origRender=window.render;
function hasSave(){try{return !!(S&&S.teams&&S.schedule);}catch(e){return false;}}
/* ---------- render guard ---------- */
window.render=function(){if(window.__mmActive)return;return origRender.apply(this,arguments);};
/* ---------- css ---------- */
function css(){
const st=document.createElement("style");
st.textContent=`.mmwrap{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;border-radius:12px;background:linear-gradient(160deg,#20060f 0%,#120711 46%,#0a0a12 100%);border:1px solid rgba(245,196,81,.4);box-shadow:inset 0 0 60px rgba(0,0,0,.6)}
.mmwrap .mmbgimg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.5}
.mmwrap.mmbg{background:#0a0a12}
.mmwrap.mmbg::before{content:"";position:absolute;inset:0;background:url(assets/img/menu-bg.jpg) center/cover no-repeat;filter:saturate(.9)}
.mmwrap.mmbg::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(4,5,9,.9) 0%,rgba(4,5,9,.62) 42%,rgba(4,5,9,.22) 100%),linear-gradient(0deg,rgba(4,5,9,.55) 0%,transparent 30%)}
.mmgrid{position:relative;z-index:1;flex:1;width:100%;display:flex;align-items:flex-start;padding:44px 52px 0}
.mmleft{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:4px}
.mmleft .mmtitle,.mmleft .mmsub{text-align:left}
.mmsub{margin-bottom:14px}
.mminfo{position:absolute;z-index:1;right:16px;top:12px;text-align:right;background:#0d1018cc;border:1px solid rgba(245,196,81,.35);border-radius:10px;padding:7px 12px;font-size:11px;color:#e9edf5;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mminfo small{display:block;color:#8b95ab;font-size:9px;letter-spacing:1px;text-transform:uppercase}
.mmlight{position:absolute;border-radius:50%;filter:blur(2px);pointer-events:none}
.mmlight.a{width:44%;height:44%;left:-8%;top:-14%;background:radial-gradient(circle,rgba(229,38,61,.4),transparent 65%);animation:mmLight 9s ease-in-out infinite alternate}
.mmlight.b{width:40%;height:40%;right:-6%;bottom:-12%;background:radial-gradient(circle,rgba(245,196,81,.32),transparent 65%);animation:mmLight 12s ease-in-out infinite alternate-reverse}
.mmslash{position:absolute;inset:0;background:repeating-linear-gradient(115deg,transparent 0 90px,rgba(245,196,81,.05) 90px 92px);pointer-events:none}
@keyframes mmLight{from{transform:translate(0,0)}to{transform:translate(14%,10%)}}
.mmtitle{font-size:52px;font-weight:900;font-style:italic;letter-spacing:2px;text-align:center;color:#fff;text-shadow:0 3px 0 #000,0 0 26px rgba(229,38,61,.75);margin:10px 0 4px;animation:mmTitle .7s cubic-bezier(.2,.8,.2,1) both}
.mmtitle span{color:var(--gold,#f5c451);text-shadow:0 0 22px rgba(245,196,81,.85)}
@keyframes mmTitle{from{transform:translateY(-70px);opacity:0}to{transform:translateY(0);opacity:1}}
.mmsub{font-size:11px;letter-spacing:3px;color:var(--muted,#8b95ab);text-transform:uppercase;margin-bottom:16px;animation:mmSlide .5s .15s ease both}
.mmbody{display:flex;flex-direction:column;align-items:flex-start;gap:12px;width:400px}
.mmmain,.mmnew{width:100%;font-weight:900;font-style:italic;letter-spacing:1px;color:#fff;border:0;border-radius:12px;padding:12px 16px;animation:mmSlide .45s ease both}
.mmmain{min-height:64px;font-size:20px;background:linear-gradient(125deg,#ff2e4c 0%,#c8102e 46%,#f59e0b 88%,#f5c451 100%);box-shadow:0 0 24px rgba(229,38,61,.5);animation:mmSlide .45s ease both,mmPulse 2.2s 1s ease-in-out infinite}
.mmmain small{display:block;font-size:10px;font-weight:800;letter-spacing:.5px;opacity:.9;font-style:normal}
.mmnew{min-height:50px;font-size:14px;background:linear-gradient(135deg,rgba(28,44,84,.95),rgba(20,28,56,.96) 55%,rgba(52,32,18,.92));border:1px solid rgba(245,196,81,.45);animation-delay:.25s}
.mmnew small{display:block;font-size:10px;font-weight:800;letter-spacing:.5px;opacity:.85;font-style:normal}
@keyframes mmSlide{from{transform:translateX(-46px);opacity:0}to{transform:translateX(0);opacity:1}}
@keyframes mmPulse{0%,100%{box-shadow:0 0 18px rgba(229,38,61,.45)}50%{box-shadow:0 0 34px rgba(245,196,81,.65)}}
.mmmeta{font-size:10px;color:#c9b8c2;text-align:left;animation:mmSlide .45s .35s ease both}
.mmfoot{position:absolute;left:10px;bottom:10px;display:flex;gap:8px}
.mmsmall{min-height:34px;padding:4px 12px;font-size:11px;font-weight:800;border-radius:9px;background:#131722dd;border:1px solid rgba(245,196,81,.45);color:var(--text,#e9edf5);animation:mmSlide .45s .45s ease both}
.mmver{position:absolute;left:12px;bottom:-2px;font-size:9px;color:#6f7a8f;animation:mmSlide .45s .5s ease both}
.mmov{position:fixed;inset:0;z-index:46;display:none;align-items:center;justify-content:center;background:#000d;padding:10px}
.mmov.open{display:flex}
.mmpanel{width:min(520px,100%);max-height:88dvh;overflow:auto;background:var(--panel,#131722);border:1px solid rgba(245,196,81,.55);border-radius:14px;padding:12px;box-shadow:0 10px 40px #000}
.mmpanel h2{display:flex;justify-content:space-between;align-items:center;font-size:15px;color:var(--gold,#f5c451);margin-bottom:8px}
.mmpanel h2 button{width:40px;height:40px;min-height:40px;font-size:18px;border-radius:10px}
.mmpanel .mmhow p{font-size:12px;line-height:1.5;color:var(--text,#e9edf5);margin:6px 0}
.mmpanel .mmhow b{color:var(--gold,#f5c451)}
.mmconfirm p{font-size:13px;line-height:1.5;color:var(--text,#e9edf5);margin:6px 0 10px}
.mmconfirm .mmbtns{display:flex;gap:8px}
.mmconfirm .mmbtns button{flex:1;min-height:44px;font-weight:900;border-radius:9px}
.mmconfirm .yes{background:linear-gradient(125deg,#ff2e4c,#c8102e);color:#fff;border:0}
.mmconfirm .no{background:var(--panel2,#1b2130);border:1px solid var(--line,#2a3244);color:var(--text,#e9edf5)}
`;
document.head.appendChild(st);
}
/* ---------- layar menu ---------- */
function build(){
const app=document.querySelector("#app");if(!app)return;
const save=hasSave();
let meta="";
if(save){try{const t=S.teams.find(t=>t.id===S.myId);meta=`Save ditemukan: ${t?t.name:"?"} · Musim ${S.season} · Hari ${S.day+1}`;}catch(e){meta="Save ditemukan.";}}
else meta="Belum ada save — buat tim baru untuk mulai karier.";
app.innerHTML=`<div class="mmwrap${USE_IMAGES?" mmbg":""}">
<i class="mmlight a"></i><i class="mmlight b"></i><i class="mmslash"></i>
<div class="mmgrid">
<div class="mmleft">
<h1 class="mmtitle">MPL <span>ID</span> MANAGER</h1>
<div class="mmsub">Esports Manager · Mobile Legends</div>
<div class="mmbody">
${save?'<button class="mmmain" data-mm="lanjut">▶ LANJUT<small>masuk lobby tanpa pilih tim lagi</small></button>':""}
<button class="mmnew" data-mm="baru">🎮 GAME BARU<small>${save?"pilih tim (save lama akan tertimpa)":"pilih tim & mulai karier"}</small></button>
<div class="mmmeta">${meta}</div>
</div>
</div>
</div>
<div class="mminfo"><small>Informasi</small>${save?"Save aktif · klik LANJUT untuk masuk":"Belum ada save · mulai GAME BARU"}</div>
<div class="mmfoot"><button class="mmsmall" data-mm="set">⚙️ Pengaturan</button><button class="mmsmall" data-mm="how">❓ Cara Main</button></div>
<div class="mmver">MPL ID MANAGER ${VER} · proyek penggemar</div>
</div>`;
app.querySelectorAll("[data-mm]").forEach(b=>b.addEventListener("click",()=>onMenu(b.dataset.mm)));
try{ // menu-bg.jpg = aset bawaan WAJIB (bukan bagian logo pack), selalu dicoba
const bg=new Image();bg.onload=()=>{try{app.querySelector(".mmwrap").classList.add("mmbg");}catch(e){}};bg.onerror=()=>{};bg.src="assets/img/menu-bg.jpg";
}catch(e){}
}
/* ---------- aksi ---------- */
function exitMenu(){active=false;window.__mmActive=false;}
function onMenu(act){
if(act==="lanjut"){exitMenu();try{render();}catch(e){}return;}
if(act==="baru"){
if(hasSave()&&!confirmOpen)openConfirm();else{exitMenu();try{S=null;mapSim=null;view="dash";render();}catch(e){}}
return;}
if(act==="set"){const b=document.getElementById("mediasetbtn");if(b)b.click();return;}
if(act==="how")openHow();
}
function openConfirm(){
confirmOpen=true;
let ov=document.getElementById("mmconfirm");
if(!ov){ov=document.createElement("div");ov.id="mmconfirm";ov.className="mmov mmconfirm";window.appMount().appendChild(ov);}
let t="save lama";
try{const t2=S.teams.find(t=>t.id===S.myId);t=`${t2?t2.name:"?"} · Musim ${S.season}`;}catch(e){}
ov.innerHTML=`<div class="mediapanel"><h2><span>⚠️ GAME BARU</span><button data-mmx="1" aria-label="Batal">✕</button></h2>
<p>Save lama (<b>${t}</b>) akan <b style="color:var(--red,#e5263d)">ditimpa</b> kalau kamu memulai game baru. Lanjutkan?</p>
<div class="mmbtns"><button class="no" data-mmx="1">Batal</button><button class="yes" data-mmgo="1">Ya, timpa</button></div></div>`;
ov.classList.add("open");
ov.querySelectorAll("[data-mmx]").forEach(b=>b.addEventListener("click",()=>{ov.classList.remove("open");confirmOpen=false;}));
ov.querySelectorAll("[data-mmgo]").forEach(b=>b.addEventListener("click",()=>{
ov.classList.remove("open");confirmOpen=false;exitMenu();
try{S=null;mapSim=null;view="dash";render();}catch(e){}
}));
}
function openHow(){
let ov=document.getElementById("mmhow");
if(!ov){ov=document.createElement("div");ov.id="mmhow";ov.className="mmov";window.appMount().appendChild(ov);}
ov.innerHTML=`<div class="mediapanel"><h2><span>❓ CARA MAIN</span><button data-mmx="1" aria-label="Tutup">✕</button></h2>
<div class="mmhow">
<p><b>1. Lobby</b> — mulai dari Dashboard: pilih match berikutnya, buka Jadwal, Klasemen, Skuad, Transfer, Playoff lewat tombol ☰ MENU atau ubin di kanan.</p>
<p><b>2. Draft</b> — ban & pick 5 hero. Hitung mundur jalan; kalau habis, sistem memilihkan hero terbaik. Hero ★ adalah andalan pemainmu.</p>
<p><b>3. Map War</b> — pertandingan disimulasikan di peta: kill, Turtle/Lord, turret, dan Throne. Timer muncul di atas; gunakan ⏸/⏭ dan kecepatan 1x-4x.</p>
<p><b>4. Wawancara & fans</b> — setiap match selesai muncul berita + pilihan jawaban yang mengubah morale, chemistry, dan fans.</p>
<p><b>5. Manajemen</b> — beli/jual pemain di Transfer, latih di Training, atur sponsor & keuangan, promosi Akademi. Target: juara MPL ID!</p>
<p class="muted" style="font-size:10px">🔊 Suara announcer & musik bisa diatur di ⚙️ Pengaturan.</p>
</div></div>`;
ov.classList.add("open");
ov.querySelectorAll("[data-mmx]").forEach(b=>b.addEventListener("click",()=>ov.classList.remove("open")));
ov.addEventListener("click",e=>{if(!e.target.closest(".mediapanel"))ov.classList.remove("open");});
}
/* ---------- start ---------- */
function start(){
if(typeof window.render!=="function")return;
css();activate();
}
function activate(){active=true;window.__mmActive=true;
try{clearTimeout(timer);}catch(e){}
try{clearTimeout(draftTimer);}catch(e){}
try{cancelAnimationFrame(mapRAF);}catch(e){}
build();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();
