"use strict";
// ============================================================
// DATA.JS — data tim, pemain, hero, jadwal + helper umum.
// Edit di sini kalau mau ubah DATA (tim, pemain, hero, meta, jadwal).
// ============================================================
const KEY="mplManagerSave_v1";
const ROLES=["EXP","Jungler","Mid","Gold","Roamer"];
const BUDGETS={sultan:{n:"Sultan",v:12000},normal:{n:"Normal",v:6000},nol:{n:"Dari Nol",v:1500}}; // juta rupiah
const ICONS=["🦁","🐉","🦅","🐺","🐯","🦈","👑","⚡","🔥","💀","⚔️","🛡️"];
/* ===== DATABASE HERO (40) : 8 per role ===== */
const HEROES={
EXP:["Yu Zhong","Terizla","Paquito","Arlott","Phoveus","Cici","Lapu-Lapu","Benedetta"],
Jungler:["Ling","Lancelot","Fanny","Hayabusa","Fredrinn","Barats","Joy","Suyou"],
Mid:["Pharsa","Yve","Valentina","Luo Yi","Kagura","Lunox","Zhuxin","Xavier"],
Gold:["Beatrix","Claude","Brody","Karrie","Moskov","Harith","Wanwan","Granger"],
Roamer:["Tigreal","Khufra","Atlas","Franco","Chou","Mathilda","Angela","Minotaur"]
};
/* Info draft: [kekuatan meta, fase puncak E/M/L, damage P/M, CC 0-3, tebal 0-3, hero yang di-counter] */
const HINFO={
"Yu Zhong":[84,"M","P",1,2,["Paquito","Benedetta"]],"Terizla":[83,"M","P",2,2,["Lapu-Lapu","Fredrinn"]],"Paquito":[86,"E","P",2,1,["Terizla","Harith"]],"Arlott":[85,"M","P",3,2,["Yu Zhong","Ling"]],
"Phoveus":[80,"M","M",2,2,["Fanny","Paquito","Benedetta"]],"Cici":[87,"L","P",1,1,["Terizla","Barats"]],"Lapu-Lapu":[79,"M","P",2,2,["Cici","Arlott"]],"Benedetta":[78,"M","P",1,1,["Pharsa","Xavier"]],
"Ling":[86,"L","P",0,0,["Beatrix","Pharsa"]],"Lancelot":[82,"E","P",0,0,["Yve","Brody"]],"Fanny":[84,"M","P",0,0,["Pharsa","Moskov"]],"Hayabusa":[82,"L","P",0,0,["Xavier","Granger"]],
"Fredrinn":[87,"M","P",2,3,["Joy","Lancelot"]],"Barats":[81,"M","M",2,3,["Fredrinn","Hayabusa"]],"Joy":[85,"M","M",1,1,["Ling","Kagura"]],"Suyou":[88,"E","P",1,2,["Lancelot","Hayabusa"]],
"Pharsa":[83,"M","M",1,0,["Terizla","Barats"]],"Yve":[82,"L","M",2,0,["Fredrinn","Atlas"]],"Valentina":[86,"M","M",2,0,["Atlas","Tigreal"]],"Luo Yi":[85,"M","M",3,0,["Lapu-Lapu","Minotaur"]],
"Kagura":[79,"E","M",2,0,["Franco","Chou"]],"Lunox":[83,"L","M",0,0,["Barats","Fredrinn"]],"Zhuxin":[88,"M","M",3,0,["Ling","Fanny","Wanwan"]],"Xavier":[81,"L","M",2,0,["Cici","Angela"]],
"Beatrix":[85,"M","P",0,0,["Claude","Moskov"]],"Claude":[86,"L","P",0,0,["Tigreal","Minotaur"]],"Brody":[81,"E","P",1,1,["Karrie","Wanwan"]],"Karrie":[82,"L","P",0,0,["Fredrinn","Barats","Atlas"]],
"Moskov":[80,"L","P",2,0,["Harith","Kagura"]],"Harith":[86,"L","M",1,1,["Brody","Khufra"]],"Wanwan":[84,"L","P",0,0,["Franco","Terizla"]],"Granger":[83,"E","P",0,0,["Claude","Lunox"]],
"Tigreal":[83,"M","P",3,3,["Claude","Wanwan"]],"Khufra":[84,"E","P",3,3,["Fanny","Ling","Wanwan"]],"Atlas":[87,"M","M",3,3,["Beatrix","Granger"]],"Franco":[79,"E","P",3,2,["Fanny","Pharsa"]],
"Chou":[81,"E","P",3,1,["Valentina","Pharsa"]],"Mathilda":[85,"M","M",1,1,["Khufra","Franco"]],"Angela":[80,"L","M",1,0,["Suyou","Lancelot"]],"Minotaur":[82,"L","P",3,3,["Harith","Joy"]]
};
/* ===== DATABASE TIM =====
Pemain: [nama, mekanik, makro, teamfight, mental]. Angka = perkiraan untuk game, bukan data resmi. */
const TEAMS=[
{id:"onic",name:"ONIC",tag:"ONIC",color:"#f5c400",p:[["Lutpiii",89,87,89,88],["Kairi",95,92,91,93],["S A N Z",93,90,92,89],["Kelra",91,85,89,86],["Kiboy",90,93,92,91]],sub:[[4,"SamueL",74]]},
{id:"rrq",name:"RRQ Hoshi",tag:"RRQ",color:"#f28c13",p:[["Lynch",83,80,82,80],["Demonkite",87,83,85,84],["Rinz",85,83,85,82],["Arthur",84,79,82,80],["Idok",82,84,83,81]],sub:[[2,"Clayyy",82],[3,"Kuroky",76]]},
{id:"evos",name:"EVOS",tag:"EVOS",color:"#2f6bff",p:[["Rendyy",82,80,82,81],["Alberttt",90,85,86,83],["DrianW",82,80,83,79],["Erlan",87,81,84,82],["Muezza",80,83,82,82]],sub:[[0,"Vell",74],[2,"Ryzaa",73]]},
{id:"ae",name:"Alter Ego",tag:"AE",color:"#d62d3a",p:[["Nino",86,84,85,83],["Affan",80,78,79,78],["Dalvin",79,77,79,76],["Dingarai",81,76,79,77],["Alexander",80,82,81,80]],sub:[[1,"Reyy",75],[2,"Halim",74],[4,"Ivann",72]]},
{id:"btr",name:"Bigetron by Vitality",tag:"BTR",color:"#ffdd00",p:[["Shogun",88,87,88,87],["Nnael",89,88,89,86],["Moreno",88,89,89,88],["EMANN",92,86,90,89],["Finn",86,89,90,87]],sub:[[4,"Miguel",74]]},
{id:"geek",name:"Geek Fam",tag:"GEEK",color:"#8b5cf6",p:[["MarceL",84,82,83,81],["Nazara",83,81,82,80],["A B O Y",85,84,85,82],["KennzyySkie",84,79,82,80],["AudyTzy",80,81,82,79]],sub:[[0,"Febriii",72]]},
{id:"dewa",name:"Dewa United",tag:"DEWA",color:"#c9a24b",p:[["QINN",80,78,80,77],["Hazle",80,76,78,76],["Octa",81,79,80,78],["Maybeee",82,77,79,78],["Itoshi Kesu",77,79,79,77]],sub:[[4,"RuL Good",70]]},
{id:"tlid",name:"Team Liquid ID",tag:"TLID",color:"#3b82c4",p:[["Aran",84,83,84,83],["Kevin",81,80,81,79],["Drichel",83,81,83,81],["Keven",82,79,81,80],["Lyoni",81,83,83,82]],sub:[[2,"Anaver",73]]},
{id:"navi",name:"NAVI",tag:"NAVI",color:"#ffe100",p:[["Karss",79,76,78,76],["Andoryuuu",81,77,79,77],["Jiizee",79,77,78,76],["Zeonn",80,75,78,77],["APHRO",76,78,78,77]],sub:[[0,"Febbb",70],[1,"Joshua",71]]}
];
/* Pemain bebas fiktif (rookie) per role: [nama, ovr] */
const ROOKIES=[
[["Bang Jago",58],["Tebas",63],["Karang",69],["Bima",75]],
[["Kancil",59],["Siluman",64],["Petir",70],["Garuda",76]],
[["Cuplis",58],["Mantra",63],["Ilusi",69],["Sukma",75]],
[["Peluru",59],["Ujang",64],["Busur",70],["Raden",76]],
[["Ganjel",58],["Tameng",63],["Jangkar",69],["Benteng",75]]
];
/* ===== UTIL ===== */
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rupiah=j=>j>=1000?"Rp"+(j/1000).toFixed(2).replace(".",",")+" M":"Rp"+j+" jt";
const ovr=p=>Math.round((p.mek+p.mak+p.tf+p.men)/4);
const price=p=>Math.round((100+Math.pow(Math.max(0,ovr(p)-55),2)*1.7)/25)*25;
const hash=s=>[...s].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7);
function heroesFor(name,role){const l=HEROES[role],h=hash(name);return [0,3,5].map(o=>l[(h+o)%l.length]);}
function mkPlayer(name,role,s,from){const [mek,mak,tf,men]=s;return{name,role,mek,mak,tf,men,from,heroes:heroesFor(name,role)};}
function fromOvr(name,role,o,from){const d=hash(name)%3;return mkPlayer(name,role,[o+d,o-d,o+1,o-1],from);}
function baseTeams(){
return TEAMS.map(t=>({id:t.id,name:t.name,tag:t.tag,color:t.color,icon:"",
roster:t.p.map((a,i)=>mkPlayer(a[0],ROLES[i],a.slice(1),t.name))}));
}
function market(role){
const i=ROLES.indexOf(role),out=[];
baseTeams().forEach(t=>out.push(t.roster[i]));
TEAMS.forEach(t=>t.sub.filter(s=>s[0]===i).forEach(s=>out.push(fromOvr(s[1],role,s[2],t.name))));
ROOKIES[i].forEach(r=>out.push(fromOvr(r[0],role,r[1],"Free agent")));
return out.sort((a,b)=>price(a)-price(b));
}
/* Tim asal yang kehilangan pemain diisi cadangan, atau pemain akademi */
function refill(teams,taken){
const used=new Set(taken.map(p=>p.name));
teams.forEach(t=>{
const src=TEAMS.find(x=>x.id===t.id);
t.roster=t.roster.map((p,i)=>{
if(!used.has(p.name))return p;
const s=src.sub.find(x=>x[0]===i&&!used.has(x[1]));
return s?fromOvr(s[1],ROLES[i],s[2],t.name):fromOvr(t.tag+" Akademi",ROLES[i],Math.max(68,ovr(p)-9),t.name);
});
});
}
/* ===== JADWAL: double round robin (circle method) ===== */
function makeSchedule(ids){
const a=ids.slice().sort(()=>Math.random()-.5);
if(a.length%2)a.push(null);
const n=a.length,first=[];
for(let r=0;r<n-1;r++){
const day=[];
for(let i=0;i<n/2;i++){
const h=a[i],w=a[n-1-i];
if(h&&w)day.push(r%2?{a:w,b:h,sa:null,sb:null}:{a:h,b:w,sa:null,sb:null});
}
first.push(day);
a.splice(1,0,a.pop());
}
return first.concat(first.map(d=>d.map(m=>({a:m.b,b:m.a,sa:null,sb:null}))));
}
/* ===== STATE & SAVE ===== */
