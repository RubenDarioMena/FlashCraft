import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:353,height:593},isMobile:true,hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto((process.argv[2]??'http://127.0.0.1:4191/'));
  if ((await page.title()).includes('External Content Notice')) await page.getByText('Open the page',{exact:true}).first().click();
  const ready=async()=>{
    const f=page.mainFrame();
    await f.waitForFunction(()=>window.__cad?.S.ready,null,{timeout:90000});
    return f;
  };
  let f=await ready();
  assert.equal(await f.locator('#app').getAttribute('data-variant'),'c');
  await f.locator('[data-act=export]').first().tap();
  assert.equal(await f.locator('.lab-compare,.rotor-links').count(),0);
  await f.locator('[data-act=sheet-close]').tap();
  const tap=selector=>f.locator(selector).first().tap({timeout:5000});
  const act=(a,id)=>tap('[data-act="'+a+'"]'+(id?'[data-id="'+id+'"]':''));
  const wheel=state=>f.waitForSelector('[data-wheel-state="'+state+'"]',{timeout:4000});
  await tap('#wheel-handle');
  await wheel('open');
  await page.waitForTimeout(300);
  await page.touchscreen.tap(110,38);
  await wheel('open');
  await page.touchscreen.tap(190,345);
  await wheel('open');
  await tap('#wheel-handle');
  await wheel('closed');
  await tap('#rail [data-act=display]');
  await tap('.wheel-mode button:nth-child(2)');
  await act('sheet-close');
  await page.reload();
  f=await ready();
  await wheel('closed');
  await tap('#wheel-pin');
  await act('tool','revolve');
  await act('op-profile','0');
  await act('op-axis','l1');
  const settled=()=>f.waitForFunction(()=>!window.__cad.S.busy && window.__cad.S.tool?.ran,null,{timeout:10000});
  await settled();
  await wheel('closed');
  await tap('#wheel-pin');
  await wheel('open');
  await tap('#wheel-pin');
  await act('op-edit');
  await wheel('open');
  for (const value of ['0','361','-361','-360','-0.01','55']) {
    await act('kp','clear');
    for(const k of value) await act('kp',k==='-'?'sign':k);
    assert.equal(await f.locator('[data-act=kp-apply]').isEnabled(),Math.abs(+value)>0 && Math.abs(+value)<=360);
  }
  await act('kp-apply');
  await settled();
  const bounds=()=>f.evaluate(()=>{
    const z=window.__cad.cad.meshes.at(-1).positions.filter((v,i)=>i%3===2);
    return [Math.min(...z),Math.max(...z)];
  });
  const positive=await bounds();
  await tap('#wheel-pin');
  await act('op-edit');
  await wheel('closed');
  await act('kp','sign');
  await act('kp-apply');
  await settled();
  await wheel('open');
  const negative=await bounds();
  assert.ok(positive[1]>24 && negative[0]<-8 && Math.abs(positive[1]+negative[0]-16)<.001);
  assert.equal(await f.locator('#dial').getAttribute('aria-valuetext'),'-55°');
  await act('tool-apply');
  await f.waitForFunction(()=>!window.__cad.S.tool);
  await f.evaluate(()=>window.__cad.editFeature('Revolve1'));
  assert.match(await f.locator('[data-act=edit-input]').innerText(),/[-−]55°/);
  assert.deepEqual(errors,[]);
  console.log('7c · Núcleo, Automático, fijación y giro ±55° OK');
} finally {await browser.close();}
