"use strict";
// ============================================================
// ANNOUNCER.JS — suara announcer Map War (Update 9 + perbaikan kresek/pecah Update 11).
// Aturan bunyi (mengikuti event Map War, TIDAK mengubah logika game):
//  - Kill pertama match        -> firstblood (sekali per match)
//  - Kill beruntun tanpa mati  -> 2x doublekill, 3x triplekill, 4x maniac, 5x savage, 7x legendary
//    (beruntun reset kalau pemain itu mati; berlaku untuk KEDUA tim)
//  - Match selesai             -> victory kalau tim saya menang, defeat kalau kalah
// Perbaikan suara pecah (Update 11):
//  - WebAudio chain : BufferSource -> GainNode (gain 1.6) -> DynamicsCompressor
//    (threshold -18, ratio 12, attack 0.003, release 0.25) -> destination
//  - Announcer baru MENGHENTIkan announcer yang sedang bunyi (tidak ditumpuk)
//  - AudioContext di-resume() pada sentuhan pertama user
//  - Kalau WebAudio gagal (mis. dibuka via file:// yang memblokir fetch/decode),
//    fallback ke new Audio() dengan volume 1.0
//  - Semua file assets/sound/*.mp3 di-preload di awal; file hilang/gagal = diam saja, tidak error
//  - Default: suara ON. Tombol 🔊/🔇 + tombol Tes ada di ⚙️ Pengaturan;
//    mute disimpan di kunci localStorage TERPISAH "mplAnnouncerMute_v1"
//    (kunci save game mplManagerSave_v1 tidak disentuh).
// ============================================================
(function(){
const MKEY="mplAnnouncerMute_v1";
const FILES={
firstblood:"assets/sound/firstblood.mp3",
doublekill:"assets/sound/doublekill.mp3",
triplekill:"assets/sound/triplekill.mp3",
maniac:"assets/sound/maniac.mp3",
savage:"assets/sound/savage.mp3",
legendary:"assets/sound/legendary.mp3",
victory:"assets/sound/victory.mp3",
defeat:"assets/sound/defeat.mp3"
};
const AU={ctx:null,gain:null,comp:null,buf:{},fallback:{},fallbackCur:null,cur:null,mode:null,lastKey:null};
let seen=null,cur=0;   // posisi event per sim (live loop)
let streak={};         // kill beruntun tanpa mati, per pemain (id)
let endKey="";         // dedupe suara akhir match
const muted=()=>{try{return localStorage.getItem(MKEY)==="1"}catch(e){return false}};
function setMuted(v){try{localStorage.setItem(MKEY,v?"1":"0")}catch(e){}}
/* ---------- preload WebAudio (fetch + decode) & fallback HTMLAudio ---------- */
function preload(){
// file:// memblokir fetch/decode di kebanyakan browser -> langsung fallback (tanpa error console).
// WebAudio chain aktif kalau halaman disajikan via http/https.
if(location.protocol==="file:"){AU.mode="fallback";preloadFallback();return;}
let AC=window.AudioContext||window.webkitAudioContext;
if(!AC){AU.mode="fallback";preloadFallback();return;}
try{AU.ctx=new AC();}catch(e){AU.ctx=null;AU.mode="fallback";preloadFallback();return;}
try{
AU.gain=AU.ctx.createGain();
AU.gain.gain.value=1.6; // UPDATE 11: gain node 1.6
AU.comp=AU.ctx.createDynamicsCompressor();
AU.comp.threshold.value=-18; // UPDATE 11
AU.comp.ratio.value=12;
AU.comp.attack.value=0.003;
AU.comp.release.value=0.25;
AU.gain.connect(AU.comp);AU.comp.connect(AU.ctx.destination);
}catch(e){AU.gain=null;AU.comp=null;}
Object.keys(FILES).forEach(k=>{
try{
fetch(FILES[k]).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer();})
.then(ab=>new Promise((res,rej)=>{const p=AU.ctx.decodeAudioData(ab,res,rej);if(p&&p.then)p.then(res,rej);}))
.then(buf=>{AU.buf[k]=buf;if(!AU.mode)AU.mode="webaudio";})
.catch(()=>{});
}catch(e){}
});
setTimeout(()=>{if(!AU.mode){AU.mode="fallback";}},2500); // semua fetch/decode gagal -> fallback
preloadFallback();
}
function preloadFallback(){
Object.keys(FILES).forEach(k=>{
if(AU.fallback[k])return;
try{
const a=new Audio();
a.preload="auto";a.src=FILES[k];a.volume=1.0;a.load();
a.addEventListener("error",()=>{AU.fallback[k]=null;});
AU.fallback[k]=a;
}catch(e){AU.fallback[k]=null;}
});
}
/* ---------- resume AudioContext pada sentuhan pertama user ---------- */
["pointerdown","touchstart","keydown"].forEach(ev=>{
document.addEventListener(ev,()=>{try{if(AU.ctx&&AU.ctx.state==="suspended")AU.ctx.resume();}catch(e){}},{passive:true});
});
/* ---------- stop announcer yang sedang bunyi (tidak ditumpuk) ---------- */
function stopCurrent(){
try{if(AU.cur){AU.cur.stop();}}catch(e){}
AU.cur=null;
try{if(AU.fallbackCur){AU.fallbackCur.pause();AU.fallbackCur.currentTime=0;}}catch(e){}
AU.fallbackCur=null;
}
/* ---------- play: WebAudio dulu, gagal -> fallback HTMLAudio ---------- */
function play(k){
if(muted())return;
stopCurrent();
try{window.__ann&&window.__ann.last(k);}catch(e){}
AU.lastKey=k;
if(AU.mode==="webaudio"&&AU.gain&&AU.comp&&AU.buf[k]){
try{
if(AU.ctx.state==="suspended")AU.ctx.resume();
const src=AU.ctx.createBufferSource();
src.buffer=AU.buf[k];
src.connect(AU.gain);
src.start();
AU.cur=src;
src.onended=()=>{if(AU.cur===src)AU.cur=null;};
return;
}catch(e){}
}
// fallback: new Audio() volume 1.0
let el=AU.fallback[k];
if(!el){try{el=new Audio();el.preload="auto";el.src=FILES[k];el.volume=1.0;el.load();AU.fallback[k]=el;}catch(e){return}}
if(!el)return;
try{
if(AU.fallbackCur&&AU.fallbackCur!==el){AU.fallbackCur.pause();try{AU.fallbackCur.currentTime=0;}catch(e2){}}
AU.fallbackCur=el;
el.volume=1.0;
el.currentTime=0;
const p=el.play();
if(p&&p.catch)p.catch(()=>{});
}catch(e){}
}
/* ---------- aturan announcer ---------- */
function endKeyOf(){
try{if(typeof S!=="undefined"&&S&&S.series&&S.series.live)return S.series.gameNo+"|"+S.series.live.seed;}catch(e){}
return "";
}
function handle(sim,silent){
if(!sim||!sim.events)return;
if(seen!==sim){seen=sim;cur=silent?sim.events.length:0;}
if(silent){cur=sim.events.length;return;} // replay/restore: jangan bunyi ulang
for(;cur<sim.events.length;cur++){
const e=sim.events[cur];
if(!e)continue;
if(e.type==="kill"){
if(e.first)play("firstblood");
const kid=e.killer&&e.killer.id;
if(kid){
streak[kid]=(streak[kid]||0)+1;
const n=streak[kid];
if(n===2)play("doublekill");
else if(n===3)play("triplekill");
else if(n===4)play("maniac");
else if(n===5)play("savage");
else if(n===7)play("legendary");
}
const vid=e.victim&&e.victim.id;
if(vid)streak[vid]=0; // kill beruntun reset kalau pemain mati
}else if(e.type==="base"||e.type==="time"){
const key=endKeyOf();
if(key!==endKey){
endKey=key;
let win=false;
try{win=typeof myColor==="function"&&typeof S!=="undefined"&&S&&S.series&&e.c===myColor(S.series);}catch(e2){win=false;}
play(win?"victory":"defeat");
}
}
}
}
/* ---------- observer (game.js & mapwar.js tidak diubah) ---------- */
function hook(){
if(typeof window.consumeEvents==="function"){
const origC=window.consumeEvents;
window.consumeEvents=function(sim,fx,silent){
try{handle(sim,silent);}catch(e){}
return origC.apply(this,arguments);
};
}
// jalur "Skip Hasil" / quick finish: event akhir mungkin tidak lewat live loop lagi
if(typeof window.finishGame==="function"){
const origF=window.finishGame;
window.finishGame=function(){
try{
if(typeof S!=="undefined"&&S&&S.series&&S.series.live&&S.series.live.result){
const key=S.series.gameNo+"|"+S.series.live.seed;
if(endKey!==key){
endKey=key;
play(S.series.live.result.winner===(typeof myColor==="function"?myColor(S.series):"")?"victory":"defeat");
}
}
}catch(e){}
return origF.apply(this,arguments);
};
}
}
/* ---------- tombol di ⚙️ Pengaturan: 🔊/🔇 + Tes Suara ---------- */
function injectSettings(){
try{
const slot=document.getElementById("annslot");
if(!slot)return;
slot.innerHTML="";
const b=document.createElement("button");
b.className="annbtn";b.setAttribute("data-ann","1");
b.textContent=muted()?"🔇 Suara Announcer: OFF":"🔊 Suara Announcer: ON";
b.title="Suara announcer Map War (firstblood, doublekill, victory, dll.)";
slot.appendChild(b);
const t=document.createElement("button");
t.className="annbtn";t.setAttribute("data-anntest","1");
t.textContent="▶ Tes Suara (First Blood)";
t.title="Putar firstblood.mp3 untuk tes announcer";
slot.appendChild(t);
}catch(e){}
}
document.addEventListener("mpl-settings-open",injectSettings);
document.addEventListener("click",e=>{
const b=e.target.closest("[data-ann]");
if(b){setMuted(!muted());b.textContent=muted()?"🔇 Suara Announcer: OFF":"🔊 Suara Announcer: ON";return;}
const t=e.target.closest("[data-anntest]");
if(t){play("firstblood");}
});
/* ---------- css tombol di panel pengaturan ---------- */
function css(){
const st=document.createElement("style");
st.textContent=".annbtn{width:100%;min-height:42px;margin-bottom:8px;font-weight:900;font-size:12px;border-radius:9px;background:var(--panel2,#1b2130);border:1px solid rgba(245,196,81,.55);color:var(--text,#e9edf5)}";
document.head.appendChild(st);
}
function start(){
css();preload();hook();
try{window.__ann={mode:()=>AU.mode,last:()=>AU.lastKey,ready:()=>Object.keys(AU.buf).length,fallbackReady:()=>Object.values(AU.fallback).filter(Boolean).length};}catch(e){}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();
