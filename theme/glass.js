/* Dark glass theme: 3D tilt + light sheen that follows the pointer (laptop/desktop only). */
(function(){
  document.documentElement.classList.add('glass');
  if(!matchMedia('(hover:hover) and (pointer:fine)').matches||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  var SEL='.scard,.kpi,.swc,.mapcard,details.cust:not([open])',cur=null,raf=0,ev=null;
  function reset(el){el.style.transform='';el.style.removeProperty('--spec')}
  function frame(){raf=0;if(!cur||!ev)return;var r=cur.getBoundingClientRect(),x=(ev.clientX-r.left)/r.width,y=(ev.clientY-r.top)/r.height;
    var big=r.width>520,k=big?1.5:5;
    cur.style.setProperty('--mx',(x*100).toFixed(1)+'%');cur.style.setProperty('--my',(y*100).toFixed(1)+'%');cur.style.setProperty('--spec','.13');
    cur.style.transform='perspective(900px) rotateX('+((.5-y)*k).toFixed(2)+'deg) rotateY('+((x-.5)*k).toFixed(2)+'deg) translateY(-3px)'}
  document.addEventListener('pointermove',function(e){
    if(!document.documentElement.classList.contains('glass'))return;
    var t=e.target.closest&&e.target.closest(SEL);
    if(t!==cur){if(cur)reset(cur);cur=t}
    if(!cur)return;ev=e;if(!raf)raf=requestAnimationFrame(frame)},{passive:true});
  document.addEventListener('pointerleave',function(){if(cur){reset(cur);cur=null}},true);
  document.addEventListener('pointerdown',function(){if(cur){reset(cur);cur=null}},true);
})();
