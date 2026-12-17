import { wheelController } from './wheel.js';
import { planeDial } from './planes.js';
// Angles are clockwise in screen coordinates. The reticle stays fixed at +45°.
const modes = {
  circle: [['center','Centro','Centro y radio'],['diameter','Diámetro','Dos extremos del diámetro'],['three','3 puntos','Tres puntos de la circunferencia']],
  rect: [['corners','Esquinas','Esquinas opuestas'],['center','Centro','Centro y esquina'],['three','3 puntos','Base y punto opuesto']],
  line: [['chain','Cadena','Líneas encadenadas'],['single','Tramo','Segmento independiente'],['mid','Medio','Punto medio y extremo']],
  arc: [['three','3 puntos','Extremos y punto de paso'],['ccw','Centro ↺','Centro y extremos · antihorario'],['cw','Centro ↻','Centro y extremos · horario']],
  slot: [['centers','Centros','Entre centros'],['overall','Extremos','Entre extremos'],['mid','Centro','Centro y extremo']],
  polygon: [['3','Triángulo'],['4','Cuadrado'],['5','Pentágono'],['6','Hexágono'],['8','Octágono'],['10','Decágono']],
  offset: [['1','1 mm'],['2','2 mm'],['3','3 mm'],['5','5 mm'],['10','10 mm'],['15','15 mm']],
  skFillet: [['1','R1'],['2','R2'],['3','R3'],['5','R5'],['8','R8'],['10','R10']]
};
const defaults={polygon:'6',offset:'3',skFillet:'3'};
const point=(r,a)=>[r*Math.cos(a*Math.PI/180),r*Math.sin(a*Math.PI/180)];
const wrap=(x,n)=>(x%n+n)%n;
const turn=a=>wrap(a+180,360)-180;
function sector(step){
  const a=45-step/2,b=45+step/2;
  return `M${point(70,a)}L${point(136,a)}A136 136 0 0 1 ${point(136,b)}L${point(70,b)}A70 70 0 0 0 ${point(70,a)}Z`;
}
function symbol(kind,key){
  const dots={center:[[0,0],[10,0]],diameter:[[-10,0],[10,0]],three:[[-10,0],[6,-8],[6,8]]};
  if(kind==='filter')return {
    auto:'<path d="M-8-11 9 2H1L5 10 1 12-4 3-9 9Z" fill="currentColor"/>',
    face:'<path d="M-12-4 2-11 12-5-2 3Z" fill="var(--signal)"/><path d="M-12-4V5L-2 12 12 4V-5M-2 12V3" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    edge:'<path d="M-12-4 2-11 12-5V4L-2 12-12 5Z M-12-4-2 3 12-5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M-2 3V12" stroke="var(--signal)" stroke-width="4"/>'
  }[key];
  if(kind==='circle')return `<circle r="10" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <path d="${key==='center'?'M0 0H10':key==='diameter'?'M-10 0H10':'M-10 0L6-8V8Z'}" stroke="currentColor" stroke-dasharray="2 2" fill="none"/>
    ${dots[key].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.7" fill="var(--signal)"/>`).join('')}`;
  if(kind==='polygon')return `<polygon points="${Array.from({length:+key},(_,i)=>point(11,i*360/key-90)).join(' ')}" stroke="currentColor" stroke-width="2" fill="none"/>`;
  return '';
}

export function radial({app,S,icon,glyph,toolInfo,renderUI,setSkTool,runTool,applyDisplay,esc,labelScale=1}) {
  const root=document.createElement('div');
  root.id='dial';
  app.append(root);
  const $=sel=>app.querySelector(sel);
  const fire=(act,id)=>$(`[data-act="${act}"]${id==null?'':`[data-id="${id}"]`}`)?.click();
  let drag=null, current, lastSketch, family, rotation=0, signature='';
  function context(){
    const sk=S.sk,t=S.tool;
    if(sk){
      if(sk!==lastSketch){family=null;lastSketch=sk;}
      const hub=['dimension','trim'].includes(sk.tool);
      if(!hub)family=sk.tool;
      const type=family;
      if(modes[type]){
        const entries=modes[type];
        return {kind:type,entries,hub,key:sk.variant??defaults[type]??entries[0][0],pick:key=>{
          sk.tool=type;sk.variant=key;sk.pts=[];sk.sel=[];sk.cur=null;renderUI();
        }};
      }
      const ids=['select','line','rect','circle','arc','slot','polygon','offset','skFillet'];
      if(type && !ids.includes(type))ids.push(type);
      return {kind:'draw',hub,key:type??'select',entries:ids.map(k=>[k,k==='select'?'Elegir':toolInfo(k)[1]]),pick:k=>{if(k!==sk.tool)setSkTool(k==='select'?null:k);}};
    }
    if(t?.datum)return planeDial(t,app.dataset.variant,(act,key)=>{
      app.dispatchEvent(new CustomEvent('plane-input',{detail:{act,key}}));
    });
    if(t?.kind==='plane')return {kind:'plane',entries:['XY','XZ','YZ'].map(k=>[k,k]),key:'XY',pick:k=>fire('plane-pick',k)};
    if(t?.kind==='revolve'){
      const value=parseFloat(t.params.angle);
      const angles=[45,90,135,180,225,270,315,360];
      if(!angles.includes(Math.abs(value)))angles.push(Math.abs(value));
      const signed=angles.sort((a,b)=>a-b).map(a=>value<0?-a:a);
      return {kind:t.kind,entries:signed.map(a=>[String(a),a+'°']),key:String(value),pick:k=>{t.params.angle=k+' deg';runTool();}};
    }
    if(t?.kind==='extrude' && t.hasBody && !t.selection){
      return {kind:t.kind,entries:[['new','Nuevo'],['join','Unir'],['cut','Cortar']],key:t.params.operation,pick:k=>fire('ex-op',k)};
    }
    if(t?.values?.length){
      const field=t.values[0].key, key=String(t.params[field]);
      const values=['1','2','3','5','6','8','10','15'];
      if(!values.includes(key))values.push(key);
      return {kind:t.kind,entries:values.map(k=>[k,k+' mm']),key,pick:k=>{t.params[field]=k;runTool();}};
    }
    if(t && t.kind!=='measure')return {kind:'view',key:S.display,entries:[['shaded','Sólido'],['wire','Aristas'],['xray','Rayos X']],pick:k=>{S.display=k;applyDisplay();renderUI();}};
    return {kind:'filter',key:S.filter,entries:[['auto','Auto','Selección automática'],['face','Caras'],['edge','Aristas']],pick:k=>{S.filter=k;renderUI();}};
  }
  function draw(delta=0){
    const {count,step,entries}=current;
    const angle=rotation+delta;
    const slot=wrap(Math.round(-angle/step),count);
    root.querySelectorAll('.slice').forEach((el,i)=>{
      const a=i*step+angle;
      el.setAttribute('transform',`rotate(${a})`);
      // Suppress the opposite label, which would peek out of the top left corner.
      el.lastElementChild.style.visibility=Math.abs(turn(a))>153?'hidden':'visible';
      el.lastElementChild.setAttribute('transform',`translate(73 73)rotate(${-a})scale(${labelScale})`);
      el.classList.toggle('nearest',i===slot);
    });
    const item=entries[slot%entries.length];
    root.setAttribute('aria-valuetext',item[2]||item[1]);
    root.setAttribute('aria-valuenow',slot%entries.length+1);
    const status=$('.dial-caption');
    if(status)status.textContent=current.hub&&!drag?toolInfo(S.sk.tool)[1]:item[2]||item[1];
  }
  function choose(delta){
    const {step,entries,pick}=current;
    const index=Math.round(-(rotation+delta)/step);
    const residual=rotation+delta+index*step;
    const before=signature;
    rotation=-index*step;
    root.classList.remove('hub-on');
    draw();
    pick(entries[wrap(index,entries.length)][0]);
    if(before===signature && residual && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      root.querySelector('.sectors').animate([{transform:'rotate('+residual+'deg)'},{transform:'rotate(0deg)'}],{duration:155,easing:'ease-out'});
    }
  }
  function angle(e){
    const b=root.getBoundingClientRect();
    return Math.atan2(e.clientY-b.y-b.height/2,e.clientX-b.x-b.width/2)*180/Math.PI;
  }
  const wheel = app.dataset.variant==='c' &&
    wheelController({app,root,S,choose,angle,draw,turn});
  root.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0 || e.target.closest('button'))return;
    e.preventDefault();root.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,last:angle(e),delta:0};
  };
  root.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const a=angle(e);
    drag.delta+=turn(a-drag.last);drag.last=a;
    if(Math.abs(drag.delta)>2)root.classList.remove('hub-on');
    draw(drag.delta);
  };
  root.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    const delta=Math.abs(drag.delta)<3?turn(45-angle(e)):drag.delta;
    drag=null;choose(delta);if(wheel)wheel.picked();
  };
  root.onlostpointercapture=()=>{if(drag){drag=null;renderUI();}};
  root.onkeydown=e=>{
    if(e.target!==root || !['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(e.key))return;
    e.preventDefault();choose((['ArrowLeft','ArrowUp'].includes(e.key)?1:-1)*current.step);
  };
  root.onwheel=e=>{e.preventDefault();if(e.deltaY)choose(-Math.sign(e.deltaY)*current.step);};
  function render(){
    if(drag)return;
    const c=context(), n=c.entries.length;
    const count=n<6?n*2:n,step=360/count;
    current={...c,count,step};
    const index=Math.max(0,c.entries.findIndex(a=>a[0]===c.key));
    const sig=c.kind+JSON.stringify(c.entries);
    if(signature!==sig){signature=sig;rotation=-index*step;}
    else rotation+=turn((-index*step-rotation)*count/n)*n/count;
    const path=sector(step);
    const sk=S.sk;
    const modelHub=['plane','measure'].includes(S.tool?.kind);
    const centers=sk?['dimension','trim']:S.tool&&!modelHub?['fit','display']:['sketch','measure'];
    const center=centers.map(k=>{
      const active=sk?sk.tool===k:modelHub && (k==='sketch'?S.tool.kind==='plane':S.tool.kind==='measure');
      const label={fit:'Ajustar',display:'Vista',trim:'Recortar',dimension:'Cota'}[k]||toolInfo(k)[1];
      const act=active && modelHub?'tool-cancel':['fit','display'].includes(k)?k:'tool';
      return `<button data-act="${act}" data-id="${k}" aria-label="${label}" aria-pressed="${!!active}">${act==='tool'||act==='tool-cancel'?icon(k):glyph(k==='display'?'layers':k)}<span>${label}</span></button>`;
    }).join('');
    root.classList.toggle('hub-on',!!c.hub||modelHub);
    root.setAttribute('role','slider');root.tabIndex=0;
    root.setAttribute('aria-label','Girar selector');root.setAttribute('aria-valuemin',1);root.setAttribute('aria-valuemax',n);
    const sectors=Array.from({length:count},(_,i)=>{
      const [key,name]=c.entries[i%n];
      const pic=symbol(c.kind,key);
      const image=pic||icon(c.kind.startsWith('plane-')?'plane':c.kind==='draw'?key:c.kind==='extrude'&&key==='new'?'newBody':c.kind==='extrude'&&['join','cut'].includes(key)?key:({filter:'select',view:'appearance',plane:'plane'}[c.kind]||c.kind)).replace('<svg ', '<svg x="-14" y="-14" width="28" height="28" ');
      return `<g class="slice"><path d="${path}"/><g><g transform="translate(0 -7)">${image}</g><text y="19" text-anchor="middle">${esc(name==='Rectángulo'?'Rectáng.':name)}</text></g></g>`;
    }).join('');
    root.innerHTML=`<svg class="disc" viewBox="-140 -140 280 280"><g class="sectors">${sectors}</g><path class="target" d="${path}"/></svg><div class="hub">${center}</div>`;
    const container=$('#dock .guide')||$('.toolbar .ti');
    if(container){
      const cap=document.createElement('strong');cap.className='dial-caption';container.prepend(cap);
    }
    draw();
    if(wheel)wheel.update();
  }
  return render;
}
