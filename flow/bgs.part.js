let uid=0;
const topoSVG=()=>{let s='<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"><g>';for(const[ox,oy]of[[380,300],[1180,640],[900,180]]){for(let r=1;r<=18;r++){let d='';for(let a=0;a<=64;a++){const t=a/64*Math.PI*2,rr=r*24+Math.sin(t*3+r*.7)*10+Math.cos(t*5+ox)*6;d+=(a?'L':'M')+(ox+Math.cos(t)*rr*1.25).toFixed(0)+','+(oy+Math.sin(t)*rr).toFixed(0)}s+=`<path class="${(r===6&&ox===380)||(r===9&&ox===1180)?'hot':''}" d="${d}Z"/>`}}return s+'</g></svg>'};
const wavesSVG=()=>{let s='<svg viewBox="0 0 1600 1000" preserveAspectRatio="none"><g>';for(let k=0;k<14;k++){let d='';for(let x=-200;x<=2000;x+=40){const y=640+k*24+Math.sin(x/180+k*.5)*38+Math.sin(x/70+k)*6;d+=(x===-200?'M':'L')+x+','+y.toFixed(0)}s+=`<path d="${d}"/>`}return s+'</g></svg>'};
const hexSVG=()=>{const id='hx'+(++uid);return `<svg><defs><pattern id="${id}" width="56" height="97" patternUnits="userSpaceOnUse"><path d="M28 0 56 16v32L28 64 0 48V16zM28 64v33"/></pattern></defs><rect width="100%" height="100%" fill="url(#${id})"/></svg>`};
const roadsSVG=()=>`<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"><path stroke-width="6" d="M-50 760C300 650 700 600 1650 520"/><path stroke-width="4" d="M560-20C600 300 700 600 760 1020"/><path stroke-width="3" d="M-50 420C400 380 900 360 1650 330"/><path stroke-width="2" d="M1100-20C1050 300 1150 600 1300 1020"/><path stroke-width="2" d="M200 1020C260 800 300 500 240-20"/>${[[620,560],[1080,350],[300,470],[1230,700],[760,250]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="5"/><circle class="p" cx="${x}" cy="${y}" r="5"/>`).join('')}</svg>`;
const embers=()=>Array.from({length:22},(_,i)=>`<b style="left:${(i*37)%100}%;--s:${2+i%3}px;--d:${9+(i*7)%11}s;--dl:-${(i*1.3).toFixed(1)}s"></b>`).join('')+'<i></i>';
const orbs=()=>[[8,12,38,'var(--acc)',18],[62,6,30,'var(--violet)',22],[70,58,42,'var(--acc-2)',26],[20,64,26,'var(--blue)',20]].map(([l,t,w,c,d])=>`<b style="left:${l}%;top:${t}%;width:${w}vmax;height:${w}vmax;--c:${c};--d:${d}s"></b>`).join('');
const BGS=[
 ['contour','Contour',topoSVG,1],['graphite','Graphite',()=>'<i></i>'],['dusk','Dusk',()=>'<i></i>',1],['glow','Red glow',()=>'<i></i><i></i>',1],
 ['mesh','Mesh',()=>'<i></i>',1],['blueprint','Blueprint',()=>'<i></i>'],['waves','Waves',wavesSVG,1],['grain','Film grain',()=>'<i></i><i></i>'],
 ['aurora','Aurora',()=>'<i></i>',1],['pinstripe','Pinstripe',()=>'<i></i><i></i>'],['halo','Halo',()=>'<i></i>',1],['spotlight','Spotlight',()=>'<i></i>',1],
 ['dust','Dust',()=>'<i></i><i></i>'],['hex','Hex grid',hexSVG],['embers','Embers',embers,1],['split','Split tone',()=>'<i></i><i></i>'],
 ['orbs','Glass orbs',orbs,1],['roads','Survey',roadsSVG],['sweep','Sweep',()=>'<i></i>',1],['plain','Plain',()=>'']
];
