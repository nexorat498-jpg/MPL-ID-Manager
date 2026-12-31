"use strict";
// ============================================================
// SPONSOR.JS — SPONSOR TIM (Update 14).
// Daftar sponsor mengikuti folder Sponsor/ di logopack.zip (nama dari nama file,
// logo dipakai kalau Logo Pack terpasang; kalau belum, tampil kotak nama teks).
// 3 tingkat angka (jt rupiah, menyesuaikan ekonomi game):
//  - Kecil   : bayaran awal 350, bonus menang 75, playoff 300, juara 900,  target "Menang 3 match"
//  - Menengah: bayaran awal 800, bonus menang 140, playoff 600, juara 1600, target "Finis playoff (Top 6)"
//  - Besar   : bayaran awal 1600, bonus menang 220, playoff 1200, juara 3200, target "Juara MPL"
// Durasi 1 musim. Bayaran awal masuk kas saat kontrak ditandatangani; bonus menang tampil
// di hasil match baris terpisah; bonus playoff/juara dibayar saat terjadi.
// Target tercapai -> tawaran perpanjang (bayaran naik); gagal -> musim depan tawaran turun tingkat.
// State: S.sp2 (sponsor aktif), S.sp2Stats, S.sp2offers, S.sp2Renewal, S.sp2flash, S.sp2lastAward,
// S.sp2Downgrade — field baru dengan nilai default; kunci save tidak berubah, save lama tetap bisa dimuat.
// ============================================================
(function(){
const SP2=[
{id:"gopay",name:"Gopay",tier:"besar"},
{id:"indihome",name:"Indihome",tier:"besar"},
{id:"duniagames",name:"Duniagames",tier:"besar"},
{id:"by.u",name:"By.U",tier:"menengah"},
{id:"goodtime",name:"Goodtime",tier:"menengah"},
{id:"aims",name:"Aims",tier:"menengah"},
{id:"todak",name:"Todak",tier:"kecil"},
{id:"sogood",name:"Sogood",tier:"kecil"},
{id:"indo",name:"Indo",tier:"kecil"},
{id:"densplay",name:"Densplay",tier:"kecil"}
];
const TIER={
kecil:{label:"KECIL",awal:350,win:75,po:300,champ:900,target:"Menang 3 match",tn:3},
menengah:{label:"MENENGAH",awal:800,win:140,po:600,champ:1600,target:"Finis playoff (Top 6)"},
besar:{label:"BESAR",awal:1600,win:220,po:1200,champ:3200,target:"Juara MPL"}
};
function rp(j){try{return rupiah(j);}catch(e){return "Rp"+j+" jt";}}
/* ---------- state ---------- */
function defState(){
try{
if(typeof S==="undefined"||!S)return;
if(S.sp2===undefined)S.sp2=null;
if(!S.sp2Stats)S.sp2Stats={total:0,wins:0,playoff:false,champ:false};
if(S.sp2offers===undefined)S.sp2offers=null;
if(S.sp2Renewal===undefined)S.sp2Renewal=null;
if(S.sp2flash===undefined)S.sp2flash=null;
if(S.sp2lastAward===undefined)S.sp2lastAward="";
if(S.sp2Downgrade===undefined)S.sp2Downgrade=false;
if(S.sp2Season!==S.season){S.sp2Season=S.season;S.sp2Stats={total:0,wins:0,playoff:false,champ:false};}
}catch(e){}
}
function spSponsor(id){return SP2.find(s=>s.id===id)||null;}
function spActive(){
try{
defState();
if(!S||!S.sp2)return null;
const T=TIER[S.sp2.tier]||TIER.kecil;
return{id:S.sp2.id,name:S.sp2.name,tier:S.sp2.tier,tierLabel:T.label,
awal:S.sp2.awal,win:S.sp2.win,po:S.sp2.po,champ:S.sp2.champ,target:T.target,
logoURL:function(){try{return window.__logoURLs?window.__logoURLs["pack:sponsor:"+S.sp2.id]:null;}catch(e){return null;}}};
}catch(e){return null;}
}
window.spActive=spActive;
function targetDone(){
try{
const T=TIER[S.sp2.tier];
if(T.tn)return S.sp2Stats.wins>=T.tn;
if(S.sp2.tier==="menengah")return !!S.sp2Stats.playoff;
if(S.sp2.tier==="besar")return !!S.sp2Stats.champ;
return false;
}catch(e){return false;}
}
function targetProgress(){
try{
const T=TIER[S.sp2.tier];
if(T.tn)return S.sp2Stats.wins+" / "+T.tn;
if(S.sp2.tier==="menengah")return S.sp2Stats.playoff?"Tercapai ✔":"Belum masuk playoff";
return S.sp2Stats.champ?"Tercapai ✔":"Belum juara";
}catch(e){return "";}
}
/* ---------- award: bonus menang match (sekali per match, semua jalur) ---------- */
function awardWin(kind,opp,my,their){
defState();
if(!S||!S.sp2)return false;
const key=S.season+"|"+(kind||"reg")+"|"+(kind==="reg"?S.day:opp)+"|"+opp+"|"+my+"-"+their;
if(S.sp2lastAward===key)return false;
S.sp2lastAward=key;
S.cash=Math.max(0,Math.round((+S.cash||0)+S.sp2.win));
S.sp2Stats.wins++;
S.sp2Stats.total+=S.sp2.win;
S.sp2flash=S.sp2.win;
try{news("💼 Bonus sponsor menang match: +"+rp(S.sp2.win)+" ("+S.sp2.name+")");}catch(e){}
try{save();}catch(e){}
return true;
}
/* ---------- tawaran ---------- */
function pickFrom(tier,exclude){
const pool=SP2.filter(s=>s.tier===tier&&exclude.indexOf(s.id)<0);
if(!pool.length)return null;
return pool[Math.random()*pool.length|0];
}
function genOffers(){
defState();
let cards=[];
if(S.sp2Renewal){
cards.push({renewal:true,s:S.sp2Renewal});
const ex=[S.sp2Renewal.id];
const others=SP2.filter(s=>s.id!==S.sp2Renewal.id&&ex.indexOf(s.id)<0);
while(cards.length<3&&others.length){
const o=others.splice(Math.random()*others.length|0,1)[0];
ex.push(o.id);cards.push({s:o});
}
}else{
const tiers=S.sp2Downgrade?["kecil","kecil","menengah"]:["kecil","menengah","besar"];
const ex=[];
tiers.forEach(t=>{
const o=pickFrom(t,ex);
if(o){ex.push(o.id);cards.push({s:o});}
});
}
S.sp2offers=cards.map(c=>c.s.id);
return cards;
}
function spCardHTML(card){
const s=card.s,T=TIER[s.tier]||TIER.kecil;
const url=(typeof window.__logoURLs!=="undefined"&&window.__logoURLs["pack:sponsor:"+s.id])||null;
const logo=url?'<img class="spcardlogo" src="'+url+'" alt="">':'<span class="spcardlogo sptext">'+s.name.slice(0,2).toUpperCase()+'</span>';
return '<div class="spoffcard">'+logo+
'<div class="spoffinfo"><b>'+s.name+'</b> <span class="sptier">'+T.label+'</span>'+
'<div class="muted" style="font-size:10px">Durasi: 1 musim</div>'+
'<div class="spnum">Bayaran awal: <b>'+rp(T.awal)+'</b></div>'+
'<div class="spnum">Bonus / menang match: <b>'+rp(T.win)+'</b></div>'+
'<div class="spnum">Bonus masuk playoff: <b>'+rp(T.po)+'</b></div>'+
'<div class="spnum">Bonus juara: <b>'+rp(T.champ)+'</b></div>'+
'<div class="spnum">Target musim: <b>'+T.target+'</b></div></div>'+
(card.renewal?'<div class="spren">🏷️ PERPANJANGAN — bayaran naik dari musim lalu</div>':'')+
'<button class="sppick" data-sppick="'+s.id+'">✍️ Pilih '+s.name+'</button>'+
'<div class="spconfirm" data-spconf="'+s.id+'" style="display:none">Tandatangani kontrak <b>'+s.name+'</b>? <button class="yes" data-spyes="'+s.id+'">Ya</button> <button class="no" data-spno="1">Batal</button></div>'+
'</div>';
}
/* ---------- layar tawaran (wajib pilih 1) ---------- */
let offerVisible=false;
function openOffer(){
defState();
if(offerVisible)return;
let ov=document.getElementById("spoffer");
if(!ov){ov=document.createElement("div");ov.id="spoffer";ov.className="mediaov";window.appMount().appendChild(ov);}
const cards=genOffers();
ov.innerHTML='<div class="mediapanel spwide"><h2><span>💼 TAWARAN SPONSOR MUSIM '+S.season+'</span></h2>'+
'<div class="muted" style="font-size:11px;margin-bottom:8px">Pilih satu sponsor untuk musim ini — bayaran awal langsung masuk kas tim.</div>'+
'<div class="spoffers">'+cards.map(spCardHTML).join("")+'</div></div>';
ov.classList.add("open");offerVisible=true;
try{save();}catch(e){}
ov.querySelectorAll("[data-sppick]").forEach(b=>b.addEventListener("click",()=>{
ov.querySelectorAll(".spconfirm").forEach(c=>c.style.display="none");
const cf=ov.querySelector('[data-spconf="'+b.dataset.sppick+'"]');if(cf)cf.style.display="block";
}));
ov.querySelectorAll("[data-spyes]").forEach(b=>b.addEventListener("click",()=>{
const id=b.dataset.spyes;
const card=cards.find(c=>c.s.id===id)||null;
const base=card?card.s:spSponsor(id);if(!base)return;
const T=TIER[base.tier]||TIER.kecil;
const awal=card&&card.renewal?base.awal:T.awal;
S.sp2={id:base.id,name:base.name,tier:base.tier,awal:awal,win:T.win,po:T.po,champ:T.champ};
S.cash=Math.max(0,Math.round((+S.cash||0)+awal));
S.sp2Stats={total:awal,wins:0,playoff:false,champ:false};
S.sp2flash=null;S.sp2Renewal=null;S.sp2offers=null;
try{news("💼 Sponsor "+S.sp2.name+" ("+T.label+") — bayaran awal +"+rp(awal));}catch(e){}
try{save();}catch(e){}
ov.classList.remove("open");offerVisible=false;
try{if(typeof render==="function")render();}catch(e){}
}));
ov.querySelectorAll("[data-spno]").forEach(b=>b.addEventListener("click",()=>{
ov.querySelectorAll(".spconfirm").forEach(c=>c.style.display="none");
}));
}
/* ---------- kartu sponsor di lobby + logo di header/draft/juara ---------- */
function spDecorate(){
try{
defState();
if(typeof view==="undefined")return;
if(view==="dash"&&S){
const right=document.querySelector(".lobby-right");
if(right&&!right.querySelector(".spcard")){
if(S.sp2){
const T=TIER[S.sp2.tier]||TIER.kecil;
const url=spActive()&&spActive().logoURL();
const logo=url?'<img src="'+url+'" alt="">':'<span class="sptextbox">'+S.sp2.name.slice(0,2).toUpperCase()+'</span>';
const d=document.createElement("div");
d.className="spcard";
d.innerHTML='<b>💼 SPONSOR</b><div class="spcrow">'+logo+'<div class="spcinfo"><b>'+S.sp2.name+'</b> <span class="sptier">'+T.label+'</span>'+
'<div class="muted" style="font-size:10px">Target: '+T.target+' — <b style="color:'+(targetDone()?"var(--green,#35c57a)":"var(--gold,#f5c451)")+'">'+targetProgress()+'</b></div>'+
'<div class="muted" style="font-size:10px">Total musim ini: <b style="color:var(--green,#35c57a)">'+rp(S.sp2Stats.total)+'</b></div></div></div>';
right.prepend(d);
}else if(!offerVisible){
const d=document.createElement("div");d.className="spcard";
d.innerHTML='<b>💼 SPONSOR</b><div class="muted" style="font-size:10px">Belum ada sponsor aktif.</div>';
right.prepend(d);
}
}
if(!S.sp2&&!offerVisible){
setTimeout(()=>{try{if(view==="dash"&&!window.__mmActive&&!S.sp2)openOffer();}catch(e){}},350);
}
}
if(view==="dash"&&S.sp2){
const top=document.querySelector(".lobby-top");
if(top&&typeof window.__logoURLs!=="undefined"&&window.__logoURLs["pack:sponsor:"+S.sp2.id]&&!top.querySelector(".spmarksp")){
top.insertAdjacentHTML("beforeend",'<img class="spmarksp" src="'+window.__logoURLs["pack:sponsor:"+S.sp2.id]+'" alt="" style="width:20px;height:20px;object-fit:contain;border-radius:5px;background:#131722cc;border:1px solid rgba(245,196,81,.4);padding:1px;flex:none">');
}
}
if(view==="match"&&S.series&&S.series.phase==="draft"&&S.sp2){
const mine=[...document.querySelectorAll(".side")].find(s=>s.textContent.indexOf("(kamu)")>=0);
if(mine&&!mine.querySelector(".spmarksp")){
const url=typeof window.__logoURLs!=="undefined"?window.__logoURLs["pack:sponsor:"+S.sp2.id]:null;
const row=mine.querySelector(".row");
if(row&&url)row.insertAdjacentHTML("beforeend",'<img class="spmarksp" src="'+url+'" alt="" style="width:18px;height:18px;object-fit:contain;border-radius:5px;background:#131722cc;border:1px solid rgba(245,196,81,.4);padding:1px;flex:none">');
}
}
if(view==="po"&&typeof champion==="function"&&champion()&&S.sp2){
const cc=[...document.querySelectorAll(".card")].find(c=>c.textContent.indexOf("Juara MPL ID")>=0);
if(cc&&!cc.querySelector(".spmarksp")){
const url=typeof window.__logoURLs!=="undefined"?window.__logoURLs["pack:sponsor:"+S.sp2.id]:null;
if(url)cc.insertAdjacentHTML("afterbegin",'<img class="spmarksp" src="'+url+'" alt="" style="width:26px;height:26px;object-fit:contain;border-radius:6px;background:#131722cc;border:1px solid rgba(245,196,81,.4);padding:1px;flex:none">');
}
}
}catch(e){}
}
/* ---------- baris bonus di hasil match ---------- */
function spDecorateResult(){
try{
if(typeof S==="undefined"||!S||!S.sp2flash)return;
if(view==="match"&&S.series&&S.series.phase!=="live"){
const card=[...document.querySelectorAll(".endcard")][0];
if(card&&!card.querySelector(".spbonusline")){
const el=card.querySelector(".muted");
if(el)el.insertAdjacentHTML("beforebegin",'<div class="spbonusline" style="font-size:11px;font-weight:800;color:var(--green,#35c57a)">💼 Bonus sponsor: +'+rp(S.sp2flash)+'</div>');
}
}
}catch(e){}
}
/* ---------- hooks: semua lewat wrapper, logika game asli tidak diubah ---------- */
function hookAll(){
/* bonus menang match: afterMySeries dipanggil game untuk SETIAP penyelesaian series tim saya
   (live, simulasi, playoff, internasional) — dedupe pakai mark supaya tidak dobel */
if(typeof window.afterMySeries==="function"&&!window.afterMySeries.__sp){
const origA=window.afterMySeries;
window.afterMySeries=function(opp,my,their,bo,kind,derby,stage){
const r=origA.apply(this,arguments);
try{
defState();
if(S&&S.sp2&&my>their)awardWin(kind||"reg",opp,my,their);
}catch(e){}
return r;
};
window.afterMySeries.__sp=true;
}
/* jalur live: bonus + baris hasil muncul di layar hasil (sebelum closeSeries) */
if(typeof window.finishGame==="function"&&!window.finishGame.__sp){
const origF=window.finishGame;
window.finishGame=function(){
const r=origF.apply(this,arguments);
try{
const x=S&&S.series;
if(x&&x.phase!=="live"){
const winSide=x.sa>x.sb?"blue":x.sb>x.sa?"red":null;
const myC=myColor(x);
if(winSide&&sideTeam(x,winSide)===S.myId){
const opp=sideTeam(x,winSide===myC?"red":"blue");
const my=winSide===myC?x.sa:x.sb,their=winSide===myC?x.sb:x.sa;
if(S.sp2&&awardWin(x.kind||"reg",opp,my,their,x.gameNo)){} // mark dgn gameNo agar baris muncul per game penentu
}
}
}catch(e){}
return r;
};
window.finishGame.__sp=true;
}
/* bonus masuk playoff */
if(typeof window.startPlayoff==="function"&&!window.startPlayoff.__sp){
const origP=window.startPlayoff;
window.startPlayoff=function(){
const r=origP.apply(this,arguments);
try{
defState();
if(S.po&&S.po.seeds.indexOf(S.myId)>=0&&!S.sp2Stats.playoff){
S.sp2Stats.playoff=true;
if(S.sp2){S.cash=Math.max(0,Math.round((+S.cash||0)+S.sp2.po));S.sp2Stats.total+=S.sp2.po;}
try{news("💼 Bonus masuk playoff sponsor "+S.sp2.name+": +"+rp(S.sp2.po));}catch(e){}
try{save();}catch(e){}
}
}catch(e){}
return r;
};
window.startPlayoff.__sp=true;
}
/* bonus juara */
if(typeof window.championBonus==="function"&&!window.championBonus.__sp){
const origC=window.championBonus;
window.championBonus=function(){
const r=origC.apply(this,arguments);
try{
defState();
if(typeof champion==="function"&&champion()===S.myId&&!S.sp2Stats.champ){
S.sp2Stats.champ=true;
if(S.sp2){S.cash=Math.max(0,Math.round((+S.cash||0)+S.sp2.champ));S.sp2Stats.total+=S.sp2.champ;}
try{news("💼 Bonus JUARA sponsor "+S.sp2.name+": +"+rp(S.sp2.champ));}catch(e){}
try{save();}catch(e){}
}
}catch(e){}
return r;
};
window.championBonus.__sp=true;
}
/* akhir musim: ringkasan sponsor, perpanjang/turun tingkat, reset musiman */
if(typeof window.newSeason==="function"&&!window.newSeason.__sp){
const origN=window.newSeason;
window.newSeason=function(){
let summary=null;
try{
defState();
if(S&&S.sp2){
summary={name:S.sp2.name,tierLabel:(TIER[S.sp2.tier]||{}).label||"?",target:(TIER[S.sp2.tier]||{}).target||"",achieved:targetDone(),total:S.sp2Stats.total,paid:!!S.sp2Stats.playoff,winCount:S.sp2Stats.wins};
if(targetDone()){
const R=spActive();
S.sp2Renewal={id:R.id,name:R.name,tier:R.tier,awal:Math.round(R.awal*1.3),win:Math.round(R.win*1.3),po:R.po,champ:R.champ};
S.sp2Downgrade=false;
}else{S.sp2Renewal=null;S.sp2Downgrade=true;}
}
}catch(e){}
const r=origN.apply(this,arguments);
try{
defState();
S.sp2=null;S.sp2offers=null;S.sp2flash=null;S.sp2lastAward="";
S.sp2Stats={total:0,wins:0,playoff:false,champ:false};S.sp2Season=S.season;
if(summary)showSpSummary(summary);
try{save();}catch(e){}
}catch(e){}
return r;
};
window.newSeason.__sp=true;
}
}
/* ---------- ringkasan akhir musim ---------- */
function showSpSummary(sm){
let ov=document.getElementById("spsummary");
if(!ov){ov=document.createElement("div");ov.id="spsummary";ov.className="mediaov";window.appMount().appendChild(ov);}
ov.innerHTML='<div class="mediapanel"><h2><span>💼 RINGKASAN SPONSOR</span><button data-spx="1" aria-label="Tutup">✕</button></h2>'+
'<div class="mnews"><h3 class="'+(sm.achieved?"w":"l")+'">'+sm.name+' — target '+(sm.achieved?"TERCAPAI ✔":"GAGAL ✖")+'</h3>'+
'<div class="mmeta">Target: '+sm.target+' · Match dimenangkan: '+sm.winCount+'</div>'+
'<div class="mcmt">Bonus playoff dibayar: '+(sm.playoffPaid?"✔":"—")+' · Bonus juara dibayar: '+(sm.champPaid?"✔":"—")+'</div>'+
'<div class="meff">Total diterima musim ini: '+rp(sm.total)+'</div>'+
(sm.achieved?'<div class="muted" style="font-size:10px;margin-top:4px">Sponsor menawarkan perpanjangan (bayaran naik) — lihat tawaran musim depan.</div>':'<div class="muted" style="font-size:10px;margin-top:4px">Musim depan: tawaran sponsor tingkat lebih kecil.</div>')+
'</div><div class="mcho"><button data-spx="1">Lanjut</button></div></div>';
ov.classList.add("open");
ov.querySelectorAll("[data-spx]").forEach(b=>b.addEventListener("click",()=>ov.classList.remove("open")));
}
/* ---------- css ---------- */
function spCss(){
const st=document.createElement("style");
st.textContent=".spcard{border:1px solid rgba(245,196,81,.45);border-radius:10px;background:var(--panel2,#1b2130);padding:8px;margin-bottom:8px;font-size:11px}.spcrow{display:flex;gap:8px;align-items:center}.spcard img,.spcrow img{width:34px;height:34px;object-fit:contain;border-radius:6px;background:#0d0a12;flex:none}.spcrow .sptextbox,.spcrow .sptextbox{width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;border-radius:6px;background:#0d0a12;border:1px solid var(--line,#2a3244);font-weight:900;color:var(--gold,#f5c451);flex:none}.spcinfo{min-width:0}.sptier{font-size:9px;font-weight:900;background:var(--red,#e5263d);color:#fff;border-radius:4px;padding:1px 5px}.spmarksp{flex:none}.spbonusline{border-top:1px dashed var(--line,#2a3244);padding-top:4px;margin-top:3px}.spwide{width:min(680px,100%)}.spoffers{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px}.spoffcard{border:1px solid var(--line,#2a3244);border-radius:10px;background:var(--panel2,#1b2130);padding:8px;font-size:11px;position:relative}.spcardlogo{width:44px;height:44px;object-fit:contain;border-radius:8px;background:#0d0a12;display:inline-flex;align-items:center;justify-content:center;font-weight:900;color:var(--gold,#f5c451)}.sptext{border:1px dashed var(--line,#2a3244)}.spoffinfo b{font-size:13px}.spoffinfo .muted{margin:3px 0}.spnum{font-size:10.5px;padding:1px 0;border-top:1px dashed var(--line,#2a3244)}.spnum b{color:var(--gold,#f5c451)}.sptier{font-size:9px;font-weight:900;background:var(--red,#e5263d);color:#fff;border-radius:4px;padding:1px 5px}.sppick{width:100%;min-height:38px;margin-top:6px;font-weight:900;color:#fff;background:linear-gradient(125deg,#ff2e4c,#c8102e);border:0;border-radius:8px}.spconfirm{display:none;margin-top:5px;font-size:11px;font-weight:800;background:#0d0a12;border:1px solid rgba(245,196,81,.5);border-radius:8px;padding:6px}.spconfirm .yes{min-height:32px;background:linear-gradient(125deg,#ff2e4c,#c8102e);color:#fff;border:0;border-radius:7px;font-weight:900;padding:4px 10px}.spconfirm .no{min-height:32px;background:var(--panel,#131722);border:1px solid var(--line,#2a3244);color:var(--text,#e9edf5);border-radius:7px;font-weight:800;padding:4px 10px}.spren{font-size:10px;font-weight:900;color:var(--gold,#f5c451);background:rgba(245,196,81,.12);border:1px dashed rgba(245,196,81,.5);border-radius:7px;padding:3px 6px;margin-top:5px}.spmarksp{flex:none}";
document.head.appendChild(st);
}
/* ---------- start ---------- */
function spHookRender(){
if(typeof window.render==="function"&&!window.render.__sp){
const orig=window.render;
window.render=function(){const r=orig.apply(this,arguments);try{spDecorate();}catch(e){}return r;};
window.render.__sp=true;
}
if(typeof window.liveView==="function"&&!window.liveView.__sp){
const origLV=window.liveView;
window.liveView=function(x){
let html=origLV.apply(this,arguments);
try{
if(x&&x.phase!=="live"&&S&&S.sp2flash){
const el=document.createElement("div");el.innerHTML=html;
const end=el.querySelector(".endcard .muted");
if(end){end.insertAdjacentHTML("beforebegin",'<div class="spbonusline" style="font-size:11px;font-weight:800;color:var(--green,#35c57a)">💼 Bonus sponsor: +'+rp(S.sp2flash)+'</div>');html=el.innerHTML;}
}
}catch(e){}
return html;
};
window.liveView.__sp=true;
}
}
function start(){
spCss();defState();hookAll();spHookRender();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();
