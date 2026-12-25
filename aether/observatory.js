/* AETHER • shipyard. All viewpoints use the same normalized vessel coordinates.
   +X is the exhaust direction. +Y is dorsal. The observer orbits the hull. */
(() => {
  'use strict';
  const $=s=>document.querySelector(s);
  const host=$('#observatory'), stage=$('#orbit-zone'), canvas=$('#starship');
  const play=$('#orbit-play'), mag=$('#orbit-mag'), guide=$('#orbit-guide');
  const parts=$('#orbit-parts'), shots=Array.from(host.querySelectorAll('[data-shot]'));
  const retry=$('#try-orbit'), banner=host.querySelector('.orbit-loading'), poster=$('#orbit-poster');
  const fleet=window.aetherFleet;
  const dialog=$('#hologram'),expand=$('#orbit-expand');
  const light=$('#orbit-light');
  let runtime=0,sideLit=true;
  host.classList.add('side-lit');
  light.onclick=()=>{
    sideLit=!sideLit;
    host.classList.toggle('side-lit',sideLit);
    light.setAttribute('aria-pressed',String(sideLit));
    light.title=sideLit?'切换船坞光':'切换冷侧光';
    light.setAttribute('aria-label',light.title);
    light.querySelector('span').textContent=sideLit?'冷侧光':'船坞光';
    schedule();
  };
  // [heading, elevation,magnification, focus X,Y,Z] in ship-local axes.
  const registry=[
    {file:'tide',primary:[-38,28],depth:23,
      tour:[[-33,18,2.95,-18,3.3,0],[-56,16,1.69,7.2,0,0],[-16,-16,3.3,1,0,0],[118,15,3.22,45.25,0,0]],
      hull:[[-50,-.6,.05,.05],[-29,0,4,2.6],[-16,1,4,4.4],[-15.6,8.9,.1,.12],[-9,0,3,2.7],[5,0,11.1,11.1],[9,0,11.1,11.1],[30,0,4.3,4.1],[49,0,4.13,3.84]]},
    {file:'sentinel',primary:[-42,22],depth:25,
      tour:[[-34,15,2.36,9,8,0],[112,10,2.04,45,2.2,0],[29,-23,2.57,15,-4,0],[-53,21,1.97,-32,0,0]],
      hull:[[-50,0,7,2.1],[-32,0,9.57,3.9],[-16,0,11.3,4.7],[-4,0,12.1,6.5],[7,2.6,12.6,8.2],[11.4,15.7,1,.2],[22,0,12.4,6.7],[39,1,11,7],[49.99,2.4,10.2,3.6]]},
    {file:'swift',primary:[-34,39],depth:60,
      tour:[[-29,29,3.02,-24,1.6,0],[-18,46,1.96,20,1,18],[22,58,3.2,.1,1.8,0],[112,16,2.76,41.8,1,0]],
      hull:[[-50,-.4,.1,.1],[-28,0,3.5,1.9],[-15,0,5.2,2.8],[-2,0,20.5,2.7],[12,1,27.9,3],[21,1,29.3,3.7],[31,1,28.6,2.9],[43,1,23,3],[50,1.45,15.7,.2]]}
  ];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const mobile=matchMedia('(pointer: coarse)');
  const compact=matchMedia('(max-width: 670px)');
  const paused=()=>reduced.matches||document.body.classList.contains('motion-paused');
  const rad=Math.PI/180, clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const wrap=n=>((n+180)%360+360)%360-180;
  const views={front:[-90,2],aft:[90,2],top:[0,90],base:[0,-90]};
  const pointers=new Map(),available=new Map();
  let camera,viewer,focusStory,head=0,entered=false,ready=false;
  let tween,seq=0,frame=0,last=0,automatic=false;
  let w=0,h=0,lastPinch,viewKey='',targetPart=-1;
  const ship=()=>registry[head];
  function widen(on){
    const initial=entered&&ready&&!automatic&&!tween&&camera.zoom===1&&!camera.focus&&!camera.offset.some(Boolean)
      &&(Math.abs(wrap(camera.yaw-home().yaw))+Math.abs(wrap(camera.pitch-home().pitch))<.01);
    dialog.classList.toggle('wide',on);
    dialog.scrollTop=0;
    expand.setAttribute('aria-pressed',String(on));
    expand.title=on?'退出展开视图':'展开观舰视图';
    expand.setAttribute('aria-label',expand.title);
    resize();
    if(initial)camera=home();
  }
  expand.onclick=()=>widen(!dialog.classList.contains('wide'));
  dialog.addEventListener('cancel',e=>{
    if(entered&&dialog.classList.contains('wide')){e.preventDefault();widen(false);expand.focus({preventScroll:true});}
  });
  function basis(){
    const a=camera.yaw*rad,b=camera.pitch*rad;
    const x=Math.sin(a),y=Math.cos(a),z=Math.sin(b),k=Math.cos(b);
    const cam=[x*k,z,y*k],right=[y,0,-x],up=[-x*z,k,-y*z];
    return {cam,right,up};
  }
  function framing(){
    const {cam,right,up}=basis();
    let lx=Infinity,rx=-Infinity,ly=Infinity,ry=-Infinity;
    // Fit the projected envelope, including wing tips. The padding covers perspective near the bow.
    for(const [x,y,zr,yr] of ship().hull){
      for(const sy of [-1,1])for(const sz of [-1,1]){
        const p=x, q=y+sy*yr, r=sz*zr;
        const d=250/(250-(p*cam[0]+q*cam[1]+r*cam[2]));
        const u=d*(p*right[0]+q*right[1]+r*right[2]),v=d*(p*up[0]+q*up[1]+r*up[2]);
        lx=Math.min(lx,u);rx=Math.max(rx,u);ly=Math.min(ly,v);ry=Math.max(ry,v);
      }
    }
    const width=(rx-lx)*h/Math.max(1,w),height=ry-ly;
    const dist=Math.max(width*1.135,height*1.21);
    // A local inspection is framed against the selected detail rather than the entire vessel.
    const base=Math.max(ship().depth>40?56:42,57*h/w);
    const pixelLimit=Math.sqrt(3250000/Math.max(1,w*h));
    // Resolve very fine seams and emitter lips more densely when the camera stops.
    const detail=!automatic&&!tween&&!pointers.size;
    const density=detail?Math.max(1.74,window.devicePixelRatio||1):(window.devicePixelRatio||1);
    const f=(dist*(1-camera.focus)+base*camera.focus)/camera.zoom;
    const cx=(rx+lx)*.5*(1-camera.focus),cy=(ry+ly)*.5*(1-camera.focus)-1.17*(1-camera.focus);
    const center=camera.anchor.map((value,i)=>value+right[i]*(cx-camera.offset[0])+up[i]*(cy-camera.offset[1]));
    return {cam,center,up,frame:f,w,h,runtime,sideLit,ratio:Math.min(pixelLimit,density,compact.matches?2.15:1.9)};
  }
  function preset(a,b,z=1,x=0,y=0,q=0){
    return {yaw:a,pitch:b,zoom:z,anchor:[x,y,q],offset:[0,0],focus:(x||y||q)?1:0};
  }
  const home=()=>{
    if(!stage.clientWidth||!stage.clientHeight)return preset(...ship().primary);
    const [yaw,pitch]=ship().primary;
    const tall=stage.clientHeight>stage.clientWidth*1.23;
    return tall?preset(yaw-17,pitch+12):preset(yaw,pitch);
  };
  function caps(){
    play.disabled=!ready||paused();
    play.title=paused()?'已暂停动态，仍可手动旋转':automatic?'停止旋转':'自动旋转';
    play.setAttribute('aria-pressed',String(automatic));
    play.querySelector('span').textContent=automatic?'停止旋转':'自动旋转';
    play.setAttribute('aria-label',automatic?'停止旋转':'自动旋转');
    $('#orbit-plus').disabled=!ready||camera.zoom>=5.99;
    $('#orbit-minus').disabled=!ready||camera.zoom<=.621;
    for(const button of shots)button.setAttribute('aria-pressed',String(viewKey===button.dataset.shot));
    for(const [i,button] of [...parts.children].entries())button.setAttribute('aria-pressed',String(i===targetPart));
  }
  function guideText(){
    guide.textContent=mobile.matches?'单指旋转 · 双指缩放或平移 · 双击复位':
      compact.matches?'拖动旋转 · 滚轮缩放 · 双击复位':'拖动旋转 · 滚轮缩放 · 右键平移 · 双击复位';
  }
  function stop(){
    automatic=false;last=0;tween=null;caps();
    if(camera){camera.yaw=wrap(camera.yaw);camera.pitch=wrap(camera.pitch);}
  }
  function draw(time){
    frame=0;
    if(!entered||!ready||document.hidden||!dialog.open)return;
    if(!w||!h||canvas.hidden)return;
    if(tween){
      const t=paused()?1:clamp((time-tween.since)/tween.ms,0,1);
      const u=t*t*(3-2*t);
      const interp=(a,b)=>a+(b-a)*u;
      const {a,b}=tween;
      for(const k of ['yaw','pitch','zoom','focus'])camera[k]=interp(a[k],b[k]);
      for(const k of ['anchor','offset'])camera[k]=b[k].map((v,i)=>interp(a[k][i],v));
      if(t===1)tween=null;
    }
    if(automatic&&!paused()){
      if(last){
        const dt=Math.min(100,time-last)*.001;
        camera.yaw=wrap(camera.yaw+dt*12.5);
        runtime+=dt;
      }
      last=time;
    }
    const pos=(Math.round(camera.yaw+(Math.cos(camera.pitch*rad)<-1e-5?180:0))%360+360)%360;
    const el=Math.round(Math.asin(Math.sin(camera.pitch*rad))/rad);
    $('#orbit-pos').textContent=String(pos).padStart(3,'0')+'°';
    $('#orbit-inc').textContent=(el<0?'−':'+')+String(Math.abs(el)).padStart(2,'0')+'°';
    mag.textContent=camera.zoom.toFixed(1)+'×';
    viewer.render(framing());
    if(tween||automatic)schedule();else if(!pointers.size)caps();
  }
  function schedule(){
    if(entered&&ready&&!document.hidden&&!frame)frame=requestAnimationFrame(draw);
  }
  function resize(){
    w=stage.clientWidth;h=stage.clientHeight;
    schedule();
  }
  function navigate(next,key='',part=-1){
    if(!ready)return;
    stop();viewKey=key;targetPart=part;
    if(part!==-1)focusStory(part);else info();
    if(part!==-1&&dialog.classList.contains('wide'))parts.children[part]?.focus({preventScroll:true});
    next.yaw=camera.yaw+wrap(next.yaw-camera.yaw);
    next.pitch=camera.pitch+wrap(next.pitch-camera.pitch);
    if(paused())camera=next;
    else tween={since:performance.now(),a:{...camera},b:next,ms:part!==-1?580:465};
    caps();schedule();
  }
  function info(){
    const data=fleet[head],code=data.class.split(' ')[0];
    const tideIntro=paused()?'生态环靠八根主辐条连接舰体中轴。':'启动自动旋转，能看见生态环绕着主轴缓缓转动。';
    $('#holo-index').textContent=code+'　/　'+String(data.length)+' m　·　'+data.crew+' 人';
    $('#holo-system').textContent=data.name;
    $('#holo-copy').textContent=[
      tideIntro+'转到舰尾是四个喷口，舰底那一圈蓝光是救生艇的归航口。',
      '两侧舰艏各有一组测距阵列。沿着橙色装甲往后看，中央引擎比两侧略高，给下方的维修坞留出了位置。',
      '弧翼内缘藏着两列拾音阵列。转到舰底，能看见撑开薄翼的桁架。侦察时，引擎熄火，整艘船就成了一对耳朵。'
    ][head];
  }
  function disable(value){
    for(const b of host.querySelectorAll('button:not(#try-orbit)'))b.disabled=value;
    stage.setAttribute('aria-busy',String(value));
    caps();
  }
  function message(note,again=false){
    banner.hidden=!note;retry.hidden=!again;$('#orbit-status').textContent=note;
  }
  async function bufferFor(file){
    if(!available.has(file)){
      const p=fetch(file+'.glb?v=15').then(response=>{
        if(!response.ok)throw Error('GLB download');
        return response.arrayBuffer();
      }).catch(err=>{available.delete(file);throw err;});
      available.set(file,p);
    }
    return available.get(file);
  }
  async function openMesh(){
    const order=++seq;
    const file=ship().file;
    ready=false;stop();disable(true);canvas.hidden=true;
    poster.src=document.querySelectorAll('.craft img')[head].src;
    poster.hidden=false;
    message('正在载入'+fleet[head].name+'…');
    try{
      const [mod,data]=await Promise.all([import('./fleet-engine.js?v=15'),bufferFor(file)]);
      if(!entered||order!==seq)return;
      if(!viewer)viewer=mod.createRenderer(canvas);
      if(viewer.lost?.())throw Error('CONTEXT_LOST');
      await viewer.load(file,data);
      if(!entered||order!==seq)return;
      viewer.show(file);
      resize();
      if(viewer.lost?.())throw Error('CONTEXT_LOST');
      ready=true;
      canvas.hidden=false;viewer.render(framing());
      poster.hidden=true;message('');disable(false);schedule();
    }catch(error){
      if(order!==seq||!entered)return;
      available.delete(file);
      ready=false;disable(true);canvas.hidden=true;poster.hidden=false;
      message(location.protocol==='file:'?'请通过网站打开三维视图，或切换到全息扫描。':
        error.message==='NO_GL'?'浏览器未开启三维加速，仍可查看全息扫描与线框。':'舰体未能载入，请重试或切换到全息扫描。',true);
    }
  }
  function enter(index,names,callback,initialPart=-1){
    if(entered&&index===head&&ready){navigate(home());return;}
    if(entered&&index!==head&&frame){cancelAnimationFrame(frame);frame=0;}
    if(entered&&index!==head){for(const id of pointers.keys())if(stage.hasPointerCapture(id))stage.releasePointerCapture(id);}
    entered=true;head=index;focusStory=callback;runtime=0;tap=null;
    host.dataset.code=index;
    if(dialog.scrollTop>0)dialog.scrollTop=0;
    stage.setAttribute('aria-label',fleet[index].name+'三维舰体，拖动旋转，方向键调整视角，加减键缩放，Home 键复位');
    $('#orbit-id').textContent=fleet[index].class.split(' ')[0];
    $('#orbit-len').textContent=fleet[index].length+' M';
    targetPart=-1;viewKey='';pointers.clear();lastPinch=null;
    camera=home();guideText();info();
    stage.classList.remove('drag','pan');
    parts.replaceChildren();
    names.forEach((name,i)=>{
      const b=document.createElement('button');b.type='button';b.textContent=name;
      b.title='聚焦'+name;b.onclick=()=>navigate(preset(...ship().tour[i]),'',i);
      parts.appendChild(b);
    });
    if(Number.isInteger(initialPart)&&ship().tour[initialPart]){
      targetPart=initialPart;
      camera=preset(...ship().tour[initialPart]);
      focusStory(initialPart);
    }
    openMesh();
  }
  function leave(){
    if(!entered)return;
    entered=false;seq++;ready=false;stop();
    if(dialog.classList.contains('wide'))widen(false);
    for(const id of pointers.keys())if(stage.hasPointerCapture(id))stage.releasePointerCapture(id);
    pointers.clear();lastPinch=null;stage.classList.remove('drag','pan');
    if(frame)cancelAnimationFrame(frame);frame=0;
  }
  function transform(deltaX,deltaY,pan){
    if(pan){
      const scale=framing().frame/Math.max(1,h);
      camera.offset[0]=clamp(camera.offset[0]+deltaX*scale,-65,65);
      camera.offset[1]=clamp(camera.offset[1]-deltaY*scale,-50,50);
    }else{
      camera.yaw=wrap(camera.yaw-deltaX*325/Math.max(255,w));
      camera.pitch=wrap(camera.pitch+deltaY*177/Math.max(165,h));
    }
    viewKey='';schedule();
  }
  function zoom(factor,px=w/2,py=h/2){
    if(!entered||!ready)return;
    stop();
    if(!w||!h)return;
    const prev=framing().frame;
    camera.zoom=clamp(camera.zoom*factor,.62,6);
    const delta=(prev-framing().frame)/h;
    camera.offset[0]=clamp(camera.offset[0]-delta*(px-w/2),-65,65);
    camera.offset[1]=clamp(camera.offset[1]+delta*(py-h/2),-50,50);
    caps();schedule();
  }
  function metrics(){
    const [p,q]=pointers.values();
    if(!q)return null;
    return {x:(p.x+q.x)/2,y:(p.y+q.y)/2,dist:Math.max(2,Math.hypot(q.x-p.x,q.y-p.y))};
  }
  let tap=null;
  stage.addEventListener('contextmenu',e=>e.preventDefault());
  stage.addEventListener('pointerdown',e=>{
    if(!entered||!ready||pointers.size>=2||e.button>2)return;
    e.preventDefault();
    stop();stage.focus({preventScroll:true});
    stage.setPointerCapture(e.pointerId);
    const pan=e.button===1||e.button===2||e.shiftKey;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan,travel:0,moved:false});
    stage.classList.add('drag');stage.classList.toggle('pan',pan);
    lastPinch=metrics();
    if(lastPinch){tap=null;for(const p of pointers.values())p.moved=true;}
  });
  stage.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);
    if(!p||!entered||!ready)return;
    e.preventDefault();
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    p.x=e.clientX;p.y=e.clientY;
    p.travel+=Math.hypot(dx,dy);
    if(p.travel>4)p.moved=true;
    if(pointers.size===2){
      const pinch=metrics(),rect=stage.getBoundingClientRect();
      if(lastPinch){
        zoom(pinch.dist/lastPinch.dist,pinch.x-rect.left,pinch.y-rect.top);
        transform(pinch.x-lastPinch.x,pinch.y-lastPinch.y,true);
      }
      lastPinch=pinch;
    }else transform(dx,dy,p.pan);
  });
  function finish(e){
    const p=pointers.get(e.pointerId);
    if(!p)return;
    pointers.delete(e.pointerId);lastPinch=null;
    if(!pointers.size){stage.classList.remove('drag','pan');caps();schedule();}
    if(e.type==='pointerup'&&!p.moved&&!p.pan&&pointers.size===0){
      const now=performance.now();
      if(tap&&now-tap.time<380&&Math.hypot(p.x-tap.x,p.y-tap.y)<25){
        tap=null;navigate(home());
      }else tap={x:p.x,y:p.y,time:now};
    }
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,finish);
  stage.addEventListener('wheel',e=>{
    if(!ready||!entered)return;
    e.preventDefault();
    const r=stage.getBoundingClientRect();
    const amount=e.deltaY*(e.deltaMode===1?15:e.deltaMode===2?160:1);
    zoom(Math.exp(-clamp(amount,-280,280)*.00165),e.clientX-r.left,e.clientY-r.top);
  },{passive:false});
  stage.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||!ready)return;
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(delta){
      stop();
      if(e.shiftKey)transform(delta[0]*22,delta[1]*22,true);
      else transform(delta[0]*Math.max(255,w)*.05,delta[1]*Math.max(165,h)*.07,false);
    }else if(['+','='].includes(e.key))zoom(1.23);
    else if(e.key==='-'||e.key==='_')zoom(1/1.23);
    else if(e.key==='Home'||e.key==='0')navigate(home());
    else return;
    e.preventDefault();
  });
  for(const button of shots)button.onclick=()=>navigate(preset(...views[button.dataset.shot]),button.dataset.shot);
  $('#orbit-reset').onclick=()=>navigate(home());
  $('#orbit-plus').onclick=()=>zoom(1.25);
  $('#orbit-minus').onclick=()=>zoom(.8);
  retry.onclick=()=>openMesh();
  play.onclick=()=>{
    if(!ready||paused())return;
    const next=!automatic;
    stop();viewKey='';automatic=next;
    if(next&&Math.abs(Math.cos(camera.pitch*rad))<.04)camera.pitch=Math.sin(camera.pitch*rad)>0?54:-54;
    caps();schedule();
  };
  const motion=()=>{
    if(!entered)return;
    if(targetPart===-1&&head===0)info();
    if(paused()){
      if(tween)camera=tween.b;
      stop();
    }
    caps();schedule();
  };
  new MutationObserver(motion).observe(document.body,{attributes:true,attributeFilter:['class']});
  new ResizeObserver(resize).observe(stage);
  reduced.addEventListener('change',motion);
  mobile.addEventListener('change',guideText);compact.addEventListener('change',guideText);
  document.addEventListener('visibilitychange',()=>{
    last=0;
    if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0;}
    else schedule();
  });
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    seq++;ready=false;
    if(entered){
      canvas.hidden=true;stop();disable(true);poster.hidden=false;
      message('三维显示暂时中断，可重新加载舰体。',true);
    }
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    viewer?.dispose();viewer=null;
    if(entered)openMesh();
  });
  window.aetherOrbit={enter,leave};
})();
