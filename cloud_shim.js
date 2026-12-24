/* Online version: sign-in + Supabase storage. Stands in for the Claude services.
   Every row in the `records` table belongs to one signed-in rep (row-level security). */
(function(){
  var CFG=window.__SB__||{};var URL0=(CFG.url||'').replace(/\/$/,''),KEY=CFG.key||'';
  var SKEY='stopInTracker.session.v1';
  var sess=null;try{sess=JSON.parse(localStorage.getItem(SKEY)||'null')}catch(e){}
  function saveSess(s){sess=s;try{if(s)localStorage.setItem(SKEY,JSON.stringify(s));else localStorage.removeItem(SKEY)}catch(e){}}
  /* password-reset links come back as #access_token=...&type=recovery; grab them before the app reads the hash */
  var recovery=null;
  (function(){var h=location.hash||'';if(h.indexOf('access_token=')<0)return;var p=new URLSearchParams(h.slice(1));
    var t=p.get('access_token');if(t){recovery=p.get('type')==='recovery';saveSess({access_token:t,refresh_token:p.get('refresh_token'),expires_at:Math.floor(Date.now()/1000)+(+p.get('expires_in')||3600)})}
    history.replaceState(null,'',location.pathname+location.search+'#today')})();

  async function auth(path,body,token){var r=await fetch(URL0+'/auth/v1/'+path,{method:body===undefined?'GET':(path==='user'&&token?'PUT':'POST'),headers:Object.assign({'apikey':KEY,'Content-Type':'application/json'},token?{'Authorization':'Bearer '+token}:{}),body:body===undefined?undefined:JSON.stringify(body)});var j=null;try{j=await r.json()}catch(e){}if(!r.ok)throw new Error((j&&(j.error_description||j.msg||j.message||j.error))||('Error '+r.status));return j}
  function keep(j){saveSess({access_token:j.access_token,refresh_token:j.refresh_token,expires_at:j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600),user:j.user||(sess&&sess.user)})}
  var refreshing=null;
  async function token(){if(!sess)throw new Error('signed out');if(sess.expires_at-Date.now()/1000>90)return sess.access_token;
    refreshing=refreshing||auth('token?grant_type=refresh_token',{refresh_token:sess.refresh_token}).then(keep).finally(function(){refreshing=null});
    try{await refreshing}catch(e){saveSess(null);showLogin('Your sign-in expired. Please sign in again.');throw e}return sess.access_token}
  async function rest(method,q,body,extra,table){var t=await token();var r=await fetch(URL0+'/rest/v1/'+(table||'records')+q,{method:method,headers:Object.assign({'apikey':KEY,'Authorization':'Bearer '+t,'Content-Type':'application/json'},extra||{}),body:body?JSON.stringify(body):undefined});if(!r.ok){var m='';try{m=(await r.json()).message}catch(e){}throw new Error(m||('Error '+r.status))}return r}

  /* ---------- in-memory copy + write queue ---------- */
  var data={},subs={},uid=null,view=null,profiles=[],isMgr=false,ready=null,readyRes;ready=new Promise(function(r){readyRes=r});
  function emit(n){var docs=Object.keys(data[n]||{}).filter(function(id){return !SHR[n]||!hid(n,id)||(n==='customers'&&ovl(id))}).map(function(id){var d=n==='customers'?withMates(id,hid(n,id)?{name:data[n][id].name}:data[n][id]):data[n][id];return{id:id,data:function(){return JSON.parse(JSON.stringify(d))}}});(subs[n]||[]).forEach(function(f){try{f({docs:docs})}catch(e){console.error(e)}})}
  function emitSoon(n){setTimeout(function(){emit(n)},0)}
  var PREFIX={stops:1,deals:1,tasks:1,followups:1,mappins:1};
  /* Team list is shared by everyone (table team_shared). Falls back to per-rep rows until that table exists. */
  var SHARED={reps:1},sharedOK=false,sharedErr='';
  async function mergeShared(out,who){var rows;try{rows=await (await rest('GET','?select=coll,id,data&coll=in.(reps)&order=id',null,null,'team_shared')).json();sharedOK=true;sharedErr=''}catch(e){sharedOK=false;sharedErr=e&&e.message||'unknown error';console.warn('team_shared:',sharedErr);return}
    var own=out.reps||{},sh={},names={};rows.forEach(function(x){sh[x.id]=x.data;names[String(x.data&&x.data.name||'').trim().toLowerCase()]=1});
    if(who===uid){Object.keys(own).forEach(function(id){var d=own[id],k=String(d&&d.name||'').trim().toLowerCase();if(!k||names[k])return;names[k]=1;var nid=sh[id]?id+'_'+uid.slice(0,6):id;sh[nid]=d;queue('reps',nid,d)})}
    out.reps=sh}
  async function loadAll(){var who=view||uid,out={},from=0,size=1000;for(;;){var r=await rest('GET','?select=owner,coll,id,data&order=coll,id'+(who==='all'?'':'&owner=eq.'+who),null,{'Range':from+'-'+(from+size-1)});var rows=await r.json();rows.forEach(function(x){var c=(out[x.coll]=out[x.coll]||{});if(who!=='all')c[x.id]=x.data;else if(PREFIX[x.coll]){var d=Object.assign({},x.data);var pn=profName(x.owner);if(x.coll==='stops'&&pn)d.tags=['👤 '+pn].concat(Array.isArray(d.tags)?d.tags:[]);c[x.owner.slice(0,8)+'_'+x.id]=d}else if(!c[x.id])c[x.id]=x.data});if(rows.length<size)break;from+=size}await mergeShared(out,who);await loadForeign(out,who);return out}
  /* job sites other reps shared with me (their rows, data.shareWith lists my id) */
  var foreign={},theirs={}; /* foreign = I'm the one signed in and may edit; theirs = same list, also filled when a manager looks at a rep's dashboard */
  var SHR={stops:1,customers:1},SHRK=['stops','customers'];
  /* follow-up schedules stay personal: on someone else's shared site/customer I keep my own (saved as my 'sharefollow' rows), and theirs is left untouched */
  var FOLLOWF=['nextFollow','followEvery','followStart','followAuto','followTitle','followType','followCat','followContact','followNote'],origF={};
  function pickF(d){var o={};FOLLOWF.forEach(function(f){if(d&&d[f]!==undefined&&d[f]!=='')o[f]=d[f]});return o}
  async function loadForeign(out,who){foreign={};theirs={};overlay={};seen={};effHide={};if(!who||who==='all')return;var me=who===uid;try{var rows=await (await rest('GET','?select=owner,coll,id,data&coll=in.(stops,customers)&owner=neq.'+who+'&data->shareWith=cs.'+encodeURIComponent('["'+who+'"]'))).json();
      rows.forEach(function(x){seen[x.owner+x.coll+x.id]=1;var c=(out[x.coll]=out[x.coll]||{});if(c[x.id]){if(x.coll==='customers'){var o=x.data||{};FOLLOWF.forEach(function(f){delete o[f]});(overlay[x.id]=overlay[x.id]||[]).push({owner:x.owner,data:o})}return}var fk=x.coll+'/'+x.id,d=x.data||{},ov=out.sharefollow&&out.sharefollow[x.coll+'~'+x.id];if(ov&&ov.followAuto)ov=null; /* set by the old every-2-weeks default, not by the rep */
        origF[fk]=pickF(d);FOLLOWF.forEach(function(f){delete d[f]});if(ov)Object.assign(d,pickF(ov));c[x.id]=d;theirs[fk]=x.owner;if(me)foreign[fk]=x.owner});if(me)calcShow()}catch(e){console.warn('shared items:',e&&e.message)}}
  /* whose shared sites and customers are on screen: a per-device filter, nothing is changed in the database. hide[] lists the people switched off (my own id = my own data) */
  var effHide={},seen={};
  function showKey(){return 'stopInTracker.hide.'+uid}
  function hideList(){try{return JSON.parse(localStorage.getItem(showKey())||'[]')}catch(e){return[]}}
  function sharers(){var o={};Object.keys(theirs).forEach(function(k){o[theirs[k]]=1});Object.keys(overlay).forEach(function(k){overlay[k].forEach(function(x){o[x.owner]=1})});return Object.keys(o)}
  function calcShow(){var h=hideList(),all=[uid].concat(sharers()),off=all.filter(function(x){return h.indexOf(x)>=0});effHide={};if(off.length<all.length)off.forEach(function(x){effHide[x]=1})} /* never hide everyone, e.g. after the only person picked stopped sharing */
  function hid(n,id){return !!effHide[theirs[n+'/'+id]||uid]}
  function ovl(id){var l=(overlay[id]||[]).filter(function(o){return !effHide[o.owner]});return l.length?l:null}
  function setHide(l){try{localStorage.setItem(showKey(),JSON.stringify(l))}catch(e){}calcShow();emitSoon('stops');emitSoon('customers')}
  function showMine(){if(effHide[uid])setHide(hideList().filter(function(x){return x!==uid}))} /* something new of mine is never saved out of sight */
  function addTo(old,d){var o=clean(old);Object.keys(d).forEach(function(k){var v=d[k];if(Array.isArray(v)&&Array.isArray(o[k])){var has={};o[k].forEach(function(y){has[JSON.stringify(y)]=1});o[k]=o[k].concat(v.filter(function(y){return !has[JSON.stringify(y)]}))}else if(tv(v))o[k]=v});return o}
  /* a teammate's shared profile, before I save my own for the same company: keep the two side by side instead of writing into theirs */
  function beside(id){var fk='customers/'+id;if(!theirs[fk]||!data.customers||!data.customers[id])return;(overlay[id]=overlay[id]||[]).unshift({owner:theirs[fk],data:data.customers[id]});delete theirs[fk];delete foreign[fk];delete data.customers[id]}
  function stopped(){var x=data.settings&&data.settings.sharestop;return (x&&Array.isArray(x.ids))?x.ids:[]}
  /* the same customer kept by two reps: one profile on screen, two records in the database. overlay[id] = teammates' copies.
     withMates() adds their logged touch points and contacts, and fills account details this rep left blank; minePart() takes it all off again before saving.
     custpick/<id> holds this rep's own choices: {f:{field: owner whose value I use}, no:{field: their value I turned down}, on:{contact: 1} teammates' contacts in my list} */
  var overlay={},FILL=['rep','firstCall','secondCall'];
  function tv(v){return String(v==null?'':v).trim()}
  function conKey(c){return [c&&c.name,c&&c.email].map(function(v){return tv(v).toLowerCase()}).join('|')+'|'+tv(c&&c.phone).replace(/\D/g,'').slice(-10)}
  function conName(c){return tv(c&&c.name).toLowerCase()}
  function conId(c){return conName(c)||conKey(c)}
  function nameOf(id){if(id===uid&&view)return profName(id)||(sess&&sess.user&&sess.user.email)||'';if(id===uid){var me=data.settings&&data.settings.me;return (me&&me.name)||(sess&&sess.user&&sess.user.email)||''}return profName(id)||(function(m){return m?(m.name||m.email):''})((window.__mates||[]).find(function(x){return x.id===id}))||'a teammate'}
  function picks(id){return (data.custpick&&data.custpick[id])||{}}
  /* what a teammate has for this field, and whether it is the value on screen: 'fill' (mine is blank), 'use' (I picked theirs), 'ask' (both filled in, different, not answered) */
  function mateField(id,k,raw){var l=ovl(id);if(!l||!raw)return null;var P=picks(id),f=(P.f||{})[k],m=l.find(function(o){return tv(o.data[k])&&(!f||o.owner===f)});if(!m)return null;
    var v=tv(m.data[k]),mine=tv(raw[k]);return{owner:m.owner,name:nameOf(m.owner),value:v,mine:mine,state:f?'use':(P.no||{})[k]===v||mine.toLowerCase()===v.toLowerCase()||(mine&&k==='rep')?'':mine?'ask':'fill'}} /* each rep may well be the account rep on their own copy: that is no clash, mine stays */
  function withMates(id,raw){var l=ovl(id);if(!l||!raw)return raw;var d=clean(raw),own={};(raw.contacts||[]).forEach(function(c){own[conKey(c)]=1});
    FILL.forEach(function(k){var x=mateField(id,k,raw);if(x&&(x.state==='fill'||x.state==='use'))d[k]=x.value});
    l.forEach(function(o){var m=clean(o.data);
      if((m.touches||[]).length)d.touches=(d.touches||[]).concat(m.touches.map(function(t){t._mate=o.owner;return t}));
      var add=(m.contacts||[]).filter(function(c){return !own[conKey(c)]}).map(function(c){c._mate=o.owner;c.byId=c.byId||o.owner;return c});if(add.length)d.contacts=(d.contacts||[]).concat(add)});
    return d}
  function minePart(id,d,raw){var l=ovl(id);if(!l||!d)return d;raw=raw||{};
    var shown=withMates(id,raw),P=clean(picks(id)),ch=false;
    FILL.forEach(function(k){var x=mateField(id,k,raw);if(!x||(x.state!=='fill'&&x.state!=='use'))return;
      if(!(k in d)||tv(d[k])===tv(shown[k])){if(k in raw)d[k]=raw[k];else delete d[k]}
      else{if(P.f)delete P.f[k];P.no=P.no||{};P.no[k]=x.value;ch=true}});
    if(d.contacts){var own={},th={},now={};(raw.contacts||[]).forEach(function(c){own[conKey(c)]=1});(shown.contacts||[]).forEach(function(c){if(c._mate)th[conKey(c)]=c});d.contacts.forEach(function(c){now[conKey(c)]=1});
      Object.keys(th).forEach(function(k){var n=conId(th[k]);if(!now[k]&&P.on&&P.on[n]){delete P.on[n];ch=true}}); /* one of theirs changed here is saved as mine */
      d.contacts=d.contacts.filter(function(c){return own[conKey(c)]||!th[conKey(c)]});d.contacts.forEach(function(c){delete c._mate})}
    if(d.touches)d.touches=d.touches.filter(function(t){return !t._mate});
    if(ch){data.custpick=data.custpick||{};data.custpick[id]=P;queue('custpick',id,P);emitSoon('custpick')}
    return d}
  /* who added each contact: kept through edits, new ones get the signed-in rep */
  function stampCons(id,d,raw){if(!d||!d.contacts)return d;var old=((withMates(id,raw)||{}).contacts)||[];
    d.contacts.forEach(function(c){if(c.byId)return;var k=conKey(c),n=conName(c),m=old.find(function(x){return conKey(x)===k})||old.find(function(x){return n&&!x._mate&&conName(x)===n});
      if(!m){c.by=nameOf(uid);c.byId=uid}else if(m.byId){c.by=m.by;c.byId=m.byId}});
    return d}
  function ck(v){return typeof ckey==='function'?ckey(v):String(v||'').trim().toLowerCase()}
  function autoShare(n,id,d){var me=uid,set={},k=String(d.address||'').trim().toLowerCase(),add=function(c,i,y){(y.shareWith||[]).forEach(function(x){set[x]=1});if(foreign[c+'/'+i])set[foreign[c+'/'+i]]=1};
    var def=data.settings&&data.settings.share&&data.settings.share.defaultWith;(Array.isArray(def)?def:[]).forEach(function(x){set[x]=1});
    if(n==='stops'){if(k)Object.keys(data.stops||{}).forEach(function(i){var y=data.stops[i];if(String(y.address||'').trim().toLowerCase()===k)add('stops',i,y)});
      var cid=ck(d.company);if(cid&&data.customers&&data.customers[cid])add('customers',cid,data.customers[cid])}
    else{Object.keys(data.stops||{}).forEach(function(i){var y=data.stops[i];if(ck(y.company)===id)add('stops',i,y)})}
    delete set[me];var no=stopped();return Object.keys(set).filter(function(x){return no.indexOf(x)<0})}
  var pending={},flushing=false;
  function queue(n,id,doc){pending[n+'\u0000'+id]={n:n,id:id,doc:doc};flush()}
  async function flush(){if(flushing)return;flushing=true;try{while(Object.keys(pending).length){var k=Object.keys(pending)[0],p=pending[k];
        try{var fk=p.n+'/'+p.id;if(SHR[p.n]&&foreign[fk]&&!(p.doc.shareWith||[]).includes(uid)){await rest('POST','',{rec_owner:foreign[fk],rec_coll:p.n,rec_id:p.id},null,'rpc/leave_shared');delete foreign[fk]}
            else if(SHR[p.n]&&foreign[fk]){var send=clean(p.doc);FOLLOWF.forEach(function(f){delete send[f]});Object.assign(send,origF[fk]||{});
              await rest('PATCH','?owner=eq.'+foreign[fk]+'&coll=eq.'+p.n+'&id=eq.'+encodeURIComponent(p.id),{data:send,updated_at:new Date().toISOString()},{'Prefer':'return=minimal'});
              var mf=pickF(p.doc),sk=p.n+'~'+p.id;data.sharefollow=data.sharefollow||{};if(JSON.stringify(mf)!==JSON.stringify(data.sharefollow[sk]||{})){data.sharefollow[sk]=mf;queue('sharefollow',sk,mf)}}
            else if(SHARED[p.n]&&sharedOK){if(p.doc===null)await rest('DELETE','?coll=eq.'+encodeURIComponent(p.n)+'&id=eq.'+encodeURIComponent(p.id),null,null,'team_shared');
              else await rest('POST','?on_conflict=coll,id',[{coll:p.n,id:p.id,data:p.doc,updated_by:uid,updated_at:new Date().toISOString()}],{'Prefer':'resolution=merge-duplicates,return=minimal'},'team_shared')}
            else if(p.doc===null)await rest('DELETE','?coll=eq.'+encodeURIComponent(p.n)+'&id=eq.'+encodeURIComponent(p.id));
            else await rest('POST','?on_conflict=owner,coll,id',[{owner:uid,coll:p.n,id:p.id,data:p.doc,updated_at:new Date().toISOString()}],{'Prefer':'resolution=merge-duplicates,return=minimal'});
            if(pending[k]===p)delete pending[k];setBanner('')}
        catch(e){setBanner('⚠️ Not saved yet ('+e.message+'). Retrying…');await new Promise(function(r){setTimeout(r,5000)})}}}
    finally{flushing=false}}
  window.addEventListener('online',flush);
  window.addEventListener('beforeunload',function(e){if(Object.keys(pending).length){e.preventDefault();e.returnValue=''}});
  async function bulkSave(obj){var rows=[];Object.keys(obj).forEach(function(n){Object.keys(obj[n]||{}).forEach(function(id){if(n==='settings'&&id==='sharestop')return;rows.push({owner:uid,coll:n,id:id,data:obj[n][id],updated_at:new Date().toISOString()})})});
    for(var i=0;i<rows.length;i+=200)await rest('POST','?on_conflict=owner,coll,id',rows.slice(i,i+200),{'Prefer':'resolution=merge-duplicates,return=minimal'});return rows.length}
  /* pick up changes made on another device when this tab comes back */
  var lastLoad=0;document.addEventListener('visibilitychange',async function(){if(document.visibilityState!=='visible'||!uid||Date.now()-lastLoad<60000||Object.keys(pending).length)return;try{var d=await loadAll();lastLoad=Date.now();var names={};Object.keys(data).concat(Object.keys(d)).forEach(function(n){names[n]=1});data=d;Object.keys(names).forEach(emit);pullTags()}catch(e){}});
  /* a screen left open: every 3 minutes check whether something was taken back or newly shared, and reload only then */
  async function checkShared(){if(!uid||view||document.visibilityState!=='visible'||Object.keys(pending).length)return;try{var now={},rows=await (await rest('GET','?select=owner,coll,id&coll=in.(stops,customers)&owner=neq.'+uid+'&data->shareWith=cs.'+encodeURIComponent('["'+uid+'"]'))).json();rows.forEach(function(x){now[x.owner+x.coll+x.id]=1});
      if(Object.keys(now).sort().join()===Object.keys(seen).sort().join())return;var d=await loadAll();if(view||Object.keys(pending).length)return;lastLoad=Date.now();data=d;emit('stops');emit('customers')}catch(e){}}
  setInterval(checkShared,180000);

  function rid(){var c='abcdefghijklmnopqrstuvwxyz0123456789',s='';for(var i=0;i<20;i++)s+=c[Math.floor(Math.random()*c.length)];return s}
  function clean(o){return JSON.parse(JSON.stringify(o))}
  function ro(){if(view&&view!==uid){setBanner('👀 Manager view is read-only. Switch back to “My dashboard” to make changes.');throw{code:'read_only',message:'Manager view is read-only'}}}
  function profName(id){var p=profiles.find(function(x){return x.id===id});return p?(p.name||p.email):''}
  function col(n){return{
    onSnapshot:function(f){(subs[n]=subs[n]||[]).push(f);emitSoon(n);return function(){subs[n]=subs[n].filter(function(x){return x!==f})}},
    doc:function(id){id=id||rid();return{id:id,
      set:async function(d){ro();data[n]=data[n]||{};var old=data[n][id];d=clean(d);
        if(SHR[n]&&!old)showMine();
        if(n==='customers'&&old&&hid(n,id)){var fk=n+'/'+id,base={name:old.name}; /* the profile I already have, or a teammate's, is switched off on screen: add to mine, never write over either */
          d=minePart(id,stampCons(id,d,base),base);
          if(theirs[fk]){beside(id);old=undefined;delete d.shareWith}
          else{old=clean(old);d=addTo(old,d);d.shareWith=old.shareWith||[]}
          showMine()}
        else if(n==='customers')d=minePart(id,stampCons(id,d,old),old);
        if(SHR[n]){if(old&&old.shareWith&&!('shareWith' in d))d.shareWith=old.shareWith;if(!old&&!(d.shareWith&&d.shareWith.length)){var a=autoShare(n,id,d);if(a.length)d.shareWith=a}}
        data[n][id]=d;queue(n,id,data[n][id]);emitSoon(n);if(n==='custpick')emitSoon('customers')},
      update:async function(u){ro();data[n]=data[n]||{};if(!data[n][id])throw{code:'not_found'};
        if(n==='customers'&&hid(n,id)){var b={name:data[n][id].name},y=withMates(id,b);y=clean(y);u=clean(u);Object.keys(u).forEach(function(k){if(u[k]&&u[k].__delete__)delete y[k];else y[k]=u[k]});return this.set(y)}
        var x=data[n][id],ov=n==='customers'&&ovl(id),raw=x;if(ov)x=withMates(id,raw);u=clean(u);Object.keys(u).forEach(function(k){if(u[k]&&u[k].__delete__)delete x[k];else x[k]=u[k]});if(n==='customers')stampCons(id,x,raw);if(ov)data[n][id]=x=minePart(id,x,raw);queue(n,id,x);emitSoon(n)},
      delete:async function(){ro();if(SHR[n]&&hid(n,id))return;if(SHR[n]&&foreign[n+'/'+id]&&data[n]&&data[n][id]){var x=data[n][id];x.shareWith=(x.shareWith||[]).filter(function(u){return u!==uid});delete data[n][id];queue(n,id,x);emitSoon(n);return}
        if(data[n])delete data[n][id];queue(n,id,null);emitSoon(n)}}}}}
  var db={collection:col};
  var downloads={save:async function(o){var b=new Blob([o.data],{type:o.mimeType||'text/plain'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=o.filename||'download.txt';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1000)}};
  var lastUrl='';
  var mcp={callTool:async function(host,tool,args){
    if(tool==='navigate'){lastUrl=args.url;return{payload:'ok'}}
    if(tool==='get_page_text'){var r=await fetch(lastUrl,{headers:{'Accept':'application/json'}});if(!r.ok)throw{code:'http_'+r.status};return{payload:await r.text()}}
    throw{code:'not_in_manifest'}}};
  window.__sbToken=token;
  window.claude={use:async function(k){if(k==='db'){await ready;return db}if(k==='downloads')return downloads;if(k==='mcp')return mcp;throw{code:'unavailable'}}};

  /* ---------- sign-in screen + account bar ---------- */
  var CSS='#acctBar .abapp{background:#d2483f!important;color:#fff!important;border-color:#d2483f!important}#acctBar .abapp[hidden]{display:none!important}#authWrap{position:fixed;inset:0;z-index:5000;background:#f4efe6;display:flex;align-items:center;justify-content:center;padding:16px;font:15px/1.4 Inter,system-ui,sans-serif;color:#1b1b1b}#authWrap form{background:#fff;border-radius:18px;box-shadow:0 10px 40px rgba(0,0,0,.12);padding:26px 22px;width:100%;max-width:360px;display:flex;flex-direction:column;gap:12px}#authWrap h1{margin:0;font-size:22px}#authWrap p{margin:0;color:#555;font-size:13.5px}#authWrap input{font:inherit;padding:11px 12px;border:1px solid #ccc;border-radius:10px;width:100%;box-sizing:border-box}#authWrap button{font:600 15px Inter,system-ui,sans-serif;padding:11px;border:0;border-radius:999px;background:#1b1b1b;color:#fff;cursor:pointer}#authWrap .lnk{background:none;color:#2f63c9;padding:0;font-weight:500;font-size:13.5px;align-self:flex-start}#authWrap .err{color:#c42f1f;font-size:13.5px;min-height:1em}#authWrap .ok{color:#2f8a4c}#acctBar{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;justify-content:center;padding:6px 12px;background:#1b1b1b;color:#f4efe6;font:500 12.5px/1.3 Inter,system-ui,sans-serif;position:relative;z-index:1000}#acctBar button,#acctBar label{background:#fff;color:#1b1b1b;border:0;border-radius:999px;padding:4px 11px;font:600 12px Inter,system-ui,sans-serif;cursor:pointer;min-height:0}#acctBar .warn{color:#ffb4a8}';
  function el(h){var d=document.createElement('div');d.innerHTML=h;return d.firstElementChild}
  var wrap=null;
  function showLogin(msg,mode){mode=mode||'signin';if(!document.body){document.addEventListener('DOMContentLoaded',function(){showLogin(msg,mode)});return}
    if(!wrap&&mode==='signin'&&window.__slIntro)window.__slIntro(); /* opening logo; not when going back from Forgot password */
    if(wrap)wrap.remove();
    var html=mode==='newpw'
      ?'<div id="authWrap"><form><h1>Set a new password</h1><p>Pick a password you’ll remember (at least 8 characters).</p><input type="password" name="pw" autocomplete="new-password" placeholder="New password" required minlength="8"><input type="password" name="pw2" autocomplete="new-password" placeholder="Type it again" required minlength="8"><div class="err"></div><button type="submit">Save password</button>'+(uid?'<button type="button" class="lnk" data-cancel>Cancel</button>':'')+'</form></div>'
      :mode==='forgot'
      ?'<div id="authWrap"><form><h1>Reset password</h1><p>We’ll email you a link to set a new password.</p><input type="email" name="email" autocomplete="email" placeholder="Work email" required><div class="err"></div><button type="submit">Email me a link</button><button type="button" class="lnk" data-back>Back to sign in</button></form></div>'
      :'<div id="authWrap"><form><h1 aria-label="SiteLine">'+((document.querySelector('.brand2 .slogo')||{}).outerHTML||'SiteLine')+'</h1><p>Sign in to see your job sites.</p><input type="email" name="email" autocomplete="username" placeholder="Email" required><input type="password" name="pw" autocomplete="current-password" placeholder="Password" required><div class="err"></div><button type="submit">Sign in</button><button type="button" class="lnk" data-forgot>Forgot password?</button><p>Need an account? Ask your tracker admin to add you.</p></form></div>';
    wrap=el(html);document.body.appendChild(wrap);var f=wrap.querySelector('form'),er=wrap.querySelector('.err');if(msg)er.textContent=msg;
    var q=function(s){return wrap.querySelector(s)};
    if(q('[data-forgot]'))q('[data-forgot]').onclick=function(){showLogin('', 'forgot')};
    if(q('[data-back]'))q('[data-back]').onclick=function(){showLogin('')};
    if(q('[data-cancel]'))q('[data-cancel]').onclick=function(){wrap.remove();wrap=null};
    f.onsubmit=async function(e){e.preventDefault();er.className='err';er.textContent='';var b=f.querySelector('button[type=submit]');b.disabled=true;
      try{if(mode==='signin'){var j=await auth('token?grant_type=password',{email:f.email.value.trim(),password:f.pw.value});keep(j);await start()}
        else if(mode==='forgot'){await auth('recover?redirect_to='+encodeURIComponent(location.origin+location.pathname),{email:f.email.value.trim()});er.className='err ok';er.textContent='Check your email for the link.'}
        else{if(f.pw.value!==f.pw2.value)throw new Error('The two passwords don’t match.');await auth('user',{password:f.pw.value},await token());recovery=false;wrap.remove();wrap=null;if(!uid)await start();else toastMsg('Password changed.')}}
      catch(err){er.textContent=/invalid login/i.test(err.message)?'Email or password is wrong.':err.message}finally{b.disabled=false}}}
  function toastMsg(m){var t=document.getElementById('acctMsg');if(t){t.textContent=m;setTimeout(function(){t.textContent=''},4000)}}
  function setBanner(m){var t=document.getElementById('acctWarn');if(t)t.textContent=m}

  /* ---------- tag a teammate on a site ---------- */
  function ymd(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  var TF=['company','address','status','scope','duration','firstCall','secondCall','rentalCo','contactName','contactPhone','contactEmail','onsite','notes','siteName','budget','startDate','endDate','siteNotes','siteAcct'];
  function edVal(f){var e=document.getElementById('f-'+f);return e?String(e.value||'').trim():''}
  async function teammates(){var r=await rest('GET','?select=id,email,name&order=email',null,null,'profiles');return (await r.json()).filter(function(p){return p.id!==uid})}
  async function openTag(saved){if(view&&view!==uid){alert('Switch back to “My dashboard” to tag a teammate.');return}
    var site={};if(saved){TF.forEach(function(f){site[f]=saved[f]==null?'':String(saved[f])});site.lat=saved.lat===''||saved.lat==null?'':+saved.lat;site.lng=saved.lng===''||saved.lng==null?'':+saved.lng}
    else{TF.forEach(function(f){site[f]=edVal(f)});var m=String(edVal('pin')).match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);site.lat=m?+m[1]:'';site.lng=m?+m[2]:''}
    if(!site.company&&!site.address){alert('Fill in the company or address first.');return}
    var tm;try{tm=await teammates()}catch(e){alert('Couldn’t load teammates: '+e.message);return}
    if(!tm.length){alert('No teammates yet. Add them in Supabase (Authentication, Users) and have them sign in once.');return}
    var w=el('<div id="tagWrap" style="position:fixed;inset:0;z-index:6000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;padding:16px;font:15px/1.4 Inter,system-ui,sans-serif"><form style="background:#fff;border-radius:18px;padding:22px;width:100%;max-width:380px;display:flex;flex-direction:column;gap:10px;color:#1b1b1b"><h2 style="margin:0;font-size:19px">Tag a teammate</h2><p style="margin:0;color:#555;font-size:13.5px">They’ll get <b></b> on their dashboard with the address, pin, contact and notes.</p><select name="to" required style="font:inherit;padding:9px;border-radius:10px;width:100%"></select><textarea name="note" placeholder="Message (e.g. Super is Joe, go see him about lifts)" style="font:inherit;padding:9px;border-radius:10px;min-height:70px;width:100%;box-sizing:border-box"></textarea><div class="err" style="color:#c42f1f;font-size:13.5px"></div><div style="display:flex;gap:8px"><button type="submit" style="flex:1;font:600 15px Inter,system-ui,sans-serif;padding:10px;border:0;border-radius:999px;background:#1b1b1b;color:#fff;cursor:pointer">Send</button><button type="button" data-x style="font:600 15px Inter,system-ui,sans-serif;padding:10px 16px;border:1px solid #ccc;border-radius:999px;background:#fff;cursor:pointer">Cancel</button></div></form></div>');
    w.querySelector('b').textContent=site.company||site.address;
    w.querySelector('select').innerHTML=tm.map(function(p){return '<option value="'+p.id+'">'+String(p.name||p.email).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})+'</option>'}).join('');
    document.body.appendChild(w);w.querySelector('[data-x]').onclick=function(){w.remove()};
    w.querySelector('form').onsubmit=async function(e){e.preventDefault();var f=e.target,b=f.querySelector('button[type=submit]');b.disabled=true;
      try{await rest('POST','',[{from_user:uid,to_user:f.to.value,from_email:(sess.user&&sess.user.email)||'',site:site,note:f.note.value.trim()}],{'Prefer':'return=minimal'},'handoffs');
        var who=f.to.options[f.to.selectedIndex].text;
        var st=Object.keys(data.stops||{}).find(function(id){var x=data.stops[id];return x.company===site.company&&(x.address||'')===site.address});
        if(st){var x=data.stops[st];x.history=(x.history||[]).concat([{date:ymd(new Date()),contact:'',note:'Tagged '+who+(f.note.value.trim()?': '+f.note.value.trim():''),kind:'Other'}]);x.updatedAt=new Date().toISOString();queue('stops',st,x);emit('stops')}
        w.remove();toastMsg('Sent to '+who+'.')}
      catch(err){f.querySelector('.err').textContent='Didn’t send: '+err.message;b.disabled=false}}}

  /* Assign a task to a teammate (rides on the handoffs table: site.kind='task') */
  async function openAssign(tid){if(view&&view!==uid){alert('Switch back to “My dashboard” to assign a to-do.');return}var t=data.tasks&&data.tasks[tid];if(!t)return;
    var tm;try{tm=await teammates()}catch(e){alert('Couldn’t load teammates: '+e.message);return}
    if(!tm.length){alert('No teammates yet. Add them in Supabase (Authentication, Users) and have them sign in once.');return}
    var w=el('<div id="tagWrap" style="position:fixed;inset:0;z-index:6000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;padding:16px;font:15px/1.4 Inter,system-ui,sans-serif"><form style="background:#fff;border-radius:18px;padding:22px;width:100%;max-width:380px;display:flex;flex-direction:column;gap:10px;color:#1b1b1b"><h2 style="margin:0;font-size:19px">Assign this to-do</h2><p style="margin:0;color:#555;font-size:13.5px">“<b></b>” goes to their to-do list. It’s marked done on yours, with a note saying who has it.</p><select name="to" required style="font:inherit;padding:9px;border-radius:10px;width:100%"></select><textarea name="note" placeholder="Message (optional)" style="font:inherit;padding:9px;border-radius:10px;min-height:70px;width:100%;box-sizing:border-box"></textarea><div class="err" style="color:#c42f1f;font-size:13.5px"></div><div style="display:flex;gap:8px"><button type="submit" style="flex:1;font:600 15px Inter,system-ui,sans-serif;padding:10px;border:0;border-radius:999px;background:#1b1b1b;color:#fff;cursor:pointer">Assign</button><button type="button" data-x style="font:600 15px Inter,system-ui,sans-serif;padding:10px 16px;border:1px solid #ccc;border-radius:999px;background:#fff;cursor:pointer">Cancel</button></div></form></div>');
    w.querySelector('b').textContent=t.title||'To-do';
    w.querySelector('select').innerHTML=tm.map(function(p){return '<option value="'+p.id+'">'+String(p.name||p.email).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})+'</option>'}).join('');
    document.body.appendChild(w);w.querySelector('[data-x]').onclick=function(){w.remove()};
    w.querySelector('form').onsubmit=async function(e){e.preventDefault();var f=e.target,b=f.querySelector('button[type=submit]');b.disabled=true;
      var st=t.siteId&&data.stops&&data.stops[t.siteId],site={kind:'task',task:{title:t.title||'',company:t.company||'',requestedBy:t.requestedBy||'',asked:t.asked||'',due:t.due||'',details:t.details||''}};
      TF.forEach(function(k){site[k]=st&&st[k]!=null?String(st[k]):''});if(!st)site.company=t.company||'';site.lat=st&&st.lat!==''&&st.lat!=null?+st.lat:'';site.lng=st&&st.lng!==''&&st.lng!=null?+st.lng:'';site.hasSite=!!st;
      try{await rest('POST','',[{from_user:uid,to_user:f.to.value,from_email:(sess.user&&sess.user.email)||'',site:site,note:f.note.value.trim()}],{'Prefer':'return=minimal'},'handoffs');
        var who=f.to.options[f.to.selectedIndex].text,now=new Date().toISOString();
        Object.assign(t,{status:'done',doneAt:ymd(new Date()),cancelled:false,assignedTo:who,doneNote:'👋 Assigned to '+who+(f.note.value.trim()?': '+f.note.value.trim():''),updatedAt:now});queue('tasks',tid,t);emit('tasks');
        w.remove();toastMsg('To-do assigned to '+who+'.');try{if(typeof toast==='function')toast('👋 To-do assigned to '+who)}catch(e){}}
      catch(err){f.querySelector('.err').textContent='Didn’t send: '+err.message;b.disabled=false}}}
  function takeTask(h,from){var x=h.site||{},tk=x.task||{},now=new Date().toISOString(),sid='';
    if(x.hasSite&&(x.company||x.address)){sid=Object.keys(data.stops||{}).find(function(id){var y=data.stops[id];return (y.company||'')===(x.company||'')&&(y.address||'')===(x.address||'')})||'';
      if(!sid){var d={};['company','address','rep','status','firstCall','secondCall','rentalCo','followEvery','followStart','contactName','contactPhone','contactEmail','onsite','scope','duration','lastTouch','nextFollow','notes','check'].forEach(function(k){d[k]=''});
        TF.forEach(function(k){if(x[k])d[k]=x[k]});Object.assign(d,{status:'Upcoming',nextFollow:ymd(new Date()),notes:'👋 Came with a to-do from '+from+(x.notes?'\n\nTheir notes: '+x.notes:''),history:[{date:ymd(new Date(h.created_at)),contact:'',note:'To-do assigned by '+from,kind:'Other'}],pastContacts:[],tags:['From '+from.split('@')[0]],photos:[],lat:x.lat===''||x.lat==null?'':+x.lat,lng:x.lng===''||x.lng==null?'':+x.lng,source:'To-do from '+from,createdAt:now,updatedAt:now});
        sid=rid();data.stops=data.stops||{};data.stops[sid]=d;queue('stops',sid,d)}}
    var t={title:tk.title||'To-do',company:tk.company||x.company||'',requestedBy:tk.requestedBy||'',asked:tk.asked||ymd(new Date(h.created_at)),due:tk.due||'',siteId:sid,rep:'',details:'👋 Assigned by '+from+(h.note?': '+h.note:'')+(tk.details?'\n\n'+tk.details:''),status:'open',doneAt:'',doneNote:'',cancelled:false,assignedBy:from,createdAt:now,updatedAt:now};
    var id=rid();data.tasks=data.tasks||{};data.tasks[id]=t;queue('tasks',id,t);return t}
  document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-tassign]');if(!b)return;e.preventDefault();e.stopPropagation();openAssign(b.getAttribute('data-tassign'))},true);
  /* incoming tags become "To visit" sites on your dashboard */
  var gotTags=[];function tagKey(){return 'stopInTracker.tagged.'+uid}function saveTags(){try{localStorage.setItem(tagKey(),JSON.stringify(gotTags))}catch(e){}}
  async function pullTags(){if(!uid||(view&&view!==uid))return;if(!gotTags.length){try{gotTags=JSON.parse(localStorage.getItem(tagKey())||'[]')}catch(e){}if(gotTags.length)showTags()}var rows;try{rows=await (await rest('GET','?select=*&to_user=eq.'+uid+'&status=eq.new&order=created_at',null,null,'handoffs')).json()}catch(e){return}
    var gotTask=false;for(var i=0;i<rows.length;i++){var h=rows[i],x=h.site||{},now=new Date().toISOString(),from=h.from_email||'a teammate',d={};
      if(x.kind==='task'){var tk=takeTask(h,from);gotTask=true;try{await rest('PATCH','?id=eq.'+h.id,{status:'added'},{'Prefer':'return=minimal'},'handoffs')}catch(e){}gotTags.push({task:1,from:from,company:tk.title,address:tk.company,note:h.note});continue}
      ['company','address','rep','status','firstCall','secondCall','rentalCo','followEvery','followStart','contactName','contactPhone','contactEmail','onsite','scope','duration','lastTouch','nextFollow','notes','check'].forEach(function(k){d[k]=''});
      TF.forEach(function(k){if(x[k])d[k]=x[k]});
      Object.assign(d,{status:'Upcoming',nextFollow:ymd(new Date()),notes:'👋 Tagged by '+from+(h.note?': '+h.note:'')+(x.notes?'\n\nTheir notes: '+x.notes:''),
        history:[{date:ymd(new Date(h.created_at)),contact:'',note:'Tagged by '+from+(h.note?': '+h.note:''),kind:'Other'}],pastContacts:[],tags:['From '+from.split('@')[0]],photos:[],lat:x.lat===''||x.lat==null?'':+x.lat,lng:x.lng===''||x.lng==null?'':+x.lng,source:'Tagged by '+from,createdAt:now,updatedAt:now});
      var id=rid();data.stops=data.stops||{};data.stops[id]=d;queue('stops',id,d);
      try{await rest('PATCH','?id=eq.'+h.id,{status:'added'},{'Prefer':'return=minimal'},'handoffs')}catch(e){}
      gotTags.push({from:from,company:d.company,address:d.address,note:h.note})}
    if(rows.length){saveTags();emit('stops');if(gotTask)emit('tasks');showTags()}}
  function tagHead(){var ns=gotTags.filter(function(t){return !t.task}).length,nt=gotTags.length-ns,p=[];if(ns)p.push('tagged on '+ns+' site'+(ns>1?'s':''));if(nt)p.push('assigned '+nt+' to-do'+(nt>1?'s':''));return '👋 You were '+p.join(' and ')}
  function tagFoot(){var ns=gotTags.some(function(t){return !t.task}),nt=gotTags.some(function(t){return t.task});return [ns?'Tagged sites are in Sites as “To visit”, due today.':'',nt?'Assigned to-dos are in Open to-dos.':''].filter(Boolean).join(' ')}
  function showTags(){var old=document.getElementById('tagNag');if(old)old.remove();if(!gotTags.length)return;var tl=document.getElementById('todayList');if(!tl||!tl.parentNode)return;
    var n=el('<div id="tagNag" style="background:#e8f0ff;border:1px solid #9db8ef;border-radius:14px;padding:10px 14px;margin:0 0 12px;font:500 14px/1.4 Inter,system-ui,sans-serif;color:#1b1b1b"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><b>'+tagHead()+'</b><button type="button" style="background:#1b1b1b;color:#fff;border:0;border-radius:999px;padding:6px 13px;font:600 12.5px Inter,system-ui,sans-serif;cursor:pointer;min-height:0;width:auto">Got it</button></div><ul style="margin:6px 0 0;padding-left:18px"></ul><div style="font-size:12.5px;color:#555;margin-top:4px">'+tagFoot()+'</div></div>');
    n.querySelector('ul').innerHTML=gotTags.map(function(t){var e=function(v){return String(v||'').replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};return '<li>'+(t.task?'📝 ':'')+'<b>'+e(t.company||t.address)+'</b>'+(t.address&&t.company?' · '+e(t.address):'')+' <span style="color:#555">from '+e(t.from)+(t.note?': “'+e(t.note)+'”':'')+'</span></li>'}).join('');
    n.querySelector('button').onclick=function(){gotTags=[];saveTags();n.remove()};var sp=tl.closest('.two')||tl;sp.parentNode.insertBefore(n,sp)}
  function addTagBtn(){var q=document.getElementById('edQuick');if(!q||document.getElementById('tagMateBtn'))return;var b=el('<button type="button" class="small" id="tagMateBtn" style="margin-top:10px">👋 Tag a teammate</button>');b.onclick=function(){openTag()};q.parentNode.insertBefore(b,q.nextSibling)}
  setInterval(pullTags,300000);
  /* a small Tag button on every saved site (Today, Sites, map popups) */
  function decorate(){if(!uid||(view&&view!==uid))return;document.querySelectorAll('[data-open]:not([data-tagdone]):not([data-notag])').forEach(function(o){o.setAttribute('data-tagdone','1');var id=o.getAttribute('data-open');if(!data.stops||!data.stops[id])return;
      var b=document.createElement('button');b.type='button';b.className='small';b.setAttribute('data-tagsite',id);b.textContent='👋 Tag';b.title='Tag a teammate on this site';b.style.cssText='margin:4px 0 0 6px;padding:3px 10px;min-height:0;width:auto;font-size:12px';
      if(o.tagName==='TR'){var td=o.querySelector('td');if(td){var w=document.createElement('div');w.appendChild(b);td.appendChild(w)}}else if(o.tagName==='BUTTON')o.insertAdjacentElement('afterend',b);else o.insertAdjacentElement('afterend',b)})}
  function decoratePins(){document.querySelectorAll('[data-pedit]:not([data-tagdone])').forEach(function(o){o.setAttribute('data-tagdone','1');var id=o.getAttribute('data-pedit');if(!data.stops||!data.stops[id])return;
      var a=document.createElement('a');a.href='#';a.setAttribute('data-tagsite',id);a.textContent='👋 Tag a teammate';a.style.fontWeight='600';o.insertAdjacentText('afterend',' · ');o.nextSibling.after(a)})}
  var decoQ=false;new MutationObserver(function(){if(decoQ)return;decoQ=true;requestAnimationFrame(function(){decoQ=false;decorate();if(!view||view===uid)decoratePins()})}).observe(document.documentElement,{childList:true,subtree:true});
  document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-tagsite]');if(!b)return;e.preventDefault();e.stopPropagation();var st=data.stops&&data.stops[b.getAttribute('data-tagsite')];if(st)openTag(st)},true);
  var started=false;
  function buildSwitch(){var b=document.getElementById('acctBar');if(!b||document.getElementById('abView'))return;var s=document.createElement('select');s.id='abView';s.title='Manager view';s.style.cssText='width:auto!important;max-width:60vw;min-height:0!important;border-radius:999px;padding:3px 8px;font:600 12px Inter,system-ui,sans-serif;border:0';
    s.innerHTML='<option value="">My dashboard</option><option value="all">All reps (read-only)</option>'+profiles.filter(function(p){return p.id!==uid}).map(function(p){var t=(p.name||p.email||'').replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]});return '<option value="'+p.id+'">'+t+' (read-only)</option>'}).join('');
    s.onchange=async function(){if(Object.keys(pending).length){alert('Wait a moment, your last changes are still saving.');s.value=view&&view!==uid?view:'';return}view=s.value||null;setBanner(view?'👀 Viewing '+(view==='all'?'all reps':profName(view))+' (read-only)':'');
      try{var d=await loadAll();lastLoad=Date.now();var names={};Object.keys(data).concat(Object.keys(d)).forEach(function(n){names[n]=1});data=d;Object.keys(names).forEach(emit);checkBackup()}catch(e){alert('Couldn’t load that view: '+e.message)}};
    b.insertBefore(s,b.children[1])}
  async function start(){var u=await auth('user',undefined,await token());uid=u.id;sess.user={id:u.id,email:u.email};saveSess(sess);
    if(recovery){showLogin('','newpw');return}
    try{await rest('POST','?on_conflict=id',[{id:u.id,email:u.email}],{'Prefer':'resolution=merge-duplicates,return=minimal'},'profiles')}catch(e){}
    try{isMgr=(await (await rest('GET','?select=user_id&user_id=eq.'+u.id,null,null,'managers')).json()).length>0}catch(e){isMgr=false}
    if(isMgr){try{profiles=await (await rest('GET','?select=id,email,name&order=email',null,null,'profiles')).json()}catch(e){profiles=[]}buildSwitch()}
    data=await loadAll();lastLoad=Date.now();if(wrap){wrap.remove();wrap=null}
    var nm=document.getElementById('acctWho');if(nm)nm.textContent=u.email;
    if(!started){started=true;readyRes()}else{Object.keys(subs).forEach(emit)}
    setTimeout(checkBackup,500);setTimeout(pullTags,1500);addTagBtn();
    if(!Object.keys(data.stops||{}).length)setTimeout(function(){toastMsg('Your account is empty. Use “Import data” to bring in an export file.')},800)}
  function backupDays(){var b=data.settings&&data.settings.backup;if(!b||!b.lastExport)return null;return Math.floor((Date.now()-Date.parse(b.lastExport))/864e5)}
  function checkBackup(){var old=document.getElementById('backupNag');if(old)old.remove();if(!uid||(view&&view!==uid))return;var d=backupDays();if(d!==null&&d<7)return;var tl=document.getElementById('todayList');if(!tl||!tl.parentNode)return;
    var n=el('<div id="backupNag" style="display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between;background:#fff4e0;border:1px solid #f0c36d;border-radius:14px;padding:10px 14px;margin:0 0 12px;font:500 14px/1.35 Inter,system-ui,sans-serif;color:#1b1b1b"><span>💾 '+(d===null?'You haven’t backed up your tracker yet.':'Your last backup was '+d+' days ago.')+' Save a copy in case anything gets deleted by mistake.</span><button type="button" style="background:#1b1b1b;color:#fff;border:0;border-radius:999px;padding:7px 14px;font:600 13px Inter,system-ui,sans-serif;cursor:pointer;min-height:0;width:auto">Back up now</button></div>');
    n.querySelector('button').onclick=window.__cloud.exportData;var sp=tl.closest('.two')||tl;sp.parentNode.insertBefore(n,sp)}
  setInterval(checkBackup,3600000);

  /* ---------- install as an app (PWA) ---------- */
  var deferredPrompt=null;
  function isStandalone(){return (window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true}
  function isIOS(){return /iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
  function appBtn(){var b=document.getElementById('abApp');if(b)b.hidden=isStandalone()||localStorage.getItem('stopInTracker.appInstalled')==='1'&&!deferredPrompt}
  if('serviceWorker' in navigator&&window.isSecureContext&&/^https?:/.test(location.protocol)){window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(){})})}
  window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();deferredPrompt=e;try{localStorage.removeItem('stopInTracker.appInstalled')}catch(x){}appBtn()});
  window.addEventListener('appinstalled',function(){deferredPrompt=null;try{localStorage.setItem('stopInTracker.appInstalled','1')}catch(x){}appBtn();showSteps('✅ Installed','<p>SiteLine is on your device now. Open it from your home screen or app list.</p>')});
  function showSteps(title,html){var o=document.getElementById('appWrap');if(o)o.remove();
    var w=el('<div id="appWrap" style="position:fixed;inset:0;z-index:6000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;padding:16px;font:15px/1.45 Inter,system-ui,sans-serif"><div style="background:#fff;border-radius:20px;padding:22px;width:100%;max-width:400px;color:#1b1b1b;margin-bottom:env(safe-area-inset-bottom,0px)"><div style="display:flex;align-items:center;gap:12px;margin-bottom:6px"><img src="apple-touch-icon.png" alt="" style="width:48px;height:48px;border-radius:12px"><h2 style="margin:0;font-size:19px"></h2></div><div class="steps"></div><button type="button" style="margin-top:12px;width:100%;font:600 15px Inter,system-ui,sans-serif;padding:11px;border:0;border-radius:999px;background:#1b1b1b;color:#fff;cursor:pointer">Got it</button></div></div>');
    w.querySelector('h2').textContent=title;w.querySelector('.steps').innerHTML=html;w.querySelector('button').onclick=function(){w.remove()};w.addEventListener('click',function(e){if(e.target===w)w.remove()});document.body.appendChild(w)}
  var SHARE='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#0a84ff" stroke-width="2" style="vertical-align:-3px"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
  async function installApp(){if(deferredPrompt){var p=deferredPrompt;deferredPrompt=null;p.prompt();try{var c=await p.userChoice;if(c&&c.outcome==='accepted'){try{localStorage.setItem('stopInTracker.appInstalled','1')}catch(x){}}}catch(x){}appBtn();return}
    var ua=navigator.userAgent;
    if(isIOS())return showSteps('Add to your Home Screen','<p style="margin:6px 0 10px">iPhones don’t allow a one-tap install, so it takes three taps:</p><ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px"><li>Tap the <b>Share</b> button '+SHARE+' ('+(/CriOS|FxiOS|EdgiOS/.test(ua)?'at the top right, next to the address bar':'at the bottom of Safari, or behind the ⋯ button')+').</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>.</li></ol><p style="margin:10px 0 0;color:#555;font-size:13.5px">It opens full screen like a normal app, and you stay signed in. If you don’t see “Add to Home Screen”, open this page in Safari and try again.</p>');
    if(/Android/.test(ua))return showSteps('Install the app','<ol style="margin:6px 0 0;padding-left:20px;display:flex;flex-direction:column;gap:6px"><li>Tap the browser menu <b>⋮</b> at the top right.</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li><li>Tap <b>Install</b>.</li></ol><p style="margin:10px 0 0;color:#555;font-size:13.5px">Works best in Chrome. It’ll show up on your home screen and in your app drawer.</p>');
    if(/Firefox\//.test(ua))return showSteps('Install the app','<p style="margin:6px 0 0">Firefox on a computer can’t install web apps. Open this page in <b>Chrome</b> or <b>Edge</b> and tap this button again, or on your phone use Chrome (Android) or Safari (iPhone).</p>');
    if(/Safari\//.test(ua)&&!/Chrome|Chromium|Edg\//.test(ua))return showSteps('Add to your Dock','<p style="margin:6px 0 0">In Safari’s menu bar choose <b>File → Add to Dock…</b>, then click <b>Add</b>.</p>');
    showSteps('Install the app','<p style="margin:6px 0 0">Click the install icon <b>⊕</b> at the right end of the address bar, or open the browser menu <b>⋮</b> and choose <b>Install SiteLine</b> (in Edge: <b>Apps → Install this site as an app</b>).</p><p style="margin:10px 0 0;color:#555;font-size:13.5px">If you don’t see it yet, reload the page once and try again.</p>')}
  window.__cloud={myId:function(){return uid},dashId:function(){return view||uid},fromMate:function(c,id){return !!theirs[c+'/'+id]},ownerOf:function(c,id){return theirs[c+'/'+id]||view||uid},nameOf:nameOf,conId:conId,
    mateField:function(id,k){return effHide[uid]?null:mateField(id,k,data.customers&&data.customers[id])},mateNotes:function(id){return (ovl(id)||[]).map(function(o){return{name:nameOf(o.owner),notes:[o.data.notes,o.data.otherContacts].map(tv).filter(Boolean).join('\n\n')}}).filter(function(x){return x.notes})},mates:async function(){await ready;if(!window.__mates){try{window.__mates=await teammates()}catch(e){window.__mates=[]}}return window.__mates},
    shareInfo:function(id,c){var o=foreign[(c||'stops')+'/'+id];if(!o)return {by:'',owner:''};var m=(window.__mates||[]).find(function(p){return p.id===o});return {by:m?(m.name||m.email):'a teammate',owner:o}},
    getDefaultShare:function(){var d=data.settings&&data.settings.share&&data.settings.share.defaultWith,no=stopped();return Array.isArray(d)?d.filter(function(x){return no.indexOf(x)<0}):[]},
    /* the "Showing" filter; null when nobody shares with me or I'm looking at someone else's dashboard */
    showing:function(){if(view||!uid)return null;var s=sharers();return s.length?[uid].concat(s).map(function(x){return{id:x,me:x===uid,name:nameOf(x),on:!effHide[x]}}):null},
    setShowing:function(id,on){var h=hideList().filter(function(x){return x!==id});if(!on)h.push(id);setHide(h)},
    sharedNow:function(id){var c=0,a={};Object.keys(data.customers||{}).forEach(function(i){if(!theirs['customers/'+i]&&(data.customers[i].shareWith||[]).indexOf(id)>=0)c++});Object.keys(data.stops||{}).forEach(function(i){var x=data.stops[i];if(!theirs['stops/'+i]&&(x.shareWith||[]).indexOf(id)>=0)a[tv(x.address).toLowerCase()||i]=1});return{sites:Object.keys(a).length,customers:c}},
    beside:beside,
    allowShare:function(id){var l=stopped();if(view||l.indexOf(id)<0)return;data.settings.sharestop={ids:l.filter(function(x){return x!==id})};queue('settings','sharestop',data.settings.sharestop)},
    stopSharing:async function(id){ro();for(var i=0;i<40&&Object.keys(pending).length;i++)await new Promise(function(r){setTimeout(r,250)});
      await rest('POST','',{who:id},null,'rpc/stop_sharing');
      SHRK.forEach(function(n){Object.keys(data[n]||{}).forEach(function(i){var x=data[n][i];if(!theirs[n+'/'+i]&&x.shareWith)x.shareWith=x.shareWith.filter(function(u){return u!==id})})});
      data.settings=data.settings||{};var sh=data.settings.share;if(sh&&sh.defaultWith)sh.defaultWith=sh.defaultWith.filter(function(u){return u!==id});data.settings.sharestop={ids:stopped().filter(function(u){return u!==id}).concat([id])};emit('stops');emit('customers')},
    setDefaultShare:function(a){if(view&&view!==uid)return;data.settings=data.settings||{};data.settings.share={defaultWith:a};queue('settings','share',data.settings.share)},
    teamStatus:function(){return{ok:sharedOK,err:sharedErr}},setName:async function(n){if(!uid)return;try{await rest('PATCH','?id=eq.'+uid,{name:n},{'Prefer':'return=minimal'},'profiles')}catch(e){}},myEmail:function(){return (sess&&sess.user&&sess.user.email)||''},exportData:function(){var mine=view&&view!==uid;if(!mine){data.settings=data.settings||{};data.settings.backup={lastExport:new Date().toISOString()};queue('settings','backup',data.settings.backup);setTimeout(checkBackup,0)}downloads.save({filename:'siteline-data-'+(function(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})(new Date())+'.json',data:JSON.stringify(data,null,1),mimeType:'application/json'})},
    importData:function(file){if(view&&view!==uid){alert('Switch back to “My dashboard” to import.');return}var fr=new FileReader();fr.onload=async function(){var d;try{d=JSON.parse(fr.result);if(!d||typeof d!=='object'||!d.stops)throw 0}catch(e){alert('That file doesn’t look like a tracker export.');return}
      if(!confirm('Add the sites, customers and other records from this file to your account? Records with the same id are replaced.'))return;
      try{var n=await bulkSave(d);Object.keys(d).forEach(function(c){data[c]=Object.assign(data[c]||{},d[c]);emit(c)});alert('Imported '+n+' records.')}catch(e){alert('Import didn’t finish: '+e.message)}};fr.readAsText(file)},
    signOut:async function(){if(Object.keys(pending).length&&!confirm('Some changes haven’t saved yet. Sign out anyway?'))return;try{await auth('logout',{},sess&&sess.access_token)}catch(e){}saveSess(null);location.reload()}};
  document.addEventListener('DOMContentLoaded',function(){
    var st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
    var bar=document.createElement('div');bar.id='acctBar';
    bar.innerHTML='<span>👤 <span id="acctWho">Not signed in</span></span><span class="warn" id="acctWarn"></span><span id="acctMsg"></span><button type="button" id="abApp" class="abapp" hidden>📲 Download as an app</button><button type="button" id="abExp">Export data</button><label>Import data<input type="file" accept=".json,application/json" hidden></label><button type="button" id="abPw">Change password</button><button type="button" id="abOut">Sign out</button>';
    document.body.prepend(bar);
    bar.querySelector('#abExp').onclick=window.__cloud.exportData;
    bar.querySelector('input').onchange=function(e){var f=e.target.files[0];e.target.value='';if(f)window.__cloud.importData(f)};
    bar.querySelector('#abPw').onclick=function(){showLogin('','newpw')};
    bar.querySelector('#abApp').onclick=installApp;appBtn();
    bar.querySelector('#abOut').onclick=window.__cloud.signOut;
    if(!URL0||!KEY){showLogin('This site isn’t connected to its database yet.');return}
    if(sess)start().catch(function(e){showLogin(sess?'Couldn’t load your data: '+e.message:'')});else showLogin('');
  });
})();
