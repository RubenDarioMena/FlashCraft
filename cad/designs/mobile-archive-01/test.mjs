import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const errors=[];
 page.on('pageerror',e=>{errors.push(String(e));console.log(e.message);});
 page.on('response',r=>{if(r.status()>=400)console.log(r.url(),r.status());});
 page.setDefaultTimeout(6000);
 page.on('dialog',d=>d.accept());
 for(let i=Number(process.env.FROM||1);i<=7;i++){
   await page.goto((process.argv[2]||'http://127.0.0.1:4292/')+i+'.html',{waitUntil:'domcontentloaded',timeout:60000});
   const f=await page.locator('iframe').elementHandle().then(el=>el.contentFrame());
   await f.waitForFunction(()=>window.__cad?.S.ready||document.querySelector('#boot.fail'),null,{timeout:90000});
   assert.ok(await f.evaluate(()=>window.__cad?.S.ready),await f.locator('#boot').innerText());
   await page.waitForTimeout(550);
   await page.screenshot({path:'/tmp/fc-lab-'+i+'.png'});
   console.log('loaded',i);
   if(process.env.SCREENS_ONLY)continue;
   const tap=async selector=>{await f.locator(selector).first().tap();await page.waitForTimeout(260);};
   const act=k=>tap('[data-act="'+k+'"]');
   const project=async()=>{if(i===3)await act('lab-project');};
   await project();await act('params');await act('sheet-close');
   await project();await act('browser');await tap('#browser [data-act=browser]');
   await project();await act('export');await act('lab-ring');
   await f.waitForFunction(()=>window.__cad.cad.timeline.at(-1)?.name==='Revolve1');
   await project();await act('export');
   const [file]=await Promise.all([page.waitForEvent('download'),tap('[data-id=stl]')]);
   assert.match(file.suggestedFilename(),/stl$/i);
   if(await f.locator('#sheet').isVisible())await act('sheet-close');
   await tap('[data-act=tool][data-id=sketch]');
   await tap('[data-act=plane-pick][data-id=XY]');
   await f.waitForFunction(()=>window.__cad.S.mode==='sketch');
   await tap('[data-act=tool][data-id=rect]');
   await act('sk-cancel');
   assert.equal(await f.evaluate(()=>window.__cad.S.mode),'model');
   console.log('workflow OK',i);
 }
 assert.deepEqual(errors,[]);
} finally {await browser.close();}
