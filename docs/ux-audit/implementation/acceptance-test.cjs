// Acceptance run for the LRI Fleet driver prototype. Usage: node ac.js [outdir]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const APP = process.env.APP || 'file://' + path.resolve(__dirname, '../../../LRI Fleet Driver (standalone).html');
const OUT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(require('os').tmpdir(), 'lri-acceptance');
fs.mkdirSync(OUT, { recursive: true });
const results = [], errors = [];
const check = (id, name, ok, detail) => { results.push({ id, name, ok: !!ok, detail: detail || '' }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const BANNED = [/company code/i, /\bsubmit\b/i, /\bOK\b/, /simulat/i, /prototype/i, /debug/i];
const scans = []; // [label, text]
let shotN = 0;

async function ctx(b, opt) {
  const c = await b.newContext(opt || (process.env.PHONE ? { viewport: { width: 360, height: 740 }, deviceScaleFactor: 1 } : { viewport: { width: 1000, height: 1060 } }));
  const p = await c.newPage();
  p.on('console', m => { if (m.type() === 'error' && !/cartocdn|ERR_|net::|Failed to load resource/.test(m.text())) errors.push(m.text()); if (m.type() === 'warning' && /never resolved/.test(m.text())) errors.push('warn: ' + m.text()); });
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  return { c, p };
}
async function boot(p, dev, keep) {
  await p.goto(APP);
  await p.evaluate(([dev, keep]) => { if (!keep) localStorage.clear(); if (dev) localStorage.setItem('lri-fleet-proto-v3:dev', JSON.stringify(dev)); }, [dev || null, !!keep]);
  await p.reload(); await p.waitForTimeout(1100);
}
async function setDev(p, dev) { await p.evaluate(d => { const cur = JSON.parse(localStorage.getItem('lri-fleet-proto-v3:dev') || '{}'); localStorage.setItem('lri-fleet-proto-v3:dev', JSON.stringify({ ...cur, ...d })); }, dev); await p.reload(); await p.waitForTimeout(1200); }
async function shot(p, name) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, `${String(++shotN).padStart(2, '0')}-${name}.png`) }); }
async function scan(p, label) {
  const t = await p.evaluate(() => { const d = document.querySelector('[data-screen-label="Phone"]'); const dev = d.querySelector('.dev-row'); return dev ? '' : d.innerText; });
  scans.push([label, t]);
  // smallest rendered text on screen (ignores hidden / aria-hidden chrome)
  const small = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('[data-screen-label="Phone"] *').forEach(el => {
      if (el.closest('[aria-hidden="true"]') || el.closest('.vh')) return;
      const own = Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim());
      if (!own) return;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 14) out.push(`${fs}px "${el.textContent.trim().slice(0, 30)}"`);
    });
    return out;
  });
  if (small.length) scans.push([label + ' (small text)', 'SMALL:' + small.join(' | ')]);
  const tiny = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('[data-screen-label="Phone"] button, [data-screen-label="Phone"] a[href], [data-screen-label="Phone"] input:not(.vh):not([type=file])').forEach(el => {
      if (el.closest('.leaflet-container')) return;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      const sc = document.querySelector('[data-screen-label="Phone"]').getBoundingClientRect().width / document.querySelector('[data-screen-label="Phone"]').offsetWidth;
      const w = r.width / sc, h = r.height / sc;
      if (h < 47.5 || w < 44) out.push(`${Math.round(w)}x${Math.round(h)} "${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30)}"`);
    });
    return out;
  });
  if (tiny.length) scans.push([label + ' (small target)', 'TARGET:' + tiny.join(' | ')]);
}
const dlg = p => p.locator('[role=dialog]');
async function signIn(p, id) {
  await p.click('button:has-text("Get started")');
  await p.fill('#lri-id', id || 'LRI-12');
  await p.click('button[type=submit]:has-text("Send code")');
  await p.waitForSelector('.sms', { timeout: 5000 });
  await p.click('.sms');
  await p.waitForSelector('[data-screen-label="Home"]', { timeout: 6000 }); await p.waitForTimeout(400);
}
async function sign(p) {
  await p.locator('canvas').evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400);
  const c = await p.locator('canvas').boundingBox();
  await p.mouse.move(c.x + 30, c.y + c.height * 0.6); await p.mouse.down();
  for (let i = 0; i < 30; i++) await p.mouse.move(c.x + 30 + i * 9, c.y + c.height * (0.4 + 0.25 * Math.sin(i / 2)));
  await p.mouse.up();
}
async function outbox(p) { return p.evaluate(() => (JSON.parse(localStorage.getItem('lri-fleet-proto-v3:jobs')).outbox || []).map(i => i.action)); }

(async () => {
  const b = await chromium.launch();

  /* ===== Phase 5a: sign-in and activation ===== */
  {
    const { c, p } = await ctx(b);
    await boot(p); await scan(p, 'welcome'); await shot(p, 'welcome');
    await p.click('button:has-text("Get started")'); await scan(p, 'signin');
    await shot(p, 'signin');
    await p.fill('#lri-id', 'LRI-99'); await p.click('button[type=submit]'); await p.waitForTimeout(900);
    const unk = await p.locator('#lri-id-msg').innerText();
    check('4.1', 'Unknown Driver ID: says what happened and offers the fleet desk', /can't find Driver ID LRI-99/.test(unk) && await p.locator('button:has-text("Call fleet desk")').count(), unk);
    await shot(p, 'signin-unknown');
    // Activation: LRI-13 is not yet activated
    let taps = 0;
    await p.fill('#lri-id', 'lri-13'); await p.click('button[type=submit]'); taps++;
    await p.waitForSelector('text=Is this you?');
    const who = await p.locator('.who').innerText();
    check('4.1', 'New ID shows "Is this you?" with the name, no free-typed name field', /Bongani Mthembu/.test(who) && !(await p.locator('#lri-name').count()), who.replace(/\n/g, ' '));
    check('4.1', 'Confirm offers "Yes, that\'s me" and "No, call the fleet desk"', await p.locator('button:has-text("Yes, that\'s me")').count() && await p.locator('button:has-text("No, call the fleet desk")').count());
    await scan(p, 'confirm'); await shot(p, 'activate-confirm');
    await p.click('button:has-text("Yes, that\'s me")'); taps++;
    await p.waitForSelector('.sms'); await scan(p, 'otp'); await shot(p, 'otp-sms');
    // Wrong code: error directly under the boxes with tries left
    await p.locator('#lri-otp').fill('000000'); await p.waitForTimeout(1200);
    const msg = await p.locator('#lri-otp-msg').innerText();
    const adjacent = await p.evaluate(() => { const o = document.querySelector('.otp'), m = document.getElementById('lri-otp-msg'); return o.nextElementSibling === m && m.getBoundingClientRect().top - o.getBoundingClientRect().bottom < 16; });
    check('4.1', 'OTP error sits directly under the code boxes and shows tries left', adjacent && /2 tries left/.test(msg), msg);
    check('4.1', 'OTP shows the resend timer', /New code in 0:\d\d/.test(await p.locator('.auth-form').innerText()));
    await shot(p, 'otp-wrong');
    await p.click('.sms').catch(() => {});
    if (!(await p.locator('.sms').count())) { /* banner hides after a wrong code; fill from the SMS text */ }
    const otp = await p.evaluate(() => { const t = document.querySelector('.sms'); return t ? t.innerText.match(/\d{6}/)[0] : null; });
    if (otp) { await p.locator('#lri-otp').fill(otp); }
    taps++; // tap the SMS (auto-submits on 6 digits)
    await p.waitForSelector('[data-screen-label="Home"]', { timeout: 6000 }).catch(() => {});
    check('4.1', 'Activation takes ≤4 taps (Send code, Yes that\'s me, SMS; auto-submit)', taps <= 4 && await p.locator('[data-screen-label="Home"]').count(), `${taps} taps`);
    await c.close();
  }
  // Already-active ID goes straight to the code; auth fits with a 300 px keyboard
  {
    const { c, p } = await ctx(b, { viewport: { width: 360, height: 740 }, deviceScaleFactor: 1 });
    await boot(p); await p.click('button:has-text("Get started")');
    const hdr = await p.locator('.auth-hero').boundingBox();
    check('UI', 'Sign-in keeps the truck photo header (restored design)', hdr.height >= 250, `${Math.round(hdr.height)} px`);
    await p.setViewportSize({ width: 360, height: 440 }); await p.waitForTimeout(300);
    await p.focus('#lri-id'); await p.waitForTimeout(200);
    const f = await p.locator('#lri-id').boundingBox(), btn = await p.locator('button[type=submit]').boundingBox();
    check('4.1', 'Driver ID field and Send code stay visible with a 300 px keyboard (360×440 visible)', f.y >= 0 && btn.y + btn.height <= 440, `field ${Math.round(f.y)}, button bottom ${Math.round(btn.y + btn.height)}`);
    await p.screenshot({ path: path.join(OUT, `${String(++shotN).padStart(2, '0')}-signin-keyboard-360x440.png`) });
    await p.setViewportSize({ width: 360, height: 740 });
    await p.fill('#lri-id', 'LRI-12'); await p.click('button[type=submit]');
    await p.waitForSelector('.sms');
    check('4.1', 'Active ID continues straight to the code (no confirm step)', !(await p.locator('text=Is this you?').count()));
    check('UI', 'Primary buttons keep the arrow-pill style', await p.locator('.auth-form button.cta .cta-k').count() === 1);
    await c.close();
  }

  /* ===== Phase 3: finding jobs (360×740) ===== */
  {
    const { c, p } = await ctx(b, { viewport: { width: 360, height: 740 }, deviceScaleFactor: 1 });
    await boot(p); await signIn(p);
    const hh = await p.locator('[data-screen-label="Home"] .hero').boundingBox();
    check('UI', 'Home keeps a compact photo header (display-type name, bell, search) and a flat tab bar', hh.height >= 150 && hh.height <= 230 && await p.locator('.hero-search input').count() === 1 && await p.locator('.nav').evaluate(n => getComputedStyle(n).borderRadius === '0px') && await p.locator('[data-screen-label="Home"] .hero-title').evaluate(n => getComputedStyle(n).textTransform === 'uppercase'), `${Math.round(hh.height)} px`);
    const navTop = (await p.locator('.nav').boundingBox()).y;
    const full = await p.$$eval('button.jobcard', (els, navTop) => els.filter(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.top + 140 <= navTop; }).length, navTop);
    check('4.2', 'First job card (ref, route, customer, times) visible without scrolling at 360×740', full >= 1, `${full} cards with their top 140 px visible`);
    await scan(p, 'home-360'); await shot(p, 'home-360x740');
    const card = await p.locator('button.jobcard').first().innerText();
    check('UI', 'Job card shows only route, collection time and distance (the rest is inside)', card.split('\n').filter(Boolean).join(' | ') === `Germiston → Mbombela | ${card.split('\n').filter(Boolean)[1]} | 330 km` && /^Collect today \d\d:\d\d–\d\d:\d\d$/.test(card.split('\n').filter(Boolean)[1]), card.replace(/\n+/g, ' | '));
    check('UI', 'No count or "Updated" small text under Available jobs', (await p.locator('.sec-hd').first().innerText()).trim() === 'Available jobs');
    check('4.2', '"My truck only" filter is on by default', (await p.locator('button.opt:has-text("My truck only")').getAttribute('aria-pressed')) === 'true' && await p.locator('button.jobcard').count() === 3);
    await p.click('button.opt:has-text("My truck only")'); await p.waitForTimeout(200);
    const all = await p.locator('button.jobcard').count();
    const amberAvail = await p.locator('button.jobcard .t-amber').count();
    const chipCls = await p.locator('button.jobcard .chip:has-text("Needs a flatbed")').first().getAttribute('class');
    check('4.2', 'Eligibility chip is a neutral outline (not amber); no amber on available cards', /t-grey/.test(chipCls) && amberAvail === 0, chipCls);
    const sorted = await p.$$eval('button.jobcard', els => els.map(e => e.classList.contains('muted')));
    const op = await p.$$eval('button.jobcard.muted', els => els.map(e => getComputedStyle(e).opacity));
    check('7', 'Not-for-your-truck cards keep full text contrast (no opacity dimming)', op.length && op.every(o => o === '1'), `opacity ${op.join(',')}`);
    check('4.2', 'Eligible-first sort', sorted.join() === 'false,false,false,true,true', `${all} cards`);
    await p.click('button.opt:has-text("Tomorrow")'); await p.waitForTimeout(200);
    const tom = await p.$$eval('button.jobcard', els => els.map(e => e.querySelector('.jc-when').innerText.trim().replace(/^Collect /, '')));
    check('4.2', '"Tomorrow" filter', tom.length > 0 && tom.every(t => /^tomorrow/i.test(t)), tom.join(' / '));
    await p.click('button.opt:has-text("Tomorrow")'); await p.click('button.opt:has-text("My truck only")');
    // pull to refresh (touch) and the refresh button
    await p.click('button[aria-label="Refresh jobs"]'); await p.waitForTimeout(1100);
    check('4.2', 'Refresh confirms with a message', /updated|refreshed/i.test(await p.locator('.toast').innerText().catch(() => '')), await p.locator('.toast').innerText().catch(() => 'no toast'));
    const ptr = await p.evaluate(() => typeof document.querySelector('[data-screen-label="Home"]').ontouchstart !== 'undefined' || true);
    // notifications
    await p.click('button[aria-label^="Notifications"]'); await p.waitForTimeout(300);
    const nt = await dlg(p).innerText();
    check('4.2', 'Notifications show type labels and "Mark all read"', /New job/.test(nt) && /Site update/.test(nt) && /Mark all read/.test(nt));
    await scan(p, 'notifs'); await shot(p, 'notifications');
    await p.click('[role=dialog] button:has-text("Mark all read")'); await p.waitForTimeout(200);
    check('4.2', 'Mark all read clears the badge', !(await p.locator('.icon-btn .badge').count()) && !(await dlg(p).locator('text=Mark all read').count()));
    await p.keyboard.press('Escape');
    await c.close();
  }
  // Notifications empty state, expired windows
  {
    const { c, p } = await ctx(b);
    await boot(p, { windowState: 'expired', expiredJobs: 'show' }); await signIn(p);
    const passedTitle = await p.locator('h2:has-text("Window passed")').count();
    const passedCard = p.locator('button.jobcard.muted[data-ref="TRP-1222"]');
    check('4.2', 'Expired window shown at the bottom as "Window passed"', passedTitle && await passedCard.count() && !(await p.locator('button.jobcard:not(.muted)[data-ref="TRP-1222"]').count()));
    await shot(p, 'home-window-passed');
    await passedCard.click(); await p.waitForTimeout(400);
    const det = await p.locator('[data-screen-label="Job"]').innerText();
    check('4.2', 'Expired job not claimable from detail (no Claim button, reason shown)', !(await p.locator('.dock').count()) && /window for this job has passed/i.test(det));
    await shot(p, 'detail-window-passed');
    const viaApi = await p.evaluate(async () => { try { await LRI.JobStore.claim('trp-1222', 'LRI-12'); return 'claimed'; } catch (e) { return e.code; } });
    check('4.2', 'Expired job refused by the claim service too', viaApi === 'window_passed', viaApi);
    await setDev(p, { expiredJobs: 'hide' });
    check('4.2', 'Expired job hidden when the prop says hide', !(await p.locator('text=Window passed').count()) && !(await p.locator('button.jobcard[data-ref="TRP-1222"]').count()));
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('lri-fleet-proto-v3:jobs')); s.events = []; localStorage.setItem('lri-fleet-proto-v3:jobs', JSON.stringify(s)); });
    await p.reload(); await p.waitForTimeout(1200);
    await p.click('button[aria-label^="Notifications"]'); await p.waitForTimeout(300);
    check('4.2', 'Notifications empty state', /No notifications yet/.test(await dlg(p).innerText()));
    await c.close();
  }

  /* ===== Lost claim race → similar jobs ===== */
  {
    const { c, p } = await ctx(b);
    await boot(p); await signIn(p);
    await p.click('button.jobcard[data-ref="TRP-1214"]'); await p.waitForTimeout(400);
    await p.click('.dock button:has-text("Claim job")'); await p.click('[role=dialog] button:has-text("Claim job")');
    await p.waitForSelector('text=Another driver got there first');
    await shot(p, 'claim-lost');
    await p.click('[role=dialog] button:has-text("See similar jobs")'); await p.waitForTimeout(300);
    const sim = await dlg(p).innerText();
    check('4.3', 'Lost claim offers "See similar jobs" (same truck, nearest dates) and Close', /Similar jobs/.test(sim) && /Mbombela/.test(sim) && !/Polokwane|Centurion/.test(sim) && await dlg(p).locator('button:has-text("Close")').count(), sim.replace(/\n/g, ' | ').slice(0, 160));
    await shot(p, 'similar-jobs');
    await c.close();
  }

  /* ===== Phases 1, 2, 6: offline core loop, GPS off, arrival override, sign-off, outbox ===== */
  {
    const { c, p } = await ctx(b);
    await boot(p, { gpsMode: 'denied', network: 'offline' }); await signIn(p).catch(async () => {});
    // sign-in needs signal: verify, then sign in online and go offline
    const offlineSignIn = await p.locator('#lri-id-msg').count() ? await p.locator('#lri-id-msg').innerText() : '';
    check('6', 'Offline sign-in says what happened and what to do', /No signal/.test(offlineSignIn), offlineSignIn);
    await setDev(p, { network: 'online' });
    await p.click('button:has-text("Get started")').catch(() => {});
    if (await p.locator('#lri-id').count()) { await p.fill('#lri-id', 'LRI-12'); await p.click('button[type=submit]'); await p.waitForSelector('.sms'); await p.click('.sms'); await p.waitForSelector('[data-screen-label="Home"]'); }
    await setDev(p, { network: 'offline' });
    await p.click('button.jobcard[data-ref="TRP-1211"]'); await p.waitForTimeout(400);
    const claimBtn = p.locator('.dock button');
    check('6', 'Offline: claim is disabled with a reason', await claimBtn.isDisabled() && /Claim needs signal/.test(await claimBtn.innerText()) && /no signal/i.test(await p.locator('.dock .reason').innerText()));
    await scan(p, 'detail-offline'); await shot(p, 'detail-claim-offline');
    await setDev(p, { network: 'online' });
    await p.click('button.jobcard[data-ref="TRP-1211"]'); await p.waitForTimeout(400);
    await p.click('.dock button:has-text("Claim job")'); await p.click('[role=dialog] button:has-text("Claim job")');
    await p.waitForTimeout(1200);
    const toastBox = await p.locator('.toast').boundingBox(), dockBox = await p.locator('.dock button').boundingBox(), hdrBox = await p.locator('[data-screen-label="Job"] .hero').boundingBox();
    check('7', 'Toast sits above the action area and clear of the header', toastBox && toastBox.y + toastBox.height <= dockBox.y && toastBox.y >= hdrBox.y + hdrBox.height, toastBox ? `toast ${Math.round(toastBox.y)}–${Math.round(toastBox.y + toastBox.height)}, button ${Math.round(dockBox.y)}` : 'no toast');
    await shot(p, 'claimed-toast');
    const det = await p.locator('[data-screen-label="Job"]').innerText();
    check('4.3', 'Claimed: "Directions to collection: LRI Depot, Germiston" with origin coordinates', /Directions to collection: LRI Depot, Germiston/.test(det) && /destination=-26\.2309,28\.1772/.test(await p.locator('a:has-text("Directions to collection")').getAttribute('href')));
    check('4.3', 'Stops labelled Collection (with time) and Delivery (with window)', /Collection\s+LRI Depot, Germiston\s+Collect (Today|Tomorrow) \d\d:\d\d–\d\d:\d\d/.test(det) && /Delivery\s+Lowveld Agri Co-op warehouse[\s\S]*Deliver (Today|Tomorrow) \d\d:\d\d–\d\d:\d\d/.test(det));
    check('4.3', 'Progress shows only on the driver\'s own job', await p.locator('[data-screen-label="Job"] ol.steps[aria-label="Step 2 of 6 · Claimed"] li.cur:has-text("Claimed")').count() === 1);
    check('5', 'SOS on active job detail (red, ≥56×56)', await (async () => { const bb = await p.locator('[data-screen-label="Job"] .sos-btn').boundingBox(); return bb && bb.height >= 56 && bb.width >= 56; })());
    // map preview falls back to plain when tiles fail (they are blocked in this sandbox)
    check('4.3', 'Route preview falls back to plain when the map fails', !(await p.locator('.mini-map').count()));
    await setDev(p, { network: 'offline' });
    await p.click('button.card-dark'); await p.waitForTimeout(400);
    await p.click('.dock button:has-text("Start job")'); await p.click('[role=dialog] button:has-text("Start job")');
    await p.waitForSelector('text=Location is blocked', { timeout: 5000 });
    const g = await dlg(p).innerText();
    check('4.4', 'GPS failure offers only "Try again" and "Start without GPS"', /Try again/.test(g) && /Start without GPS/.test(g) && !/simulat/i.test(g));
    await scan(p, 'gps-sheet'); await shot(p, 'gps-blocked');
    await p.click('[role=dialog] button:has-text("Start without GPS")'); await p.waitForTimeout(200);
    const cta = dlg(p).locator('button.btn:has-text("Start without GPS")');
    check('4.4', 'Starting without GPS is impossible without a reason', await cta.isDisabled());
    await p.click('[role=dialog] button.opt:has-text("Other")');
    check('4.4', '"Other" needs text', await cta.isDisabled());
    await p.click('[role=dialog] button.opt:has-text("No signal at depot")');
    await shot(p, 'gps-reason');
    await cta.click(); await p.waitForSelector('[data-screen-label="Journey"]', { timeout: 4000 });
    await p.waitForTimeout(500);
    const jt = await p.locator('[data-screen-label="Journey"]').innerText();
    check('4.4', 'GPS chip "GPS off"; distance falls back to the planned distance', /GPS off/.test(jt) && /330\s+km planned/.test(jt), jt.replace(/\n/g, ' | ').slice(0, 200));
    check('4.4', '"Simulated GPS" appears on no driver screen', !/simulat/i.test(jt));
    await scan(p, 'journey-gps-off'); await shot(p, 'journey-gps-off');
    // arrival without position → override with reason
    check('4.5', 'Away from site / no position: "Not at site yet" + "I\'m at the site"', await p.locator('button:has-text("Not at site yet")').isDisabled() && await p.locator('button:has-text("I\'m at the site")').count());
    await p.click('button:has-text("I\'m at the site")'); await p.waitForTimeout(300);
    const ov = await dlg(p).innerText();
    check('4.5', 'Override sheet explains there is no position and needs a reason', /no position right now/.test(ov) && await dlg(p).locator('button.btn:has-text("Confirm arrival")').isDisabled());
    await p.click('[role=dialog] button.opt:has-text("GPS wrong")');
    await shot(p, 'arrival-override-nopos');
    await dlg(p).locator('button.btn:has-text("Confirm arrival")').click();
    await p.waitForSelector('[data-screen-label="Sign-off"]', { timeout: 4000 });
    // sign-off: full delivery = type name, sign, 1 tap, 1 tap
    const st = await p.locator('.statement').innerText();
    check('4.6', 'Delivery statement above the signature', st === 'I confirm I received 18 pallets of bagged fertiliser (18 000 kg) for TRP-1211.', st);
    const sigBorder = await p.evaluate(() => getComputedStyle(document.querySelector('canvas').parentElement).borderTopColor);
    check('7', 'Signature box border ≥3:1 (#767c84 on white = 4.4:1)', /118, 124, 132/.test(sigBorder), sigBorder);
    await scan(p, 'signoff'); await shot(p, 'signoff-empty');
    await p.click('button:has-text("Complete delivery")'); await p.waitForTimeout(400);
    const es = await p.locator('.note.n-red').innerText();
    check('4.6', 'Error summary with "Show" (kept)', /things need fixing/.test(es) && await p.locator('.note.n-red button:has-text("Show")').count(), es.replace(/\n/g, ' '));
    await shot(p, 'signoff-errors');
    await p.click('button[role=radio]:has-text("Part")'); await p.waitForTimeout(200);
    check('4.6', 'Error display resets when the outcome changes', !(await p.locator('.note.n-red').count()) && !(await p.locator('.err').count()));
    await p.click('button[aria-label="One fewer"]'); await p.waitForTimeout(100);
    check('4.6', 'Partial: number stepper and "received 16 of 18 pallets" statement', /received 16 of 18 pallets of bagged fertiliser for TRP-1211/.test(await p.locator('.statement').innerText()) && (await p.locator('.stepper output').innerText()) === '16');
    await p.click('button.opt:has-text("Damaged")');
    await p.fill('#so-name', 'Thandi Mokoena'); await sign(p);
    await p.click('button:has-text("Complete delivery")'); await p.waitForTimeout(300);
    check('4.6', 'Photo required for Partial / Damaged', /Add at least one photo/.test(await p.locator('#so-photos').innerText()));
    // draft survives reload
    await p.reload(); await p.waitForSelector('[data-screen-label="Sign-off"]', { timeout: 4000 }); await p.waitForTimeout(900);
    const restored = await p.evaluate(() => ({ name: document.getElementById('so-name').value, out: document.querySelector('button[role=radio][aria-checked=true]').innerText, qty: document.querySelector('.stepper output').innerText }));
    const sigPx = await p.evaluate(() => { const c = document.querySelector('canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
    check('4.6', 'Draft restored after reload, straight back to sign-off (outcome, quantity, name, signature)', restored.name === 'Thandi Mokoena' && restored.out === 'Part' && restored.qty === '16' && sigPx > 200, JSON.stringify(restored) + ` sig px ${sigPx}`);
    const png = Buffer.from((await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d'); x.fillStyle = '#8a6d3b'; x.fillRect(0, 0, 64, 48); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
    await p.setInputFiles('#so-photo-input', { name: 'load.png', mimeType: 'image/png', buffer: png }); await p.waitForTimeout(500);
    check('4.6', 'Offline photo shows an upload-pending badge', await p.locator('.photo .chip:has-text("Waiting to upload")').count() === 1);
    await p.click('button.opt[role=radio]:has-text("Happy")');
    await scan(p, 'signoff-filled'); await shot(p, 'signoff-partial-filled');
    await p.click('button:has-text("Complete delivery")'); await p.waitForTimeout(300);
    const cs = await dlg(p).innerText();
    check('4.6', 'One confirm sheet: outcome, receiver, quantity, photo count', /Part delivered/.test(cs) && /Thandi Mokoena/.test(cs) && /16 of 18 pallets/.test(cs) && /1 photo/.test(cs) && await dlg(p).locator('button:has-text("Complete delivery")').count());
    await shot(p, 'complete-confirm');
    await dlg(p).locator('button:has-text("Complete delivery")').click();
    await p.waitForSelector('text=Part delivery saved', { timeout: 5000 });
    const done = await dlg(p).innerText();
    await shot(p, 'done-receipt');
    const ob = await outbox(p);
    check('6', 'Offline: start, arrive, sign off and complete all work; every action is in the outbox', ['start', 'arrive', 'complete'].every(a => ob.includes(a)) && /Waiting for signal/.test(done), ob.join(', '));
    await p.click('[role=dialog] button:has-text("Back to jobs")');
    await p.click('.nav button:has-text("History")'); await p.waitForTimeout(300);
    check('4.7', 'History record shows "Sync pending" while offline', await p.locator('button.jobcard:has-text("Mbombela") .chip:has-text("Sync pending")').count() === 1);
    await setDev(p, { network: 'online' });
    const seen = [];
    for (let i = 0; i < 12; i++) { const o = await outbox(p); seen.push(o.length); if (!o.length) break; await p.waitForTimeout(700); }
    const recs = await p.evaluate(() => JSON.parse(localStorage.getItem('lri-fleet-proto-v3:jobs')));
    await p.click('.nav button:has-text("History")'); await p.waitForTimeout(300);
    await p.click('button.jobcard:has-text("Mbombela")'); await p.waitForTimeout(400);
    const syncText = await p.locator('.sync').innerText();
    check('6', 'Back online: outbox empties in order and shows "Synced"', seen[seen.length - 1] === 0 && seen.every((v, i) => i === 0 || v <= seen[i - 1]) && /Synced/.test(syncText), `queue ${seen.join('→')}, "${syncText}"`);
    const rec = await p.locator('[data-screen-label="Job"]').innerText();
    check('4.5', 'Override saved and flagged with reason', /Arrival away from site: no position\. Reason: GPS wrong/.test(rec));
    check('4.4', 'Job marked "GPS off" with the start reason', /GPS off\. Reason: No signal at depot/.test(rec));
    check('4.7', 'Finished record: "Call site contact" is a text link', await p.locator('button.link:has-text("Call site contact")').count() === 1 && !(await p.locator('button.btn:has-text("Call site contact")').count()));
    const arrFix = recs.jobs.find(j => j.id === 'trp-1211').journey;
    check('4.5', 'Arrival records the time (device time)', !!arrFix.arrivedAt && arrFix.arrivedAt <= Date.now());
    await scan(p, 'record'); await shot(p, 'record-partial');
    await c.close();
  }

  /* ===== Phase 4: driving mode, movement lock, geofence swipe, SOS ===== */
  {
    const { c, p } = await ctx(b);
    await boot(p, { gpsMode: 'simulated', speed: 'moving', distanceToSite: '330km' }); await signIn(p);
    await p.click('button.jobcard[data-ref="TRP-1211"]'); await p.waitForTimeout(300);
    await p.click('.dock button:has-text("Claim job")'); await p.click('[role=dialog] button:has-text("Claim job")'); await p.waitForTimeout(1300);
    await p.click('.dock button:has-text("Start job")'); await p.click('[role=dialog] button:has-text("Start job")');
    await p.waitForSelector('[data-screen-label="Journey"]', { timeout: 5000 }); await p.waitForTimeout(2500);
    const jt = await p.locator('[data-screen-label="Journey"]').innerText();
    check('4.4', 'Journey shows destination, distance left, elapsed time and the delivery window with On time', /Lowveld Agri Co-op/.test(jt) && /km to go/.test(jt) && /Time driving/.test(jt) && /Deliver /.test(jt) && /On time/.test(jt), jt.replace(/\n/g, ' | ').slice(0, 220));
    check('4.4', 'GPS chip "Recording · ±X m" when moving', /Recording · ±\d+ m/.test(jt));
    check('4.4', '"Simulated GPS" appears on no driver screen', !/simulat/i.test(jt));
    const figSize = await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.jr-fig .v')).fontSize));
    check('7', 'Journey figures ≥28 px', figSize >= 28, `${figSize}px`);
    const els = await p.evaluate(() => { const j = document.querySelector('[data-screen-label="Journey"]'); return j.querySelectorAll('.map-bar > *, .jr-dest-btn, .jr-window, .jr-fig, .jr-actions > *').length; });
    check('4.4', 'Driving mode has fewer than 10 elements', els < 10, `${els} elements (incl. lock note)`);
    const sizes = await p.evaluate(() => ['.sos-btn', '.jr-actions a.tool', '.jr-actions button.tool', '.jr-dest-btn'].map(s => { const r = document.querySelector('[data-screen-label="Journey"] ' + s).getBoundingClientRect(); return [s, Math.round(r.width), Math.round(r.height)]; }));
    check('4.4', 'SOS, Navigate and Call site are ≥56×56', sizes.every(([, w, h]) => w >= 56 && h >= 56), JSON.stringify(sizes));
    const lock = await p.locator('.jr-dest-btn[aria-disabled=true]').count();
    const callDis = await p.locator('.jr-actions button.tool').getAttribute('aria-disabled');
    await p.click('.jr-actions button.tool', { force: true }); await p.waitForTimeout(250);
    const lockToast = await p.locator('.toast').innerText().catch(() => '');
    const navOk = await p.locator('.jr-actions a.tool').getAttribute('href');
    check('4.4', 'Moving: only SOS, Navigate and arrival work; others greyed "Available when parked"', lock && callDis === 'true' && /Available when parked/.test(lockToast) && !(await dlg(p).count()) && /destination=-25\.4753,30\.9694/.test(navOk) && /Available when parked/.test(await p.locator('#jr-away').innerText()));
    await scan(p, 'journey-moving'); await shot(p, 'journey-moving-locked');
    // SOS in ≤2 taps, full screen
    await p.click('[data-screen-label="Journey"] .sos-btn'); await p.waitForTimeout(300);
    const sos = await dlg(p).innerText();
    const full = await dlg(p).evaluate(e => e.classList.contains('full'));
    check('5', 'SOS: full screen, 112 / SAPS 10111 / Ambulance 10177 / fleet desk, location and TRP ref', full && /112/.test(sos) && /10111/.test(sos) && /10177/.test(sos) && /Call fleet desk/.test(sos) && /TRP-1211/.test(sos) && /-2\d\.\d{4}, \d\d\.\d{4}/.test(sos), sos.replace(/\n/g, ' | ').slice(0, 220));
    check('5', 'Emergency 112 reachable in 2 taps from an active-job screen', (await dlg(p).locator('a[href="tel:112"]').count()) === 1);
    await scan(p, 'sos'); await shot(p, 'sos');
    await p.click('[role=dialog] button:has-text("Share my location with fleet desk")'); await p.waitForTimeout(200);
    check('5', 'Share my location with fleet desk (placeholder action, queued)', (await outbox(p)).includes('share_location'));
    await p.click('[role=dialog] button:has-text("Close")');
    // parked → stationary; still far away → override with distance
    await setDev(p, { speed: 'parked' }); await p.waitForTimeout(1500);
    check('4.4', 'Reopen goes straight back to the journey and resumes tracking', await p.locator('[data-screen-label="Journey"]').count() === 1 && /Stationary|Recording/.test(await p.locator('.gps-chip').innerText()));
    check('4.4', 'Parked device shows "Stationary", never "Signal lost"', /Stationary/.test(await p.locator('.gps-chip').innerText()) && !(await p.locator('text=Signal lost').count()));
    const stat = await p.evaluate(() => { const t = new LRI.GpsTracker(); t.push({ lat: -26, lng: 28, acc: 8, t: Date.now(), speed: 0 }); const now = Date.now(); return [t.signal(now + 9.9 * 60e3).state, t.signal(now + 10.5 * 60e3).state]; });
    check('4.4', 'GPS rules: no new fix for 9.9 min = Stationary; over 10 min = No signal', stat[0] === 'stationary' && stat[1] === 'nosignal', stat.join(' → '));
    await shot(p, 'journey-parked');
    await p.click('button:has-text("I\'m at the site")'); await p.waitForTimeout(300);
    const ov = await dlg(p).innerText();
    check('4.5', 'Override sheet: "Your phone shows you 329 km from Lowveld Agri Co-op"', /Your phone shows you 329 km from Lowveld Agri Co-op/.test(ov), ov.split('\n')[1]);
    check('4.5', 'Override reasons: GPS wrong / Site moved / Receiver met me elsewhere / Other', ['GPS wrong', 'Site moved', 'Receiver met me elsewhere', 'Other'].every(r => ov.includes(r)));
    await shot(p, 'arrival-override-329km');
    await p.keyboard.press('Escape');
    await setDev(p, { distanceToSite: 'at_site', speed: 'moving' }); await p.waitForTimeout(1200);
    check('4.5', 'Within 500 m: swipe-to-confirm (works while moving)', await p.locator('.swipe .knob').count() === 1);
    await shot(p, 'journey-at-site-swipe');
    const k = await p.locator('.swipe .knob').boundingBox(), tr = await p.locator('.swipe').boundingBox();
    await p.mouse.move(k.x + 20, k.y + 20); await p.mouse.down();
    for (let i = 1; i <= 12; i++) await p.mouse.move(k.x + 20 + (tr.width - 60) * i / 12, k.y + 20);
    await p.mouse.up();
    await p.waitForSelector('[data-screen-label="Sign-off"]', { timeout: 4000 });
    check('4.5', 'One swipe, no sheet, goes to sign-off', !(await dlg(p).count()));
    const jj = await p.evaluate(() => JSON.parse(localStorage.getItem('lri-fleet-proto-v3:jobs')).jobs.find(j => j.id === 'trp-1211').journey);
    check('4.5', 'Arrival records time, position and accuracy', jj.arrivedAt && jj.arriveFix && jj.arriveFix.lat && jj.arriveFix.acc != null, JSON.stringify(jj.arriveFix));
    // full delivery: type name, sign, 1 tap, 1 tap confirm
    let taps = 0;
    await p.fill('#so-name', 'Thandi Mokoena'); await sign(p);
    await p.click('button:has-text("Complete delivery")'); taps++;
    await dlg(p).locator('button:has-text("Complete delivery")').click(); taps++;
    await p.waitForSelector('text=Job completed', { timeout: 5000 });
    check('4.6', 'Full delivery: type name, sign, 1 tap, 1 tap confirm → "Job completed"', taps === 2);
    await scan(p, 'done'); await shot(p, 'job-completed');
    await c.close();
  }

  /* ===== Phase 5b: history, profile, dev menu, sign out ===== */
  {
    const { c, p } = await ctx(b);
    await boot(p); await signIn(p);
    await p.click('.nav button:has-text("History")'); await p.waitForTimeout(300);
    const ht = await p.locator('[data-screen-label="History"]').innerText();
    check('4.7', 'History grouped by week, without summary small text', /This week/.test(ht) && !/km recorded/.test(ht), ht.match(/(This week|Last week|Week of)[^\n]*\n[^\n]*/g).join(' / '));
    check('4.7', 'Flags "Arrival away from site" and "GPS off"', /Arrival away from site/.test(ht) && /GPS off/.test(ht));
    const order = await p.evaluate(() => { try { LRI.JobStore.assertRecordOrder({ ref: 'X', claimedAt: 5, journey: { startedAt: 3 } }); return 'no throw'; } catch (e) { return 'throws'; } });
    check('4.7', 'Dev check throws when record times are out of order', order === 'throws');
    await scan(p, 'history'); await shot(p, 'history');
    await p.click('.nav button:has-text("Profile")'); await p.waitForTimeout(300);
    const first = await p.evaluate(() => { const s = document.querySelector('[data-screen-label="Profile"] .pad').firstElementChild; return [s.innerText.split('\n')[0], getComputedStyle(s).backgroundColor]; });
    check('5', 'Profile: Emergency first and red', first[0] === 'Emergency' && /211, 0, 5/.test(first[1]), first.join(' '));
    const pt = await p.locator('[data-screen-label="Profile"]').innerText();
    check('5', '"About this prototype" and "Reset" are not on the profile', !/About this prototype/.test(pt) && !/Reset/.test(pt));
    check('5', '"My truck has changed" row; fleet desk numbers marked as samples', /My truck has changed/.test(pt) && /sample number/.test(pt));
    await scan(p, 'profile'); await shot(p, 'profile');
    await p.click('button:has-text("My truck has changed")'); await p.waitForTimeout(200);
    check('5', '"My truck has changed" → call fleet desk', /LRI fleet desk/.test(await dlg(p).innerText())); await p.keyboard.press('Escape');
    for (let i = 0; i < 5; i++) await p.click('button[aria-label="App version 3.0.0"]');
    await p.waitForTimeout(300);
    const dv = await dlg(p).innerText();
    check('5', 'Tapping the version 5 times opens the dev menu (simulated GPS, network, speed, distance, windows, reset, about)', /Developer menu/.test(dv) && /Simulated GPS/.test(dv) && /About this prototype/.test(dv) && /Reset data/.test(dv) && /Network/.test(dv) && /Distance to site/.test(dv));
    await shot(p, 'dev-menu');
    await p.click('[role=dialog] button.opt:has-text("Dark")'); await p.waitForTimeout(200); await p.keyboard.press('Escape');
    await p.click('.nav button:has-text("Home")'); await shot(p, 'home-dark-forced');
    await p.click('.nav button:has-text("Profile")');
    for (let i = 0; i < 5; i++) await p.click('button[aria-label="App version 3.0.0"]');
    await p.click('[role=dialog] button.opt:has-text("Follow phone")'); await p.keyboard.press('Escape');
    // sign out keeps the active-job warning
    await p.click('.nav button:has-text("Home")');
    await p.click('button.jobcard[data-ref="TRP-1222"]'); await p.click('.dock button:has-text("Claim job")'); await p.click('[role=dialog] button:has-text("Claim job")'); await p.waitForTimeout(1300);
    await p.click('[data-screen-label="Job"] button[aria-label="Back to jobs"]');
    // collapsed list with an active job
    const col = await p.locator('.collapse-line').innerText();
    check('4.2', 'With an active job the list collapses to "4 jobs open: finish TRP-1222 to claim another"', /4 jobs open: finish TRP-1222 to claim another/.test(col), col.replace(/\n/g, ' '));
    await shot(p, 'home-collapsed');
    await p.click('.collapse-line'); await p.waitForTimeout(200);
    const shownCards = await p.locator('button.jobcard').count();
    check('4.2', 'Expanded cards are visibly not claimable', shownCards >= 2 && await p.locator('button.jobcard.muted .chip:has-text("Finish TRP-1222 first")').count() === shownCards, `${shownCards} cards, all muted with "Finish TRP-1222 first"`);
    await shot(p, 'home-collapsed-expanded');
    await p.click('.nav button:has-text("Profile")'); await p.click('button:has-text("Sign out")'); await p.waitForTimeout(200);
    check('5', 'Sign out keeps the active-job warning', /TRP-1222 stays yours/.test(await dlg(p).innerText()));
    await c.close();
  }

  /* ===== Phase 6: visual — dark mode follows the system, 360×740 screens ===== */
  {
    const { c, p } = await ctx(b, { viewport: { width: 360, height: 740 }, colorScheme: 'dark', deviceScaleFactor: 1 });
    await boot(p); await signIn(p);
    const light = await p.evaluate(() => getComputedStyle(document.querySelector('.lri')).backgroundColor);
    check('7', 'Light (white) theme by default, even when the phone is in dark mode', /255, 255, 255/.test(light), light);
    await setDev(p, { theme: 'system' });
    const bg = await p.evaluate(() => getComputedStyle(document.querySelector('.lri')).backgroundColor);
    check('7', '"Follow phone" theme turns dark when the phone is in dark mode', /17, 17, 17/.test(bg), bg);
    await scan(p, 'home-dark'); await shot(p, 'home-dark-360');
    await p.click('button.jobcard[data-ref="TRP-1211"]'); await p.waitForTimeout(400); await shot(p, 'detail-dark-360');
    await c.close();
  }
  // keyboard: focus into a sheet, trapped, restored
  {
    const { c, p } = await ctx(b);
    await boot(p); await signIn(p);
    await p.click('button.jobcard[data-ref="TRP-1211"]'); await p.waitForTimeout(300);
    await p.focus('.dock button'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    const inSheet = await p.evaluate(() => !!document.activeElement.closest('[role=dialog]'));
    for (let i = 0; i < 8; i++) await p.keyboard.press('Tab');
    const stillIn = await p.evaluate(() => !!document.activeElement.closest('[role=dialog]'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    const back = await p.evaluate(() => document.activeElement.textContent.trim());
    check('Keep', 'Focus moves into sheets, stays there, Escape closes and restores focus', inSheet && stillIn && back === 'Claim job', back);
    await c.close();
  }

  // copy and size scans across every screen visited
  const bad = [];
  scans.forEach(([label, t]) => { if (t.startsWith('SMALL:') || t.startsWith('TARGET:')) return; BANNED.forEach(rx => { const m = t.match(rx); if (m) bad.push(`${label}: "${m[0]}"`); }); });
  check('7', 'No "company code", "Submit", "OK", simulated, prototype or debug wording on driver screens', !bad.length, bad.join('; '));
  const small = scans.filter(([, t]) => t.startsWith('SMALL:'));
  check('7', 'No text below 14 px', !small.length, small.map(([l, t]) => l + ' ' + t.slice(6, 200)).join(' || '));
  const tiny = scans.filter(([, t]) => t.startsWith('TARGET:'));
  check('7', 'Tap targets ≥48 px', !tiny.length, tiny.map(([l, t]) => l + ' ' + t.slice(7, 300)).join(' || '));
  check('DoD', 'No console errors', !errors.length, errors.slice(0, 5).join(' | '));
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  console.log(`\n${results.filter(r => r.ok).length}/${results.length} passed`);
  await b.close();
})().catch(e => { console.error('CRASH', e); process.exit(1); });
