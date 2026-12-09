import json,sys,re
src='/mnt/project-files/stop-in-tracker/stop-in-tracker-local.html'
cfg=json.load(open('config.json')) if __import__('os').path.exists('config.json') else {"url":"","key":""}
s=open(src).read()
i=s.index('window.__SEED__=');j=i+len('window.__SEED__=')
_,end=json.JSONDecoder().raw_decode(s,j)
assert s[end]==';'
s=s[:i]+s[end+1:]
a=s.index('<script>/* Local copy:');b=s.index('</script>',a)+len('</script>')
shim=open('cloud_shim.js').read()
ai=open('ai_shim.js').read() if __import__('os').path.exists('ai_shim.js') else ''
s=s[:a]+'<script>window.__SB__='+json.dumps(cfg)+';</script><script>'+shim+'</script>'+('<script>'+ai+'</script>' if ai else '')+s[b:]
s=s.replace('<title>Stop-In Tracker (local)</title>','<title>Stop-In Tracker</title><link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#191a18"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="apple-touch-icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Stop-Ins">',1)
assert 'rel="manifest"' in s
t="const timer=setTimeout(()=>{if(!S.loaded)fail('Open this page from your Claude account and try again in a moment.')},10000);"
assert s.count(t)==1; s=s.replace(t,"const timer=null;")
assert '__SEED__' not in s and 'Branthaven' not in s and 'stephensons.ca' not in s, 'client data leaked'
# glass theme (light/dark switch) + auto-update of open copies
import time
bid=time.strftime('%Y%m%d%H%M%S',time.gmtime())
css=open('theme/glass-all.css').read();gjs=open('theme/glass.js').read();up=open('update_shim.js').read()
assert '</style' not in css and '</script' not in gjs+up
k=s.rindex('</body>')
s=s[:k]+'<style id="glassTheme">'+css+'</style><script>'+gjs+'</script><script>window.__BUILD__="'+bid+'";</script><script>'+up+'</script>'+s[k:]
open('version.json','w').write(json.dumps({'v':bid})+'\n')
open('index.html','w').write(s);print(len(s),bid)
