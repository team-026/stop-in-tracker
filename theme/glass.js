/* Dark glass theme: font, dark versions of colours set inline by scripts, and (laptop only) 3D tilt + sheen. */
(function(){
  var root=document.documentElement,KEY='stopin.glassMode',mode='dark';
  try{mode=localStorage.getItem(KEY)==='light'?'light':'dark'}catch(e){}
  root.classList.add('glass',mode==='light'?'glight':'gdark');
  function isDark(){return root.classList.contains('glass')&&root.classList.contains('gdark')}
  function setMode(m){if(m===mode)return;mode=m;try{localStorage.setItem(KEY,m)}catch(e){}
    root.classList.add('gswitching');root.classList.toggle('gdark',m==='dark');root.classList.toggle('glight',m==='light');
    setTimeout(function(){root.classList.remove('gswitching')},450);paint()}
  function paint(){var a=document.querySelectorAll('.gtoggle');for(var i=0;i<a.length;i++){var b=a[i].querySelectorAll('button');b[0].setAttribute('aria-pressed',mode==='light');b[1].setAttribute('aria-pressed',mode==='dark')}}
  function mk(){var tg=document.createElement('div');tg.className='gtoggle';tg.setAttribute('role','group');tg.setAttribute('aria-label','Light or dark mode');
    tg.innerHTML='<button type="button" data-m="light" title="Light mode" aria-label="Light mode">☀︎<span> Light</span></button><button type="button" data-m="dark" title="Dark mode" aria-label="Dark mode">☾<span> Dark</span></button>';
    tg.addEventListener('click',function(e){var b=e.target.closest('button');if(b)setMode(b.getAttribute('data-m'))});return tg}
  function addToggle(){['.top','.mbrand'].forEach(function(q){var el=document.querySelector(q);if(el&&!el.querySelector('.gtoggle'))el.appendChild(mk())});paint()}
  try{var fl=document.createElement('link');fl.rel='stylesheet';fl.href='https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';document.head.appendChild(fl)}catch(e){}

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
  function start(){addToggle();setInterval(addToggle,2000);sweep(document.body);mo.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['style']})}
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
  new MutationObserver(function(){if(isDark())sweep(document.body);else{var a=document.querySelectorAll('[style]');for(var i=0;i<a.length;i++)restore(a[i])}}).observe(root,{attributes:true,attributeFilter:['class']});

  if(!matchMedia('(hover:hover) and (pointer:fine)').matches||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  var SEL='.scard,.kpi,.swc,.mapcard,details.cust:not([open])',cur=null,raf=0,ev=null;
  function reset(el){el.style.transform='';el.style.removeProperty('--spec')}
  function frame(){raf=0;if(!cur||!ev)return;var r=cur.getBoundingClientRect(),x=(ev.clientX-r.left)/r.width,y=(ev.clientY-r.top)/r.height;
    var k=r.width>520?1.5:5;
    cur.style.setProperty('--mx',(x*100).toFixed(1)+'%');cur.style.setProperty('--my',(y*100).toFixed(1)+'%');cur.style.setProperty('--spec','.13');
    cur.style.transform='perspective(900px) rotateX('+((.5-y)*k).toFixed(2)+'deg) rotateY('+((x-.5)*k).toFixed(2)+'deg) translateY(-3px)'}
  document.addEventListener('pointermove',function(e){
    if(!root.classList.contains('glass'))return;
    var t=e.target.closest&&e.target.closest(SEL);
    if(t!==cur){if(cur)reset(cur);cur=t}
    if(!cur)return;ev=e;if(!raf)raf=requestAnimationFrame(frame)},{passive:true});
  document.addEventListener('pointerleave',function(){if(cur){reset(cur);cur=null}},true);
  document.addEventListener('pointerdown',function(){if(cur){reset(cur);cur=null}},true);
})();
/* open animation only when the person opens a section, not every time the app redraws it */
(function(){document.addEventListener('click',function(e){var s=e.target.closest&&e.target.closest('summary');if(!s)return;var d=s.parentElement;if(!d||d.tagName!=='DETAILS')return;d.classList.add('glAnim');setTimeout(function(){d.classList.remove('glAnim')},600)},true)})();
