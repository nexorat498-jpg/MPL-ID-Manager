"use strict";
// ============================================================
// UIAUDIO.JS — musik lobby/draft + suara klik (Update 12).
// ATURAN BUNYI (tidak mengubah logika game/balance/tampilan/kunci save):
//  - lobby.mp3  : loop, volume 0.35, HANYA di layar lobby (dashboard + panel menu). Mulai
//                 setelah sentuhan pertama user; keluar lobby ke layar lain = langsung berhenti.
//  - draft.mp3  : loop, volume 0.4, HANYA di layar draft. Masuk draft: lobby fade out 1 detik +
//                 draft fade in 1 detik. Keluar draft / match mulai: draft fade out 1 detik sampai
//                 habis, lalu diam total. Balik ke lobby: lobby.mp3 jalan lagi.
//  - click.mp3  : tiap tombol ditekan di semua layar, volume 0.5, boleh ditumpuk, satu tekanan = satu bunyi.
//  - Loading / pertama kali dibuka / selama match berjalan: DIAM TOTAL (tidak ada musik).
//  - Semua ikut tombol 🔊/🔇 yang sudah ada (kunci "mplAnnouncerMute_v1"): mute = semua mati,
//    unmute = musik jalan lagi sesuai layar. Announcer tetap paling keras (musik hanya 0.35/0.4).
//  - File gagal dimuat = diam saja, tidak error, game tetap jalan.
// ============================================================
(function(){
const KEY="mplAnnouncerMute_v1"; // kunci mute yang sudah ada (sama dengan announcer)
const FILES={lobby:"assets/sound/lobby.mp3",draft:"assets/sound/draft.mp3",click:"assets/sound/click.mp3"};
const VOL={lobby:.35,draft:.4,click:.5};
const FADE=1000;
const M={el:{},bad:{},cur:null,started:false,fades:{}};
let clickEl=null,clickCount=0;
const muted=()=>{try{return localStorage.getItem(KEY)==="1"}catch(e){return false}};
const absVol=k=>k==="lobby"?VOL.lobby:k==="draft"?VOL.draft:VOL.click;
function isEl(k){try{return M.el[k]&&!M.bad[k];}catch(e){return false;}}
/* ---------- preload (diam, tanpa error kalau file tidak ada) ---------- */
function preload(){
Object.keys(FILES).forEach(k=>{
try{
const a=new Audio();
a.addEventListener("error",()=>{M.bad[k]=true;});
a.preload="auto";a.loop=(k!=="click");a.volume=0;a.src=FILES[k];a.load();
M.el[k]=a;
}catch(e){M.bad[k]=true;}
});
try{clickEl=M.el.click;}catch(e){}
}
/* ---------- fade helper ---------- */
function setVol(k,v){
try{M.el[k].volume=Math.max(0,Math.min(1,v));}catch(e){}
}
function startFade(k,to,dur,stopAfter){
try{
const el=M.el[k];if(!el)return;
const from=el.volume;
delete M.fades[k];
if(to<=0){ // fade out
M.fades[k]={from,to:0,t0:Date.now(),dur:Math.max(1,dur),stopAfter:true};
if(el.paused&&from<=0){if(stopAfter)try{el.pause();el.currentTime=0;}catch(e){}delete M.fades[k];}
else try{el.play().then(()=>{}).catch(()=>{});}catch(e){}
}else{ // fade in (pastikan playing)
if(el.paused)try{el.currentTime=el.currentTime||0;const p=el.play();if(p&&p.catch)p.catch(()=>{});}catch(e){}
M.fades[k]={from,to,t0:Date.now(),dur:Math.max(1,dur),stopAfter:false};
}
}catch(e){}
}
function stopNow(k){
try{delete M.fades[k];const el=M.el[k];if(el){el.pause();el.volume=0;try{el.currentTime=0;}catch(e){}}}catch(e){}
}
function runFades(){
const now=Date.now();
Object.keys(M.fades).forEach(k=>{
const f=M.fades[k],el=M.el[k];
if(!f||!el){delete M.fades[k];return;}
const p=Math.min(1,(now-f.t0)/f.dur);
const v=f.from+(f.to-f.from)*p;
setVol(k,v);
if(p>=1){
delete M.fades[k];
setVol(k,f.to);
if(f.stopAfter||f.to<=0){try{el.pause();el.currentTime=0;setVol(k,0);}catch(e){}}
}
});
}
/* ---------- layar sekarang: lobby / draft / diam ---------- */
function targetTrack(){
try{
if(muted())return null;
if(window.__mmActive)return"lobby";             // main menu: pakai musik lobby
if(typeof S==="undefined"||!S)return null;      // layar pilih tim & loading: diam
if(view==="dash")return"lobby";                 // lobby + panel menu
if(view==="match"&&S.series&&S.series.phase==="draft")return"draft";
return null;                                    // analisis, live, hasil, dll: diam
}catch(e){return null;}
}
function tick(){
try{
if(!M.started)return;
runFades();
const t=targetTrack();
if(t===M.cur)return;
const prev=M.cur;M.cur=t;
if(prev==="lobby"&&t==="draft"){startFade("lobby",0,FADE,true);startFade("draft",VOL.draft,FADE);}
else if(prev==="draft"&&t==="lobby"){startFade("draft",0,FADE,true);startFade("lobby",VOL.lobby,FADE);}
else if(prev==="draft"&&t===null){startFade("draft",0,FADE,true);}      // fade out sampai habis
else if(prev==="lobby"&&t===null){stopNow("lobby");}                    // keluar lobby: langsung berhenti
else if(prev===null&&t==="lobby"){startFade("lobby",VOL.lobby,VOL.lobby,FADE);} // balik lobby: langsung jalan
else if(prev===null&&t==="draft"){startFade("draft",VOL.draft,VOL.draft,FADE);}
}catch(e){}
}
/* ---------- suara klik (semua layar, boleh ditumpuk, 1 tekanan = 1 bunyi) ---------- */
function clickSound(){
if(muted())return;
if(!isEl("click")&&clickEl)return; // file gagal: diam
try{
const a=clickEl.cloneNode(true);
a.volume=VOL.click;
const p=a.play();
if(p&&p.catch)p.catch(()=>{});
clickCount++;
}catch(e){}
}
/* ---------- sentuhan pertama: aktifkan musik ---------- */
function firstTouch(){
if(M.started)return;
M.started=true;
try{Object.keys(M.el).forEach(k=>{if(M.el[k])try{M.el[k].play().then(()=>{}).catch(()=>{try{M.el[k].pause();}catch(e2){}});}catch(e){}});}catch(e){}
}
["pointerdown","touchstart","keydown"].forEach(ev=>{
document.addEventListener(ev,firstTouch,{passive:true});
});
/* ---------- klik semua tombol (capture, satu tekanan = satu bunyi) ---------- */
document.addEventListener("click",e=>{
try{
if(!e.target||!e.target.closest)return;
if(!e.target.closest("button"))return;
clickSound();
}catch(e){}
},true);
/* ---------- debug hook (untuk verifikasi, tidak mengubah perilaku) ---------- */
try{
window.__uiaud={
state:()=>({started:M.started,cur:M.cur,vol:{lobby:M.el.lobby?Math.round(M.el.lobby.volume*1000)/1000:0,draft:M.el.draft?Math.round(M.el.draft.volume*1000)/1000:0},
 paused:{lobby:M.el.lobby?M.el.lobby.paused:true,draft:M.el.draft?M.el.draft.paused:true},fades:Object.keys(M.fades),clicks:clickCount,muted:muted()})
};
}catch(e){}
/* ---------- start ---------- */
function start(){preload();setInterval(tick,100);}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();
