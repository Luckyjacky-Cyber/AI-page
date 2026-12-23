(() => {
  'use strict';
  const $=s=>document.querySelector(s), body=document.body;
  const dock=$('.sound-dock'), power=$('#sound-toggle'), more=$('#sound-more');
  const mixer=$('#mixer'), state=$('#audio-state'), status=$('#track-name');
  const gate=$('#gate-switch'), fleet=$('#fleet');
  // Order follows data-chapter, including all three chapters on the first page.
  const scores=[
    ['orbit','轨道之门 · 临界轨道',.77],
    ['static','静默航域 · 载波',1],
    ['horizon','黎明边境 · 第一束光',.94],
    ['journal','航行档案 · 值夜者',1],
    ['hangar','星舰图鉴 · 深空船坞',.98],
    ['atlas','回声星图 · 第十七秒',1],
    ['monument','失落文明 · 空城',.65]
  ];
  // File offsets and lengths (seconds), followed by relative gain.
  const cues={
    gate:[0,5.93,.72],radio:[6.15,5.74,.60],
    engine:[12.11,4.35,.86],jump:[16.68,3.13,.92],
    transit:[20.03,4.16,.94],beam:[24.41,1.20,.72],
    lock:[25.83,2.74,.52],wake:[28.79,4.75,.77]
  };
  const AC=window.AudioContext||window.webkitAudioContext;
  const effects=new Map(), buffers=new Map(), fetching=new Map(), levels={music:42,fx:52};
  const pendingCues=new Map();
  const storage='aether.mix.1';
  const current=()=>Number(body.dataset.chapter)||0;
  const crossing=()=>body.classList.contains('in-transit');
  const thrust=()=>fleet.classList.contains('jumping');
  const gateOn=()=>gate.dataset.open==='true';
  let enabled=false, ctx=null, master, buses, song, cueBank;
  let request=0, changeTimer, suspended=document.hidden, unavailable=false;
  let sleepTimer;
  let chapter=current(), transit=crossing(), jumping=thrust(), opened=gateOn();
  function setMixer(open){
    mixer.hidden=!open;
    more.setAttribute('aria-expanded',String(open));
  }
  function refresh(){
    const caption=enabled?'关闭环境音':'开启环境音';
    const message=!enabled?(unavailable?'加载失败，请重试':'已关闭'):
      suspended?'已暂停':(!ctx||ctx.state!=='running')?'连接中':
      !song&&!transit?'加载中':!cueBank&&unavailable?'音效不可用':'播放中';
    if(state.textContent!==message)state.textContent=message;
    power.setAttribute('aria-label',caption);power.title=caption;
    power.setAttribute('aria-pressed',String(enabled));
    power.querySelector('span').textContent=enabled?'关闭声音':'开启声音';
    $('#mix-power').textContent=caption;
    status.textContent=transit?'穿越星门 · 航道开启':scores[chapter][1];
  }
  more.onclick=()=>setMixer(mixer.hidden);
  document.addEventListener('pointerdown',e=>{
    if(!mixer.hidden&&!dock.contains(e.target))setMixer(false);
  });
  document.addEventListener('focusin',e=>{
    if(!mixer.hidden&&!dock.contains(e.target))setMixer(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!mixer.hidden){
      e.stopPropagation();setMixer(false);more.focus();
    }
  },true);
  try{
    const saved=JSON.parse(localStorage.getItem(storage));
    for(const channel of Object.keys(levels)){
      const n=saved?.[channel];
      if(Number.isInteger(n)&&n>=0&&n<=100)levels[channel]=n;
    }
  }catch{}
  for(const channel of Object.keys(levels)){
    const input=$('#'+channel+'-level');
    function show(){
      input.value=String(levels[channel]);
      input.nextElementSibling.textContent=levels[channel]+'%';
      input.style.setProperty('--level',levels[channel]+'%');
    }
    input.oninput=()=>{
      levels[channel]=Number(input.value);show();
      if(buses)buses[channel].gain.setTargetAtTime(levels[channel]/100,ctx.currentTime,.016);
      try{localStorage.setItem(storage,JSON.stringify(levels));}catch{}
    };
    show();
  }
  function ramp(gain,volume,seconds){
    const now=ctx.currentTime;
    const value=gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(value,now);
    gain.linearRampToValueAtTime(volume,now+seconds);
  }
  function prepare(){
    ctx=new AC();
    master=ctx.createGain();master.gain.value=0;
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-5;limiter.knee.value=3;limiter.ratio.value=10;
    limiter.attack.value=.004;limiter.release.value=.2;
    master.connect(limiter);limiter.connect(ctx.destination);
    buses={};
    for(const channel of Object.keys(levels)){
      const bus=ctx.createGain();bus.gain.value=levels[channel]/100;
      bus.connect(master);buses[channel]=bus;
    }
    ctx.onstatechange=refresh;
  }
  // Keep only two decoded scores alongside the short effects bank.
  async function load(name){
    if(buffers.has(name)){
      const buffer=buffers.get(name);
      buffers.delete(name);buffers.set(name,buffer);return buffer;
    }
    if(fetching.has(name))return fetching.get(name);
    const pending=fetch(name+'.mp3').then(response=>{
      if(!response.ok)throw Error('audio');
      return response.arrayBuffer();
    }).then(data=>ctx.decodeAudioData(data)).then(buffer=>{
      if(name!=='signals'){
        buffers.set(name,buffer);
        if(buffers.size>2)buffers.delete(buffers.keys().next().value);
      }
      return buffer;
    }).finally(()=>fetching.delete(name));
    fetching.set(name,pending);
    return pending;
  }
  function voice(buffer,channel){
    const source=ctx.createBufferSource(), strip=ctx.createGain();
    source.buffer=buffer;source.connect(strip);strip.connect(buses[channel]);
    const node={source,gain:strip.gain};
    source.onended=()=>{
      source.disconnect();strip.disconnect();
      if(effects.get(node.id)===node)effects.delete(node.id);
    };
    return node;
  }
  function release(node,seconds=.16){
    if(!node)return;
    ramp(node.gain,0,seconds);
    node.source.stop(ctx.currentTime+seconds+.012);
    if(effects.get(node.id)===node)effects.delete(node.id);
  }
  function endCue(id,duration=.1){
    pendingCues.delete(id);release(effects.get(id),duration);
  }
  function stopFX(){
    pendingCues.clear();
    for(const node of effects.values())release(node,.09);
  }
  function cue(id,delay=0,rate=1,late=0){
    if(!enabled||suspended||!cues[id]||levels.fx===0)return;
    if(!cueBank){
      pendingCues.set(id,{when:ctx.currentTime+delay,rate});
      return;
    }
    const [offset,length,gain]=cues[id];
    if(late*rate>length*.8)return;
    endCue(id,.065);
    const node=voice(cueBank,'fx');
    node.id=id;effects.set(id,node);
    node.gain.value=gain;
    node.source.playbackRate.value=rate;
    node.source.start(ctx.currentTime+delay,offset+late*rate,length-late*rate);
  }
  function silence(failed=false){
    enabled=false;unavailable=failed;request++;clearTimeout(changeTimer);
    if(master)ramp(master.gain,0,.11);
    stopFX();release(song,.14);song=null;
    refresh();
    if(failed&&!suspended)setMixer(true);
    clearTimeout(sleepTimer);
    if(ctx)sleepTimer=setTimeout(()=>{
      if(!enabled&&ctx.state==='running')ctx.suspend().catch(()=>{});
    },220);
  }
  async function play(index,token){
    if(!enabled||suspended||transit||token!==request)return;
    const [name,,level]=scores[index];
    if(song?.name===name){refresh();return;}
    try{
      const buffer=await load(name);
      if(token!==request||!enabled||suspended||transit)return;
      const next=voice(buffer,'music');
      next.name=name;next.source.loop=true;
      next.gain.value=0;
      next.source.start();ramp(next.gain,level,song?1.55:1.05);
      release(song,1.42);song=next;
      refresh();
    }catch{if(token===request)silence(true);}
  }
  function score(delay=0){
    const token=++request;
    clearTimeout(changeTimer);
    if(!enabled||suspended||transit)return;
    if(delay)changeTimer=setTimeout(()=>play(chapter,token),delay);
    else play(chapter,token);
  }
  function entryFX(){
    if(transit)return;
    if(chapter===0&&opened)cue('gate');
    if(chapter===1)cue('radio');
  }
  function toggle(){
    if(enabled){silence();return;}
    if(!AC){silence(true);return;}
    enabled=true;unavailable=false;clearTimeout(sleepTimer);
    try{
      // Resume directly inside the click. No audio is fetched before this point.
      if(!ctx)prepare();
      ctx.resume().catch(()=>{if(enabled&&!suspended)silence(true);});
      ramp(master.gain,.86,.17);
      refresh();score();
      entryFX();
      if(!cueBank)load('signals').then(buffer=>{
        if(cueBank)return;
        cueBank=buffer;
        for(const [id,{when,rate}] of [...pendingCues]){
          const gap=when-ctx.currentTime;
          cue(id,Math.max(0,gap),rate,Math.max(0,-gap));
        }
        pendingCues.clear();refresh();
      }).catch(()=>{pendingCues.clear();if(enabled){unavailable=true;refresh();}});
    }catch{silence(true);}
  }
  power.onclick=$('#mix-power').onclick=toggle;
  function observe(){
    const next=current(), inFlight=crossing(), firing=thrust(), open=gateOn();
    const changed=next!==chapter, entered=inFlight&&!transit, exited=transit&&!inFlight;
    const gateChanged=opened!==open, engineChanged=jumping!==firing;
    chapter=next;transit=inFlight;jumping=firing;opened=open;
    if(changed||entered||exited){
      stopFX();
      if(entered){
        release(song,.64);song=null;
        cue('transit',0,1.06);
      }
      score(exited?0:230);
      if(enabled&&!inFlight)entryFX();
      refresh();
    }else if(enabled&&!inFlight&&gateChanged&&chapter===0){
      if(opened)cue('gate');
      else endCue('gate',.42);
    }
    if(engineChanged&&enabled){
      if(jumping&&chapter===4){cue('engine',0,1.16);cue('jump',.59);}
      else{endCue('engine');endCue('jump');}
    }
  }
  const observer=new MutationObserver(observe);
  observer.observe(body,{attributes:true,attributeFilter:['data-chapter','class']});
  observer.observe(gate,{attributes:true,attributeFilter:['data-open']});
  observer.observe(fleet,{attributes:true,attributeFilter:['class']});
  document.addEventListener('aether:relic',e=>{if(chapter===6)cue(e.detail);});
  document.addEventListener('click',e=>{
    if(!enabled||transit)return;
    const b=e.target.closest('button');
    if(!b)return;
    if((b.id==='decode'&&b.getAttribute('aria-expanded')==='true')||
        b.matches('#receive,[data-point]'))cue('radio',0,1.12);
    if(b.id==='listen')endCue('radio');
    if(b.matches('[data-reply],#open-record,#trace-record'))cue('lock');
    if(b.matches('#show-holo,[data-lens="scan"]'))cue('beam');
  });
  function background(hide){
    if(suspended===hide)return;
    suspended=hide;
    if(!ctx||!enabled)return;
    if(hide){
      request++;clearTimeout(changeTimer);stopFX();
      ctx.suspend().catch(()=>silence());
    }else{
      ctx.resume().catch(()=>{if(enabled&&!suspended)silence(true);});
      score();
    }
    refresh();
  }
  document.addEventListener('visibilitychange',()=>background(document.hidden));
  window.addEventListener('pagehide',()=>background(true));
  window.addEventListener('pageshow',()=>background(document.hidden));
  refresh();
})();
