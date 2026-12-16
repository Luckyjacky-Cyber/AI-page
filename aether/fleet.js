(() => {
  const $ = s => document.querySelector(s);
  const panel = $('#fleet'), dialog = $('#study'), jump = $('#jump');
  // Coordinates in the 1774 × 887 artwork. Engines and position lights share the hull transform.
  const fleet = [
    {
      // The two rows have slightly different projected axes in the artwork.
      jets:[[1640,130,-12],[1698,113,-12],[1666,240,-16],[1719,216,-16]],
      lights:[[738,280],[1087,87],[427,521],[1612,69],[1212,542]],
      stops:[
        [545,486,'观测甲板','最后一扇舷窗','白色舰艏下方，四层观测甲板像潮线一样向后退去。启航那天，沈遥一直站在最下层。直到地球小得能被一粒种子遮住，她才离开。'],
        [1092,353,'生态环','一座随船远行的花园','环舱里存着地球的四百粒种子。每天清晨，灯光沿着金色舱壁依次亮起。园艺师给第一株发芽的小麦留了一个靠窗的位置。'],
        [1515,207,'双列引擎','蓝色的夜班','四束蓝光照着舰尾的值班室。陈砾把女儿画的蓝房子贴在窗上。换班时，他总会回头看一眼。灯从纸背透出来，像有人还在家。']
      ]
    },
    {
      jets:[[1438,109],[1594,141],[1730,195]],
      lights:[[1122,36],[53,643],[309,695],[1011,139],[1402,360]],
      stops:[
        [370,587,'双叉舰艏','两条平行的地平线','从两列舰艏之间望过去，总能看见远汐号的灯。穿越碎石带那晚，守望号的船员轮流来这里确认，那一点蓝色还在。'],
        [1020,423,'叠层装甲','第七块橙色甲板','船坞给外层甲板刷上了橙色。出发前，九十六名船员把名字写在第七块甲板背面。每当最后一颗铆钉敲响，就有一个名字跟着这艘船出海。'],
        [1102,172,'值守舰桥','长夜里的暖光','舰桥绕着船身亮了一圈暖灯。游隼号第一次失去联络的那十二分钟里，守望号把每扇舷窗都点亮了。它返航时，飞行员说自己看见了一座港口。']
      ]
    },
    {
      jets:[[1370,218],[1544,264]],
      lights:[[325,728],[1421,24],[1718,122],[1379,611],[740,383]],
      stops:[
        [503,576,'前舱','最先迎来日出的人','细长的前舱只有两排座椅。黎明边境的第一缕光抵达时，副驾驶把手套抵在玻璃上，在掌心接住了舰队里最早的一次日出。'],
        [993,179,'弧形翼面','一对倾听深空的耳朵','两片银色弧翼里埋着一排排拾音阵列。游隼号熄灭引擎，借着惯性滑行了十七秒。林弦后来在这段寂静里，听见了海。'],
        [1355,283,'双联推进','归航的约定','侦察员总在接近舰队时交替点亮两束紫光，一长一短。那是十八个人约好的暗号，意思是“都在，给我们留点热汤”。']
      ]
    }
  ];
  const ships = [...panel.querySelectorAll('.craft')];
  const selected = () => Number(document.body.dataset.ship);
  // Both star layers follow the mean exhaust direction in screen coordinates.
  const angles=fleet[0].jets.map(jet=>jet[2]);
  const tideSlope=Math.tan(-angles.reduce((a,b)=>a+b,0)/angles.length*Math.PI/180);
  document.body.dataset.tideSlope=tideSlope;
  ships.forEach((ship,i)=>{
    for (const kind of ['jets','lights']) {
      fleet[i][kind].forEach(([x,y,angle],k)=>{
        const node=document.createElement('i');
        node.className=kind==='jets'?'jet':'light';
        node.style.cssText='--x:'+x/17.74+'%;--y:'+y/8.87+'%;--lag:-'+k*.79+'s';
        if(angle!==undefined)node.style.setProperty('--bearing',angle+'deg');
        ship.append(node);
      });
    }
  });
  const sights=[...dialog.querySelectorAll('.sights button')];
  const photo=$('.study-photo img');
  function study(index){
    const stops=fleet[selected()].stops;
    const [x,y,,title,story]=stops[index];
    photo.style.setProperty('--cx',-x/17.74+'%');
    photo.style.setProperty('--cy',-y/8.87+'%');
    photo.alt=$('#ship-name').textContent+' · '+stops[index][2]+'特写';
    $('#detail-title').textContent=title;
    $('#detail-body').textContent=story;
    sights.forEach((b,i)=>{
      b.textContent=stops[i][2];
      b.setAttribute('aria-pressed',String(i===index));
    });
  }
  sights.forEach((b,i)=>b.onclick=()=>study(i));
  $('#inspect-ship').onclick=()=>{
    photo.src=ships[selected()].querySelector('img').src;
    $('#study-name').textContent=$('#ship-name').textContent+'　/　舰体特写';
    study(0);
    dialog.showModal();
    dialog.scrollTop=0;
  };
  dialog.querySelector('.close').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  // The jump field is local to the gallery. Depth controls the apparent speed and length of each trail.
  const canvas=$('#flight'), ctx=canvas.getContext('2d');
  const stars=Array.from({length:270},()=>[Math.random(),Math.random(),.15+Math.random()*.85]);
  let frame=0, start=0, width=0, height=0, color='';
  const paused=()=>document.body.classList.contains('motion-paused');
  function reset(){
    cancelAnimationFrame(frame);frame=0;
    panel.classList.remove('jumping');
    if(ctx)ctx.clearRect(0,0,width,height);
    jump.disabled=paused()||!ctx;
    jump.querySelector('span').textContent=jump.disabled?'跃迁暂停':'启动跃迁';
  }
  function fly(now){
    const t=(now-start)/3800;
    if(t>=1){reset();return;}
    const power=Math.sin(Math.PI*t)**2;
    const travel=(t-Math.sin(2*Math.PI*t)/(2*Math.PI))*2.8*width;
    const slope=selected()===0?tideSlope:.35;
    ctx.clearRect(0,0,width,height);
    const field=ctx.createRadialGradient(width*.65,height*.48,0,width*.65,height*.48,width*.62);
    field.addColorStop(0,'rgba('+color+','+power*.26+')');
    field.addColorStop(1,'rgba('+color+',0)');
    ctx.fillStyle=field;ctx.fillRect(0,0,width,height);
    for(const [a,b,z] of stars){
      const x=(a*width*1.4+travel*z)%(width*1.4)-width*.2;
      const y=((b*height-travel*z*slope)%(height*1.2)+height*1.2)%(height*1.2)-height*.1;
      const length=width*.18*z*z*power;
      ctx.strokeStyle='rgba('+color+','+power*z*.8+')';
      ctx.lineWidth=.35+z*1.1;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-length,y+length*slope);ctx.stroke();
    }
    frame=requestAnimationFrame(fly);
  }
  jump.onclick=()=>{
    if(frame||paused()||!ctx)return;
    const dpr=Math.min(devicePixelRatio||1,1.5);
    width=canvas.clientWidth;height=canvas.clientHeight;
    canvas.width=width*dpr;canvas.height=height*dpr;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    color=getComputedStyle(panel).getPropertyValue('--jet');
    panel.classList.add('jumping');
    jump.querySelector('span').textContent='跃迁中';
    jump.disabled=true;
    start=performance.now();frame=requestAnimationFrame(fly);
  };
  new MutationObserver(reset).observe(document.body,{attributes:true,attributeFilter:['data-section','data-ship','class']});
  reset();
})();
