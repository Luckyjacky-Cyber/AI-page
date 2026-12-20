(() => {
  'use strict';
  const canvas = document.getElementById('gate-field');
  const ctx = canvas.getContext('2d');
  const control = document.getElementById('gate-switch');
  const section = document.getElementById('explore');
  const body = document.body;
  const destination = document.querySelector('[data-scene="1"] img');
  const hero = document.querySelector('.gate-stage img');
  if (!ctx || !control || !destination || !hero) return;

  // Geometry lives in the source art's coordinate space. The two rims have
  // different centers, foreshortening and tilt. Sample the inner lip every 10°.
  const TAU = Math.PI * 2;
  const inner = [
    [1211,151],[1231,175],[1244,204],[1249,240],[1245,281],[1235,324],
    [1219,369],[1198,414],[1170,459],[1140,503],[1105,544],[1067,580],
    [1027,612],[985,637],[945,655],[906,666],[872,666],[842,659],
    [817,644],[800,622],[788,593],[783,557],[782,520],[788,477],
    [803,431],[824,385],[851,339],[885,296],[921,256],[961,222],
    [1001,191],[1041,169],[1081,153],[1118,143],[1152,139],[1184,142]
  ];
  const cx=1015, cy=402;
  const wrap = n => n-Math.floor(n);
  const clamp = v => Math.max(0,Math.min(1,v));
  const smooth = v => (v=clamp(v),v*v*(3-2*v));
  const mix = (a,b,t) => a+(b-a)*t;
  function edge(t) {
    const f=wrap(t)*inner.length, i=Math.floor(f), s=f-i;
    const get=k=>inner[(i+k+inner.length)%inner.length];
    const a=get(-1),b=get(0),c=get(1),d=get(2);
    return b.map((v,j)=>v+.5*s*((c[j]-a[j])+s*((2*a[j]-5*v+4*c[j]-d[j])+s*(3*(v-c[j])+d[j]-a[j]))));
  }
  const count=720;
  const perimeter=Array.from({length:count},(_,i)=>{
    const [x,y]=edge(i/count);
    const theta=i/count*TAU-.039;
    const u=435*Math.cos(theta), v=247*Math.sin(theta);
    return {x,y,dx:1030+u*.657+v*.754-x,dy:395-u*.754+v*.657-y};
  });
  function point(turn,track=0,scale=1){
    const f=wrap(turn)*count, k=Math.floor(f), q=f-k;
    const a=perimeter[k], b=perimeter[(k+1)%count];
    const x=mix(a.x,b.x,q)+track*mix(a.dx,b.dx,q);
    const y=mix(a.y,b.y,q)+track*mix(a.dy,b.dy,q);
    return [cx+(x-cx)*scale, cy+(y-cy)*scale];
  }
  function segment(track,start,len,scale=1){
    const path=new Path2D();
    const n=Math.max(2,Math.ceil(Math.abs(len)*240));
    for(let k=0;k<=n;k++){
      const [x,y]=point(start+len*k/n,track,scale);
      if(k)path.lineTo(x,y);else path.moveTo(x,y);
    }
    if(Math.abs(len)===1)path.closePath();
    return path;
  }
  const aperture=segment(0,0,1);
  const rim=segment(.06,0,1);
  const outerRail=segment(.86,0,1);
  const blue='108,212,255', ice='199,245,255', violet='167,149,255';
  const rgba=(c,a)=>'rgba('+c+','+clamp(a)+')';
  const stroke=(path,width,col,opacity)=>{
    ctx.strokeStyle=rgba(col,opacity);
    ctx.lineWidth=width;ctx.stroke(path);
  };
  function sprite(rgb){
    const tile=document.createElement('canvas');
    tile.width=tile.height=128;
    const brush=tile.getContext('2d');
    const glow=brush.createRadialGradient(64,64,0,64,64,64);
    [[0,1],[.08,.83],[.22,.48],[.46,.18],[.72,.055],[1,0]].forEach(([r,a])=>glow.addColorStop(r,rgba(rgb,a)));
    brush.fillStyle=glow;brush.fillRect(0,0,128,128);
    return tile;
  }
  const cold=sprite(blue), core=sprite(ice), purple=sprite(violet), warm=sprite('255,211,143');
  function light(x,y,r,power,s=cold,h=r){
    ctx.globalAlpha=clamp(power);ctx.drawImage(s,x-r,y-h,r*2,h*2);ctx.globalAlpha=1;
  }
  function flare(x,y,size,amount,tone=cold){
    light(x,y,65*size,amount*.6,tone);
    light(x,y,18*size,amount,tone);
    light(x,y,114*size,amount*.58,core,1.9*size);
    light(x,y,5.2*size,amount,core);
  }
  // An immutable light pass keeps the joint pattern still while pulses travel.
  const hardware=document.createElement('canvas');
  hardware.width=800; hardware.height=830;
  const lum=hardware.getContext('2d');
  lum.translate(-630,5);
  for(let i=0;i<144;i++){
    const a=i/144;
    lum.strokeStyle=rgba(blue,i%6===0 ? .7 : .23);
    lum.lineWidth=i%6===0?1.8:1;
    lum.stroke(segment(.13,a,.0038));
    if(i%6===0){
      const [x,y]=point(a,.58),[u,v]=point(a,.64);
      lum.beginPath();lum.moveTo(x,y);lum.lineTo(u,v);lum.stroke();
    }
  }
  const dust=Array.from({length:155},(_,i)=>({
    phase:wrap(i*.754877666),angle:wrap(i*.618033989),
    speed:.026+.047*wrap(i*.314159),size:.36+1.12*wrap(i*.45679)
  }));
  const beacons=[.018,.153,.253,.33,.44,.572,.674,.776,.878,.956];
  let time=0, progress=0, target=false, hovered=false, proximity=0;
  let cursor=0, bearing=0, current=0, last=0, frame=0, visible=false;
  let sceneReady=destination.complete && destination.naturalWidth>0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const paused=()=>body.classList.contains('motion-paused')||reduced.matches;
  const active=()=>body.dataset.chapter==='0';

  // The communications officer's log 073: three short pulses, one long, every 17 s.
  function signal(t){
    const phase=(t+15)%17;
    const beat=phase<2.4 ? (phase%.8)/.57 : (phase-2.4)/1.64;
    return beat<1 ? Math.sin(beat*Math.PI)**2 : 0;
  }

  // A tapered band of light follows the rail in either direction.
  function runner(turn,track,length,strength,colour=blue){
    const tail=point(turn-length,track), head=point(turn,track);
    const band=segment(track,turn-length,length);
    const grad=ctx.createLinearGradient(...tail,...head);
    grad.addColorStop(0,rgba(colour,0));
    grad.addColorStop(.55,rgba(colour,.35));
    grad.addColorStop(.9,rgba(colour,.95));
    grad.addColorStop(1,rgba(ice,1));
    ctx.strokeStyle=grad;
    for(const [width,alpha] of [[16,.07],[6,.22],[1.8,.86]]){
      ctx.lineWidth=width;
      ctx.globalAlpha=clamp(strength*alpha);
      ctx.stroke(band);
    }
    ctx.globalAlpha=1;
    flare(...head,.45+.47*strength,strength,colour===violet?purple:cold);
  }

  // Phase differences between the waves make the surface near the lip ripple.
  function wave(radius,amplitude,phase){
    const path=new Path2D();
    for(let i=0;i<=180;i++){
      const a=i/180*TAU;
      const wobble=.48*Math.sin(a*5+phase)+.32*Math.cos(a*9-phase*1.3)
        +.2*Math.sin(a*19+phase*1.6);
      const [x,y]=point(i/180,0,radius+amplitude*wobble);
      if(i)path.lineTo(x,y);else path.moveTo(x,y);
    }
    path.closePath();
    return path;
  }

  function horizon(open,surge){
    ctx.save();
    ctx.clip(aperture);
    const reach=smooth((progress-.12)/.84);
    if(reach>0){
      const front=reach<1?wave(reach,.036*Math.sin(reach*Math.PI),time*2):aperture;
      ctx.save();
      ctx.clip(front);
      // Give the destination a little motion independent of the foreground.
      const x=762+Math.sin(time*.15)*6, y=117+Math.cos(time*.11)*5;
      if(sceneReady){
        ctx.globalAlpha=.95;
        ctx.drawImage(destination,778,0,758,865,x,y,502,573);
        ctx.globalAlpha=1;
        ctx.globalCompositeOperation='lighter';
        flare(x+375,y+247,1,.72+.16*Math.sin(time*1.5),purple);
      }else{
        light(cx,cy,320,.9,purple);
      }
      ctx.restore();
      ctx.globalCompositeOperation='lighter';
      stroke(front,19,violet,.26*surge);
      stroke(front,7,blue,.45*surge);
      stroke(front,2.4,ice,.95*surge);
    }
    ctx.globalCompositeOperation='lighter';
    const energy=.65+.15*Math.sin(time*1.7)+.27*proximity+.62*surge+.25*open;
    // A soft grazing light sits just inside the illuminated rim.
    ctx.save();
    ctx.translate(cx,cy); ctx.rotate(-.893); ctx.scale(313,167);
    const haze=ctx.createRadialGradient(0,0,.45,0,0,1.06);
    haze.addColorStop(0,rgba(blue,0));
    haze.addColorStop(.63,rgba(open>.5?violet:blue,energy*.07));
    haze.addColorStop(.90,rgba(blue,energy*.31));
    haze.addColorStop(1,rgba(ice,energy*.62));
    ctx.fillStyle=haze; ctx.fillRect(-1.2,-1.2,2.4,2.4);
    ctx.restore();
    for(let i=0;i<3;i++){
      const thread=wave(.969-.017*i,.031+.01*i,time*(1.6+.23*i)+i*2);
      stroke(thread,5,blue,energy*.048);
      stroke(thread,1.12,i===2?violet:ice,energy*(.43-i*.095));
    }
    for(let i=0;i<2;i++){
      const t=wrap(time*.165+i*.5);
      const opacity=Math.sin(t*Math.PI)**2*energy;
      const ripple=wave(.4+.58*t,.016,time*1.2+t*4);
      stroke(ripple,8,blue,.039*opacity);
      stroke(ripple,1.3,blue,.27*opacity);
    }
    for(const star of dust){
      const z=wrap(star.phase+current*star.speed);
      const r=.055+.97*z**1.55;
      const a=star.angle+z*.13+current*.008;
      const [x,y]=point(a,0,r);
      const brightness=Math.sin(z*Math.PI)*(.32+star.size*.48);
      const size=star.size*(.4+.7*z);
      if(surge>.01||open>.01){
        const trail=(.55*open+surge*5)*star.size*z;
        ctx.strokeStyle=rgba(ice,brightness*.65);ctx.lineWidth=size*.85;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-(x-cx)*trail*.019,y-(y-cy)*trail*.019);ctx.stroke();
      }
      if(star.size>1.06)light(x,y,5*size,brightness*.52);
      ctx.fillStyle=rgba(ice,brightness);
      ctx.beginPath();ctx.arc(x,y,size,0,TAU);ctx.fill();
    }
    light(cx,cy,142,.08+.17*proximity+.55*surge,open>.5?purple:cold);
    if(surge>0)flare(cx,cy,.5+1.9*surge,.85*surge,core);
    ctx.restore();
  }

  function paint(){
    const open=smooth(progress), surge=4*open*(1-open);
    const power=.62+.13*Math.sin(time*1.6)+.19*proximity+.36*surge+.21*open;
    ctx.clearRect(500,0,1036,900);
    ctx.save();
    ctx.lineCap='round';
    horizon(open,surge);
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=clamp(power+.2);
    ctx.drawImage(hardware,630,-5);
    ctx.globalAlpha=1;
    stroke(aperture,27,blue,.075*power);
    stroke(aperture,10,blue,.17*power);
    stroke(aperture,3.7,blue,.34*power);
    stroke(aperture,1.6,ice,.83*power);
    stroke(rim,1,blue,.45*power);
    const reply=signal(time)*(1-.72*surge);
    for(const a of beacons){
      const pulse=.5+.5*Math.cos((a-current*.067)*TAU*3);
      const [x,y]=point(a,.18);
      light(x,y,17,power*(.32+.6*pulse));
      light(x,y,3.8,power*(.55+.45*pulse),core);
      const [u,v]=point(a,.79);
      light(u,v,9,.5+.21*pulse,warm);
      light(u,v,2.5,.87,core);
      if(reply>0){
        light(u,v,32,.65*reply,warm);
        light(u,v,7,reply,core);
        light(u,v,43,.52*reply,warm,1.6);
      }
    }
    for(let i=0;i<3;i++){
      runner(current*.067+.043+i/3,.06,.116,1+.23*surge);
      runner(.091-current*.043+i/3,.86,-.078,.63+.34*open,i===0?violet:blue);
    }
    if(open>0)runner(.426-current*.101,.012,-.21,open,violet);
    if(proximity>.01){
      const [x,y]=point(cursor,.025);
      light(x,y,113,proximity*.44);
      flare(x,y,.95,proximity*.88);
    }
    if(surge>0){
      const front=segment(1.3*open,0,1);
      stroke(front,9,blue,.16*surge);
      stroke(front,1.6,ice,.57*surge);
    }
    ctx.restore();
  }

  const firstTab=document.getElementById('chapter-tab-0');
  const label=control.querySelector('strong'), status=control.querySelector('small');
  function updateLabel(){
    control.dataset.open=String(target);
    label.textContent=target?'关闭星门':'启动星门';
    status.textContent=target?'AE—02 / 静默航域':'AE—01 / 轨道之门';
  }
  function loop(now){
    frame=requestAnimationFrame(loop);
    const dt=last?Math.min(.08,(now-last)*.001):0;
    // Limit steady-state rendering. Allow extra frames for the opening wave.
    if(last && dt<(progress===Number(target) ? .031 : .015))return;
    last=now;
    progress=clamp(progress+dt*(target ? .51 : -.74));
    cursor=wrap(cursor+(wrap(bearing-cursor+.5)-.5)*(1-Math.exp(-dt*12)));
    proximity=mix(proximity,Number(hovered),1-Math.exp(-dt*7));
    time+=dt;
    current+=dt*(1+3.5*Math.sin(Math.PI*progress)+.58*progress+.55*proximity);
    paint();
  }
  function hover(on){
    if(on===hovered)return;
    hovered=on;
    section.classList.toggle('gate-hover',on);
  }
  function sync(){
    const first=firstTab.getAttribute('aria-selected')==='true';
    const ready=hero.complete && hero.naturalWidth>0;
    control.hidden=!first||!ready;
    const show=active() && ready && !document.hidden;
    if(!active()){
      hover(false);
      if(target||progress){target=false;progress=0;updateLabel();}
      proximity=0;
    }
    if(show && (!visible || (paused() && progress!==Number(target)))){
      if(paused())progress=Number(target);
      paint();
    }
    visible=show;
    const running=show && !paused();
    if(running && !frame){last=0;frame=requestAnimationFrame(loop);}
    if(!running && frame){cancelAnimationFrame(frame);frame=0;}
  }
  function toggle(){
    if(!active()||control.hidden)return;
    target=!target;
    updateLabel();
    if(paused()){progress=Number(target);paint();}
  }
  // Undo the cover crop and the shared camera transform before hit testing.
  function hit(e){
    if(!visible || e.target.closest('a,button,.chapter-copy h1,.chapter-copy p,.exploration-bottom,.scene-top'))return false;
    const rect=canvas.getBoundingClientRect();
    const scale=Math.max(rect.width/canvas.width,rect.height/canvas.height);
    if(!scale)return false;
    const [px,py]=getComputedStyle(canvas).objectPosition.split(' ').map(n=>parseFloat(n)/100);
    const x=(e.clientX-rect.left-(rect.width-scale*canvas.width)*px)/scale;
    const y=(e.clientY-rect.top-(rect.height-scale*canvas.height)*py)/scale;
    if(!ctx.isPointInPath(outerRail,x,y))return false;
    const u=(x-cx)*.627-(y-cy)*.779, v=(x-cx)*.779+(y-cy)*.627;
    if(u*u+v*v>1600)bearing=Math.atan2(v/167,u/313)/TAU;
    if(proximity<.01)cursor=bearing;
    return true;
  }
  section.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch'||!active())return;
    if(control.contains(e.target)){bearing=.35;hover(true);}
    else hover(hit(e));
  },{passive:true});
  section.addEventListener('pointerleave',()=>hover(false));
  section.addEventListener('click',e=>{
    if(!e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
       !window.getSelection()?.toString() && hit(e))toggle();
  });
  control.addEventListener('click',toggle);
  hero.addEventListener('load',sync);
  destination.addEventListener('load',()=>{
    sceneReady=destination.naturalWidth>0;
    if(visible && progress>0)paint();
  });
  new MutationObserver(sync).observe(body,{attributes:true,attributeFilter:['data-chapter','class']});
  new MutationObserver(sync).observe(firstTab,{attributes:true,attributeFilter:['aria-selected']});
  reduced.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  sync();
})();

