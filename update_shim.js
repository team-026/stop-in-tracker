/* Auto-update: when a new version of the site is published, every open copy (browser tabs and the installed app)
   reloads itself to pick it up. It never reloads while a window or form is open or something is being typed;
   it waits for a safe moment, or the person can tap "Refresh now". */
(function(){
  var cur=window.__BUILD__;if(!cur||!/^https?:/.test(location.protocol))return;
  var pending=false,last=0,bar=null;
  function busy(){
    if(window.__callBusy&&window.__callBusy())return true; /* listening to a call, or still writing one up */
    if(document.querySelector('.drawer:not([hidden]),.sitewin:not([hidden]),#authWrap:not([hidden])'))return true;
    var a=document.activeElement;if(a&&a!==document.body&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return true;
    var t=document.querySelectorAll('textarea');for(var i=0;i<t.length;i++)if(t[i].value.trim()&&t[i].getClientRects().length)return true;
    var f=document.querySelectorAll('body>div[style*="position:fixed"]');for(var j=0;j<f.length;j++)if(f[j].getClientRects().length&&f[j].querySelector('form,input,textarea'))return true;
    return false}
  function showBar(){if(bar)return;bar=document.createElement('div');bar.id='updBar';
    bar.setAttribute('style','position:fixed;left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top,0px));z-index:6000;display:flex;gap:10px;align-items:center;padding:8px 10px 8px 14px;border-radius:12px;background:rgba(24,31,41,.94);color:#fff;font:600 13.5px system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.16)');
    bar.innerHTML='<span>✨ A new version is ready</span>';var b=document.createElement('button');b.type='button';b.textContent='Refresh now';
    b.setAttribute('style','all:unset;cursor:pointer;background:#e2402b;color:#fff;padding:5px 11px;border-radius:8px;font:600 13px system-ui,sans-serif');
    b.onclick=function(){location.reload()};bar.appendChild(b);document.body.appendChild(bar)}
  var want=null;
  function go(){/* guard against a reload loop if the server still hands out the old page for a few minutes */
    try{var g=JSON.parse(sessionStorage.getItem('stopin.updTry')||'null');if(g&&g.v===want&&Date.now()-g.t<300000){showBar();return}
      sessionStorage.setItem('stopin.updTry',JSON.stringify({v:want,t:Date.now()}))}catch(e){}
    location.reload()}
  function apply(){if(pending&&!busy())go();else if(pending&&!document.hidden)showBar()}
  function check(force){var now=Date.now();if(!force&&now-last<30000)return;last=now;
    fetch('version.json?t='+now,{cache:'no-store'}).then(function(r){return r.ok?r.json():null}).then(function(j){if(j&&j.v&&j.v!==cur){pending=true;want=j.v;apply()}}).catch(function(){})}
  setInterval(function(){if(!document.hidden)check()},120000);
  setInterval(function(){if(pending)apply()},15000);
  document.addEventListener('visibilitychange',function(){if(document.hidden){if(pending&&!busy())go()}else check(true)});
  window.addEventListener('focus',function(){check()});
  window.addEventListener('online',function(){check(true)});
  setTimeout(function(){check(true)},20000);
})();
