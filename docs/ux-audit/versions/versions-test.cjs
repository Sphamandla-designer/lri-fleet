// Opens each app version from the side panel and checks where it lands.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const APP = process.env.APP || 'file://' + path.resolve(__dirname, '../../../LRI Fleet Driver (standalone).html');
const OUT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(require('os').tmpdir(), 'lri-versions'); fs.mkdirSync(OUT, { recursive: true });
const EXPECT = {
  'First time on the app': ['Welcome', /How a job works|Claim/, /Get started/],
  'First day, just activated': ['Home', /New to LRI Fleet\?/, /Bongani/i],
  'Returning driver, signed out': ['Welcome', /Welcome back, Sipho/i, /Continue as Sipho/],
  'Account not active': ['Welcome', /Welcome back, Mandla/i, /Continue as Mandla/],
  'Signed in, looking for work': ['Home', /Available jobs/, /Germiston → Mbombela/],
  'Quiet day, no jobs': ['Home', /No jobs/i, /Sipho/i],
  'No signal': ['Home', /offline|no signal/i, /Sipho/i],
  'Job claimed, not started': ['Home', /TRP-1211/, /Start/i],
  'On the road': ['Journey', /Lowveld Agri Co-op/, /km to go/],
  'Arrived, needs sign-off': ['Sign-off', /What happened\?/, /Germiston → Mbombela/],
  'Sign-off half done': ['Sign-off', /draft/i, /Germiston → Mbombela/],
  'Just finished a delivery': ['Home', /Recently done|Delivered/, /Germiston → Richards Bay/],
  'Finished with no signal': ['Home', /4 updates are saved on this phone/, /Sipho/i],
};
(async () => {
  const b = await chromium.launch(); const errs = []; const res = [];
  const c = await b.newContext({ viewport: { width: 1400, height: 1000 } }); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/cartocdn|ERR_|net::|Failed to load/.test(m.text())) errs.push(m.text()); if (/never resolved/.test(m.text())) errs.push(m.text()); });
  await p.goto(APP); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  const names = await p.$$eval('.vpanel .ver .ver-t', els => els.map(e => e.textContent.trim()));
  console.log('versions in panel:', names.length);
  let i = 0;
  for (const n of names) {
    await p.click(`.vpanel .ver:has-text("${n}")`); await p.waitForLoadState('load'); await p.waitForTimeout(2600);
    const [screen, a, bb] = EXPECT[n] || ['?', /./, /./];
    const label = await p.$$eval('[data-screen-label="Phone"] [data-screen-label]', els => els.map(e => e.getAttribute('data-screen-label')));
    const txt = await p.locator('[data-screen-label="Phone"]').innerText();
    const cur = await p.locator('.vpanel .ver[aria-current=true] .ver-t').innerText().catch(() => '');
    const ok = label.includes(screen) && a.test(txt) && bb.test(txt) && cur === n;
    res.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} → ${label.join(',')}${ok ? '' : ' | ' + txt.replace(/\n/g, ' ').slice(0, 220)}`);
    await p.screenshot({ path: path.join(OUT, `${String(++i).padStart(2, '0')}-${n.replace(/[^a-z]+/gi, '-').toLowerCase()}.png`) });
  }
  // Returning driver: Continue goes straight to the code step with the ID filled in
  await p.click('.vpanel .ver:has-text("Returning driver, signed out")'); await p.waitForTimeout(2200);
  await p.click('button:has-text("Continue as Sipho")'); await p.waitForTimeout(1600);
  const otp = await p.locator('#lri-otp').count(); res.push(!!otp); console.log(`${otp ? 'PASS' : 'FAIL'}  Continue as Sipho skips typing the ID and goes to the code`);
  // First day: "Got it" hides the guide for good
  await p.click('.vpanel .ver:has-text("First day, just activated")'); await p.waitForTimeout(2200);
  await p.click('button:has-text("Got it")'); await p.reload(); await p.waitForTimeout(2000);
  const gone = !(await p.locator('text=New to LRI Fleet?').count()); res.push(gone); console.log(`${gone ? 'PASS' : 'FAIL'}  "Got it" hides the first-day guide after a reload`);
  // Sign out → welcome back
  await p.click('.vpanel .ver:has-text("Signed in, looking for work")'); await p.waitForTimeout(2200);
  await p.click('nav button:has-text("Profile")'); await p.click('button:has-text("Sign out")'); await p.click('[role=dialog] button:has-text("Sign out")'); await p.waitForTimeout(800);
  const wb = await p.locator('text=Welcome back, Sipho').count(); res.push(!!wb); console.log(`${wb ? 'PASS' : 'FAIL'}  After signing out, the app says "Welcome back, Sipho"`);
  // phone size: panel hidden, versions in the developer menu
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(400);
  const hidden = !(await p.locator('.vpanel').count()); res.push(hidden); console.log(`${hidden ? 'PASS' : 'FAIL'}  Side panel hidden on a phone`);
  for (let k = 0; k < 5; k++) await p.click('button[aria-label="App version 3.0.0"]');
  const inDev = await p.locator('[role=dialog] .ver').count(); res.push(inDev === names.length); console.log(`${inDev === names.length ? 'PASS' : 'FAIL'}  Developer menu lists all ${inDev} versions on a phone`);
  await p.screenshot({ path: path.join(OUT, 'dev-menu-versions-360.png') });
  console.log('errors:', errs.length ? errs : 'none');
  console.log(`${res.filter(Boolean).length}/${res.length} passed`);
  await b.close();
})();
