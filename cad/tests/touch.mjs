// Verify the mobile panel with a real CAD session. Pass a preview URL and optionally CHROMIUM_PATH.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const errors = [];
  p.on('pageerror', error => errors.push(error.message));
  await p.goto(process.argv[2] ?? 'http://127.0.0.1:4191/');
  await p.waitForFunction(() => window.__cad?.S.ready, null, { timeout: 90000 });
  const wait = async () => {
    await p.waitForFunction(() => window.__cad.S.busy === 0);
    await p.waitForTimeout(350);
  };
  const act = async (key, id) => {
    await p.locator(`[data-act="${key}"]` + (id === undefined ? '' : `[data-id="${id}"]`)).first().tap();
    await wait();
  };
  const tap = async point => {
    const { x, y } = await p.evaluate(pt => window.__cad.view.project(pt), point);
    await p.touchscreen.tap(x, y);
    await wait();
  };
  const kind = () => p.evaluate(() => window.__cad.S.sel?.kind);
  const volume = () => p.evaluate(async () => (await window.__cad.cad.query('inspect.measure')).total.volume_mm3);
  const noOverflow = async () => assert.deepEqual(await p.evaluate(() =>
    Array.from(document.querySelectorAll('#top button,#bottom button')).filter(el => {
      const r = el.getBoundingClientRect();
      return r.width < 43 || r.height < 43 || r.x < -1 || r.right > innerWidth + 1 ||
        r.bottom > innerHeight + 1 || el.scrollWidth > el.clientWidth + 1;
    }).map(el => [innerWidth, innerHeight, el.outerHTML.slice(0, 95), el.getBoundingClientRect().toJSON()])), []);
  await wait();
  const initial = await volume();
  assert.equal(await p.locator('#tools button').count(), 5);
  await tap([0, -28, 8]);
  assert.equal(await kind(), 'edge');
  await act('filter', 'face');
  assert.equal(await kind(), 'face');
  assert.equal(await p.locator('[data-act="q-sketch"]').count(), 1);
  await act('filter', 'edge');
  assert.equal(await kind(), 'edge');
  await act('filter', 'auto');
  await tap([0, -30, 0]);
  await act('q-fillet');
  await act('nudge', '-1');
  assert.equal(await p.evaluate(() => window.__cad.S.tool.params.radius), '2.5');
  await act('value');
  await act('kp', '2');
  await act('kp-apply');
  assert.equal(await p.evaluate(() => window.__cad.S.tool.params.radius), '2');
  await act('tool-cancel');
  assert.ok(Math.abs(initial - await volume()) < 0.01);
  await act('alltools');
  assert.equal(await p.locator('.allbtn.na').count(), 0);
  await act('sheet-close');
  for (const [width, height] of [[320,568], [360,720], [780,360], [1024,768], [390,844]]) {
    await p.setViewportSize({width, height});
    await wait();
    await p.evaluate(() => window.__cad.view.fit(false));
    await noOverflow();
    await tap([22, -6, 8]);
    assert.equal(await kind(), 'face');
    await noOverflow();
    await act('q-hole');
    await noOverflow();
    await act('tool-cancel');
  }
  await p.evaluate(async () => {
    const { cad, enterSketch, finishSketch } = window.__cad;
    await cad.reset();
    await enterSketch({plane:'XY'});
    await cad.run('sketch.rectangle.two_point', {p0:[5,0], p1:[10,20]});
    window.__cad.S.sk.data = await cad.query('sketch.inspect');
    await finishSketch();
  });
  await act('turn-profile');
  const ring = Math.PI * (100 - 25) * 20;
  assert.ok(Math.abs(await volume() - ring) < 0.1);
  await p.locator('[data-rev=angle]').fill('180');
  await p.locator('[data-rev=angle]').blur();
  await wait();
  assert.ok(Math.abs(await volume() - ring/2) < 0.1);
  await act('tool-cancel');
  await act('alltools');
  await act('tool', 'revolve');
  await p.locator('[data-rev=axis]').selectOption('x');
  await wait();
  assert.ok(Math.abs(await volume() - Math.PI * 400 * 5) < 0.1);
  await act('tool-apply');
  await act('undo');
  assert.equal(await p.evaluate(() => window.__cad.cad.state.bodies.length), 0);
  await act('redo');
  assert.ok(Math.abs(await volume() - Math.PI * 400 * 5) < 0.1);
  assert.deepEqual(errors, []);
  console.log('OK: filters, stepper, keypad, cancel, toolbar at 5 sizes');
} finally {
  await browser.close();
}
