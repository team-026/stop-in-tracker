import sys
s=open(sys.argv[1]).read()
old="  if(!localStorage.getItem(KEY))persist();";assert s.count(old)==1
s=s.replace(old,"  try{if(!localStorage.getItem(KEY))persist()}catch(e){}")
s=s.replace("alert('Could not save on this computer: '+e.message)","console.warn(e)")
s=s.replace('window.claude','window.__localClaude')
t='<title>Stop-In Tracker (style test)</title>';assert t in s
s=s.replace(t,t+'<meta name="claude:search" content="A style test of a job-site stop-in tracker with a dark frosted-glass look, using made-up sample sites and customers. Click through the tabs, open sites and forms to try the new hover, depth and motion effects, and switch back to the old light look to compare.">',1)
open(sys.argv[2],'w').write(s)
