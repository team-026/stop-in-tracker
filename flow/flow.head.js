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

