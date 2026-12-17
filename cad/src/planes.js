// Construction plane commands are associative where the model supplies a face,
// edge, axis or plane. Points picked inside a face are fixed world coordinates.
import {compactHead} from './operations.js';

const plane = (key,label='Base') => ({key,label,type:'plane'});
const line = (key,label='Eje') => ({key,label,type:'axis'});
const point = (key,label='Punto') => ({key,label,type:'point'});
const edge = (key,label='Arista') => ({key,label,type:'edge'});
const modes = {
  offset: {title:'Desfase', refs:[plane('base')], value:'offset', unit:'mm', initial:15, defaults:['XY']},
  at_angle: {title:'Ángulo', refs:[plane('base'),line('axis')], value:'angle', unit:'°', initial:45, defaults:['XY','X']},
  midplane: {title:'Plano medio', refs:[plane('a','Plano A'),plane('b','Plano B')],defaults:['XY']},
  three_points: {title:'Tres puntos', refs:[point('a','Punto A'),point('b','Punto B'),point('c','Punto C')]},
  tangent: {title:'Tangente', refs:[{key:'face',label:'Cara curva',type:'face'}]},
  two_edges: {title:'Dos aristas', refs:[edge('a','Arista A'),edge('b','Arista B')]},
  through: {title:'Por punto', cmd:'offset',refs:[plane('base'),point('through')],defaults:['XY']},
  perpendicular: {title:'Perpendicular',refs:[plane('plane'),line('line','Recta')],defaults:['XY','X']},
  axis_point: {title:'Eje y punto',refs:[line('axis'),point('point')],defaults:['Z']},
  square_to_line: {title:'Normal en punto',refs:[line('line','Recta'),point('point')],defaults:['X']},
  along_path: {title:'En trayectoria',refs:[edge('path','Trayectoria')],value:'t',unit:'%',initial:50},
};
const labels={offset:'Distancia',angle:'Ángulo',t:'Posición'};
const hints={plane:'Toca una cara plana',axis:'Toca una arista recta',point:'Toca un punto de la pieza',face:'Toca una cara curva',edge:'Toca una arista'};
const fallback={plane:'Elegir',axis:'Elegir',point:'Tocar',face:'Tocar',edge:'Tocar'};
const choices=Object.keys(modes);
const def=t=>modes[t.datum.mode];
function conflict(t) {
  const seen=new Set();
  for (const r of def(t).refs) {
    const value=t.params[r.key];
    if (!value) continue;
    const key=t.datum.picks[r.key]?.key ?? JSON.stringify(value);
    if (seen.has(key)) return 'Elige referencias distintas.';
    seen.add(key);
  }
  return '';
}
const ready=t=>def(t).refs.every(r=>t.params[r.key]!=null) && !conflict(t);
const axisValue=(mode,value)=>mode==='at_angle'?value:{axis:value};
const numeric=(mode,v)=>mode.unit==='°'?v+' deg':mode.unit==='%'?v/100:v;
const isPlane=f=>f.type==='ConstructionPlane';
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const offsetPoint=(origin,dir,d)=>origin.map((n,i)=>n+dir[i]*d);

export function createPlanes({S,cad,view,variant,esc,icon,glyph,nfmt,proj,toast,renderUI,
  startTool,runTool,openKeypad,kpEval,sketchFrame}) {
  const saved=()=>cad.timeline.slice(0,cad.state.marker??cad.timeline.length)
    .filter(f=>isPlane(f) && !f.suppressed && !f.error).reverse().map(f=>f.name);
  function make(mode,name,bases) {
    const m=modes[mode], params={name};
    m.defaults?.forEach((v,i)=>{
      const r=m.refs[i];
      params[r.key]=r.type==='axis'?axisValue(mode,v):v;
    });
    if (m.value) params[m.value]=numeric(m,m.initial);
    const focus=(m.refs.find(r=>!params[r.key])||m.refs[0]).key;
    return {cmd:'construct.plane.'+(m.cmd||mode),params,
      datum:{mode,focus,name,bases,value:m.initial,picks:{},frame:null}};
  }
  function open(pick) {
    let i=1;
    while(cad.timeline.some(f=>f.name==='Plano '+i)) i++;
    const config=make(pick?.kind==='edge'?'along_path':'offset','Plano '+i,saved());
    if (variant==='c' && !pick) config.datum.focus='method';
    if (pick) assign(config,def(config).refs[0],{[pick.kind]:pick.point},pick);
    return startTool('workplane',config.params,config);
  }

  // Ask the kernel for the exact world frame via an unpublished, temporary
  // sketch. The nested checkpoint restores the plane's history, even on error.
  async function resolve(t) {
    const state=t.datum;
    const {checkpoint}=await cad.query('edit.checkpoint');
    try {
      await cad.query('sketch.create',{plane:state.name,project_edges:false});
      const {frame}=await sketchFrame();
      state.frame=frame;
    } finally {
      await cad.query('edit.restore_checkpoint',{checkpoint});
    }
  }
  function update(t) {
    t.err=t.warn=null;
    t.datum.frame=null;
    view.setSelection(Object.values(t.datum.picks));
    renderUI();
    return runTool();
  }
  function assign(t,r,value,pick) {
    const d=t.datum;
    t.params[r.key]=value;
    if (pick) d.picks[r.key]=pick;
    else delete d.picks[r.key];
    d.focus=def(t).refs.find(a=>!t.params[a.key])?.key ?? r.key;
  }
  // The drawn mesh joins tangent segments around a fillet. Use the kernel's
  // endpoints to distinguish straight edges, and snap points to real vertices.
  async function refine(t,pick) {
    t.edges ??= new Map();
    if (!t.edges.has(pick.body)) {
      t.edges.set(pick.body,cad.query('model.edges',{body:pick.body}).then(r=>r.edges).catch(()=>[]));
    }
    const edges=await t.edges.get(pick.body);
    let closest=9, vertex;
    for (const {start,end,length,index} of edges) {
      if (!start || !end || dist(start,end)<1e-6) continue;
      if (pick.kind==='edge') {
        if (Math.abs(length-dist(start,end))>1e-5) continue;
        if (dist(start,pick.point)+dist(end,pick.point)-length>.002) continue;
        pick.key=pick.body+':line:'+index;
        pick.endpoints=[...start,...end];
        return;
      }
      for (const v of [start,end]) {
        const px=dist(proj(v),proj(pick.point));
        if (px<closest && dist(v,pick.point)<view.spherical.radius*.025) {
          closest=px;
          vertex=v;
        }
      }
    }
    return vertex;
  }
  async function tap(t,x,y) {
    const m=def(t),d=t.datum;
    const r=m.refs.find(a=>a.key===d.focus) ?? m.refs.find(a=>!t.params[a.key]) ?? m.refs[0];
    const kind=['axis','edge'].includes(r.type)?'edge':'face';
    const pick=view.pick(x,y,kind);
    if (!pick) return toast(hints[r.type]);
    const vertex=(kind==='edge'||r.type==='point') && await refine(t,pick);
    if (S.tool!==t || t.closing || t.datum!==d) return;
    if (r.type==='point') assign(t,r,vertex?{vertex}:{point:pick.point});
    else assign(t,r,{[pick.kind]:pick.point},pick);
    return update(t);
  }
  function setMethod(t,mode) {
    if (!modes[mode]) return;
    if (mode===t.datum.mode) {
      t.datum.focus=def(t).refs[0].key;
      return renderUI();
    }
    const before=def(t).refs.find(r=>r.type==='plane');
    const after=modes[mode].refs.find(r=>r.type==='plane');
    const data=make(mode,t.datum.name,t.datum.bases);
    if (before && after && t.params[before.key]) {
      data.params[after.key]=t.params[before.key];
      if (t.datum.picks[before.key]) data.datum.picks[after.key]=t.datum.picks[before.key];
    }
    Object.assign(t,data);
    return update(t);
  }
  function setValue(t,value) {
    const m=def(t);
    if (m.unit==='%') value=Math.max(0,Math.min(value,100));
    t.datum.value=value;
    t.params[m.value]=numeric(m,value);
    return update(t);
  }
  function edit(t) {
    const m=def(t);
    return openKeypad({id:'plane-value',label:labels[m.value],unit:m.unit,noParam:true,
      signed:m.unit!=='%',min:0,max:m.unit==='%'?100:undefined,get:()=>t.datum.value,
      set:expr=>setValue(t,kpEval(expr).v)});
  }
  function action(t,act,id) {
    const d=t.datum,m=def(t);
    if (act==='method') return setMethod(t,id);
    if (act==='focus') {d.focus=id;return renderUI();}
    if (act==='edit') return edit(t);
    if (act==='flip') return setValue(t,-d.value);
    if (act==='step') return setValue(t,d.value+Number(id));
    if (act==='value') return setValue(t,Number(id));
    if (act==='ref') {
      const r=m.refs.find(a=>a.key===d.focus);
      if (!r) return;
      const v=r.type==='axis'?axisValue(d.mode,id):r.type==='point'?{point:[0,0,0]}:id;
      assign(t,r,v);
      return update(t);
    }
    if (act==='clear') {
      delete t.params[id];delete d.picks[id];d.focus=id;
      return update(t);
    }
  }

  function refText(t,r) {
    const v=t.params[r.key];
    if (!v) return fallback[r.type];
    if (typeof v==='string') return v;
    if (v.vertex) return 'Vértice';
    if (v.point) return v.point.every(n=>!n)?'Origen':'Fijo';
    return v.axis || (v.edge?'Arista':'Cara');
  }
  function errorMessage(t) {
    if (!t.err) return conflict(t);
    const errors={
      offset:'Elige una cara plana u otro plano de referencia.',
      midplane:'Elige dos planos o caras planas diferentes.',
      at_angle:'Elige otro eje o una base plana.',
      tangent:'Selecciona la superficie curva, no el borde.',
      perpendicular:'La recta debe ser paralela al plano base.',
      axis_point:'Elige un punto fuera del eje.',
      three_points:'Elige tres puntos distintos que no estén alineados.',
      two_edges:'Elige dos aristas rectas en un mismo plano.',
      along_path:'Elige una arista continua de la pieza.',
    };
    return errors[t.datum.mode] || 'Referencias incompatibles. Cambia la selección.';
  }
  const btn=(act,id,body,on=false,label='')=>`<button data-act="wp-${act}" data-id="${esc(id)}"
    ${label?`aria-label="${esc(label)}"`:''} aria-pressed="${on}">${body}</button>`;
  const row=(body,cls='')=>`<div class="op-row wp-row ${cls}">${body}</div>`;
  const select=(mode)=>`<label class="choice wp-select"><select aria-label="Método del plano" data-wp-method>
    ${variant==='c'?'<option value="" disabled selected>Más</option>':''}
    ${choices.map(k=>`<option value="${k}" ${variant==='a' && mode===k?'selected':''}>${modes[k].title}</option>`).join('')}
    </select>${glyph('chevD')}</label>`;
  function panel(t) {
    const d=t.datum, m=def(t), f=d.focus;
    const ref=m.refs.find(a=>a.key===f);
    const value=nfmt(d.value??0)+(m.unit==='mm'?' mm':m.unit||'');
    const inc=m.value==='angle'?15:m.value==='offset'?1:10;
    const head=compactHead('Nuevo plano',t.ran && !!d.frame && !t.err,glyph,esc,errorMessage(t),ref?hints[ref.type]:'');
    const tab=(id,label,text)=>btn('focus',id,`<small>${esc(label)}</small><strong>${esc(text)}</strong>`,f===id);
    const refs=m.refs.map(r=>tab(r.key,r.label,refText(t,r))).join('');
    const editButton=btn('edit','',esc(value)+glyph('pencil'),false,'Editar '+labels[m.value]);
    const flip=btn('flip','',glyph('flip'),false,'Invertir sentido');
    const step=sign=>btn('step',sign*inc,glyph(sign>0?'plus':'minus'),false,sign>0?'Aumentar':'Reducir');
    const presets=()=>row(step(-1)+editButton+step(1)+(m.unit==='%'?'':flip),'wp-steps');
    function options(r) {
      const keys=r.type==='plane'?[...d.bases,'XY','XZ','YZ']:r.type==='axis'?['X','Y','Z']:r.type==='point'?['Origen']:[];
      const buttons=keys.map(k=>btn('ref',k,esc(k),refText(t,r)===k)).join('');
      const remove=t.params[r.key]?btn('clear',r.key,glyph('x'),false,'Quitar '+r.label):'';
      const tip=`<span class="wp-tip">${variant==='a' && r.type==='plane'?'Toca una cara':hints[r.type]}</span>`;
      return row(tip+buttons+remove,'wp-options');
    }
    const method=select(d.mode);
    let body;
    if (variant==='a') {
      // Two fixed rows: method and active settings, then direct reference fields.
      const tools=m.value ? editButton+(m.unit==='%'?'':flip) : '';
      const fields=`<div class="wp-refs">${refs}</div>`;
      body=row(method+tools,'wp-controls')+
        `<div class="wp-inputs">${fields}${ref?options(ref):''}</div>`;
    } else {
      const shortTitle={at_angle:'Ángulo',midplane:'Medio',three_points:'3 puntos',square_to_line:'Normal',along_path:'En ruta',perpendicular:'Perpend.',two_edges:'2 aristas'};
      const tabs=tab('method','Tipo',shortTitle[d.mode]||m.title)+refs+(m.value?tab('value',labels[m.value],value):'');
      const methods=row(choices.slice(0,3).map(k=>btn('method',k,k==='midplane'?'Medio':modes[k].title,k===d.mode)).join('')+method,'wp-methods');
      const active=f==='method'?methods:f==='value'?presets():options(ref);
      body=active+`<div class="op-tabs">${tabs}</div>`;
    }
    return `<section class="operation workplane" aria-label="Nuevo plano">${head}${body}</section>`;
  }
  function sketchPanel() {
    const button=n=>`<button data-act="plane-pick" data-id="${esc(n)}">${esc(n)}</button>`;
    return `<section class="operation workplane sketch-base">
      <header class="floating-head"><b>Croquis</b><button class="float-x" data-act="tool-cancel" aria-label="Cancelar">${glyph('x')}</button></header>
      ${row('<span class="wp-tip">Toca una cara plana</span>'+['XY','XZ','YZ'].map(button).join(''))}
      ${row('<button data-act="tool" data-id="workplane">'+icon('plane')+'Nuevo plano</button>'+saved().map(button).join(''),'op-pick')}
    </section>`;
  }

  function overlay(t) {
    const d=t.datum;
    let svg='';
    for (const r of def(t).refs) {
      const pt=t.params[r.key]?.vertex || t.params[r.key]?.point || t.params[r.key]?.face || t.params[r.key]?.edge;
      if (!pt) continue;
      const [x,y]=proj(pt);
      const label=def(t).refs.length>1 && r.key.length===1?r.key.toUpperCase():'';
      svg+=`<circle cx="${x}" cy="${y}" r="${label?10:5}" fill="#122938" stroke="#ffcd61" stroke-width="2"/>
        <text x="${x}" y="${y+4}" text-anchor="middle" font-weight="700" font-size="12" fill="white">${label}</text>`;
    }
    if (!d.frame || view.datumFrame!==d.frame) return svg;
    const o=view.datumCenter, n=d.frame.normal;
    const [x,y]=proj(o), [u,v]=proj(offsetPoint(o,n,view.datumSpan*.18));
    const angle=Math.atan2(v-y,u-x)*180/Math.PI;
    if (d.mode==='offset') {
      const [a,b]=proj(offsetPoint(o,n,-d.value));
      svg+=`<path d="M${x} ${y}L${a} ${b}" stroke="#ffe6af" stroke-width="2" stroke-dasharray="4 3"/>
        <circle cx="${a}" cy="${b}" r="3" stroke="#ffe6af" fill="#132536"/>`;
    }
    svg+=`<g class="plane-normal" stroke="#ffcf65" fill="#ffcf65"><line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke-width="2.5"/>
      <circle cx="${x}" cy="${y}" r="4" fill="#163140" stroke-width="2"/>
      <path transform="translate(${u} ${v}) rotate(${angle})" d="M3 0L-7 -5V5Z"/></g>`;
    return svg;
  }
  return {open,ready,resolve,tap,action,panel,overlay,sketchPanel,setMethod};
}

// The dial adjusts the visible parameter in Panel and changes methods in Barra.
export function planeDial(t,variant,fire) {
  const d=t.datum,m=def(t);
  if (variant==='a' && m.value) {
    const values=m.value==='angle'?[-90,-45,0,30,45,60,90,135]:m.value==='t'?[0,10,25,50,75,90,100]:[-20,-10,-5,0,5,10,15,20];
    if (!values.includes(d.value)) values.push(d.value);
    return {kind:'plane-value',key:String(d.value),entries:values.sort((a,b)=>a-b).map(v=>[String(v),v+m.unit]),
      pick:key=>fire('value',key)};
  }
  const short=['Desfase','Ángulo','Medio','3 puntos','Tangente','2 aristas','Punto','Perp.','Eje + P','Normal','Ruta'];
  return {kind:'plane-mode',key:d.mode,entries:choices.map((k,i)=>[k,short[i]]),pick:key=>fire('method',key)};
}
