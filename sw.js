/* Opens SiteLine without signal. The page is fetched fresh when online; files under assets/ never change, so they come from the device.
   Your records always go straight to the database and are never kept here. */
var PRE="siteline-app-",CACHE=PRE+"20261229210605",SHELL=["./", "./manifest.webmanifest", "./siteline-192.png", "./favicon.svg", "./assets/MenuBottomSheet-BHXNARqy.js", "./assets/MenuBottomSheetActionList-CoF6mgS1.js", "./assets/SwipeActionsLayer-C6B4Wsja.js", "./assets/Tooltip-CPs6ywSH.js", "./assets/cutText-B5Qrf4Be.js", "./assets/drag-measure-CtQ_ivuP.js", "./assets/index-BrlhM6gp.js", "./assets/index-DYcpgdcc.css", "./assets/layout-fetched-lwBy8IrC.js", "./assets/measure-CF0nZj7U.js", "./assets/rolldown-runtime-BLXQ4ufn.js", "./assets/useTooltip-Bkryhfy0.js"];
self.addEventListener('install',function(e){e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(SHELL)}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(x){return (x.indexOf(PRE)===0||x==='siteline-v1')&&x!==CACHE}).map(function(x){return caches.delete(x)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){var r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||/version\.json/.test(u.pathname))return;
  var keep=function(s){if(s.ok&&s.status===200){var c=s.clone();e.waitUntil(caches.open(CACHE).then(function(k){return k.put(r,c)}))}return s};
  if(/\/assets\//.test(u.pathname))return e.respondWith(caches.open(CACHE).then(function(c){return c.match(r)}).then(function(m){return m||fetch(r).then(keep)}));
  var nav=r.mode==='navigate';
  e.respondWith((nav?fetch(r.url,{cache:'no-cache',credentials:'same-origin'}):fetch(r)).then(keep).catch(function(){return caches.open(CACHE).then(function(c){return c.match(r).then(function(m){return m||(nav?c.match('./'):Response.error())})})}))});
