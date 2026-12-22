import os,re,sys
R='/home/user/stop-in-tracker/'
src,out=sys.argv[1:3]
s=open(src).read();s=re.sub(r'<!--FLOW-->.*?<!--/FLOW-->','',s,flags=re.S)
g=lambda f:open(R+'flow/'+f).read()
b='<!--FLOW--><style id="flowTheme">'+g('flow-all.css')+'</style><script>'+g('gsap.min.js')+'</script><script>'+g('flow.js')+'</script><!--/FLOW-->'
assert s.count('<body>')==1;s=s.replace('<body>','<body><!--FLOW-->'+g('intro.html').strip()+'<!--/FLOW-->',1)
k=s.rindex('</body>') if '</body>' in s else len(s)
open(out,'w').write(s[:k]+b+s[k:]);print(len(s),len(s)+len(b))
