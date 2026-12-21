/* Flow design: Rick's approved redesign (Dec 2026), drawn over the app's own pages.
   It only moves and restyles what the app already draws. Saving, sharing and every form stay the app's own code.
   Parts: 1 light/dark, 2 frame and menus, 3 search, alerts, account, backgrounds, 4 capture, 5 today, 6 motion (GSAP). */
(function(){
  'use strict';
  var root=document.documentElement,KEY='stopin.glassMode',mode='dark';
  var get=function(k){try{return localStorage.getItem(k)}catch(e){return null}},put=function(k,v){try{localStorage.setItem(k,v)}catch(e){}};
  mode=get(KEY)==='light'?'light':'dark';
  root.classList.add('glass','flow',mode==='light'?'glight':'gdark');
  function isDark(){return root.classList.contains('gdark')}
  var MOON='<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',SUN='<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3 19 19M19 5l-1.7 1.7M6.7 17.3 5 19"/>';
  var svg=function(p,w){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(w||1.8)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>'};
  function setMode(m){if(m===mode)return;mode=m;put(KEY,m);
    root.classList.add('gswitching');root.classList.toggle('gdark',m==='dark');root.classList.toggle('glight',m==='light');
    setTimeout(function(){root.classList.remove('gswitching')},400);paintMode()}
  function paintMode(){var b=document.getElementById('fMode');if(b){b.innerHTML=svg(mode==='dark'?MOON:SUN);b.setAttribute('aria-label',mode==='dark'?'Switch to light':'Switch to dark');b.title=b.getAttribute('aria-label')}
    var m=document.querySelector('meta[name=theme-color]');if(m)m.content=mode==='dark'?'#07080b':'#f9f8f6'}
  try{var fl=document.createElement('link');fl.rel='stylesheet';fl.href='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600&display=swap';document.head.appendChild(fl)}catch(e){}

  /* inline colours: light backgrounds -> tinted glass, dark text -> light text (originals kept, restored when the theme is off) */
  function hls(r,g,b){r/=255;g/=255;b/=255;var mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,h=0,s=0;if(mx!==mn){var d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h/=6}return[h,l,s]}
  function hsl(h,l,s,a){return 'hsla('+Math.round(h*360)+','+Math.round(s*100)+'%,'+Math.round(l*100)+'%,'+(a==null?1:a)+')'}
  function parse(t){var m;if((m=/^#([0-9a-f]{3,8})$/i.exec(t))){var x=m[1];if(x.length<5)x=x.replace(/./g,'$&$&');return[parseInt(x.substr(0,2),16),parseInt(x.substr(2,2),16),parseInt(x.substr(4,2),16),x.length===8?parseInt(x.substr(6,2),16)/255:1]}
    if((m=/^rgba?\(([^)]*)\)$/i.exec(t))){var p=m[1].split(/[ ,\/]+/).filter(Boolean).map(parseFloat);return[p[0],p[1],p[2],p.length>3?p[3]:1]}
    if(t==='white')return[255,255,255,1];if(t==='black')return[0,0,0,1];return null}
  var TOK=/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b/gi;
  function map(val,role){return val.replace(TOK,function(t){var c=parse(t);if(!c||c[3]<.5)return t;var q=hls(c[0],c[1],c[2]),h=q[0],l=q[1],s=q[2],neutral=s<.18||(l>.9&&s<.35);
    if(role==='bg'){if(l<=.6)return t;return neutral?'#232c38':hsl(h,.22,Math.min(s,.7),.9)}
    if(role==='fg'){if(l>=.55)return t;return neutral?hsl(.58,.97-l*.38,.14):hsl(h,Math.max(.74,1-l),Math.min(s,.9))}
    if(role==='bd'){if(l>.6)return neutral?'rgba(255,255,255,.18)':hsl(h,.6,Math.min(s,.7),.55);return t}return t})}
  function fix(el){var st=el.getAttribute('style');if(!st||el.__glSet===st)return;
    if(!/(color|background|border|--t[ck])[^;]*(#|rgb|white|black)/i.test(st)){return}
    el.__glOrig=st;var out=st.replace(/(^|;)\s*(background(?:-color)?|color|border(?:-[a-z]+)?|--tc|--tk)\s*:([^;]*)/gi,function(all,sep,prop,v){var p=prop.toLowerCase();var role=(p.indexOf('background')===0||p==='--tc')?'bg':(p==='color'||p==='--tk')?'fg':(/radius|width|style/.test(p)?null:'bd');if(!role||/url\(/.test(v))return all;return sep+prop+':'+map(v,role)});
    if(out!==st){el.__glSet=out;el.setAttribute('style',out)}else el.__glSet=st}
  function restore(el){if(el.__glOrig!=null&&el.getAttribute('style')===el.__glSet){el.__glSet=el.__glOrig;el.setAttribute('style',el.__glOrig)}}
  function sweep(n){if(!isDark())return;if(n.nodeType!==1)return;if(n.hasAttribute('style'))fix(n);var a=n.querySelectorAll('[style]');for(var i=0;i<a.length;i++)fix(a[i])}
  var mo=new MutationObserver(function(ms){if(!isDark())return;for(var i=0;i<ms.length;i++){var m=ms[i];if(m.type==='attributes')fix(m.target);else for(var j=0;j<m.addedNodes.length;j++)sweep(m.addedNodes[j])}});
  function start(){sweep(document.body);mo.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['style']})}
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
  var wasDark=null;new MutationObserver(function(){var dk=isDark();if(dk===wasDark)return;wasDark=dk;if(dk)sweep(document.body);else{var a=document.querySelectorAll('[style]');for(var i=0;i<a.length;i++)restore(a[i])}}).observe(root,{attributes:true,attributeFilter:['class']});

let uid=0;
const topoSVG=()=>{let s='<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"><g>';for(const[ox,oy]of[[380,300],[1180,640],[900,180]]){for(let r=1;r<=18;r++){let d='';for(let a=0;a<=64;a++){const t=a/64*Math.PI*2,rr=r*24+Math.sin(t*3+r*.7)*10+Math.cos(t*5+ox)*6;d+=(a?'L':'M')+(ox+Math.cos(t)*rr*1.25).toFixed(0)+','+(oy+Math.sin(t)*rr).toFixed(0)}s+=`<path class="${(r===6&&ox===380)||(r===9&&ox===1180)?'hot':''}" d="${d}Z"/>`}}return s+'</g></svg>'};
const wavesSVG=()=>{let s='<svg viewBox="0 0 1600 1000" preserveAspectRatio="none"><g>';for(let k=0;k<14;k++){let d='';for(let x=-200;x<=2000;x+=40){const y=640+k*24+Math.sin(x/180+k*.5)*38+Math.sin(x/70+k)*6;d+=(x===-200?'M':'L')+x+','+y.toFixed(0)}s+=`<path d="${d}"/>`}return s+'</g></svg>'};
const hexSVG=()=>{const id='hx'+(++uid);return `<svg><defs><pattern id="${id}" width="56" height="97" patternUnits="userSpaceOnUse"><path d="M28 0 56 16v32L28 64 0 48V16zM28 64v33"/></pattern></defs><rect width="100%" height="100%" fill="url(#${id})"/></svg>`};
const roadsSVG=()=>`<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"><path stroke-width="6" d="M-50 760C300 650 700 600 1650 520"/><path stroke-width="4" d="M560-20C600 300 700 600 760 1020"/><path stroke-width="3" d="M-50 420C400 380 900 360 1650 330"/><path stroke-width="2" d="M1100-20C1050 300 1150 600 1300 1020"/><path stroke-width="2" d="M200 1020C260 800 300 500 240-20"/>${[[620,560],[1080,350],[300,470],[1230,700],[760,250]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="5"/><circle class="p" cx="${x}" cy="${y}" r="5"/>`).join('')}</svg>`;
const embers=()=>Array.from({length:22},(_,i)=>`<b style="left:${(i*37)%100}%;--s:${2+i%3}px;--d:${9+(i*7)%11}s;--dl:-${(i*1.3).toFixed(1)}s"></b>`).join('')+'<i></i>';
const orbs=()=>[[8,12,38,'var(--acc)',18],[62,6,30,'var(--violet)',22],[70,58,42,'var(--acc-2)',26],[20,64,26,'var(--blue)',20]].map(([l,t,w,c,d])=>`<b style="left:${l}%;top:${t}%;width:${w}vmax;height:${w}vmax;--c:${c};--d:${d}s"></b>`).join('');
const BGS=[
 ['contour','Contour',topoSVG,1],['graphite','Graphite',()=>'<i></i>'],['dusk','Dusk',()=>'<i></i>',1],['glow','Red glow',()=>'<i></i><i></i>',1],
 ['mesh','Mesh',()=>'<i></i>',1],['blueprint','Blueprint',()=>'<i></i>'],['waves','Waves',wavesSVG,1],['grain','Film grain',()=>'<i></i><i></i>'],
 ['aurora','Aurora',()=>'<i></i>',1],['pinstripe','Pinstripe',()=>'<i></i><i></i>'],['halo','Halo',()=>'<i></i>',1],['spotlight','Spotlight',()=>'<i></i>',1],
 ['dust','Dust',()=>'<i></i><i></i>'],['hex','Hex grid',hexSVG],['embers','Embers',embers,1],['split','Split tone',()=>'<i></i><i></i>'],
 ['orbs','Glass orbs',orbs,1],['roads','Survey',roadsSVG],['sweep','Sweep',()=>'<i></i>',1],['plain','Plain',()=>'']
];

  /* ---------- 2 frame and menus ---------- */
  var $=function(q,r){return (r||document).querySelector(q)},$$=function(q,r){return [].slice.call((r||document).querySelectorAll(q))};
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
  var mk=function(h){var d=document.createElement('div');d.innerHTML=h;return d.firstElementChild};
  var rail=$('.rail'),main=$('main'),top=$('.top');if(!rail||!main||!top)return;
  // light mode logo: white lettering turns dark, the red leaf stays red
  document.body.insertAdjacentHTML('beforeend','<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="fLogo" color-interpolation-filters="sRGB"><feColorMatrix values="1 -.9 0 0 0 0 .1 0 0 0 0 0 .12 0 0 0 0 0 1 0"/></filter></svg>');
  var API=function(){return window.__FLOW__||{}};
  var PLUS=svg('<path d="M12 5v14M5 12h14"/>',2.4);
  var nav=function(v){return $('.nav[data-view="'+v+'"]')};
  var view=function(){var b=$('.nav[aria-current=page]');return b?b.dataset.view:'today'};
  var TITLES={calendar:['Your schedule','Calendar'],tasks:['To-dos','What customers','asked for'],notes:['Notes','Field notes'],map:['Territory','Map'],plan:['Route','Plan day'],sites:['Job sites','Sites'],customers:['Customers','Customers'],deals:['Pipeline','Deals'],competitors:['Competitors','Who’s on','your sites'],reports:['Performance','Reports'],reps:['People','Team'],profile:['Settings','My profile']};

  /* background layer */
  var layer=mk('<div class="bgl" id="fBg" aria-hidden="true"></div>');document.body.appendChild(layer);
  function setBg(k,save){var d=BGS.filter(function(b){return b[0]===k})[0]||BGS[0];layer.className='bgl b-'+d[0];layer.innerHTML=d[2]();root.dataset.bg=d[0];
    $$('.fbg').forEach(function(b){b.classList.toggle('on',b.dataset.k===d[0])});if(save)put('stopin.bg',d[0])}
  setBg(get('stopin.bg')||'contour');
  var spR=0;addEventListener('pointermove',function(e){if(root.dataset.bg!=='spotlight'||spR)return;spR=requestAnimationFrame(function(){layer.style.setProperty('--sx',e.clientX+'px');layer.style.setProperty('--sy',e.clientY+'px');spR=0})},{passive:true});

  /* side menu: the same buttons, in groups */
  [['Work',['today','calendar','tasks','notes']],['Field',['map','plan','sites','customers']],['Sales',['deals','competitors','reports']],['Team',['reps','profile']]].forEach(function(g){
    rail.appendChild(mk('<div class="fgrp"><span>'+g[0]+'</span></div>'));
    g[1].forEach(function(v){var b=nav(v);if(!b)return;[].slice.call(b.childNodes).forEach(function(n){if(n.nodeType===3&&n.textContent.trim()){var s=document.createElement('span');s.className='ftx';s.textContent=n.textContent.trim();b.replaceChild(s,n)}});b.title=b.textContent.replace(/\d+$/,'').trim();rail.appendChild(b)})});
  $$('.nav',rail).forEach(function(b){if(!b.previousElementSibling||b.compareDocumentPosition($('.fgrp',rail))&Node.DOCUMENT_POSITION_FOLLOWING)rail.appendChild(b)});
  var foot=$('.railfoot',rail);if(foot)rail.appendChild(foot);
  var brand=$('.brand2',rail);
  var cap=mk('<button type="button" class="fcap" data-f="capture" title="Capture">'+PLUS+'<span>Capture</span></button>');brand.after(cap);
  brand.appendChild(mk('<button type="button" class="fib fmenux" data-f="menu" aria-label="Close menu">'+svg('<path d="M6 6l12 12M18 6 6 18"/>')+'</button>'));
  var me=mk('<button type="button" class="fme" data-f="acct" aria-label="Account"><span class="fav"></span><span class="ftx"><b></b><small>Account and data</small></span></button>');rail.appendChild(me);
  var col=mk('<button type="button" class="nav fcollapse" data-f="mini">'+svg('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>')+'<span class="ftx">Collapse</span></button>');me.before(col);me.style.marginTop='0';col.style.marginTop='auto';
  if(get('stopin.mini')==='1')root.classList.add('fmini');

  /* top bar */
  var logo=$('.brand2 .slogo'),bar=mk('<div class="fbar"><button type="button" class="fib fmenub" data-f="menu" aria-label="All screens">'+svg('<path d="M4 7h16M4 12h16M4 17h10"/>',2)+'</button><button type="button" class="fsearch" data-f="search" aria-label="Search">'+svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>')+'<span>Search sites, customers, to-dos</span><kbd>'+(/Mac|iPad|iPhone/.test(navigator.platform||'')?'⌘':'Ctrl ')+'K</kbd></button><button type="button" class="fib" data-f="alerts" aria-label="Alerts" title="Alerts">'+svg('<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9M10 20a2.2 2.2 0 0 0 4 0"/>')+'<span class="dot" hidden></span></button><button type="button" class="fib" data-f="bgs" aria-label="Background" title="Background">'+svg('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5.5-5 4 3.5L17 13l4 3.5"/>')+'</button><button type="button" class="fib" id="fMode" data-f="mode"></button><button type="button" class="fib" data-f="acct" aria-label="Account and data" title="Account and data"><span class="fav"></span></button></div>');
  if(logo){var lg=logo.cloneNode();$('.fsearch',bar).before(lg)}
  main.prepend(bar);paintMode();
  var vb=mk('<div class="fview" hidden><span></span><button type="button" class="small" data-f="mine">Back to my dashboard</button></div>');bar.after(vb);
  var head=mk('<div class="fkick"></div>'),h1=document.createElement('h1');h1.className='fh1';h1.setAttribute('aria-hidden','true');var tbox=$('#vTitle').parentNode;tbox.prepend(head);head.after(h1);

  /* bottom bar */
  var dock=mk('<nav class="fdock" aria-label="Main screens"><i class="find"></i></nav>');
  [['today','Today'],['map','Map'],['sites','Sites'],['customers','Customers'],['tasks','To-do']].forEach(function(x){var s=$('svg',nav(x[0]));var b=mk('<button type="button" data-go="'+x[0]+'">'+x[1]+'<span class="n"></span></button>');b.prepend(s.cloneNode(true));dock.appendChild(b)});
  dock.appendChild(mk('<button type="button" class="fplus" data-f="capture" aria-label="Capture">'+PLUS+'</button>'));
  $('.app').after(dock);
  var BADGE={today:'#bToday',tasks:'#bTasks'};
  function badges(){for(var k in BADGE){var b=$(BADGE[k]),n=$('.fdock [data-go='+k+'] .n');if(b&&n)n.textContent=b.hidden?'':b.textContent}
    $('.fib .dot',bar).hidden=!!$('#bToday').hidden&&!!$('#bTasks').hidden}

  /* heading */
  function first(){var w=$('.welcome'),m=w&&/Welcome,?\s+(.+)/i.exec(w.textContent);return m?m[1].trim():''}
  function heading(v){var k,a,b;if(v==='today'){var d=new Date(),h=d.getHours(),n=first();k=d.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});a='Good '+(h<12?'morning':h<17?'afternoon':'evening')+(n?', '+n:'')+'.';b='Here’s your day.'}else{var t=TITLES[v]||['',$('#vTitle').textContent];k=t[0];a=t[1];b=t[2]}
    head.textContent=k;var html=esc(a)+(b?' <em>'+esc(b)+'</em>':'');if(h1.innerHTML!==html)h1.innerHTML=html;root.dataset.fv=v}
  function whoAmI(){var n=first(),w=$('#acctWho'),t=n||(w?w.textContent:'')||'Me';var i=t.replace(/[^A-Za-z ]/g,' ').trim().split(/\s+/).map(function(x){return x[0]}).join('').slice(0,2).toUpperCase()||'•';$$('.fav').forEach(function(e){if(e.textContent!==i)e.textContent=i});var b=$('b',me);if(b.textContent!==t)b.textContent=t}

  /* pop-ups */
  var scrim=mk('<div class="fscrim" hidden></div>');document.body.appendChild(scrim);
  var pop=mk('<div class="fpop" id="fAlerts" hidden></div>'),acct=mk('<div class="fpop" id="fAcct" hidden><div class="fkick">Account and data</div><button type="button" class="frow" data-f="profile"><i></i><span><b>My profile and sharing</b><small>Name, phone, who you share with</small></span></button><div class="fslot"></div></div>');
  document.body.appendChild(pop);document.body.appendChild(acct);
  function closePops(){pop.hidden=true;acct.hidden=true;if(!scrim.hidden){scrim.hidden=true;scrim.innerHTML='';scrim.className='fscrim'}}
  function closeMenu(){root.classList.remove('fmenu')}
  function adopt(){var b=$('#acctBar')||$('#localBar');if(b&&b.parentNode!==$('.fslot',acct))$('.fslot',acct).appendChild(b);
    var s=$('#abView');if(s){var o=s.options[s.selectedIndex],away=o&&s.selectedIndex>0;vb.hidden=!away;if(away)$('span',vb).textContent='You’re looking at '+o.textContent.trim()+'. This view is read-only.'}whoAmI()}

  /* ---------- 3 search, alerts, backgrounds ---------- */
  var res=[],sel=0;
  function searchBox(){closeMenu();closePops();scrim.hidden=false;scrim.appendChild(mk('<div class="fpal" role="dialog" aria-label="Search"><input type="search" id="fQ" autocomplete="off" placeholder="Search sites, customers, to-dos, deals, notes" aria-label="Search"><div class="res"></div></div>'));
    var q=$('#fQ');q.addEventListener('input',function(){sel=0;results(q.value)});q.addEventListener('keydown',function(e){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sel=Math.max(0,Math.min(res.length-1,sel+(e.key==='ArrowDown'?1:-1)));paintRes()}else if(e.key==='Enter'){e.preventDefault();pick(sel)}});results('');q.focus();motion.pop($('.fpal'))}
  function results(q){q=q.trim();var l=q.toLowerCase(),go=$$('.nav[data-view]',rail).map(function(b){return {g:'Screens',t:$('.ftx',b).textContent,v:b.dataset.view}}).filter(function(x){return !l||x.t.toLowerCase().indexOf(l)>=0});
    var found=[];if(l&&API().find)try{found=API().find(q)}catch(e){console.error(e)}
    var acts=CAPS.map(function(c){return {g:'Add',t:c[1],c:c[0]}}).filter(function(x){return l&&x.t.toLowerCase().indexOf(l)>=0});
    res=l?found.concat(acts,go):go;res=res.slice(0,40);paintRes()}
  function paintRes(){var g='',box=$('.fpal .res');if(!box)return;box.innerHTML=res.map(function(r,i){var h=r.g!==g?'<div class="fkick">'+esc(r.g)+'</div>':'';g=r.g;return h+'<button type="button" class="frow'+(i===sel?' sel':'')+'" data-pick="'+i+'"><span><b>'+esc(r.t)+'</b>'+(r.s?'<small>'+esc(r.s)+'</small>':'')+'</span></button>'}).join('')||'<div class="fkick" style="padding:18px 10px">Nothing found.</div>';var s=$('.frow.sel',box);if(s&&s.scrollIntoView)s.scrollIntoView({block:'nearest'})}
  function pick(i){var r=res[i];if(!r)return;closePops();if(r.v)nav(r.v).click();else if(r.c)capture(r.c);else API().open(r.k,r.id)}
  function alertsBox(){var was=!pop.hidden;closePops();if(was)return;var a=[];try{a=API().alerts?API().alerts():[]}catch(e){console.error(e)}
    if($('#backupNag'))a.push({t:'Time to back up your data',s:'Open Account and data, then Export data',f:'acct',c:'var(--blue)'});
    pop.innerHTML='<div class="fkick">Alerts</div>'+(a.map(function(x,i){return '<button type="button" class="frow" data-al="'+i+'" style="--c:'+(x.c||'var(--ink-3)')+'"><i></i><span><b>'+esc(x.t)+'</b>'+(x.s?'<small>'+esc(x.s)+'</small>':'')+'</span></button>'}).join('')||'<div class="fkick" style="padding:10px">You’re all caught up.</div>');pop._a=a;pop.hidden=false;motion.pop(pop)}
  function bgBox(){closeMenu();closePops();scrim.hidden=false;scrim.className='fscrim clear';scrim.appendChild(mk('<div class="fbgs" role="dialog" aria-label="Background"><header><h2>Background</h2><button type="button" class="small" data-f="bgrand">Surprise me</button><button type="button" class="small" data-f="close" aria-label="Close">Done</button></header><div class="fbgg">'+BGS.map(function(b){return '<button type="button" class="fbg'+(root.dataset.bg===b[0]?' on':'')+'" data-k="'+b[0]+'"><span class="tile"><span class="bgl thumb b-'+b[0]+'">'+b[2]()+'</span></span><b>'+b[1]+'<small>'+(b[3]?'moving':'still')+'</small></b></button>'}).join('')+'</div></div>'));motion.pop($('.fbgs'))}

  /* ---------- 4 capture: the app's own entry windows, with tabs to move between them ---------- */
  var CAPS=[['stop','New stop','#newBtn','#tpDrawer','#tpX'],['site','Quick site','#quickBtn','#qsDrawer','#qsX'],['photo','Photos or voice','#batchBtn','#batchDrawer','#btX'],['todo','To-do','#newTaskBtn','#taskDrawer','#taskX'],['deal','Deal','#newDealBtn','#dealDrawer','#dealX'],['fu','Follow-up','#calAdd','#fuDrawer','#fuX'],['cust','Customer','#newCustBtn','#ncDrawer','#ncX'],['person','Person'],['note','Note']];
  var switching=false;
  CAPS.slice(0,7).forEach(function(c){var d=$(c[3]),f=d&&$('form',d);if(!f||!f.firstElementChild)return;f.firstElementChild.after(mk('<div class="fcaps" role="tablist">'+CAPS.map(function(x,i){return (i===3?'<em></em>':'')+'<button type="button" role="tab" data-cap="'+x[0]+'" class="'+(x[0]===c[0]?'on':'')+'" aria-selected="'+(x[0]===c[0])+'">'+x[1]+'</button>'}).join('')+'</div>'))});
  function openCap(){return CAPS.filter(function(c){return c[3]&&$(c[3])&&!$(c[3]).hidden})[0]}
  function capture(k){closePops();closeMenu();var c=CAPS.filter(function(x){return x[0]===(k||'stop')})[0],o=openCap();if(o&&o[0]===c[0])return;
    switching=true;if(o)$(o[4]).click();
    if(c[0]==='person'){root.classList.remove('fcapmode');nav('reps').click();setTimeout(function(){var f=$('#repForm');f.scrollIntoView({block:'center'});$('#repName').focus()},60)}
    else if(c[0]==='note'){root.classList.remove('fcapmode');nav('notes').click();setTimeout(function(){var b=$('[data-nnew]');if(b)b.click();},60)}
    else{root.classList.add('fcapmode');if(c[2]==='#calAdd'&&API().followUp)API().followUp();else $(c[2]).click();var d=$(c[3]);if(d&&!d.hidden){var on=$('.fcaps .on',d);if(on)on.scrollIntoView({block:'nearest',inline:'center'})}}
    setTimeout(function(){switching=false;if(!openCap())root.classList.remove('fcapmode')},c[0]==='photo'?600:0)}

  /* ---------- 5 today: the day's route on a line (from the plan the app already locked in) ---------- */
  var line=mk('<div class="froute" hidden></div>');$('#todayKpis').after(line);
  function route(){var d=null;try{d=API().day?API().day():null}catch(e){console.error(e)}
    if(!d){line.hidden=true;return}
    var h='<header><span>Today’s route</span><small>'+(d.stops?d.stops.filter(function(s){return s.done}).length+' of '+d.stops.length+' visited'+(d.km?' · '+Math.round(d.km)+' km':''):'No route planned yet')+'</small><button type="button" class="small" data-go="plan">'+(d.stops?'Open plan':'Plan my day')+'</button></header>';
    if(d.stops&&d.stops.length){var nx=true;h+='<div class="fline">'+d.stops.map(function(s){var c=s.done?'done':nx?'next':'';if(!s.done)nx=false;return '<div class="fstop '+c+'"><i></i><time>'+esc(s.done?'Visited':s.at||'')+'</time><b data-notag="1" data-open="'+esc(s.id)+'">'+esc(s.name)+'</b><small>'+esc(s.co)+'</small>'+(s.done?'<button type="button" class="fchk" data-open="'+esc(s.id)+'">✓ Logged</button>':'<button type="button" class="fchk" data-flog="'+esc(s.id)+'">Tap to check in</button>')+'</div>'}).join('')+'</div>'}
    if(line._h!==h){var sl=$('.fline',line),x=sl?sl.scrollLeft:null;line._h=h;line.innerHTML=h;var n=$('.fline',line);if(n)n.scrollLeft=x!=null?x:0}line.hidden=false}

  /* ---------- 6 motion (GSAP): only after a tap, only moves and fades, steps down on a slow device ---------- */
  var gs=window.gsap,calm=matchMedia('(prefers-reduced-motion:reduce)'),lite=false,slow=0,CLR='transform,opacity,visibility';
  var onScreen=function(e){var r=e.getBoundingClientRect();return r.height&&r.top<innerHeight&&r.bottom>0};
  var motion={on:function(){return !!gs&&!calm.matches},
    rise:function(list,o){if(!motion.on()||lite)return;o=o||{};var t=(typeof list==='string'?$$(list):list).filter(onScreen).slice(0,o.max||12);if(!t.length)return;gs.fromTo(t,{x:o.x||0,y:o.y==null?14:o.y,opacity:0},{x:0,y:0,opacity:1,duration:.42,ease:'power3.out',stagger:.028,delay:o.delay||0,overwrite:true,clearProps:CLR})},
    pop:function(e){if(!e||!motion.on())return;gs.fromTo(e,{y:lite?0:14,scale:lite?1:.97,opacity:0},{y:0,scale:1,opacity:1,duration:lite?.18:.36,ease:'power3.out',overwrite:true,clearProps:CLR})},
    mark:function(jump){var i=$('.find',dock),b=$('[data-go="'+view()+'"]',dock);if(!dock.offsetWidth)return;var x=b?b.offsetLeft+b.offsetWidth/2-29:0;if(!b){i.style.opacity=0;return}
      if(jump||!motion.on()||i.style.opacity==='0'){if(gs)gs.set(i,{x:x});else i.style.transform='translateX('+x+'px)';i.style.opacity=1}else{gs.to(i,{x:x,duration:.5,ease:'back.out(1.4)',overwrite:true})}},
    watch:function(){if(lite||!gs||document.hidden)return;var d=[],p=performance.now(),f=function(){var n=performance.now();d.push(n-p);p=n;if(d.length>=24){gs.ticker.remove(f);d.sort(function(a,b){return a-b});slow=d[12]>40?slow+1:0;if(slow>1){lite=true;root.classList.add('flite')}}};gs.ticker.add(f)}};
  var ORD=['today','map','sites','customers','tasks'];
  var ROWS={today:'#todayKpis>.kpi,.fstop,[data-v=today] .actcard,#todayList>*,[data-v=today] .tsec.card',calendar:'[data-v=calendar] .calcard,#calDay',tasks:'.tkbar,#tkList .tkcard',notes:'#nTabs,#nBody>*',map:'[data-v=map]>.filters,[data-v=map]>.mbar,#mSearchBar,#mapList .mapcard',plan:'.dpask,.dphours,#dpOut>*',sites:'[data-v=sites]>.filters,.sitebar,#siteList .scard',customers:'[data-v=customers]>.filters,.custadd,#custs details.cust',deals:'#dealKpis>.kpi,#board .deal',competitors:'#compBars .bar,#targets>*',reports:'#statKpis>.kpi,#weeks .wk,#pipeBars .bar,#statusBars .bar',reps:'[data-v=reps]>.filters,#team tbody tr',profile:'#meForm,#meShare,#meAcct'};
  function arrive(v,prev){motion.mark(!prev);if(!motion.on())return;var a=ORD.indexOf(prev),b=ORD.indexOf(v),dx=a>=0&&b>=0?(b>a?24:-24):0;
    motion.rise([head,h1,$('#vSub')],{x:dx,y:dx?0:10});motion.rise(ROWS[v]||[],{x:dx,y:dx?0:14,max:14,delay:.05});
    if(v==='today'&&!lite)$$('#todayKpis .kpi b').forEach(function(e,i){var t=e.textContent;if(!/^\d+$/.test(t)||t==='0')return;var o={n:0};gs.to(o,{n:+t,duration:.7,delay:i*.05,ease:'power3.out',onUpdate:function(){if(e.isConnected)e.textContent=Math.round(o.n)},onComplete:function(){if(e.isConnected)e.textContent=t}})});
    if(v==='reports'&&!lite)gs.from('#weeks .wk i',{scaleY:0,transformOrigin:'50% 100%',duration:.6,ease:'back.out(1.3)',stagger:.03,clearProps:'transform'});
    motion.watch()}
  function tick(){if(!motion.on())return;var t=mk('<div aria-hidden="true" style="position:fixed;z-index:2300;left:50%;top:42%;margin:-38px 0 0 -38px;width:76px;height:76px;border-radius:50%;background:var(--good);color:#fff;display:grid;place-items:center;pointer-events:none"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" stroke-dasharray="1" d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>');document.body.appendChild(t);
    gs.timeline({onComplete:function(){t.remove()}}).fromTo(t,{scale:.4,opacity:0},{scale:1,opacity:1,duration:.3,ease:'back.out(2.2)'}).fromTo($('path',t),{strokeDashoffset:1},{strokeDashoffset:0,duration:.28},.1).to(t,{scale:1.15,opacity:0,duration:.24,ease:'power2.in'},.7)}

  /* windows: settle in when they open, whoever opened them */
  new MutationObserver(function(ms){ms.forEach(function(m){var d=m.target;if(d.hidden){if(!switching&&!openCap())root.classList.remove('fcapmode');root.classList.toggle('fbusy',!!$('.drawer:not([hidden]),.sitewin:not([hidden])'));return}
      if(m.oldValue===null)return;root.classList.add('fbusy');var b=d.firstElementChild;if(switching&&d.classList.contains('drawer'))motion.rise($$('form>*',d).slice(2,12),{x:18,y:0});else motion.pop(b)})})
    .observe(document.body,{subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['hidden']});
  /* opening a section: its contents slide down */
  document.addEventListener('click',function(e){var s=e.target.closest&&e.target.closest('summary');if(!s)return;var d=s.parentElement;if(!d||d.tagName!=='DETAILS'||d.open)return;setTimeout(function(){if(d.isConnected&&d.open)motion.rise([].slice.call(d.children,1),{y:-8})},0)},true);
  document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.ctabs button,.seg button');if(!b)return;var h=b.closest('.swbox,details.cust,section.wrap');setTimeout(function(){if(!h)return;var p=h.id==='swBox'?$$('.swpane:not([hidden])',$('#swBox')):b.closest('.ctabs')?$$('details.cust[open] .prof>div:not([hidden])'):$$('#tkList .tkcard,#calGrid');motion.rise(p,{x:16,y:0})},0)},true);
  var tst=$('#toast');if(tst)new MutationObserver(function(){if(!tst.hidden&&/touch point (logged|saved)|visit logged|^logged/i.test(tst.textContent))tick()}).observe(tst,{attributes:true,attributeFilter:['hidden']});

  /* ---------- wiring ---------- */
  var DO={capture:function(){capture()},menu:function(){closePops();root.classList.toggle('fmenu');if(root.classList.contains('fmenu'))motion.rise('.rail>*',{max:22,y:10})},search:searchBox,alerts:alertsBox,bgs:bgBox,bgrand:function(){var k;do{k=BGS[Math.floor(Math.random()*BGS.length)][0]}while(k===root.dataset.bg);setBg(k,true);var t=$('.fbg.on');if(t)t.scrollIntoView({block:'nearest'})},
    mode:function(){setMode(mode==='dark'?'light':'dark')},mini:function(){var m=root.classList.toggle('fmini');put('stopin.mini',m?'1':'0');setTimeout(function(){dispatchEvent(new Event('resize'))},60)},
    acct:function(){var was=!acct.hidden;closePops();closeMenu();if(was)return;adopt();acct.hidden=false;motion.pop(acct)},profile:function(){closePops();nav('profile').click()},close:closePops,
    mine:function(){var s=$('#abView');if(s){s.selectedIndex=0;s.dispatchEvent(new Event('change',{bubbles:true}))}}};
  document.addEventListener('click',function(e){var t=e.target;if(!t.closest)return;
    var f=t.closest('[data-f]');if(f&&DO[f.dataset.f]){DO[f.dataset.f]();return}
    var g=t.closest('[data-go]');if(g){closePops();closeMenu();nav(g.dataset.go).click();return}
    var c=t.closest('[data-cap]');if(c){capture(c.dataset.cap);return}
    var l=t.closest('[data-flog]');if(l){API().log(l.dataset.flog);return}
    var p=t.closest('[data-pick]');if(p){pick(+p.dataset.pick);return}
    var a=t.closest('[data-al]');if(a){var x=pop._a[+a.dataset.al];closePops();if(x.f)setTimeout(DO[x.f],0);else if(x.v)nav(x.v).click();else API().open(x.k,x.id);return}
    var b=t.closest('.fbg');if(b){setBg(b.dataset.k,true);return}
    if(t.closest('.nav[data-view]'))closeMenu();
    if(t===scrim)closePops();else if(!t.closest('.fpop'))if(!pop.hidden||!acct.hidden)closePops()});
  document.addEventListener('keydown',function(e){if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();searchBox()}else if(e.key==='Escape'){closePops();closeMenu()}});
  addEventListener('resize',function(){motion.mark(true)});

  var last=null;
  window.__flowR=function(v){var changed=v!==last,prev=last;last=v;heading(v);badges();whoAmI();
    $$('[data-go]',dock).forEach(function(b){b.setAttribute('aria-current',b.dataset.go===v?'page':'false')});
    if(v==='today')route();if(changed)arrive(v,prev)};
  /* the account strip and manager switch are added after sign-in */
  new MutationObserver(adopt).observe(document.body,{childList:true});
  document.addEventListener('change',function(e){if(e.target.id==='abView')setTimeout(adopt,60)});
  setInterval(adopt,2500);adopt();window.__flowR(view());document.documentElement.classList.add('fready');
})();
