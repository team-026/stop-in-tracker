  /* inline colours: light backgrounds -> tinted glass, dark text -> light text (originals kept, restored when the theme is off) */
  function hls(r,g,b){r/=255;g/=255;b/=255;var mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,h=0,s=0;if(mx!==mn){var d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h/=6}return[h,l,s]}
  function hsl(h,l,s,a){return 'hsla('+Math.round(h*360)+','+Math.round(s*100)+'%,'+Math.round(l*100)+'%,'+(a==null?1:a)+')'}
  function parse(t){var m;if((m=/^#([0-9a-f]{3,8})$/i.exec(t))){var x=m[1];if(x.length<5)x=x.replace(/./g,'$&$&');return[parseInt(x.substr(0,2),16),parseInt(x.substr(2,2),16),parseInt(x.substr(4,2),16),x.length===8?parseInt(x.substr(6,2),16)/255:1]}
    if((m=/^rgba?\(([^)]*)\)$/i.exec(t))){var p=m[1].split(/[ ,\/]+/).filter(Boolean).map(parseFloat);return[p[0],p[1],p[2],p.length>3?p[3]:1]}
    if(t==='white')return[255,255,255,1];if(t==='black')return[0,0,0,1];return null}
  var TOK=/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b/gi;
  function map(val,role){return val.replace(TOK,function(t){var c=parse(t);if(!c||c[3]<.5)return t;var q=hls(c[0],c[1],c[2]),h=q[0],l=q[1],s=q[2],neutral=s<.18||(l>.9&&s<.35);
    if(role==='bg'){if(l<=.6)return t;return neutral?'#232c38':hsl(h,.22,Math.min(s,.7),.9)}
    if(role==='fg'){if(l>=.55)return t;return neutral?hsl(.58,.97-l*.38,.14):hsl(h,Math.max(.74,1-l),Math.min(s,.9))}
    if(role==='bd'){if(l>.6)return neutral?'rgba(255,255,255,.18)':hsl(h,.6,Math.min(s,.7),.55);return t}return t})}
  function fix(el){var st=el.getAttribute('style');if(!st||el.__glSet===st)return;
    if(!/(color|background|border|--t[ck])[^;]*(#|rgb|white|black)/i.test(st)){return}
    el.__glOrig=st;var out=st.replace(/(^|;)\s*(background(?:-color)?|color|border(?:-[a-z]+)?|--tc|--tk)\s*:([^;]*)/gi,function(all,sep,prop,v){var p=prop.toLowerCase();var role=(p.indexOf('background')===0||p==='--tc')?'bg':(p==='color'||p==='--tk')?'fg':(/radius|width|style/.test(p)?null:'bd');if(!role||/url\(/.test(v))return all;return sep+prop+':'+map(v,role)});
    if(out!==st){el.__glSet=out;el.setAttribute('style',out)}else el.__glSet=st}
  function restore(el){if(el.__glOrig!=null&&el.getAttribute('style')===el.__glSet){el.__glSet=el.__glOrig;el.setAttribute('style',el.__glOrig)}}
  function sweep(n){if(!isDark())return;if(n.nodeType!==1)return;if(n.hasAttribute('style'))fix(n);var a=n.querySelectorAll('[style]');for(var i=0;i<a.length;i++)fix(a[i])}
  var mo=new MutationObserver(function(ms){if(!isDark())return;for(var i=0;i<ms.length;i++){var m=ms[i];if(m.type==='attributes')fix(m.target);else for(var j=0;j<m.addedNodes.length;j++)sweep(m.addedNodes[j])}});
  function start(){sweep(document.body);mo.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['style']})}
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
  var wasDark=null;new MutationObserver(function(){var dk=isDark();if(dk===wasDark)return;wasDark=dk;if(dk)sweep(document.body);else{var a=document.querySelectorAll('[style]');for(var i=0;i<a.length;i++)restore(a[i])}}).observe(root,{attributes:true,attributeFilter:['class']});

