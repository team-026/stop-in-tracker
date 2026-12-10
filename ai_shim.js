/* Online version: photo reading + voice, standing in for the Claude "sample" and "dictation" services.
   - Photos (and typed/spoken notes) go to the Supabase Edge Function "read-notes", which asks Google Gemini.
     The Gemini key lives only in Supabase. Only signed-in users can use it.
   - Voice uses the browser's own speech recognition (free, no key). */
(function(){
  var CFG=window.__SB__||{};var URL0=(CFG.url||'').replace(/\/$/,''),KEY=CFG.key||'';
  var FN=URL0+'/functions/v1/read-notes';
  var base=window.claude&&window.claude.use;
  /* The app's own error texts talk about Claude, so errors from here use "ai_" codes and the message box is
     re-worded with the right message (the app shows its generic text for codes it doesn't know). */
  var MSG={
    ai_not_setup:'Reading notes isn’t set up yet. The Gemini setup in Supabase needs to be finished.',
    ai_bad_key:'The Gemini key in Supabase isn’t working. Check the GEMINI_API_KEY secret.',
    ai_rate_limited:'The free reading limit is used up for now. Try again in a minute, or tomorrow if it keeps happening.',
    ai_gemini_error:'Google Gemini couldn’t read these right now. Try again in a minute.',
    ai_offline:'No connection. Try again when you have signal.',
    ai_session_expired:'Your sign-in expired. Sign in again, then try again.',
    ai_refused:'These couldn’t be read. Try clearer photos.',
    ai_empty_completion:'Nothing came back. Try again, or retake the photos.'
  };
  var pending='';
  function fail(code){code='ai_'+code;if(!MSG[code])code='ai_gemini_error';pending=MSG[code];return{code:code}}
  function toast(m){var t=document.getElementById('toast');if(!t)return;t.textContent=m;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(function(){t.hidden=true},3500)}
  function watchMsg(){var e=document.getElementById('btMsg');if(!e)return;new MutationObserver(function(){if(!pending)return;var t=e.textContent;
    if(t.indexOf('Something went wrong reading the photos')===0){var m=pending;pending='';e.textContent=m}
    else if(t.indexOf('Some photos weren’t read.')===0){var m2=pending;pending='';e.textContent=m2+t.slice('Some photos weren’t read.'.length)}}).observe(e,{childList:true,characterData:true,subtree:true})}
  async function tok(){
    if(window.__sbToken)return window.__sbToken();
    var s=JSON.parse(localStorage.getItem('stopInTracker.session.v1')||'null');if(!s)throw new Error('signed out');return s.access_token}
  function b64(blob){return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(String(r.result).split(',')[1]||'')};r.onerror=rej;r.readAsDataURL(blob)})}
  /* make photos smaller before sending (handwriting stays readable at 2000px) */
  function shrink(f){return new Promise(function(res){if(!/^image\//.test(f.type)||/gif/.test(f.type)){res(f);return}
    var img=new Image(),u=URL.createObjectURL(f);
    img.onload=function(){var k=Math.min(1,2000/Math.max(img.width,img.height));if(k===1&&f.size<1.5e6){URL.revokeObjectURL(u);res(f);return}
      var c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);
      c.toBlob(function(b){res(b||f)},'image/jpeg',.85)};
    img.onerror=function(){URL.revokeObjectURL(u);res(f)};img.src=u})}
  var isText=function(f){return f&&(f.type==='text/plain'||f.__aiText!=null)};

  var sample={
    limits:async function(){return{images:{maxCount:4,maxInputBytes:4e7,mediaTypes:['image/*']}}},
    json:async function(prompt,opts){opts=opts||{};pending='';
      var files=opts.images||[],m=/start at (\d+)/.exec(prompt),first=m?+m[1]:1,parts=[];
      for(var i=0;i<files.length;i++){var f=files[i];
        if(isText(f)){parts.push({text:'Photo '+(first+i)+' is not a photo: it is a note the rep typed or spoke out loud (speech-to-text, so names and numbers may be spelled by sound; list any you are unsure of in "unclear"):\n'+(f.__aiText!=null?f.__aiText:await f.text())});continue}
        parts.push({text:'Photo '+(first+i)+':'});var b=await shrink(f);parts.push({mime:b.type||f.type||'image/jpeg',data:await b64(b)})}
      var t;try{t=await tok()}catch(e){throw fail('session_expired')}
      var r;try{r=await fetch(FN,{method:'POST',signal:opts.signal,headers:{'Content-Type':'application/json','apikey':KEY,'Authorization':'Bearer '+t},
        body:JSON.stringify({prompt:prompt+'\n\nToday is '+new Date().toLocaleDateString('en-CA')+'.',parts:parts})})}
      catch(e){if(opts.signal&&opts.signal.aborted)throw{code:'cancelled'};throw fail(navigator.onLine===false?'offline':'not_setup')}
      var j=null;try{j=await r.json()}catch(e){}
      if(r.status===404)throw fail('not_setup');
      if(r.status===401)throw fail('session_expired');
      if(!r.ok||!j||j.error){if(j&&j.message)console.warn('read-notes:',j.message);throw fail((j&&j.error)||'gemini_error')}
      var txt=String(j.text||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'');
      try{return JSON.parse(txt)}catch(e){throw{code:'invalid_json'}}}
  };

  /* ---------- voice: the browser's own speech recognition ---------- */
  function makeDict(){var SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return null;
    var fin=[],st=[],rec=null;
    function set(s){st.forEach(function(f){try{f({state:s})}catch(e){}})}
    return{
      onFinal:function(f){fin.push(f)},onState:function(f){st.push(f)},
      start:function(){return new Promise(function(res,rej){var started=false,done=false;
        try{rec=new SR()}catch(e){rej({code:'failed'});return}
        rec.lang=navigator.language&&/^en/i.test(navigator.language)?navigator.language:'en-CA';rec.continuous=true;rec.interimResults=false;
        rec.onstart=function(){started=true;set('listening');if(!done){done=true;res()}};
        rec.onresult=function(e){for(var i=e.resultIndex;i<e.results.length;i++){if(e.results[i].isFinal){var t=String(e.results[i][0].transcript||'').trim();if(t)fin.forEach(function(f){try{f({text:t})}catch(x){}})}}};
        rec.onerror=function(e){var c=(e.error==='not-allowed'||e.error==='service-not-allowed')?'not_granted':e.error;
          if(!started&&!done){done=true;rej({code:c})}else if(e.error==='network')toast('Voice needs an internet connection')};
        rec.onend=function(){rec=null;set('idle');if(!done){done=true;rej({code:'failed'})}};
        try{rec.start()}catch(e){done=true;rej({code:'failed'})}})},
      stop:async function(){if(rec)try{rec.stop()}catch(e){}}
    }}
  var dict=makeDict();

  if(window.claude)window.claude.use=async function(k){
    if(k==='sample')return URL0?sample:Promise.reject({code:'unavailable'});
    if(k==='dictation'){if(dict)return dict;throw{code:'unavailable'}}
    return base(k)};

  /* ---------- "Say or type stops" box in the Add-from-photos window ---------- */
  var CSS='.aisay{margin-top:12px;padding:12px;border:1px dashed var(--line,#ccc);border-radius:14px}.aisay textarea{width:100%;min-height:96px}.aisay .row{gap:8px;margin-top:8px;flex-wrap:wrap}'
    +'.btthumbs .aitxt{width:100%;height:100%;padding:20px 6px 4px;font-size:10px;line-height:1.25;overflow:hidden;background:#fffbe9;color:#333;box-sizing:border-box}';
  function setup(){var d=document.getElementById('batchDrawer'),th=document.getElementById('btThumbs');if(!d||!th||document.getElementById('aiSay'))return;
    var st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
    var h=d.querySelector('h2');if(h)h.textContent='Add stops from photos or voice';
    var p=d.querySelector('p.hint');if(p)p.textContent='Take photos of your handwritten stops, or say them out loud. Google Gemini reads them and flags anything unclear, and you check every stop before anything is saved.';
    var bb=document.getElementById('batchBtn');if(bb){bb.textContent='📷 Photos / voice';bb.title='Add stops from photos of your notes, or by voice'}
    var box=document.createElement('div');box.id='aiSay';
    box.innerHTML='<button type="button" id="aiSayOpen">🎤 Say or type stops instead</button>'
      +'<div class="aisay" id="aiSayBox" hidden><label class="l" for="aiSayTxt" style="margin-top:0">Tell it about your stops'+(dict?' (tap 🎤 and talk, tap again to stop)':'')+'</label>'
      +'<div class="withmic"><textarea id="aiSayTxt" placeholder="e.g. Stopped at 12 Main Street Georgetown. ABC Framing, talked to Tony, 905 555 1234. Framing a house, using United, might need a scissor lift next week."></textarea>'
      +(dict?'<button type="button" class="mic" data-mic="aiSayTxt" aria-label="Say your stops">🎤</button>':'')+'</div>'
      +'<div class="hint" style="margin-top:6px">You can do several stops at once. Say the address, company, who you talked to and what they need.</div>'
      +'<div class="row"><button type="button" class="primary" id="aiSayAdd">Add to the list</button><button type="button" class="ghost small" id="aiSayX">Cancel</button></div></div>';
    th.parentNode.insertBefore(box,th.nextSibling);
    var open=function(v){document.getElementById('aiSayBox').hidden=!v;document.getElementById('aiSayOpen').hidden=v;if(v)document.getElementById('aiSayTxt').focus()};
    var stopMic=function(){try{if(dict)dict.stop()}catch(e){}};
    document.getElementById('aiSayOpen').onclick=function(){open(true)};
    document.getElementById('aiSayX').onclick=function(){stopMic();open(false)};
    document.getElementById('aiSayAdd').onclick=function(){var ta=document.getElementById('aiSayTxt'),t=ta.value.trim(),inp=document.getElementById('btFiles');
      if(!t){ta.focus();return}stopMic();
      /* hand it to the app the same way a picked photo arrives */
      try{var f=new File([t],'Spoken note.txt',{type:'text/plain'}),dt=new DataTransfer();dt.items.add(f);inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}))}catch(e){console.error(e);return}
      ta.value='';open(false);toast('Added. Tap Read my notes when you’re ready.')};
    /* show typed/spoken notes as text instead of a broken picture */
    var fix=function(){th.querySelectorAll('figure img:not([data-aichk])').forEach(function(im){im.setAttribute('data-aichk','1');
      fetch(im.src).then(function(r){return r.blob()}).then(function(bl){if(bl.type!=='text/plain')return;return bl.text().then(function(t){
        if(!im.isConnected)return;var dv=document.createElement('div');dv.className='aitxt';dv.textContent='🎤 '+t;im.replaceWith(dv)})}).catch(function(){})})};
    new MutationObserver(fix).observe(th,{childList:true});watchMsg()}
  /* ---------- Notes tab: AI call notes + summaries (same read-notes function, audio or text) ---------- */
  var NMSG={not_setup:'AI isn’t set up yet. The Gemini setup in Supabase needs to be finished.',bad_key:'The Gemini key in Supabase isn’t working. Check the GEMINI_API_KEY secret.',
    rate_limited:'The free AI limit is used up for now. Try again in a minute, or tomorrow if it keeps happening.',gemini_error:'Google Gemini couldn’t do that right now. Try again in a minute.',
    offline:'No connection. Try again when you have signal.',session_expired:'Your sign-in expired. Sign in again, then try again.',refused:'Gemini wouldn’t answer that one.',empty_completion:'Nothing came back. Try again.',invalid_json:'The AI answer came back garbled. Try again.'};
  function nerr(c,m){return{code:c,message:NMSG[c]||NMSG.gemini_error,detail:m||''}}
  async function callFn(prompt,parts){var t;try{t=await tok()}catch(e){throw nerr('session_expired')}
    var r;try{r=await fetch(FN,{method:'POST',headers:{'Content-Type':'application/json','apikey':KEY,'Authorization':'Bearer '+t},body:JSON.stringify({prompt:prompt,parts:parts})})}
    catch(e){throw nerr(navigator.onLine===false?'offline':'gemini_error')}
    var j=null;try{j=await r.json()}catch(e){}
    if(r.status===404)throw nerr('not_setup');if(r.status===401)throw nerr('session_expired');
    if(!r.ok||!j||j.error){throw nerr((j&&j.error)||'gemini_error',j&&j.message)}
    var txt=String(j.text||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'');
    try{return JSON.parse(txt)}catch(e){throw nerr('invalid_json')}}
  /* blobs: audio recordings. Gemini is picky about audio type names, so try the close ones in turn. */
  window.__aiJson=async function(prompt,blobs){var parts=[],alts=[];
    for(var i=0;i<(blobs||[]).length;i++){var b=blobs[i],ty=(b.type||'audio/webm').split(';')[0];
      alts.push(ty==='audio/mp4'||ty==='audio/x-m4a'?['audio/mp4','audio/m4a','audio/aac']:ty==='audio/webm'?['audio/webm','audio/ogg']:[ty]);parts.push({mime:ty,data:await b64(b)})}
    for(var k=0;;k++){var tried=false;parts.forEach(function(p,ix){if(alts[ix]&&alts[ix][k]){p.mime=alts[ix][k];tried=true}});
      try{return await callFn(prompt,parts)}catch(e){if(!(e.code==='gemini_error'&&/mime|unsupported|format|invalid argument/i.test(e.detail||'')&&alts.some(function(a){return a[k+1]})))throw e}}};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
})();
