/* Opens SiteLine without signal. The page is fetched fresh when online; files under assets/ never change, so they come from the device.
   Your records always go straight to the database and are never kept here. */
var PRE="siteline-app-",CACHE=PRE+"20261229182525",SHELL=["./", "./manifest.webmanifest", "./siteline-192.png", "./favicon.svg", "./assets/MenuBottomSheet-CQGvhvJK.js", "./assets/MenuBottomSheetActionList-BOD62wdE.js", "./assets/SwipeActionsLayer-rNRmGZ2r.js", "./assets/Tooltip-kbnjCZRY.js", "./assets/cutText-Dou-oFab.js", "./assets/drag-measure-DPpXwyu_.js", "./assets/index-3wYq0_jG.js", "./assets/index-DOEuPrxw.css", "./assets/layout-fetched-DaTp5EXP.js", "./assets/measure-D1yqyelQ.js", "./assets/rolldown-runtime-BLXQ4ufn.js", "./assets/useTooltip-B5OODVx2.js"];
self.addEventListener('install',function(e){e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(SHELL)}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(x){return (x.indexOf(PRE)===0||x==='siteline-v1')&&x!==CACHE}).map(function(x){return caches.delete(x)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){var r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||/version\.json/.test(u.pathname))return;
  var keep=function(s){if(s.ok&&s.status===200){var c=s.clone();e.waitUntil(caches.open(CACHE).then(function(k){return k.put(r,c)}))}return s};
  if(/\/assets\//.test(u.pathname))return e.respondWith(caches.open(CACHE).then(function(c){return c.match(r)}).then(function(m){return m||fetch(r).then(keep)}));
  var nav=r.mode==='navigate';
  e.respondWith((nav?fetch(r.url,{cache:'no-cache',credentials:'same-origin'}):fetch(r)).then(keep).catch(function(){return caches.open(CACHE).then(function(c){return c.match(r).then(function(m){return m||(nav?c.match('./'):Response.error())})})}))});
