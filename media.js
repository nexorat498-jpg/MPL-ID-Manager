/* ===== MEDIA & FANS - FINAL ===== */
(function(){
const KEY="mplMediaFeed";
let feed=[];
try{feed=JSON.parse(localStorage.getItem(KEY))||[]}catch(e){}
let seen={};
try{seen=JSON.parse(localStorage.getItem(KEY+"Seen"))||{}}catch(e){}
const saveFeed=()=>{try{localStorage.setItem(KEY,JSON.stringify(feed.slice(0,30)));localStorage.setItem(KEY+"Seen",JSON.stringify(seen))}catch(e){}};
const pick=a=>a[Math.floor(Math.random()*a.length)];
const esc2=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

const HEAD_WIN=["{me} Mengamuk! {opp} Dibantai {score}","{me} Terlalu Kuat, {opp} Pulang Tanpa Kemenangan","Derby Milik {me}! {opp} Tumbang {score}","{me} Makin Ngeri, {opp} Jadi Korban Berikutnya"];
const HEAD_LOSE=["{me} Tumbang! {opp} Menang {score}","Fans Kecewa, {me} Kalah dari {opp}","{opp} Beri Pelajaran Buat {me}","{me} Gagal, {opp} Terlalu Rapi"];
const HEAD_CLOSE_WIN=["Nyaris! {me} Menang Tipis atas {opp}","Jantung Fans Mau Copot, {me} Menang {score}"];
const HEAD_CLOSE_LOSE=["Sakit! {me} Kalah Tipis dari {opp}","Udah Dekat Banget, {me} Tetap Tumbang {score}"];
const FAN_WIN=["GILA SIH INI TIM 🔥","Coach-nya jenius, draft-nya bersih banget","Udah aku bilang, season ini kita juara 🏆","Yang kemarin ngeremehin mana suaranya? 😏","Mainnya rapi banget, nggak panik sama sekali"];
const FAN_LOSE=["Draft-nya kenapa gitu sih coach 😭","Ganti pemain lah, itu-itu aja yang main","Udah unggul malah throw, klasik","Fans capek, tolong berbenah","Masih percaya proses... tapi sampai kapan?"];
const NAMES=["@kingdom_id","@mplwatcher","@anakmoba","@sangraja","@fypgaming","@landofdown","@penikmatmpl","@bocahesport"];

function makeNews(m){
  const me=team(S.myId), opp=team(m.a===S.myId?m.b:m.a);
  const myScore=m.a===S.myId?m.sa:m.sb, opScore=m.a===S.myId?m.sb:m.sa;
  const win=myScore>opScore, close=Math.abs(myScore-opScore)===1;
  const tpl=win?(close?HEAD_CLOSE_WIN:HEAD_WIN):(close?HEAD_CLOSE_LOSE:HEAD_LOSE);
  const head=pick(tpl).replace("{me}",me.name).replace("{opp}",opp.name)
    .replace("{score}",myScore+"-"+opScore);
  const fans=[1,2,3].map(()=>({name:pick(NAMES),text:pick(win?FAN_WIN:FAN_LOSE)}));
  feed.unshift({head,win,opp:opp.name,score:myScore+"-"+opScore,fans,season:S.season});
  saveFeed();
  showInterview(win,opp.name,head);
}

function showInterview(win,opp,head){
  closeBox();
  const q=win?pick([`Menang lawan ${opp}, apa rahasianya coach?`,`Fans mulai bilang tim ini calon juara, tanggapan coach?`])
             :pick([`Kalah dari ${opp}, apa yang salah coach?`,`Fans mulai kecewa, ada pesan buat mereka?`]);
  const opts=win?[
    {t:"😎 \"Ini baru pemanasan.\"",morale:3,fans:8000,chem:0},
    {t:"🙏 \"Semua karena kerja keras pemain.\"",morale:2,fans:4000,chem:3},
    {t:"🔥 \"Tim lain, siap-siap aja.\"",morale:4,fans:12000,chem:-1}
  ]:[
    {t:"😤 \"Salah saya, saya perbaiki.\"",morale:2,fans:3000,chem:2},
    {t:"😐 \"Wasit dan lag, bukan salah kami.\"",morale:-2,fans:-6000,chem:0},
    {t:"💪 \"Kalah hari ini, balas minggu depan.\"",morale:3,fans:6000,chem:1}
  ];
  const box=document.createElement("div");
  box.id="mediaBox";
  box.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.75);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px";
  box.innerHTML=`<div style="background:#131722;border:1px solid #f5c451;border-radius:14px;padding:16px;max-width:420px;width:100%;color:#e9edf5;font-family:system-ui">
    <div style="color:#f5c451;font-size:11px;letter-spacing:2px">📰 HEADLINE</div>
    <div style="font-size:19px;font-weight:900;margin:6px 0 12px">${esc2(head)}</div>
    <div style="color:#8b95ab;font-size:11px;letter-spacing:2px">🎤 WAWANCARA</div>
    <div style="margin:6px 0 12px">"${esc2(q)}"</div>
    ${opts.map((o,i)=>`<button data-i="${i}" style="display:block;width:100%;text-align:left;margin-bottom:8px;padding:12px;border-radius:10px;border:1px solid #2a3244;background:#1b2130;color:#e9edf5;font-size:14px">${o.t}</button>`).join("")}
  </div>`;
  document.body.appendChild(box);
  box.querySelectorAll("button").forEach(b=>b.onclick=()=>{
    const o=opts[+b.dataset.i];
    S.morale=Math.max(0,Math.min(100,S.morale+o.morale));
    S.chem=Math.max(0,Math.min(100,S.chem+o.chem));
    S.fans=Math.max(0,S.fans+o.fans);
    if(typeof save==="function")save();
    if(typeof render==="function")render();
    closeBox();
  });
}
function closeBox(){const b=document.getElementById("mediaBox");if(b)b.remove()}

function showFeed(){
  closeBox();
  const box=document.createElement("div");
  box.id="mediaBox";
  box.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.8);z-index:9999;overflow:auto;padding:16px";
  box.innerHTML=`<div style="max-width:460px;margin:auto;color:#e9edf5;font-family:system-ui">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <b style="font-size:18px">📰 Media & Fans</b>
      <button id="mediaClose" style="padding:8px 14px;border-radius:8px;border:1px solid #2a3244;background:#1b2130;color:#fff">Tutup</button>
    </div>
    ${feed.length?feed.map(f=>`<div style="background:#131722;border:1px solid #2a3244;border-left:4px solid ${f.win?"#35c57a":"#e5263d"};border-radius:10px;padding:12px;margin-top:10px">
      <b>${esc2(f.head)}</b>
      <div style="color:#8b95ab;font-size:11px;margin:4px 0 8px">Season ${f.season} · Skor ${f.score}</div>
      ${f.fans.map(x=>`<div style="font-size:13px;margin-top:4px"><b style="color:#f5c451">${esc2(x.name)}</b> ${esc2(x.text)}</div>`).join("")}
    </div>`).join(""):'<p style="color:#8b95ab;margin-top:16px">Belum ada berita. Main satu match dulu.</p>'}
  </div>`;
  document.body.appendChild(box);
  document.getElementById("mediaClose").onclick=closeBox;
}

const btn=document.createElement("button");
btn.textContent="📰";
btn.style.cssText="position:fixed;