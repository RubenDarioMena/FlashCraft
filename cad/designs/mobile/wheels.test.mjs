import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:353,height:700},isMobile:true,hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto((process.argv[2]??'http://127.0.0.1:4292/')+'ruedas.html');
  if((await page.title()).includes('External Content Notice')) await page.getByText('Open the page',{exact:true}).first().click();
  const f=await (await page.waitForSelector('iframe[title]')).contentFrame();
  await f.waitForFunction(()=>window.__cad?.S.ready,null,{timeout:90000});
  const tap=selector=>f.locator(selector).first().click({timeout:4000});
  const select=async mode=>{
    await page.locator('nav a').nth(mode-1).click();
    await f.waitForSelector('[data-wheel="'+mode+'"]',{timeout:2000});
  };
  const check=async state=>{
    await page.waitForTimeout(300);
    assert.equal(await f.locator('#app').getAttribute('data-wheel-state'),state);
  };
  await select(1);
  await check('closed');
  await page.touchscreen.tap(34,34);
  await page.waitForTimeout(80);
  await page.touchscreen.tap(34,34);
  await check('open');
  assert.equal(await f.evaluate(()=>window.__cad.S.tool),null);
  assert.ok(await f.locator('#wheel-handle.fixed').count());
  await tap('#wheel-handle');
  await check('closed');
  await page.mouse.move(34,34);
  await page.mouse.down();
  await page.mouse.move(125,66,{steps:6});
  await page.mouse.up();
  await check('closed');
  assert.equal(await f.evaluate(()=>window.__cad.S.filter),'edge');
  await select(2);
  const box=await f.locator('#wheel-handle').boundingBox();
  const session=await page.context().newCDPSession(page);
  for(const [type,dx] of [['touchStart',0],['touchMove',45],['touchEnd',0]]){
    await session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:box.x+20+dx,y:box.y+24}]});
  }
  await check('open');
  await session.detach();
  await select(3);
  await tap('[data-act=tool][data-id=extrude]');
  await check('closed');
  await tap('[data-act=op-profile]');
  await check('open');
  await select(4);
  await tap('#wheel-pin');
  await tap('[data-act=op-focus][data-id=profile]');
  await check('open');
  await tap('#wheel-pin');
  await check('closed');
  await tap('[data-act=tool-cancel]');
  assert.deepEqual(errors,[]);
  console.log('7c · 4 ruedas OK');
} finally {await browser.close();}
