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
  function emit(n){var docs=Object.keys(data[n]||{}).map(function(id){var d=data[n][id];return{id:id,data:function(){return JSON.parse(JSON.stringify(d))}}});(subs[n]||[]).forEach(function(f){try{f({docs:docs})}catch(e){console.error(e)}})}
  function emitSoon(n){setTimeout(function(){emit(n)},0)}
  var PREFIX={stops:1,deals:1,tasks:1,followups:1,mappins:1};
  async function loadAll(){var who=view||uid,out={},from=0,size=1000;for(;;){var r=await rest('GET','?select=owner,coll,id,data&order=coll,id'+(who==='all'?'':'&owner=eq.'+who),null,{'Range':from+'-'+(from+size-1)});var rows=await r.json();rows.forEach(function(x){var c=(out[x.coll]=out[x.coll]||{});if(who!=='all')c[x.id]=x.data;else if(PREFIX[x.coll]){var d=Object.assign({},x.data);var pn=profName(x.owner);if(x.coll==='stops'&&pn)d.tags=['👤 '+pn].concat(Array.isArray(d.tags)?d.tags:[]);c[x.owner.slice(0,8)+'_'+x.id]=d}else if(!c[x.id])c[x.id]=x.data});if(rows.length<size)break;from+=size}return out}
  var pending={},flushing=false;
  function queue(n,id,doc){pending[n+'\u0000'+id]={n:n,id:id,doc:doc};flush()}
  async function flush(){if(flushing)return;flushing=true;try{while(Object.keys(pending).length){var k=Object.keys(pending)[0],p=pending[k];
        try{if(p.doc===null)await rest('DELETE','?coll=eq.'+encodeURIComponent(p.n)+'&id=eq.'+encodeURIComponent(p.id));
            else await rest('POST','?on_conflict=owner,coll,id',[{owner:uid,coll:p.n,id:p.id,data:p.doc,updated_at:new Date().toISOString()}],{'Prefer':'resolution=merge-duplicates,return=minimal'});
            if(pending[k]===p)delete pending[k];setBanner('')}
        catch(e){setBanner('⚠️ Not saved yet ('+e.message+'). Retrying…');await new Promise(function(r){setTimeout(r,5000)})}}}
    finally{flushing=false}}
  window.addEventListener('online',flush);
  window.addEventListener('beforeunload',function(e){if(Object.keys(pending).length){e.preventDefault();e.returnValue=''}});
  async function bulkSave(obj){var rows=[];Object.keys(obj).forEach(function(n){Object.keys(obj[n]||{}).forEach(function(id){rows.push({owner:uid,coll:n,id:id,data:obj[n][id],updated_at:new Date().toISOString()})})});
    for(var i=0;i<rows.length;i+=200)await rest('POST','?on_conflict=owner,coll,id',rows.slice(i,i+200),{'Prefer':'resolution=merge-duplicates,return=minimal'});return rows.length}
  /* pick up changes made on another device when this tab comes back */
  var lastLoad=0;document.addEventListener('visibilitychange',async function(){if(document.visibilityState!=='visible'||!uid||Date.now()-lastLoad<60000||Object.keys(pending).length)return;try{var d=await loadAll();lastLoad=Date.now();var names={};Object.keys(data).concat(Object.keys(d)).forEach(function(n){names[n]=1});data=d;Object.keys(names).forEach(emit)}catch(e){}});

  function rid(){var c='abcdefghijklmnopqrstuvwxyz0123456789',s='';for(var i=0;i<20;i++)s+=c[Math.floor(Math.random()*c.length)];return s}
  function clean(o){return JSON.parse(JSON.stringify(o))}
  function ro(){if(view&&view!==uid){setBanner('👀 Manager view is read-only. Switch back to “My dashboard” to make changes.');throw{code:'read_only',message:'Manager view is read-only'}}}
  function profName(id){var p=profiles.find(function(x){return x.id===id});return p?(p.name||p.email):''}
  function col(n){return{
    onSnapshot:function(f){(subs[n]=subs[n]||[]).push(f);emitSoon(n);return function(){subs[n]=subs[n].filter(function(x){return x!==f})}},
    doc:function(id){id=id||rid();return{id:id,
      set:async function(d){ro();data[n]=data[n]||{};data[n][id]=clean(d);queue(n,id,data[n][id]);emitSoon(n)},
      update:async function(u){ro();data[n]=data[n]||{};if(!data[n][id])throw{code:'not_found'};var x=data[n][id];u=clean(u);Object.keys(u).forEach(function(k){if(u[k]&&u[k].__delete__)delete x[k];else x[k]=u[k]});queue(n,id,x);emitSoon(n)},
      delete:async function(){ro();if(data[n])delete data[n][id];queue(n,id,null);emitSoon(n)}}}}}
  var db={collection:col};
  var downloads={save:async function(o){var b=new Blob([o.data],{type:o.mimeType||'text/plain'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=o.filename||'download.txt';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1000)}};
  var lastUrl='';
  var mcp={callTool:async function(host,tool,args){
    if(tool==='navigate'){lastUrl=args.url;return{payload:'ok'}}
    if(tool==='get_page_text'){var r=await fetch(lastUrl,{headers:{'Accept':'application/json'}});if(!r.ok)throw{code:'http_'+r.status};return{payload:await r.text()}}
    throw{code:'not_in_manifest'}}};
  window.claude={use:async function(k){if(k==='db'){await ready;return db}if(k==='downloads')return downloads;if(k==='mcp')return mcp;throw{code:'unavailable'}}};

  /* ---------- sign-in screen + account bar ---------- */
  var CSS='#authWrap{position:fixed;inset:0;z-index:5000;background:#f4efe6;display:flex;align-items:center;justify-content:center;padding:16px;font:15px/1.4 Inter,system-ui,sans-serif;color:#1b1b1b}#authWrap form{background:#fff;border-radius:18px;box-shadow:0 10px 40px rgba(0,0,0,.12);padding:26px 22px;width:100%;max-width:360px;display:flex;flex-direction:column;gap:12px}#authWrap h1{margin:0;font-size:22px}#authWrap p{margin:0;color:#555;font-size:13.5px}#authWrap input{font:inherit;padding:11px 12px;border:1px solid #ccc;border-radius:10px;width:100%;box-sizing:border-box}#authWrap button{font:600 15px Inter,system-ui,sans-serif;padding:11px;border:0;border-radius:999px;background:#1b1b1b;color:#fff;cursor:pointer}#authWrap .lnk{background:none;color:#2f63c9;padding:0;font-weight:500;font-size:13.5px;align-self:flex-start}#authWrap .err{color:#c42f1f;font-size:13.5px;min-height:1em}#authWrap .ok{color:#2f8a4c}#acctBar{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;justify-content:center;padding:6px 12px;background:#1b1b1b;color:#f4efe6;font:500 12.5px/1.3 Inter,system-ui,sans-serif;position:relative;z-index:1000}#acctBar button,#acctBar label{background:#fff;color:#1b1b1b;border:0;border-radius:999px;padding:4px 11px;font:600 12px Inter,system-ui,sans-serif;cursor:pointer;min-height:0}#acctBar .warn{color:#ffb4a8}';
  function el(h){var d=document.createElement('div');d.innerHTML=h;return d.firstElementChild}
  var wrap=null;
  function showLogin(msg,mode){mode=mode||'signin';if(!document.body){document.addEventListener('DOMContentLoaded',function(){showLogin(msg,mode)});return}
    if(wrap)wrap.remove();
    var html=mode==='newpw'
      ?'<div id="authWrap"><form><h1>Set a new password</h1><p>Pick a password you’ll remember (at least 8 characters).</p><input type="password" name="pw" autocomplete="new-password" placeholder="New password" required minlength="8"><input type="password" name="pw2" autocomplete="new-password" placeholder="Type it again" required minlength="8"><div class="err"></div><button type="submit">Save password</button>'+(uid?'<button type="button" class="lnk" data-cancel>Cancel</button>':'')+'</form></div>'
      :mode==='forgot'
      ?'<div id="authWrap"><form><h1>Reset password</h1><p>We’ll email you a link to set a new password.</p><input type="email" name="email" autocomplete="email" placeholder="Work email" required><div class="err"></div><button type="submit">Email me a link</button><button type="button" class="lnk" data-back>Back to sign in</button></form></div>'
      :'<div id="authWrap"><form><h1>Stop-In Tracker</h1><p>Sign in to see your job sites.</p><input type="email" name="email" autocomplete="username" placeholder="Email" required><input type="password" name="pw" autocomplete="current-password" placeholder="Password" required><div class="err"></div><button type="submit">Sign in</button><button type="button" class="lnk" data-forgot>Forgot password?</button><p>Need an account? Ask your tracker admin to add you.</p></form></div>';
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
  var started=false;
  function buildSwitch(){var b=document.getElementById('acctBar');if(!b||document.getElementById('abView'))return;var s=document.createElement('select');s.id='abView';s.title='Manager view';s.style.cssText='width:auto!important;max-width:60vw;min-height:0!important;border-radius:999px;padding:3px 8px;font:600 12px Inter,system-ui,sans-serif;border:0';
    s.innerHTML='<option value="">My dashboard</option><option value="all">All reps (read-only)</option>'+profiles.filter(function(p){return p.id!==uid}).map(function(p){var t=(p.name||p.email||'').replace(/[&<>"]/g,'');return '<option value="'+p.id+'">'+t+' (read-only)</option>'}).join('');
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
    setTimeout(checkBackup,500);
    if(!Object.keys(data.stops||{}).length)setTimeout(function(){toastMsg('Your account is empty. Use “Import data” to bring in an export file.')},800)}
  function backupDays(){var b=data.settings&&data.settings.backup;if(!b||!b.lastExport)return null;return Math.floor((Date.now()-Date.parse(b.lastExport))/864e5)}
  function checkBackup(){var old=document.getElementById('backupNag');if(old)old.remove();if(!uid||(view&&view!==uid))return;var d=backupDays();if(d!==null&&d<7)return;var tl=document.getElementById('todayList');if(!tl||!tl.parentNode)return;
    var n=el('<div id="backupNag" style="display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between;background:#fff4e0;border:1px solid #f0c36d;border-radius:14px;padding:10px 14px;margin:0 0 12px;font:500 14px/1.35 Inter,system-ui,sans-serif;color:#1b1b1b"><span>💾 '+(d===null?'You haven’t backed up your tracker yet.':'Your last backup was '+d+' days ago.')+' Save a copy in case anything gets deleted by mistake.</span><button type="button" style="background:#1b1b1b;color:#fff;border:0;border-radius:999px;padding:7px 14px;font:600 13px Inter,system-ui,sans-serif;cursor:pointer;min-height:0;width:auto">Back up now</button></div>');
    n.querySelector('button').onclick=window.__cloud.exportData;tl.parentNode.insertBefore(n,tl)}
  setInterval(checkBackup,3600000);
  window.__cloud={exportData:function(){var mine=view&&view!==uid;if(!mine){data.settings=data.settings||{};data.settings.backup={lastExport:new Date().toISOString()};queue('settings','backup',data.settings.backup);setTimeout(checkBackup,0)}downloads.save({filename:'stop-in-tracker-data-'+(function(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})(new Date())+'.json',data:JSON.stringify(data,null,1),mimeType:'application/json'})},
    importData:function(file){if(view&&view!==uid){alert('Switch back to “My dashboard” to import.');return}var fr=new FileReader();fr.onload=async function(){var d;try{d=JSON.parse(fr.result);if(!d||typeof d!=='object'||!d.stops)throw 0}catch(e){alert('That file doesn’t look like a tracker export.');return}
      if(!confirm('Add the sites, customers and other records from this file to your account? Records with the same id are replaced.'))return;
      try{var n=await bulkSave(d);Object.keys(d).forEach(function(c){data[c]=Object.assign(data[c]||{},d[c]);emit(c)});alert('Imported '+n+' records.')}catch(e){alert('Import didn’t finish: '+e.message)}};fr.readAsText(file)},
    signOut:async function(){if(Object.keys(pending).length&&!confirm('Some changes haven’t saved yet. Sign out anyway?'))return;try{await auth('logout',{},sess&&sess.access_token)}catch(e){}saveSess(null);location.reload()}};
  document.addEventListener('DOMContentLoaded',function(){
    var st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
    var bar=document.createElement('div');bar.id='acctBar';
    bar.innerHTML='<span>👤 <span id="acctWho">Not signed in</span></span><span class="warn" id="acctWarn"></span><span id="acctMsg"></span><button type="button" id="abExp">Export data</button><label>Import data<input type="file" accept=".json,application/json" hidden></label><button type="button" id="abPw">Change password</button><button type="button" id="abOut">Sign out</button>';
    document.body.prepend(bar);
    bar.querySelector('#abExp').onclick=window.__cloud.exportData;
    bar.querySelector('input').onchange=function(e){var f=e.target.files[0];e.target.value='';if(f)window.__cloud.importData(f)};
    bar.querySelector('#abPw').onclick=function(){showLogin('','newpw')};
    bar.querySelector('#abOut').onclick=window.__cloud.signOut;
    if(!URL0||!KEY){showLogin('This site isn’t connected to its database yet.');return}
    if(sess)start().catch(function(e){showLogin(sess?'Couldn’t load your data: '+e.message:'')});else showLogin('');
  });
})();
