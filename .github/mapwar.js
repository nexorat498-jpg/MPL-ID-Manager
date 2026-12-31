"use strict";
// ============================================================
// MAPWAR.JS — simulasi & tampilan Map War (turret, minion, objektif, kill, komentator, canvas).
// Edit di sini kalau mau ubah BALANCE pertandingan (minion/turret/respawn/push) & tampilan map.
// ============================================================
/* ============================================================
   MAP WAR 2D — SATU SUMBER KEJADIAN (SIM = TIMELINE TUNGGAL)
   Semua kill / assist / Turtle / Lord / Steal / turret / First Blood /
   Double Kill / Maniac / Savage lahir dari posisi + HP di map.
   Kill feed, komentator, panel skor, banner membaca sim.events yang sama.
   ============================================================ */
const SECPERMIN=4.2;      // detik nyata per 1 menit game (1x)
const STEP=.005;          // langkah simulasi tetap (menit game)
const MAXMIN=25;
const HARDMIN=90;         // batas aman loop headless: game hanya berakhir kalau base hancur
const MAPROLE={EXP:"#f59e0b",Jungler:"#a855f7",Mid:"#38bdf8",Gold:"#facc15",Roamer:"#34d399"};
/* KALIBRASI map.jpg (aset bawaan): base biru kiri-bawah, merah kanan-atas, sungai diagonal.
   Waypoint lane mengikuti jalan di gambar; turret memakai TURPOS (persis di turret gambar). */
const MAPLANES={
EXP:[[10,87.5],[5.5,68.5],[6.2,44.8],[6,25],[7,11],[31.6,9.1],[44.6,9.1],[56.4,9.1],[67.5,10],[82.7,8.3],[86.7,6.8],[90,12.5]],
Mid:[[10,87.5],[17,75.9],[28.4,62.5],[39,53],[50,50],[60,39],[70,30],[77,22.7],[84,17],[90,12.5]],
Gold:[[10,87.5],[17,87.8],[32,90],[50,90],[66,89.5],[78.5,89.5],[90,88],[95.7,67.6],[94,48.5],[93.4,37.2],[91,20],[90,12.5]]
};
/* Pit sesuai gambar: LORD di arena biru kiri-atas sungai, TURTLE di arena biru kanan-bawah. */
const PITS={lord:{x:26.5,y:25.3},turtle:{x:73,y:70.5}};
const BASEPOS={blue:{x:10,y:87.5},red:{x:90,y:12.5}};
const DEADPOS={blue:{x:10,y:92.5},red:{x:90,y:7.5}}; // barisan pemain mati di depan base
const CENTER={x:50,y:50};
const CAMPS={blue:[[23.5,47.5],[13,58],[18,73],[33,80]],red:[[75,43],[88,40],[65,20],[80,30]]};
/* Posisi turret = persis turret yang tergambar di map (idx 0 = terdekat base sendiri).
   Urutan hancur: luar (idx2) -> tengah (idx1) -> base (idx0); base tak bisa diserang
   sebelum turret sebelumnya di lane yang sama hancur (frontTurret). */
const TURPOS={
blue:{EXP:[[6,25],[6.2,44.8],[5.5,68.5]],Mid:[[39,53],[28.4,62.5],[17,75.9]],Gold:[[50,90],[32,90],[17,87.8]]},
red:{EXP:[[67.5,10],[82.7,8.3],[86.7,6.8]],Mid:[[60,39],[70,30],[77,22.7]],Gold:[[95.7,67.6],[94,48.5],[93.4,37.2]]}
};
/* Turtle hanya awal game: menit 2, respawn 2 menit, berhenti total di menit 8.
   Lord mengambil alih pit yang sama mulai menit 8, respawn 3 menit setelah mati. */
const TURTLE_AT=2,TURTLE_EVERY=2,LORD_AT=8,LORD_EVERY=3;
const PITR=6.2,AGGRO=11,TURHP=90,BASEHP=170,TURDPS=26,TURRETR=6.6,MULTIWIN=.5;
/* ===== UPDATE 5: BALANCE MINION =====
   Gelombang jauh lebih jarang (tiap 30 detik game per lane), jumlah dibatasi,
   minion tanpa pengawal cuma menggelitik turret, turret cepat membersihkan minion,
   pemain yang jaga lane membersihkan gelombang dengan cepat. Push datang dari pemain. */
const WAVE_EVERY=.5;        // menit game antar gelombang per lane (≈30 detik game)
const WAVE_SIZE=2;          // minion per lane per gelombang
const MAX_MINIONS=30;       // batas total minion di map
const MIN_HP=30,MIN_SPD=.55,MIN_DPS=100;  // HP, kecepatan (lane/menit), damage minion vs minion
const MIN_VS_TUR=1.2;       // dps minion ke turret tanpa pemain pengawal (hanya menggelitik)
const MIN_ESCORT=10;        // pengali damage minion kalau ada pemainnya yang ikut push di dekat turret
const ESCORT_R=10;          // radius pemain pengawal dihitung dari turret
const MIN_VS_HERO=90;       // dps pemain ke minion musuh di dekatnya (clear gelombang cepat)
const TUR_VS_MIN=200;       // dps turret ke minion (minion tanpa pengawal cepat habis)
/* Respawn makin lama seiring menit game — hasil dalam DETIK WAKTU GAME (sesuai jam HUD).
   Awal ≈5-10 detik, menit 10 ≈23, menit 15 ≈34, menit 20 ≈45, di atas 20 bisa 50-60 detik. */
function respawnSec(t,d){return Math.min(60,5+t*1.6+t*t*.02+Math.max(0,d-1)*1.5);}
/* Tim yang unggul kill/gold punya pemain yang lebih kuat push struktur (bukan minionnya) */
function pushMult(sim,p){
const me=sim.score[p.c],fo=sim.score[other(p.c)];
const g=Math.max(-.2,Math.min(.5,(me.g-fo.g)/6000)),k=Math.max(-.15,Math.min(.3,(me.k-fo.k)*.02));
return 1+g+k;
}
const MULTINAME={2:"DOUBLE KILL",3:"TRIPLE KILL",4:"MANIAC",5:"SAVAGE"};
const MULTICOLOR={2:"#f59e0b",3:"#fb923c",4:"#e5263d",5:"#a855f7"};
const sideCol=c=>c==="blue"?"#3b82f6":"#e5263d";
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const laneCache={};
const laneSamples={};
function pathAt(lane,t){
const pts=MAPLANES[lane];
if(!laneCache[lane]){let L=0;const seg=[];for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);seg.push(d);L+=d;}laneCache[lane]={L,seg};}
const {L,seg}=laneCache[lane];let d=Math.max(0,Math.min(1,t))*L;
for(let i=0;i<seg.length;i++){if(d<=seg[i]){const a=pts[i],b=pts[i+1],f=seg[i]?d/seg[i]:0;return{x:a[0]+(b[0]-a[0])*f,y:a[1]+(b[1]-a[1])*f};}d-=seg[i];}
return{x:pts[pts.length-1][0],y:pts[pts.length-1][1]};
}
function laneProj(lane,x,y){
if(!laneSamples[lane]){const arr=[];for(let i=0;i<=24;i++){const t=i/24;arr.push({t,...pathAt(lane,t)});}laneSamples[lane]=arr;}
let best=laneSamples[lane][0],bd=1e9;
for(const s of laneSamples[lane]){const d=Math.hypot(s.x-x,s.y-y);if(d<bd){bd=d;best=s;}}
return{t:best.t,d:bd,x:best.x,y:best.y};
}
function segHitsCenter(ax,ay,bx,by,rad=17){
const dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy;
if(l2<1e-6)return false;
const t=Math.max(0,Math.min(1,((50-ax)*dx+(50-ay)*dy)/l2));
return Math.hypot(ax+dx*t-50,ay+dy*t-50)<rad;
}
const NAV_NODES=[
{x:10,y:87.5},{x:90,y:12.5},{x:6.2,y:44.8},{x:6,y:25},{x:31.6,y:9.1},{x:56.4,y:9.1},
{x:32,y:90},{x:50,y:90},{x:95.7,y:67.6},{x:93.4,y:37.2},{x:28.4,y:62.5},{x:70,y:30},
{x:7,y:11},{x:90,y:88},{x:23.5,y:47.5},{x:33,y:80},{x:75,y:43},{x:88,y:40},
{x:13,y:58},{x:74,y:38},{x:65,y:20}
];
const NAV_EDGES=[
[0,2],[2,3],[3,12],[12,4],[4,5],[5,1],
[0,6],[6,7],[7,13],[13,8],[8,9],[9,1],
[0,10],[11,1],
[0,14],[14,2],[0,15],[15,6],[0,18],[18,2],
[1,16],[16,9],[1,17],[17,13],
[10,14],[10,15],[10,18],[11,16],[11,17],[11,19],[11,20],
[18,3],[18,10],[18,12],[18,14],
[19,8],[19,9],[19,13],[19,16],
[20,4],[20,11],[20,19],
[10,13],[11,12]
];
const NAV_ADJ=NAV_NODES.map(()=>[]);
NAV_EDGES.forEach(([i,j])=>{
const d=dist(NAV_NODES[i],NAV_NODES[j]);
NAV_ADJ[i].push({to:j,d});NAV_ADJ[j].push({to:i,d});
});
function nearestNavNode(x,y,allowCenter){
let best=0,bc=1e9;
for(let i=0;i<NAV_NODES.length;i++){
const n=NAV_NODES[i];
let c=Math.hypot(n.x-x,n.y-y);
if(!allowCenter&&segHitsCenter(x,y,n.x,n.y,16))c+=400;
if(c<bc){bc=c;best=i;}
}
return best;
}
function navPath(sx,sy,tx,ty,allowCenter,retreating,base){
const s=nearestNavNode(sx,sy,allowCenter),e=nearestNavNode(tx,ty,allowCenter);
const N=NAV_NODES.length,ds=Array(N).fill(1e9),prev=Array(N).fill(-1),vis=Array(N).fill(false);
ds[s]=0;
for(let k=0;k<N;k++){
let u=-1,ud=1e9;
for(let i=0;i<N;i++)if(!vis[i]&&ds[i]<ud){ud=ds[i];u=i;}
if(u<0||u===e)break;
vis[u]=true;
for(const ed of NAV_ADJ[u]){
const a=NAV_NODES[u],b=NAV_NODES[ed.to];
let w=ed.d;
if(!allowCenter&&segHitsCenter(a.x,a.y,b.x,b.y,16))w+=450;
if(retreating&&dist(b,base)>dist(a,base)+4)w+=140;
if(ds[u]+w<ds[ed.to]){ds[ed.to]=ds[u]+w;prev[ed.to]=u;}
}
}
const pts=[{x:tx,y:ty}];
let cur=e;
while(cur>=0&&cur!==s){pts.push({x:NAV_NODES[cur].x,y:NAV_NODES[cur].y});cur=prev[cur];}
if(cur===s&&dist({x:sx,y:sy},NAV_NODES[s])>5)pts.push({x:NAV_NODES[s].x,y:NAV_NODES[s].y});
pts.reverse();
return pts;
}
/* idx 0 = terluar (terdepan), idx 2 = terdalam (base) — konsisten dengan kode lama */
const turretPos=(c,lane,idx)=>{const q=TURPOS[c][lane][idx];return{x:q[0],y:q[1]};};
const iniName=n=>(String(n).replace(/[^A-Za-z0-9]/g,"").toUpperCase().slice(0,4))||"?";
function rngFrom(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function nearestLane(x,y){
if(Math.hypot(x-PITS.turtle.x,y-PITS.turtle.y)<11)return"Pit Turtle";
if(Math.hypot(x-PITS.lord.x,y-PITS.lord.y)<11)return"Pit Lord";
let best="Mid",bd=1e9;
["EXP","Mid","Gold"].forEach(l=>{const pr=laneProj(l,x,y);if(pr.d<bd){bd=pr.d;best=l;}});
return best+" lane";
}
/* Kunci kekuatan saat pertandingan dimulai → replay save lama selalu identik */
function lockOf(d,teams){
const o={};
["blue","red"].forEach(c=>{const t=teams[c],ev=evalDraft(d,c,t),picks=d.picks[c];
o[c]={pw:strength(t)+bonusPower(t.id),score:ev.score,phase:ev.phase,
tank:picks.reduce((a,h)=>a+H(h).tank,0),cc:picks.reduce((a,h)=>a+H(h).cc,0),
players:ROLES.map(r=>{const p=pById(t,r),hero=picks.find(h=>roleOf(h)===r)||p.heroes[0];return{name:p.name,role:r,hero,ovr:ovr(p),pow:H(hero).pow,dmgType:H(hero).dmg,beats:H(hero).beats};})};});
return o;
}
function push(sim,e){e.t=sim.t;sim.events.push(e);return e;}
const stag=(sim,c)=>esc(sim.teams[c].tag);
const byId=(sim,id)=>sim.byId[id];
function createSim(d,teams,seed,lock){
const L=lock||lockOf(d,teams),R=rngFrom(seed);
const sim={seed:seed>>>0,R,d,teams,lock:L,t:0,over:false,winner:null,endReason:"",
score:{blue:{k:0,g:2500,tur:0,turtle:0,lord:0},red:{k:0,g:2500,tur:0,turtle:0,lord:0}},
players:[],byId:{},turrets:[],base:{blue:BASEHP,red:BASEHP},obj:null,objIdx:0,nextObjAt:TURTLE_AT,
events:[],plans:{blue:null,red:null},planT:{blue:0,red:0},disperseUntil:{blue:0,red:0},mods:{},buff:{blue:0,red:0},
minions:[],minT:0,first:false,lastFight:-9,sayAt:1.3,cbCool:0,cbBoost:null,cbDefT:0};
["blue","red"].forEach(c=>{
const m=L[c];
sim.mods[c]={base:1+(m.pw-84)/70+m.score/45,cc:m.cc,phase:m.phase};
ROLES.forEach((r,i)=>{
const pl=m.players[i],b=BASEPOS[c],maxHp=Math.round(92+H(pl.hero).tank*10+(pl.ovr-75)*.9);
const p={id:c+"_"+r,c,role:r,name:pl.name,ini:iniName(pl.name),hero:pl.hero,ovr:pl.ovr,
x:b.x+(i-2)*3.2,y:b.y+(c==="blue"?-5:5),tx:b.x,ty:b.y,hp:maxHp,maxHp,
dead:false,respawnAt:0,stun:0,k:0,d:0,a:0,dmg:0,lastHit:null,lastHitT:-9,hitBy:[],
streak:0,lastKill:-9,retri:true,mode:"farm",goal:null,target:null,laned:false,openGoal:null,
healing:false,retreating:0,wp:null,wpT:0,wpKey:"",
dps:44+(pl.ovr-70)*1.2+(pl.pow-83)*.4,objDps:r==="Jungler"?72:44,turDps:r==="Gold"?60:52,baseDps:70,
atk:(pl.dmgType==="M"||r==="Gold")?7:4.8,spd:46+(r==="Jungler"?8:0)+(r==="Roamer"?5:0),
camp:i%4,jit:R()*6.28,slot:i};
sim.players.push(p);sim.byId[p.id]=p;
});
});
["blue","red"].forEach(c=>["EXP","Mid","Gold"].forEach(lane=>[0,1,2].forEach(idx=>{
const q=turretPos(c,lane,idx);sim.turrets.push({c,lane,idx,x:q.x,y:q.y,hp:TURHP,alive:true});
})));
push(sim,{type:"start",log:`Selamat datang di Land of Dawn! ${stag(sim,"blue")} di Blue side, ${stag(sim,"red")} di Red side. Kita mulai!`});
if(teams.derby)push(sim,{type:"say",log:"🔥🔥 INI DIA DERBY YANG DITUNGGU-TUNGGU! Arena meledak, tidak ada yang mau mengalah!"});
return sim;
}
/* ---------- rencana tim (Prioritas 1 Defend → 4 Obj/Final/War → 3 Split Push 1 orang → 2 Farming) ---------- */
function findEnemyCluster(enemies){
let best=null;
for(const e of enemies){
const near=enemies.filter(o=>dist(e,o)<=14);
if(!best||near.length>best.count)best={x:e.x,y:e.y,count:near.length,pts:near};
}
return best;
}
function pickSplitPusher(sim,c,enemies,tac){
const foe=other(c),cands=[];
["EXP","Gold","Mid"].forEach(lane=>{
const tu=frontTurret(sim,foe,lane);
if(!tu)return;
const def=enemies.filter(e=>dist(e,tu)<=22).length;
const pri=lane==="EXP"?0:lane==="Gold"?1:2;
cands.push({lane,tu,def,score:def*12+pri+(tac&&TACTICS[tac].lane===lane?-4:0)});
});
if(!cands.length)return null;
cands.sort((a,b)=>a.score-b.score);
const pick=cands[0];
const role=pick.lane==="EXP"?"EXP":pick.lane==="Gold"?"Gold":"Mid";
return{role,lane:pick.lane,turret:pick.tu,def:pick.def};
}
function makePlan(sim,c){
const R=sim.R,foe=other(c),lead=sim.score[c].g-sim.score[foe].g;
let tac=sim.lock.tactic&&sim.lock.tactic[c];if(tac==="fight"&&sim.t<10)tac=null;
const allies=sim.players.filter(p=>p.c===c&&!p.dead);
const enemies=sim.players.filter(p=>p.c===foe&&!p.dead);
const base=BASEPOS[c],eBase=BASEPOS[foe];
const tur=sim.turrets.filter(t=>t.c===foe&&t.alive),down=9-tur.length;
const prev=sim.plans[c];
if(!allies.length){sim.plans[c]={kind:"farm",members:[]};return;}
/* PRIORITAS 1: DEFEND BASE — wajib 3-4 pemain pulang bertahan jika musuh/Lord dekat base */
const baseThreats=enemies.filter(e=>
dist(e,base)<=20||
(sim.buff[foe]>sim.t&&dist(e,base)<=28)||
sim.turrets.some(t=>t.c===c&&t.alive&&t.idx===2&&t.hp<TURHP&&dist(e,t)<=9)
);
if(baseThreats.length){
const throneDanger=baseThreats.filter(e=>dist(e,base)<=14).length>=2||sim.base[c]<BASEHP*.85;
/* UPDATE 5: jumlah defender proporsional (1 pengganggu → 2 defender), Throne kritis → 4-5 */
const count=throneDanger?Math.min(5,allies.length):Math.min(4,baseThreats.length+1,allies.length);
const defenders=allies.slice().sort((a,b)=>dist(a,base)-dist(b,base)).slice(0,count).map(p=>p.role);
const mainT=baseThreats.slice().sort((a,b)=>dist(a,base)-dist(b,base))[0];
sim.plans[c]={kind:"defend",urgent:true,members:defenders,x:mainT.x,y:mainT.y};
return;
}
/* OVERTIME: setelah menit 26 dua tim WAJIB push/defend, tidak boleh farming santai */
if(sim.t>=26){
if(baseThreats.length){
sim.plans[c]={kind:"defend",urgent:true,members:allies.map(p=>p.role),x:base.x,y:base.y};
return;
}
if(siegeOpen(sim,foe)){
sim.plans[c]={kind:"final",members:["EXP","Gold","Roamer","Jungler","Mid"],lane:openLane(sim,foe),x:eBase.x,y:eBase.y};
return;
}
const tgt=pushTarget(sim,foe);
if(tgt){sim.plans[c]={kind:"final",members:["EXP","Gold","Roamer","Jungler","Mid"],lane:tgt.lane,turret:tgt,x:tgt.x,y:tgt.y};return;}
}
/* Bubar segera jika war besar sudah selesai */
if(prev&&prev.kind==="war"){
const stillFighting=enemies.filter(e=>dist(e,prev)<=16).length;
if(stillFighting<2){
sim.disperseUntil[c]=sim.t+1.0;sim.planT[c]=sim.t+1.0;
sim.plans[c]={kind:"farm",members:[]};return;
}
}
/* PRIORITAS 4: NGUMPUL hanya saat Turtle/Lord, final push, atau war besar */
const openL=openLane(sim,foe);
if(openL){
sim.plans[c]={kind:"final",members:["EXP","Gold","Roamer","Jungler","Mid"],lane:openL,x:eBase.x,y:eBase.y};
return;
}
const nearOpen=["EXP","Mid","Gold"].some(l=>{const f=frontTurret(sim,foe,l);return f&&f.idx>=1;});
const weakTur=tur.find(t=>t.hp<TURHP*.7);
const lordPush=sim.buff[c]>sim.t&&down>=1;
/* UPDATE 5: push bersama mulai ±menit 9-13; tim yang unggul gold/kill mengambil inisiatif lebih awal (eager) */
const kLead=sim.score[c].k-sim.score[foe].k,eager=(lead>1500||kLead>=4)?-3:0;
if((down>=4||lordPush||(weakTur&&nearOpen)||(nearOpen&&sim.t>=8+eager)||(sim.t>=10+eager&&down>=1)||(sim.t>=12+eager&&down>=2)||sim.t>=14+eager)&&R()<(eager<0?.95:.9)){
const target=pushTarget(sim,foe);
if(target){
const sideSplit=target.lane==="EXP"?"Gold":target.lane==="Gold"?"EXP":(R()<.5?"Gold":"EXP");
const spTu=frontTurret(sim,foe,sideSplit);
sim.plans[c]={kind:"final",members:["EXP","Gold","Roamer","Jungler","Mid"].filter(r=>!(spTu&&r===sideSplit&&sim.t<19)),lane:target.lane,turret:target,x:target.x,y:target.y};
return;
}
}
if(sim.obj){
const o=sim.obj,pit=PITS[o.kind];
let want=((o.kind==="lord"?.88:.76)-(lead<-2200?.35:0))*(sim.t>=MAXMIN?.5:1);
if(tac)want=Math.min(.97,want*TACTICS[tac].obj[o.kind]*(tac==="late"&&sim.t<10?.6:1));
if(R()<want){
const members=o.kind==="lord"?["Jungler","Roamer","Mid","EXP"]:(lead<-2200?["Jungler","Roamer","Mid"]:["Jungler","Roamer","Mid","EXP"]);
const j=allies.find(p=>p.role==="Jungler");
const steal=o.kind==="lord"&&!!(j&&o.dmg[foe]>o.dmg[c]+20&&o.hp<o.max*.55&&R()<.5);
sim.plans[c]={kind:"contest",members,x:pit.x,y:pit.y,steal};
return;
}
}
if(sim.t>=8&&sim.t>=sim.disperseUntil[c]&&allies.length>=3&&R()<(tac==="fight"?.28:.12)){
const cl=findEnemyCluster(enemies);
if(cl&&cl.count>=3){
const nearAllies=allies.filter(a=>dist(a,cl)<=32);
if(nearAllies.length>=3){
const cap=dist(cl,CENTER)<17.5?2:Math.min(4,nearAllies.length);
const members=nearAllies.sort((a,b)=>dist(a,cl)-dist(b,cl)).slice(0,cap).map(p=>p.role);
sim.plans[c]={kind:"war",members,x:cl.x,y:cl.y};
return;
}
}
}
/* PRIORITAS 3: PUSH LANE — 1 pemain split push lane kosong */
if(tur.length&&sim.t>=sim.disperseUntil[c]){
const sp=pickSplitPusher(sim,c,enemies,tac);
if(sp&&sp.def<2){
sim.plans[c]={kind:"splitpush",members:[sp.role],lane:sp.lane,turret:sp.turret,x:sp.turret.x,y:sp.turret.y};
return;
}
}
/* PRIORITAS 2: FARMING LANE sesuai role */
sim.plans[c]={kind:"farm",members:[]};
}
function laneFront(sim,c,lane){
const fallen=sim.turrets.filter(t=>t.c===other(c)&&t.lane===lane&&!t.alive).length;
const dir=c==="blue"?1:-1;
return Math.max(.18,Math.min(.82,.5+dir*fallen*.13));
}
const aliveTur=(sim,c)=>sim.turrets.filter(t=>t.c===c&&t.alive).length;
/* Turret wajib runtuh berurutan luar→dalam di lane yang sama; Throne hanya terbuka lewat lane yang sudah rata */
/* Titik kumpul (rally) di lane yang sudah terbuka: ±22 unit dari base lawan */
function rallyPoint(lane,foe){
const eb=BASEPOS[foe];
for(let k=1;k<=24;k++){const q=pathAt(lane,foe==="red"?1-k*.045:k*.045);if(dist(q,eb)>=22)return q;}
return pathAt(lane,.5);
}
const frontTurret=(sim,c,lane)=>sim.turrets.filter(t=>t.c===c&&t.lane===lane&&t.alive).sort((a,b)=>a.idx-b.idx)[0]||null;
const laneOpen=(sim,c,lane)=>!frontTurret(sim,c,lane);
const openLane=(sim,c)=>["EXP","Mid","Gold"].find(l=>laneOpen(sim,c,l))||null;
const siegeOpen=(sim,c)=>!!openLane(sim,c);
function pushTarget(sim,c){
const lanes=["EXP","Mid","Gold"].filter(l=>!laneOpen(sim,c,l));
if(!lanes.length)return null;
lanes.sort((a,b)=>sim.turrets.filter(t=>t.c===c&&t.lane===a&&t.alive).length-sim.turrets.filter(t=>t.c===c&&t.lane===b&&t.alive).length);
return frontTurret(sim,c,lanes[0]);
}
/* Detik 0: semua keluar base menuju lane/buff sendiri dulu, baru farming/war setelah sampai */
function openingGoal(sim,p){
const c=p.c;
if(!p.openGoal){
if(p.role==="Jungler"){const cp=CAMPS[c][0];p.openGoal={x:cp[0],y:cp[1],mode:"open",camp:true};}
else{const lane=p.role==="EXP"?"EXP":p.role==="Mid"?"Mid":"Gold",q=pathAt(lane,c==="blue"?.38:.62);p.openGoal={x:q.x,y:q.y,mode:"open",lane};}
}
return p.openGoal;
}
function safeRetreatGoal(sim,p){
const base=BASEPOS[p.c],plan=sim.plans[p.c],lane=p.goal&&p.goal.lane;
/* UPDATE 5: anggota push bersama yang HP rendah mundur sebentar ke titik kumpul di depan turret musuh
   (bukan pulang ke base) → push tidak bubar, pemain cepat balik menekan turret/Throne */
if(plan&&plan.kind==="final"&&plan.members.includes(p.role)&&lane&&MAPLANES[lane]){
const foe=other(p.c),dir=p.c==="blue"?1:-1,ft=frontTurret(sim,foe,lane);
let q=null;
if(ft){const pr=laneProj(lane,ft.x,ft.y);q=pathAt(lane,Math.max(.05,Math.min(.95,pr.t-dir*.09)));}
else q=rallyPoint(lane,foe);
if(q&&dist(p,q)<40)return{x:q.x,y:q.y,mode:"heal",lane,field:true};
}
return{x:base.x,y:base.y,mode:"heal",lane};
}
function roleFarmGoal(sim,p){
const c=p.c,dir=c==="blue"?1:-1;
const alliesInCenter=sim.players.filter(q=>q.c===c&&!q.dead&&q.id!==p.id&&(dist(q,CENTER)<17.5||(q.goal&&dist(q.goal,CENTER)<17.5))).length;
let g=null;
const lc=l=>sim.players.filter(q=>q.c===c&&!q.dead&&q.id!==p.id&&q.goal&&q.goal.lane===l&&["lane","tur","base"].includes(q.goal.mode)).length;
if(p.role==="Jungler"){
const cp=CAMPS[c][p.camp];
g={x:cp[0],y:cp[1],mode:"farm",camp:true};
}else if(p.role==="Roamer"){
const foes=sim.players.filter(e=>e.c!==c&&!e.dead);
const pressured=["Gold","EXP","Mid"].find(l=>{
const al=sim.players.find(a=>a.c===c&&a.role===(l==="Mid"?"Mid":l)&&!a.dead);
const tu=frontTurret(sim,c,l);
return(al&&foes.filter(e=>dist(e,al)<15).length>=2)||(tu&&foes.filter(e=>dist(e,tu)<16).length>=2);
});
const cycle=["Gold","EXP","Mid"][(Math.floor(sim.t/.95)+p.slot)%3];
let lane=pressured||cycle;
if(lane==="Mid"&&alliesInCenter>=2)lane=(Math.floor(sim.t/.95)%2===0)?"Gold":"EXP";
if(lc(lane)>=3){const alt=["EXP","Gold","Mid"].filter(l=>l!==lane&&lc(l)<3);if(alt.length)lane=alt[0];}
const t=Math.max(.16,Math.min(.84,laneFront(sim,c,lane)-dir*.03));
const q=pathAt(lane,t);
g={x:q.x,y:q.y,mode:"lane",lane};
}else{
let lane=p.role==="EXP"?"EXP":p.role==="Mid"?"Mid":"Gold";
if(lc(lane)>=3){const alt=["EXP","Mid","Gold"].filter(l=>l!==lane&&lc(l)<3);if(alt.length)lane=alt[0];}
const wave=Math.sin(sim.t*1.6+p.slot)*.045;
let t=laneFront(sim,c,lane)+wave;
if(sim.t>=15){const pushT=c==="blue"?.62:.38;if(dir>0)t=Math.max(t,pushT);else t=Math.min(t,pushT);}
if(!sim.obj){
if(c==="blue"&&lane==="Mid")t=Math.min(t,.44);
if(c==="red"&&lane==="Mid")t=Math.max(t,.56);
}
t=Math.max(.15,Math.min(.85,t));
const q=pathAt(lane,t);
g={x:q.x,y:q.y,mode:"lane",lane};
}
if(!sim.obj&&dist(g,CENTER)<17.5&&alliesInCenter>=2){
const safeLane=Math.hypot(g.x-10,g.y-50)<Math.hypot(g.x-90,g.y-50)?"EXP":"Gold";
const q=pathAt(safeLane,c==="blue"?.34:.66);
return{x:q.x,y:q.y,mode:"lane",lane:safeLane};
}
return g;
}
function playerGoal(sim,p){
const c=p.c,foe=other(c),plan=sim.plans[c],base=BASEPOS[c];
const inGroupPush=plan&&plan.kind==="final"&&plan.members.includes(p.role);
/* UPDATE 5: ambang mundur diseragamkan (penyerang tidak lagi "bunuh diri" di Throne, defender juga lebih berani) */
const lowCut=inGroupPush?.28:.26;
if(p.hp<p.maxHp*lowCut)p.healing=true;
else if(p.healing&&p.hp>=p.maxHp*.76)p.healing=false;
const enNear=sim.players.filter(q=>q.c===foe&&!q.dead&&dist(p,q)<=13).length;
const alNear=sim.players.filter(q=>q.c===c&&!q.dead&&dist(p,q)<=13).length;
const atBaseDef=plan&&plan.kind==="defend"&&plan.members.includes(p.role)&&dist(p,base)<22;
if(!inGroupPush&&sim.t-p.lastHitT>.12&&((enNear>=2&&alNear===1)||(enNear>=alNear+2))&&p.hp<p.maxHp*.65&&!atBaseDef)p.retreating=Math.max(p.retreating||0,sim.t+.45);
if(p.healing||(p.retreating&&sim.t<p.retreating))return safeRetreatGoal(sim,p);
if(!p.laned)return openingGoal(sim,p);
if(plan){
if(plan.steal&&p.role==="Jungler"&&sim.obj)return{x:PITS.lord.x,y:PITS.lord.y,mode:"obj"};
if(plan.members.includes(p.role)){
if(plan.kind==="defend"){
const foes=sim.players.filter(e=>e.c===foe&&!e.dead&&dist(e,base)<=32).sort((a,b)=>dist(a,base)-dist(b,base));
const tgt=foes[0]||{x:plan.x,y:plan.y};
const lane=dist(p,base)>22?(laneProj("EXP",p.x,p.y).d<laneProj("Gold",p.x,p.y).d?"EXP":"Gold"):null;
return{x:tgt.x,y:tgt.y,mode:"defend",lane};
}
if(plan.kind==="contest"&&sim.obj)return{x:PITS[sim.obj.kind].x,y:PITS[sim.obj.kind].y,mode:"obj"};
if(plan.kind==="splitpush"&&plan.turret&&plan.turret.alive){
const defs=sim.players.filter(e=>e.c===foe&&!e.dead&&dist(e,plan.turret)<=16).length;
if(defs===0||(defs===1&&p.hp>p.maxHp*.42))return{x:plan.turret.x,y:plan.turret.y,mode:"tur",tu:plan.turret,lane:plan.lane};
return roleFarmGoal(sim,p);
}
if(plan.kind==="final"){
const ol=(plan.lane&&laneOpen(sim,foe,plan.lane)?plan.lane:null)||openLane(sim,foe);
if(ol){
/* UPDATE 5: anti-trickle — kalau masih ada defender di base musuh, pemain kumpul dulu di titik rally
   sampai ≥3 pemain hidup sudah dekat, baru bersama-sama masuk mengepung Throne */
const eb=BASEPOS[foe];
const foesNear=sim.players.some(q=>q.c===foe&&!q.dead&&dist(q,eb)<=16);
const alNear=sim.players.filter(q=>q.c===c&&!q.dead&&q.id!==p.id&&dist(q,eb)<=26).length;
if(foesNear&&alNear<2){const rp=rallyPoint(ol,foe);return{x:rp.x,y:rp.y,mode:"lane",lane:ol};}
return{x:eb.x,y:eb.y,mode:"base",lane:ol};
}
const tu=(plan.turret&&plan.turret.alive?plan.turret:null)||pushTarget(sim,foe);
if(tu)return{x:tu.x,y:tu.y,mode:"tur",tu,lane:tu.lane};
}
if(plan.kind==="war"){
if(!sim.obj&&dist(plan,CENTER)<17.5){
const alliesInCenter=sim.players.filter(q=>q.c===c&&!q.dead&&q.id!==p.id&&(dist(q,CENTER)<17.5||(q.goal&&dist(q.goal,CENTER)<17.5))).length;
if(alliesInCenter>=2)return roleFarmGoal(sim,p);
}
return{x:plan.x,y:plan.y,mode:"fight",lane:nearestLane(plan.x,plan.y).replace(" lane","")};
}
}
if((plan.kind==="contest"||plan.kind==="war"||plan.kind==="final")&&!plan.members.includes(p.role)&&sim.t>=sim.disperseUntil[c]){
const sp=pickSplitPusher(sim,c,sim.players.filter(e=>e.c===foe&&!e.dead),sim.lock.tactic&&sim.lock.tactic[c]);
if(sp&&sp.def<2&&sp.role===p.role)return{x:sp.turret.x,y:sp.turret.y,mode:"tur",tu:sp.turret,lane:sp.lane};
}
}
/* LANE KOSONG WAJIB PUSH (UPDATE 5: berlaku di semua keadaan): pemain terdekat dorong lane tanpa penjaga.
   Pengecualian hanya saat tim lagi kontes Turtle/Lord atau defend base. */
const pl2=sim.plans[c];
const teamBusy=!!pl2&&(pl2.kind==="defend"||pl2.kind==="contest");
if(!teamBusy&&sim.t>=1.2&&p.laned){
const empty=["EXP","Mid","Gold"].find(l=>{const tu=frontTurret(sim,foe,l);return tu&&sim.players.filter(e=>e.c===foe&&!e.dead&&dist(e,tu)<=18).length===0;});
if(empty){
const tu=frontTurret(sim,foe,empty);
const pushers=sim.players.filter(q=>q.c===c&&!q.dead&&q.goal&&q.goal.mode==="tur"&&q.goal.lane===empty);
const nearest=sim.players.filter(q=>q.c===c&&!q.dead).sort((x,y)=>dist(x,tu)-dist(y,tu))[0];
if(nearest&&nearest.id===p.id&&pushers.length<2&&p.mode!=="heal")return{x:tu.x,y:tu.y,mode:"tur",tu,lane:empty};
}
}
return roleFarmGoal(sim,p);
}
/* ---------- 1 langkah simulasi: gerak → serang → HP habis → event ---------- */
function stepSim(sim,dt){
if(sim.over)return;
sim.t+=dt;
["blue","red"].forEach(c=>{sim.score[c].g+=(1250+(sim.plans[c]&&sim.plans[c].kind==="farm"?120:0))*dt;});
if(sim.obj&&sim.obj.kind==="turtle"&&sim.t>=LORD_AT){
push(sim,{type:"say",x:sim.obj.x,y:sim.obj.y,log:`Turtle terakhir lenyap dari pit. Menit ${LORD_AT}: Lord mengambil alih pit yang sama!`});
sim.obj=null;sim.nextObjAt=LORD_AT;
["blue","red"].forEach(c=>{sim.plans[c]={kind:"farm",members:[]};sim.disperseUntil[c]=sim.t+1.1;sim.planT[c]=sim.t+1.1;});
}
if(!sim.obj&&sim.t>=sim.nextObjAt)spawnObj(sim);
["blue","red"].forEach(c=>{if(sim.t>=sim.planT[c]){makePlan(sim,c);sim.planT[c]=sim.t+.22;}});
movePlayersSim(sim,dt);
resolveCombat(sim,dt);
turretFire(sim,dt);
updateMinions(sim,dt);
comebackCheck(sim);
ambient(sim);
}
function steerPoint(sim,p,g){
const allowCenter=!!sim.obj||dist(g,CENTER)<17.5||dist(p,CENTER)<16;
if(dist(p,g)<=12)return{x:g.x,y:g.y};
if(g.lane&&MAPLANES[g.lane]){
const pL=laneProj(g.lane,p.x,p.y),gL=laneProj(g.lane,g.x,g.y);
if(pL.d<=9&&gL.d<=12&&Math.abs(gL.t-pL.t)>.06){
const step=Math.sign(gL.t-pL.t)*.15;
if(Math.abs(gL.t-pL.t)<=.15)return{x:g.x,y:g.y};
return pathAt(g.lane,pL.t+step);
}
}
if(dist(p,g)<=18&&(allowCenter||!segHitsCenter(p.x,p.y,g.x,g.y,16)))return{x:g.x,y:g.y};
const key=Math.round(g.x/6)+","+Math.round(g.y/6)+","+(p.mode==="heal"?1:0);
if(!p.wp||!p.wp.length||sim.t>p.wpT||p.wpKey!==key){
p.wp=navPath(p.x,p.y,g.x,g.y,allowCenter,p.mode==="heal",BASEPOS[p.c]);
p.wpT=sim.t+.45;p.wpKey=key;
}
while(p.wp.length>1&&Math.hypot(p.wp[0].x-p.x,p.wp[0].y-p.y)<3.4)p.wp.shift();
return p.wp[0];
}
function movePlayersSim(sim,dt){
sim.players.forEach(p=>{
if(p.dead){
if(sim.t>=p.respawnAt){p.dead=false;p.hp=p.maxHp;p.hitBy=[];p.lastHit=null;p.streak=0;
p.healing=false;p.retreating=0;p.wp=null;p.wpT=0;
const b=BASEPOS[p.c];p.x=b.x+(sim.R()-.5)*6;p.y=b.y+(sim.R()-.5)*6;}
return;
}
if(p.stun>0)p.stun-=dt;
const base=BASEPOS[p.c];
/* UPDATE 5: regen fountain hanya tinggi kalau base aman; saat Throne dikepung (musuh dalam 14 unit) regen turun,
   jadi pertarungan di Throne adil: jumlah pemain hidup + keunggulan kill/gold yang menentukan, bukan defence bonus */
const pl=sim.plans[p.c],pushing=pl&&pl.kind==="final"&&pl.members.includes(p.role);
const regen=dist(p,base)<12?(sim.players.some(q=>q.c!==p.c&&!q.dead&&dist(q,base)<14)?30:48):(pushing?44:22);
if(dist(p,base)<12||sim.t-p.lastHitT>.22)p.hp=Math.min(p.maxHp,p.hp+regen*dt);
const g=playerGoal(sim,p);p.mode=g.mode;p.goal=g;
let en=null,bd=1e9;
if(p.mode!=="heal"&&p.mode!=="open"){
const allowC=!!sim.obj||p.mode==="defend"||dist(g,CENTER)<17.5;
const cAllies=allowC?0:sim.players.filter(q=>q.c===p.c&&!q.dead&&q.id!==p.id&&(dist(q,CENTER)<17.5||(q.goal&&dist(q.goal,CENTER)<17.5))).length;
sim.players.forEach(q=>{
if(q.c===p.c||q.dead)return;
const d=dist(p,q);
if(d<AGGRO&&d<bd){
if(!allowC&&dist(q,CENTER)<17&&cAllies>=2)return;
if(p.mode==="defend"&&dist(q,base)>30)return;
bd=d;en=q;
}
});
}
p.target=en;
let gx,gy,spd=p.spd;
/* UPDATE 5: saat mengepung Throne pemain TIDAK mengejar defender keluar dari radius base —
   mereka berdiri di Throne, memukul musuh yang masuk range, sisanya menghantam Throne */
if(en&&p.mode!=="heal"&&p.mode!=="open"&&p.mode!=="base"&&dist(en,g)<=16){gx=en.x;gy=en.y;spd=p.spd*1.25;p.wp=null;}
else{
const wp=steerPoint(sim,p,g);
const a=p.jit+p.slot*1.256,rad=dist(wp,g)<3?(g.mode==="obj"?4.2:(g.mode==="tur"||g.mode==="base")?3.6:g.mode==="defend"?3.5:1.8):0;
gx=wp.x+Math.cos(a)*rad;gy=wp.y+Math.sin(a)*rad;
if(g.mode==="heal")spd=p.spd*1.12;
}
if(p.stun>0){gx=p.x;gy=p.y;}
if(!sim.obj&&!en&&p.mode!=="open"&&dist(p,CENTER)>=16.5&&dist({x:gx,y:gy},CENTER)<17.5){
const cIn=sim.players.filter(q=>q.c===p.c&&!q.dead&&q.id!==p.id&&dist(q,CENTER)<17.5).length;
if(cIn>=2){const ang=Math.atan2(p.y-50,p.x-50);gx=50+Math.cos(ang)*21;gy=50+Math.sin(ang)*21;}
}
p.tx=gx;p.ty=gy;
const dx=gx-p.x,dy=gy-p.y,d=Math.hypot(dx,dy);
if(d>.2){const v=Math.min(d,spd*dt);p.x+=dx/d*v;p.y+=dy/d*v;}
p.x=Math.max(3,Math.min(97,p.x));p.y=Math.max(3,Math.min(97,p.y));
if(g.mode==="open"&&(Math.hypot(p.x-g.x,p.y-g.y)<3.2||sim.t>1.6))p.laned=true;
if(g.camp&&Math.hypot(p.x-g.x,p.y-g.y)<3.2)p.camp=(p.camp+1)%CAMPS[p.c].length;
});
}
function phaseMult(sim,c){const ph=sim.t<=6?"E":sim.t<=13?"M":"L";return 1+(sim.mods[c].phase[ph]-2)*.05;}
/* ===== SISTEM COMEBACK =====
   Tim tertinggal gold dan/atau turret punya peluang memenangkan MOMEN PENENTU berikutnya
   (war besar, perebutan Lord/Turtle, defense turret/base). Semakin besar tertinggal,
   semakin besar peluangnya. Bukan peluang menang match: hanya momentum sementara (CB_DUR)
   yang menaikkan damage tim tertinggal selama momen itu; menang momen = gold shutdown +
   objektif + peluang push balik. Cooldown CB_COOL menit game supaya tidak beruntun.
   Kekuatan dasar/draft/performa tetap menentukan; tim unggul tetap bisa menang normal. */
const CB_CHANCE=[0,.4,.5,.6,.7,.8]; // index = tingkat tertinggal
const CB_DUR=1.0,CB_COOL=2;
const CB_MULTS=[1,1.35,1.4,1.45,1.5,1.55]; // makin besar tertinggal, makin kuat momentum
function cbTier(sim){
const b=sim.score.blue,r=sim.score.red;
const gd=Math.abs(b.g-r.g),td=Math.abs(b.tur-r.tur);
const g=gd>=10000?5:gd>=8000?4:gd>=6000?3:gd>=4000?2:gd>=2000?1:0;
const t=td>=6?5:td>=5?4:td>=4?3:td>=3?2:td>=2?1:0;
return{trailing:b.g<=r.g?"blue":"red",T:Math.max(g,t),gd,td};
}
function cbMult(sim,c){
if(!sim.cbBoost||sim.cbBoost.c!==c||sim.t>=sim.cbBoost.until)return 1;
return CB_MULTS[sim.cbBoost.T||1];
}
function tryComeback(sim,ctx,x,y){
if(sim.over||sim.t<sim.cbCool)return false;
const {trailing,T}=cbTier(sim);
if(T<=0)return false;
if(sim.R()<CB_CHANCE[T]){
sim.cbBoost={c:trailing,T:Math.max(1,T),until:sim.t+CB_DUR};
sim.cbCool=sim.t+CB_COOL;
push(sim,{type:"comeback",c:trailing,x:x||CENTER.x,y:y||CENTER.y,ctx,
log:`🔥 COMEBACK! ${stag(sim,trailing)} memenangkan ${ctx} dan memangkas selisih gold!`});
return true;
}
sim.cbCool=sim.t+.4; // gagal: coba lagi di momen berikutnya, bukan tiap tick
return false;
}
function comebackCheck(sim){
if(sim.over)return;
/* momen 1: perebutan objektif (kedua tim ada di pit) */
if(sim.obj&&!sim.obj.cbTried){
const p=PITS[sim.obj.kind];
const nb=sim.players.filter(q=>!q.dead&&dist(q,p)<=PITR+4);
const nb_=nb.filter(q=>q.c==="blue").length,nr_=nb.length-nb_;
if(nb_>=2&&nr_>=2){sim.obj.cbTried=true;tryComeback(sim,sim.obj.kind==="lord"?"war di Lord":"war di Turtle",p.x,p.y);}
return;
}
/* momen 2: defense turret dalam / base tim yang tertinggal */
if(sim.t<sim.cbDefT)return;
const {trailing,T}=cbTier(sim);
if(T<=0)return;
const base=BASEPOS[trailing],foes=sim.players.filter(q=>q.c!==trailing&&!q.dead);
const atBase=foes.filter(q=>dist(q,base)<=20).length>=2;
const inner=sim.turrets.find(t=>t.c===trailing&&t.alive&&t.idx===2);
const turHit=inner&&foes.some(q=>dist(q,inner)<=TURRETR+1);
if(atBase||turHit){sim.cbDefT=sim.t+1.2;tryComeback(sim,turHit&&inner?"defense turret":"defense base",base.x,base.y);}
}
function resolveCombat(sim,dt){
let fighters=0,fx=0,fy=0;
sim.players.forEach(p=>{
if(p.dead||p.stun>0||p.mode==="open")return;
const mods=sim.mods[p.c];
let best=null,bh=1e9;
sim.players.forEach(q=>{if(q.c===p.c||q.dead)return;if(dist(p,q)<=p.atk&&q.hp<bh){bh=q.hp;best=q;}});
if(!best&&p.target&&!p.target.dead&&dist(p,p.target)<=p.atk)best=p.target;
if(best){
fighters++;fx+=p.x;fy+=p.y;
let mult=mods.base*phaseMult(sim,p.c)*cbMult(sim,p.c);
if(sim.buff[p.c]>sim.t)mult*=1.12;
/* UPDATE 5: unggul gold → item lebih bagus, damage ke pemain naik sedikit (maks +20% / -12%) */
mult*=1+Math.max(-.12,Math.min(.2,(pushMult(sim,p)-1)*.35));
if(H(p.hero).beats.includes(best.hero))mult*=1.15;
if(H(best.hero).beats.includes(p.hero))mult*=.92;
hit(sim,p,best,p.dps*mult*dt,"player");
if(sim.R()<mods.cc*.06*dt)best.stun=Math.max(best.stun,.04);
/* UPDATE 5: pengepung Throne tetap menghantam Throne (60%) walau sedang berkelahi dengan defender —
   jumlah pemain hidup yang berdiri di Throne yang menentukan pengepungan */
if(p.mode==="base")siegeDamage(sim,p,.6,dt);
return;
}
/* objektif / turret / base hanya digarap kalau sudah sampai & tidak sedang war */
/* UPDATE 5: turret tetap bisa di-body-block; Throne BISA langsung digarap walau ada defender —
   pengepungan jadi tegas: tim yang membawa lebih banyak pemain hidup ke base yang cepat menang */
if(p.mode!=="base"&&sim.t<26&&sim.players.some(q=>q.c!==p.c&&!q.dead&&dist(p,q)<7.5))return; // setelah menit 26 (overtime) push tak bisa diblokir badan
if(p.mode==="obj"&&sim.obj){
const o=sim.obj;
if(dist(p,PITS[o.kind])<=PITR){
if(p.role==="Jungler"&&p.retri&&o.hp<=o.max*.2&&o.dmg[other(p.c)]>0){
p.retri=false;o.hp-=34;o.dmg[p.c]+=34;o.last={c:p.c,id:p.id};
push(sim,{type:"retri",c:p.c,x:o.x,y:o.y,name:p.name,role:p.role,log:`⚡ RETRIBUTION! ${esc(p.name)} (${p.role}) melepas retribution di pit!`});
}else{const d=p.objDps*cbMult(sim,p.c)*dt;o.hp-=d;o.dmg[p.c]+=d;o.last={c:p.c,id:p.id};}
if(o.hp<=0)secureObj(sim);
return;
}
}
if(p.mode==="tur"&&p.goal&&p.goal.tu&&p.goal.tu.alive&&dist(p,p.goal.tu)<=TURRETR){
const tu=p.goal.tu;
if(frontTurret(sim,tu.c,tu.lane)===tu){tu.hp-=p.turDps*pushMult(sim,p)*dt;if(tu.hp<=0)breakTurret(sim,tu,p.c,"player");}
return;
}
if(p.mode==="base"){
const foe=other(p.c),lane=p.goal&&p.goal.lane;
if(lane&&laneOpen(sim,foe,lane)&&dist(p,BASEPOS[foe])<=7)siegeDamage(sim,p,1,dt);
}
});
if(fighters>=4&&sim.t-sim.lastFight>.7){
sim.lastFight=sim.t;const x=fx/fighters,y=fy/fighters;
push(sim,{type:"fight",x,y,log:`⚔️ TEAMFIGHT PECAH di ${nearestLane(x,y)}! Kedua tim saling kunci, HP berjatuhan!`});
if(fighters>=6)tryComeback(sim,"teamfight di "+nearestLane(x,y),x,y);
}
}
/* Damage pemain ke Throne lawan (harus berdiri di radius base, lane sudah terbuka). share: 1 = bebas, .6 = sambil berkelahi */
function siegeDamage(sim,p,share,dt){
const foe=other(p.c);
sim.base[foe]-=p.baseDps*pushMult(sim,p)*share*dt;
if(sim.base[foe]<=0){sim.base[foe]=0;endMatch(sim,p.c,"base");}
}
function turretFire(sim,dt){
sim.turrets.forEach(tu=>{
if(!tu.alive)return;
let best=null,bd=1e9;
sim.players.forEach(p=>{if(p.c===tu.c||p.dead)return;const d=dist(p,tu);if(d<6.5&&d<bd){bd=d;best=p;}});
if(best){hit(sim,{c:tu.c,id:null},best,TURDPS*dt,"turret");return;}
/* UPDATE 5: tanpa pemain musuh di range, turret menembak minion yang masuk range → cepat habis */
let bm=null,bmd=1e9;
sim.minions.forEach(m=>{if(m.c===tu.c||m.dead||m.x===undefined)return;const d=Math.hypot(m.x-tu.x,m.y-tu.y);if(d<TURRETR&&d<bmd){bmd=d;bm=m;}});
if(bm)bm.hp-=TUR_VS_MIN*dt;
});
}
/* ---------- minion UPDATE 5: gelombang jarang (tiap 30 detik game), dibatasi, lemah ke turret ----------
   Minion tanpa pengawal hanya menggelitik turret & cepat ditembak turret; bersama pemain yang push
   damage ke turret naik. Pemain yang jaga lane membersihkan gelombang dengan cepat. */
function updateMinions(sim,dt){
sim.minT+=dt;
if(sim.minT>=WAVE_EVERY){
sim.minT=0;
["blue","red"].forEach(c=>["EXP","Mid","Gold"].forEach(lane=>{
for(let i=0;i<WAVE_SIZE;i++)if(sim.minions.length<MAX_MINIONS){
const t=c==="blue"?-.02*i:1+.02*i,q=pathAt(lane,Math.max(0,Math.min(1,t)));
sim.minions.push({c,lane,t,x:q.x,y:q.y,hp:MIN_HP,siege:i===0});
}
}));
}
sim.minions.forEach(m=>{
if(m.dead)return;
if(m.hp<=0){m.dead=true;return;}
const dir=m.c==="blue"?1:-1;
const pos=pathAt(m.lane,Math.max(0,Math.min(1,m.t)));m.x=pos.x;m.y=pos.y;
/* vs minion musuh di lane yang sama */
const foe=sim.minions.find(o=>o!==m&&o.c!==m.c&&o.lane===m.lane&&!o.dead&&Math.abs(o.t-m.t)<.035);
if(foe){foe.hp-=MIN_DPS*dt;m.hp-=MIN_DPS*dt;if(foe.hp<=0)foe.dead=true;if(m.hp<=0){m.dead=true;return;}return;}
/* vs pemain musuh di dekatnya: pemain yang jaga lane membersihkan gelombang cepat */
const hero=sim.players.find(q=>q.c!==m.c&&!q.dead&&Math.hypot(q.x-m.x,q.y-m.y)<5.5);
if(hero){m.hp-=MIN_VS_HERO*dt;if(m.hp<=0){m.dead=true;return;}}
/* sampai di range turret musuh */
const tu=frontTurret(sim,other(m.c),m.lane);
if(tu&&Math.hypot(m.x-tu.x,m.y-tu.y)<=TURRETR){
const escort=sim.players.some(q=>q.c===m.c&&!q.dead&&Math.hypot(q.x-tu.x,q.y-tu.y)<=ESCORT_R);
const lord=sim.buff[m.c]>sim.t;
const dps=MIN_VS_TUR*(escort?MIN_ESCORT:1)*(lord?3:1);
tu.hp-=dps*dt;if(tu.hp<=0)breakTurret(sim,tu,m.c,escort?"player":"minion");
m.t+=dir*.1*dt;return;
}
m.t+=dir*MIN_SPD*dt;
if(m.t>1.04||m.t<-.04)m.dead=true;
});
sim.minions=sim.minions.filter(m=>!m.dead);
}
function hit(sim,src,dst,amount,kind){
if(dst.dead||amount<=0)return;
dst.hp-=amount;dst.lastHitT=sim.t;
if(kind==="player"&&src.id){
dst.dmgTaken=(dst.dmgTaken||0)+amount;src.dmg+=amount;
const rec=dst.hitBy.find(h=>h.id===src.id);
if(rec)rec.t=sim.t;else dst.hitBy.push({id:src.id,t:sim.t});
}
dst.lastHit={kind,c:src.c,id:src.id||null,t:sim.t};
if(dst.hp<=0)killPlayer(sim,dst); // event lahir di langkah yang sama dengan HP habis
}
function killPlayer(sim,v){
v.hp=0;v.dead=true;v.d++;v.stun=0;v.streak=0;
/* UPDATE 5: respawn makin lama seiring menit game (detik waktu game) */
const rsec=Math.round(respawnSec(sim.t,v.d));
v.respawnAt=sim.t+rsec/60;v.respawnSec=rsec;
const recent=v.hitBy.filter(h=>sim.t-h.t<=.4).sort((a,b)=>b.t-a.t);
let killer=null;
if(v.lastHit&&v.lastHit.kind==="player"&&v.lastHit.id)killer=byId(sim,v.lastHit.id);
if(!killer||killer.dead||killer.c===v.c){
killer=null;
for(const h of recent){const p=byId(sim,h.id);if(p&&!p.dead&&p.c!==v.c){killer=p;break;}}
}
if(killer&&!killer.dead&&killer.c!==v.c){
killer.k++;sim.score[killer.c].k++;sim.score[killer.c].g+=350;
const assists=recent.map(h=>byId(sim,h.id)).filter(p=>p&&p.id!==killer.id&&p.c===killer.c);
assists.forEach(p=>p.a++);
if(sim.t-killer.lastKill>MULTIWIN)killer.streak=0;
killer.streak++;killer.lastKill=sim.t;
const first=!sim.first;if(first)sim.first=true;
const multi=Math.min(5,killer.streak);
push(sim,{type:"kill",c:killer.c,x:v.x,y:v.y,multi,first,
killer:{id:killer.id,name:killer.name,role:killer.role,c:killer.c},
victim:{id:v.id,name:v.name,role:v.role,c:v.c},
assists:assists.map(p=>({name:p.name,role:p.role})),
log:`${esc(killer.name)} (${killer.role}) membunuh ${esc(v.name)} (${v.role}) di ${nearestLane(v.x,v.y)}!`});
if(sim.cbBoost&&sim.cbBoost.c===killer.c&&sim.t<sim.cbBoost.until){
const gd=Math.abs(sim.score.blue.g-sim.score.red.g);
const bonus=Math.round(300+Math.min(1200,gd*.1));
sim.score[killer.c].g+=bonus;
push(sim,{type:"say",log:`💥 Shutdown comeback! ${esc(killer.name)} meraih ${bonus} gold tambahan.`});
}
if(first)push(sim,{type:"first",c:killer.c,name:killer.name,role:killer.role,log:`🩸 FIRST BLOOD untuk ${esc(killer.name)} (${killer.role})!`});
if(multi>=2)push(sim,{type:"multi",c:killer.c,n:multi,name:killer.name,role:killer.role,log:`🔥 ${MULTINAME[multi]}! ${esc(killer.name)} (${killer.role}) menggila!`});
}else{
push(sim,{type:"execute",c:other(v.c),x:v.x,y:v.y,victim:{name:v.name,role:v.role,c:v.c},
log:`${esc(v.name)} (${v.role}) dieksekusi turret, tidak ada kill untuk lawan.`});
}
v.hitBy=[];
/* UPDATE 5: jasad pemain mati "pulang" ke base (abu-abu di base + hitung mundur), komentar respawn panjang */
const db=DEADPOS[v.c];
v.x=db.x+(v.slot-2)*3.4;v.y=db.y;v.tx=v.x;v.ty=v.y;v.wp=null;v.target=null;
if(rsec>=30&&sim.t-(sim.saidRespawn||-9)>2.5&&sim.R()<.55){sim.saidRespawn=sim.t;push(sim,{type:"say",log:rsec>=45?`⏳ Respawn sudah ${rsec} detik, satu kematian bisa menentukan game!`:`⏳ ${esc(v.name)} harus menunggu ${rsec} detik untuk hidup kembali — respawn makin lama di late game.`});}
}
function spawnObj(sim){
const kind=sim.t>=LORD_AT?"lord":"turtle",max=kind==="lord"?210:130;
sim.objIdx++;
sim.obj={kind,hp:max,max,x:PITS[kind].x,y:PITS[kind].y,dmg:{blue:0,red:0},last:null,born:sim.t};
sim.nextObjAt=sim.t+(kind==="lord"?LORD_EVERY:TURTLE_EVERY);
sim.players.forEach(p=>p.retri=true);
push(sim,{type:"spawn",kind,x:PITS[kind].x,y:PITS[kind].y,log:`${kind==="lord"?"LORD":"TURTLE"} sudah muncul! Kedua tim mulai bergerak ke pit.`});
}
function secureObj(sim){
const o=sim.obj;if(!o)return;
const last=o.last||{c:"blue",id:null},c=last.c,foe=other(c),by=last.id?byId(sim,last.id):null;
const steal=!!by&&by.role==="Jungler"&&o.dmg[foe]>o.dmg[c];
sim.score[c][o.kind]++;sim.score[c].g+=o.kind==="lord"?1100:700;
if(o.kind==="lord")sim.buff[c]=sim.t+1.6;
const nm=by?`${esc(by.name)} (${by.role})`:"tim";
push(sim,{type:o.kind,c,steal,x:o.x,y:o.y,by:by?{name:by.name,role:by.role}:null,
log:steal?`${o.kind==="lord"?"LORD":"TURTLE"} STEAL! ${nm} masuk pit di detik terakhir dan merebutnya dari ${stag(sim,foe)}!`
:(o.kind==="lord"?`LORD JATUH KE TANGAN ${stag(sim,c)}! ${nm} menuntaskan kontes di pit.`:`TURTLE diamankan ${stag(sim,c)}! ${nm} tepat waktu.`)});
sim.obj=null;
sim.nextObjAt=o.kind==="lord"?sim.t+LORD_EVERY:Math.min(LORD_AT,sim.t+TURTLE_EVERY);
["blue","red"].forEach(side=>{sim.plans[side]={kind:"farm",members:[]};sim.disperseUntil[side]=sim.t+1.2;sim.planT[side]=sim.t+1.2;});
sim.players.forEach(p=>p.retri=true);
if(o.kind==="lord"){
const tgt=pushTarget(sim,foe);
if(tgt){sim.plans[c]={kind:"final",members:["EXP","Gold","Roamer","Jungler","Mid"],lane:tgt.lane,turret:tgt,x:tgt.x,y:tgt.y};sim.planT[c]=sim.t+2.2;}
}
}
function breakTurret(sim,tu,c,by){
tu.alive=false;tu.hp=0;sim.score[c].tur++;sim.score[c].g+=550;
push(sim,{type:"turret",c,by:by||"player",lane:tu.lane,idx:tu.idx,x:tu.x,y:tu.y,log:`Turret ${tu.c==="blue"?"Biru":"Merah"} ${tu.lane} lane hancur — ${stag(sim,c)} menghancurkannya di menit ${Math.max(1,Math.ceil(sim.t))}.`});
}
function endMatch(sim,winner,reason){
if(sim.over)return;
sim.over=true;sim.winner=winner;sim.endReason=reason;
if(reason==="base"){
sim.base[other(winner)]=0;
push(sim,{type:"base",c:winner,x:BASEPOS[other(winner)].x,y:BASEPOS[other(winner)].y,
log:`💥 BASE ${stag(sim,other(winner))} HANCUR! ${stag(sim,winner).toUpperCase()} MENANG di menit ${Math.max(1,Math.ceil(sim.t))}!`});
}else push(sim,{type:"time",c:winner,log:`⏱️ Waktu ${MAXMIN} menit habis! ${stag(sim,winner)} menang lewat keunggulan gold dan objektif.`});
push(sim,{type:"end",c:winner,log:`🏁 Pertandingan selesai. ${stag(sim,winner)} menutup game dengan ${sim.score[winner].k} kill.`});
}
function ambient(sim){
if(sim.t<sim.sayAt)return;
sim.sayAt=sim.t+1.1+sim.R()*1.1;
const last=sim.events[sim.events.length-1];
if(last&&last.log&&sim.t-last.t<.5)return;
if(last&&last.log&&/respawn|Respawn/.test(last.log)){sim.sayAt=sim.t+1.1;return;}
const b=sim.score.blue,r=sim.score.red,lead=b.g>=r.g?"blue":"red",diff=Math.abs(b.g-r.g),pool=[];
pool.push(`Kedua tim saling baca pergerakan, ${stag(sim,lead)} unggul ${Math.round(diff)} gold.`);
const j=sim.players.find(p=>p.role==="Jungler"&&p.c===lead&&!p.dead);
if(j)pool.push(`${esc(j.name)} (${j.role}) farming rapi, item core hampir jadi.`);
if(!sim.obj&&sim.nextObjAt>sim.t&&sim.nextObjAt-sim.t<1.2){
const nk=sim.nextObjAt>=LORD_AT?"lord":"turtle";
pool.push(`${nk==="lord"?"Lord":"Turtle"} muncul sebentar lagi, kedua tim mulai atur posisi.`);
}
if(sim.obj)pool.push(`Kontes ${sim.obj.kind==="lord"?"Lord":"Turtle"} berjalan, HP objektif tinggal ${Math.max(0,Math.round(sim.obj.hp/sim.obj.max*100))}%.`);
/* UPDATE 5: sesekali mengingatkan respawn yang sudah panjang */
const rs=Math.round(respawnSec(sim.t,1));
if(rs>=30&&sim.t-(sim.saidRespawn||-9)>2.5)pool.push(`Respawn sudah ${rs} detik, satu kematian bisa menentukan game!`);
const deadNow=sim.players.filter(p=>p.dead);
if(deadNow.length>=3&&rs>=20){const d0=deadNow[0];pool.push(`${deadNow.length} pemain masih menunggu respawn, ${esc(d0.name)} (${d0.role}) baru hidup ${Math.max(0,Math.ceil((d0.respawnAt-sim.t)*60))} detik lagi.`);}
if(sim.teams.derby)pool.push("🔥 Gengsi derby dipertaruhkan, satu arena tidak mau mengalah!");
push(sim,{type:"say",log:pool[(sim.R()*pool.length)|0]});
}
function runHeadless(sim,dt,until){
const max=Math.ceil(Math.max(0,until-sim.t)/dt)+8;let n=0;
while(!sim.over&&sim.t<until&&n++<max)stepSim(sim,dt);
return sim;
}
function restoreSim(x){
const sim=createSim(x.draft,sideTeams(x),x.live.seed,x.live.lock);
const n=Math.round(Math.max(0,Math.min(HARDMIN,x.live.t||0))/STEP);
for(let i=0;i<n&&!sim.over;i++)stepSim(sim,STEP);
return sim;
}
function resultOf(sim){
return{winner:sim.winner,reason:sim.endReason,t:sim.t,minute:Math.max(1,Math.ceil(sim.t)),
score:{blue:{...sim.score.blue},red:{...sim.score.red}},
players:sim.players.map(p=>({c:p.c,role:p.role,name:p.name,hero:p.hero,k:p.k,d:p.d,a:p.a,dmg:Math.round(p.dmg)}))};
}
function liveResult(x){
if(x.live.result)return x.live.result;
const sim=(mapSim&&mapSim.seed===x.live.seed)?mapSim:restoreSim(x);
if(!sim.over)runHeadless(sim,STEP,HARDMIN);
x.live.result=resultOf(sim);x.live.t=sim.t;save();return x.live.result;
}
/* Prediksi menang: perkiraan cepat dari engine yang sama (bukan sumber event) */
function winChance(d,teams){
let w=0;const N=24;
for(let i=0;i<N;i++){
const sim=createSim(d,teams,(hash(d.picks.blue.join()+d.picks.red.join()+i)*2654435761)>>>0);
runHeadless(sim,.025,HARDMIN);
if(sim.winner==="blue")w++;
}
return Math.max(1,Math.min(99,Math.round(w/N*100)));
}
/* ---------- efek visual: murni turunan event, tidak memengaruhi simulasi ---------- */
let mapRAF=0,mapSim=null,mapFx=null,mapAcc=0;
/* map asli (aset bawaan, bukan logo pack): diproses sekali — digelapkan, saturasi turun, vignette.
   Gagal dimuat = fallback tampilan lama, game tetap jalan. */
let mapBG=null;
(function(){
try{
const im=new Image();
im.onload=()=>{
try{
const oc=document.createElement("canvas");oc.width=oc.height=1024;
const c=oc.getContext("2d");
c.filter="brightness(.82) saturate(.8)";
c.drawImage(im,0,0,1024,1024);
c.filter="none";
const vg=c.createRadialGradient(512,512,400,512,512,724);
vg.addColorStop(0,"rgba(5,8,14,0)");vg.addColorStop(1,"rgba(5,8,14,.8)");
c.fillStyle=vg;c.fillRect(0,0,1024,1024);
mapBG=oc;
}catch(e){mapBG=null;}
};
im.onerror=()=>{mapBG=null;};
im.src="assets/img/map.jpg";
}catch(e){}
})();
function newFx(){return{cursor:0,rings:[],floats:[],booms:[],banners:[],shake:0,trails:{}};}
function buzz(p){try{if(navigator.vibrate)navigator.vibrate(p);}catch(e){}}
function consumeEvents(sim,fx,silent){
for(let i=fx.cursor;i<sim.events.length;i++){
const e=sim.events[i];
if(silent)continue;
if(e.type==="kill"){
fx.rings.push({x:e.x,y:e.y,r:1,max:6,color:sideCol(e.killer.c),age:0});
fx.floats.push({x:e.x,y:e.y-4,txt:"💀",age:0});
if(!e.first)sfx("kill");
}else if(e.type==="execute"){
fx.rings.push({x:e.x,y:e.y,r:1,max:5,color:"#f59e0b",age:0});
}else if(e.type==="first"){fx.banners.push({txt:"FIRST BLOOD",color:"#f5c451",age:0,dur:2.1,big:true});sfx("first");}
else if(e.type==="multi"){fx.banners.push({txt:MULTINAME[e.n],color:MULTICOLOR[e.n],age:0,dur:2.1,big:true});if(e.n>=5)buzz([60,40,60,40,120]);}
else if(e.type==="turtle"||e.type==="lord"){
fx.booms.push({x:e.x,y:e.y,age:0,color:e.type==="lord"?"#f5c451":"#35c57a"});
fx.rings.push({x:e.x,y:e.y,r:2,max:11,color:sideCol(e.c),age:0});
sfx(e.type);
if(e.steal){fx.banners.push({txt:(e.type==="lord"?"LORD":"TURTLE")+" STEAL",color:"#a855f7",age:0,dur:2.2,big:true});buzz([50,30,90]);}
else fx.banners.push({txt:e.type==="lord"?"LORD":"TURTLE",color:e.type==="lord"?"#f5c451":"#35c57a",age:0,dur:2});
}else if(e.type==="comeback"){fx.rings.push({x:e.x,y:e.y,r:2,max:14,color:sideCol(e.c),age:0});fx.banners.push({txt:"COMEBACK!",color:sideCol(e.c),age:0,dur:2.4,big:true});buzz([40,30,90]);}
else if(e.type==="retri")fx.rings.push({x:e.x,y:e.y,r:1,max:8,color:"#f5c451",age:0});
else if(e.type==="turret"){fx.booms.push({x:e.x,y:e.y,age:0,color:"#f59e0b"});const own=other(e.c);
fx.banners.push({txt:"Turret "+(own==="blue"?"Biru":"Merah")+" hancur",color:sideCol(own),age:0,dur:2,small:true});
fx.shake=.05;sfx("turret");}
else if(e.type==="fight")fx.rings.push({x:e.x,y:e.y,r:1,max:10,color:"#f5c451",age:0});
else if(e.type==="spawn")fx.rings.push({x:e.x,y:e.y,r:1,max:7,color:"#35c57a",age:0});
else if(e.type==="base"){
fx.booms.push({x:e.x,y:e.y,age:0,color:"#f5c451",big:true});fx.shake=.15;
const win=e.c===myColor(S.series);
fx.banners.push({txt:win?"VICTORY":"DEFEAT",color:win?"#35c57a":"#e5263d",age:0,dur:999,big:true});
buzz(win?[80,40,80,40,160]:[200]);
sfx("throne");setTimeout(()=>sfx(win?"victory":"defeat"),450);
}else if(e.type==="time"){
const win=e.c===myColor(S.series);
fx.banners.push({txt:win?"VICTORY":"DEFEAT",color:win?"#35c57a":"#e5263d",age:0,dur:999,big:true});
sfx(win?"victory":"defeat");
}
}
fx.cursor=sim.events.length;
}
/* UPDATE 5: banner dihitung dalam DETIK NYATA (±2 detik) agar sempat terbaca di semua kecepatan */
function updateFx(sim,fx,dgm,dtReal){
fx.rings.forEach(r=>r.age+=dgm);fx.rings=fx.rings.filter(r=>r.age<.15);
fx.floats.forEach(f=>f.age+=dgm);fx.floats=fx.floats.filter(f=>f.age<.25);
fx.booms.forEach(b=>b.age+=dgm);fx.booms=fx.booms.filter(b=>b.age<(b.big?.35:.2));
fx.banners.forEach(b=>b.age+=dtReal||0);fx.banners=fx.banners.filter(b=>b.age<b.dur);
if(fx.shake>0)fx.shake=Math.max(0,fx.shake-dgm);
sim.players.forEach(p=>{
const tr=fx.trails[p.id]||(fx.trails[p.id]=[]);
if(p.dead){tr.length=0;return;}
const l=tr[tr.length-1];
if(!l||Math.hypot(l.x-p.x,l.y-p.y)>1.2){tr.push({x:p.x,y:p.y});if(tr.length>7)tr.shift();}
});
if(dgm>0){
sim.players.forEach(p=>{if(!p.dead&&p.target&&!p.target.dead&&dist(p,p.target)<=p.atk&&Math.random()<dgm*7)
fx.rings.push({x:p.x,y:p.y,r:.5,max:3.5,color:sideCol(p.c),age:0});});
}
/* kamp buff (visual saja): ada pemain di kamp = diambil, respawn 1.0 menit game */
if(!fx.camps)fx.camps={};
["blue","red"].forEach(c=>CAMPS[c].forEach((cp,i)=>{
const key=(c==="blue"?"b":"r")+i;
if(fx.camps[key]===undefined&&sim.players.some(p=>p.c===c&&!p.dead&&Math.hypot(p.x-cp[0],p.y-cp[1])<3.5))fx.camps[key]=sim.t;
}));
}
function persistLive(){
if(S&&S.series&&S.series.live&&S.series.phase==="live"&&mapSim&&mapSim.seed===S.series.live.seed){
S.series.live.t=mapSim.t;save();
}
}
function startMapLoop(){
cancelAnimationFrame(mapRAF);
const cv=$("#mapcv");if(!cv)return;
const x=S&&S.series;if(!x||!x.live)return;
mapSim=restoreSim(x);mapFx=newFx();mapAcc=0;
const sim=mapSim,fx=mapFx;
consumeEvents(sim,fx,true);
if(sim.over){const win=sim.winner===myColor(x);fx.banners.push({txt:win?"VICTORY":"DEFEAT",color:win?"#35c57a":"#e5263d",age:0,dur:999,big:true});}
sizeCanvas(cv);refreshPanels(sim);
let last=performance.now(),lastPanel=0,lastSave=Math.floor(sim.t);
const step=now=>{
if(mapSim!==sim){mapRAF=0;return;}
if(!S||!S.series||!S.series.live||view!=="match"||!$("#mapcv")){mapRAF=0;return;}
const dtReal=Math.min(.08,(now-last)/1000);last=now;
/* HP portrait: game tidak jalan (overlay "Putar HP" tampil) */
if(window.innerHeight>window.innerWidth){mapRAF=requestAnimationFrame(step);return;}
let dgm=0;
if(!paused&&!sim.over){
dgm=dtReal*speed/SECPERMIN;mapAcc+=dgm;
let guard=0;
while(mapAcc>=STEP&&guard++<600){stepSim(sim,STEP);mapAcc-=STEP;if(sim.over){mapAcc=0;break;}}
}
consumeEvents(sim,fx,false);
updateFx(sim,fx,dgm,dtReal);
drawMap(sim,fx);
if(now-lastPanel>110){lastPanel=now;refreshPanels(sim);}
if(sim.over){
if(S.series.phase==="live"){finishGame();return;}
mapRAF=requestAnimationFrame(step);return;
}
if(Math.floor(sim.t)>lastSave){lastSave=Math.floor(sim.t);S.series.live.t=sim.t;save();}
mapRAF=requestAnimationFrame(step);
};
mapRAF=requestAnimationFrame(step);
}
function sizeCanvas(cv){
const r=cv.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
cv.width=Math.max(50,r.width*dpr|0);cv.height=Math.max(50,r.height*dpr|0);
}
/* ---------- panel: semuanya membaca sim.events & sim.score yang sama ---------- */
function refreshPanels(sim){
const sc=$("#mapscore");if(!sc)return;
const t=sim.teams,f=sim.score,k=v=>(v/1000).toFixed(1)+"k";
const minute=Math.floor(sim.t),sec=Math.floor((sim.t-minute)*60);
/* UPDATE 5: ikon pemain mati + sisa detik respawn (detik waktu game) di panel skor */
const deadRow=c=>{const dps=sim.players.filter(p=>p.c===c&&p.dead).sort((a,b)=>a.respawnAt-b.respawnAt);
if(!dps.length)return `<span class="hd-ok">✓ ${sim.players.filter(p=>p.c===c&&!p.dead).length} pemain hidup</span>`;
return dps.map(p=>`<span class="hd-chip ${c}" title="${esc(p.role)} · ${esc(p.hero)}">💀 ${esc(p.name)} <b>${Math.max(0,Math.ceil((p.respawnAt-sim.t)*60))}s</b></span>`).join("");};
const objUp=sim.obj?`${sim.obj.kind==="lord"?svgLord(13):svgTurtle(13)} ${Math.max(0,Math.round(sim.obj.hp/sim.obj.max*100))}%`:`${sim.nextObjAt>=LORD_AT?svgLord(13)+" LORD":svgTurtle(13)+" TURTLE"} ${Math.max(0,Math.ceil(sim.nextObjAt-sim.t))}'`;
sc.innerHTML=`<div class="hud">
<div class="hud-side"><div class="hud-tag" style="color:#7db4ff">${esc(t.blue.tag)}</div><div class="hud-kills" style="color:#3b82f6">${f.blue.k}</div></div>
<div class="hud-mid"><div class="hud-clock">${minute}:${String(sec).padStart(2,"0")}${paused&&!sim.over?" · ⏸":""}</div><div class="hud-gold">${k(f.blue.g)} 💰 ${k(f.red.g)}</div><div class="hud-obj">${objUp}</div>${sim.lock.tactic?`<div class="hud-tac">🧠 ${esc(t.blue.tag)}: ${TACTICS[sim.lock.tactic.blue].name}</div>`:""}</div>
<div class="hud-side r"><div class="hud-kills" style="color:#e5263d">${f.red.k}</div><div class="hud-tag" style="color:#ff9d9d">${esc(t.red.tag)}</div></div>
</div>
<div class="hud-sub"><span>💰 <b>${k(Math.abs(f.blue.g-f.red.g))}</b> ${f.blue.g>=f.red.g?esc(t.blue.tag):esc(t.red.tag)}</span><span>T <b>${f.blue.tur}</b>-${f.red.tur}</span><span>${svgTurtle(12)} <b>${f.blue.turtle}</b>-${f.red.turtle}</span><span>${svgLord(12)} <b>${f.blue.lord}</b>-${f.red.lord}</span></div>
<div class="hud-dead"><div class="hd-side">${deadRow("blue")}</div><div class="hd-side r">${deadRow("red")}</div></div>`;
const fe=$("#mapfeed");
if(fe){
const ks=sim.events.filter(e=>e.type==="kill"||e.type==="execute").slice(-8).reverse();
fe.innerHTML=`<h2>⚔️ Kill Feed</h2>`+(ks.length?ks.map(e=>{
if(e.type==="execute")return `<p><span class="muted">Turret</span> ⚔️ <b style="color:${sideCol(e.victim.c)}">${esc(e.victim.name)}</b> <span class="muted">(${e.victim.role})</span></p>`;
const tag=e.first?' <span class="muted">· FIRST BLOOD</span>':e.multi>1?` <span class="muted">· ${MULTINAME[e.multi]}</span>`:"";
const ass=e.assists&&e.assists.length?`<div class="muted" style="font-size:10px">🅰 ${e.assists.map(a=>esc(a.name)+" ("+a.role+")").join(", ")}</div>`:"";
return `<p><b style="color:${sideCol(e.killer.c)}">${esc(e.killer.name)}</b> <span class="muted">(${e.killer.role})</span> ⚔️ <b style="color:${sideCol(e.victim.c)}">${esc(e.victim.name)}</b> <span class="muted">(${e.victim.role})</span>${tag}${ass}</p>`;
}).join(""):'<div class="muted">Belum ada kill.</div>');
}
const lo=$("#maploglist");
if(lo)lo.innerHTML=sim.events.filter(e=>e.log).slice(-30).reverse().map(e=>`<p><b>${Math.max(1,Math.ceil(e.t))}'</b> ${e.log}</p>`).join("");
}
/* ---------- gambar map: posisi & HP langsung dari simulasi ---------- */
/* ---- ikon Lord & Turtle digambar (SVG-style canvas) - DILARANG emoji ---- */
function drawLordIcon(ctx,cx,cy,s){
const r=2.3*s;
ctx.save();
ctx.shadowColor="#a855f7";ctx.shadowBlur=7*s;
ctx.fillStyle="#3b2166";
ctx.beginPath();
ctx.moveTo(cx-r*.55,cy-r*.15);
ctx.quadraticCurveTo(cx-r*.72,cy-r*.75,cx-r*.18,cy-r*.85);
ctx.quadraticCurveTo(cx,cy-r*1.05,cx+r*.18,cy-r*.85);
ctx.quadraticCurveTo(cx+r*.72,cy-r*.75,cx+r*.55,cy-r*.15);
ctx.quadraticCurveTo(cx+r*.6,cy+r*.6,cx,cy+r*.78);
ctx.quadraticCurveTo(cx-r*.6,cy+r*.6,cx-r*.55,cy-r*.15);
ctx.closePath();ctx.fill();
ctx.strokeStyle="#f5c451";ctx.lineWidth=.45*s;ctx.stroke();
ctx.strokeStyle="#f5c451";ctx.lineWidth=.55*s;ctx.lineCap="round";
ctx.beginPath();ctx.moveTo(cx-r*.4,cy-r*.5);ctx.quadraticCurveTo(cx-r*1.05,cy-r*.85,cx-r*.75,cy-r*1.35);ctx.stroke();
ctx.beginPath();ctx.moveTo(cx+r*.4,cy-r*.5);ctx.quadraticCurveTo(cx+r*1.05,cy-r*.85,cx+r*.75,cy-r*1.35);ctx.stroke();
ctx.shadowColor="#ffd76b";ctx.shadowBlur=5*s;
ctx.fillStyle="#ffd76b";
ctx.beginPath();ctx.arc(cx-r*.24,cy-r*.18,r*.15,0,7);ctx.fill();
ctx.beginPath();ctx.arc(cx+r*.24,cy-r*.18,r*.15,0,7);ctx.fill();
ctx.restore();
}
function drawTurtleIcon(ctx,cx,cy,s){
const r=2.2*s;
ctx.save();
ctx.shadowColor="#35c57a";ctx.shadowBlur=5*s;
ctx.fillStyle="#2e7d4f";
ctx.beginPath();ctx.arc(cx,cy+r*.15,r,Math.PI,0);
ctx.lineTo(cx+r,cy+r*.5);ctx.quadraticCurveTo(cx,cy+r*.9,cx-r,cy+r*.5);ctx.closePath();
ctx.fill();ctx.strokeStyle="#8fe3b0";ctx.lineWidth=.4*s;ctx.stroke();
ctx.beginPath();
for(let i=0;i<6;i++){const a=Math.PI/6+i*Math.PI/3;const px=cx+Math.cos(a)*r*.5,py=cy+r*.12+Math.sin(a)*r*.5;
if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);}
ctx.closePath();ctx.fillStyle="#6fd6a0";ctx.fill();ctx.strokeStyle="#d7ffe6";ctx.lineWidth=.4*s;ctx.stroke();
ctx.restore();
}
function svgLord(sz){return '<svg width="'+sz+'" height="'+sz+'" viewBox="0 0 24 24" style="vertical-align:-2px"><path d="M7 14 Q5 8 9 6 Q12 4.2 15 6 Q19 8 17 14 Q18 18 12 19 Q6 18 7 14Z" fill="#7c4dbe" stroke="#f5c451" stroke-width="1.1"/><path d="M8 7 Q5.5 4.5 6.2 2.2 M16 7 Q18.5 4.5 17.8 2.2" stroke="#f5c451" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="9.6" cy="11" r="1.3" fill="#ffd76b"/><circle cx="14.4" cy="11" r="1.3" fill="#ffd76b"/></svg>';}
function svgTurtle(sz){return '<svg width="'+sz+'" height="'+sz+'" viewBox="0 0 24 24" style="vertical-align:-2px"><path d="M4 14 A8 8 0 0 1 20 14 L18.5 17 Q12 19.2 5.5 17 Z" fill="#2e7d4f" stroke="#8fe3b0" stroke-width="1"/><path d="M12 8 L15.6 10 L15.6 13.6 L12 15.6 L8.4 13.6 L8.4 10 Z" fill="#6fd6a0" stroke="#d7ffe6" stroke-width="1"/></svg>';}
function drawMap(sim,fx){
const cv=$("#mapcv");if(!cv)return;
const ctx=cv.getContext("2d"),W=cv.width,H=cv.height,dpr=Math.min(2,window.devicePixelRatio||1);
const size=Math.min(W,H)-8*dpr,ox=(W-size)/2,oy=(H-size)/2,s=size/100;
const shx=fx.shake>0?(Math.random()-.5)*fx.shake*40*dpr:0,shy=fx.shake>0?(Math.random()-.5)*fx.shake*40*dpr:0;
const X=x=>ox+x*s+shx,Y=y=>oy+y*s+shy;
ctx.clearRect(0,0,W,H);
ctx.fillStyle="#070a10";ctx.fillRect(0,0,W,H);
if(mapBG){ /* map asli memenuhi kotak persegi, tanpa bingkai */
ctx.drawImage(mapBG,ox,oy,size,size);
}else{
/* FALLBACK tampilan lama kalau map.jpg gagal dimuat */
const grd=ctx.createRadialGradient(X(30),Y(70),size*.1,X(50),Y(50),size*.8);
grd.addColorStop(0,"#12241a");grd.addColorStop(1,"#0b111c");
ctx.fillStyle=grd;ctx.fillRect(ox,oy,size,size);
ctx.save();ctx.strokeStyle="#1d3a5f";ctx.lineWidth=9*s;ctx.lineCap="round";
ctx.beginPath();ctx.moveTo(X(16),Y(16));ctx.lineTo(X(84),Y(84));ctx.stroke();
ctx.strokeStyle="#2a5a8f";ctx.lineWidth=5*s;ctx.stroke();ctx.restore();
ctx.lineCap="round";ctx.lineJoin="round";
Object.values(MAPLANES).forEach(pts=>{
ctx.strokeStyle="#3a3325";ctx.lineWidth=5.5*s;ctx.beginPath();
pts.forEach((p,i)=>i?ctx.lineTo(X(p[0]),Y(p[1])):ctx.moveTo(X(p[0]),Y(p[1])));ctx.stroke();
ctx.strokeStyle="#57503a";ctx.lineWidth=3.5*s;ctx.stroke();
});
}
ctx.lineCap="round";ctx.lineJoin="round";
/* kamp jungle: creep samar; kamp yang baru diambil pudar sampai respawn */
if(!fx.camps)fx.camps={};
const CB_RESP=1.0;
["blue","red"].forEach(c=>CAMPS[c].forEach((cp,i)=>{
const key=(c==="blue"?"b":"r")+i,taken=fx.camps[key],off=taken===undefined?99:sim.t-taken,active=off>=CB_RESP;
const bx=X(cp[0]),by=Y(cp[1]);
if(!active){
ctx.strokeStyle="#9aa4b877";ctx.lineWidth=.8*s;ctx.lineCap="round";
ctx.beginPath();ctx.arc(bx,by,2.1*s,-Math.PI/2,-Math.PI/2+Math.max(.05,Math.min(1,off/CB_RESP))*Math.PI*2);ctx.stroke();
}else{ctx.fillStyle="#1e2c22";ctx.beginPath();ctx.arc(bx,by,1.1*s,0,7);ctx.fill();}
}));
/* ikon buff biru & merah bercahaya di titik kampnya */
[["b1",CAMPS.blue[1],"#3aa0ff"],["r0",CAMPS.red[0],"#ff5a5a"]].forEach(([key,cp,col])=>{
const taken=fx.camps[key],off=taken===undefined?99:sim.t-taken,active=off>=CB_RESP;
const bx=X(cp[0]),by=Y(cp[1]);
ctx.save();ctx.globalAlpha=active?1:.25;
if(active){ctx.shadowColor=col;ctx.shadowBlur=10*dpr;}
ctx.fillStyle=col;ctx.beginPath();ctx.arc(bx,by,1.9*s,0,7);ctx.fill();
ctx.strokeStyle="#ffffffaa";ctx.lineWidth=.5*s;ctx.stroke();ctx.restore();
});
/* Turtle & Lord: pit masing-masing, HP bar saat diserang, timer sebelum spawn */
[["turtle",PITS.turtle],["lord",PITS.lord]].forEach(([k,p])=>{
const live=sim.obj&&sim.obj.kind===k;
const next=!sim.obj&&((sim.t<LORD_AT)===(k==="turtle"));
ctx.fillStyle="#0f1b2bcc";ctx.strokeStyle=live?"#f5c451":"#f5c45166";ctx.lineWidth=(live?2:1.2)*s;
ctx.beginPath();ctx.arc(X(p.x),Y(p.y),5.6*s,0,7);ctx.fill();ctx.stroke();
if(live){ctx.save();ctx.shadowColor="#f5c451";ctx.shadowBlur=16*dpr;ctx.stroke();ctx.restore();}
if(k==="lord")drawLordIcon(ctx,X(p.x),Y(p.y),s);else drawTurtleIcon(ctx,X(p.x),Y(p.y),s);
if(live){
const o=sim.obj,hp=Math.max(0,o.hp/o.max*100);
ctx.fillStyle="#000a";ctx.fillRect(X(p.x)-6*s,Y(p.y)-8.4*s,12*s,1.6*s);
ctx.fillStyle="#35c57a";ctx.fillRect(X(p.x)-6*s,Y(p.y)-8.4*s,12*s*hp/100,1.6*s);
}else if(next){
const m=Math.max(0,Math.ceil(sim.nextObjAt-sim.t));
ctx.fillStyle="#000b";ctx.fillRect(X(p.x)-4.4*s,Y(p.y)+6.2*s,8.8*s,2.6*s);
ctx.fillStyle="#e8edf5";ctx.font=`800 ${2.3*s}px system-ui`;ctx.fillText(m+"'",X(p.x),Y(p.y)+7.5*s);
}
});
/* Turret = grafik bawaan map.jpg. Game hanya menambah: HP bar tipis warna tim,
   percikan saat diserang/menembak, jangkauan saat menembak, dan puing + X saat hancur. */
sim.turrets.forEach(tu=>{
const tx=X(tu.x),ty=Y(tu.y),col=sideCol(tu.c);
if(!tu.alive){ /* puing abu-abu gelap dengan tanda X menutupi turret aslinya */
ctx.fillStyle="#2b313ccc";ctx.beginPath();ctx.arc(tx,ty+.9*s,2.5*s,0,7);ctx.fill();
ctx.strokeStyle="#454e5ecc";ctx.lineWidth=.5*s;ctx.stroke();
ctx.strokeStyle="#9aa4b8dd";ctx.lineWidth=.8*s;ctx.lineCap="round";
ctx.beginPath();ctx.moveTo(tx-1.4*s,ty-.7*s);ctx.lineTo(tx+1.4*s,ty+2.1*s);
ctx.moveTo(tx+1.4*s,ty-.7*s);ctx.lineTo(tx-1.4*s,ty+2.1*s);ctx.stroke();
return;
}
const atkP=sim.players.some(q=>q.c!==tu.c&&!q.dead&&dist(q,tu)<6.5);
const atkM=atkP?false:sim.minions.some(m=>!m.dead&&Math.hypot(m.x-tu.x,m.y-tu.y)<TURRETR);
if(atkP||atkM){ctx.strokeStyle=col+"55";ctx.lineWidth=.6*s;ctx.beginPath();ctx.arc(tx,ty,6.5*s,0,7);ctx.stroke();}
if(atkP||atkM){ /* percikan kecil di turret */
ctx.fillStyle=atkP?"#ffd76b":"#ffffffcc";
for(let i=0;i<2;i++){const a=Math.random()*6.28,rr=Math.random()*1.8*s;
ctx.globalAlpha=.55+Math.random()*.4;
ctx.beginPath();ctx.arc(tx+Math.cos(a)*rr,ty-1.6*s+Math.sin(a)*rr*.5,.32*s,0,7);ctx.fill();}
ctx.globalAlpha=1;
}
const bw=2.6*s; /* HP bar tipis warna tim, tidak lebih lebar dari turretnya */
ctx.fillStyle="#000a";ctx.fillRect(tx-bw/2,ty-3.1*s,bw,.7*s);
ctx.fillStyle=col;ctx.fillRect(tx-bw/2,ty-3.1*s,bw*Math.max(0,tu.hp/TURHP),.7*s);
});
["blue","red"].forEach(c=>{
const b=BASEPOS[c],col=sideCol(c),hp=sim.base[c];
ctx.save();ctx.translate(X(b.x),Y(b.y));ctx.rotate(Math.PI/4);
ctx.shadowColor=col;ctx.shadowBlur=hp>0?9*dpr:0;
ctx.fillStyle=hp>0?col:"#333";ctx.strokeStyle="#fffa";ctx.lineWidth=.8*s;
const r=4.6*s;ctx.fillRect(-r,-r,r*2,r*2);ctx.strokeRect(-r,-r,r*2,r*2);ctx.restore();
if(hp<BASEHP){
ctx.fillStyle="#000a";ctx.fillRect(X(b.x)-6*s,Y(b.y)-7.6*s,12*s,1.6*s);
ctx.fillStyle=col;ctx.fillRect(X(b.x)-6*s,Y(b.y)-7.6*s,12*s*Math.max(0,hp/BASEHP),1.6*s);
}
});
sim.minions.forEach(m=>{const p=pathAt(m.lane,Math.max(0,Math.min(1,m.t)));
const lb=sim.buff[m.c]>sim.t,r=(m.siege?1.8:1.3)*s*(lb?1.3:1);
ctx.globalAlpha=Math.max(.3,Math.min(1,m.hp/30));
if(lb){ctx.save();ctx.shadowColor=sideCol(m.c);ctx.shadowBlur=7*dpr;}
ctx.fillStyle=m.c==="blue"?"#6fb0ff":"#ff8080";
ctx.beginPath();ctx.arc(X(p.x),Y(p.y),r,0,7);ctx.fill();
if(m.siege){ctx.strokeStyle="#f5c451aa";ctx.lineWidth=.55*s;ctx.stroke();}
if(lb)ctx.restore();
ctx.globalAlpha=1;});
fx.rings.forEach(r=>{const f=r.age/.15;ctx.strokeStyle=r.color;ctx.globalAlpha=1-f;ctx.lineWidth=1.2*s;
ctx.beginPath();ctx.arc(X(r.x),Y(r.y),(r.r+(r.max-r.r)*f)*s,0,7);ctx.stroke();ctx.globalAlpha=1;});
const fs=Math.max(8*dpr,Math.min(12*dpr,size*.02));
sim.players.forEach(p=>{
const tr=fx.trails[p.id];
if(tr&&tr.length>1){ctx.strokeStyle=sideCol(p.c)+"3d";ctx.lineWidth=1.4*s;ctx.beginPath();
tr.forEach((q,i)=>i?ctx.lineTo(X(q.x),Y(q.y)):ctx.moveTo(X(q.x),Y(q.y)));ctx.stroke();}
});
const labels=[];
sim.players.forEach(p=>{
const col=sideCol(p.c),r=2.6*s;
/* bayangan tipis di bawah lingkaran */
ctx.save();ctx.globalAlpha=p.dead?.3:.5;ctx.fillStyle="#000";
ctx.beginPath();ctx.ellipse(X(p.x),Y(p.y)+r*.95,r*1.02,r*.4,0,0,7);ctx.fill();ctx.restore();
ctx.save();ctx.shadowColor=p.dead?"transparent":col;ctx.shadowBlur=p.dead?0:7*dpr;
ctx.globalAlpha=p.dead?.55:1;
ctx.fillStyle=p.dead?"#6b728099":"#10141cd9";ctx.strokeStyle=p.dead?"#9aa4b8dd":col;ctx.lineWidth=1.6*s;
if(p.dead)ctx.setLineDash([1.1*s,1.1*s]);
ctx.beginPath();ctx.arc(X(p.x),Y(p.y),r,0,7);ctx.fill();ctx.stroke();ctx.setLineDash([]);ctx.restore();
ctx.fillStyle=p.dead?"#c3c9d4":"#fff";ctx.font=`900 ${fs*.9}px system-ui`;ctx.textAlign="center";ctx.textBaseline="middle";
ctx.fillText(p.dead?"✕":p.ini,X(p.x),Y(p.y));
if(!p.dead){
ctx.fillStyle="#000a";ctx.fillRect(X(p.x)-r,Y(p.y)-r-2.4*s,r*2,1.3*s);
const hp=p.hp/p.maxHp;
ctx.fillStyle=hp>.5?"#35c57a":hp>.25?"#f5c451":"#e5263d";ctx.fillRect(X(p.x)-r,Y(p.y)-r-2.4*s,r*2*Math.max(0,hp),1.3*s);
}else{
/* UPDATE 5: pemain mati = bulatan abu-abu transparan di base + hitung mundur respawn (detik waktu game) */
const left=Math.max(0,Math.ceil((p.respawnAt-sim.t)*60));
const prog=Math.max(0,Math.min(1,1-(p.respawnAt-sim.t)*60/(p.respawnSec||respawnSec(sim.t,p.d))));
ctx.save();ctx.strokeStyle="#f5c451";ctx.lineWidth=1.3*s;ctx.lineCap="round";
ctx.beginPath();ctx.arc(X(p.x),Y(p.y),r+1.3*s,-Math.PI/2,-Math.PI/2+prog*Math.PI*2);ctx.stroke();ctx.restore();
ctx.font=`900 ${fs*.85}px system-ui`;
const tw=ctx.measureText(left+"s").width+3.2*s,ph=fs*1.3,py=Y(p.y)-r-1.6*s-ph;
p.deadLabelY=py-fs*2.3-2*dpr-.6*s;
ctx.fillStyle="#000c";ctx.fillRect(X(p.x)-tw/2,py,tw,ph);
ctx.strokeStyle=left<=5?"#e5263d":"#f5c45188";ctx.lineWidth=.5*s;ctx.strokeRect(X(p.x)-tw/2,py,tw,ph);
ctx.fillStyle=left<=5?"#ff6b6b":"#f5c451";ctx.fillText(left+"s",X(p.x),py+ph/2+.3*s);
}
let nm=p.name.toUpperCase();
ctx.font=`800 ${fs}px system-ui`;
if(ctx.measureText(nm).width>size*.17)nm=nm.slice(0,13)+"…";
const w=ctx.measureText(nm).width+4*dpr;
const lh=fs*1.5;
labels.push({p,txt:nm,x:X(p.x)-w/2,y:p.deadLabelY!==undefined?p.deadLabelY:Y(p.y)+r+1.5*s,w,h:lh,ox:X(p.x),oy:Y(p.y)+r});
delete p.deadLabelY;
});
for(let it=0;it<6;it++)for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
const a=labels[i],b=labels[j];
const ovlx=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),ovly=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
if(ovlx>0&&ovly>0){
if(ovly<=ovlx){const dy=(a.y+a.h/2)<(b.y+b.h/2)?-1:1,p=ovly/2+1*dpr;a.y+=dy*p;b.y-=dy*p;}
else{const dx=(a.x+a.w/2)<(b.x+b.w/2)?-1:1,p=ovlx/2+1*dpr;a.x+=dx*p;b.x-=dx*p;}
}
}
labels.forEach(l=>{
l.x=Math.max(ox,Math.min(ox+size-l.w,l.x));l.y=Math.max(oy,Math.min(oy+size-l.h,l.y));
if(Math.abs(l.y-l.oy)>6*dpr){ctx.strokeStyle="#fff4";ctx.lineWidth=.6*s;ctx.beginPath();ctx.moveTo(l.ox,l.oy);ctx.lineTo(l.x+l.w/2,l.y);ctx.stroke();}
ctx.fillStyle="#000b";ctx.fillRect(l.x,l.y,l.w,l.h);
ctx.strokeStyle=sideCol(l.p.c)+"aa";ctx.lineWidth=.6*s;ctx.strokeRect(l.x,l.y,l.w,l.h);
ctx.textAlign="center";ctx.textBaseline="middle";
ctx.fillStyle=l.p.dead?"#9aa4b8":"#fff";ctx.font=`800 ${fs}px system-ui`;
ctx.fillText(l.txt,l.x+l.w/2,l.y+l.h/2);
});
fx.booms.forEach(b=>{const f=b.age/(b.big?.35:.2),R=(b.big?14:7)*f*s;
ctx.globalAlpha=1-f;ctx.fillStyle=b.color;ctx.beginPath();ctx.arc(X(b.x),Y(b.y),R,0,7);ctx.fill();
ctx.strokeStyle="#fff";ctx.lineWidth=1.5*s;ctx.stroke();ctx.globalAlpha=1;});
fx.floats.forEach(f=>{ctx.globalAlpha=Math.max(0,1-f.age/.25);ctx.fillStyle="#fff";ctx.font=`${fs}px system-ui`;ctx.textAlign="center";ctx.fillText(f.txt,X(f.x),Y(f.y)-(f.age/.25)*8*s);ctx.globalAlpha=1;});
fx.banners.forEach((b,bi)=>{
const pop=Math.min(1,b.age*22),fade=b.dur>900?1:Math.max(0,1-(b.age-b.dur+.25)/.25);
if(b.small){ /* banner kecil di atas map (turret hancur) */
ctx.save();ctx.globalAlpha=fade;ctx.translate(W/2,oy+size*.08+bi*size*.05);ctx.scale(pop,pop);
ctx.font=`900 ${size*.034}px system-ui`;ctx.textAlign="center";ctx.textBaseline="middle";
ctx.shadowColor=b.color;ctx.shadowBlur=10*dpr;
ctx.lineWidth=size*.008;ctx.strokeStyle="#000";ctx.strokeText(b.txt,0,0);ctx.fillStyle=b.color;ctx.fillText(b.txt,0,0);ctx.restore();
return;
}
ctx.save();ctx.globalAlpha=fade;ctx.translate(W/2,H*.42-bi*size*.09);ctx.scale(pop,pop);
ctx.font=`900 ${b.big?size*.09:size*.055}px system-ui`;ctx.textAlign="center";ctx.textBaseline="middle";
ctx.shadowColor=b.color;ctx.shadowBlur=22*dpr;
ctx.lineWidth=size*.012;ctx.strokeStyle="#000";ctx.strokeText(b.txt,0,0);ctx.fillStyle=b.color;ctx.fillText(b.txt,0,0);ctx.restore();
});
}
window.addEventListener("resize",()=>{const cv=$("#mapcv");if(cv)sizeCanvas(cv);});
document.addEventListener("visibilitychange",()=>{if(document.hidden)persistLive();});
window.addEventListener("pagehide",persistLive);
function mvp(x){
const r=liveResult(x),ps=r.players.filter(p=>p.c===r.winner);
if(!ps.length)return"-";
const val=p=>p.k*3+p.a*1.5-p.d+p.dmg/400;
const best=ps.slice().sort((a,b)=>val(b)-val(a))[0];
return `${esc(best.name)} (${best.hero})`;
}
