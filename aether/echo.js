(() => {
  const $ = selector => document.querySelector(selector);
  const points = [...document.querySelectorAll('.point')];
  const key = 'aether.echo.1';
  const pieces = [
    ['轨道之门','远汐号　/　出发前七分钟','第一段只有三声短鸣。陈砾把旧录音机从储物柜里翻出来，倒回磁带开头。第三声结束时，两段录音都卡了一下。连磁带的伤痕也穿过了星门。'],
    ['静默航域','守望号　/　第七十三天','林弦把十七秒的空白放大，听见一只门闩落下。陈砾说，他家的阳台门也这样响。女儿总说要修，他一直没顾上。'],
    ['黎明边境','游隼号　/　第一百一十二天','最后一段藏在潮声里。探测器将声音还原为一行行像素，一间蓝房子浮了出来。屋顶上有两根烟囱，其中一根画歪了。陈砾把控制台下的画取了下来。']
  ];
  const endings = [
    '2060 年，值夜的观测员摘下耳机，走到窗边。天还没有亮。她在记录本上写下“春天”，又给那一秒留了整整一页。',
    '2060 年，值夜的观测员听见了那三个字。她按住通话键，第一次朝空荡荡的天线说了声“早安”。潮汐湾的信标随即亮了第二次。'
  ];
  let bits = 0, selected = -1, answer = -1;
  const coast = $('#coast');
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Number.isInteger(saved?.bits) && saved.bits >= 0 && saved.bits <= 7) bits = saved.bits;
    if (bits===7 && [0,1].includes(saved.answer)) answer=saved.answer;
    if (bits && bits!==7 && [0,1,2].includes(saved.selected) && (bits & (1<<saved.selected))) selected=saved.selected;
  } catch {}
  function save(){
    try { localStorage.setItem(key,JSON.stringify({bits,answer,selected})); } catch {}
  }
  function render(){
    const count = pieces.filter((_,i)=>bits & (1<<i)).length;
    const done = count===3;
    points.forEach((point,i)=>{
      if(i===3) {point.hidden=!done;return;}
      point.classList.toggle('received',Boolean(bits & (1<<i)));
      point.setAttribute('aria-pressed',String(i===selected));
      point.setAttribute('aria-label',pieces[i][0]+(bits & (1<<i)?'，已接收':'，待接收'));
    });
    $('.plot').classList.toggle('complete',done);
    $('#echo-progress').textContent='信号碎片 '+count+' / 3';
    $('#replay').hidden=!bits;
    $('#listen').hidden=selected<0;
    $('#receive').textContent=done ? (answer<0?'前往潮汐湾':'重读结局') : bits?'接收下一段':'接收第一段';
    $('#echo-note').textContent=answer>=0?'回信已发出。你可以重听片段，也可以回到潮汐湾，换一个回答。':done?'第四处坐标已出现。潮汐湾的信标正在等待回答。':'选择星图上的坐标接收信号，顺序不限。';
    if(selected>=0){
      const [title,source,story]=pieces[selected];
      $('#echo-title').textContent=title;
      $('#echo-source').textContent=source;
      $('#echo-story').textContent=story;
    }else if(done){
      $('#echo-source').textContent='2186.07.04　林弦的值班记录';
      $('#echo-story').textContent=answer>=0?
        '我把最后一秒单独存了下来。'+(answer===0?'耳机里有一声鸟鸣。':'耳机里，有人对着深空说“我们在”。')+'如果再给你一次机会，你会留下同样的声音吗？':
        '三段录音在第十七秒重叠了。我把它们连成一条线，线的另一端，海岸上有一盏灯。';
    }
  }
  let audio, playing;
  function stop(){
    if(playing){playing.disconnect(); playing=null;}
    $('#listen').textContent='试听信号';
  }
  async function listen(){
    if(playing){stop();return;}
    try{
      audio ||= new AudioContext();
      await audio.resume();
      if(document.hidden||selected<0||document.body.dataset.section!=='3'||coast.open)return;
      stop();
      const bus=audio.createGain();bus.gain.value=.095;bus.connect(audio.destination);playing=bus;
      $('#listen').textContent='停止试听';
      const notes=[
        [[880,1420,.14],[1050,1640,.15],[810,1170,.27]],
        [[176,145,.17],[192,152,.2],[145,108,.28],[560,72,.5]],
        [[440,523,.28],[660,784,.22],[523,440,.27],[330,392,.85]]
      ][selected];
      let t=audio.currentTime+.03;
      for(const [index,[from,to,length]] of notes.entries()){
        const osc=audio.createOscillator(), gain=audio.createGain();
        osc.frequency.setValueAtTime(from,t);osc.frequency.exponentialRampToValueAtTime(to,t+length);
        gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.8,t+.024);
        gain.gain.exponentialRampToValueAtTime(.001,t+length);
        osc.connect(gain).connect(bus);osc.start(t);osc.stop(t+length+.02);
        if(index===notes.length-1)osc.onended=()=>{if(bus===playing)stop();};
        t+=length+.08;
      }
    }catch{stop();$('#listen').textContent='试听不可用';}
  }
  const original = ['#echo-title','#echo-source','#echo-story'].map(id=>$(id).innerHTML);
  function choose(i){
    stop();
    if(i===3){
      if(bits!==7)return;
      showAnswer();coast.showModal();coast.scrollTop=0;return;
    }
    selected=i;bits|=1<<i;render();save();
  }
  function showAnswer(){
    $('#choice').hidden=answer>=0;
    $('#response').hidden=answer<0;
    $('#afterword').textContent=endings[answer]||'';
  }
  points.forEach((p,i)=>p.addEventListener('click',()=>choose(i)));
  $('#receive').onclick=()=>choose(bits===7?3:pieces.findIndex((_,i)=>!(bits & (1<<i))));
  $('#listen').onclick=listen;
  $('#leave-coast').onclick=()=>coast.close();
  document.querySelectorAll('[data-reply]').forEach((b,i)=>b.onclick=()=>{
    answer=i;showAnswer();save();render();$('#again').focus();
  });
  $('#again').onclick=()=>{answer=-1;showAnswer();save();render();$('[data-reply]').focus();};
  $('#replay').onclick=()=>{
    stop();bits=0;answer=-1;selected=-1;
    ['#echo-title','#echo-source','#echo-story'].forEach((id,i)=>$(id).innerHTML=original[i]);
    save();render();$('#receive').focus({preventScroll:true});$('#echo').scrollIntoView();
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  new MutationObserver(()=>{if(document.body.dataset.section!=='3')stop();}).observe(document.body,{attributes:true,attributeFilter:['data-section']});
  render();
})();
