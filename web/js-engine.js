// 浏览器端《金瓶梅》状态机解释器：逐条镜像 Rust src/rules.rs、src/state.rs 与 src/rehearsal.rs。
// 在页面加载时执行，支持离线 file:// 无后端自由拼装指令试演；正确性由 tests/verify-js-engine.mjs 与 Rust 逐字节对照。
const JpmEngine = (() => {
  const DEATHS = new Set(['病故', '夭亡', '毒死', '自缢', '暴亡', '刑死', '战死']);
  const JPM_PERSONS = new Set(['潘金莲', '李瓶儿', '庞春梅']);

  function isDeath(st) { return DEATHS.has(st); }

  function permits(self, who, next) {
    if (self === next || isDeath(self)) return false;
    if (isDeath(next)) return self !== '未现';
    if (who === '吴月娘' && ['奴婢', '仆役', '小厮', '优娼', '外宅', '侧室'].includes(next)) return false;
    if ((self === '正室' || self === '侧室') && ['奴婢', '仆役', '小厮'].includes(next)) return false;
    return true;
  }

  function rankSuccessor(r) {
    if (r === '副千户') return '正千户';
    return null;
  }

  function initialState() {
    const meta = typeof window !== 'undefined' ? window.JPM_META : globalThis.JPM_META;
    const people = {};
    for (const p of meta.persons) people[p] = '未现';
    people['西门庆'] = '商贾';
    people['吴月娘'] = '正室';
    people['李娇儿'] = '侧室';
    people['孙雪娥'] = '侧室';
    return {
      people,
      wives: { '吴月娘': 1, '李娇儿': 2, '孙雪娥': 4 },
      favor: { '吴月娘': 60, '李娇儿': 40, '孙雪娥': 20 },
      silver: 3000,
      shops: { '生药铺': '傅伙计' },
      rank: null,
      patrons: [],
      steward: '吴月娘',
      threads: [],
      blood: {},
      karma: 0,
      jpm: { jin: '未定', ping: '未定', mei: '未定' },
      dreams: [],
      xiaoge_out: false,
    };
  }

  function cloneState(s) {
    return {
      people: Object.assign({}, s.people),
      wives: Object.assign({}, s.wives),
      favor: Object.assign({}, s.favor),
      silver: s.silver,
      shops: Object.assign({}, s.shops),
      rank: s.rank,
      patrons: s.patrons.slice(),
      steward: s.steward,
      threads: s.threads.slice(),
      blood: Object.fromEntries(Object.entries(s.blood).map(([k, v]) => [k, v.slice()])),
      karma: s.karma,
      jpm: Object.assign({}, s.jpm),
      dreams: s.dreams.slice(),
      xiaoge_out: s.xiaoge_out,
    };
  }

  function toPlainObject(s) {
    const sortStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    const blood = {};
    for (const k of Object.keys(s.blood).sort(sortStr)) {
      blood[k] = s.blood[k].slice().sort(sortStr);
    }
    return {
      people: s.people,
      wives: s.wives,
      favor: s.favor,
      silver: s.silver,
      shops: s.shops,
      rank: s.rank,
      patrons: s.patrons.slice().sort(sortStr),
      steward: s.steward,
      threads: s.threads.slice().sort(sortStr),
      blood,
      karma: s.karma,
      jpm: s.jpm,
      dreams: s.dreams.slice().sort(sortStr),
      xiaoge_out: s.xiaoge_out,
    };
  }

  function headline(s) {
    return `现银${s.silver}两 · 官阶${s.rank || '白身'} · 六房${Object.keys(s.wives).length}人 · 未了伏笔${s.threads.length} · 孽业${s.karma}`;
  }

  function markDead(s, who, death) {
    s.people[who] = death;
    delete s.wives[who];
    if (who === '孝哥儿' && death === '出家') s.xiaoge_out = true;
  }

  function aliveOnStage(s, who) {
    const st = s.people[who];
    return st !== '未现' && !isDeath(st);
  }

  // args 顺序与 Rust Event 变体一致，返回 null 表示成功，返回字符串表示拒绝原因（不写入状态）。
  function act(s, op, args) {
    const a0 = args[0], a1 = args[1], a2 = args[2];
    switch (op) {
      case '转身': {
        const who = a0, old = a1, nw = a2;
        const cur = s.people[who];
        if (cur !== old) return `${who}当前为「${cur}」，不能按「${old}」转身`;
        if (!permits(old, who, nw)) return `${who}不能从「${old}」转为「${nw}」`;
        s.people[who] = nw;
        if (isDeath(nw)) delete s.wives[who];
        if (who === '孝哥儿' && nw === '出家') s.xiaoge_out = true;
        return null;
      }
      case '入门': {
        const who = a0, slot = Number(a1);
        if (!(slot >= 1 && slot <= 6)) return `第${slot}房越出 1..=6 房次`;
        if (Object.prototype.hasOwnProperty.call(s.wives, who)) return `${who}已在六房册中，不能重复入门`;
        if (Object.values(s.wives).some(v => v === slot)) return `第${slot}房已有其主，不能同时安插${who}`;
        const st = s.people[who];
        if (st === '未现' || isDeath(st)) return `${who}未出场或已故（当前「${st}」），不能入门`;
        s.wives[who] = slot;
        s.people[who] = slot === 1 ? '正室' : '侧室';
        return null;
      }
      case '出门': {
        const who = a0, reason = a1;
        if (!String(reason).trim()) return '出门须写明去向缘由';
        if (!Object.prototype.hasOwnProperty.call(s.wives, who)) return `${who}不在六房册内，无从出门`;
        delete s.wives[who];
        delete s.favor[who];
        return null;
      }
      case '掌家': {
        const who = a0;
        if (!aliveOnStage(s, who)) return `${who}未出场或已故，不能掌家`;
        if (!Object.prototype.hasOwnProperty.call(s.wives, who)) return `${who}不在六房册内，不能执掌内宅账钥`;
        s.steward = who;
        return null;
      }
      case '宠爱': {
        const who = a0, delta = Number(a1);
        if (!aliveOnStage(s, who)) return `${who}未出场或已故，不能增减宠爱`;
        if (delta === 0) return '宠爱增减不能为 0';
        const next = Math.min(100, Math.max(0, (s.favor[who] ?? 50) + delta));
        s.favor[who] = next;
        return null;
      }
      case '定签': {
        const who = a0, label = a1;
        if (!JPM_PERSONS.has(who)) return `「金瓶梅」签簿只记潘金莲、李瓶儿、庞春梅三人，不记${who}`;
        if (!String(label).trim()) return '命数签判词不能写空';
        if (who === '潘金莲') s.jpm.jin = label;
        else if (who === '李瓶儿') s.jpm.ping = label;
        else s.jpm.mei = label;
        return null;
      }
      case '进银': {
        const reason = a0, amount = Number(a1);
        if (!String(reason).trim()) return '进项须写明事由';
        if (amount <= 0) return `进项银两须为正数，实报${amount}`;
        s.silver += amount;
        return null;
      }
      case '使银': {
        const reason = a0, amount = Number(a1);
        if (!String(reason).trim()) return '支用须写明事由';
        if (amount <= 0) return `支用银两须为正数，实报${amount}`;
        if (s.silver < amount) return `柜上现银仅${s.silver}两，支不起「${reason}」所需的${amount}两`;
        s.silver -= amount;
        return null;
      }
      case '开铺': {
        const shop = a0, keeper = a1, cost = Number(a2);
        if (!String(keeper).trim()) return '开铺须指定掌柜';
        if (cost <= 0) return `开铺本金须为正数，实报${cost}`;
        if (Object.prototype.hasOwnProperty.call(s.shops, shop)) return `${shop}已在营，不可重复开铺`;
        if (s.silver < cost) return `${shop}本金需${cost}两，柜上现银仅${s.silver}两`;
        s.silver -= cost;
        s.shops[shop] = keeper;
        return null;
      }
      case '闭铺': {
        const shop = a0, refund = Number(a1);
        if (refund <= 0) return `闭铺回款须为正数，实报${refund}`;
        if (!Object.prototype.hasOwnProperty.call(s.shops, shop)) return `${shop}并未在营，无从闭铺`;
        delete s.shops[shop];
        s.silver += refund;
        return null;
      }
      case '靠山': {
        const p = a0;
        if (!aliveOnStage(s, '西门庆')) return `西门庆未在世，不能新结交靠山「${p}」`;
        if (s.patrons.includes(p)) return `靠山「${p}」已在靠山簿上，不可重复结交`;
        s.patrons.push(p);
        return null;
      }
      case '失靠山': {
        const p = a0;
        const idx = s.patrons.indexOf(p);
        if (idx < 0) return `靠山「${p}」本就不在靠山簿上，无从失去`;
        s.patrons.splice(idx, 1);
        return null;
      }
      case '授官': {
        const r = a0;
        if (!aliveOnStage(s, '西门庆')) return '西门庆未在世，不能再授官';
        if (s.patrons.length === 0) return `朝中无靠山，授「${r}」无门`;
        const ok = s.rank === null ? r === '副千户' : rankSuccessor(s.rank) === r;
        if (!ok) {
          const cur = s.rank || '白身';
          return `官阶须由白身授副千户、再升正千户，当前「${cur}」不能直接授「${r}」`;
        }
        s.rank = r;
        return null;
      }
      case '罢官': {
        if (s.rank === null) return '西门庆当前无官阶，无从罢官';
        s.rank = null;
        return null;
      }
      case '害命': {
        const killer = a0, victim = a1, death = a2;
        if (killer === victim) return '不能自害自身充作命案';
        if (!isDeath(death) || death === '自缢') return `害命死法须为病故/夭亡/毒死/暴亡/刑死/战死，不能是「${death}」`;
        if (!aliveOnStage(s, killer)) return `凶手${killer}未出场或已故，不能行凶`;
        if (!aliveOnStage(s, victim)) return `死者${victim}未出场或已故（当前「${s.people[victim]}」），不能再遭害命`;
        markDead(s, victim, death);
        if (!s.blood[victim]) s.blood[victim] = [];
        if (!s.blood[victim].includes(killer)) s.blood[victim].push(killer);
        s.karma += 3;
        return null;
      }
      case '自裁': {
        const who = a0, death = a1;
        if (!(death === '自缢' || death === '暴亡')) return `自裁死法限「自缢」或「暴亡」，不能是「${death}」`;
        if (!aliveOnStage(s, who)) return `${who}未出场或已故，不能再自裁`;
        markDead(s, who, death);
        return null;
      }
      case '超度': {
        const label = a0, amount = Number(a1);
        if (!String(label).trim()) return '法事超度须写明名目';
        if (amount === 0) return '超度消业数须为正数';
        if (amount > s.karma) return `当前孽业仅${s.karma}，不足以承受「${label}」消业${amount}`;
        s.karma -= amount;
        return null;
      }
      case '索命': {
        const ghost = a0, target = a1, death = a2;
        if (!isDeath(s.people[ghost])) return `${ghost}尚在人世，不能作为亡魂索命（当前「${s.people[ghost]}」）`;
        if (!['暴亡', '病故', '毒死'].includes(death)) return `索命死法须为暴亡、病故或毒死，不能是「${death}」`;
        if (!aliveOnStage(s, target)) return `${target}未出场或已故，不能被索命`;
        const owed = s.blood[ghost] ? s.blood[ghost].includes(target) : false;
        if (!owed) return `${ghost}的索命簿上并无${target}之名`;
        s.blood[ghost] = s.blood[ghost].filter(x => x !== target);
        if (s.blood[ghost].length === 0) delete s.blood[ghost];
        markDead(s, target, death);
        s.karma = Math.max(0, s.karma - 2);
        return null;
      }
      case '托梦': {
        const ghost = a0, label = a1;
        if (!isDeath(s.people[ghost])) return `${ghost}未死，不能托梦（当前「${s.people[ghost]}」）`;
        if (!String(label).trim()) return '托梦须写明梦境题签';
        if (s.dreams.includes(label)) return `梦境「${label}」已入册，不可重复托梦`;
        s.dreams.push(label);
        return null;
      }
      case '起因': {
        const name = a0;
        if (!String(name).trim()) return '伏笔名目不能写空';
        if (s.threads.includes(name)) return `伏笔「${name}」尚未了结，不能重复起因`;
        s.threads.push(name);
        return null;
      }
      case '了结': {
        const name = a0, how = a1;
        if (!String(how).trim()) return '了结须写明结果';
        const idx = s.threads.indexOf(name);
        if (idx < 0) return `没有尚未了结的伏笔「${name}」`;
        s.threads.splice(idx, 1);
        return null;
      }
    }
    return `未知指令 ${op}`;
  }

  function finish(s) {
    if (s.threads.length) {
      const open = s.threads.slice().sort();
      return `合卷时仍有未了结的伏笔：${open.join('、')}`;
    }
    const checks = [
      ['武大', '武大须死于卷初'],
      ['西门庆', '西门庆须因贪欲丧命'],
      ['潘金莲', '潘金莲须横死收线'],
      ['李瓶儿', '李瓶儿须病故收线'],
      ['庞春梅', '庞春梅须色痨命终'],
      ['官哥儿', '官哥儿须夭亡以绝嫡嗣'],
    ];
    for (const [who, label] of checks) {
      if (!isDeath(s.people[who])) return `${label}（当前「${s.people[who]}」）`;
    }
    if (!aliveOnStage(s, '吴月娘')) return `吴月娘须留世善后至终（当前「${s.people['吴月娘']}」）`;
    if (!s.xiaoge_out || s.people['孝哥儿'] !== '出家') return '孝哥儿尚未被普静禅师度脱出家，未了「认徒」大愿';
    if (isDeath(s.people[s.steward]) || !(s.steward in s.wives)) return `合卷时内宅掌家人「${s.steward}」缺位或已故`;
    return null;
  }

  function buildIndex(liveData) {
    // liveData.chapters: [{number, part, partChapter, scenes: [{place, events: [{op, args, code}]}]}]
    const sceneEndStates = [];
    const flat = [];
    let st = initialState();
    const stateByChapter = [];
    for (const ch of liveData.chapters) {
      ch.scenes.forEach((sc, si) => {
        sc.events.forEach((ev, ei) => {
          const err = act(st, ev.op, ev.args);
          if (err) throw new Error(`JS 全卷重放在第${ch.number}回第${si + 1}幕第${ei + 1}条失败: ${err}`);
          flat.push({ ch: ch.number, scene: si + 1, step: ei + 1, op: ev.op, args: ev.args, code: ev.code, err: null });
        });
        sceneEndStates.push(cloneState(st));
      });
      stateByChapter.push(cloneState(st));
    }
    const sceneOffsets = [];
    let off = 0;
    for (const ch of liveData.chapters) {
      for (const sc of ch.scenes) {
        sceneOffsets.push({ ch: ch.number, scene: off, count: sc.events.length });
        off += sc.events.length;
      }
    }
    return { liveData, sceneEndStates, sceneOffsets, flat, endState: st, stateByChapter };
  }

  function rehearseFlat(index, flatIdx, replacement) {
    const target = index.flat[flatIdx];
    const ch = index.liveData.chapters[target.ch - 1];
    // find scene's slice start in flat
    let sceneFlatStart = 0;
    let flatPos = 0;
    outer: for (let c = 0; c < index.liveData.chapters.length; c++) {
      const cc = index.liveData.chapters[c];
      for (let s = 0; s < cc.scenes.length; s++) {
        if (cc.number === target.ch && s + 1 === target.scene) {
          sceneFlatStart = flatPos;
          break outer;
        }
        flatPos += cc.scenes[s].events.length;
      }
    }
    const sceneIdx0 = target.scene - 1;
    const baseBefore = target.scene === 1
      ? (target.ch === 1 ? initialState() : cloneState(index.stateByChapter[target.ch - 2]))
      : cloneState(index.sceneEndStates[findSceneGlobal(index, target.ch, sceneIdx0) - 1]);
    const before = cloneState(baseBefore);
    for (let k = 0; k < target.step - 1; k++) {
      const ev = index.flat[sceneFlatStart + k];
      const e = act(before, ev.op, ev.args);
      if (e !== null) return null;
    }
    const after = cloneState(before);
    let localErr = null;
    if (replacement !== null) {
      localErr = act(after, replacement.op, replacement.args);
    }
    if (localErr !== null) {
      return { result: 'reject', followed: 0, why: localErr, stop: '', code: '', whereCh: 0, whereScene: 0, whereStep: 0, before, after };
    }
    let future = cloneState(after);
    let followed = 0;
    let conflict = null;
    outerLoop:
    for (let i = target.ch - 1; i < index.liveData.chapters.length; i++) {
      const cc = index.liveData.chapters[i];
      for (let s = 0; s < cc.scenes.length; s++) {
        const sNo = s + 1;
        if (cc.number === target.ch && sNo < target.scene) continue;
        const from = (cc.number === target.ch && sNo === target.scene) ? target.step : 0;
        const events = cc.scenes[s].events;
        for (let off = from; off < events.length; off++) {
          const ev = events[off];
          const why = act(future, ev.op, ev.args);
          if (why !== null) {
            conflict = { chapter: cc.number, scene: sNo, step: off + 1, code: ev.code, reason: why };
            break outerLoop;
          }
          followed += 1;
        }
      }
    }
    if (conflict) {
      return {
        result: 'conflict', followed,
        why: conflict.reason,
        stop: `第${conflict.chapter}回 · 第${conflict.scene}幕第${conflict.step}条`,
        code: conflict.code,
        whereCh: conflict.chapter, whereScene: conflict.scene, whereStep: conflict.step,
        before, after,
      };
    }
    const finErr = finish(future);
    if (finErr !== null) {
      return { result: 'unfinished', followed, why: finErr, stop: '合卷 finish() 终审', code: '', whereCh: 0, whereScene: 0, whereStep: 0, before, after };
    }
    return { result: 'ok', followed, why: '', stop: '', code: '', whereCh: 0, whereScene: 0, whereStep: 0, before, after };
  }

  function findSceneGlobal(index, chNum, sceneIdx0) {
    let count = 0;
    for (const ch of index.liveData.chapters) {
      if (ch.number === chNum) return count + sceneIdx0;
      count += ch.scenes.length;
    }
    return count;
  }

  // replacement 传 {op, args}；自定义构建器解析字符串时也可调用 parseInstruction
  function parseLiteralTokens(s) {
    // 将中文 DSL 表达式文本解析为 {op, args}：支持 `转身(潘金莲, 未现, 平民)`、`使银("事由", 30)`、`罢官`
    s = s.trim().replace(/,?\s*$/, '');
    const m = s.match(/^([^\s(]+)(?:\((.*)\))?$/s);
    if (!m) throw new Error('无法识别指令格式');
    const op = m[1];
    const rest = m[2];
    if (rest === undefined || rest.trim() === '') return { op, args: [] };
    const args = [];
    let buf = '', inStr = false, esc = false, depth = 0;
    for (const ch of rest) {
      if (inStr) {
        if (esc) { buf += ch; esc = false; }
        else if (ch === '\\') { esc = true; }
        else if (ch === '"') { inStr = false; }
        else buf += ch;
      } else {
        if (ch === '"') { inStr = true; }
        else if (ch === '(') { depth++; buf += ch; }
        else if (ch === ')') { depth--; buf += ch; }
        else if (ch === ',') {
          if (depth === 0) { args.push(coerceArg(buf)); buf = ''; }
          else buf += ch;
        } else buf += ch;
      }
    }
    if (buf.trim() !== '') args.push(coerceArg(buf));
    return { op, args };
  }

  function coerceArg(raw) {
    const t = raw.trim();
    if (/^-?\d+$/.test(t)) return Number(t);
    return t;
  }

  return { isDeath, permits, initialState, cloneState, toPlainObject, headline, act, finish, buildIndex, rehearseFlat, parseLiteralTokens };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = JpmEngine;
