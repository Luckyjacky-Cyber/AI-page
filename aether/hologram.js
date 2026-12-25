(() => {
  'use strict';
  const $=q=>document.querySelector(q);
  const hulls=[...document.querySelectorAll('.craft')];
  const fleet=window.aetherFleet;
  const dialog=$('#hologram'), launcher=$('#show-holo'), hull=$('#holo-hull');
  const figure=$('#holo-figure'), plot=$('#holo-compare'), parts=$('#holo-parts');
  const canvas=$('#holo-contour'), ribs=$('#holo-ribs');
  const modes=[...dialog.querySelectorAll('[data-lens]')];
  const SVG='http://www.w3.org/2000/svg';
  const W=1774,H=887;
  // Hull stations use the original image plane. The last two numbers of each
  // station are the independent label positions on the instrument display.
  const stations=[
    [
      ['指挥舰桥',692,379,17,17,'舰桥在观测甲板上方。沈遥把最后一次对准地球的光学瞄具留在了原位。从这里望回去，太阳只剩一个像素。'],
      ['环形生态舱',1166,205,49,2,'生态环围绕中央轴缓慢旋转。四百粒种子各有一份日照表。最早亮起的那扇窗，属于地球上的清晨。'],
      ['聚变堆芯',950,413,46,91,'堆芯埋在主轴装甲下，为生态环和引擎供能。穿门前，陈砾为那台旧录音机单独留了一条供电线路。'],
      ['双列引擎',1536,259,85,78,'两列引擎沿主轴分配推力。远汐号减速时先收住外侧喷流，给刚刚归队的游隼号留出一条安静的航线。']
    ],
    [
      ['值守舰桥',1078,166,27,9,'舰桥高出装甲两层。夜班轮值时，值守员会把视野切成三格。两格看前方，一格看身后的远汐号。'],
      ['三联推进',1596,149,85,74,'三组引擎可以分别调节推力。舰体侧转时，最外侧的引擎先熄火，守望号便横在碎石带和舰队之间。'],
      ['反应堆舱',1287,292,58,94,'反应堆置于两道隔舱之间。护航时，舰上为外部照明预留了足够的电力，哪怕只有最后一台机组在运转。'],
      ['双叉舰艏',386,592,12,33,'两段舰艏分别安装了探测阵列。比对碎石掠过两端的时刻，导航员便能算出它下一秒会落在哪里。']
    ],
    [
      ['侦察前舱',438,611,13,31,'两排座椅沿中轴排开。副驾驶可以关掉舱内所有屏幕，在全黑中辨认最微弱的星光。'],
      ['拾音阵列',1009,174,38,5,'两翼的传感器记录舰壳上细微的振动。全舰静默十七秒后，林弦第一次在曲线里认出了潮水的节拍。'],
      ['微型堆芯',877,431,45,92,'紧凑的能源舱收在两翼之间。引擎关闭后，仪器只靠储能单元运转，连冷却泵也会停下。'],
      ['双联推进',1532,264,82,89,'两台推进器独立点火。游隼号飞回编队时，紫色尾焰总会一长一短地亮两次。那是十八个人报平安的方式。']
    ]
  ];
  // Deliberately traced structural rails, cross ribs and pressure vessels. These
  // remain readable even when an offline origin blocks pixel access to the PNG.
  const drawings=[
    [
      'M24 764 269 592 510 465 678 378 836 344 1040 302 1158 316 1102 421 916 502 678 631 337 687Z',
      'M24 764 172 683 524 571 766 496 1025 397 1159 316 M172 683 387 529 627 411 836 344 M148 707 591 611 936 454 1120 378 M264 593 311 632 380 662 M422 506 468 566 541 620 M620 407 660 493 706 568 M755 366 798 458 833 534',
      'M455 502 482 480 626 445 669 428 648 451 512 496Z M547 430 646 393 726 389 666 426Z M654 379 681 364 722 364 748 384 707 394 662 393Z M722 372 738 279 751 377',
      'M870 382 1034 323 1100 330 1086 381 908 451Z M830 353 882 361 916 444 895 500 M839 351 868 338 901 350',
      'M1292 235 1433 187 1543 176 1471 245 1313 312 M1319 188 Q1433 109 1606 95 L1685 94 Q1704 143 1441 188Z M1368 185 Q1427 116 1685 95 M1382 310 Q1510 215 1657 200 L1708 196 Q1742 245 1475 311Z M1383 310 1513 271 1710 202',
      'M1021 155 1067 294 1093 293 1061 171 M1084 292 1114 179 1130 191 1096 309 M1102 414 1137 526 1151 520 1121 398 M1124 395 1197 435 1193 418 1136 372 M913 254 1021 308 1036 299 936 253'
    ],
    [
      'M19 621 57 563 300 438 428 378 695 264 837 209 952 180 1296 126 1744 271 1697 333 1423 451 1112 594 795 687 302 812 229 794 246 674 282 620 948 311 825 345 548 460 281 576 242 708 102 772 55 740Z',
      'M19 621 104 646 157 587 610 417 947 252 M58 567 154 590 M21 650 102 673 243 617 M102 647 88 755 M231 793 279 785 326 696 364 628 749 478 960 423 1193 357 1492 301 1735 269 M244 674 321 690 543 622 1078 442 1317 391 1494 321 M328 725 754 600 1298 410 1481 341 M286 618 365 629',
      'M384 566 469 586 547 653 531 750 M519 507 598 535 667 604 648 713 M772 396 879 421 916 489 904 643 M966 323 1118 406 1131 469 1107 588 M1319 225 1443 262 1474 333 1450 426',
      'M943 237 966 192 1131 163 1281 184 1347 223 1231 262 992 256Z M952 162 1049 133 1217 131 1228 160 1152 192 994 190Z M985 166 1096 177 1204 153 M1091 135 1098 75 1150 83 1160 131 M1122 122 1122 35 M1144 122 1143 33',
      'M1208 129 1260 73 1446 55 1491 101 1432 161Z M1400 172 1457 101 1575 81 1616 126 1601 168 1512 209Z M1534 228 1570 161 1700 128 1743 159 1755 203 1730 245 1654 279Z M1604 159 1704 175 1731 234 M1555 214 1662 238 1695 179'
    ],
    [
      'M25 856 Q212 755 427 571 L738 414 850 349 1105 273 1288 312 1435 414 1287 467 1049 524 596 654Z',
      'M28 854 351 655 407 602 491 570 546 564 510 619 410 649 351 655 M338 661 693 508 934 430 1099 385 1261 360 M433 683 683 579 868 500 1012 425 1280 359 M568 591 713 485 837 401 1018 332 1260 360 M459 676 658 602 844 531 1041 479',
      'M613 482 Q746 388 757 292 L693 316 Q853 139 1428 23 Q1000 99 1061 252 L1134 256 Q878 297 789 391Z M713 405 Q866 226 818 247 Q1001 107 1424 24 M800 370 Q909 309 968 287 L993 172 M694 315 Q811 239 1050 226 M750 356 989 258 1062 254',
      'M852 539 1163 427 Q1778 393 1714 121 Q1870 398 1362 622 Q1604 494 1245 522 L1033 550Z M970 508 Q1447 414 1574 512 Q1722 356 1715 124 M1198 435 Q1574 480 1695 296 M1111 460 1211 501 M1266 417 1377 495 M1552 350 1642 423',
      'M1078 325 Q1202 163 1358 191 Q1444 242 1264 316Z M1284 191 Q1372 222 1308 303 M1243 353 Q1406 199 1525 234 Q1635 288 1382 378Z M1481 232 Q1566 281 1470 342'
    ]
  ];
  let selected=0, mode='scan', focused=0, serial=0;
  const entry=()=>Number(document.body.dataset.ship);
  const btn=(text,fn)=>{
    const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;return b;
  };
  function vector(tag,props,parent){
    const node=document.createElementNS(SVG,tag);
    for(const [attr,v] of Object.entries(props))node.setAttribute(attr,v);
    parent.append(node);
    return node;
  }
  function structure(i){
    ribs.replaceChildren();
    for(const d of drawings[i])vector('path',{d},ribs);
    if(i===0){
      const ring=vector('g',{transform:'translate(1094 344) rotate(-22)'},ribs);
      for(const r of [1,.97,.91,.84,.75])vector('ellipse',{rx:225*r,ry:253*r},ring);
      for(let j=0;j<60;j++){
        const a=j*Math.PI/30,u=Math.cos(a),v=Math.sin(a);
        vector('line',{x1:u*170,y1:v*190,x2:u*224,y2:v*252},ring);
      }
    }
  }
  // A local edge pass picks up seams, glazing and fine details missing from
  // the structural vector drawing. It runs once per ship, never per frame.
  const contours=new Map();
  function outline(img,i){
    if(contours.has(i))return contours.get(i);
    const scratch=document.createElement('canvas');
    const width=scratch.width=W,height=scratch.height=H;
    const brush=scratch.getContext('2d',{willReadFrequently:true});
    if(!brush)return;
    brush.drawImage(img,0,0,width,height);
    const src=brush.getImageData(0,0,width,height), p=src.data;
    const v=new Uint8Array(width*height);
    for(let j=0;j<v.length;j++){
      const k=j*4;
      v[j]=(p[k]*.29+p[k+1]*.55+p[k+2]*.16)*p[k+3]/255;
    }
    for(let k=width+1;k<v.length-width-1;k++){
      const x=v[k+1]-v[k-1],y=v[k+width]-v[k-width];
      const edge=Math.abs(x)+Math.abs(y);
      const j=k*4;
      const bright=Math.min(255,Math.max(0,edge-7)*2.45+v[k]*.18);
      p[j]=61+bright*.46;p[j+1]=166+bright*.31;p[j+2]=211+bright*.17;
      p[j+3]=bright;
    }
    contours.set(i,src);
    return src;
  }
  async function wire(i){
    const n=++serial;
    canvas.hidden=true;
    try{
      await hull.decode();
      if(n!==serial || !dialog.open || i!==selected)return;
      const image=outline(hull,i);
      if(!image)return;
      canvas.getContext('2d').putImageData(image,0,0);
      canvas.hidden=false;
    }catch{
      // The vector rails still work on restrictive file:// origins.
    }
  }
  const compact=matchMedia('(max-width:670px)');
  const mobileLabels=[
    [[20,-10],[68,-10],[34,110],[81,110]],
    [[65,-10],[82,110],[42,110],[18,-10]],
    [[19,-10],[62,-10],[34,110],[80,110]]
  ];
  // Only reposition the labels. The pins always belong to the hull plane.
  compact.addEventListener('change',()=>{
    if(!dialog.open)return;
    parts.replaceChildren();
    stations[selected].forEach((item,j)=>label(parts,item,j,false));
    if(mode!=='orbit')focusPart(focused);
  });
  function label(parent,stat,j,isPreview){
    const [name,x,y]=stat;
    const [u,v]=!isPreview&&compact.matches?mobileLabels[selected][j]:stat.slice(3,5);
    const group=document.createElement('div');
    group.className='holo-lead';
    const marker=vector('svg',{viewBox:'0 0 1000 500',preserveAspectRatio:'none','aria-hidden':'true'},group);
    const px=x/W*1000,py=y/H*500,tx=u*10,ty=v*5;
    const sign=px>tx?1:-1;
    const elbowX=px-sign*Math.min(Math.abs(px-tx)*.54,Math.abs(py-ty)*.82);
    vector('path',{d:'M'+px+' '+py+'L'+elbowX+' '+ty+'H'+tx},marker);
    vector('circle',{cx:px,cy:py,r:9},marker);
    vector('circle',{cx:px,cy:py,r:3.6,fill:'currentColor'},marker);
    const tag=isPreview?document.createElement('span'):btn(name,()=>focusPart(j));
    tag.textContent=name;
    tag.className='part-label';
    tag.style.left=u+'%';tag.style.top=v+'%';
    if(!isPreview){
      tag.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')focusPart(j);});
      tag.addEventListener('focus',()=>focusPart(j));
      const hit=btn('',()=>focusPart(j));
      hit.tabIndex=-1;hit.className='part-pin';
      hit.setAttribute('aria-label','定位'+name);
      hit.style.left=(x/W*100)+'%';hit.style.top=(y/H*100)+'%';
      hit.onpointerenter=e=>{if(e.pointerType!=='touch')focusPart(j);};
      group.append(hit);
    }
    group.append(tag);
    parent.append(group);
  }
  function focusPart(j){
    if(mode==='scale')return;
    focused=j;
    const [title,,,,,text]=stations[selected][j];
    const data=fleet[selected];
    for(const [idx,lead] of [...parts.children].entries()){
      lead.classList.toggle('active',idx===j);
      lead.querySelector('.part-label').setAttribute('aria-pressed',String(idx===j));
    }
    $('#holo-index').textContent=data.name+'　/　'+data.length+' m　·　0'+(j+1);
    $('#holo-system').textContent=title;
    $('#holo-copy').textContent=text;
  }
  function browse(i,driveFirst=false){
    selected=i;
    focused=0;
    if(mode==='scale')mode='scan';
    canvas.hidden=true;++serial;
    hull.src=hulls[i].querySelector('img').src;
    hull.alt=fleet[i].name+' · 舰体结构';
    structure(i);
    parts.replaceChildren();
    stations[i].forEach((item,j)=>label(parts,item,j,false));
    setMode(mode,driveFirst);
  }
  function setMode(next,driveFirst=false){
    mode=next;
    dialog.dataset.lens=mode;
    const compare=mode==='scale', orbital=mode==='orbit';
    for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.lens===mode));
    [...$('#holo-list').children].forEach((button,i)=>button.setAttribute('aria-pressed',String(!compare&&i===selected)));
    plot.hidden=!compare;
    figure.hidden=compare||orbital;
    $('#observatory').hidden=!orbital;
    if(orbital){
      window.aetherOrbit.enter(selected,stations[selected].map(row=>row[0]),i=>focusPart(i),driveFirst?[3,1,3][selected]:-1);
      return;
    }
    window.aetherOrbit.leave();
    if(!compare){
      if(mode==='wire'||mode==='scan')wire(selected);
      focusPart(focused);return;
    }
    $('#holo-index').textContent='AE—01　/　AE—07　/　AE—12';
    $('#holo-system').textContent='同一把标尺';
    $('#holo-copy').textContent='两艘守望号首尾相接，离远汐号的舰尾还差 20 米。在这段距离里，游隼号的飞行员就要完成最后一次对接修正。';
  }
  // For the comparison, rotate the three longitudinal axes to horizontal.
  // The projected nose and stern endpoints define the scaled width, not the
  // dimensions of the image or the (sometimes much longer) wingtip span.
  const axes=[
    [12,731,1697,121],
    [48,727,1723,86],
    [28,865,1725,134]
  ];
  function scaleModel(row,i){
    const [ax,ay,bx,by]=axes[i], dx=bx-ax,dy=by-ay;
    const len=Math.hypot(dx,dy),angle=-Math.atan2(dy,dx);
    const art=document.createElement('img');
    art.alt='';art.src=hulls[i].querySelector('img').src;
    // Center the measured projection above its dimension line.
    art.style.width=(100*W/len)+'%';
    art.style.left=(-100*ax/len)+'%';
    art.style.top='calc(50% - 5px)';
    art.style.transformOrigin=(ax/W*100)+'% '+(ay/H*100)+'%';
    art.style.transform='translateY('+(-ay/H*100)+'%) rotate('+angle+'rad)';
    const base=document.createElement('div');
    base.className='scale-render';base.style.width=(100*fleet[i].length/860)+'%';
    base.append(art);
    row.append(base);
  }
  fleet.forEach((ship,i)=>{
    const choice=btn(ship.name,()=>browse(i));
    $('#holo-list').append(choice);
    const row=btn('',()=>{browse(i);choice.focus({preventScroll:true});});
    const name=document.createElement('span'),length=document.createElement('b');
    name.textContent=ship.name;length.textContent=ship.length+' m';name.append(length);
    row.append(name);
    const box=document.createElement('div');box.className='scale-box';
    scaleModel(box,i);row.append(box);
    $('.scale-ships').append(row);
    const preview=document.createElement('div');
    preview.className='holo-overlay';
    stations[i].forEach((item,j)=>label(preview,item,j,true));
    hulls[i].append(preview);
  });
  modes.forEach(button=>button.onclick=()=>setMode(button.dataset.lens));
  function open(shipIndex,driveFirst=false){
    if(dialog.open||document.body.classList.contains('immersive'))return;
    mode='orbit';
    dialog.showModal();
    browse(Number.isInteger(shipIndex)?shipIndex:entry(),driveFirst===true);
    dialog.scrollTop=0;
  }
  launcher.onclick=()=>open();
  $('.vessel').addEventListener('click',open);
  dialog.querySelector('.close').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    window.aetherOrbit.leave();
    serial++;
    if(selected!==entry() && mode!=='scale')$('#ship-tab-'+selected).click();
    launcher.focus({preventScroll:true});
  });
  const requested=['tide','sentinel','swift'].indexOf(new URLSearchParams(location.search).get('view'));
  if(requested!==-1&&location.hash==='#fleet'){
    const initial=()=>{
      if(location.hash!=='#fleet'||$('dialog[open]'))return;
      if(entry()!==requested)$('#ship-tab-'+requested).click();
      open(requested,new URLSearchParams(location.search).get('part')==='drive');
    };
    if(document.readyState==='complete')initial();
    else window.addEventListener('load',initial,{once:true});
  }
})();

