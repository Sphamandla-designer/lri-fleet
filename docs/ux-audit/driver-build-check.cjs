const { chromium } = require('playwright'); const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../LRI Fleet Driver.html');
(async () => {
  const b = await chromium.launch(); const errs = []; const r = [];
  const ok = (n, v) => { r.push(!!v); console.log((v ? 'PASS  ' : 'FAIL  ') + n); };
  for (const vp of [{ width: 1400, height: 900 }, { width: 390, height: 844 }]) {
    const c = await b.newContext({ viewport: vp, geolocation: { latitude: -26.2309, longitude: 28.1772 }, permissions: ['geolocation'] }); const p = await c.newPage();
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/cartocdn|ERR_|net::|Failed to load/.test(m.text())) errs.push(m.text()); });
    await p.goto(APP); await p.waitForTimeout(1500);
    const tag = `${vp.width}px`;
    ok(`${tag}: no App versions panel`, !(await p.locator('.vpanel').count()) && !(await p.locator('text=App versions').count()));
    ok(`${tag}: no phone frame (no fake status bar)`, !(await p.locator('[data-screen-label="Phone"] >> text=/^\\d\\d:\\d\\d$/').count()));
    const w = await p.locator('[data-screen-label="Phone"]').boundingBox(); ok(`${tag}: app width ${Math.round(w.width)} px`, vp.width > 520 ? w.width === 480 : w.width === vp.width);
    for (let i = 0; i < 6; i++) await p.click('text=Version 3.0.0');
    ok(`${tag}: tapping the version does not open a developer menu`, !(await p.locator('[role=dialog]').count()));
    await p.screenshot({ path: path.join(require('os').tmpdir(), `driver-welcome-${vp.width}.png`) });
    await p.click('button:has-text("Get started")'); await p.fill('#lri-id', 'LRI-12'); await p.click('button[type=submit]');
    await p.waitForSelector('.sms'); await p.click('.sms'); await p.waitForSelector('[data-screen-label="Home"]', { timeout: 8000 });
    ok(`${tag}: sign in reaches Home`, true);
    await p.waitForTimeout(800); await p.screenshot({ path: path.join(require('os').tmpdir(), `driver-home-${vp.width}.png`) });
    await p.click('button.jobcard[data-ref="TRP-1211"]'); await p.click('.dock button:has-text("Claim job")'); await p.click('[role=dialog] button:has-text("Claim job")'); await p.waitForTimeout(1500);
    ok(`${tag}: claim works`, /Start job/.test(await p.locator('.dock').innerText()));
    await p.click('[data-screen-label="Job"] .ghost-btn'); await p.click('nav button:has-text("Profile")'); await p.waitForTimeout(300);
    for (let i = 0; i < 6; i++) await p.click('text=Version 3.0.0');
    ok(`${tag}: no developer menu from Profile either`, !(await p.locator('[role=dialog]').count()));
    await c.close();
  }
  console.log('errors:', errs.length ? errs : 'none'); console.log(`${r.filter(Boolean).length}/${r.length} passed`); await b.close();
})();
