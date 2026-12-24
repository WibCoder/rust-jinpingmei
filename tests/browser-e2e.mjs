const ROOT_DIR = process.cwd().replace(/\\/g, "/");
const VIEWER = "file:///" + ROOT_DIR + "/site/index.html";
const READER = "file:///" + ROOT_DIR + "/site/jinpingmei.html";
const SHOTS = (process.env.JPM_SHOTS_DIR || (ROOT_DIR + "/target/shots")).replace(/\\/g, "/");

const existing = (await listTaskSpaces()).find(s => s.name === "jpm-rust-verify");
const task = existing ? await useTaskSpace("jpm-rust-verify") : await createTaskSpace("jpm-rust-verify");
const page = task.page("p1");
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
await page.cdp("Page.enable");
await page.cdp("Page.addScriptToEvaluateOnNewDocument", {
  source: "window.__errs = []; window.addEventListener('error', e => window.__errs.push(String(e.message))); window.addEventListener('unhandledrejection', e => window.__errs.push('rej:' + e.reason));"
});

const report = { viewer: {}, reader: {} };

// ---------- Viewer checks ----------
await page.goto(VIEWER);
report.viewer.initial = await page.evaluate(() => ({
  title: document.title,
  slines: document.querySelectorAll('#state-struct .sline').length,
  changed: document.querySelectorAll('#state-struct .sline.changed').length,
  evRows: document.querySelectorAll('#ch-events .ev-row').length,
  barCoord: document.getElementById('ch-coord').textContent,
  extHref: document.querySelector('.ext-link').getAttribute('href'),
}));

await page.click('[data-field="wives"]');
report.viewer.wivesDetail = await page.evaluate(() => ({
  hidden: document.getElementById('state-detail').hidden,
  rows: document.querySelectorAll('#state-detail tbody tr').length,
}));

await page.click('#ch-next');
report.viewer.afterNext = await page.evaluate(() => ({ coord: document.getElementById('ch-coord').textContent, title: document.getElementById('ch-title').textContent }));

await page.evaluate(() => {
  const s = document.getElementById('ch-slider');
  s.value = '62';
  s.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.click('[data-field="jpm"]');
report.viewer.ch62 = await page.evaluate(() => ({
  jpmCards: Array.from(document.querySelectorAll('#state-detail .person-card')).map(c => c.innerText.replace(/\s+/g, ' ')),
}));

await page.evaluate(() => {
  const s = document.getElementById('ch-slider');
  s.value = '5'; s.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.evaluate(() => document.querySelector('#ch-events .act-try-btn').click());
report.viewer.inlineTrial = await page.evaluate(() => ({
  hasCard: !!document.querySelector('#ch-events .trial-box .verdict-card'),
  head: document.querySelector('#ch-events .trial-box .v-head')?.innerText || '',
}));
await page.evaluate(() => document.querySelector('#ch-events .trial-box [data-tv="a"]').click());
report.viewer.altTrialHead = await page.evaluate(() => document.querySelector('#ch-events .trial-inner .v-head')?.innerText || '');
await page.screenshot({ path: SHOTS + "/viewer-state.png" });

await page.fill('#global-search', '武大命案');
await page.waitForFunction(() => !document.getElementById('gs-results').hidden && document.querySelectorAll('#gs-results .gs-item').length > 0, undefined, { timeout: 5000 });
report.viewer.searchCount = await page.evaluate(() => document.querySelectorAll('#gs-results .gs-item').length);
await page.fill('#global-search', '');

await page.click('.tab[data-tab="file"]');
await page.evaluate(() => { const f = document.getElementById('fold-toggle'); f.checked = true; f.dispatchEvent(new Event('change', { bubbles: true })); });
report.viewer.fileView = await page.evaluate(() => ({
  crumb: document.getElementById('crumb').textContent,
  lines: document.querySelectorAll('#file-code-inner .cline').length,
  folds: document.querySelectorAll('#file-code-inner .fold-row').length,
  runBtns: document.querySelectorAll('#file-code-inner .run-btn').length,
}));
await page.evaluate(() => {
  const b = document.querySelector('#file-code-inner .run-btn');
  if (b) b.click();
});
report.viewer.runBtnTrial = await page.evaluate(() => ({
  inlineTrialCards: document.querySelectorAll('#file-code-inner .verdict-card').length,
}));
await page.evaluate(() => { const f = document.getElementById('fold-toggle'); f.checked = false; f.dispatchEvent(new Event('change', { bubbles: true })); });
report.viewer.unfoldedFolds = await page.evaluate(() => document.querySelectorAll('#file-code-inner .fold-row').length);
await page.screenshot({ path: SHOTS + "/viewer-file.png" });

await page.click('.tab[data-tab="rule"]');
await page.click('[data-rule-sel="blood"]');
report.viewer.ruleView = await page.evaluate(() => ({
  snips: document.querySelectorAll('#rule-detail .snip-block').length,
  occRows: document.querySelectorAll('#rule-detail .ev-row').length,
}));
await page.screenshot({ path: SHOTS + "/viewer-rule.png" });

report.viewer.errs = await page.evaluate(() => window.__errs);

// ---------- Reader checks ----------
await page.goto(READER);
report.reader.initial = await page.evaluate(() => ({
  title: document.title,
  currentCount: document.querySelectorAll('main article.current').length,
  h1: document.querySelector('article.current h1').textContent,
  traceVisible: getComputedStyle(document.querySelector('article.current .trace')).display !== 'none',
}));

await page.click('#code-only');
report.reader.onlyCodeHidesProse = await page.evaluate(() => getComputedStyle(document.querySelector('article.current .scene > p:not(.scene-state)')).display === 'none');
await page.click('#code-only');

await page.selectOption('#jump', '5');
report.reader.jumpedTo5 = await page.evaluate(() => document.querySelector('article.current').id);

await page.evaluate(() => {
  const b = document.querySelector('#c5-s3-e4 .try');
  b.scrollIntoView({ block: 'center' });
  b.click();
});
await page.waitForSelector('#lab[open]');
report.reader.labOpened = await page.evaluate(() => ({
  head: document.querySelector('#lab .v-head').textContent,
  presets: document.querySelectorAll('#preset-list .preset').length,
}));

await page.evaluate(() => { document.querySelector('#lab .variants button').click(); });
report.reader.labDeleteHead = await page.evaluate(() => document.querySelector('#lab .v-head').textContent);
await page.screenshot({ path: SHOTS + "/reader-lab.png" });
await page.click('#lab .jump');
report.reader.afterJumpConflict = await page.evaluate(() => ({
  labOpen: document.getElementById('lab').open,
  currentArt: document.querySelector('article.current').id,
  hitCount: document.querySelectorAll('.instruction.hit').length,
}));

await page.selectOption('#jump', '79');
await page.evaluate(() => document.querySelector('#c79 .instruction .try').click());
await page.evaluate(() => { document.querySelectorAll('#lab .variants button')[2].click(); });
await page.selectOption('#cb-op', '托梦');
await page.evaluate(() => { document.querySelector('#cb-args [data-cb-idx="0"]').value = '武大'; });
await page.evaluate(() => {
  const el = document.querySelector('#cb-args [data-cb-idx="1"]');
  el.value = '浏览器自由拼装武大托梦';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.click('#cb-run');
report.reader.customFormVerdict = await page.evaluate(() => ({
  head: document.querySelector('#lab .v-head').textContent,
  rev: document.querySelector('#lab .revision ins').textContent,
}));

await page.click('[data-cb-mode="raw"]');
await page.fill('#cb-raw-input', '使银("试演透支银库", 999999)');
await page.click('#cb-run');
report.reader.customRawOverspend = await page.evaluate(() => document.querySelector('#lab .v-head').textContent);

await page.click('[data-close="lab"]');

await page.click('[data-view="life"]');
report.reader.lifeBook = await page.evaluate(() => ({
  open: document.getElementById('shelf').open,
  hasJpm: document.getElementById('life-body').innerText.includes('命数签'),
}));
await page.click('[data-close="shelf"]');

await page.click('[data-view="search"]');
await page.fill('#reader-search', '雪狮子');
await page.waitForFunction(() => document.querySelectorAll('#reader-results .sr-hit').length > 0, undefined, { timeout: 5000 });
report.reader.searchHits = await page.evaluate(() => document.querySelectorAll('#reader-results .sr-hit').length);
await page.click('[data-close="searchbox"]');

await page.selectOption('#jump', '62');
await page.click('#appearance');
await page.click('#options [data-skin="night"]');
await page.click('#options [data-close="options"]');
await page.screenshot({ path: SHOTS + "/reader-night.png" });
await page.click('#appearance');
await page.click('#options [data-skin="day"]');
await page.click('#options [data-close="options"]');
await page.screenshot({ path: SHOTS + "/reader-day.png" });

await page.goto(READER + "?try=c5-s3-e4#c5");
report.reader.deepLinkLab = await page.evaluate(() => document.getElementById('lab').open);
await page.evaluate(() => document.getElementById('lab').close());

report.reader.errs = await page.evaluate(() => window.__errs);
console.log("E2E_REPORT " + JSON.stringify(report, null, 2));
