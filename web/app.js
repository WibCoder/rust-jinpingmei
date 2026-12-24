(() => {
  const D = JSON.parse(document.getElementById('jpm-code-data').textContent);
  const TRIALS = JSON.parse(document.getElementById('jpm-trials').textContent);
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const CH = new Map(D.chapters.map(c => [c.number, c]));
  const FILE_MAP = new Map(D.files.map(f => [f.path, f]));
  const OP_SET = new Set(D.ops.map(o => o.name));
  const ENUM_SET = new Set([...D.meta.statuses, ...D.meta.shops, ...D.meta.patrons, ...D.meta.ranks]);
  const DEATH_SET = new Set(D.meta.deaths);
  const KEYWORDS = new Set(['pub', 'fn', 'let', 'mut', 'use', 'mod', 'struct', 'enum', 'impl', 'match', 'if', 'else', 'return', 'for', 'in', 'while', 'loop', 'const', 'static', 'type', 'where', 'trait', 'unsafe', 'async', 'move', 'ref', 'break', 'continue', 'macro_rules']);
  const TYPES = new Set(['Person', 'Status', 'Shop', 'Patron', 'Rank', 'Event', 'State', 'Journey', 'JpmFates', 'Scene', 'Chapter', 'SceneRef', 'TraceError', 'Verdict', 'Rehearsal', 'BTreeMap', 'BTreeSet', 'Option', 'Result', 'String', 'Vec', 'Self', 'u8', 'u16', 'u32', 'i32', 'i64', 'usize', 'bool', 'str', 'Frame', 'Record', 'Threads']);
  const LITS = new Set(['Some', 'None', 'Ok', 'Err', 'true', 'false']);

  function hl(src) {
    const re = /(\/\/.*$)|("(?:\\.|[^"\\])*")|(#!\[[^\]]*\])|(\b\d+(?:\.\d+)?\b)|([\u3400-\u9fff]+|[A-Za-z_][A-Za-z0-9_]*)(!?)/g;
    let out = '', last = 0, m;
    while ((m = re.exec(src)) !== null) {
      out += esc(src.slice(last, m.index));
      last = re.lastIndex;
      if (m[1]) out += `<span class="t-com">${esc(m[1])}</span>`;
      else if (m[2]) out += `<span class="t-str">${esc(m[2])}</span>`;
      else if (m[3]) out += `<span class="t-mac">${esc(m[3])}</span>`;
      else if (m[4]) out += `<span class="t-num">${m[4]}</span>`;
      else if (m[5]) {
        const w = m[5], bang = m[6] || '';
        let cls = '';
        if (bang) cls = 't-mac';
        else if (KEYWORDS.has(w)) cls = 't-kw';
        else if (OP_SET.has(w)) cls = 't-ev';
        else if (TYPES.has(w)) cls = 't-ty';
        else if (ENUM_SET.has(w)) cls = 't-enum';
        else if (LITS.has(w)) cls = 't-lit';
        out += (cls ? `<span class="${cls}">${esc(w)}</span>` : esc(w)) + (bang ? `<span class="t-mac">!</span>` : '');
      }
    }
    out += esc(src.slice(last));
    return out;
  }

  const FIELDS = [
    ['people', 'BTreeMap<Person, Status>'],
    ['wives', 'BTreeMap<Person, u8>'],
    ['favor', 'BTreeMap<Person, u8>'],
    ['silver', 'i64'],
    ['shops', 'BTreeMap<Shop, &\'static str>'],
    ['rank', 'Option<Rank>'],
    ['patrons', 'BTreeSet<Patron>'],
    ['steward', 'Person'],
    ['threads', 'Threads'],
    ['blood', 'BTreeMap<Person, BTreeSet<Person>>'],
    ['karma', 'u32'],
    ['jpm', 'JpmFates'],
    ['dreams', 'BTreeSet<&\'static str>'],
    ['xiaoge_out', 'bool'],
  ];
  const FIELD_LABELS = {
    people: '人物身份与生死', wives: '西门六房名序', favor: '宠爱深浅', silver: '柜上现银', shops: '在营铺面与掌柜',
    rank: '西门庆官阶', patrons: '朝中靠山', steward: '内宅掌家人', threads: '未了伏笔', blood: '冤魂索命簿',
    karma: '孽业值', jpm: '「金·瓶·梅」命数签', dreams: '幽梦题签', xiaoge_out: '孝哥儿出家标记',
  };

  const stOf = (s, name) => s.people[name] || '未现';
  const prevStateOf = cn => (cn > 1 ? CH.get(cn - 1).state : D.initial);

  function inlineField(f, s) {
    switch (f) {
      case 'people': {
        const appeared = Object.keys(s.people).length;
        const dead = Object.values(s.people).filter(x => DEATH_SET.has(x)).length;
        return `${appeared}/${D.meta.persons.length} 已现 · ${dead} 故`;
      }
      case 'wives': {
        const arr = Object.entries(s.wives).sort((a, b) => a[1] - b[1]);
        return arr.length ? arr.map(([k, v]) => `${k[0]}${v}`).join(' ') : '空册';
      }
      case 'favor': {
        const arr = Object.entries(s.favor).sort((a, b) => b[1] - a[1]).slice(0, 3);
        return arr.map(([k, v]) => `${k} ${v}`).join(' · ') || '无记录';
      }
      case 'silver': return `${s.silver} 两`;
      case 'shops': {
        const keys = Object.keys(s.shops);
        return `${keys.length} 处在营${keys.length ? '（' + keys.slice(0, 2).join('、') + (keys.length > 2 ? '…' : '') + '）' : ''}`;
      }
      case 'rank': return s.rank ? `Some(${s.rank})` : 'None';
      case 'patrons': return s.patrons.length ? `{${s.patrons.join(', ')}}` : '{}';
      case 'steward': return s.steward;
      case 'threads': return `${s.threads.length} 条未了${s.threads.length ? '：' + s.threads.slice(0, 2).join('、') + (s.threads.length > 2 ? '…' : '') : ''}`;
      case 'blood': return `${Object.keys(s.blood).length} 桩未清索命账`;
      case 'karma': return `孽业 ${s.karma}`;
      case 'jpm': return `金「${s.jpm.jin}」 瓶「${s.jpm.ping}」 梅「${s.jpm.mei}」`;
      case 'dreams': return `幽梦 ${s.dreams.length} 场`;
      case 'xiaoge_out': return s.xiaoge_out ? 'true' : 'false';
    }
    return '';
  }

  let curTab = 'state';
  let curCh = 1;
  let activeField = null;
  let peopleFilter = 'all';
  let filePath = 'src/book/j01.rs';
  let foldProse = localStorage.getItem('jpm-fold-prose') !== '0';
  const expandedFolds = new Set();
  let fileTargetLine = 0;
  let ruleSel = 'enum';
  let occLimit = 120;
  const openEvItems = new Set();
  const trialVariant = {};
  const openCodeTrials = new Set();
  let lastAppliedHash = '';

  const verdictNames = {
    reject: 'Rejected · 当场拒绝',
    conflict: 'Conflict · 后续冲突',
    unfinished: 'Unfinished · 合卷未过',
    ok: 'Consistent · 全部通过',
  };

  function renderTrialInner(id, variant) {
    const t = variant === 'a' ? TRIALS[id].a : TRIALS[id].d;
    const cls = { reject: 'v-reject', conflict: 'v-conflict', unfinished: 'v-unfinished', ok: 'v-ok' }[t.result];
    const chFromId = Number(id.slice(1).split('-')[0]);
    const afterText = t.result === 'reject' ? t.before + '（此步未写入）' : t.after;
    let codeBlock = '';
    if (t.result === 'reject') {
      codeBlock = `<div class="v-why">尝试写入指令：</div><div class="v-code">${hl(TRIALS[id].altCode)}</div>`;
    } else if (t.code) {
      codeBlock = `<div class="v-why">后文首次卡壳的指令：</div><div class="v-code">${hl(t.code)}</div>`;
    }
    const jumpBtns = [];
    if (t.where) {
      jumpBtns.push(`<button type="button" class="tiny-btn act-goto-state" data-ch="${t.where[0]}" data-ev="${chFromId}">跳到第 ${t.where[0]} 回局面</button>`);
      if (t.whereLine) jumpBtns.push(`<button type="button" class="tiny-btn act-goto-file" data-file="${CH.get(t.where[0]).file}" data-line="${t.whereLine}" data-ch="${t.where[0]}">打开冲突源码行 L${t.whereLine}</button>`);
    }
    return `<div class="verdict-card ${cls}">
      <div class="v-head"><span>${verdictNames[t.result]}</span><span class="muted">后又顺利执行 ${t.followed} 条指令</span></div>
      <div class="v-flow"><span>改前</span><code>${esc(t.before)}</code><span>→</span><span>改后</span><code>${esc(afterText)}</code></div>
      ${t.stop ? `<div class="v-stop">止步于：${esc(t.stop)}</div>` : ''}
      ${codeBlock}
      ${t.why ? `<div class="v-why">${esc(t.why)}</div>` : ''}
      <div class="v-jumps">${jumpBtns.join('')}<a class="tiny-btn" href="jinpingmei.html?try=${encodeURIComponent(id)}#c${chFromId}" target="_blank" rel="noopener">在阅读器试演台打开 ↗</a></div>
    </div>`;
  }

  function renderTrialBoxHtml(id, variant) {
    const tr = TRIALS[id];
    const v = variant || 'd';
    return `<div class="trial-box" data-trial-box="${id}">
      <div class="trial-variants">
        <span class="muted">改动方式：</span>
        <button type="button" class="variant-btn${v === 'd' ? ' active' : ''}" data-tv-id="${id}" data-tv="d">删去这步</button>
        <button type="button" class="variant-btn${v === 'a' ? ' active' : ''}" data-tv-id="${id}" data-tv="a">${esc(tr.altCaption)}（${esc(tr.altCode)}）</button>
      </div>
      <div class="trial-inner">${renderTrialInner(id, v)}</div>
    </div>`;
  }

  function renderStruct() {
    const c = CH.get(curCh);
    const s = c.state;
    const chg = new Set(s.changed);
    const lineHtml = (n, typeCode, valHtml, cls, field) =>
      `<div class="sline ${cls || ''}" ${field ? `data-field="${field}"` : ''}><span class="ln">${n}</span><span class="sfield-type">${typeCode}</span><span class="sfield-val">${valHtml || ''}</span></div>`;
    let html = '<div class="state-lines">';
    html += lineHtml(1, hl('#[derive(Clone, Debug, PartialEq, Eq)]'), '');
    html += lineHtml(2, hl('pub struct State {'), '');
    FIELDS.forEach(([f, ty], idx) => {
      const isChg = chg.has(f);
      const cls = `clickable${isChg ? ' changed' : ''}${activeField === f ? ' active-field' : ''}`;
      const badge = isChg ? ' <span class="chg-badge">Δ</span>' : '';
      const right = `${esc(inlineField(f, s))}${badge}`;
      html += lineHtml(idx + 3, hl(`    ${f}: ${ty},`), right, cls, f);
    });
    html += lineHtml(17, hl('}'), '');
    html += '</div>';
    $('#state-struct').innerHTML = html;
    $('#state-snip-loc').textContent = `src/state.rs · 第 ${curCh} 回末局面快照（共 ${Object.keys(s.people).length} 人出场）`;
    renderFieldDetail();
  }

  function renderFieldDetail() {
    const box = $('#state-detail');
    if (!activeField) { box.hidden = true; box.innerHTML = ''; return; }
    const s = CH.get(curCh).state;
    const prev = prevStateOf(curCh);
    const deadPill = st => `<span class="status-pill${DEATH_SET.has(st) ? ' dead' : ''}">${esc(st)}</span>`;
    let body = '', title = FIELD_LABELS[activeField] || activeField, extraHead = '';

    if (activeField === 'people') {
      const filters = [['all', '全部已出场'], ['wives', '六房在册'], ['dead', '已故人物'], ['jpm', '金瓶梅三人']];
      extraHead = `<div class="filter-chips">${filters.map(([k, lab]) => `<button type="button" class="chip-btn${peopleFilter === k ? ' active' : ''}" data-pf="${k}">${lab}</button>`).join('')}</div>`;
      const names = D.meta.persons.filter(name => {
        if (peopleFilter === 'jpm') return ['潘金莲', '李瓶儿', '庞春梅'].includes(name);
        const st = stOf(s, name);
        if (st === '未现') return false;
        if (peopleFilter === 'wives') return Object.prototype.hasOwnProperty.call(s.wives, name);
        if (peopleFilter === 'dead') return DEATH_SET.has(st);
        return true;
      });
      body = `<div class="people-grid">${names.map(name => {
        const st = stOf(s, name);
        const chg = stOf(prev, name) !== st;
        const slot = s.wives[name];
        const fav = s.favor[name];
        return `<div class="person-card${chg ? ' changed' : ''}"><div class="p-top"><span>${esc(name)}</span>${deadPill(st)}</div><div class="p-sub">${slot ? `第 ${slot} 房 · ` : ''}宠爱 ${fav ?? '—'}${chg ? ` · Δ 上章为「${esc(stOf(prev, name))}」` : ''}</div></div>`;
      }).join('')}</div>`;
    } else if (activeField === 'wives') {
      const bySlot = {};
      for (const [who, slot] of Object.entries(s.wives)) bySlot[slot] = who;
      const rows = [];
      for (let slot = 1; slot <= 6; slot++) {
        const who = bySlot[slot];
        if (!who) {
          rows.push(`<tr><td>第 ${slot} 房</td><td class="muted">虚位</td><td>—</td><td>—</td><td>—</td></tr>`);
        } else {
          const chg = prev.wives[who] !== slot || prev.favor[who] !== s.favor[who];
          rows.push(`<tr class="${chg ? 'hl' : ''}"><td>第 ${slot} 房</td><td><b>${esc(who)}</b></td><td>${deadPill(stOf(s, who))}</td><td>${s.favor[who] ?? '—'}</td><td class="muted">${chg ? 'Δ 较上章变动' : '—'}</td></tr>`);
        }
      }
      body = `<table class="tbl"><thead><tr><th>房次</th><th>人物</th><th>当前身份</th><th>宠爱值</th><th>备注</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
    } else if (activeField === 'favor') {
      const arr = Object.entries(s.favor).sort((a, b) => b[1] - a[1]);
      body = `<table class="tbl"><thead><tr><th>人物</th><th>宠爱值</th><th style="width:40%">深浅</th><th>变化</th></tr></thead><tbody>${arr.map(([who, v]) => {
        const pv = prev.favor[who];
        const diff = pv === undefined ? `新记 ${v}` : (pv !== v ? `${pv} → ${v}` : '—');
        return `<tr class="${pv !== v ? 'hl' : ''}"><td>${esc(who)}</td><td>${v}</td><td><div class="favor-bar"><i style="width:${v}%"></i></div></td><td>${esc(diff)}</td></tr>`;
      }).join('')}</tbody></table>`;
    } else if (activeField === 'silver' || activeField === 'shops') {
      const dSilver = s.silver - prev.silver;
      const shopRows = Object.entries(s.shops).sort((a, b) => a[0].localeCompare(b[0], 'zh'));
      body = `<div style="margin-bottom:12px"><div class="muted">柜上现银</div><div class="big-num">${s.silver} 两</div><div class="muted">较上章：${dSilver >= 0 ? '+' : ''}${dSilver} 两</div></div>
        <table class="tbl"><thead><tr><th>铺面</th><th>掌柜/主事</th><th>较上章</th></tr></thead><tbody>${shopRows.map(([sh, kp]) => {
          const chg = prev.shops[sh] !== kp;
          return `<tr class="${chg ? 'hl' : ''}"><td>${esc(sh)}</td><td>${esc(kp)}</td><td>${chg ? (prev.shops[sh] ? `掌柜 ${prev.shops[sh]} → ${kp}` : '新开') : '—'}</td></tr>`;
        }).join('')}</tbody></table>
        ${Object.keys(prev.shops).filter(sh => !(sh in s.shops)).map(sh => `<div class="v-why">Δ 本回闭铺：${esc(sh)}</div>`).join('')}`;
    } else if (activeField === 'rank' || activeField === 'patrons') {
      body = `<div class="people-grid">
        <div class="person-card${prev.rank !== s.rank ? ' changed' : ''}"><div class="p-top"><span>官阶 rank</span></div><div class="p-sub mono">${s.rank ? 'Some(' + s.rank + ')' : 'None'}${prev.rank !== s.rank ? `（上章 ${prev.rank || 'None'}）` : ''}</div></div>
        <div class="person-card"><div class="p-top"><span>靠山 patrons（${s.patrons.length} 座）</span></div><div class="p-sub">${s.patrons.map(p => `<span class="chip">${esc(p)}</span>`).join('') || '暂无'}</div></div>
      </div>`;
    } else if (activeField === 'steward') {
      body = `<div class="person-card${prev.steward !== s.steward ? ' changed' : ''}" style="max-width:320px"><div class="p-top"><span>${esc(s.steward)}</span>${deadPill(stOf(s, s.steward))}</div><div class="p-sub">执掌内宅账钥 · 宠爱 ${s.favor[s.steward] ?? '—'}${prev.steward !== s.steward ? ` · Δ 上章为 ${esc(prev.steward)}` : ''}</div></div>`;
    } else if (activeField === 'threads') {
      const openCards = s.threads.map(name => {
        const cand = D.threads.filter(t => t.name === name && t.startCh <= curCh);
        const t = cand[cand.length - 1];
        return `<div class="thread-card"><b>${esc(name)}</b><div class="t-where">起因于第 ${t ? t.startCh : '?'} 回 · ${t ? esc(t.startPlace) : ''} · 至今已悬 ${t ? curCh - t.startCh : '?'} 回未了</div></div>`;
      }).join('') || '<div class="muted">此刻伏笔簿为空。</div>';
      const closedNow = D.threads.filter(t => t.endCh === curCh);
      const closedHtml = closedNow.length ? `<div class="occ-h">本回了结的伏笔（${closedNow.length}）</div>${closedNow.map(t => `<div class="thread-card"><b>${esc(t.name)}</b><div class="t-where">第 ${t.startCh} 回起因 → 本回了结：${esc(t.endHow || '')}</div></div>`).join('')}` : '';
      body = `<div class="occ-h" style="margin-top:0">当前未了伏笔（${s.threads.length}）</div>${openCards}${closedHtml}`;
    } else if (activeField === 'blood') {
      const rows = Object.entries(s.blood);
      body = rows.length ? `<table class="tbl"><thead><tr><th>亡魂（已殁）</th><th>索命簿上的仇人</th></tr></thead><tbody>${rows.map(([g, ks]) => `<tr><td>${esc(g)}</td><td>${(ks || []).map(k => `<span class="chip">${esc(k)}</span>`).join('')}</td></tr>`).join('')}</tbody></table>` : '<div class="muted">索命簿上暂无可索之账。</div>';
    } else if (activeField === 'karma') {
      body = `<div class="person-card" style="max-width:480px"><div class="p-top"><span>孽业值 karma</span><span class="big-num" style="font-size:20px">${s.karma}</span></div><div class="p-sub">较上章变化：${s.karma - prev.karma >= 0 ? '+' : ''}${s.karma - prev.karma}。每次「害命」加 3，「超度」消减指定数额（不得超过现有孽业），「索命」减 2（最低到 0）。</div></div>`;
    } else if (activeField === 'jpm') {
      const cards = [['金', '潘金莲', 'jin'], ['瓶', '李瓶儿', 'ping'], ['梅', '庞春梅', 'mei']].map(([tag, who, key]) => {
        const val = s.jpm[key], pv = prev.jpm[key];
        return `<div class="person-card${val !== pv ? ' changed' : ''}"><div class="p-top"><span>${tag} · ${who}</span>${deadPill(stOf(s, who))}</div><div class="big-num" style="font-size:18px;margin-top:4px">「${esc(val)}」</div><div class="p-sub">宠爱 ${s.favor[who] ?? '—'}${val !== pv ? ` · Δ 上章「${esc(pv)}」` : ''}</div></div>`;
      }).join('');
      body = `<div class="people-grid">${cards}</div>`;
    } else if (activeField === 'dreams') {
      body = s.dreams.length ? `<div>${s.dreams.map(d => `<span class="chip">${esc(d)}</span>`).join('')}</div>` : '<div class="muted">尚无亡魂托梦入册。</div>';
    } else if (activeField === 'xiaoge_out') {
      body = `<div class="person-card" style="max-width:440px"><div class="p-top"><span>孝哥儿出家 xiaoge_out</span><span class="mono">${s.xiaoge_out}</span></div><div class="p-sub">孝哥儿当前身份：${esc(stOf(s, '孝哥儿'))}。第 100 回执行转身(孝哥儿, …, 出家) 时自动置为 true，是 finish() 终审硬条件。</div></div>`;
    }

    box.innerHTML = `<div class="detail-h"><span>${esc(title)}</span>${extraHead}</div><div class="detail-body">${body}</div>`;
    box.hidden = false;
  }

  function renderChapterEvents() {
    const c = CH.get(curCh);
    const byScene = new Map();
    const summary = { reject: 0, conflict: 0, unfinished: 0, ok: 0 };
    for (const ev of c.events) {
      if (!byScene.has(ev.scene)) byScene.set(ev.scene, []);
      byScene.get(ev.scene).push(ev);
      summary[TRIALS[ev.id].d.result] += 1;
    }
    $('#ch-events-loc').textContent = `${c.file} · 第 ${curCh} 回《${c.title}》 · 本章事件流`;
    $('#ev-summary').textContent = `本章 ${c.events.length} 条 · 删去试演结果：冲突 ${summary.conflict} / 拒绝 ${summary.reject} / 未过 ${summary.unfinished} / 通过 ${summary.ok}`;
    let html = '<div class="events-list">';
    for (const [sn, evs] of byScene) {
      html += `<details class="scene-ev" open><summary><span>幕 ${sn} · ${esc(c.scenes[sn - 1])}</span><span class="s-meta">${evs.length} 条指令</span></summary>`;
      for (const ev of evs) {
        const isOpen = openEvItems.has(ev.id);
        html += `<div class="ev-item${isOpen ? ' open' : ''}" data-ev-item="${ev.id}">
          <div class="ev-row" data-ev-toggle="${ev.id}">
            <span class="ev-coord">${ev.scene}.${ev.step} <span class="muted">L${ev.line}</span></span>
            <span class="ev-code">${hl(ev.code)}</span>
            <span class="ev-actions">
              <button type="button" class="tiny-btn act-try-btn" data-id="${ev.id}">试演</button>
              <button type="button" class="tiny-btn act-jump-src" data-file="${c.file}" data-line="${ev.line}" data-ch="${curCh}">源码</button>
            </span>
          </div>
          ${isOpen ? renderTrialBoxHtml(ev.id, trialVariant[ev.id] || 'd') : ''}
        </div>`;
      }
      html += '</details>';
    }
    html += '</div>';
    $('#ch-events').innerHTML = html;
  }

  function renderBottomBar() {
    const c = CH.get(curCh);
    $('#ch-slider').value = curCh;
    $('#ch-coord').textContent = `${c.part}.${c.bc}`;
    $('#ch-title').textContent = c.title;
    $('#ch-book-title').textContent = `总第${curCh}回 · ${c.part_title}`;
    $$('#book-jumps button').forEach(b => b.classList.toggle('active', Number(b.dataset.part) === c.part));
    $('#bar-chips').innerHTML = `<span>现银 ${c.state.silver} 两</span><span>官阶 ${c.state.rank || '白身'}</span><span>六房 ${Object.keys(c.state.wives).length}</span><span>未了 ${c.state.threads.length}</span>`;
  }

  function setChapter(n, updateHash = false) {
    curCh = Math.min(100, Math.max(1, Number(n) || 1));
    renderBottomBar();
    renderStruct();
    renderChapterEvents();
    if (curTab === 'file') renderFileCode(true);
    if (updateHash) navigateTo(`#state/${curCh}`);
  }

  function switchTab(tab, push = true) {
    curTab = tab;
    $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    $('#view-state').hidden = tab !== 'state';
    $('#view-file').hidden = tab !== 'file';
    $('#view-rule').hidden = tab !== 'rule';
    if (tab === 'file') { renderFileTree(); renderFileCode(true); }
    if (tab === 'rule') { renderRuleNav(); renderRuleDetail(); }
    if (push) navigateTo(tab === 'state' ? `#state/${curCh}` : tab === 'rule' ? `#rule/${ruleSel}` : `#file/${filePath}${fileTargetLine ? ':' + fileTargetLine : ''}`);
  }

  function navigateTo(h) {
    lastAppliedHash = h;
    if (location.hash !== h) location.hash = h;
  }

  function applyHash() {
    const h = location.hash || '#state/1';
    if (h === lastAppliedHash) return;
    lastAppliedHash = h;
    if (h.startsWith('#state/')) {
      const n = Number(h.slice(7)) || 1;
      if (curTab !== 'state') switchTab('state', false);
      setChapter(n, false);
    } else if (h.startsWith('#file/')) {
      const rest = h.slice(6);
      const idx = rest.lastIndexOf(':');
      let p = rest, ln = 0;
      if (idx > rest.indexOf('.rs')) {
        p = rest.slice(0, idx);
        ln = Number(rest.slice(idx + 1)) || 0;
      }
      try { p = decodeURIComponent(p); } catch (e) {}
      filePath = FILE_MAP.has(p) ? p : 'src/book/j01.rs';
      fileTargetLine = ln;
      if (curTab !== 'file') switchTab('file', false);
      else { renderFileTree(); renderFileCode(true); }
    } else if (h.startsWith('#rule/')) {
      ruleSel = decodeURIComponent(h.slice(6)) || 'enum';
      if (curTab !== 'rule') switchTab('rule', false);
      else { renderRuleNav(); renderRuleDetail(); }
    }
  }

  // ---------- 源码视图 ----------
  const fileEvLineMap = new Map();
  const chLineRangeInFile = new Map();
  for (const f of D.files) {
    const map = new Map();
    for (const c of D.chapters) {
      if (c.file !== f.path) continue;
      for (const ev of c.events) map.set(ev.line, ev);
    }
    fileEvLineMap.set(f.path, map);
  }

  function renderFileTree() {
    const filter = ($('#file-filter').value || '').trim().toLowerCase();
    const groups = [['engine', 'src/ 引擎'], ['book', 'src/book/ 十卷百回']];
    let html = '';
    for (const [g, label] of groups) {
      const list = D.files.filter(f => f.group === g && (!filter || f.path.toLowerCase().includes(filter) || f.range.includes(filter)));
      if (!list.length) continue;
      html += `<div class="file-group-h">${esc(label)}</div>`;
      for (const f of list) {
        const name = f.path.split('/').pop();
        html += `<button type="button" class="file-item${f.path === filePath ? ' active' : ''}" data-open-file="${f.path}"><span>${esc(name)}</span><span class="frange">${esc(f.range)}</span></button>`;
      }
    }
    $('#file-tree').innerHTML = html;
  }

  function isProseLine(line) {
    const t = line.trim();
    return t.startsWith('"') && (t.endsWith('",') || t.endsWith('"),') || t.endsWith('")'));
  }

  function renderFileCode(keepScroll = false) {
    const f = FILE_MAP.get(filePath);
    if (!f) return;
    const lines = f.text.split('\n');
    const evMap = fileEvLineMap.get(filePath);
    const curC = CH.get(curCh);
    let curStart = 0, curEnd = -1;
    if (curC.file === filePath) {
      curStart = curC.line;
      const later = D.chapters.filter(c => c.file === filePath && c.line > curC.line);
      curEnd = later.length ? later[0].line - 1 : lines.length;
    }
    $('#crumb').textContent = filePath + (curC.file === filePath ? ` · 当前第 ${curCh} 回（L${curStart}–${curEnd}）` : '');
    $('#line-jump').value = fileTargetLine || '';
    const targetCh = CH.get(curCh);
    $('#file-tip').textContent = targetCh.file === filePath
      ? `当前回：第 ${curCh} 回《${targetCh.title}》已以蓝条标出 · 绿色 ▶ 为该指令试演按钮`
      : `当前所选回为第 ${curCh} 回（在 ${curC.file}） · 绿色 ▶ 为该指令试演按钮`;

    let html = '', targetLineRendered = false;
    for (let i = 0; i < lines.length; i++) {
      const n = i + 1;
      const line = lines[i];
      if (foldProse && isProseLine(line)) {
        let j = i;
        while (j + 1 < lines.length && isProseLine(lines[j + 1])) j++;
        const key = `${filePath}:${n}`;
        const exp = expandedFolds.has(key);
        html += `<div class="cline fold-row" data-fold-key="${esc(key)}"><span class="ln">${n}</span><span class="run-slot"></span><code>// ${exp ? '收起正文' : `折叠 ${j - i + 1} 段正文（点击展开）`}<span class="fold-tag">${esc(lines[i].trim().slice(1, 26))}…</span></code></div>`;
        if (exp) {
          for (let k = i; k <= j; k++) {
            const nn = k + 1;
            html += `<div class="cline${nn >= curStart && nn <= curEnd ? ' cur-ch' : ''}" data-ln="${nn}"><span class="ln">${nn}</span><span class="run-slot"></span><code>${hl(lines[k]) || ' '}</code></div>`;
          }
        }
        i = j;
        continue;
      }
      const ev = evMap.get(n);
      const inCur = n >= curStart && n <= curEnd;
      const isTarget = fileTargetLine === n;
      if (isTarget) targetLineRendered = true;
      html += `<div class="cline${inCur ? ' cur-ch' : ''}${isTarget ? ' line-target' : ''}" data-ln="${n}"${ev ? ` id="line-${ev.id}"` : ''}><span class="ln">${n}</span><span class="run-slot">${ev ? `<button type="button" class="run-btn" data-run-id="${ev.id}" title="试演此指令（删去这步）">▶</button>` : ''}</span><code>${hl(line) || ' '}</code></div>`;
      if (ev && openCodeTrials.has(ev.id)) {
        html += `<div class="cline-inline-trial">${renderTrialBoxHtml(ev.id, trialVariant[ev.id] || 'd')}</div>`;
      }
    }
    const box = $('#file-code');
    const st = box.scrollTop;
    $('#file-code-inner').innerHTML = html;
    if (fileTargetLine) {
      const el = $(`#file-code-inner [data-ln="${fileTargetLine}"]`);
      if (el) el.scrollIntoView({ block: 'center' });
      fileTargetLine = 0;
    } else if (keepScroll) {
      box.scrollTop = st;
    } else if (curC.file === filePath && curStart > 0) {
      const firstEv = curC.events[0];
      const el = firstEv && $(`#line-${firstEv.id}`);
      if (el) el.scrollIntoView({ block: 'center' });
    }
  }

  function openFileAt(path, line, chNum) {
    filePath = path;
    fileTargetLine = line || 0;
    if (chNum) curCh = chNum;
    switchTab('file', false);
    renderBottomBar();
    navigateTo(`#file/${path}${line ? ':' + line : ''}`);
    lastAppliedHash = location.hash;
    renderFileTree();
    renderFileCode(true);
  }

  function renderSrcSearch() {
    const q = ($('#src-search').value || '').trim();
    const box = $('#search-results');
    if (!q) { box.hidden = true; box.innerHTML = ''; $('#file-tree').hidden = false; return; }
    const out = [];
    outer: for (const f of D.files) {
      const ls = f.text.split('\n');
      for (let i = 0; i < ls.length; i++) {
        if (ls[i].includes(q)) {
          out.push(`<button type="button" class="sr-item act-sr-jump" data-file="${f.path}" data-line="${i + 1}"><div class="sr-loc">${esc(f.path)}:${i + 1}</div><div class="sr-line">${esc(ls[i].trim())}</div></button>`);
          if (out.length >= 150) break outer;
        }
      }
    }
    $('#file-tree').hidden = true;
    box.hidden = false;
    box.innerHTML = `<div class="gs-head">源码匹配 ${out.length} 处${out.length >= 150 ? '（仅显示前 150）' : ''}</div>` + (out.join('') || '<div class="gs-head">无匹配</div>');
  }

  // ---------- 规则视图 ----------
  function renderRuleNav() {
    let html = `<button type="button" class="${ruleSel === 'enum' ? 'active' : ''}" data-rule-sel="enum">Event 枚举总览<span class="rn-sub">21 个强校验指令变体</span></button>`;
    for (const m of D.mechanisms) {
      html += `<button type="button" class="${ruleSel === m.id ? 'active' : ''}" data-rule-sel="${m.id}">${esc(m.title)}<span class="rn-sub">${esc(m.subtitle)}</span></button>`;
    }
    $('#rule-nav').innerHTML = html;
  }

  function renderSnip(sn) {
    const ls = sn.code.split('\n');
    const rows = ls.map((l, idx) => `<div class="cline"><span class="ln">${sn.line + idx}</span><span class="run-slot"></span><code>${hl(l) || ' '}</code></div>`).join('');
    return `<div class="snip-block"><div class="snip-h"><span>${esc(sn.file)}:${sn.line}</span><button type="button" class="tiny-btn act-jump-src" data-file="${esc(sn.file)}" data-line="${sn.line}">在源码中打开</button></div><div class="code-scroll"><div class="code-list">${rows}</div></div></div>`;
  }

  function renderOccList(ops, limit) {
    const opSet = new Set(ops);
    const all = [];
    for (const c of D.chapters) {
      for (const ev of c.events) {
        if (opSet.has(ev.op)) all.push({ c, ev });
      }
    }
    const slice = all.slice(0, limit);
    let html = `<div class="occ-h">全书调用出处（共 ${all.length} 条，当前列出 ${slice.length} 条）</div>`;
    html += '<div class="events-list panel" style="margin-bottom:16px">';
    for (const { c, ev } of slice) {
      const isOpen = openEvItems.has(ev.id);
      html += `<div class="ev-item${isOpen ? ' open' : ''}"><div class="ev-row" data-ev-toggle="${ev.id}"><span class="ev-coord">第${c.number}回 L${ev.line}</span><span class="ev-code">${hl(ev.code)}</span><span class="ev-actions"><button type="button" class="tiny-btn act-jump-src" data-file="${c.file}" data-line="${ev.line}" data-ch="${c.number}">源码</button></span></div>${isOpen ? renderTrialBoxHtml(ev.id, trialVariant[ev.id] || 'd') : ''}</div>`;
    }
    html += '</div>';
    if (all.length > limit) html += `<button type="button" class="ghost-btn act-more-occ">再显示一批（已显示 ${slice.length}/${all.length}）</button>`;
    return html;
  }

  function renderRuleDetail() {
    const box = $('#rule-detail');
    if (ruleSel === 'enum') {
      let variantLines = D.ops.map((o, i) => `    ${o.variant},`).join('\n');
      const codeBlock = `<div class="snip-block"><div class="snip-h"><span>src/rules.rs · pub enum Event（点击右侧出处列表看全书调用）</span></div><div class="code-scroll"><div class="code-list">${variantLines.split('\n').map((l, i) => `<div class="cline" data-enum-idx="${i}"><span class="ln">${i + 1}</span><span class="run-slot"></span><code>${hl(l)}</code></div>`).join('')}</div></div></div>`;
      const cards = D.ops.map(o => `<div class="thread-card" style="cursor:pointer" data-op-sel="${o.name}"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b class="t-ev">${esc(o.name)}</b><span class="chip mono">${o.count} 次 · ${esc(o.group)}</span></div><div class="mono" style="color:var(--ty);font-size:12px;margin:4px 0">${esc(o.variant)}</div><div class="muted" style="font-size:12px">${esc(o.summary)}</div><div style="margin-top:5px">${o.examples.slice(0, 2).map(x => `<code class="chip mono" style="font-size:11px">${esc(x)}</code>`).join('')}</div></div>`).join('');
      box.innerHTML = `<div class="rule-body"><h2 class="rule-title">pub enum Event · 21 个强校验指令</h2><p class="rule-sub">每个中文变体就是全书使用的一条指令；参数由强类型枚举限定，铺面填不进人物参数，靠山不能当官阶授予。</p>${codeBlock}<div class="occ-h">指令卡片（点击查看该指令全部出处与试演）</div>${cards}</div>`;
      return;
    }
    if (ruleSel.startsWith('op:')) {
      const name = ruleSel.slice(3);
      const o = D.ops.find(x => x.name === name);
      if (!o) { ruleSel = 'enum'; renderRuleDetail(); return; }
      box.innerHTML = `<div class="rule-body"><h2 class="rule-title">${esc(o.name)} <span class="muted mono" style="font-size:13px;font-weight:400">${esc(o.variant)}</span></h2><p class="rule-sub">${esc(o.summary)}</p><div style="margin-bottom:10px"><button type="button" class="ghost-btn act-rule-back">‹ 返回规则总览</button></div>${renderOccList([o.name], occLimit)}</div>`;
      return;
    }
    const m = D.mechanisms.find(x => x.id === ruleSel) || D.mechanisms[0];
    const chips = m.ops.length ? m.ops.map(op => `<button type="button" class="chip-btn" data-op-sel="${esc(op)}">${esc(op)} · ${(D.ops.find(o => o.name === op) || {}).count || 0} 次</button>`).join('') : '<span class="muted">规则级函数，作用于全部指令重放过程</span>';
    box.innerHTML = `<div class="rule-body"><h2 class="rule-title">${esc(m.title)}</h2><p class="rule-sub">${esc(m.subtitle)}</p><div class="filter-chips" style="margin-bottom:10px">${chips}</div>${m.snips.map(renderSnip).join('')}${m.ops.length ? renderOccList(m.ops, occLimit) : ''}</div>`;
  }

  // ---------- 全局搜索 ----------
  let gsItems = [];
  let gsActive = 0;

  function runGlobalSearch() {
    const q = ($('#global-search').value || '').trim();
    const box = $('#gs-results');
    if (!q) { box.hidden = true; box.innerHTML = ''; $('#gs-count').textContent = ''; return; }
    const ql = q.toLowerCase();
    const results = [];

    for (const c of D.chapters) {
      if (c.title.includes(q) || c.subtitle.includes(q) || `第${c.number}回` === q || String(c.number) === q) {
        results.push({ kind: '回目', loc: `第${c.number}回 · ${c.part_title}`, line: `${c.title} — ${c.subtitle}`, run: () => goState(c.number) });
      }
      if (results.length >= 12) break;
    }
    const curState = CH.get(curCh).state;
    for (const name of D.meta.persons) {
      if (name.includes(q)) {
        const firstC = D.chapters.find(c => (c.state.people[name] || '未现') !== '未现') || CH.get(curCh);
        results.push({ kind: '人物', loc: `${name} · 首现第 ${firstC.number} 回`, line: `${name} 当前（第${curCh}回）身份：${stOf(curState, name)}`, run: () => { peopleFilter = 'all'; goState(firstC.number); activeField = 'people'; renderStruct(); } });
      }
    }
    for (const t of D.threads) {
      if (t.name.includes(q)) {
        results.push({ kind: '伏笔', loc: `起于第 ${t.startCh} 回${t.endCh ? ' · 结于第 ' + t.endCh + ' 回' : ' · 未结'}`, line: t.name, run: () => { goState(t.startCh); activeField = 'threads'; renderStruct(); } });
      }
    }
    let evCount = 0;
    for (const c of D.chapters) {
      for (const ev of c.events) {
        if (ev.code.includes(q) || ev.op === q) {
          results.push({ kind: '指令', loc: `${c.file}:L${ev.line} · 第${c.number}回第${ev.scene}幕`, line: ev.code, run: () => openFileAt(c.file, ev.line, c.number) });
          if (++evCount >= 30) break;
        }
      }
      if (evCount >= 30) break;
    }
    if (q.length >= 2 && results.length < 70) {
      let srcCount = 0;
      outer: for (const f of D.files) {
        const ls = f.text.split('\n');
        for (let i = 0; i < ls.length; i++) {
          if (ls[i].includes(q) && !ls[i].trim().startsWith('"')) {
            results.push({ kind: '源码', loc: `${f.path}:L${i + 1}`, line: ls[i].trim(), run: () => openFileAt(f.path, i + 1, curCh) });
            if (++srcCount >= 20 || results.length >= 80) break outer;
          }
        }
      }
    }

    gsItems = results.slice(0, 80);
    gsActive = 0;
    $('#gs-count').textContent = `${gsItems.length} 项`;
    if (!gsItems.length) {
      box.innerHTML = '<div class="gs-head">没有找到匹配内容</div>';
    } else {
      box.innerHTML = `<div class="gs-head">全局搜索「${esc(q)}」 · ↑↓ 选择，Enter 跳转</div>` + gsItems.map((r, i) => `<button type="button" class="gs-item${i === 0 ? ' active' : ''}" data-gs-idx="${i}"><span class="gs-kind">${r.kind}</span><span class="gs-body"><div class="gs-loc">${esc(r.loc)}</div><div class="gs-line">${esc(r.line)}</div></span></button>`).join('');
    }
    box.hidden = false;
  }

  function execGs(idx) {
    const item = gsItems[idx];
    if (!item) return;
    $('#gs-results').hidden = true;
    item.run();
  }

  function goState(n) {
    if (curTab !== 'state') switchTab('state', false);
    setChapter(n, true);
  }

  // ---------- 事件绑定 ----------
  document.addEventListener('click', e => {
    const tabBtn = e.target.closest('.tab');
    if (tabBtn) { switchTab(tabBtn.dataset.tab); return; }

    if (e.target.closest('#brand')) { e.preventDefault(); goState(1); return; }

    const sline = e.target.closest('.sline[data-field]');
    if (sline) {
      const f = sline.dataset.field;
      activeField = activeField === f ? null : f;
      renderStruct();
      return;
    }
    const pf = e.target.closest('[data-pf]');
    if (pf) { peopleFilter = pf.dataset.pf; renderFieldDetail(); return; }

    const tv = e.target.closest('[data-tv-id]');
    if (tv) {
      const id = tv.dataset.tvId, v = tv.dataset.tv;
      trialVariant[id] = v;
      const box = tv.closest('[data-trial-box]');
      if (box) {
        $$('.variant-btn', box).forEach(b => b.classList.toggle('active', b.dataset.tv === v));
        $('.trial-inner', box).innerHTML = renderTrialInner(id, v);
      }
      return;
    }

    const tryBtn = e.target.closest('.act-try-btn');
    if (tryBtn) {
      e.stopPropagation();
      const id = tryBtn.dataset.id;
      if (openEvItems.has(id)) openEvItems.delete(id); else openEvItems.add(id);
      renderChapterEvents();
      const el = $(`[data-ev-item="${id}"]`);
      if (el && openEvItems.has(id)) el.scrollIntoView({ block: 'nearest' });
      return;
    }
    const evRow = e.target.closest('[data-ev-toggle]');
    if (evRow) {
      const id = evRow.dataset.evToggle;
      if (openEvItems.has(id)) openEvItems.delete(id); else openEvItems.add(id);
      // re-render whichever container holds it
      if (curTab === 'state') renderChapterEvents();
      else if (curTab === 'rule') renderRuleDetail();
      return;
    }

    const runBtn = e.target.closest('[data-run-id]');
    if (runBtn) {
      e.stopPropagation();
      const id = runBtn.dataset.runId;
      if (openCodeTrials.has(id)) openCodeTrials.delete(id); else openCodeTrials.add(id);
      const chNum = Number(id.slice(1).split('-')[0]);
      setChapter(chNum, false);
      renderFileCode(true);
      return;
    }
    const foldRow = e.target.closest('[data-fold-key]');
    if (foldRow) {
      const k = foldRow.dataset.foldKey;
      if (expandedFolds.has(k)) expandedFolds.delete(k); else expandedFolds.add(k);
      renderFileCode(true);
      return;
    }

    const gf = e.target.closest('.act-goto-file');
    if (gf) {
      openFileAt(gf.dataset.file, Number(gf.dataset.line), Number(gf.dataset.ch));
      return;
    }
    const jsBtn = e.target.closest('.act-jump-src');
    if (jsBtn) {
      e.stopPropagation();
      openFileAt(jsBtn.dataset.file, Number(jsBtn.dataset.line), jsBtn.dataset.ch ? Number(jsBtn.dataset.ch) : undefined);
      return;
    }
    const gsBtn = e.target.closest('.act-goto-state');
    if (gsBtn) { goState(Number(gsBtn.dataset.ch)); return; }

    const of = e.target.closest('[data-open-file]');
    if (of) {
      filePath = of.dataset.openFile;
      fileTargetLine = 0;
      renderFileTree();
      renderFileCode(false);
      navigateTo(`#file/${filePath}`);
      return;
    }
    const sr = e.target.closest('.act-sr-jump');
    if (sr) { openFileAt(sr.dataset.file, Number(sr.dataset.line), curCh); return; }

    const rn = e.target.closest('[data-rule-sel]');
    if (rn) {
      ruleSel = rn.dataset.ruleSel;
      occLimit = 120;
      renderRuleNav();
      renderRuleDetail();
      navigateTo(`#rule/${encodeURIComponent(ruleSel)}`);
      return;
    }
    const opsel = e.target.closest('[data-op-sel]');
    if (opsel) {
      ruleSel = 'op:' + opsel.dataset.opSel;
      occLimit = 120;
      renderRuleDetail();
      navigateTo(`#rule/${encodeURIComponent(ruleSel)}`);
      return;
    }
    if (e.target.closest('.act-rule-back')) {
      ruleSel = 'enum';
      renderRuleNav();
      renderRuleDetail();
      navigateTo('#rule/enum');
      return;
    }
    if (e.target.closest('.act-more-occ')) {
      occLimit += 150;
      renderRuleDetail();
      return;
    }
    const gsItem = e.target.closest('[data-gs-idx]');
    if (gsItem) { execGs(Number(gsItem.dataset.gsIdx)); return; }

    if (!e.target.closest('.top-search-wrap')) $('#gs-results').hidden = true;
  });

  $('#ch-prev').onclick = () => goState(curCh - 1);
  $('#ch-next').onclick = () => goState(curCh + 1);
  $('#ch-slider').oninput = e => goState(Number(e.target.value));

  const bj = $('#book-jumps');
  bj.innerHTML = D.meta.roman.map((r, i) => `<button type="button" data-part="${i + 1}" title="卷${r} ${esc(D.meta.parts[i])}">${r}</button>`).join('');
  bj.addEventListener('click', e => {
    const b = e.target.closest('button[data-part]');
    if (b) goState((Number(b.dataset.part) - 1) * 10 + 1);
  });

  $('#theme-toggle').onclick = () => {
    const rootEl = document.documentElement;
    const next = rootEl.dataset.theme === 'dark' ? 'light' : 'dark';
    rootEl.dataset.theme = next;
    $('#theme-toggle').textContent = next === 'dark' ? '浅色' : '深色';
    try { localStorage.setItem('jpm-app-theme', next); } catch (e) {}
  };
  try {
    const savedTheme = localStorage.getItem('jpm-app-theme');
    if (savedTheme === 'light' || savedTheme === 'dark') {
      document.documentElement.dataset.theme = savedTheme;
      $('#theme-toggle').textContent = savedTheme === 'dark' ? '浅色' : '深色';
    }
  } catch (e) {}

  $('#fold-toggle').checked = foldProse;
  $('#fold-toggle').onchange = e => {
    foldProse = e.target.checked;
    try { localStorage.setItem('jpm-fold-prose', foldProse ? '1' : '0'); } catch (err) {}
    renderFileCode(true);
  };
  $('#line-jump').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const n = Number(e.target.value);
      if (n > 0) { fileTargetLine = n; renderFileCode(false); }
    }
  });
  $('#file-filter').addEventListener('input', renderFileTree);
  $('#src-search').addEventListener('input', renderSrcSearch);

  let gsTimer = null;
  $('#global-search').addEventListener('input', () => {
    clearTimeout(gsTimer);
    gsTimer = setTimeout(runGlobalSearch, 90);
  });
  $('#gs-clear').onclick = () => { $('#global-search').value = ''; runGlobalSearch(); $('#global-search').focus(); };
  $('#global-search').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!gsItems.length) return;
      gsActive = (gsActive + (e.key === 'ArrowDown' ? 1 : -1) + gsItems.length) % gsItems.length;
      $$('.gs-item').forEach((el, i) => el.classList.toggle('active', i === gsActive));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!$('#gs-results').hidden && gsItems.length) execGs(gsActive);
      return;
    }
    if (e.key === 'Escape') $('#gs-results').hidden = true;
  });

  document.addEventListener('keydown', e => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === '/') { e.preventDefault(); if (curTab !== 'state') switchTab('state'); $('#global-search').focus(); return; }
    if (e.key === 'ArrowLeft' && curTab === 'state') { e.preventDefault(); goState(curCh - 1); }
    if (e.key === 'ArrowRight' && curTab === 'state') { e.preventDefault(); goState(curCh + 1); }
  });

  window.addEventListener('hashchange', applyHash);

  // 初始加载
  lastAppliedHash = location.hash || '#state/1';
  applyHash();
  if (!location.hash || !location.hash.startsWith('#')) {
    setChapter(1, false);
  } else {
    renderBottomBar();
    renderStruct();
    renderChapterEvents();
  }
})();
