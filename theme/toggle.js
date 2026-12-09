/* test page only: switch between the new and old look */
document.addEventListener('DOMContentLoaded',function(){setTimeout(function(){var bar=document.getElementById('localBar');if(!bar)return;var b=document.createElement('button');b.type='button';
function lbl(){b.textContent=document.documentElement.classList.contains('glass')?'🎨 Show old look':'🎨 Show new look'}
b.onclick=function(){document.documentElement.classList.toggle('glass');lbl()};lbl();bar.appendChild(b);
var sp=bar.querySelector('span');if(sp)sp.textContent='🧪 Style test with fake sample data (nothing here is real or saved online)';},0)});
