/* SiteLine service worker: lets the site install as an app and open without signal.
   The page is fetched fresh when online (network first); data always goes straight to the database. */
var CACHE='siteline-v1',SHELL=['./','./index.html','./manifest.webmanifest','./siteline-192.png','./siteline-512.png','./siteline-touch-180.png','./favicon.svg'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(SHELL)}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(x){return x!==CACHE}).map(function(x){return caches.delete(x)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){var r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  if(/version\.json/.test(r.url))return; /* update checks always go to the network */
  var nav=r.mode==='navigate'||/\/(index\.html)?$/.test(new URL(r.url).pathname);
  e.respondWith((nav?fetch(r.url,{cache:'no-cache',credentials:'same-origin'}):fetch(r)).then(function(res){if(res.ok){var cp=res.clone();caches.open(CACHE).then(function(c){c.put(r,cp)})}return res}).catch(function(){return caches.match(r).then(function(m){return m||caches.match('./index.html')})}))});
