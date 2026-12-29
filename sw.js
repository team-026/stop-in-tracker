/* Opens SiteLine without signal. The page is fetched fresh when online; files under assets/ never change, so they come from the device.
   Your records always go straight to the database and are never kept here. */
var PRE="siteline-app-",CACHE=PRE+"20261229155103",SHELL=["./", "./manifest.webmanifest", "./siteline-192.png", "./favicon.svg", "./assets/MenuBottomSheet-3lyjza23.js", "./assets/MenuBottomSheetActionList-CfPdk8My.js", "./assets/SwipeActionsLayer-CXAg-2gM.js", "./assets/Tooltip-BgCs1CLJ.js", "./assets/cutText-Dvt4zznA.js", "./assets/drag-measure-B25RdNL7.js", "./assets/index-6_MK4zUr.css", "./assets/index-BBBQNVOY.js", "./assets/layout-fetched-CRrJxXI4.js", "./assets/measure-5bfMRhrb.js", "./assets/rolldown-runtime-BLXQ4ufn.js", "./assets/useTooltip-CQr2c-EK.js"];
self.addEventListener('install',function(e){e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(SHELL)}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(x){return (x.indexOf(PRE)===0||x==='siteline-v1')&&x!==CACHE}).map(function(x){return caches.delete(x)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){var r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||/version\.json/.test(u.pathname))return;
  var keep=function(s){if(s.ok&&s.status===200){var c=s.clone();e.waitUntil(caches.open(CACHE).then(function(k){return k.put(r,c)}))}return s};
  if(/\/assets\//.test(u.pathname))return e.respondWith(caches.open(CACHE).then(function(c){return c.match(r)}).then(function(m){return m||fetch(r).then(keep)}));
  var nav=r.mode==='navigate';
  e.respondWith((nav?fetch(r.url,{cache:'no-cache',credentials:'same-origin'}):fetch(r)).then(keep).catch(function(){return caches.open(CACHE).then(function(c){return c.match(r).then(function(m){return m||(nav?c.match('./'):Response.error())})})}))});
