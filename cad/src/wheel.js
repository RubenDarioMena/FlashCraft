// Keep the comparison page isolated from the saved 7c preference.
export function wheelController({app,root,S,choose,angle,draw,turn}) {
  const demo=import.meta.env.MODE==='lab' && new URLSearchParams(location.search).has('wheels');
  const preference='flashcraft.7c.wheel';
  const handle = document.createElement('button');
  const pin = document.createElement('button');
  handle.id='wheel-handle';
  pin.id='wheel-pin';
  handle.setAttribute('aria-controls','dial');
  pin.innerHTML='<svg viewBox="0 0 24 24"><path d="m9 3 10 0-2 3v5l3 3v1H8v-1l3-3V6zm5 12v7" transform="rotate(40 12 12) translate(-2)"/></svg>';
  app.append(handle,pin);
  let mode, open=false, lock=null, last, drag, tapTime=0, idle;
  const arrow='<svg class="fold" viewBox="0 0 24 24"><path d="m6 15 6-6 6 6"/></svg>';
  function automatic() {
    const t=S.tool;
    if (S.sheet || S.browser || S.sel || S.sk?.sel?.length) return false;
    if (S.sk) return true;
    if (t?.datum) return ['method','value'].includes(t.datum.focus);
    if (t?.selection) return !['profile','axis'].includes(t.selection.focus);
    return !!t && !t.kind.endsWith('-pick') && !['plane','measure'].includes(t.kind);
  }
  function show(value) {
    open=!!value;
    app.dataset.wheelState=open?'open':'closed';
    root.inert=!open;
    handle.setAttribute('aria-expanded',open);
    handle.setAttribute('aria-label',open?'Recoger rueda':'Abrir rueda');
    pin.hidden=mode!==4;
    pin.setAttribute('aria-pressed',lock!==null);
    pin.setAttribute('aria-label',lock===null?'Fijar rueda '+(open?'abierta':'cerrada'):'Volver al modo automático');
    handle.classList.toggle('fixed',lock===true);
  }
  function update() {
    if (!demo && S.sheet==='display') {
      const sheet=app.querySelector('#sheet');
      if (!sheet.querySelector('.wheel-mode')) {
        const field=document.createElement('fieldset');
        field.className='wheel-mode';
        field.innerHTML='<legend>Rueda selectora</legend><div><button type="button">Núcleo</button><button type="button">Automático</button></div><p></p>';
        function refresh(){
          field.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',mode===[1,4][i]));
          field.querySelector('p').textContent=mode===1
            ?'Toca el núcleo para abrir la rueda. La flecha superior la recoge.'
            :'La rueda se adapta a la tarea. Usa la chincheta para fijarla abierta o cerrada.';
        }
        field.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
          select([1,4][i]);
          try {localStorage.setItem(preference,mode===4?'auto':'core');} catch { /* session only */ }
          refresh();
        });
        sheet.append(field);
        refresh();
      }
    }
    if (drag) return;
    const active=root.querySelector('.nearest');
    const image=active?.querySelector(':scope > g > g')?.innerHTML || '';
    const label=active?.querySelector('text')?.textContent || '';
    handle.innerHTML='<svg class="picked" viewBox="-16 -16 32 32">'+image+'</svg><span></span>'+arrow;
    handle.querySelector('span').textContent=label;
    handle.title=root.getAttribute('aria-valuetext');
    const next=automatic();
    if (mode>=3 && lock===null && (next!==last || S.sheet || S.browser)) show(next);
    last=next;
  }
  function select(n) {
    mode=n; app.dataset.wheel=mode;
    drag=null; tapTime=0; lock=null; clearTimeout(idle);
    last=automatic();
    show(mode>=3 && last);
    if (root.querySelector('.nearest')) update();
  }
  if (demo) {
    select(Number(location.hash.slice(1))||1);
    window.addEventListener('message',e=>{
      if(e.source===parent && e.origin===location.origin && [1,2,3,4].includes(e.data?.wheel)) select(e.data.wheel);
    });
  } else {
    let initial=1;
    try {if(localStorage.getItem(preference)==='auto')initial=4;} catch { /* storage disabled */ }
    select(initial);
  }
  pin.onclick=()=>{
    lock=lock===null?open:null;
    show(lock??automatic());
  };
  function toggle() {
    clearTimeout(idle);
    tapTime=open?0:performance.now();
    if(lock!==null) lock=null;
    show(!open);
  }
  handle.onclick=e=>{if(e.detail===0) toggle();};
  handle.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,was:open};
  };
  handle.onpointermove=e=>{
    if(drag?.id!==e.pointerId || drag.was)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)<9 && !drag.moved)return;
    drag.moved=true;
    if(mode===2){show(dx>18);return;}
    if(!open){show(true);root.classList.add('tracking');}
    const r=root.getBoundingClientRect();
    drag.delta=Math.hypot(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2)>r.width*.24
      ?turn(45-angle(e)):null;
    draw(drag.delta??0);
  };
  handle.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    const old=drag; drag=null;
    root.classList.remove('tracking');
    if(!old.moved){
      // A second tap at the original position lands on the expanded wheel.
      toggle();
    } else if(old.delta!=null) {
      choose(old.delta);
      show(lock??false);
    } else if(mode!==2) show(old.was);
  };
  handle.onlostpointercapture=()=>{
    if(!drag)return;
    show(drag.was); drag=null; root.classList.remove('tracking'); draw();
  };
  app.addEventListener('pointerdown',e=>{
    if(!demo || mode!==1 || !tapTime || performance.now()-tapTime>370 || e.clientX>78 || e.clientY>78)return;
    e.stopImmediatePropagation(); e.preventDefault();
    app.setPointerCapture(e.pointerId);
    const stop=evt=>{evt.preventDefault();evt.stopImmediatePropagation();};
    app.addEventListener("click",stop,{capture:true,once:true});
    setTimeout(()=>app.removeEventListener("click",stop,true),400);
    tapTime=0;lock=true;show(true);
  },true);
  function picked() {
    if(demo && (mode===1 || mode===4))show(lock??false);
  }
  root.addEventListener('click',e=>{if(e.target.closest('.hub button'))picked();});
  app.addEventListener('pointerdown',e=>{
    if(e.target.closest('#dial,#wheel-pin,#wheel-handle'))return;
    if(!demo && mode===1)return;
    if(lock===null && (mode<3 || e.target.closest('#gl,#touch')))show(false);
  },true);
  function orbit(){
    if(mode<3 || lock!==null)return;
    show(false);clearTimeout(idle);
    idle=setTimeout(()=>{if(mode>=3 && lock===null && !drag)show(automatic());},700);
  }
  app.addEventListener('pointermove',e=>{if(e.buttons && e.target.closest('#gl,#touch'))orbit();},true);
  app.addEventListener('wheel',e=>{if(e.target.closest('#gl,#touch'))orbit();},true);
  app.addEventListener('pointerup',e=>{if(e.target.closest('#gl,#touch') && mode>=3 && lock===null)orbit();},true);
  return {update,picked};
}
