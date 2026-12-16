import { radial } from './radial.js';
// Seven interaction models for the same editor. All tools use the regular data-act handlers.
export function createLab({S,cad,view,app,renderUI,icon,glyph,esc,featureLook,toolInfo,setSkTool,runTool,applyDisplay,clearPick,guard,sketchSessions}) {
  const ui = Number(new URLSearchParams(location.search).get('ui')) || 1;
  const names = ['Panel','Órbita','Taller','Plano','Historial','Compás','Rotor'];
  app.dataset.ui = ui;
  const dial=ui>=6 && radial({app,S,icon,glyph,toolInfo,renderUI,setSkTool,runTool,applyDisplay,esc});
  if(dial) app.classList.add('radial');
  if (ui===2 || ui===4 || ui===7) {
    view.grid.traverse(o=>{if(o.material){o.material.transparent=true;o.material.opacity=.23;}});
  }
  const $ = id => document.getElementById(id);
  const btn = (act,id,label,art='',on=false) => `<button data-act="${act}" data-id="${esc(id)}" aria-pressed="${on}">${art}<span>${esc(label)}</span></button>`;
  const tool = id => btn('tool',id,toolInfo(id)[1],icon(id),S.sk?.tool===id);
  const tools = ids => ids.map(tool).join('');
  const more = () => btn('alltools','','Más',glyph('grid'));
  const nav = (labels,index) => `<div class="variants">${labels.map((name,i)=>btn('lab-tab',i,name,'',i===index)).join('')}</div>`;
  const groups = [['sketch','extrude','revolve'],['fillet','chamfer','hole','shell'],['measure','delete']];
  const drawing = [['line','rect','circle','arc'],['trim','extend','offset','skFillet'],['dimension','construction']];
  let tab=0, mode='', wheel=true;
  const side=document.createElement('div');
  side.id='palette';
  app.append(side);
  // Launch the file picker, tree and variable editor from a different surface in each workspace.
  const project=()=>btn('browser','','Modelo',glyph('tree'))+btn('params','','Parámetros',glyph('sliders'))+btn('export','','Archivo',glyph('share'));
  function top(){
    const title=$('top').querySelector('.title b');
    if(S.sk || !title)return;
    if(!S.tool && ui===3) {
      $('top').innerHTML=`<div class="workshop"><b>FlashCraft</b><small>Taller de diseño</small></div>${btn('lab-project','','Proyecto',glyph('layers'))}`;
      return;
    }
    if(!S.tool && ui===5) {
      $('top').innerHTML=`${btn('browser','','Árbol',glyph('tree'))}<div class="title"><b>Historial</b><small>${cad.timeline.length} operaciones</small></div>${btn('params','','Variables',glyph('sliders'))}${btn('export','','Archivo',glyph('share'))}`;
      return;
    }
    if(!S.tool && ui===2){
      $('top').innerHTML=`<strong>Órbita</strong><div class="orb-nav">${project()}</div>`;
      return;
    }
    title.innerHTML=`${names[ui-1]} <span>/ CAD</span>`;
  }
  function render(){
    top();
    const sk=!!S.sk;
    if(mode!==S.mode){tab=0;mode=S.mode;wheel=true;}
    app.dataset.mode=mode;
    app.classList.toggle('preview',!!S.tool);
    const dock=$('dock'), bar=$('tools');
    side.innerHTML='';
    if(S.sheet==='project'){
      $('sheet').innerHTML=`<div class="sh"><b>Proyecto</b>${btn('sheet-close','','Cerrar',glyph('x'))}</div><div class="project-list">${project()}${btn('display','','Vista',glyph('layers'))}</div>`;
    }
    if(S.sheet==='export') {
      $('sheet').insertAdjacentHTML('beforeend',btn('lab-ring','','Ejemplo de revolución',icon('revolve'))+
        '<a class="lab-compare" target="_top" href="../comparar.html">Comparar las siete interfaces →</a>');
    }
    if(dial)dial();
    if(!dock || dock.classList.contains('chosen'))return;
    if(dial){
      const ids=sk?['line','rect','circle','arc']:['sketch','extrude','revolve','hole'];
      bar.innerHTML='<div class="strip">'+tools(ids)+more()+'</div>';
      if(ui===7){
        side.innerHTML=sk?tools(['polygon','slot','offset']):tools(['fillet','chamfer','shell']);
      }
      return;
    }
    const all=sk?drawing:groups;
    const categories=sk?['Dibujar','Ajustar','Acotar']:['Crear','Modificar','Revisar'];
    const short=sk?['line','rect','circle','arc','dimension']:['sketch','extrude','revolve','hole','measure'];
    const hint=$('status').textContent;
    const strip=html=>`<div class="strip">${html}</div>`;
    if(ui===1) {
      bar.innerHTML=nav(categories,tab)+strip(tools(all[tab])+more());
    }
    if(ui===2){
      bar.innerHTML=btn('lab-wheel','',wheel?'Ocultar menú':'Herramientas',glyph(wheel?'x':'plus'));
      if(wheel) side.innerHTML=`<div class="orbit">${tools(short)}${more()}${btn('lab-wheel','','Cerrar',glyph('x'))}</div>`;
    }
    if(ui===3){
      const route=sk?['Trazar','Corregir','Acotar']:['Dibujar','Volumen','Acabado','Salida'];
      const cards=sk?all[tab]:[['sketch'],['extrude','revolve'],['hole','fillet','chamfer','shell'],['measure']][tab];
      const help=sk?hint:['Elige un plano o toca una cara plana.','Da volumen al último perfil cerrado.','Selecciona una cara o una arista.','Comprueba la pieza antes de exportar.'][tab];
      bar.innerHTML=nav(route.map((v,i)=>(i+1)+' · '+v),tab)+`<h3>${esc(help)}</h3>`+
        strip(tools(cards)+(!sk&&tab===3?btn('export','','Exportar',glyph('share')):'')+more());
      if(!sk && tab===0 && cad.timeline.length)bar.querySelector('.strip').insertAdjacentHTML('beforeend',btn('lab-tab',1,'Continuar',glyph('chevR')));
    }
    if(ui===4){
      side.innerHTML=tools(short)+more();
      const fields=cad.parameters.filter(p=>!p.model).map(p=>btn('param-edit',p.name,p.name+' '+Number(p.value.toFixed(2)))).join('');
      bar.innerHTML=sk?strip(tools(['trim','offset','construction'])):
        strip(fields+btn('params','','Cotas',glyph('sliders')));
    }
    if(ui===5){
      const steps=cad.timeline.map((f,i)=>{
        const [,ic,name]=featureLook(f.type);
        return `<div class="event ${f.suppressed?'muted':''}">${btn('edit-feat',f.name,(i+1)+' · '+name,icon(ic))}
          ${btn('feat-sup',f.name,f.suppressed?'Activar':'Suprimir',glyph(f.suppressed?'eyeOff':'eye'))}</div>`;
      });
      bar.innerHTML=sk?strip(tools(short)+more()) :
        `<div class="steps">${steps.reverse().join('')}${btn('browser','','Historial',glyph('tree'))}</div>`+
        strip(tools(['sketch','extrude','revolve'])+more());
    }
  }
  app.addEventListener('click',async e=>{
    const b=e.target.closest('[data-act]'); if(!b)return;
    const act=b.dataset.act;
    if(act==='lab-project'){S.sheet='project';renderUI();}
    if(act==='browser' && S.sheet==='project')S.sheet=null;
    if(act==='lab-tab'){tab=Number(b.dataset.id);renderUI();}
    if(act==='lab-wheel'){wheel=!wheel;renderUI();}
    if(act==='tool'||act==='alltools')wheel=false;
    if(act==='lab-ring'){
      if(cad.timeline.length && !confirm('¿Sustituir el diseño actual por el ejemplo de revolución?'))return;
      S.sheet=null;clearPick();
      await guard(async()=>{
        await cad.reset();sketchSessions().clear();
        await cad.batch([
          ['parameters.add',{name:'R',expression:'30',comment:'Radio exterior'}],
          ['sketch.create',{plane:'XZ'}],
          ['sketch.rectangle.two_point',{p0:[12,-13],p1:['R',13]}],
          ['sketch.finish',{}],
          ['solid.revolve',{sketch:'Sketch1',axis:'y',angle:'270 deg',operation:'new'}],
        ]);
        view.view('iso');view.fit();
      });
      renderUI();
    }
  });
  return {render,top,color:[0x86b4ec,0x92b9c2,0xcb8b61,0x479bde,0xb897de,0x9db9c1,0x51c6c2][ui-1]};
}
