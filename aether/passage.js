(() => {
  'use strict';
  const $ = q => document.querySelector(q);
  const dial=$('#gate-switch'), launch=$('#cross-gate'), body=document.body;
  const dialog=$('#passage'), exit=$('#skip-passage'), status=$('#passage-status');
  const layer=$('#gate-field'), gate=$('.gate-stage img'), output=dialog.querySelector('canvas');
  const ctx=output.getContext('2d'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const paused=()=>reduced.matches || body.classList.contains('motion-paused');
  const duration=6.35, TAU=Math.PI*2;
  const unit=x=>Math.min(1,Math.max(0,x));
  function smooth(x,a=0,b=1){
    const u=unit((x-a)/(b-a));
    return u*u*(3-2*u);
  }
  const mix=(x,y,t)=>x+(y-x)*t;
  let w,h,size,cx,cy,scale,frame=0,last=null,elapsed=0,running=false,arrived=false;
  function sync(){
    launch.hidden=dial.hidden || dial.dataset.open!=='true' || body.dataset.chapter!=='0';
    if(running && paused())finish();
  }
  new MutationObserver(sync).observe(dial,{attributes:true,attributeFilter:['hidden','data-open']});
  new MutationObserver(sync).observe(body,{attributes:true,attributeFilter:['data-chapter','class']});
  function resize(){
    if(!running)return;
    w=output.clientWidth;h=output.clientHeight;size=Math.hypot(w,h)*.5;
    const px=Math.min(devicePixelRatio||1,1.65,1850/Math.max(w,h));
    output.width=Math.max(1,Math.round(w*px));output.height=Math.max(1,Math.round(h*px));
    ctx.setTransform(output.width/w,0,0,output.height/h,0,0);
    // Undo object-fit: cover, including both the portrait crop and the scene's parallax.
    const r=layer.getBoundingClientRect();
    const [u,v]=getComputedStyle(layer).objectPosition.split(' ').map(p=>parseFloat(p)/100);
    scale=Math.max(r.width/layer.width,r.height/layer.height);
    cx=r.left+(r.width-layer.width*scale)*u+1015*scale;
    cy=r.top+(r.height-layer.height*scale)*v+402*scale;
  }
  function glow(x,y,rx,ry,light,opacity){
    if(opacity<.002)return;
    ctx.save();
    ctx.translate(x,y);ctx.scale(rx,ry);
    ctx.globalAlpha=unit(opacity);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,light);g.addColorStop(.24,light+'76');g.addColorStop(.53,light+'23');g.addColorStop(1,light+'00');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  // Each particle has a fixed point in a cylindrical volume. Project the current
  // and previous depth to obtain an exposure trail without stretching a still.
  const stars=Array.from({length:1240},(_,i)=>{
    const a=Math.random()*TAU,r=.04+Math.random()**1.37*.94;
    return {x:Math.cos(a)*r,y:Math.sin(a)*r,z:Math.random()*4.6,
      width:.37+Math.random()**3*1.64,band:i%12,lum:.25+Math.random()*.75};
  });
  const hues=['#97cdde','#f0fdff','#b8d7ea','#a3b4d9'];
  function dust(x,y,distance,speed,intensity,exitSide=false){
    if(intensity<.002)return;
    ctx.save();ctx.translate(x,y);ctx.lineCap='round';
    for(const p of stars){
      const depth=4.72-(p.z+distance)%4.6;
      const k=size/depth;
      const dx=p.x*k,dy=p.y*k;
      if(Math.abs(dx)>w*.85 || Math.abs(dy)>h*.85)continue;
      const f=1/(1+speed*(.11+.011*p.band)/depth);
      const power=intensity*p.lum*smooth(depth,4.72,3.65)*Math.min(1,1.28/depth);
      if(power<.028)continue;
      ctx.strokeStyle=hues[exitSide&&p.band%3===0?3:p.band%3];
      ctx.lineWidth=p.width*Math.min(1.7,.48+.74/depth);
      ctx.globalAlpha=power;
      ctx.beginPath();ctx.moveTo(dx*f,dy*f);ctx.lineTo(dx,dy);ctx.stroke();
      if(p.width>1.63&&depth<1.5){
        ctx.lineWidth*=3.5;ctx.globalAlpha=power*.12;ctx.stroke();
      }
    }
    ctx.restore();
  }
  const polar=Array.from({length:161},(_,k)=>{
    const a=k*TAU/160;
    return [Math.cos(a),Math.sin(a),a];
  });
  function wave(t,r,energy,depth){
    if(energy<.004)return;
    ctx.beginPath();
    for(const [u,v,theta] of polar){
      const b=1+.042*Math.sin(3*theta+t*1.83+depth)+.033*Math.cos(theta*5-depth*.43)
          +.022*Math.sin(theta*8+t*2.8)+.007*Math.cos(theta*17-depth);
      ctx.lineTo(u*r*b,v*r*b);
    }
    ctx.closePath();
    ctx.globalAlpha=.09*energy;ctx.lineWidth=15;ctx.strokeStyle='#87c7de';ctx.stroke();
    ctx.globalAlpha=.22*energy;ctx.lineWidth=3;ctx.strokeStyle='#8abddb';ctx.stroke();
    ctx.globalAlpha=.69*energy;ctx.lineWidth=.9;ctx.strokeStyle='#e1f6ff';ctx.stroke();
  }
  // The membrane opens into a curved corridor. Near and far sections have
  // different perspective, eccentricity and offsets as the flight axis turns.
  function tunnel(t,x,y,advance,energy){
    if(energy<.001)return;
    ctx.save();
    ctx.translate(x,y);ctx.rotate(-.893+.18*smooth(t,1.55,4));
    ctx.scale(1,mix(.534,.98,smooth(t,1.62,3.2)));
    for(let i=0;i<27;i++){
      const d=1-(i/27+advance)%1;
      const r=size*.145/(d+.032);
      const e=energy*Math.pow(Math.sin(d*Math.PI),.69)*(.23+.36*Math.sin(9*d+t)**2);
      ctx.save();
      ctx.translate(r*Math.sin(d*3.4+t*.86)*.2,r*Math.cos(d*3.4+t)*.12);
      wave(t,r,e,10*d);
      ctx.restore();
    }
    // Threads follow the wall in world space. Draw them in depth order.
    for(let i=0;i<185;i++){
      const a=TAU*i/185;
      const s=.76+.22*Math.sin(i*421);
      ctx.beginPath();
      for(let j=0;j<=28;j++){
        const d=1-j/28;
        const r=size*.14/(d+.057), angle=a+.64*d+t*.21;
        const k=r*(s+.073*Math.cos(angle*6+d*7+t*3));
        ctx.lineTo(k*Math.cos(angle)+r*Math.sin(d*3.4+t*.86)*.2,
          k*Math.sin(angle)+r*Math.cos(d*3.4+t)*.12);
      }
      ctx.strokeStyle=hues[i%4];ctx.lineWidth=.6+Math.sin(i*41)**6*2;
      ctx.globalAlpha=energy*(.024+.093*Math.cos(a*10+advance*TAU)**4);ctx.stroke();
    }
    ctx.restore();
  }
  function arrive(){
    if(arrived)return;
    arrived=true;
    document.dispatchEvent(new CustomEvent('aether:arrival',{detail:1}));
  }
  function paint(t){
    const steer=smooth(t,.08,2.28);
    const x=mix(cx,w*.5,steer),y=mix(cy,h*.5,steer);
    const approach=smooth(t,.14,3.02);
    // Perspective camera approaching the gate plane, then crossing the lip.
    const focal=scale/(1-.91*approach);
    const speed=smooth(t,.52,2.87);
    const power=smooth(t,1.43,2.92);
    const white=smooth(t,3.18,3.71);
    const cut=smooth(t,3.72,3.96)*(1-smooth(t,4.85,5.72));
    const emerged=smooth(t,4.9,6.32);
    const cabin=1-smooth(t,0,.61)+smooth(t,5.48,duration);
    const message=t<1.45?'锁定航线':t<2.72?'穿越星门':t<4.9?'进入静默':'抵达静默航域';
    if(message!==status.textContent)status.textContent=message;
    if(t>=3.96)arrive();
    body.style.setProperty('--cabin',cabin);
    dialog.style.setProperty('--path',t/duration);
    dialog.style.setProperty('--blackout',cut);
    dialog.style.setProperty('--lost',smooth(t,3.87,4.05)*(1-smooth(t,4.62,4.93)));
    dialog.style.setProperty('--display',smooth(t,.29,.75)*(1-smooth(t,5.42,5.97))*(1-.58*cut));
    ctx.clearRect(0,0,w,h);
    if(!arrived){
      const iw=1536*focal,ih=1024*focal, left=x-1015*focal,top=y-402*focal;
      ctx.save();
      ctx.globalAlpha=smooth(t,.02,.47);
      ctx.fillStyle='#02070b';ctx.fillRect(0,0,w,h);
      ctx.drawImage(gate,left,top,iw,ih);
      ctx.drawImage(layer,left,top,iw,ih);
      ctx.fillStyle='rgba(3,12,17,'+(.08+power*.91)+')';ctx.fillRect(0,0,w,h);
      ctx.globalCompositeOperation='lighter';
      const veil=smooth(t,.8,1.86)*(1-smooth(t,2.13,2.95));
      if(veil>0){
        ctx.save();ctx.translate(x,y);ctx.rotate(-.893);ctx.scale(1,.534);
        const lip=313*focal;
        for(let n=0;n<5;n++)wave(t,lip*(.99-n*.043),veil*(1-n*.15),n*.95);
        ctx.restore();
      }
      const travel=t*t*t*.105;
      tunnel(t,x,y,travel*.24,power);
      dust(x,y,travel,1.52*speed,.95*smooth(t,.25,1.96));
      glow(x,y,size*.39,size*.39,'#8bc3d5',power*.67);
      glow(x,y,size*.62,size*.012,'#b0e5ff',power*.75);
      glow(x,y,size*.043,size*.043,'#e7f6ff',power);
      glow(x,y,size*1.6*white,size*1.6*white,'#cfeafa',white*.98);
      glow(x,y,size*2.9*white,size*.88*white,'#e0f4fa',white);
      ctx.restore();
    }else if(t>4.85){
      const u=unit((t-4.86)/1.48);
      const speedOut=(1-u)**3;
      ctx.save();ctx.globalCompositeOperation='lighter';
      const tx=w*(.51+u*.12),ty=h*.44;
      dust(tx,ty,7+1.47*(1-(1-u)**4),speedOut*1.3,(1-emerged)*.95,true);
      glow(tx,ty,w*.86,h*.75,'#a7aadd',.48*(1-emerged));
      glow(tx,ty,w*.5,h*.009,'#cfcaff',.65*(1-emerged));
      ctx.restore();
    }
  }
  function tick(now){
    if(!running||document.hidden)return;
    if(last!==null)elapsed+=Math.min(.12,Math.max(0,(now-last)*.001));
    last=now;
    if(elapsed>=duration || paused()){finish();return;}
    try{paint(elapsed);}catch{finish();return;}
    frame=requestAnimationFrame(tick);
  }
  function finish(){
    if(!running)return;
    running=false;
    cancelAnimationFrame(frame);
    arrive();
    if(dialog.open)dialog.close();
    output.width=output.height=1;
    body.classList.remove('in-transit');
    body.style.removeProperty('--cabin');
    if(!body.classList.contains('immersive'))$('#journey').focus({preventScroll:true});
    else $('#mode').focus({preventScroll:true});
    sync();
  }
  function start(){
    if(running || launch.hidden || dial.dataset.open!=='true')return;
    running=true;arrived=false;last=null;elapsed=0;
    if(paused()||!ctx||!dialog.showModal){finish();return;}
    try{
      body.classList.add('in-transit');
      dialog.showModal();
      resize();paint(0);
      frame=requestAnimationFrame(tick);
    }catch{finish();}
  }
  exit.addEventListener('click',finish);
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish();});
  dialog.addEventListener('close',()=>{if(!dialog.open)finish();});
  launch.addEventListener('click',start);
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{
    if(!running)return;
    cancelAnimationFrame(frame);last=null;
    if(!document.hidden)frame=requestAnimationFrame(tick);
  });
  reduced.addEventListener('change',sync);
  sync();
})();

