// Capture real app states with identical geometry, camera and viewport in isolated sessions.
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const folder=fileURLToPath(new URL('screens/',import.meta.url));
await mkdir(folder,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
const base=process.argv[2]||'http://127.0.0.1:4293/';
try{
  for(let i=Number(process.env.FROM||1);i<=7;i++){
    if(process.env.ONLY && !process.env.ONLY.split(',').includes(String(i)))continue;
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const errors=[];
    page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
    await page.goto(base+'app/index.html?ui='+i);
    await page.waitForFunction(()=>window.__cad?.S.ready);
    const shot=async key=>{
      await page.waitForFunction(()=>!window.__cad.S.busy);
      await page.waitForTimeout(490);
      await page.screenshot({path:folder+key+'-'+i+'.png'});
    };
    await shot('modelo');
    for(const key of ['browser','params','export']){
      await page.evaluate(key=>{
        const {S,renderUI}=window.__cad;
        S.browser=key==='browser'; S.sheet=S.browser?null:key;renderUI();
      },key);
      await shot(key);
    }
    await page.evaluate(async()=>{
      const {cad,S,enterSketch,renderUI}=window.__cad;
      S.sheet=null;renderUI();
      await cad.reset();
      await enterSketch({plane:'XY'});
      await cad.run('sketch.rectangle.two_point',{p0:[5,-18],p1:[32,18]});
      S.sk.data=await cad.query('sketch.inspect');renderUI();
    });
    await shot('croquis');
    await page.evaluate(()=>window.__cad.setSkTool('circle'));
    await shot('circulo');
    if(i<6){
      if(i===1 || i===3) await page.locator('[data-act=lab-tab][data-id="2"]').tap();
      await page.evaluate(()=>window.__cad.setSkTool('dimension'));
      await shot('centro');
    }
    if(i>=6){
      const dial=page.locator('#dial');
      const rect=await dial.boundingBox();
      const xy=a=>[rect.x+rect.width/2+rect.width*.36*Math.cos(a*Math.PI/180),rect.y+rect.height/2+rect.width*.36*Math.sin(a*Math.PI/180)];
      const delta=360/await dial.locator('.slice').count();
      async function rotate(fraction){
        await page.mouse.move(...xy(45));
        await page.mouse.down();
        for(let n=1;n<=8;n++)await page.mouse.move(...xy(45+fraction*delta*n/8));
        await page.mouse.up();
      }
      await rotate(-.38);
      assert.equal(await dial.getAttribute('aria-valuenow'),'1');
      await rotate(-.63);
      assert.equal(await dial.getAttribute('aria-valuenow'),'2');
      await rotate(-1);
      assert.equal(await dial.getAttribute('aria-valuenow'),'3');
      await page.locator('.hub [data-id=dimension]').tap();
      await shot('centro');
      assert.ok(await dial.evaluate(el=>el.classList.contains('hub-on')));
      await page.locator('.hub [data-id=trim]').tap();
      assert.equal(await page.evaluate(()=>window.__cad.S.sk.tool),'trim');
      await rotate(0);
      assert.equal(await page.evaluate(()=>window.__cad.S.sk.tool),'circle');
      await page.evaluate(async()=>{
        const {sp,tapSketch}=window.__cad;
        for(const p of [[10,0],[15,5],[20,0]])await tapSketch(...sp(...p));
      });
      const circle=await page.evaluate(()=>window.__cad.S.sk.data.curves.find(c=>c.type==='circle'));
      assert.ok(Math.abs(circle.radius-5)<.1);
      await page.evaluate(()=>window.__cad.cad.undo());
    }
    await page.evaluate(async()=>{
      const {S,cad,finishSketch}=window.__cad;
      S.sk.data=await cad.query('sketch.inspect');await finishSketch();
    });
    if(i===7){
      // Rotor keeps the finished sketch on the model and waits for the operation.
      await shot('terminado');
      assert.equal(await page.evaluate(()=>window.__cad.S.tool),null);
      await page.locator('.rack [data-act=tool][data-id=extrude]').tap();
      await page.waitForFunction(()=>window.__cad.S.tool?.kind==='extrude');
    }
    await shot('extrusion');
    await page.locator('[data-act=turn-profile]').tap();
    await page.locator('[data-rev=angle]').fill('270');
    await page.locator('[data-rev=angle]').blur();
    await page.waitForFunction(()=>window.__cad.S.tool?.ran && !window.__cad.S.tool?.err);
    await page.evaluate(()=>window.__cad.view.fit(false));
    await shot('revolucion');
    assert.deepEqual(errors,[]);
    console.log('OK',i);
    await page.close();
  }
} finally {await browser.close();}
