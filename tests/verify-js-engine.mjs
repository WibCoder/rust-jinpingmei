// 跨语言一致性核验：浏览器 JS 状态机 vs Rust 真机重放与试演基准。
// 运行方式：node tests/verify-js-engine.mjs（先执行过 cargo run --release --bin jpm-export）
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const live = JSON.parse(fs.readFileSync(path.join(root, 'site/jpm-live.json'), 'utf8'));
const trials = JSON.parse(fs.readFileSync(path.join(root, 'site/jpm-trials.json'), 'utf8'));
const golden = JSON.parse(fs.readFileSync(path.join(root, 'target/jpm-golden.json'), 'utf8'));

globalThis.JPM_META = live.meta;
const enginePath = path.join(root, 'web/js-engine.js');
const mod = { exports: {} };
new Function('module', 'window', fs.readFileSync(enginePath, 'utf8'))(mod, undefined);
const E = mod.exports;

assert.ok(E, 'js-engine.js 应导出 JpmEngine');

// 1. 全卷重放：每回末 State 完整字段与 Rust 完全一致
const idx = E.buildIndex(live);
for (const ch of live.chapters) {
  const jsState = E.toPlainObject(idx.stateByChapter[ch.number - 1]);
  const rsState = golden.chapters[String(ch.number)];
  assert.deepStrictEqual(jsState, rsState, `第 ${ch.number} 回末状态与 Rust 不一致`);
}
assert.deepStrictEqual(E.toPlainObject(idx.endState), golden.end, '终局状态与 Rust 不一致');
assert.strictEqual(E.finish(idx.endState), null, '终局 finish() 应通过');
console.log(`[PASS] 全卷 100 回逐章末完整 State（14 字段全量）与 Rust 深度一致`);

// 2. 全部预算试演（删去 + 微调备选）：判定、followed、why、stop、where 与改前/改后 headline 全对账
const idToFlat = {};
let fi = 0;
for (const ch of live.chapters) {
  ch.scenes.forEach((sc, si) => {
    sc.events.forEach((ev, ei) => {
      idToFlat[`c${ch.number}-s${si + 1}-e${ei + 1}`] = fi++;
    });
  });
}
assert.strictEqual(fi, idx.flat.length);

let checked = 0;
const counts = { reject: 0, conflict: 0, unfinished: 0, ok: 0 };
const mismatches = [];

function checkOne(id, which, expected, spec) {
  const r = E.rehearseFlat(idx, idToFlat[id], spec);
  counts[r.result] = (counts[r.result] || 0) + 1;
  const expWhereCh = expected.where ? expected.where[0] : 0;
  const expWhereScene = expected.where ? expected.where[1] : 0;
  const expWhereStep = expected.where ? expected.where[2] : 0;
  const ok =
    r.result === expected.result &&
    r.followed === expected.followed &&
    r.why === expected.why &&
    r.stop === expected.stop &&
    r.whereCh === expWhereCh &&
    r.whereScene === expWhereScene &&
    r.whereStep === expWhereStep &&
    E.headline(r.before) === expected.before &&
    (r.result === 'reject' ? E.headline(r.before) === expected.after : E.headline(r.after) === expected.after);

  // 额外验证：失败的 act 不污染原局面（rehearse 内部已克隆 before，此处抽查 before 与改前 headline 稳定即可）
  if (!ok && mismatches.length < 10) {
    mismatches.push({ id, which, expected, got: { result: r.result, followed: r.followed, stop: r.stop, code: r.code, why: r.why, where: [r.whereCh, r.whereScene, r.whereStep] } });
  }
  checked++;
}

for (const [id, tr] of Object.entries(trials)) {
  checkOne(id, 'd', tr.d, null);
  const altSpec = E.parseLiteralTokens(tr.altCode);
  checkOne(id, 'a', tr.a, { op: altSpec.op, args: altSpec.args });
}

if (mismatches.length) {
  console.error(`发现 ${mismatches.length} 组样例不一致（前 10 组）：`);
  console.error(JSON.stringify(mismatches, null, 2));
  process.exit(1);
}
console.log(`[PASS] ${checked} 组试演（删去 + 参数微调）全部与 Rust 一致：result / followed / stop / where / why / before / after 完全吻合`);
console.log('  结果分布：', JSON.stringify(counts));

// 3. 失败的原子性抽查：对一组已死之人施加宠爱/转身，确认原 state 未被改动
const sample = E.cloneState(idx.stateByChapter[94]);
const beforeJson = JSON.stringify(E.toPlainObject(sample));
E.act(sample, '转身', ['吴月娘', '未现', '平民']);
assert.strictEqual(JSON.stringify(E.toPlainObject(sample)), beforeJson, '失败转身不得写入原状态');
console.log('[PASS] 失败指令原子性抽查通过（错误不写入原局面）');
