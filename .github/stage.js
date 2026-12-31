"use strict";
// ============================================================
// STAGE.JS — panggung virtual 16:9 (1280x720) untuk SELURUH game.
// Seluruh halaman digambar di kotak 1280x720 lalu diskalakan utuh (contain)
// mengikuti layar: lebih lebar/sempit dari 16:9 = bar hitam, tidak melar/gepeng.
// Portrait: overlay "Putar HP kamu" (markup statis di index.html, murni CSS).
// Safe-area: skala menghitung jarak aman notch/kamera di semua sisi.
// ============================================================
(function(){
const W=1280,H=720;
/* Semua overlay yang dulu ditempel ke <body> ditempel ke #app supaya ikut diskalakan */
window.appMount=function(){return document.getElementById("app")||document.body;};
function fit(){
const iw=Math.max(1,window.innerWidth),ih=Math.max(1,window.innerHeight);
let il=0,it=0,ir=0,ib=0;
try{
const p=document.createElement("div");
p.style.cssText="position:fixed;visibility:hidden;pointer-events:none;left:env(safe-area-inset-left,0px);top:env(safe-area-inset-top,0px);right:env(safe-area-inset-right,0px);bottom:env(safe-area-inset-bottom,0px)";
(document.body||document.documentElement).appendChild(p);
const cs=getComputedStyle(p);
il=parseFloat(cs.left)||0;it=parseFloat(cs.top)||0;ir=parseFloat(cs.right)||0;ib=parseFloat(cs.bottom)||0;
p.remove();
}catch(e){}
const aw=Math.max(200,iw-il-ir),ah=Math.max(120,ih-it-ib);
const s=Math.max(.04,Math.min(aw/W,ah/H));
const st=document.getElementById("stage");
if(st){
const x=il+(aw-W*s)/2,y=it+(ah-H*s)/2;
st.style.transform="translate("+x.toFixed(2)+"px,"+y.toFixed(2)+"px) scale("+s.toFixed(5)+")";
}
window.__stageScale=s;
}
window.stageFit=fit;
/* Game SELALU 16:9 landscape — kelas layout lama dipaksa land+wide; pilihan rasio lama diabaikan */
document.documentElement.classList.remove("port","narrow","tiny","short","lock16","lock9");
document.documentElement.classList.add("land","wide");
if(document.readyState==="loading"){
document.addEventListener("DOMContentLoaded",fit);
}else fit();
window.addEventListener("resize",fit);
window.addEventListener("orientationchange",()=>setTimeout(fit,150));
})();
