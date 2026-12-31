"use strict";
// ============================================================
// LOGOS.JS — LOGO PACK BAWAAN + UPLOAD LOGO TIM SENDIRI (Update 14).
// Logo Pack: logopack.zip (tertanam di logopack_data.js) diekstrak OFFLINE ke IndexedDB
// ("mplLogosDB", terpisah dari save game) — tombol Pasang/Hapus ada di ⚙️ Pengaturan.
// Urutan logo per tim: LOGO UPLOAD tim pemain > logo pack > inisial bawaan.
// Semua tampilan yang memakai crestSVG()/badge() otomatis ikut (pilihan tim, lobby,
// klasemen, jadwal, draft, match, bracket, juara) — tanpa mengubah logika game.
// Logo MPL: main menu, header lobby, layar juara (disembunyikan rapi kalau belum terpasang).
// ============================================================
function dbOpen(){
return new Promise((res,rej)=>{
const r=indexedDB.open("mplLogosDB",1);
r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains("logos"))d.createObjectStore("logos");};
r.onsuccess=()=>res(r.result);
r.onerror=()=>rej(r.error);
});
}
function idbAll(){
return dbOpen().then(d=>new Promise((res,rej)=>{
const tx=d.transaction("logos","readonly"),st=tx.objectStore("logos");
const rk=st.getAllKeys(),rv=st.getAll();
let keys=null,vals=null;
rk.onsuccess=()=>{keys=rk.result;if(vals)res({keys:keys,vals:vals});};
rv.onsuccess=()=>{vals=rv.result;if(keys)res({keys:keys,vals:vals});};
tx.onerror=()=>rej(tx.error);
}));
}
function idbSet(k,blob){
return dbOpen().then(d=>new Promise((res,rej)=>{
const tx=d.transaction("logos","readwrite");
tx.objectStore("logos").put(blob,k);
tx.oncomplete=()=>res();
tx.onerror=()=>rej(tx.error);
}));
}
function idbDelPrefix(prefix){
return dbOpen().then(d=>new Promise((res,rej)=>{
const tx=d.transaction("logos","readwrite"),st=tx.objectStore("logos");
const rk=st.getAllKeys();
rk.onsuccess=()=>{rk.result.filter(k=>k.indexOf(prefix)===0).forEach(k=>st.delete(k));};
tx.oncomplete=()=>res();
tx.onerror=()=>rej(tx.error);
}));
}
window.__lgInstalling=false;
window.__logoURLs={};
function lgRefreshLogos(){
return idbAll().then(r=>{
Object.keys(window.__logoURLs).forEach(k=>{try{URL.revokeObjectURL(window.__logoURLs[k]);}catch(e){}});
window.__logoURLs={};
let teams=0,sp=0,mpl=0;
r.keys.forEach((k,i)=>{
const b=r.vals[i];if(!b)return;
try{window.__logoURLs[k]=URL.createObjectURL(b);}catch(e){}
if(k==="pack:mpl")mpl++;
else if(k.indexOf("pack:team:")===0)teams++;
else if(k.indexOf("pack:sponsor:")===0)sp++;
});
window.__logoPack=mpl>0;
window.__logoStatus={pack:window.__logoPack,teams:teams,sp:sp,mpl:mpl};
});
}
function lgLogoURL(id){
try{
if(typeof S!=="undefined"&&S&&S.myId===id&&window.__logoURLs["upload:myteam"])return window.__logoURLs["upload:myteam"];
return window.__logoURLs["pack:team:"+id]||null;
}catch(e){return null;}
}
function lgMplURL(){return window.__logoURLs["pack:mpl"]||null;}
function lgSponsorURL(id){return window.__logoURLs["pack:sponsor:"+id]||null;}
function lgHookCrest(){
if(typeof window.crestSVG==="function"&&!window.crestSVG.__lgLogo){
const origCrest=window.crestSVG;
window.crestSVG=function(t,size){
try{
const url=t&&t.id?lgLogoURL(t.id):null;
if(url)return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 100 100" aria-hidden="true"><image href="'+url+'" x="2" y="2" width="96" height="96" preserveAspectRatio="xMidYMid meet"/></svg>';
}catch(e){}
return origCrest.apply(this,arguments);
};
window.crestSVG.__lgLogo=true;
}
if(typeof window.badge==="function"&&!window.badge.__lgLogo){
const origBadge=window.badge;
window.badge=function(t,sm){
try{
const url=t&&t.id?lgLogoURL(t.id):null;
if(url)return '<span class="badge '+(sm?"sm":"")+'" style="background:transparent"><img src="'+url+'" alt="'+t.tag+'"></span>';
}catch(e){}
return origBadge.apply(this,arguments);
};
window.badge.__lgLogo=true;
}
}
function lgNorm(s){return String(s).toLowerCase().replace(/[^a-z0-9]/g,"");}
function lgMatchTeam(base){
const n=lgNorm(base);if(!n)return null;
try{
const hit=TEAMS.find(t=>{const parts=[lgNorm(t.name),lgNorm(t.tag),lgNorm(t.id)].filter(x=>x&&x.length>1);return parts.some(x=>n===x||x.indexOf(n)===0||n.indexOf(x)===0);});
return hit?hit.id:null;
}catch(e){return null;}
}
async function lgInstallPack(setStatus){
if(window.__lgInstalling)return;
window.__lgInstalling=true;
try{
if(typeof window.LOGOPACK_B64==="undefined"||!window.fflate||!window.fflate.unzipSync){setStatus("Gagal: pustaka unzip atau data logo tidak ditemukan.");window.__lgInstalling=false;return;}
setStatus("Membaca paket logo...");
const u8=Uint8Array.from(atob(window.LOGOPACK_B64),c=>c.charCodeAt(0));
let files=null;
try{files=window.fflate.unzipSync(u8);}catch(e){setStatus("Gagal: zip rusak atau tidak bisa dibaca.");window.__lgInstalling=false;return;}
const names=Object.keys(files).filter(p=>p.slice(-1)!=="/"&&files[p].length>0);
if(!names.length){setStatus("Gagal: zip kosong.");window.__lgInstalling=false;return;}
let done=0,teams=0,sp=0,mpl=0;
for(const p of names){
const lower=p.toLowerCase();
const blob=new Blob([files[p]],{type:lower.slice(-4)===".png"?"image/png":lower.slice(-5)===".webp"?"image/webp":"image/jpeg"});
if(lower.indexOf("mpl")===0){
await idbSet("pack:mpl",blob);mpl++;
setStatus("Mengekstrak logo "+done+"/"+names.length+"...");done++;
}else if(lower.indexOf("tim mpl/")>=0||lower.indexOf("teams/")>=0||lower.indexOf("team/")>=0){
const base=lower.slice(lower.lastIndexOf("/")+1).replace(/\.[a-z0-9]+$/,"");
const id=lgMatchTeam(base);
if(id){await idbSet("pack:team:"+id,blob);teams++;}
setStatus("Mengekstrak logo "+done+"/"+names.length+"...");done++;
}else if(lower.indexOf("sponsor")>=0){
const base=lower.slice(lower.lastIndexOf("/")+1).replace(/\.[a-z0-9]+$/,"");
if(base){await idbSet("pack:sponsor:"+base,blob);sp++;}
setStatus("Mengekstrak logo "+done+"/"+names.length+"...");done++;
}
await new Promise(r=>setTimeout(r,0));
}
await lgRefreshLogos();
const cnt=window.__logoStatus||{teams:0,sp:0,mpl:0};
setStatus("Terpasang: "+cnt.teams+" logo tim + logo MPL + "+cnt.sp+" sponsor");
try{window.dispatchEvent(new Event("mpl-logos-changed"));}catch(e){}
try{if(typeof render==="function")render();}catch(e){}
}catch(e){
setStatus("Gagal: "+(e&&e.message?e.message:"zip rusak / tidak bisa dibaca"));
}
window.__lgInstalling=false;
}
async function lgRemovePack(setStatus){
if(window.__lgInstalling)return;
window.__lgInstalling=true;
try{
await idbDelPrefix("pack:");
await lgRefreshLogos();
setStatus("Belum terpasang");
try{window.dispatchEvent(new Event("mpl-logos-changed"));}catch(e){}
try{if(typeof render==="function")render();}catch(e){}
}catch(e){
setStatus("Gagal menghapus: "+(e&&e.message||""));
}
window.__lgInstalling=false;
}
function lgOpenUpload(){
let ov=document.getElementById("uplogo");
if(!ov){ov=document.createElement("div");ov.id="uplogo";ov.className="mediaov";window.appMount().appendChild(ov);}
const prev=256;
let img=null,err="",scale=1,ox=0,oy=0,drag=null;
const baseScale=im=>Math.max(prev/im.naturalWidth,prev/im.naturalHeight);
function draw(){
const cv=document.getElementById("upcv");if(!cv||!img)return;
const ctx=cv.getContext("2d");ctx.clearRect(0,0,prev,prev);
const s=baseScale(img)*scale;
const w=img.naturalWidth*s,h=img.naturalHeight*s;
ctx.drawImage(img,(prev-w)/2+ox,(prev-h)/2+oy,w,h);
}
function drawCircle(){
const src=document.getElementById("upcv"),cv=document.getElementById("upcv2");
if(!cv||!src||!img)return;
const ctx=cv.getContext("2d");ctx.clearRect(0,0,prev,prev);
ctx.save();ctx.beginPath();ctx.arc(prev/2,prev/2,prev/2,0,Math.PI*2);ctx.clip();
ctx.drawImage(src,0,0);ctx.restore();
}
function renderPanel(){
ov.innerHTML='<div class="mediapanel"><h2><span>🖼️ UPLOAD LOGO TIM</span><button data-ulx="1" aria-label="Batal">✕</button></h2>'+
'<div class="uprow">'+
'<div class="upprev sq"><canvas id="upcv" width="'+prev+'" height="'+prev+'"></canvas></div>'+
'<div class="upprev ci"><canvas id="upcv2" width="'+prev+'" height="'+prev+'"></canvas></div>'+
'<div class="upctrl">'+
'<label class="upbtn">'+(img?"🖼 Ganti gambar":"🖼 Pilih gambar (png / jpg / webp)")+'<input id="upfile" type="file" accept="image/png,image/jpeg,image/webp" hidden></label>'+
'<label style="display:block;margin-top:6px;font-size:10px;color:var(--muted,#8b95ab)">Zoom<input id="upzoom" type="range" min="1" max="30" value="10" style="width:100%"></label>'+
'<div class="uperr">'+err+'</div>'+
'</div></div>'+
'<div class="uphint">Geser gambar di pratinjau untuk mengatur posisi. Pratinjau kiri: persegi · kanan: lingkaran.</div>'+
'<div class="mcho"><button data-ulsave="1">💾 Simpan Logo</button><button data-ulx="1">Batal</button></div></div>';
draw();drawCircle();
ov.querySelectorAll("[data-ulx]").forEach(b=>b.addEventListener("click",()=>{ov.classList.remove("open");}));
const cv=document.getElementById("upcv");
cv.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY,ox:ox,oy:oy};try{cv.setPointerCapture(e.pointerId);}catch(e2){}});
cv.addEventListener("pointermove",e=>{if(!drag)return;ox=drag.ox+(e.clientX-drag.x);oy=drag.oy+(e.clientY-drag.y);draw();drawCircle();});
cv.addEventListener("pointerup",()=>{drag=null;});
document.getElementById("upzoom").addEventListener("input",e=>{scale=e.target.value/10;draw();drawCircle();});
document.getElementById("upfile").addEventListener("change",e=>{
const f=e.target.files[0];if(!f)return;
if(!/^image\/(png|jpeg|webp)$/.test(f.type)){err="❌ File harus gambar png / jpg / webp.";renderPanel();return;}
if(f.size>8*1024*1024){err="❌ File terlalu besar (maksimal 8 MB).";renderPanel();return;}
const rd=new FileReader();
rd.onload=()=>{const im=new Image();im.onload=()=>{img=im;scale=1;ox=0,oy=0;err="";renderPanel();};im.onerror=()=>{err="❌ Gambar tidak bisa dibaca.";renderPanel();};im.src=rd.result;};
rd.onerror=()=>{err="❌ File tidak bisa dibaca.";renderPanel();};
rd.readAsDataURL(f);
});
ov.querySelectorAll("[data-ulsave]").forEach(b=>b.addEventListener("click",()=>{
if(!img){err="❌ Pilih gambar dulu.";renderPanel();return;}
const cvs=document.getElementById("upcv");
cvs.toBlob(bl=>{
if(!bl){err="❌ Gagal menyimpan gambar.";renderPanel();return;}
idbSet("upload:myteam",bl).then(()=>{
try{window.__logoURLs["upload:myteam"]=URL.createObjectURL(bl);}catch(e){}
try{if(typeof render==="function")render();}catch(e){}
ov.classList.remove("open");
lgShowToast("✅ Logo tim tersimpan — dipakai di semua layar.");
}).catch(()=>{err="❌ Gagal menyimpan ke penyimpanan logo.";renderPanel();});
},"image/webp",0.9);
}));
}
renderPanel();
ov.classList.add("open");
}

function lgShowToast(msg){
let t=document.getElementById("mmsptoast");
if(!t){t=document.createElement("div");t.id="mmsptoast";window.appMount().appendChild(t);}
t.textContent=msg;t.classList.add("show");
setTimeout(()=>t.classList.remove("show"),2600);
}
function lgMarkHTML(url,cls,size){
return '<img class="'+cls+'" src="'+url+'" alt="" style="width:'+size+'px;height:'+size+'px;object-fit:contain">';
}
function lgDecorate(){
try{
const m=lgMplURL();
if(window.__mmActive&&m){const t=document.querySelector(".mmtitle");if(t&&!t.parentElement.querySelector(".mmplmark"))t.insertAdjacentHTML("beforebegin",lgMarkHTML(m,"mmplmark",26));}
if(!S){
const sh=document.querySelector(".setup-head");
if(sh&&!document.getElementById("mmuploadbtn")){const b=document.createElement("button");b.id="mmuploadbtn";b.className="mmsmall";b.textContent="🖼️ Upload Logo Tim";b.addEventListener("click",lgOpenUpload);sh.appendChild(b);}
return;
}
if(view==="dash"){
const top=document.querySelector(".lobby-top");
if(top&&m&&!top.querySelector(".mmplmark"))top.insertAdjacentHTML("beforeend",lgMarkHTML(m,"mmplmark",20));
if(typeof window.spActive==="function"&&window.spActive()&&!top.querySelector(".spmark")){const _u=window.spActive().logoURL&&window.spActive().logoURL();if(_u)top.insertAdjacentHTML("beforeend",lgMarkHTML(_u,"spmark",20));}
}
if(view==="match"&&S.series&&S.series.phase==="draft"){
const mine=[...document.querySelectorAll(".side")].find(s=>s.textContent.indexOf("(kamu)")>=0);
if(mine&&!mine.querySelector(".spmark")&&typeof window.spActive==="function"&&window.spActive()){const _u=window.spActive().logoURL&&window.spActive().logoURL();if(_u){const row=mine.querySelector(".row");if(row)row.insertAdjacentHTML("beforeend",lgMarkHTML(_u,"spmark",18));}}
}
if(view==="po"&&typeof champion==="function"&&champion()){
const cc=[...document.querySelectorAll(".card")].find(c=>c.textContent.indexOf("Juara MPL ID")>=0);
if(cc){
if(m&&!cc.querySelector(".mmplmark"))cc.insertAdjacentHTML("afterbegin",lgMarkHTML(m,"mmplmark",30));
if(typeof window.spActive==="function"&&window.spActive()&&!cc.querySelector(".spmark")){const _u=window.spActive().logoURL&&window.spActive().logoURL();if(_u)cc.insertAdjacentHTML("afterbegin",lgMarkHTML(_u,"spmark",30));}
}
}
}catch(e){}
}

function lgInjectSettings(){
try{
const slot=document.getElementById("annslot");
if(!slot)return;
if(document.getElementById("lpstatus"))return;
const panel=slot.parentElement; // baris logo TIDAK di dalam #annslot agar tidak dihapus announcer
const row=document.createElement("div");
row.className="mrow";row.id="lpstatus";row.style.flexDirection="column";row.style.alignItems="stretch";
panel.appendChild(row);
const row2=document.createElement("div");
row2.className="mrow";row2.id="ltrow";row2.style.flexDirection="column";row2.style.alignItems="stretch";
panel.appendChild(row2);
function paintAll(){
const st=window.__logoStatus||{pack:false,teams:0,sp:0,mpl:0};
row.innerHTML='<div>🎨 Logo Pack<small>'+(st.pack?("Terpasang: "+st.teams+" logo tim + logo MPL + "+st.sp+" sponsor"):"Belum terpasang")+'</small></div><div class="mmbtns2"><button data-lp="install" class="annbtn" style="margin-bottom:4px">📦 Pasang Logo Pack</button><button data-lp="remove" class="annbtn">🗑️ Hapus Logo Pack</button></div>';
const has=!!window.__logoURLs["upload:myteam"];
row2.innerHTML='<div>🖼️ Logo Tim<small>'+(has?"Logo tim kamu terpasang (menang atas logo pack)":"Belum ada logo upload — tim memakai logo pack / inisial")+'</small></div><div class="mmbtns2"><button data-lt="change" class="annbtn" style="margin-bottom:4px">🖼️ Ganti Logo</button><button data-lt="remove" class="annbtn">🗑️ Hapus Logo</button></div>';
}
paintAll();
const inst=row.querySelector('[data-lp="install"]');
const rem=row.querySelector('[data-lp="remove"]');
const chg=row2.querySelector('[data-lt="change"]');
const rem2=row2.querySelector('[data-lt="remove"]');
paintAll();
}catch(e){}
}
function lgPaintStatus(){
const st=window.__logoStatus||{pack:false,teams:0,sp:0,mpl:0};
const row=document.getElementById("lpstatus");
if(row)row.innerHTML='<div>🎨 Logo Pack<small>'+(st.pack?("Terpasang: "+st.teams+" logo tim + logo MPL + "+st.sp+" sponsor"):"Belum terpasang")+'</small></div><div class="mmbtns2"><button data-lp="install" class="annbtn" style="margin-bottom:4px">📦 Pasang Logo Pack</button><button data-lp="remove" class="annbtn">🗑️ Hapus Logo Pack</button></div>';
}
/* klik pakai DELEGASI dokumen: tetap berfungsi walau baris di-rebuild paintAll */
document.addEventListener("click",function(e){
const lp=e.target.closest("[data-lp]");
if(lp){
if(window.__lgInstalling)return;
if(lp.dataset.lp==="install"){
document.querySelectorAll("[data-lp]").forEach(function(x){x.disabled=true;});
lgInstallPack(function(msg){const s=document.getElementById("lpstatus");if(s){const sm=s.querySelector("small");if(sm)sm.textContent=msg;}}).then(()=>{lgPaintStatus();});
}else{
document.querySelectorAll("[data-lp]").forEach(function(x){x.disabled=true;});
if(window.confirm("Hapus Logo Pack? Semua logo kembali ke inisial. Paket tetap ada sehingga bisa dipasang lagi.")){
lgRemovePack(function(msg){const s=document.getElementById("lpstatus");if(s){const sm=s.querySelector("small");if(sm)sm.textContent=msg;}}).then(()=>{lgPaintStatus();});
}else paintAll();
}
return;
}
const lt=e.target.closest("[data-lt]");
if(lt){
if(lt.dataset.lt==="change"){lgOpenUpload();return;}
if(window.confirm("Hapus logo upload? Tim kembali memakai logo pack / inisial.")){
idbDelPrefix("upload:").then(function(){
delete window.__logoURLs["upload:myteam"];
try{if(typeof render==="function")render();}catch(e){}
paintAll();
});
}
}
});
document.addEventListener("mpl-settings-open",()=>{setTimeout(lgInjectSettings,0);});
document.addEventListener("mpl-logos-changed",()=>{setTimeout(lgInjectSettings,0);});
function lgCss(){
const st=document.createElement("style");
st.textContent=".crestimg{display:block}.mmplmark,.spmark{border-radius:6px;background:#131722cc;border:1px solid rgba(245,196,81,.4);padding:1px;flex:none}.mmbtns2{display:flex;flex-direction:column;gap:4px;margin-top:6px}.mmsptoast{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:48;background:var(--panel,#131722);border:1px solid rgba(245,196,81,.6);color:var(--text,#e9edf5);font-size:12px;font-weight:800;border-radius:10px;padding:8px 14px;box-shadow:0 6px 24px #000a;opacity:0;pointer-events:none;transition:opacity .25s}.uprow{display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap}.upprev{position:relative;width:118px;height:118px;background:repeating-conic-gradient(#22262f 0 25%,#191d26 0 50%) 0 0/16px 16px;border:1px solid var(--line,#2a3244);border-radius:10px;overflow:hidden;flex:none}.upprev canvas{width:100%;height:100%;display:block;cursor:grab;touch-action:none}.upprev.ci{border-radius:50%}.upprev.ci canvas{cursor:default}.upctrl{flex:1;min-width:150px}.upbtn{display:inline-block;min-height:38px;padding:6px 12px;font-size:11px;font-weight:800;border-radius:9px;background:var(--panel2,#1b2130);border:1px solid rgba(245,196,81,.5);color:var(--text,#e9edf5);cursor:pointer}.uperr{min-height:16px;font-size:11px;font-weight:800;color:var(--red,#e5263d);margin-top:4px}.uphint{font-size:10px;color:var(--muted,#8b95ab);margin:6px 0}";
document.head.appendChild(st);
}
function lgStart(){
lgCss();lgHookCrest();lgDecorate();
if(typeof render==="function"&&!window.__lgRenderWrapped){window.__lgRenderWrapped=true;const oldRender=render;window.render=function(){const r=oldRender.apply(this,arguments);try{lgDecorate();}catch(e){}return r;};}
}
window.lgDecorate=lgDecorate;
async function lgPreload(){
try{await lgRefreshLogos();}catch(e){}
try{if(typeof render==="function")render();}catch(e){}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{lgStart();lgPreload();});else{lgStart();lgPreload();}
