"""Add the read-only window.__FLOW__ hook to the app source (used by flow/flow.js). Safe to run twice."""
import sys
p=sys.argv[1];s=open(p).read()
if 'window.__FLOW__=' in s: print('already patched');sys.exit()
a="/* ---------- data ---------- */\nshow((location.hash||'').slice(1)||'today');"
assert s.count(a)==1
hook=r'''/* ---------- flow design hook: reads only, opens the app's own windows ---------- */
window.__FLOW__={
  day(){const t=today();if(!S.loaded||!S.stops.length)return null;const L=DP.lock;if(!dpLockLive()||L.dt!==t)return{stops:null};
    const byK=new Map(dpCands(t).map(c=>[c.k,c])),off=new Set(L.ex||[]),cs=L.keys.filter(k=>!off.has(k)).map(k=>byK.get(k)).filter(Boolean),open=cs.filter(c=>!c.visited);
    let sc=DP.res&&DP.res.locked&&DP.res.dt===t&&DP.res.order.length===open.length?DP.res.sc:null;
    if(!sc)try{const F=dpApplyOff(dpParse(L.q)),H=dpH(F);if(L.req!=null&&L.req>dpMin(H.start))H.start=dpHHMM(L.req);sc=dpSched(open,H,dpStart(H,F))}catch{sc=null}
    const at=new Map((sc?sc.rows:[]).map(r=>[r.c.k,dpClock(r.arr)]));
    return{km:sc?sc.km:0,stops:[...cs.filter(c=>c.visited),...open].map(c=>({id:c.m[0].id,name:c.head,co:c.cos.slice(0,2).join(', '),done:!!c.visited,at:at.get(c.k)||''}))}},
  find(q){const w=String(q||'').toLowerCase().split(/\s+/).filter(Boolean),hit=t=>{t=t.toLowerCase();return w.every(x=>t.includes(x))},out=[],seen=new Set();let n=0;
    for(const s of S.stops){if(n>=8)break;const m=siteOf(s),k=m[0].id;if(seen.has(k))continue;seen.add(k);const cos=[...new Set(m.map(x=>x.company).filter(Boolean))];
      if(hit([siteHead(m),siteVal(m,'siteName'),siteVal(m,'siteCon'),...cos,...m.map(x=>x.contactName||'')].join(' '))){out.push({g:'Sites',t:siteHead(m),s:cos.join(', '),k:'site',id:k});n++}}
    n=0;for(const c of customers()){if(n>=8)break;if(hit([c.name,...((c.doc&&c.doc.contacts)||[]).map(x=>(x.name||'')+' '+(x.phone||''))].join(' '))){out.push({g:'Customers',t:c.name,s:c.sites.length+' site'+(c.sites.length===1?'':'s'),k:'cust',id:c.key});n++}}
    S.tasks.filter(x=>hit([x.title,x.company,x.details].join(' '))).slice(0,6).forEach(x=>out.push({g:'To-dos',t:x.title,s:[x.company,x.status==='done'?'Done':x.due?'Due '+fmt(x.due):''].filter(Boolean).join(' · '),k:'task',id:x.id}));
    S.deals.filter(x=>hit([x.title,x.company].join(' '))).slice(0,6).forEach(x=>out.push({g:'Deals',t:x.title,s:x.company||'',k:'deal',id:x.id}));
    S.notes.filter(x=>hit([x.title,x.label,x.body].join(' '))).slice(0,6).forEach(x=>out.push({g:'Notes',t:String(x.title||x.label||x.body||'Note').split('\n')[0].slice(0,80),s:x.company||'',k:'note',id:x.id}));
    return out},
  alerts(){const t=today(),op=S.stops.filter(isOpen),od=op.filter(overdue),dt=op.filter(s=>s.nextFollow===t),tk=S.tasks.filter(x=>x.status!=='done'&&x.due&&x.due<=t),nt=S.notes.filter(x=>x.status!=='done'&&nDueCls(x.due)),out=[],pl=(n,a)=>n+' '+a+(n===1?'':'s');
    const names=l=>[...new Set(l.map(s=>s.company||s.address).filter(Boolean))].slice(0,3).join(', ');
    if(od.length)out.push({t:pl(od.length,'follow-up')+' overdue',s:names(od),v:'today',c:'var(--bad)'});
    if(dt.length)out.push({t:pl(dt.length,'follow-up')+' due today',s:names(dt),v:'today',c:'var(--acc-2)'});
    tk.slice(0,6).forEach(x=>out.push({t:x.title,s:'To-do '+(x.due<t?'overdue since '+fmt(x.due):'due today')+(x.company?' · '+x.company:''),k:'task',id:x.id,c:x.due<t?'var(--bad)':'var(--acc-2)'}));
    if(nt.length)out.push({t:pl(nt.length,'note')+' due',s:'Open Notes',v:'notes',c:'var(--violet)'});
    return out},
  open(k,id){if(k==='site')openSite(id);else if(k==='cust')goCust(id);else if(k==='task')openTask(id);else if(k==='deal')openDeal(id);else if(k==='note'){S.nOpen=id;show('notes')}},
  followUp(){openFu(null,S.cal?S.cal.sel:today())},
  log(id){openTpStop();if(!$('#tpDrawer').hidden)tpPick(id)}
};
'''
s=s.replace(a,hook+a)
b="  renderTray();\n  if(S.sw&&!$('#siteWin').hidden)swRefresh();\n}"
assert s.count(b)==1
s=s.replace(b,"  renderTray();\n  if(S.sw&&!$('#siteWin').hidden)swRefresh();\n  if(window.__flowR)try{window.__flowR(S.view)}catch(err){console.error(err)}\n}")
# switching tabs hid every contact Role list, because those also carry a data-v attribute
o="$$('[data-v]').forEach(x=>x.hidden=x.dataset.v!==v);"
assert s.count(o)==1
s=s.replace(o,"$$('section[data-v]').forEach(x=>x.hidden=x.dataset.v!==v);")
# opening Customers before the teammate list has loaded queued one full redraw per customer (90+ in a row); redraw once
o="if(!mates){window.__cloud.mates().then(()=>{if(S.view==='customers')render()});return ''}"
assert s.count(o)==1
s=s.replace(o,"if(!mates){if(!custShareBox.wait){custShareBox.wait=1;window.__cloud.mates().then(()=>{if(S.view==='customers')render()}).finally(()=>{custShareBox.wait=0})}return ''}")
open(p,'w').write(s);print('patched')
