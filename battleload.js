"use strict";
// ============================================================
// BATTLELOAD.JS — layar loading dari draft ke pertempuran (Update 13).
// Setelah draft selesai (tombol Mulai pertandingan / otomatis), tampil loading ±3,6 detik:
//  - VS besar menyala di tengah: tim saya kiri (tag, nama, 5 hero pick), lawan kanan
//  - Progress bar 0-100% + status berganti: "Menyiapkan arena..." / "Memuat hero..." / "Menghubungkan penonton..."
//  - TIPS berganti tiap 1,5 detik
//  - Selesai -> overlay memudar -> barulah match & timer dijalankan (startLive asli dipanggil persis sama)
// Tidak mengubah logika match. Gambar opsional: assets/img/background/arena.webp,
// assets/img/team/<id>.webp, assets/img/hero/<hero-slug>.webp — kalau tidak ada, fallback ke teks/logo SVG tanpa error.
// ============================================================
(function(){
const DUR=3600;      // durasi loading (ms)
const SLUG=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"");
let busy=false;
function hook(){
if(typeof window.startLive!=="function")return;
const orig=window.startLive;
window.startLive=function(){
try{
if(typeof S==="undefined"||!S||!S.series||S.series.phase!=="analysis")return orig.apply(this,arguments);
if(busy)return;
busy=true;
runLoading(()=>{busy=false;return orig.apply(this,arguments);});
}catch(e){busy=false;return orig.apply(this,arguments);}
};
}
function side(id){
try{const t=team(id);return{id,tag:t.tag||id,name:t.name,color:t.color||"#f5c451"};}catch(e){}
const t=(S&&S.teams||[]).find(x=>x.id===id)||{id,tag:id,name:id};
return{id,tag:t.tag||id,name:t.name,color:t.color||"#f5c451"};
}
function crest(id,size){
try{if(typeof crestSVG==="function"){const t=team(id);if(t)return crestSVG(t,size);}}catch(e){}
return "";
}
function runLoading(done){
const x=S.series,teams=sideTeams(x),me=myColor(x),fo=other(me);
const L=side(teams[me].id),R=side(teams[fo].id);
const myPicks=x.draft.picks[me]||[],opPicks=x.draft.picks[fo]||[];
const chip=h=>`<span class="blhero" data-img="assets/img/hero/${SLUG(h)}.webp" data-imgpos="first"><b>${h}</b></span>`;
const sideHTML=(s,picks,mine)=>`<div class="blside ${mine?"me":"foe"}">
<span class="blcrest" data-img="assets/img/team/${SLUG(s.id)}.webp" data-imgcls="bltimg">${crest(s.id,56)}</span>
<b class="bltag" style="color:${s.color}">${s.tag}</b><span class="blname">${s.name}</span>
<div class="blheroes">${picks.map(chip).join("")}</div></div>`;
let ov=document.getElementById("bload");
if(!ov){ov=document.createElement("div");ov.id="bload";window.appMount().appendChild(ov);}
ov.className="";
ov.innerHTML=`<div class="blteams">${sideHTML(L,myPicks,true)}<div class="blvs">VS</div>${sideHTML(R,opPicks,false)}</div>
<div class="blprog"><div class="blbar"><i id="blfill"></i></div><b id="blpct">0%</b><div id="blstat">Menyiapkan arena...</div></div>
<div class="bltips" id="bltips">💡 Menyiapkan Land of Dawn...</div>`;
/* gambar opsional (assets/img/... + manifest.json) — dimuat sekali & di-cache, hanya saat masuk draft */
try{
if(window.__mmUseImages)window.mmImgSet().then(set=>{
if(!set||!set.size)return;
if(set.has("assets/img/background/arena.webp")){const img=new Image();img.src="assets/img/background/arena.webp";img.className="blbgimg";img.alt="";img.onload=()=>{try{ov.prepend(img);}catch(e){}};}
ov.querySelectorAll("[data-img]").forEach(h=>{
const url=(h.dataset.img||"").toLowerCase();if(!set.has(url))return;
const img=new Image();img.src=url;img.alt="";img.className=h.dataset.imgcls||"";
img.onload=()=>{try{if(h.dataset.imgpos==="first")h.insertBefore(img,h.firstChild);else h.appendChild(img);}catch(e){}};
});
});}catch(e){}
requestAnimationFrame(()=>ov.classList.add("show"));
const STATUS=["Menyiapkan arena...","Memuat hero...","Menghubungkan penonton..."];
const tips=(typeof LOAD_TIPS!=="undefined"&&LOAD_TIPS.length)?LOAD_TIPS:["Tips: fokus objektif, bukan kill."];
let tip=0,p=0,last=performance.now(),fin=false;
const tipIv=setInterval(()=>{tip=(tip+1)%tips.length;const el=document.getElementById("bltips");if(el)el.textContent="💡 "+tips[tip];},1500);
const iv=setInterval(()=>{
const now=performance.now();
p=Math.min(100,p+((now-last)/DUR)*100);last=now;
const fill=document.getElementById("blfill"),pct=document.getElementById("blpct"),stat=document.getElementById("blstat");
if(fill)fill.style.width=p.toFixed(1)+"%";
if(pct)pct.textContent=Math.floor(p)+"%";
if(stat)stat.textContent=p<34?STATUS[0]:p<67?STATUS[1]:STATUS[2];
if(p>=100&&!fin){
fin=true;clearInterval(iv);
setTimeout(()=>{                        // 100% tercapai
clearInterval(tipIv);
ov.classList.add("out");              // memudar masuk pertempuran
setTimeout(()=>{                      // baru setelah memudar, match & timer dijalankan
ov.remove();
try{done();}catch(e){}
},420);
},260);
}
},40);
}
function css(){
const st=document.createElement("style");
st.textContent=`#bload{position:fixed;inset:0;z-index:46;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:radial-gradient(ellipse 80% 55% at 50% -10%,rgba(185,20,48,.55),rgba(12,8,16,.97) 80%),linear-gradient(155deg,#1d070f,#0e0912 52%,#18070d);opacity:0;transition:opacity .4s ease}
#bload.show{opacity:1}
#bload.out{opacity:0}
.blbgimg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.45}
.blteams{position:relative;display:flex;align-items:center;gap:28px}
.blside{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:220px;animation:blIn .5s ease both}
.blside.foe{animation-delay:.15s}
@keyframes blIn{from{transform:translateY(18px);opacity:0}to{transform:translateY(0);opacity:1}}
.blside.me .bltag{text-shadow:0 0 14px rgba(59,130,246,.7)}
.blside.foe .bltag{text-shadow:0 0 14px rgba(229,38,61,.7)}
.blcrest{position:relative;width:56px;height:56px;display:flex;align-items:center;justify-content:center}
.blcrest img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.bltag{font-size:28px;font-weight:900;font-style:italic;letter-spacing:1px}
.blname{font-size:11px;color:var(--muted,#8b95ab);text-align:center}
.blheroes{display:flex;gap:4px;flex-wrap:wrap;justify-content:center;margin-top:4px}
.blhero{display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:800;color:var(--text,#e9edf5);background:#131722cc;border:1px solid var(--line,#2a3244);border-radius:8px;padding:2px 6px}
.blhero img{width:18px;height:18px;object-fit:cover;border-radius:4px}
.blvs{font-size:58px;font-weight:900;font-style:italic;color:#fff;text-shadow:0 0 26px rgba(245,196,81,.85),0 3px 0 #000;animation:blPulse 1.4s ease-in-out infinite}
@keyframes blPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
.blprog{position:relative;width:560px;text-align:center}
.blbar{height:14px;border:1px solid rgba(245,196,81,.7);border-radius:10px;background:#0d0a12cc;overflow:hidden;box-shadow:0 0 16px rgba(245,196,81,.35)}
.blbar i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--red,#e5263d),var(--gold,#f5c451));transition:width .08s linear}
.blprog b{display:block;margin-top:6px;font-size:16px;font-weight:900;font-style:italic;color:var(--gold,#f5c451)}
.blprog div{font-size:11px;letter-spacing:1px;color:#e8dce3;text-transform:uppercase;margin-top:2px}
.bltips{position:relative;font-size:11.5px;color:var(--muted,#8b95ab);min-height:16px;max-width:560px;text-align:center}`;
document.head.appendChild(st);
}
function start(){
css();
if(typeof window.startLive==="function")hook();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();
