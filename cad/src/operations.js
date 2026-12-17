export const revolutionRange = {signed:true,min:-360,max:360,minMagnitude:0.01};
export function angleError(value) {
  const magnitude=Math.abs(value);
  if (!(magnitude>=revolutionRange.minMagnitude)) return 'Mínimo ±0,01°';
  if (magnitude>revolutionRange.max) return 'Máximo ±360°';
  return '';
}

// The title and actions sit outside the two input rows. Keep touch targets ≥44px.
export function compactHead(name, enabled, glyph, esc, error='', hint='') {
  return `<header class="floating-head"><b>${esc(name)}</b>
    <button class="float-x" data-act="tool-cancel" aria-label="Cancelar">${glyph('x')}</button>
    <button class="float-ok" data-act="tool-apply" aria-label="Aplicar" ${enabled?'':'disabled'}>${glyph('check')}</button>
    </header><span role="status" class="op-note ${error?'op-warning':'visually-hidden'}">${esc(error || hint)}</span>`;
}

// Rotor 7a–c share the same selection, preview and checkpoint. Only the controls differ.
const world = (frame, [u,v]) => frame.origin.map((n,i) => n + frame.xDir[i]*u + frame.yDir[i]*v);
const path = points => 'M' + points.map(p => p.map(n => n.toFixed(2)).join(',')).join('L');
const results = {new:'Nuevo', join:'Unir', cut:'Cortar', intersect:'Intersecar'};
const directions = {positive:'Positiva', negative:'Inversa', symmetric:'Simétrica'};
const sketchLabel = name => name.replace(/^Sketch(\d+)$/, 'Croquis $1');
const revolve = t => t.kind === 'revolve';
const complete = t => t.params.profiles.length > 0 && (!revolve(t) || !!t.params.axis);
const pickingAxis = t => revolve(t) && t.selection.focus!=='profile' &&
  (t.selection.focus==='axis' || (t.params.profiles.length>0 && !t.params.axis));
const sizeField = t => revolve(t) ? 'Ángulo' : 'Distancia';
const sizeText = t => revolve(t) ? parseFloat(t.params.angle)+'°' : t.params.distance+' mm';

export function createOperations({ variant, S, cad, view, icon, glyph, esc, nfmt, guard, toast,
  sketchFrame, ringsFor, proj, segDist, startTool, runTool, renderUI, openKeypad, kpEval, toolSpecs, looseSketches }) {
  function geometry({data,frame}) {
    const profiles = (data.profiles ?? []).map(p => ({
      ...p, rings: ringsFor(data,p),
    }));
    const lines = data.curves.filter(c => c.type === 'line').sort((a,b) => !!a.link - !!b.link);
    const axes = lines.map((c,i) => ({ id:c.id, label:(c.construction?'Auxiliar ':'Línea ')+(i+1), ends:[c.start_at,c.end_at] }));
    const extent = profiles.reduce((r,p) => p.rings.flat().reduce((m,q) => Math.max(m,Math.hypot(...q)),r), 5);
    const k = extent*1.52;
    axes.push({id:'x',label:'Eje X',ends:[[-k,0],[k,0]]}, {id:'y',label:'Eje Y',ends:[[0,-k],[0,k]]});
    return { frame, profiles, axes };
  }

  async function open(kind, previous) {
    const names = cad.timeline.slice(0, cad.state.marker ?? cad.timeline.length)
      .filter(f => /^sketch/i.test(f.type) && !f.suppressed).map(f => f.name).reverse();
    if (!names.length) return toast('Crea un croquis cerrado para empezar');
    const sketch = previous?.params.sketch ?? names.find(n=>looseSketches().some(s=>s.name===n && s.fills.length)) ?? names[0];
    const got = await guard(() => sketchFrame(sketch));
    if (!got || S.tool !== (previous ?? null)) return;
    const selection = { ...geometry(got), names, focus:'profile' };
    const p = { sketch, profiles:[], operation:'new', ...(kind==='revolve' ? {angle:'360 deg'} : {distance:'10', direction:'positive'}) };
    if (previous?.params.profiles.length) {
      p.profiles = [...previous.params.profiles];
      selection.focus = 'axis';
    }
    await startTool(kind, p, { selection, hasBody:previous?.hasBody ?? !!view.bodies.children.length });
  }

  async function changeSketch(t, name) {
    const got = await guard(() => sketchFrame(name));
    if (!got || S.tool!==t) return;
    setSketch(t,name,geometry(got));
    return runTool();
  }
  function setSketch(t,name,shape) {
    Object.assign(t.selection,shape,{focus:'profile'});
    t.params.sketch = name;
    t.params.profiles = [];
    delete t.params.axis;
    view.setSelection([]);
    delete t.anchor;
  }

  function chooseProfile(t, profile) {
    const s = t.selection;
    t.params.profiles = [profile.index];
    if (!revolve(t)) t.anchor = {o:world(s.frame,profile.centroid_sketch), n:s.frame.normal};
    s.focus = revolve(t) ? (t.params.axis ? 'size' : 'axis') : 'direction';
    renderUI();
    return runTool();
  }
  function chooseAxis(t, id, edge) {
    view.setSelection(edge ? [edge] : []);
    t.params.axis = id;
    t.selection.focus = 'size';
    renderUI();
    return runTool();
  }

  // The same projected paths drive both drawing and hit testing, including holes and rotated views.
  const project = s => p => proj(world(s.frame,p));
  const profilePath = (s,p) => p.rings.map(r => path(r.map(project(s)))+'Z').join('');
  const ctx = document.createElement('canvas').getContext('2d');
  function hitProfile(s,x,y) {
    let boundary;
    for (const p of s.profiles) {
      const shape = new Path2D(profilePath(s,p));
      if (ctx.isPointInPath(shape,x,y,'evenodd')) return p;
      ctx.lineWidth=14;
      if (ctx.isPointInStroke(shape,x,y)) boundary ??= p;
    }
    return boundary;
  }
  function tap(t,x,y) {
    const s = t.selection;
    if (pickingAxis(t)) {
      let best, distance=16;
      for (const a of s.axes) {
        const [u,v] = a.ends.map(project(s));
        const d = segDist(x,y,u,v);
        if (d < distance - .2) { best=a; distance=d; }
      }
      if (best) return chooseAxis(t,best.id);
      const rect = view.canvas.getBoundingClientRect();
      const edge = view.pick(x+rect.left,y+rect.top,'edge');
      if (edge) return chooseAxis(t,{edge:edge.point},edge);
      return toast('Toca una línea o arista, o elige un eje abajo');
    }
    const profile = hitProfile(s,x,y);
    if (profile) return chooseProfile(t,profile);
    if (s.focus==='profile') {
      for (const other of looseSketches()) {
        if (other.name===t.params.sketch || !s.names.includes(other.name)) continue;
        const shape = geometry(other), hit = hitProfile(shape,x,y);
        if (hit) {
          setSketch(t,other.name,shape);
          return chooseProfile(t,hit);
        }
      }
      toast('Toca la zona azul o elige un perfil abajo');
    }
  }
  function overlay(t) {
    const s=t.selection, selected=t.params.profiles[0];
    const picking=pickingAxis(t);
    let svg = s.profiles.map(p => {
      const on=selected===p.index;
      return `<path data-profile="${p.index}" d="${profilePath(s,p)}" fill-rule="evenodd" stroke-linejoin="round"
        fill="${on?'#28fae0':'#3485ff'}" fill-opacity="${on?'.34':'.44'}"
        stroke="${on?'#96fff1':'#a4d9ff'}" stroke-width="2"/>`;
    }).join('');
    if (!revolve(t)) return svg;
    for (const a of [...s.axes].reverse()) {
      const on=t.params.axis===a.id, local=a.id==='x'||a.id==='y';
      if (!on && !picking) continue;
      const pts=a.ends.map(project(s)), [x,y]=pts[1];
      const color=on?'#ff9d38':local?'#c2e1f4':'#ffbd69';
      svg+=`<path data-axis="${esc(a.id)}" d="${path(pts)}" stroke="#142539" opacity=".72" stroke-width="${on?5:3}"/>
        <path d="${path(pts)}" stroke="${color}" stroke-width="${on?3:local?1.6:2.6}" stroke-linecap="round" ${local&&!on?'stroke-dasharray="6 4"':''}/>`;
      if (local) svg+=`<circle cx="${x}" cy="${y}" r="11" fill="#102737" stroke="${color}"/>
        <text x="${x}" y="${y+4}" fill="${color}" font-size="12" font-weight="750" text-anchor="middle">${a.id.toUpperCase()}</text>`;
    }
    return svg;
  }

  function editSize(t) {
    if (revolve(t)) return openKeypad({
      id:'angle', label:'Ángulo', unit:'°', ...revolutionRange,
      get:()=>parseFloat(t.params.angle),
      set:ex=>{ t.params.angle=kpEval(ex).v+' deg'; return runTool(); },
    });
    const spec = toolSpecs()[0];
    return openKeypad(spec ?? {id:'distance',label:'Distancia',min:.1,get:()=>t.params.distance,
      set:ex=>{ t.params.distance=ex; return runTool(); }});
  }
  function action(t,act,id) {
    const s=t.selection;
    switch (act) {
      case 'op-focus':
        s.focus = s.focus!==id || variant==='b' ? id : variant==='c' ? '' : complete(t) ? 'size' : id;
        return renderUI();
      case 'op-sketch': return changeSketch(t,id);
      case 'op-profile': return chooseProfile(t,s.profiles.find(p=>p.index===Number(id)));
      case 'op-axis': return chooseAxis(t,id);
      case 'op-direction': t.params.direction=id; s.focus='size'; break;
      case 'op-edit': return editSize(t);
      case 'op-preset':
        if (revolve(t)) t.params.angle=id+' deg';
        else t.params.distance=id;
        break;
      case 'op-result': t.params.operation=id; break;
      case 'op-sym':
        if (t.params.direction) delete t.params.direction;
        else t.params.direction='symmetric';
        break;
    }
    return runTool();
  }

  function panel(t) {
    const s=t.selection, p=t.params, rev=revolve(t);
    const profile=s.profiles.find(q=>q.index===p.profiles[0]), axis=p.axis?.edge ? {label:'Arista'} : s.axes.find(a=>a.id===p.axis);
    const name=rev?'Revolución':'Extruir', second=rev?'Eje':'Dirección';
    const focus=s.focus, size=sizeText(t);
    const profileName=profile ? 'Perfil '+(profile.index+1) : 'Elegir perfil';
    const secondName=rev ? (axis?.label ?? 'Elegir eje') : directions[p.direction];
    const valid=complete(t) && t.ran && !t.err;
    const invalidAxis = rev && !!t.err && /axis/i.test(t.err);
    const issue=t.err ? (/crosses the revolve axis/i.test(t.err) ? 'El eje cruza el perfil. Elige una línea del borde.'
      : /intersect|overlap|disjoint|touch/i.test(t.err) ? 'Sin contacto. Cambia el resultado o la dirección.' : t.err) : t.warn;
    const hint=issue || (!s.profiles.length?'Sin perfiles cerrados. Cambia de croquis.'
      : focus==='profile'?'Toca la zona azul del croquis'
      : focus==='axis'?'Toca una línea, una arista o un eje'
      : rev && profile && !axis?'Elige el eje de giro'
      : !rev && focus==='direction'?'Elige el sentido de extrusión'
      : valid && variant==='b'?profileName+' · '+secondName
      : valid?'Vista previa lista':complete(t)?'Calculando vista previa…':'Selecciona un perfil');
    const status=`<span class="op-note ${issue?'warning':''}" role="status">${esc(hint)}</span>`;
    const cancel=`<button class="op-cancel" data-act="tool-cancel" aria-label="Cancelar">${glyph('x')}</button>`;
    const apply=`<button class="op-apply" data-act="tool-apply" aria-label="Aplicar" ${valid?'':'disabled'}>${glyph('check')}<span>Aplicar</span></button>`;
    const title=`<b class="op-title">${icon(t.kind)}${name}</b>`;
    const btn=(act,id,html,on=false,disabled=false)=>`<button data-act="op-${act}" data-id="${esc(id)}" aria-pressed="${on}" ${disabled?'disabled':''}>${html}</button>`;
    const row=(html,cls='')=>`<div class="op-row ${cls}">${html}</div>`;
    const choices = (act,items,value) => row(Object.entries(items).map(([id,label])=>btn(act,id,label,id===value)).join(''));
    const output=row(Object.entries(results).filter(([id])=>t.hasBody||id==='new').map(([id,label])=>
      btn('result',id,icon(id==='new'?'newBody':id)+label,id===p.operation)).join(''),'op-results');
    const input=btn('edit','',`<strong>${esc(size)}</strong>${glyph('pencil')}`);
    const angles=values=>values.map(v=>parseFloat(p.angle)<0?-v:v);
    const preset=row((rev?angles([45,90,180,360]):[2,5,10,20]).map(v=>btn('preset',v,v+(rev?'°':''),size===v+(rev?'°':' mm'))).join('')+input,'op-presets');
    const sketch=`<label class="op-sketch"><select aria-label="Croquis" data-op-sketch>${s.names.map(n=>
      `<option value="${esc(n)}" ${p.sketch===n?'selected':''}>${esc(sketchLabel(n))}</option>`).join('')}</select>${glyph('chevD')}</label>`;
    const profiles=row(sketch+s.profiles.map(q=>btn('profile',q.index,`Perfil ${q.index+1} · ${nfmt(q.area_mm2)} mm²`,profile===q)).join(''),'op-pick');
    const axes=rev ? row(s.axes.map(a=>btn('axis',a.id,esc(a.label),a===axis && !invalidAxis)).join(''),'op-pick')
      : choices('direction',directions,p.direction);
    const extra=rev ? btn('sym','',glyph('flip')+'Simétrico',p.direction==='symmetric')
      : `<button data-act="turn-profile">${icon('revolve')}Revolución</button>`;
    const fields=[
      ['profile','Perfil',profileName,!!profile],
      [rev?'axis':'direction',second,secondName,!invalidAxis && (!!axis||!rev)],
      ['size',sizeField(t),size,true],
      ['result','Resultado',results[p.operation],true],
    ];
    const canPick=(id)=>id!=='axis'||!!profile;
    const sizeOptions=row((rev?angles([90,180]):[5,10]).map(v=>btn('preset',v,v+(rev?'°':''),size===v+(rev?'°':' mm'))).join('')+input+extra,'op-quick');
    const contents={profile:profiles,axis:axes,direction:axes,size:sizeOptions,result:output};
    const head=compactHead(name,valid,glyph,esc,issue,hint);
    const tabs=fields.map(([id,label,value,done])=>btn('focus',id,
      `<small>${label}</small><strong>${esc(done?value:'Elegir')}</strong>`,focus===id,!canPick(id))).join('');
    let body;
    if (variant==='a') {
      const field=([id,label,value,done])=>btn('focus',id,
        `<span><small>${label}</small><strong>${esc(value)}</strong></span>${glyph(done?'check':'chevD')}`,focus===id,!canPick(id));
      const result=`<label class="choice"><select aria-label="Resultado" data-op-result>${Object.entries(results)
        .filter(([id])=>t.hasBody||id==='new').map(([id,label])=>`<option value="${id}" ${p.operation===id?'selected':''}>${label}</option>`).join('')}
        </select>${glyph('chevD')}</label>`;
      const settings=row(input+extra+result,'op-quick');
      body=`${head}<div class="op-pair">${field(fields[0])}${field(fields[1])}</div>
        ${focus==='profile'?profiles:focus===fields[1][0]?axes:settings}`;
    } else if (variant==='b') {
      const steps=[['profile','Perfil'],[fields[1][0],second],['size','Ajustes']];
      const step=Math.max(0,steps.findIndex(([id])=>focus===id));
      const trail=steps.map(([id,label],i)=>btn('focus',id,
        `<i>${i<step?glyph('check'):i+1}</i>${label}`,i===step,i>0&&!profile||i>1&&!complete(t))).join('');
      body=`<header>${cancel}${title}${step===2?apply:`<small>Paso ${step+1} de 3</small>`}</header>
        <div class="op-steps">${trail}</div>
        <div class="op-help">${status}${step===2?extra:''}</div>
        ${step===0?profiles:step===1?axes:preset+output}`;
    } else {
      body=`${head}<div class="op-tabs">${tabs}</div>${contents[focus]||''}`;
    }
    return `<section class="operation" aria-label="${name}">${body}</section>`;
  }
  // Other solid tools also start with a pick and keep the numeric edit next to its input.
  function solidPanel(t, name, key, hint, opts, field) {
    const waiting = t.kind.endsWith('-pick');
    const edge = key==='fillet' || key==='chamfer';
    const input = edge ? 'Arista' : key==='hole' ? 'Posición' : 'Cara';
    const count = (edge ? t.params?.edges : t.params?.faces)?.length ?? (waiting ? 0 : 1);
    const label = input+(count>1?'s':'')+(count?' · '+count:'');
    if (variant!=='b') {
      const head=compactHead(name,t.ran && !t.err,glyph,esc,t.err || t.warn);
      const choose=`<div class="op-help"><strong>${label}</strong><span>${t.err||t.warn?'Revisa la selección':hint}</span></div>`;
      return `<section class="operation op-solid" aria-label="${esc(name)}">${head}
        ${opts?`<div class="opts">${opts}</div>`:choose}${field}</section>`;
    }
    const title = `<b class="op-title">${icon(key)}${esc(name)}</b>`;
    const cancel = `<button class="op-cancel" data-act="tool-cancel" aria-label="Cancelar">${glyph('x')}</button>`;
    const apply = `<button class="op-apply" data-act="tool-apply" aria-label="Aplicar" ${!t.ran || t.err ? 'disabled':''}>${glyph('check')}<span>Aplicar</span></button>`;
    const head = variant==='b' ? cancel+title+(waiting?'<small>Paso 1 de 2</small>':apply) : title+cancel+apply;
    return `<section class="operation op-solid" aria-label="${esc(name)}"><header>${head}</header>
      <div class="op-help"><strong>${label}</strong><span class="op-note" role="status">${hint}</span></div>
      ${opts?`<div class="opts">${opts}</div>`:''}${field}</section>`;
  }
  return {open, complete, tap, overlay, panel, action, solidPanel};
}

// Keep the common steps (type, correct, confirm) within one thumb's reach.
// Expressions and named dimensions expand in place without invoking the OS keyboard.
export function compactPad({kp, r, lowOk, glyph, esc, nfmt, parameters}) {
  const {spec,expr,fx}=kp;
  const angleIssue=spec.minMagnitude && r.ok ? angleError(r.v) : '';
  const valid=r.ok && lowOk && !angleIssue && r.v <= (spec.max ?? Infinity);
  const message=!expr ? '' : !r.ok ? r.err : angleIssue ? angleIssue : !lowOk ? 'Mínimo '+(spec.min||0)
    : !valid ? 'Máximo '+spec.max : expr!==String(r.v) ? '= '+nfmt(r.v) : '';
  const aliases={back:glyph('backspace'), clear:glyph('trash'), sign:'±', fx:'ƒx', '*':'×','/':'÷','-':'−'};
  const labels={back:'Borrar',clear:'Borrar todo',sign:'Cambiar signo',fx:'Expresiones'};
  const key=k=>`<button data-act="kp" data-id="${esc(k)}" aria-label="${esc(labels[k]||k)}">${aliases[k]||esc(k)}</button>`;
  const extras=fx?`<div class="np-extra">${['+','-','*','/','(',')'].map(key).join('')}</div>
    ${spec.max || spec.noParam ? '' : `<div class="np-vars">${parameters.map(p=>key(p.name)).join('')}<button data-act="kp-param" ${valid?'':'disabled'}>+ Parámetro</button></div>`}`:'';
  return `<div class="numpad"><div class="np-label"><b>${esc(spec.label)}</b><span class="${!valid?'bad':''}">${esc(message)}</span></div>
    <div class="np-screen"><output class="${kp.fresh?'fresh':''}">${esc(expr.replaceAll('*','×').replaceAll('/','÷'))||'0'}</output><span>${esc(spec.unit||'mm')}</span></div>
    ${extras}<div class="np-keys">${['7','8','9','back','4','5','6','fx','1','2','3','clear','.','0','sign','+'].map(key).join('')}</div>
    <footer><button data-act="kp-cancel" aria-label="Cancelar">${glyph('x')}</button>
    <button data-act="kp-apply" aria-label="Aceptar valor" ${valid?'':'disabled'}>${glyph('check')}</button></footer></div>`;
}
