// Run after serving designs/mobile over HTTP, just like test.mjs.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const base = process.argv[2] ?? 'http://127.0.0.1:4292/';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
try {
  for (const [ui,width,height] of [['7a',320,568],['7b',353,593],['7c',390,844]]) {
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e);console.error(e);});
    await page.goto(base+ui+'.html');
    const f=page.frames().find(frame=>frame.parentFrame());
    const wait=fn=>f.waitForFunction(fn,null,{timeout:15000});
    const act=(name,id)=>f.locator('[data-act="'+name+'"]'+(id==null?'':'[data-id="'+id+'"]')).last().tap({timeout:5000});
    const tap=async(x,y,z=8)=>{
      await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const {x:px,y:py}=await f.evaluate(p=>window.__cad.view.project(p),[x,y,z]);
      await page.touchscreen.tap(px,py);
    };
    const shot=async name=>{
      if (!process.env.SHOTS) return;
      await page.waitForTimeout(280);
      await page.screenshot({path:process.env.SHOTS+'/'+ui+'-'+name+'.png'});
    };
    const settled=()=>wait(()=>!window.__cad.S.busy && window.__cad.S.tool?.ran);
    const idle=()=>wait(()=>!window.__cad.S.tool && !window.__cad.S.busy);
    await f.waitForFunction(()=>window.__cad?.S.ready,null,{timeout:90000});
    assert.equal(await f.locator('#status').innerText(),'');
    await shot('model');
    await act('tool','revolve');
    await wait(()=>document.querySelector('[data-profile]'));
    assert.equal(await f.evaluate(()=>window.__cad.S.tool.ran),false);
    if (ui==='7c') assert.ok(await f.locator('.operation .op-tabs + .op-row').isVisible());
    await shot('profile');
    await tap(0,10);
    await wait(()=>document.querySelector('[data-axis="l1"]'));
    await shot('axis');
    await act('op-focus','profile');
    await wait(()=>!document.querySelector('[data-axis]'));
    await tap(0,10);
    await wait(()=>document.querySelector('[data-axis="l1"]'));
    await act('op-axis','y');
    await wait(()=>window.__cad.S.tool.err && !window.__cad.S.busy);
    assert.match(await f.locator('.op-note').innerText(),/cruza/);
    assert.equal(await f.locator('[data-act=tool-apply]:enabled').count(),0);
    await shot('error');
    await tap(12,0);
    await settled();
    assert.equal(await f.evaluate(()=>window.__cad.S.tool.params.axis),'l1');
    await shot('preview');
    if (ui==='7c') {
      await act('op-focus','result');
      await act('op-result','cut');
      await settled();
      assert.equal(await f.evaluate(()=>window.__cad.S.tool.params.operation),'cut');
      await act('op-focus','size');
    }
    await act('op-edit');
    await act('kp','4'); await act('kp','0'); await act('kp','0');
    assert.ok(await f.locator('[data-act=kp-apply]').isDisabled());
    await act('kp','clear');
    for (const n of '135.5') await act('kp',n);
    await shot('keypad');
    await act('kp-apply');
    await wait(()=>window.__cad.S.tool.params.angle==='135.5 deg');
    await settled();
    await act('op-sym');
    await wait(()=>window.__cad.S.tool.params.direction==='symmetric');
    await settled();
    await act('tool-cancel');
    await idle();
    assert.equal(await f.evaluate(()=>window.__cad.cad.timeline.at(-1).name),'Sketch2');
    await act('tool','extrude');
    await act('op-profile','0');
    await settled();
    await shot('extrude');
    await act('op-direction','negative');
    await settled();
    await act('turn-profile');
    await wait(()=>window.__cad.S.tool?.kind==='revolve');
    await act('op-axis','x');
    await settled();
    await act('tool-apply');
    await idle();
    assert.equal(await f.evaluate(()=>window.__cad.cad.timeline.at(-1).name),'Revolve1');
    await act('undo');
    await wait(()=>window.__cad.cad.timeline.at(-1)?.name==='Sketch2');
    await act('alltools');
    await act('tool','hole');
    await wait(()=>window.__cad.S.tool?.kind==='hole-pick');
    await tap(24,-12);
    await settled();
    await shot('hole');
    await act('value');
    await act('kp','5');
    await act('kp-cancel');
    assert.equal(await f.evaluate(()=>window.__cad.S.tool.params.diameter),'6');
    await act('tool-cancel');
    await idle();
    if (ui!=='7b') {
      const frame=async()=>{
        await wait(()=>!window.__cad.S.busy && window.__cad.S.tool?.datum?.frame);
        return f.evaluate(()=>window.__cad.S.tool.datum.frame);
      };
      const method=async name=>{
        if (!await f.locator('[data-wp-method]').count()) await act('wp-focus','method');
        await f.locator('[data-wp-method]').selectOption(name);
        await f.waitForFunction(k=>window.__cad.S.tool.datum.mode===k && !window.__cad.S.busy,name);
      };
      const before=await f.evaluate(()=>window.__cad.cad.state.undo);
      await act('tool','workplane');
      assert.equal((await frame()).origin[2],15);
      await shot('plane');
      await tap(20,0);
      assert.equal((await frame()).origin[2],23);
      if (ui==='7c') await act('wp-focus','value');
      await act('wp-edit');
      for (const n of '12.5') await act('kp',n);
      await act('kp-apply');
      assert.equal((await frame()).origin[2],20.5);
      await act('wp-flip');
      assert.equal((await frame()).origin[2],-4.5);
      await method('at_angle');
      assert.ok(Math.abs((await frame()).normal[2]-Math.SQRT1_2)<1e-6);
      await method('midplane');
      await tap(-20,0);
      await wait(()=>document.querySelector('.op-warning'));
      assert.ok(await f.locator('[data-act=tool-apply]').isDisabled());
      await act('wp-ref','XY');
      assert.equal((await frame()).origin[2],4);
      await shot('midplane');
      await method('three_points');
      await tap(20,0);
      await tap(-20,0);
      await tap(0,-20);
      assert.equal((await frame()).origin[2],8);
      await shot('points');
      await method('two_edges');
      await tap(0,-30);
      await tap(40,0);
      assert.equal((await frame()).origin[2],8);
      await act('tool-cancel');
      await idle();
      assert.equal(await f.evaluate(()=>window.__cad.cad.state.undo),before);
      await act('tool','workplane');
      await frame();
      await act('tool-apply');
      await idle();
      assert.equal(await f.evaluate(()=>window.__cad.cad.state.undo),before+1);
      assert.equal(await f.evaluate(()=>window.__cad.cad.timeline.at(-1).type),'ConstructionPlane');
      if (ui==='7c') {
        await act('hide-datum');
        await f.locator('#tools [data-act=tool][data-id=sketch]').tap({timeout:5000});
        await wait(()=>document.querySelector('.sketch-base'));
      }
      await act('plane-pick','Plano 1');
      await wait(()=>window.__cad.S.sk?.frame);
      assert.equal(await f.evaluate(()=>window.__cad.S.sk.frame.origin[2]),15);
    }
    if (ui==='7c') {
      await page.reload();
      const frame=page.frames().find(x=>x.parentFrame());
      await frame.waitForFunction(()=>window.__cad?.S.ready,null,{timeout:90000});
      await frame.evaluate(async()=>{
        const {cad,editFeature}=window.__cad;
        await cad.run('solid.revolve',{sketch:'Sketch2',profiles:[0],axis:'x',angle:'180 deg',operation:'new'});
        await editFeature('Revolve1');
      });
      const edit=frame.locator('[data-act=edit-input]');
      assert.match(await edit.innerText(),/180°/);
      await edit.tap();
      assert.equal(await frame.evaluate(()=>window.__cad.S.kp.expr),'180');
      await frame.locator('[data-act=kp][data-id="5"]').tap();
      await frame.locator('[data-act=kp][data-id="5"]').tap();
      await frame.locator('[data-act=kp-apply]').tap();
      await frame.waitForFunction(()=>document.querySelector('[data-act=edit-input]')?.innerText.includes('55°'));
      await frame.locator('[data-act=tool-apply]').tap();
      await frame.waitForFunction(()=>!window.__cad.S.tool);
      assert.equal(await frame.evaluate(async()=>(await window.__cad.cad.query('timeline.inspect',{feature:'Revolve1'})).inputs[0].expression),'55 deg');
      await frame.evaluate(async()=>{
        const {cad,activateTool}=window.__cad;
        await cad.run('sketch.create',{plane:{face:[30,0,8]}});
        await cad.run('sketch.line',{points:[[-40,0],[40,0]]});
        await cad.run('sketch.circle.center',{center:[0,0],diameter:'40'});
        await cad.run('sketch.finish');
        await activateTool('extrude');
      });
      await frame.locator('[data-op-sketch]').selectOption('Sketch3');
      await frame.waitForFunction(()=>window.__cad.S.tool.selection.profiles.length===6);
      const areas=await frame.evaluate(()=>window.__cad.S.tool.selection.profiles.map(p=>{
        const ring=p.rings[0];
        return ring.reduce((sum,[x,y],i)=>{
          const [a,b]=ring.at(i-1);
          return sum+(a*y-b*x)/2;
        },0);
      }));
      assert.deepEqual(areas.map(Math.round),[1745,1745,438,438,190,190]);
      const strip=frame.locator('.op-pick');
      assert.ok(await strip.evaluate(el=>el.scrollWidth>el.clientWidth));
      await shot('split');
      for (const [x,y,index] of [[-25,-17,0],[25,17,1],[0,-15,2],[0,15,3],[0,6,4],[0,-6,5]]) {
        const pt=await frame.evaluate(p=>window.__cad.view.project(p),[x,y,8]);
        await page.touchscreen.tap(pt.x,pt.y);
        await frame.waitForFunction(()=>window.__cad.S.tool?.ran&&!window.__cad.S.busy,null,{timeout:6000});
        assert.equal(await frame.evaluate(()=>window.__cad.S.tool.params.profiles[0]),index);
        await frame.locator('[data-act=op-focus][data-id=profile]').tap();
        await frame.waitForFunction(()=>!document.querySelector('#gizmo,[data-tag=distance]'));
      }
    }
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(ui, width, height, 'OK');
  }
} finally { await browser.close(); }
