const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:850}});
await p.goto('file:///home/user/test-glass.html');await p.waitForTimeout(1200);
const all={};
for(const v of ['today','calendar','tasks','map','sites','customers','deals','competitors','reports','reps','profile','SW','ED']){
 if(v==='SW'){await p.evaluate(()=>[...document.querySelectorAll('[data-view=sites]')].find(x=>x.offsetParent).click());await p.waitForTimeout(400);await p.evaluate(()=>document.querySelector('.scard h3, .scard b, .scard').click());}
 else if(v==='ED'){await p.evaluate(()=>{const w=document.getElementById('siteWin');w.hidden=true;[...document.querySelectorAll('button')].find(x=>/New stop/.test(x.textContent)&&x.offsetParent).click()});}
 else await p.evaluate(v=>[...document.querySelectorAll('[data-view="'+v+'"]')].find(x=>x.offsetParent).click(),v);
 await p.waitForTimeout(700);
 if(v==='SW')await p.screenshot({path:'/home/user/shots/p-sw.png'});
 const r=await p.evaluate(()=>{
  const P=s=>{const m=s.match(/rgba?\(([^)]+)\)/);if(!m)return null;const a=m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);return [a[0],a[1],a[2],a.length>3?a[3]:1]};
  const L=c=>{const f=x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};
  const out=[];
  for(const e of document.querySelectorAll('body *')){
   if(!e.offsetParent&&getComputedStyle(e).position!=='fixed')continue;
   const t=[...e.childNodes].filter(n=>n.nodeType===3&&n.data.trim()).map(n=>n.data.trim()).join(' ');if(!t)continue;
   const r=e.getBoundingClientRect();if(r.bottom<0||r.top>844||r.width<2)continue;
   const cs=getComputedStyle(e);if(cs.visibility==='hidden'||+cs.opacity===0)continue;
   let fg=P(cs.color);
   // compose backgrounds from ancestors, default page base
   const stack=[];let x=e;let img=false;
   while(x){const s=getComputedStyle(x);const c=P(s.backgroundColor);if(s.backgroundImage!=='none'&&x!==document.body&&x!==document.documentElement){img=true;stack.push([24,30,38,.9])} if(c&&c[3]>0)stack.push(c);if(c&&c[3]>=.97)break;x=x.parentElement}
   let bg=[20,26,34];for(const c of stack.reverse()){bg=bg.map((v,i)=>v*(1-c[3])+c[i]*c[3])}
   fg=fg.slice(0,3).map((v,i)=>v*fg[3]+bg[i]*(1-fg[3]));
   const a=L(fg),bb=L(bg);const ratio=(Math.max(a,bb)+.05)/(Math.min(a,bb)+.05);
   if(ratio<4.5)out.push(ratio.toFixed(2)+' "'+t.slice(0,30)+'" '+e.tagName+'.'+e.className+' fg'+cs.color+' bg'+bg.map(Math.round));
  }return out});
 all[v]=r;}
for(const [k,v] of Object.entries(all)){console.log('== '+k+' ('+v.length+')');console.log([...new Set(v)].slice(0,12).join('\n'))}
await b.close()})();
