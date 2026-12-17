import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  page.on('pageerror',console.error);
  await page.goto((process.argv[2]??'http://127.0.0.1:4292/')+'7c.html');
  const f=page.frames().find(x=>x.parentFrame());
  const wait=fn=>f.waitForFunction(fn,null,{timeout:8000});
  await f.waitForFunction(()=>window.__cad?.S.ready,null,{timeout:90000});
  assert.equal(await f.locator('#palette button').count(),0);
  await f.locator('[data-lab=section]').selectOption('Modificar');
  for(const tool of ['fillet','chamfer','shell']) assert.ok(await f.locator('#tools [data-id='+tool+']').isVisible());
  await f.evaluate(async()=>{
    const {cad,enterSketch,setSkTool,tapSketch,sp}=window.__cad;
    await enterSketch({plane:{face:[20,0,8]},onFace:true});
    setSkTool('rect');
    await tapSketch(...sp(-25,-15));
    await tapSketch(...sp(25,0));
    setSkTool('skFillet');
    await tapSketch(...sp(-25,-15));
    await tapSketch(...sp(25,-15));
  });
  const state=()=>f.evaluate(()=>{
    const {S,cad}=window.__cad;
    const curves=S.sk.data.curves.filter(c=>!c.link);
    return {arcs:curves.filter(c=>c.type==='arc').map(c=>+c.radius.toFixed(4)),
      sides:curves.filter(c=>c.type==='line').map(c=>c.start_at.map(v=>+v.toFixed(4)||0)),undo:cad.state.undo};
  });
  const before=await state();

  assert.deepEqual(before.arcs,[3,3]);
  const tag=f.locator('.tag.dim').last();
  const box=await tag.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x,y-60,{steps:20});
  assert.equal((await state()).undo,before.undo);
  await page.mouse.up();
  await wait(()=>!window.__cad.S.busy);
  const after=await state();

  assert.deepEqual(after.arcs,[3,8]);
  assert.deepEqual(after.sides,[[-22,-15],[25,-7],[25,0],[-25,0]]);
  const action=async act=>{
    await f.locator('[data-act='+act+']').first().tap({timeout:4000});
    await wait(()=>!window.__cad.S.busy);
  };
  await action('undo');
  assert.deepEqual(await state(),before);
  await action('undo');
  assert.deepEqual((await state()).arcs,[3]);
  await action('undo');
  assert.deepEqual((await state()).arcs,[]);
  for(let i=0;i<3;i++) await action('redo');
  assert.deepEqual(await state(),after);
  await tag.tap();
  const screen=f.locator('.np-screen');
  const rect=await screen.boundingBox();
  const session=await page.context().newCDPSession(page);
  const touch=(type,dy)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:rect.x+110,y:rect.y+20+dy}]});
  await touch('touchStart',0);
  await touch('touchMove',-24);
  await wait(()=>window.__cad.S.kp.expr==='10');
  await touch('touchMove',36);
  await touch('touchEnd',36);
  await wait(()=>window.__cad.S.kp.expr==='5');
  assert.deepEqual(await state(),after);
  await action('kp-apply');
  await wait(()=>!window.__cad.S.sheet && !window.__cad.S.busy && window.__cad.S.sk.glyphs.some(g=>g.dimension && g.value===5));
  assert.deepEqual((await state()).sides,[[-22,-15],[25,-10],[25,0],[-25,0]]);
  await action('undo');
  assert.deepEqual(await state(),after);
  page.once('dialog',dialog=>dialog.accept());
  await action('sk-cancel');
  await wait(()=>!window.__cad.S.sk);
  await f.evaluate(()=>window.__cad.activateTool('extrude'));
  await action('op-profile');
  await wait(()=>window.__cad.S.tool.ran);
  const distance=f.locator('[data-tag=distance]');
  const dragTag=async dy=>{
    const b=await distance.boundingBox();
    const x=b.x+b.width/2,y=b.y+b.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x,y+dy,{steps:5});
    await page.mouse.up();
  };
  await dragTag(-24);
  await wait(()=>window.__cad.S.tool.params.distance==='12'&&!window.__cad.S.busy);
  await distance.tap({timeout:3000});
  await wait(()=>document.querySelector('.tag.on'));
  await dragTag(36);
  await wait(()=>window.__cad.S.kp?.expr==='9');
  await action('kp-cancel');
  assert.equal(await f.evaluate(()=>window.__cad.S.tool.params.distance),'12');
  console.log('7c OK');
} finally {await browser.close();}
