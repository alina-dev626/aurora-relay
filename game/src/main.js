import { BIOMES, AIRCRAFT, REFITS, FEATS, ROUTES, TRIAL_RINGS } from './data.js';
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const W = 1280, H = 720;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
let seed = 12345; const rnd=()=>{ seed=(seed*1103515245+12345)&0x7fffffff; return seed/0x7fffffff; };
const params = new URLSearchParams(location.search);
if (params.get('seed')) seed = +params.get('seed') * 7919 + 13;

const season = (()=>{ try{ return JSON.parse(localStorage.getItem('aurora-relay')||'null') || {unlocked:1,refitIds:[],featIds:[],credits:0,stars:{}}; }catch{ return {unlocked:1,refitIds:[],featIds:[],credits:0,stars:{}}; } })();
const save=()=>{ try{ localStorage.setItem('aurora-relay', JSON.stringify(season)); }catch{} };
function mods(){ const m={current:1,seed:1,shield:1,tol:1,speed:1,turn:1,climb:1,hull:0,combo:1,score:1,boost:1};
  for(const id of season.refitIds){ const r=REFITS.find(x=>x.id===id); if(!r) continue;
    if(r.stat==='hull') m.hull+=20; else if(r.stat==='shield') m.shield*=0.6;
    else if(r.stat==='current') m.current*=1.4; else if(r.stat==='seed') m.seed*=1.25;
    else if(r.stat==='tol') m.tol*=1.18; else if(r.stat==='speed') m.speed*=1.08;
    else if(r.stat==='turn') m.turn*=1.15; else if(r.stat==='climb') m.climb*=1.15;
    else if(r.stat==='combo') m.combo*=0.5; else if(r.stat==='score') m.score*=1.1;
    else if(r.stat==='boost') m.boost*=1.25; }
  return m; }

const G = { screen:'title', planeIdx:0, routeIdx:0, mode:'campaign', camera:'chase', paused:false,
  x:0, alt:1400, dist:0, speed:0, bank:0, pitch:0, hull:100, maxHull:100, score:0, combo:0, comboT:0,
  rings:[], ringIdx:0, ringsHit:0, currents:[], clouds:[], inCurrent:false, charge:0, time:0,
  radio:'', radioT:0, interference:0, result:null, refitChoices:[], settleT:0, crashReason:'',
  mouseX:null, mouseY:null, wind:0, biomeIdx:0, villageDist:0, stars:0, currentTime:0, staticHits:0 };
const keys={};
function setKeys(k,v){ keys[k.toLowerCase()]=v; }
addEventListener('keydown',e=>{ const k=e.key.toLowerCase(); setKeys(k,true);
  if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) e.preventDefault();
  if(k==='c' && G.screen==='flying') G.camera = G.camera==='chase'?'cockpit':'chase';
  if((k==='p'||k==='escape') && G.screen==='flying') G.paused=!G.paused;
  if(k==='l' && G.screen==='flying' && G.mode==='free') finishFlight();
  if(k==='enter'){ if(G.screen==='title') toBriefing(); else if(G.screen==='briefing') startFlight('campaign',G.routeIdx); }
});
addEventListener('keyup',e=>setKeys(e.key.toLowerCase(),false));

// ---------- audio (synthesized, no assets) ----------
let AC=null, engOsc=null, engGain=null;
function audio(){ if(AC) return; try{ AC=new (window.AudioContext||window.webkitAudioContext)();
  engOsc=AC.createOscillator(); engGain=AC.createGain(); engOsc.type='sawtooth'; engOsc.frequency.value=70; engGain.gain.value=0;
  const f=AC.createBiquadFilter(); f.type='lowpass'; f.frequency.value=420;
  engOsc.connect(f).connect(engGain).connect(AC.destination); engOsc.start(); }catch{} }
function tone(fr,dur=0.18,type='sine',vol=0.12){ if(!AC) return; const o=AC.createOscillator(),g=AC.createGain();
  o.type=type;o.frequency.value=fr;g.gain.setValueAtTime(vol,AC.currentTime);g.gain.exponentialRampToValueAtTime(0.001,AC.currentTime+dur);
  o.connect(g).connect(AC.destination);o.start();o.stop(AC.currentTime+dur); }
function staticBurst(){ if(!AC) return; const n=AC.createBufferSource(),buf=AC.createBuffer(1,AC.sampleRate*0.35,AC.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*(1-i/d.length);
  n.buffer=buf; const g=AC.createGain(); g.gain.value=0.16; n.connect(g).connect(AC.destination); n.start(); }

// ---------- flight setup ----------
function makeCourse(mode, routeIdx){
  seed = 1000 + routeIdx*131 + (mode==='trial'?999:mode==='free'?555:0) + (+params.get('seed')||1)*17;
  const route = ROUTES[routeIdx];
  const n = mode==='trial'?TRIAL_RINGS: mode==='free'?40:route.rings;
  const spacing = mode==='trial'?620:760;
  G.rings=[]; G.currents=[]; G.clouds=[];
  let rx=0, ralt=1400;
  for(let i=0;i<n;i++){
    rx=clamp(rx+(rnd()-0.5)*0.9,-0.75,0.75); ralt=clamp(ralt+(rnd()-0.5)*900,700,2400);
    const d=900+i*spacing;
    G.rings.push({dist:d,x:rx,alt:ralt,hit:null,biome: mode==='trial'?Math.floor(i/9)%8:route.biome});
    if(i%2===0) G.currents.push({from:d-260,to:d+340,x:clamp(rx+(rnd()-0.5)*0.5,-0.7,0.7),alt:clamp(ralt+(rnd()-0.5)*400,700,2400)});
    const cloudChance = route.front?0.85:0.45;
    if(i>0 && rnd()<cloudChance) G.clouds.push({dist:d+spacing*0.5,x:clamp(rx+(rnd()<0.5?-0.85:0.85),-0.95,0.95),alt:clamp(ralt+(rnd()-0.5)*700,600,2500),hit:false});
  }
  G.villageDist = 900 + n*spacing + 500;
}
function startFlight(mode, routeIdx){
  audio(); const m=mods(), plane=AIRCRAFT[G.planeIdx];
  G.mode=mode; G.routeIdx=routeIdx; G.screen='flying'; G.paused=false; G.camera='chase';
  G.x=0; G.alt=1400; G.dist=0; G.bank=0; G.pitch=0; G.score=0; G.combo=0; G.comboT=0;
  G.ringIdx=0; G.ringsHit=0; G.charge=0; G.time=0; G.inCurrent=false; G.interference=0;
  G.maxHull=plane.hull+m.hull; G.hull=G.maxHull; G.currentTime=0; G.staticHits=0; G.result=null;
  G.biomeIdx = mode==='trial'?0:ROUTES[routeIdx].biome;
  makeCourse(mode,routeIdx);
  const route=ROUTES[routeIdx];
  G.radio = mode==='trial' ? 'Tower: "72 halo rings, eight skies. The clock is yours, Relay."'
    : mode==='free' ? 'Tower: "Free flight. Press L whenever you want to bring the lantern home."'
    : route.radio[0];
  G.radioT=6;
}
function toBriefing(){ G.screen='briefing'; }
function awardFeat(id){ if(!season.featIds.includes(id)){ season.featIds.push(id); save(); } }
function finishFlight(){
  const route=ROUTES[G.routeIdx];
  const total=G.rings.length, frac=total?G.ringsHit/total:0;
  G.stars = G.mode==='campaign' ? (frac>=0.9&&G.time<=route.par?3:frac>=0.6?2:frac>0?1:0) : 0;
  const bonus=Math.round((G.charge*4 + G.stars*150) * mods().score);
  G.score+=bonus;
  G.result={ ringsHit:G.ringsHit, total, charge:Math.round(G.charge), time:G.time, stars:G.stars,
    score:G.score, bonus, village: G.mode==='campaign'?route.village:'Home Field', lamps: clamp(Math.round(4+frac*20),4,24) };
  if(G.mode==='campaign'){
    season.credits+=G.score; season.unlocked=Math.max(season.unlocked, Math.min(24,G.routeIdx+2));
    season.stars[G.routeIdx]=Math.max(season.stars[G.routeIdx]||0,G.stars);
    awardFeat('feat0'); awardFeat('feat6');
    if(frac===1) awardFeat('feat2'); if(route.front) awardFeat('feat10');
    if(G.staticHits===0) awardFeat('feat5'); if(G.hull>=G.maxHull) awardFeat('feat26');
    if(G.routeIdx>=11) awardFeat('feat24'); if(G.routeIdx>=23) awardFeat('feat25');
    save();
  }
  if(G.mode==='trial'){ awardFeat('feat18'); if(G.time<420) awardFeat('feat19'); }
  if(G.mode==='free') awardFeat('feat20');
  if(G.combo>=5) awardFeat('feat12'); if(G.combo>=10) awardFeat('feat13');
  G.screen='settlement'; G.settleT=0; tone(523,0.4); setTimeout(()=>tone(659,0.4),160); setTimeout(()=>tone(784,0.6),320);
}
function crash(reason){ G.crashReason=reason; G.screen='crashed'; staticBurst(); tone(90,0.7,'sawtooth',0.18); }
function offerRefits(){
  const pool=REFITS.map((r,i)=>i).filter(i=>true);
  G.refitChoices=[]; let s=G.routeIdx*7+G.ringsHit*3+season.refitIds.length;
  while(G.refitChoices.length<3){ s=(s*37+11)%997; const i=pool[s%pool.length]; if(!G.refitChoices.includes(i)) G.refitChoices.push(i); }
  G.screen='refit';
}

// ---------- simulation ----------
function step(dt){
  if(G.screen==='settlement'){ G.settleT+=dt; return; }
  if(G.screen!=='flying'||G.paused) return;
  const plane=AIRCRAFT[G.planeIdx], m=mods(), route=ROUTES[G.routeIdx];
  G.time+=dt;
  const left=keys['arrowleft']||keys['a'], right=keys['arrowright']||keys['d'];
  const up=keys['arrowup']||keys['w'], down=keys['arrowdown']||keys['s'];
  let bankT=0, pitchT=0;
  if(left) bankT=-1; if(right) bankT=1; if(up) pitchT=1; if(down) pitchT=-1;
  if(G.mouseX!==null && !left && !right && !up && !down){
    bankT=clamp((G.mouseX-W/2)/260,-1,1); pitchT=clamp((H*0.52-G.mouseY)/220,-1,1);
  }
  G.bank=lerp(G.bank,bankT,dt*5); G.pitch=lerp(G.pitch,pitchT,dt*5);
  G.wind = route.front && G.mode==='campaign' ? Math.sin(G.time*0.7)*0.12 : 0;
  G.x=clamp(G.x + (G.bank*plane.turn*m.turn + G.wind)*dt, -1.25, 1.25);
  // aurora current?
  const cur=G.currents.find(c=>G.dist>=c.from&&G.dist<=c.to&&Math.abs(G.x-c.x)<0.5&&Math.abs(G.alt-c.alt)<560);
  const was=G.inCurrent; G.inCurrent=!!cur;
  if(G.inCurrent){ G.currentTime+=dt; G.score+=dt*22*m.current*m.score; G.alt+=dt*130*m.current;
    if(!was){ G.radio='Aurora current! The sky itself is carrying the seed.'; G.radioT=3; tone(880,0.25,'sine',0.07); }
    if(G.currentTime>4) awardFeat('feat3'); if(G.currentTime>12) awardFeat('feat4');
  }
  G.alt += G.pitch*plane.climb*m.climb*dt;
  G.alt=clamp(G.alt,0,3400);
  if(G.alt>3000) awardFeat('feat16'); if(G.alt<420&&G.dist>400) awardFeat('feat15');
  const boost=(keys['shift']?1.55*m.boost:1)*(keys[' ']?0.55:1)*(G.inCurrent?1.35:1);
  if(keys['shift']) awardFeat('feat14');
  G.speed=plane.speed*m.speed*boost;
  G.dist+=G.speed*dt;
  if(G.comboT>0){ G.comboT-=dt; if(G.comboT<=0) G.combo=0; }
  if(G.radioT>0) G.radioT-=dt;
  if(G.interference>0) G.interference-=dt;
  if(engGain){ engGain.gain.value=0.035; engOsc.frequency.value=55+G.speed*0.55; }
  // rings
  const ring=G.rings[G.ringIdx];
  if(ring && G.dist>=ring.dist){
    const tolX=0.38*plane.tol*m.tol, tolA=380*plane.tol*m.tol;
    if(Math.abs(G.x-ring.x)<=tolX && Math.abs(G.alt-ring.alt)<=tolA){
      ring.hit=true; G.ringsHit++; G.combo++; G.comboT=6/Math.max(0.2,m.combo);
      const gain=(100+G.combo*15)*m.score; G.score+=gain;
      G.charge=clamp(G.charge+ (100/Math.max(1,G.rings.length))*1.15*m.seed,0,100);
      G.radio=`Halo ring ${G.ringsHit}/${G.rings.length} — seed charge ${Math.round(G.charge)}%.`; G.radioT=3;
      tone(660+G.combo*40,0.22,'sine',0.11);
      if(G.ringsHit>=10) awardFeat('feat1'); if(G.charge>=99) awardFeat('feat11');
    } else {
      ring.hit=false; G.combo=0; G.radio='Ring missed — the seed stays dimmer. Next halo ahead.'; G.radioT=3; tone(220,0.25,'triangle',0.09);
    }
    G.ringIdx++;
    const nr=G.rings[G.ringIdx];
    if(G.mode==='trial'&&nr) G.biomeIdx=nr.biome;
  }
  // static clouds
  for(const c of G.clouds){
    if(!c.hit && Math.abs(G.dist-c.dist)<46 && Math.abs(G.x-c.x)<0.34 && Math.abs(G.alt-c.alt)<330){
      c.hit=true; G.staticHits++; G.combo=0; G.interference=3;
      const dmg=16*m.shield; G.hull-=dmg; G.score=Math.max(0,G.score-60);
      G.radio='STATIC! Radio scrambled, combo lost, hull sparking.'; G.radioT=3.5;
      staticBurst();
      if(G.hull<=0){ crash('Static discharge burned out the lantern engine.'); return; }
    }
  }
  if(G.alt<=70){ crash('You settled into the snow short of the village lights.'); return; }
  if(G.mode==='free' && G.dist>G.villageDist-600){ // endless: extend course
    const last=G.rings[G.rings.length-1];
    for(let i=1;i<=20;i++) G.rings.push({dist:last.dist+i*760,x:clamp((rnd()-0.5)*1.4,-0.75,0.75),alt:700+rnd()*1700,hit:null,biome:G.biomeIdx});
    G.villageDist=G.rings[G.rings.length-1].dist+1100;
  }
  if(G.mode!=='free' && G.dist>=G.villageDist) finishFlight();
}

// ---------- rendering helpers ----------
function rr(x,y,w,h,r){ ctx.beginPath(); ctx.roundRect(x,y,w,h,r); }
function text(s,x,y,size=18,color='#eaf4ff',align='left',bold=false){ ctx.fillStyle=color; ctx.font=`${bold?'700 ':''}${size}px Georgia,serif`; ctx.textAlign=align; ctx.fillText(s,x,y); }
const buttons=[];
function button(x,y,w,h,label,fn,opts={}){ buttons.push({x,y,w,h,fn});
  rr(x,y,w,h,10); ctx.fillStyle=opts.primary?'#ffb35c':'rgba(16,36,62,0.88)'; ctx.fill();
  ctx.strokeStyle=opts.primary?'#ffe2b0':'#5ff2c0'; ctx.lineWidth=1.5; ctx.stroke();
  text(label,x+w/2,y+h/2+7,opts.size||19,opts.primary?'#2a1a08':'#eaf4ff','center',true); }
function project(dist,x,alt){ const dz=dist-G.dist; if(dz<8) return null;
  const s=900/dz; return { sx:W/2+(x-G.x)*430*s, sy:H*0.46-(alt-G.alt)*0.32*s, s, dz }; }

function drawSky(biome, t, horizon=H*0.62){
  const g=ctx.createLinearGradient(0,0,0,horizon); g.addColorStop(0,biome.sky[0]); g.addColorStop(0.6,biome.sky[1]); g.addColorStop(1,biome.sky[2]);
  ctx.fillStyle=g; ctx.fillRect(0,0,W,horizon+2);
  // stars
  ctx.fillStyle='rgba(255,255,255,0.85)';
  for(let i=0;i<130;i++){ const sx=(i*173)%W, sy=(i*97)%Math.floor(horizon*0.8); const tw=0.4+0.6*Math.abs(Math.sin(t*1.3+i)); ctx.globalAlpha=tw*0.8; ctx.fillRect(sx,sy,i%7===0?2.4:1.4,i%7===0?2.4:1.4); }
  ctx.globalAlpha=1;
  // moon
  ctx.fillStyle='#f4ecd8'; ctx.beginPath(); ctx.arc(1120,92,34,0,7); ctx.fill();
  ctx.fillStyle=biome.sky[0]; ctx.beginPath(); ctx.arc(1106,82,30,0,7); ctx.fill();
  // aurora ribbons
  for(let band=0;band<3;band++){
    ctx.beginPath();
    for(let x=0;x<=W;x+=16){ const y=70+band*46+Math.sin(x*0.006+t*0.7+band*1.7)*34+Math.sin(x*0.017-t*0.4)*12; x===0?ctx.moveTo(x,y):ctx.lineTo(x,y); }
    for(let x=W;x>=0;x-=16){ const y=150+band*46+Math.sin(x*0.006+t*0.7+band*1.7)*34; ctx.lineTo(x,y); }
    ctx.closePath();
    const ag=ctx.createLinearGradient(0,40,0,300);
    const cols=[['rgba(95,242,192,0.5)','rgba(95,242,192,0)'],['rgba(140,120,255,0.4)','rgba(140,120,255,0)'],['rgba(255,120,200,0.18)','rgba(255,120,200,0)']][band];
    ag.addColorStop(0,cols[0]); ag.addColorStop(1,cols[1]); ctx.fillStyle=ag; ctx.fill();
  }
  // distant ranges
  for(const [col,base,amp,par] of [[biome.far,horizon,90,0.012],[biome.near,horizon,58,0.03]]){
    ctx.fillStyle=col; ctx.beginPath(); ctx.moveTo(0,horizon);
    for(let x=0;x<=W;x+=32){ const y=base-amp*(0.45+0.55*Math.abs(Math.sin((x+G.dist*par)*0.008+par*100))); ctx.lineTo(x,y); }
    ctx.lineTo(W,horizon); ctx.closePath(); ctx.fill();
  }
}
function drawGround(biome,horizon=H*0.62){
  const g=ctx.createLinearGradient(0,horizon,0,H); g.addColorStop(0,biome.ground); g.addColorStop(1,biome.near);
  ctx.fillStyle=g; ctx.fillRect(0,horizon,W,H-horizon);
  // perspective ground streaks / props streaming past
  for(let i=0;i<46;i++){
    const lane=((i*37)%21-10)/7; const cyc=((i*613 - G.dist*1.0)%2600+2600)%2600; const dz=2600-cyc;
    const s=900/Math.max(60,dz); const sx=W/2+(lane-G.x)*430*s; const sy=horizon+(H-horizon)*Math.pow(1-dz/2600,1.6);
    if(sx<-60||sx>W+60) continue; const sz=clamp(26*s,2,54);
    ctx.save(); ctx.translate(sx,sy);
    if(biome.prop==='pine'){ ctx.fillStyle='#123a2c'; ctx.beginPath(); ctx.moveTo(0,-sz*1.7); ctx.lineTo(-sz*0.55,0); ctx.lineTo(sz*0.55,0); ctx.closePath(); ctx.fill();
      ctx.fillStyle='rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.moveTo(0,-sz*1.7); ctx.lineTo(-sz*0.2,-sz*1.15); ctx.lineTo(sz*0.2,-sz*1.15); ctx.closePath(); ctx.fill(); }
    else if(biome.prop==='house'||biome.prop==='city'){ ctx.fillStyle=biome.prop==='city'?'#101c30':'#3a2c22'; const hh=sz*(biome.prop==='city'?2.4:1.0); ctx.fillRect(-sz*0.6,-hh,sz*1.2,hh);
      ctx.fillStyle='#ffd98a'; for(let k=0;k<4;k++) if((i+k)%2===0) ctx.fillRect(-sz*0.4+(k%2)*sz*0.45,-hh+sz*0.25+Math.floor(k/2)*sz*0.4,Math.max(2,sz*0.16),Math.max(2,sz*0.16)); }
    else if(biome.prop==='ice'){ ctx.strokeStyle='rgba(255,255,255,0.65)'; ctx.lineWidth=Math.max(1,sz*0.06); ctx.beginPath(); ctx.moveTo(-sz,0); ctx.lineTo(sz*0.7,-sz*0.22); ctx.stroke(); }
    else if(biome.prop==='wave'){ ctx.strokeStyle='rgba(180,240,255,0.7)'; ctx.lineWidth=Math.max(1,sz*0.08); ctx.beginPath(); ctx.arc(0,0,sz*0.7,Math.PI*1.08,Math.PI*1.92); ctx.stroke(); }
    else if(biome.prop==='rock'){ ctx.fillStyle='#241a1e'; ctx.beginPath(); ctx.moveTo(-sz*0.7,0); ctx.lineTo(0,-sz*1.1); ctx.lineTo(sz*0.7,0); ctx.closePath(); ctx.fill();
      ctx.fillStyle='#ff8a4a'; ctx.fillRect(-2,-sz*1.1,4,sz*0.3); }
    else { ctx.fillStyle='rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(0,0,sz*1.1,sz*0.34,0,0,7); ctx.fill(); }
    ctx.restore();
  }
  // lit approach strip to the village in the last stretch
  if(G.mode!=='free' && G.villageDist-G.dist<2600){
    for(let i=0;i<14;i++){ const d=G.villageDist-1400+i*100; const p=project(d,0,120); if(!p) continue;
      for(const side of [-0.32,0.32]){ const q=project(d,side,120); ctx.fillStyle='#ffd98a'; ctx.beginPath(); ctx.arc(q.sx,q.sy,clamp(5*p.s,1.5,7),0,7); ctx.fill(); } }
  }
}
function drawCurrentsAndRings(t){
  // aurora current ribbons ahead (the flyable bands)
  for(const c of G.currents){
    if(c.to<G.dist||c.from>G.dist+3200) continue;
    const a=project(Math.max(c.from,G.dist+30),c.x,c.alt), b=project(c.to,c.x,c.alt);
    if(!a||!b) continue;
    ctx.save(); ctx.globalAlpha=0.5;
    const g=ctx.createLinearGradient(a.sx,a.sy,b.sx,b.sy);
    g.addColorStop(0,'rgba(95,242,192,0.55)'); g.addColorStop(0.5,'rgba(150,130,255,0.4)'); g.addColorStop(1,'rgba(255,130,210,0.25)');
    ctx.strokeStyle=g; ctx.lineCap='round'; ctx.lineWidth=clamp(150*a.s,8,190);
    ctx.beginPath(); ctx.moveTo(a.sx,a.sy+Math.sin(t*3)*8);
    ctx.quadraticCurveTo((a.sx+b.sx)/2,(a.sy+b.sy)/2-40*a.s,b.sx,b.sy); ctx.stroke();
    ctx.globalAlpha=0.9; ctx.strokeStyle='rgba(220,255,240,0.8)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(a.sx,a.sy); ctx.quadraticCurveTo((a.sx+b.sx)/2,(a.sy+b.sy)/2-40*a.s,b.sx,b.sy); ctx.stroke();
    ctx.restore();
  }
  // static clouds
  for(const c of G.clouds){
    const p=project(c.dist,c.x,c.alt); if(!p||p.dz>3400) continue;
    const r=clamp(120*p.s,6,150);
    ctx.save(); ctx.translate(p.sx,p.sy);
    ctx.fillStyle=c.hit?'rgba(90,90,110,0.45)':'rgba(52,56,78,0.92)';
    for(const [ox,oy,or] of [[-0.6,0.1,0.62],[0,-0.18,0.85],[0.62,0.08,0.6],[0.25,0.25,0.55]]){
      ctx.beginPath(); ctx.arc(ox*r,oy*r,or*r,0,7); ctx.fill(); }
    if(!c.hit){ ctx.strokeStyle='#ffe28a'; ctx.lineWidth=Math.max(1.5,r*0.05); ctx.beginPath();
      ctx.moveTo(0,-r*0.1); ctx.lineTo(-r*0.18,r*0.35); ctx.lineTo(r*0.05,r*0.35); ctx.lineTo(-r*0.12,r*0.85); ctx.stroke();
      if(p.dz<1900) text('STATIC',0,-r*0.95,clamp(r*0.3,9,20),'#ffe28a','center',true); }
    ctx.restore();
  }
  // halo rings, far to near
  const ahead=G.rings.slice(G.ringIdx,G.ringIdx+6).reverse();
  for(const ring of ahead){
    const p=project(ring.dist,ring.x,ring.alt); if(!p) continue;
    const isNext=ring===G.rings[G.ringIdx];
    const r=clamp(150*p.s,10,185)*(isNext?1+Math.sin(t*4)*0.03:1);
    ctx.save(); ctx.translate(p.sx,p.sy);
    ctx.strokeStyle=isNext?'#ffd98a':'rgba(160,230,255,0.75)'; ctx.lineWidth=clamp(13*p.s,3,18);
    ctx.shadowColor=isNext?'#ffb35c':'#5cc8ff'; ctx.shadowBlur=isNext?26:10;
    ctx.beginPath(); ctx.arc(0,0,r,0,7); ctx.stroke();
    ctx.shadowBlur=0; ctx.strokeStyle='rgba(255,255,255,0.9)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(0,0,r*0.86,0,7); ctx.stroke();
    // seed sparkles on the ring
    ctx.fillStyle='#fff3c8';
    for(let k=0;k<8;k++){ const a=t*1.6+k*Math.PI/4; ctx.beginPath(); ctx.arc(Math.cos(a)*r,Math.sin(a)*r,clamp(4*p.s,1.5,6),0,7); ctx.fill(); }
    if(isNext) text(`RING ${G.ringIdx+1}`,0,-r-14,17,'#ffe9bb','center',true);
    ctx.restore();
  }
}
function drawPlane(t,px0,py0,scale=1){
  const plane=AIRCRAFT[G.planeIdx];
  const px=px0??(W/2+G.bank*70), py=py0??(H*0.72-G.pitch*36+Math.sin(t*2.2)*4);
  ctx.save(); ctx.translate(px,py); ctx.scale(scale,scale); ctx.rotate(G.bank*0.55);
  // lantern glow (the light-seed)
  const glow=ctx.createRadialGradient(0,6,4,0,6,120); glow.addColorStop(0,'rgba(255,217,138,0.75)'); glow.addColorStop(1,'rgba(255,217,138,0)');
  ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(0,6,120,0,7); ctx.fill();
  // wings
  ctx.fillStyle=plane.color; ctx.strokeStyle='rgba(10,20,40,0.6)'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(-168,26); ctx.lineTo(-34,-4); ctx.lineTo(34,-4); ctx.lineTo(168,26); ctx.lineTo(150,44); ctx.lineTo(-150,44); ctx.closePath(); ctx.fill(); ctx.stroke();
  // fuselage (seen from behind/above)
  ctx.beginPath(); ctx.ellipse(0,10,30,74,0,0,7); ctx.fillStyle='#eef4fa'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0,-26,17,30,0,0,7); ctx.fillStyle='#9fd8f2'; ctx.fill(); ctx.stroke();
  // tail
  ctx.fillStyle=plane.color; ctx.beginPath(); ctx.moveTo(-58,72); ctx.lineTo(0,44); ctx.lineTo(58,72); ctx.lineTo(44,86); ctx.lineTo(-44,86); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillRect(-5,38,10,34);
  // seed lantern under fuselage
  ctx.fillStyle='#ffd98a'; ctx.shadowColor='#ffb35c'; ctx.shadowBlur=24;
  ctx.beginPath(); ctx.arc(0,34,11+Math.sin(t*5)*1.5,0,7); ctx.fill(); ctx.shadowBlur=0;
  // nav lights + prop blur hints at wingtips
  ctx.fillStyle='#ff5c5c'; ctx.beginPath(); ctx.arc(-164,30,5,0,7); ctx.fill();
  ctx.fillStyle='#5cff8a'; ctx.beginPath(); ctx.arc(164,30,5,0,7); ctx.fill();
  ctx.restore();
}
function gauge(x,y,r,label,value,frac,color){
  ctx.save(); ctx.translate(x,y);
  ctx.fillStyle='rgba(8,16,30,0.92)'; ctx.beginPath(); ctx.arc(0,0,r,0,7); ctx.fill();
  ctx.strokeStyle='#c8d8ea'; ctx.lineWidth=2; ctx.stroke();
  ctx.strokeStyle=color; ctx.lineWidth=4; ctx.beginPath(); ctx.arc(0,0,r-6,Math.PI*0.75,Math.PI*0.75+clamp(frac,0,1)*Math.PI*1.5); ctx.stroke();
  const a=Math.PI*0.75+clamp(frac,0,1)*Math.PI*1.5;
  ctx.strokeStyle='#fff'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(Math.cos(a)*(r-12),Math.sin(a)*(r-12)); ctx.stroke();
  text(value,0,8,15,'#fff','center',true); text(label,0,r+16,11,'#9fc0dc','center',true);
  ctx.restore();
}
function drawCockpit(t){
  // dashboard
  ctx.fillStyle='#141c2a'; ctx.beginPath(); ctx.moveTo(0,H); ctx.lineTo(0,H-150);
  ctx.quadraticCurveTo(W/2,H-215,W,H-150); ctx.lineTo(W,H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#3a4c66'; ctx.lineWidth=3; ctx.stroke();
  // nose
  ctx.fillStyle=AIRCRAFT[G.planeIdx].color; ctx.beginPath(); ctx.ellipse(W/2,H-158,86,30,0,Math.PI,0); ctx.fill();
  ctx.fillStyle='#ffd98a'; ctx.shadowColor='#ffb35c'; ctx.shadowBlur=20;
  ctx.beginPath(); ctx.arc(W/2,H-176,9,0,7); ctx.fill(); ctx.shadowBlur=0;
  // artificial horizon
  ctx.save(); ctx.translate(W/2,H-92);
  ctx.beginPath(); ctx.arc(0,0,54,0,7); ctx.clip();
  ctx.rotate(-G.bank*0.6); ctx.translate(0,G.pitch*22);
  ctx.fillStyle='#2a6aa8'; ctx.fillRect(-70,-70,140,70); ctx.fillStyle='#5a4632'; ctx.fillRect(-70,0,140,70);
  ctx.fillStyle='#fff'; ctx.fillRect(-70,-1.5,140,3); ctx.restore();
  ctx.strokeStyle='#c8d8ea'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(W/2,H-92,54,0,7); ctx.stroke();
  ctx.strokeStyle='#ffd98a'; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(W/2-34,H-92); ctx.lineTo(W/2-10,H-92); ctx.lineTo(W/2,H-84); ctx.lineTo(W/2+10,H-92); ctx.lineTo(W/2+34,H-92); ctx.stroke();
  gauge(W/2-210,H-92,50,'ALT ft',String(Math.round(G.alt)),G.alt/3400,'#5ff2c0');
  gauge(W/2+210,H-92,50,'SPEED',String(Math.round(G.speed*1.94)),G.speed/230,'#ffd98a');
  gauge(W/2-340,H-84,42,'SEED %',String(Math.round(G.charge)),G.charge/100,'#ffb35c');
  gauge(W/2+340,H-84,42,'HULL',String(Math.max(0,Math.round(G.hull))),G.hull/G.maxHull,'#ff8a7a');
  text('AURORA RELAY',W/2,H-24,13,'#7d97b5','center',true);
}
function drawHUD(t){
  const route=ROUTES[G.routeIdx];
  rr(16,14,430,118,12); ctx.fillStyle='rgba(6,14,28,0.72)'; ctx.fill(); ctx.strokeStyle='rgba(95,242,192,0.5)'; ctx.stroke();
  text(G.mode==='trial'?'TIME TRIAL — 72 RINGS':G.mode==='free'?'FREE FLIGHT':route.title.toUpperCase(),32,42,17,'#ffe9bb','left',true);
  text(`ALT ${Math.round(G.alt)} ft    SPD ${Math.round(G.speed*1.94)} kt    HDG ${String(Math.round(360+Math.sin(G.dist*0.0004)*18+G.bank*24)%360).padStart(3,'0')}°`,32,70,17,'#eaf4ff','left',true);
  text(`Rings ${G.ringsHit}/${G.mode==='free'?'∞':G.rings.length}   Score ${Math.round(G.score)}   Combo x${G.combo}`,32,96,16,'#bfe3ff');
  // seed charge bar
  text('LIGHT-SEED',32,120,12,'#ffd98a','left',true);
  rr(118,110,200,12,6); ctx.fillStyle='rgba(255,255,255,0.16)'; ctx.fill();
  rr(118,110,200*G.charge/100,12,6); ctx.fillStyle='#ffd98a'; ctx.fill();
  // current / interference banner
  if(G.inCurrent){ rr(W/2-190,16,380,44,22); ctx.fillStyle='rgba(20,90,70,0.88)'; ctx.fill(); ctx.strokeStyle='#5ff2c0'; ctx.stroke();
    text('✦ AURORA CURRENT — BOOST + LIFT ✦',W/2,45,19,'#c8ffe9','center',true); }
  else if(G.interference>0){ rr(W/2-190,16,380,44,22); ctx.fillStyle='rgba(90,30,30,0.88)'; ctx.fill(); ctx.strokeStyle='#ff8a7a'; ctx.stroke();
    text('⚡ STATIC INTERFERENCE ⚡',W/2,45,19,'#ffd8d0','center',true); }
  // hull + time top right
  rr(W-286,14,270,74,12); ctx.fillStyle='rgba(6,14,28,0.72)'; ctx.fill(); ctx.strokeStyle='rgba(255,217,138,0.5)'; ctx.stroke();
  text(`HULL ${Math.max(0,Math.round(G.hull))}/${G.maxHull}    TIME ${G.time.toFixed(1)}s`,W-268,44,16,'#eaf4ff','left',true);
  rr(W-268,56,234,12,6); ctx.fillStyle='rgba(255,255,255,0.16)'; ctx.fill();
  rr(W-268,56,234*clamp(G.hull/G.maxHull,0,1),12,6); ctx.fillStyle=G.hull/G.maxHull>0.35?'#5ff2c0':'#ff8a7a'; ctx.fill();
  text(BIOMES[G.biomeIdx].name.toUpperCase(),W-268,82,12,'#9fc0dc','left',true);
  // radio line
  const radioY=G.camera==='cockpit'?H-252:H-64;
  if(G.radioT>0){ rr(180,radioY,920,42,10); ctx.fillStyle='rgba(6,14,28,0.78)'; ctx.fill();
    const msg=G.interference>0?G.radio.replace(/[aeiou]/gi,'~'):G.radio;
    text('📻 '+msg,W/2,radioY+27,16,'#ffe9bb','center'); }
  // route progress strip
  const total=G.mode==='free'?1:G.villageDist;
  rr(470,74,340,8,4); ctx.fillStyle='rgba(255,255,255,0.18)'; ctx.fill();
  rr(470,74,340*clamp(G.dist/total,0,1),8,4); ctx.fillStyle='#5ff2c0'; ctx.fill();
  text('✈',470+340*clamp(G.dist/total,0,1),70,15,'#fff','center');
  if(G.mode!=='free') text('🏠',824,72,15,'#ffd98a','center');
  if(G.paused){ ctx.fillStyle='rgba(4,8,18,0.62)'; ctx.fillRect(0,0,W,H);
    text('PAUSED',W/2,H/2-10,54,'#fff','center',true);
    text('P / Esc to resume · C camera · ←→ bank · ↑↓ climb/dive · SHIFT boost · SPACE brake',W/2,H/2+34,18,'#bfe3ff','center'); }
}

// ---------- screens ----------
function panel(x,y,w,h){ rr(x,y,w,h,16); ctx.fillStyle='rgba(7,16,32,0.86)'; ctx.fill(); ctx.strokeStyle='rgba(95,242,192,0.55)'; ctx.lineWidth=1.5; ctx.stroke(); }
function drawTitle(t){
  drawSky(BIOMES[0],t); drawGround(BIOMES[0]);
  // hero plane + ring for a lively first screen
  const saveDist=G.dist; G.dist=0;
  ctx.strokeStyle='#ffd98a'; ctx.lineWidth=10; ctx.shadowColor='#ffb35c'; ctx.shadowBlur=24;
  ctx.beginPath(); ctx.arc(1064,150,74,0,7); ctx.stroke(); ctx.shadowBlur=0;
  text('HALO RING',1064,58,15,'#ffe9bb','center',true);
  const bx=G.bank,by=G.pitch; G.bank=0.18; G.pitch=0.1; drawPlane(t,1064,168,0.62); G.bank=bx; G.pitch=by; G.dist=saveDist;
  panel(56,44,760,196);
  text('AURORA RELAY',84,112,58,'#ffffff','left',true);
  text('24 Routes · 72 Rings · 8 Skies · 5 Aircraft · 24 Refits · 28 Feats · 4 Static Fronts',84,146,18,'#5ff2c0','left',true);
  text('The polar night has put the northern villages out. You are the lantern courier:',84,178,17,'#d8e9fa');
  text('thread halo rings to charge your light-seed, ride the aurora currents,',84,202,17,'#d8e9fa');
  text('dodge static clouds — then light every window in the village below.',84,226,17,'#d8e9fa');
  // aircraft cards
  text('CHOOSE YOUR AIRCRAFT',56,278,15,'#ffd98a','left',true);
  AIRCRAFT.forEach((p,i)=>{ const x=56+i*238,y=292,w=224,h=118;
    rr(x,y,w,h,12); ctx.fillStyle=i===G.planeIdx?'rgba(32,70,80,0.95)':'rgba(10,24,44,0.88)'; ctx.fill();
    ctx.strokeStyle=i===G.planeIdx?'#ffd98a':'rgba(140,180,220,0.5)'; ctx.lineWidth=i===G.planeIdx?2.5:1.2; ctx.stroke();
    ctx.fillStyle=p.color; ctx.beginPath(); ctx.ellipse(x+w/2,y+30,44,11,0,0,7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x+w/2,y+30,11,20,0,0,7); ctx.fillStyle='#eef4fa'; ctx.fill();
    text(p.name,x+w/2,y+66,17,'#fff','center',true);
    text(p.desc,x+w/2,y+86,12.5,'#bfe3ff','center');
    text(`SPD ${p.speed} · CLIMB ${p.climb} · HULL ${p.hull}`,x+w/2,y+106,12,'#8fb6d8','center');
    buttons.push({x,y,w,h,fn:()=>{ G.planeIdx=i; tone(520,0.12); }});
  });
  button(56,438,380,64,'▶  CAMPAIGN — 24 ROUTES',()=>{ audio(); toBriefing(); },{primary:true,size:21});
  button(456,438,380,64,'⏱  TIME TRIAL — 72 RINGS',()=>startFlight('trial',0),{size:21});
  button(856,438,368,64,'✦  FREE FLIGHT',()=>startFlight('free',0),{size:21});
  panel(56,524,1168,128);
  text('HOW TO FLY',84,556,16,'#ffd98a','left',true);
  text('←→ / A D bank      ↑↓ / W S climb & dive      SHIFT boost      SPACE brake      C cockpit / chase camera      P pause      Mouse steers too',84,586,17,'#eaf4ff');
  text('Fly through the gold halo rings to charge the light-seed. Green aurora ribbons = currents: boost, lift and score. Grey STATIC clouds scramble your radio, break your combo and spark the hull.',84,616,15.5,'#bfe3ff');
  text(`Season: ${season.unlocked}/24 routes open · ${season.refitIds.length} refits fitted · ${season.featIds.length}/28 feats · best played on desktop with a keyboard`,84,642,15,'#8fb6d8');
}
function drawBriefing(t){
  const route=ROUTES[G.routeIdx], biome=BIOMES[route.biome];
  drawSky(biome,t); drawGround(biome);
  panel(120,52,1040,560);
  text(route.title.toUpperCase(),160,116,36,'#fff','left',true);
  text(`${biome.name} · ${route.rings} halo rings · par ${route.par}s · keeper ${route.keeper} · aircraft ${AIRCRAFT[G.planeIdx].name}`,160,150,18,'#5ff2c0');
  // wrap briefing
  const words=route.briefing.split(' '); let line='',ly=196;
  ctx.font='18px Georgia,serif';
  for(const w of words){ if(ctx.measureText(line+w).width>940){ text(line,160,ly,18,'#eaf4ff'); ly+=28; line=''; } line+=w+' '; }
  text(line,160,ly,18,'#eaf4ff'); ly+=44;
  for(const r of route.radio){ text('📻 '+r,160,ly,16,'#ffe9bb'); ly+=30; }
  ly+=14;
  text('★☆☆ light the village   ★★☆ 60% of rings   ★★★ 90% of rings inside par',160,ly,17,'#ffd98a'); ly+=34;
  text(`Refits fitted: ${season.refitIds.length} · Feats: ${season.featIds.length}/28 · Route ${G.routeIdx+1} of 24${route.front?' · ⚡ STATIC FRONT — expect dense static clouds and crosswind':''}`,160,ly,16,'#bfe3ff');
  // route dots
  for(let i=0;i<24;i++){ const x=196+i*38,y=548; ctx.beginPath(); ctx.arc(x,y,i===G.routeIdx?13:9,0,7);
    ctx.fillStyle=i<G.routeIdx||season.stars[i]?'#ffd98a':i<season.unlocked?'#5ff2c0':'rgba(255,255,255,0.22)'; ctx.fill();
    text(String(i+1),x,y+4,11,'#0a1626','center',true);
    if(i<season.unlocked) buttons.push({x:x-15,y:y-15,w:30,h:30,fn:()=>{ G.routeIdx=i; }});
  }
  button(330,632,300,58,'← TITLE',()=>{ G.screen='title'; });
  button(660,632,320,58,'✈ TAKE OFF',()=>startFlight('campaign',G.routeIdx),{primary:true,size:22});
}
function drawVillage(t,litFrac){
  // settlement scene: houses whose windows light up
  const biome=BIOMES[G.biomeIdx]; drawSky(biome,t,H*0.5);
  ctx.fillStyle=biome.ground; ctx.fillRect(0,H*0.5,W,H*0.5);
  ctx.fillStyle=biome.near; ctx.beginPath(); ctx.moveTo(0,H*0.5);
  for(let x=0;x<=W;x+=40) ctx.lineTo(x,H*0.5-26*Math.abs(Math.sin(x*0.01))); ctx.lineTo(W,H*0.5); ctx.closePath(); ctx.fill();
  const total=24, lit=Math.round(total*litFrac);
  for(let i=0;i<total;i++){
    const col=i%8,row=Math.floor(i/8);
    const x=150+col*128+(row%2)*44+((i*53)%25-12), y=430+row*86+((i*37)%17-8), s=(1-row*0.14)*(0.92+((i*29)%10)/60);
    ctx.save(); ctx.translate(x,y); ctx.scale(s,s);
    ctx.fillStyle='#2c2118'; ctx.fillRect(-38,-34,76,52);
    ctx.fillStyle='#4a3423'; ctx.beginPath(); ctx.moveTo(-46,-34); ctx.lineTo(0,-64); ctx.lineTo(46,-34); ctx.closePath(); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.moveTo(-46,-34); ctx.lineTo(0,-64); ctx.lineTo(46,-34); ctx.lineTo(34,-34); ctx.lineTo(0,-56); ctx.lineTo(-34,-34); ctx.closePath(); ctx.fill();
    const on=i<lit;
    ctx.fillStyle=on?'#ffd98a':'#1a2432'; if(on){ ctx.shadowColor='#ffb35c'; ctx.shadowBlur=16; }
    ctx.fillRect(-24,-22,16,18); ctx.fillRect(8,-22,16,18); ctx.shadowBlur=0;
    ctx.fillStyle='#1c1410'; ctx.fillRect(-6,-16,13,34);
    ctx.restore();
  }
  // constellation joining overhead
  ctx.strokeStyle='rgba(180,230,255,0.65)'; ctx.lineWidth=1.5; ctx.beginPath();
  const pts=[[240,120],[380,80],[540,130],[700,70],[880,120],[1030,76]];
  pts.forEach(([x,y],i)=>{ i===0?ctx.moveTo(x,y):ctx.lineTo(x,y); }); ctx.stroke();
  ctx.fillStyle='#fff'; for(const [x,y] of pts){ ctx.beginPath(); ctx.arc(x,y,3.4,0,7); ctx.fill(); }
}
function drawSettlement(t){
  const r=G.result; if(!r){ G.screen='title'; return; }
  const frac=clamp(G.settleT/2.2,0,1)*(r.lamps/24);
  drawVillage(t,frac);
  panel(340,36,600,196);
  text(`${r.village.toUpperCase()} IS LIT ✦`,W/2,92,34,'#fff','center',true);
  text(`${'★'.repeat(r.stars)}${'☆'.repeat(3-r.stars)}   Rings ${r.ringsHit}/${r.total}   Seed charge ${r.charge}%   Time ${r.time.toFixed(1)}s`,W/2,130,19,'#ffd98a','center',true);
  text(`Score ${Math.round(r.score)}  (village bonus +${r.bonus})   Lamps lit ${Math.round(24*frac)}/24`,W/2,162,18,'#eaf4ff','center');
  text(G.mode==='campaign'?'The keeper rings the chapel bell. Choose a refit for the next route.':'The lantern comes home under the aurora.',W/2,194,16,'#bfe3ff','center');
  if(G.mode==='campaign'&&G.routeIdx<23) button(440,640,400,58,'🔧 CHOOSE A REFIT →',offerRefits,{primary:true,size:20});
  else if(G.mode==='campaign') button(440,640,400,58,'🏆 SEASON COMPLETE — TITLE',()=>{ G.screen='title'; },{primary:true,size:19});
  else { button(300,640,320,58,'↻ FLY AGAIN',()=>startFlight(G.mode,0),{primary:true});
         button(660,640,320,58,'← TITLE',()=>{ G.screen='title'; }); }
}
function drawRefit(t){
  drawSky(BIOMES[5],t); drawGround(BIOMES[5]);
  panel(140,70,1000,150);
  text('HANGAR REFIT — PICK 1 OF 3',W/2,132,34,'#fff','center',true);
  text(`They stack for the whole season. Fitted so far: ${season.refitIds.length} · Next: ${ROUTES[Math.min(23,G.routeIdx+1)].title}`,W/2,172,18,'#bfe3ff','center');
  G.refitChoices.forEach((ri,i)=>{ const r=REFITS[ri],x=170+i*330,y=268,w=300,h=250;
    rr(x,y,w,h,16); ctx.fillStyle='rgba(10,28,48,0.94)'; ctx.fill(); ctx.strokeStyle='#ffd98a'; ctx.lineWidth=2; ctx.stroke();
    text(['🔧','✦','⚙'][i],x+w/2,y+72,44,'#ffd98a','center');
    text(r.name,x+w/2,y+128,23,'#fff','center',true);
    const words=r.desc.split(' '); let line='',ly=y+164; ctx.font='16px Georgia,serif';
    for(const wd of words){ if(ctx.measureText(line+wd).width>250){ text(line,x+w/2,ly,16,'#bfe3ff','center'); ly+=24; line=''; } line+=wd+' '; }
    text(line,x+w/2,ly,16,'#bfe3ff','center');
    button(x+40,y+h-64,w-80,46,'FIT IT',()=>{ season.refitIds.push(r.id); save();
      if(season.refitIds.length>=6) awardFeat('feat21'); if(season.refitIds.length>=12) awardFeat('feat22');
      G.routeIdx=Math.min(23,G.routeIdx+1); G.screen='briefing'; tone(740,0.2); },{primary:true});
  });
}
function drawCrashed(t){
  const biome=BIOMES[G.biomeIdx]; drawSky(biome,t); drawGround(biome);
  panel(290,190,700,300);
  text('LANTERN DOWN',W/2,262,42,'#ff9a8a','center',true);
  text(G.crashReason,W/2,306,18,'#eaf4ff','center');
  text(`Rings ${G.ringsHit}/${G.rings.length} · Score ${Math.round(G.score)} · Seed charge ${Math.round(G.charge)}%`,W/2,344,18,'#ffd98a','center');
  text('The village keeps a candle in the window for you. Try again.',W/2,380,16,'#bfe3ff','center');
  button(380,414,240,56,'↻ RETRY ROUTE',()=>startFlight(G.mode,G.routeIdx),{primary:true});
  button(660,414,240,56,'← TITLE',()=>{ G.screen='title'; });
}
function draw(t){
  buttons.length=0;
  if(G.screen==='title') drawTitle(t);
  else if(G.screen==='briefing') drawBriefing(t);
  else if(G.screen==='settlement') drawSettlement(t);
  else if(G.screen==='refit') drawRefit(t);
  else if(G.screen==='crashed') drawCrashed(t);
  else { const biome=BIOMES[G.biomeIdx]; drawSky(biome,t); drawGround(biome);
    drawCurrentsAndRings(t);
    if(G.camera==='cockpit') drawCockpit(t); else drawPlane(t);
    drawHUD(t);
    if(G.interference>0){ ctx.fillStyle=`rgba(255,255,255,${0.05+Math.random()*0.06})`;
      for(let i=0;i<26;i++) ctx.fillRect(Math.random()*W,Math.random()*H,Math.random()*90,2); }
  }
}
// input: clicks + mouse steering, canvas scaled to fit
function fit(){ const s=Math.min(innerWidth/W,innerHeight/H); cv.style.width=(W*s)+'px'; cv.style.height=(H*s)+'px'; }
addEventListener('resize',fit); fit();
function toGame(e){ const r=cv.getBoundingClientRect(); return { x:(e.clientX-r.left)*W/r.width, y:(e.clientY-r.top)*H/r.height }; }
cv.addEventListener('pointermove',e=>{ const p=toGame(e); G.mouseX=p.x; G.mouseY=p.y; });
cv.addEventListener('pointerleave',()=>{ G.mouseX=null; G.mouseY=null; });
cv.addEventListener('pointerdown',e=>{ audio(); const p=toGame(e);
  for(let i=buttons.length-1;i>=0;i--){ const b=buttons[i];
    if(p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h){ b.fn(); break; } } });

// shot staging for screenshots
const shot=params.get('shot');
if(shot==='play'||shot==='cockpit'){ startFlight('campaign',2);
  const ring=G.rings[1]; G.dist=ring.dist-980; G.x=ring.x-0.12; G.alt=ring.alt-60; G.ringIdx=1; G.ringsHit=1;
  G.charge=42; G.combo=3; G.score=640; G.radio=ROUTES[2].radio[0]; G.radioT=99;
  if(shot==='cockpit'){ G.camera='cockpit'; awardFeat('feat17'); }
}
else if(shot==='end'){ G.routeIdx=2; G.biomeIdx=ROUTES[2].biome; G.ringsHit=7; G.charge=96; G.time=48.2; G.score=2140; G.combo=6;
  G.rings=Array.from({length:8},()=>({})); finishFlight(); G.settleT=3; }

let last=performance.now();
function frame(now){ const dt=Math.min(0.05,(now-last)/1000); last=now;
  step(dt); draw(now/1000); requestAnimationFrame(frame); }
requestAnimationFrame(frame);
window.__game={ G, season, ROUTES, AIRCRAFT, REFITS, FEATS, BIOMES, startFlight, setKeys, mods };
