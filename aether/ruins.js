(() => {
  'use strict';
  const $=s=>document.querySelector(s);
  const all=s=>Array.from(document.querySelectorAll(s));
  const root=$('#ruins'), action=$('#dig-action'), review=$('#dig-review'), reset=$('#dig-reset');
  const pins=all('[data-site]'), marks=all('[data-etched]'), flags=all('.strips i');
  const dialog=$('#cipher'), stage=$('#puzzle'), result=$('#translation');
  const keys=all('[data-turn]'), wheels=all('[data-wheel]');
  const storage='aether.zeroring.1', initial=[1,3,2];
  const intro=$('#ruin-story').innerHTML;
  const sites=[
    ['断环','朝着故乡的断口','游隼号沿着断口飞了一圈。两侧的金属切面严丝合缝，没有撞击留下的凹痕。这道缺口是刻意留下的。每当它转到正上方，主碑就朝向一颗已经熄灭的恒星。'],
    ['刻槽','一座城的刻度','陈砾在刻槽底部找到了门框、窗栓和一截折断的楼梯扶手。有人把它们熔铸成环。每隔十七秒，三道短槽和一道长槽会依次发光。'],
    ['主碑','没有署名的星图','碑上刻着两片天空。第一片里，一艘小船正要离港。第二片里，港口消失了，只剩下一扇门。两片天空之间有三枚可以转动的刻环。']
  ];
  const count=()=>pins.filter((_,i)=>bits & (1<<i)).length;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const quiet=()=>reduced.matches||document.body.classList.contains('motion-paused');
  let bits=0, selected=-1, position=[...initial], translated=false, scanning=-1, timer=0;
  try {
    const data=JSON.parse(localStorage.getItem(storage));
    if(Number.isInteger(data?.bits)&&data.bits>=0&&data.bits<=7){
      bits=data.bits;
      if([0,1,2].includes(data.selected)&&(bits&(1<<data.selected)))selected=data.selected;
      if(bits===7 && Array.isArray(data.position)&&data.position.length===3&&
          data.position.every(n=>Number.isInteger(n)&&n>=0&&n<4)){
        position=data.position;
        translated=data.translated===true&&position.every(n=>!n);
      }
    }
  }catch{}
  const emit=cue=>document.dispatchEvent(new CustomEvent('aether:relic',{detail:cue}));
  function save(){
    try{localStorage.setItem(storage,JSON.stringify({bits,selected,position:position.map(n=>n%4),translated}));}catch{}
  }
  function entry(title,body){
    $('#ruin-subject').textContent=title;
    if(body)$('#ruin-story').textContent=body;
    else $('#ruin-story').innerHTML=intro;
  }
  function draw(){
    const total=count(), next=sites.findIndex((_,i)=>!(bits & (1<<i)));
    const busy=scanning!==-1;
    root.classList.toggle('etched',total===3);
    root.classList.toggle('deciphered',translated);
    root.classList.toggle('surveying',busy);
    $('#dig-progress').textContent='遗迹扫描　'+total+' / 3';
    for(let i=0;i<3;i++){
      const done=!!(bits&(1<<i));
      pins[i].classList.toggle('reading',scanning===i);
      pins[i].classList.toggle('found',done);
      pins[i].setAttribute('aria-pressed',String(selected===i));
      pins[i].setAttribute('aria-label',(done?'重读':'扫描')+sites[i][0]);
      pins[i].setAttribute('aria-disabled',String(busy));
      flags[i].classList.toggle('lit',done);
      marks[i].classList.toggle('lit',done||scanning===i);
    }
    action.setAttribute('aria-disabled',String(busy));
    action.setAttribute('aria-haspopup',total===3?'dialog':'false');
    action.querySelector('span').textContent=busy?'正在扫描…':total===3?(translated?'重读碑文':'破译碑文'):'扫描'+sites[next][0];
    reset.hidden=!total||busy;
    review.hidden=selected===-1||busy;
    $('#dig-note').textContent=busy?'对照远汐号的星图，正在还原遗迹的表面。':
      translated?'碑文已收录。调查进度会保留在当前浏览器。':
      total===3?'三处线索已收齐。转动主碑上的三道刻环，读出被遮住的那行字。':
      '点击遗迹上的三个坐标，寻找星门建造者留下的痕迹。';
    if(busy)return;
    if(selected>=0)entry(sites[selected][1],sites[selected][2]);
    else if(translated)entry('最后一艘船','林弦在译文的背面发现了一张离港名单。最后一栏里没有日期，只有三声短鸣和一声拖得很长的回音。她把这行字抄在了第七十三天的航行日志旁。');
    else if(total===3)entry('请把三颗星排成一线','断口指向故乡，刻槽复述着十七秒的信号。中央石碑上的三枚刻环已经松动，缝隙间透出一线微光。');
    else entry('恒星背面的灯','');
  }
  function complete(){
    if(scanning<0)return;
    clearTimeout(timer);
    selected=scanning;bits|=1<<scanning;scanning=-1;
    draw();save();
    if(root.classList.contains('is-current'))emit('lock');
  }
  function inspect(i){
    if(scanning!==-1)return;
    if(bits&(1<<i)){selected=i;draw();save();return;}
    scanning=i;
    const point=pins[i].getBoundingClientRect(), box=$('.ruin-plot').getBoundingClientRect();
    root.style.setProperty('--scan-x',point.left+point.width/2-box.left+'px');
    root.style.setProperty('--scan-y',point.top+point.height/2-box.top+'px');
    draw();emit('beam');
    if(quiet())complete();
    else timer=setTimeout(complete,1420);
  }
  function vector(parent,tag,props){
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,val] of Object.entries(props))el.setAttribute(key,val);
    parent.append(el);return el;
  }
  // Delicate backlit dust placed in the same plane as the inscription.
  for(let j=0;j<58;j++){
    const star=vector($('#relic-dust'),'circle',{cx:448+(j*227.3)%965,cy:133+(j*145.79)%685,r:.44+(j%6)*.22});
    star.style.animationDelay=(-j*1.8)+'s';
    star.style.animationDuration=(12+j%10)+'s';
  }
  const layers=[142,102,62].map((radius,i)=>{
    const g=vector($('#disc-rails'),'g',{'class':'disc'});
    vector(g,'circle',{r:radius,stroke:'#83745d','stroke-width':32,opacity:.13});
    for(const d of [-17,-13,15])vector(g,'circle',{r:radius+d,stroke:'#bc9f77','stroke-width':d===15?1.25:.6,opacity:.58});
    const ticks=[100,72,48][i];
    for(let t=0;t<ticks;t++){
      const long=t%(ticks/4)===0;
      vector(g,'path',{d:'M0 '+(-radius-13)+'v'+(long?25:t%3?4:9),
        transform:'rotate('+(360/ticks*t)+')',stroke:long?'#e7c891':'#baa78b','stroke-width':long?1.6:.85,opacity:long?.77:.45});
    }
    for(let j=0;j<4;j++){
      const scale=radius/148;
      vector(g,'path',{d:'M-24 0H-4L3 -7H24 M-20 5H1L6 0H19',
        transform:'rotate('+(45+j*90)+') translate(0 '+-radius+') scale('+scale+')',stroke:'#d4b98c',opacity:.78,'stroke-width':1.2/scale});
    }
    vector(g,'circle',{cx:0,cy:-radius,r:17,fill:'url(#sun-heart)'});
    vector(g,'path',{d:'M0 '+(-radius-8)+'l7 8-7 8-7-8Z',fill:'#ffefbd',stroke:'#fff5d7','stroke-width':1.1});
    return g;
  });
  const aligned=()=>position.every(n=>n%4===0);
  const direction=['正上方','右侧','正下方','左侧'];
  function align(){
    const total=position.filter(n=>n%4===0).length;
    const done=total===3;
    dialog.classList.toggle('aligned',done);
    layers.forEach((g,i)=>{
      const slot=position[i]%4;
      g.style.transform='rotate('+(position[i]*90)+'deg)';
      g.classList.toggle('locked',slot===0);
      const label=['外环','中环','内环'][i];
      keys[i].setAttribute('aria-label',label+(slot?'，亮点在'+direction[slot]+'，转动九十度':'，已对齐'));
      keys[i].setAttribute('aria-disabled',String(slot===0));
      keys[i].querySelector('span').textContent=slot?'↻':'✓';
      wheels[i].hidden=translated;
      wheels[i].setAttribute('aria-label','转动'+label+(slot?'，亮点在'+direction[slot]:'，已对齐'));
      wheels[i].setAttribute('aria-disabled',String(slot===0));
    });
    $('#dial-status').textContent=done?'三环已对齐。十七秒的信号，原来是一把钥匙。':'已对齐　'+total+' / 3';
    $('#translate').hidden=!done;
    $('#assist').hidden=done;
  }
  function turn(i){
    if(position[i]%4===0||translated||!dialog.open)return;
    position[i]++;
    align();save();emit(aligned()?'wake':'lock');
  }
  function read(){
    if(bits!==7||!aligned())return;
    translated=true;selected=-1;
    stage.hidden=true;result.hidden=false;
    dialog.classList.add('revealed');
    $('#cipher-title').textContent='造门的人';
    const reply=document.body.dataset.transmission;
    const sent=reply==='0'||reply==='1';
    $('#last-line').textContent=reply==='0'?
      '碑背多了一行小字。“那孩子问，这种会唱歌的东西，在你们那里叫什么？”陈砾笑了。他在星图的空白处，画了一只麻雀。':
      reply==='1'?'碑背多了三个字，笔画还发着光。林弦一眼认出了你在潮汐湾留下的那句“我们在”。名单的最后一行，终于有了离港日期。':
      '林弦找到一条通往潮汐湾的航线。石碑还在等待最后一秒。等你在回声星图送出回信，再回来看看碑的背面。';
    $('#follow-signal').textContent=sent?'回到星门':'前往回声星图';
    align();save();draw();
    dialog.scrollTop=0;
  }
  function openCipher(){
    if(bits!==7||dialog.open)return;
    stage.hidden=false;result.hidden=true;
    $('#cipher-title').textContent='破译碑文';
    dialog.classList.remove('revealed');
    align();
    if(translated)read();
    dialog.showModal();dialog.scrollTop=0;
  }
  pins.forEach((pin,i)=>pin.addEventListener('click',()=>inspect(i)));
  keys.forEach((b,i)=>b.onclick=wheels[i].onclick=()=>turn(i));
  action.onclick=()=>{
    if(scanning!==-1)return;
    if(bits===7)openCipher();else inspect(sites.findIndex((_,i)=>!(bits&(1<<i))));
  };
  review.onclick=()=>{selected=-1;draw();save();action.focus({preventScroll:true});};
  reset.onclick=()=>{
    if(scanning!==-1)return;
    selected=-1;bits=0;translated=false;position=[...initial];
    save();draw();action.focus({preventScroll:true});
  };
  $('#assist').onclick=()=>{
    if(translated||aligned())return;
    position=position.map(n=>Math.ceil(n/4)*4);align();save();emit('wake');
    $('#translate').focus({preventScroll:true});
  };
  $('#translate').onclick=()=>{
    if(!aligned())return;
    read();emit('wake');$('#cipher-title').focus({preventScroll:true});
  };
  $('#follow-signal').onclick=()=>{
    dialog.close();
    if(document.body.hasAttribute('data-transmission'))$('#ruin-home').click();
    else{
      $('#echo').scrollIntoView({block:'start',behavior:'instant'});
      history.replaceState(null,'','#echo');
      $('#receive').focus({preventScroll:true});
    }
  };
  $('#close-cipher').onclick=dialog.querySelector('.close').onclick=()=>dialog.close();
  dialog.addEventListener('click',evt=>{
    if(evt.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(evt.clientX<r.left||evt.clientX>r.right||evt.clientY<r.top||evt.clientY>r.bottom)dialog.close();
  });
  new MutationObserver(()=>{
    if(scanning!==-1&&(quiet()||document.hidden||!root.classList.contains('is-current')))complete();
  }).observe(document.body,{attributes:true,attributeFilter:['data-section','class']});
  draw();
})();
