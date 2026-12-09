const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();
for(const vp of [{width:1366,height:850},{width:390,height:844,m:1}]){
const p=await b.newPage({viewport:{width:vp.width,height:vp.height},isMobile:!!vp.m,hasTouch:!!vp.m});
await p.goto('file:///home/user/test-glass.html');await p.waitForTimeout(1200);await p.evaluate(()=>document.documentElement.setAttribute('data-theme','dark'));
const res=new Map();
const scan=async tag=>{const r=await p.evaluate(()=>{const P=s=>s.match(/[\d.]+/g).map(Number);const L=c=>{const f=x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};const o=[];
for(const e of document.querySelectorAll('body *')){if(!e.getClientRects().length)continue;const t=[...e.childNodes].filter(n=>n.nodeType===3&&n.data.trim()).map(n=>n.data.trim()).join(' ');if(!t)continue;const cs=getComputedStyle(e);if(cs.visibility==='hidden')continue;const c=P(cs.color);const a=c.length>3?c[3]:1;const l=L(c);if(l<.35||a<.6)o.push(e.tagName+'.'+(e.className+'').slice(0,30)+' '+cs.color+' "'+t.slice(0,25)+'"')}return o});for(const x of r)res.set(x,tag)};
const views=['today','calendar','tasks','map','sites','customers','deals','competitors','reports','reps','profile'];
for(const v of views){await p.evaluate(v=>[...document.querySelectorAll('[data-view="'+v+'"]')].find(x=>x.getClientRects().length).click(),v);await p.waitForTimeout(400);
 await p.evaluate(()=>document.querySelectorAll('details').forEach(d=>d.open=true));await p.waitForTimeout(200);await scan(v);}
await p.evaluate(()=>[...document.querySelectorAll('[data-view=sites]')].find(x=>x.getClientRects().length).click());await p.waitForTimeout(300);
await p.evaluate(()=>document.querySelector('.scard').click());await p.waitForTimeout(500);await scan('sitewin');
await p.evaluate(()=>{document.getElementById('siteWin').hidden=true;[...document.querySelectorAll('button')].find(x=>/Quick site/.test(x.textContent)&&x.getClientRects().length).click()});await p.waitForTimeout(500);await scan('quick');
console.log('=== '+vp.width);for(const [k,v] of res)console.log(v+' | '+k);await p.close();}
await b.close()})();
