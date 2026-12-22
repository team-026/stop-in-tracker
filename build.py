import json,sys,re
src=sys.argv[1] if len(sys.argv)>1 else '/mnt/project-files/stop-in-tracker/stop-in-tracker-local.html'
out=sys.argv[2] if len(sys.argv)>2 else 'index.html'
cfg=json.load(open('config.json')) if __import__('os').path.exists('config.json') else {"url":"","key":""}
s=open(src).read()
# the local copy carries its own copy of the design between these markers; the website gets a fresh one below
s=re.sub(r'<!--FLOW-->.*?<!--/FLOW-->','',s,flags=re.S)
assert 'window.__FLOW__=' in s,'run flow/patch_hook.py on the app source first'
i=s.index('window.__SEED__=');j=i+len('window.__SEED__=')
_,end=json.JSONDecoder().raw_decode(s,j)
assert s[end]==';'
s=s[:i]+s[end+1:]
a=s.index('<script>/* Local copy:');b=s.index('</script>',a)+len('</script>')
shim=open('cloud_shim.js').read()
ai=open('ai_shim.js').read() if __import__('os').path.exists('ai_shim.js') else ''
s=s[:a]+'<script>window.__SB__='+json.dumps(cfg)+';</script><script>'+shim+'</script>'+('<script>'+ai+'</script>' if ai else '')+s[b:]
s=s.replace('<title>SiteLine (local)</title>','<title>SiteLine</title><link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#07080b"><link rel="icon" href="favicon.svg" type="image/svg+xml"><link rel="alternate icon" href="siteline-192.png"><link rel="apple-touch-icon" href="siteline-touch-180.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="SiteLine">',1)
assert 'rel="manifest"' in s
t="const timer=setTimeout(()=>{if(!S.loaded)fail('Open this page from your Claude account and try again in a moment.')},10000);"
assert s.count(t)==1; s=s.replace(t,"const timer=null;")
assert '__SEED__' not in s and 'Branthaven' not in s and 'stephensons.ca' not in s, 'client data leaked'
# flow design (light/dark, menus, motion) + auto-update of open copies. Rebuild flow-all.css and flow.js with: bash flow/mk.sh
assert s.count('<body>')==1; s=s.replace('<body>','<body>'+open('flow/intro.html').read().strip(),1)  # opening logo, first thing on the page
import time
bid=time.strftime('%Y%m%d%H%M%S',time.gmtime())
css=open('flow/flow-all.css').read();fjs=open('flow/flow.js').read();gsap=open('flow/gsap.min.js').read();up=open('update_shim.js').read()
assert '</style' not in css and '</script' not in fjs+up+gsap
k=s.rindex('</body>')
s=s[:k]+'<style id="flowTheme">'+css+'</style><script>'+gsap+'</script><script>'+fjs+'</script><script>window.__BUILD__="'+bid+'";</script><script>'+up+'</script>'+s[k:]
if out=='index.html':open('version.json','w').write(json.dumps({'v':bid})+'\n')
open(out,'w').write(s);print(len(s),bid)
