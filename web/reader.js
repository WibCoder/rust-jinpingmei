(() => {
  const LIVE = JSON.parse(document.getElementById('jpm-live').textContent);
  const TRIALS = JSON.parse(document.getElementById('jpm-trials').textContent);
  window.JPM_META = LIVE.meta;

  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const STORAGE_KEY = 'jpm-rust-reader-v1';

  const store = (() => {
    const def = { last: '#c1', skin: 'day', size: 20, face: 'song', compare: true, onlyCode: false };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')); } catch (e) { return def; }
  })();
  function save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (e) {} }

  // 构建跳转下拉与目录树
  const jumpSel = $('#jump');
  let tocHtml = '';
  for (let p = 1; p <= 10; p++) {
    const chs = LIVE.chapters.filter(c => c.part === p);
    const roman = LIVE.meta.roman[p - 1];
    const label = `第${roman}卷 ${LIVE.meta.parts[p - 1]}`;
    const group = document.createElement('optgroup');
    group.label = label;
    tocHtml += `<div class="toc-part">${esc(label)}</div><div class="toc-list">`;
    for (const c of chs) {
      const opt = document.createElement('option');
      opt.value = String(c.number);
      opt.textContent = `${c.number}. ${c.title}`;
      group.appendChild(opt);
      tocHtml += `<a class="toc-link" data-ch="${c.number}" href="#c${c.number}">${c.number}. ${esc(c.title)}<small>${esc(c.subtitle)}</small></a>`;
    }
    tocHtml += '</div>';
    jumpSel.appendChild(group);
  }
  $('#toc-tree').innerHTML = tocHtml;

  // 外观与显示开关
  function applySkin(skin) {
    root.dataset.skin = skin;
    store.skin = skin;
    $$('#options [data-skin]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.skin === skin)));
    $('#night').setAttribute('aria-pressed', String(skin === 'night'));
  }
  applySkin(store.skin);
  root.style.setProperty('--size', store.size + 'px');
  $('#font').value = String(store.size);
  $('#font-out').textContent = String(store.size);
  root.dataset.type = store.face;
  $('#typeface').value = store.face;

  function setComparison(on) {
    store.compare = on;
    root.classList.toggle('compare', on);
    $('#rust').setAttribute('aria-pressed', String(on));
  }
  function setOnlyCode(on) {
    store.onlyCode = on;
    root.classList.toggle('only-code', on);
    $('#code-only').setAttribute('aria-pressed', String(on));
  }
  setComparison(store.compare !== false);
  setOnlyCode(!!store.onlyCode);

  $('#rust').onclick = () => { setComparison(!root.classList.contains('compare')); save(); };
  $('#code-only').onclick = () => { setOnlyCode(!root.classList.contains('only-code')); save(); };
  $('#night').onclick = () => { applySkin(store.skin === 'night' ? 'day' : 'night'); save(); };
  $$('#options [data-skin]').forEach(b => { b.onclick = () => { applySkin(b.dataset.skin); save(); }; });
  $('#font').oninput = e => {
    store.size = Number(e.target.value);
    root.style.setProperty('--size', store.size + 'px');
    $('#font-out').textContent = String(store.size);
    save();
  };
  $('#typeface').onchange = e => { store.face = e.target.value; root.dataset.type = store.face; save(); };

  // 弹窗关闭通用
  const dialogs = ['options', 'shelf', 'searchbox', 'lab'].map(id => document.getElementById(id));
  for (const d of dialogs) {
    d.addEventListener('click', e => {
      const btn = e.target.closest('[data-close]');
      if (btn) { document.getElementById(btn.dataset.close).close(); return; }
      if (e.target === d) {
        const r = d.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
      }
    });
  }

  // 阅读位置与翻页
  const articles = $$('#book article');
  let current = null;
  function progress() {
    if (!current) return;
    const last = root.scrollHeight - window.innerHeight;
    const within = last > 0 ? Math.max(0, Math.min(1, scrollY / last)) : 1;
    const pct = (Number(current.dataset.number) - 1 + within) / articles.length;
    $('#progress').style.width = (100 * Math.max(0, Math.min(1, pct))) + '%';
  }
  function resolve(id) {
    const el = document.getElementById(id);
    return el && el.matches('article, .scene') ? el : null;
  }
  function read(target, navigate = false) {
    if (!target) return;
    for (const d of [document.getElementById('shelf'), document.getElementById('searchbox')]) if (d.open) d.close();
    $$('.instruction.hit').forEach(el => el.classList.remove('hit'));
    current = target.closest('article');
    articles.forEach(a => a.classList.toggle('current', a === current));
    $$('#toc-tree .toc-link').forEach(a => a.setAttribute('aria-current', String(a.dataset.ch === current.dataset.number)));
    const n = Number(current.dataset.number);
    document.title = current.querySelector('h1').textContent + ` · 总第${n}回 — 金瓶梅`;
    jumpSel.value = String(n);
    const hash = '#' + target.id;
    if (navigate && location.hash !== hash) history.pushState(null, '', hash);
    target.scrollIntoView({ block: 'start' });
    progress();
    store.last = hash;
    save();
  }
  jumpSel.onchange = e => read(document.getElementById('c' + e.target.value), true);

  let scrollTimer = null;
  window.addEventListener('scroll', () => {
    progress();
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      if (!current || document.querySelector('dialog[open]')) return;
      const ceiling = $('.top').offsetHeight + 20;
      let row = current;
      for (const s of $$('.scene', current)) {
        if (s.getBoundingClientRect().top > ceiling) break;
        row = s;
      }
      store.last = '#' + row.id;
      save();
    }, 250);
  }, { passive: true });
  window.addEventListener('hashchange', () => {
    const target = resolve(location.hash.slice(1));
    if (target) read(target, false);
  });

  // 目录筛选
  $('#toc-filter').addEventListener('input', e => {
    const q = e.target.value.trim();
    $$('#toc-tree .toc-link').forEach(a => {
      const match = !q || a.textContent.includes(q) || `第${a.dataset.ch}回`.includes(q);
      a.hidden = !match;
    });
  });

  // 目录 / 命数簿 dialog
  const shelf = document.getElementById('shelf');
  function showShelf(tab) {
    $$('.shelf-tabs button').forEach(b => b.classList.toggle('active', b.dataset.shelfTab === tab));
    $('#shelf-toc').hidden = tab !== 'toc';
    $('#shelf-life').hidden = tab !== 'life';
    $('#shelf-title').textContent = tab === 'toc' ? '十卷目录' : `命数簿 · 截至第 ${current ? current.dataset.number : 1} 回`;
    if (tab === 'life') renderLifeBook(current ? Number(current.dataset.number) : 1);
    if (!shelf.open) shelf.showModal();
  }

  // 懒加载 JS 状态机与重放索引（离线 file:// 无需后端）
  let liveIdx = null;
  let idToFlat = null;
  let threadHist = null;
  function ensureEngine() {
    if (liveIdx) return;
    liveIdx = JpmEngine.buildIndex(LIVE);
    idToFlat = {};
    let fi = 0;
    for (const ch of LIVE.chapters) {
      ch.scenes.forEach((sc, si) => {
        sc.events.forEach((ev, ei) => {
          idToFlat[`c${ch.number}-s${si + 1}-e${ei + 1}`] = fi++;
        });
      });
    }
    threadHist = [];
    for (const ch of LIVE.chapters) {
      ch.scenes.forEach(sc => {
        sc.events.forEach(ev => {
          if (ev.op === '起因') threadHist.push({ name: ev.args[0], startCh: ch.number, endCh: null, how: '' });
          else if (ev.op === '了结') {
            for (let i = threadHist.length - 1; i >= 0; i--) {
              if (threadHist[i].name === ev.args[0] && threadHist[i].endCh === null) {
                threadHist[i].endCh = ch.number;
                threadHist[i].how = ev.args[1] || '';
                break;
              }
            }
          }
        });
      });
    }
  }

  const DEATHS = new Set(LIVE.meta.deaths);
  function renderLifeBook(cn) {
    ensureEngine();
    const s = liveIdx.stateByChapter[cn - 1];
    const prev = cn > 1 ? liveIdx.stateByChapter[cn - 2] : null;
    const pill = st => `<span class="life-pill">${esc(st)}</span>`;
    const jpmCards = [['金', '潘金莲', 'jin'], ['瓶', '李瓶儿', 'ping'], ['梅', '庞春梅', 'mei']].map(([tag, who, key]) => {
      return `<div class="life-card"><b>${tag} · ${who}</b><div style="margin:4px 0">命数签：「${esc(s.jpm[key])}」</div><div class="muted">当前身份：${esc(s.people[who])} · 宠爱 ${s.favor[who] ?? '—'}</div></div>`;
    }).join('');
    const wives = Object.entries(s.wives).sort((a, b) => a[1] - b[1]).map(([w, n]) => `<span class="life-pill">第${n}房 ${esc(w)}（${esc(s.people[w])}）</span>`).join('') || '六房册已无在册妻妾';
    const openThreads = s.threads.map(name => {
      const cand = threadHist.filter(t => t.name === name && t.startCh <= cn);
      const t = cand[cand.length - 1];
      return `<div class="life-card" style="margin-bottom:5px;padding:7px 10px"><b style="color:var(--ink);font-size:13px">${esc(name)}</b><div class="muted" style="font-size:12px">起于第 ${t ? t.startCh : '?'} 回，至今未了</div></div>`;
    }).join('') || '<div class="muted">当前没有未了伏笔。</div>';
    const recentClosed = threadHist.filter(t => t.endCh !== null && t.endCh <= cn).slice(-8).reverse();
    $('#life-body').innerHTML = `
      <div class="life-grid3">${jpmCards}</div>
      <div class="life-row"><b>柜上与官势：</b>现银 ${s.silver} 两 · 官阶 ${esc(s.rank || '白身')} · 孽业 ${s.karma} · 掌家人 ${esc(s.steward)}</div>
      <div class="life-row"><b>朝中靠山：</b>${s.patrons.map(p => `<span class="life-pill">${esc(p)}</span>`).join('') || '暂无'}</div>
      <div class="life-row"><b>在营铺面：</b>${Object.entries(s.shops).map(([k, v]) => `<span class="life-pill">${esc(k)}（${esc(v)}）</span>`).join('') || '无'}</div>
      <div class="life-row"><b>六房名序：</b>${wives}</div>
      <div class="life-row"><b>幽梦与孝哥：</b>已记幽梦 ${s.dreams.length} 场 · 孝哥儿身份 ${esc(s.people['孝哥儿'])} · 出家度脱 ${s.xiaoge_out}</div>
      <div class="life-row" style="margin-top:12px"><b>未了伏笔（${s.threads.length}）：</b></div>
      ${openThreads}
      <div class="life-row" style="margin-top:10px"><b>最近已了结（最近 8 桩）：</b></div>
      ${recentClosed.map(t => `<div class="life-row" style="font-size:12.5px">✓ ${esc(t.name)}（第${t.startCh}回 → 第${t.endCh}回）：${esc(t.how)}</div>`).join('') || '<div class="muted">—</div>'}
      ${prev ? '<div class="muted" style="font-size:11.5px;margin-top:8px">以上由与 Rust 同构的状态机在本页实时重放至本回末得出，与源码站 State 面板一致。</div>' : ''}
    `;
  }

  // 全文搜索
  const searchbox = document.getElementById('searchbox');
  let searchPages = null;
  function ensureSearchPages() {
    if (searchPages) return;
    searchPages = [];
    for (const art of articles) {
      const cn = Number(art.dataset.number);
      const title = art.querySelector('h1').textContent;
      const folio = art.querySelector('.folio').textContent;
      searchPages.push({ id: 'c' + cn, loc: `第${cn}回 · ${title}`, text: folio + ' ' + title + ' ' + art.querySelector('.subtitle').textContent });
      for (const sc of $$('.scene', art)) {
        const place = sc.querySelector('h2 a').textContent.replace(/^\d+/, '');
        const txt = $$(':scope > p:not(.scene-state)', sc).map(p => p.textContent).join(' ') + ' ' + $$('.instruction code', sc).map(c => c.textContent).join(' ');
        searchPages.push({ id: sc.id, loc: `第${cn}回 · ${title} · ${place}`, text: txt });
      }
    }
  }
  function runReaderSearch() {
    const q = $('#reader-search').value.trim();
    ensureSearchPages();
    const box = $('#reader-results');
    if (!q) { box.innerHTML = '<div class="muted" style="padding:10px 4px">输入关键词即搜回目、正文与全部 Rust 指令。</div>'; return; }
    const hits = [];
    for (const p of searchPages) {
      const idx = p.text.indexOf(q);
      if (idx >= 0) {
        const snip = p.text.slice(Math.max(0, idx - 26), idx + q.length + 46);
        hits.push({ id: p.id, loc: p.loc, snip });
        if (hits.length >= 80) break;
      }
    }
    $('#reader-results').innerHTML = `<div class="muted" style="font-size:12px;padding:4px 4px">匹配 ${hits.length} 处${hits.length >= 80 ? '（显示前 80）' : ''}</div>` +
      (hits.map(h => `<button type="button" class="sr-hit" data-target="${h.id}"><div class="sr-loc">${esc(h.loc)}</div><div class="sr-snip">${esc(h.snip).replace(esc(q), '<mark>' + esc(q) + '</mark>')}</div></button>`).join('') || '<div class="muted">无匹配</div>');
  }
  $('#reader-search').addEventListener('input', runReaderSearch);
  $('#reader-search').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const first = $('#reader-results .sr-hit');
      if (first) { const t = resolve(first.dataset.target); searchbox.close(); setComparison(true); read(t, true); }
    }
  });

  // 试演台
  const lab = document.getElementById('lab');
  let labTargetId = null;
  let cbMode = 'form';
  let cbLastSpec = null; // 记住自定义面板选中的参数以便在 variants 点自定义按钮时复用

  const OPS = (() => {
    // OPS_META 的精简列表由 LIVE 预置构建：从预置指令无法覆盖所有 op，故内置 21 个指令元信息（与 rules.rs OPS_META 对应）
    return [
      { name: '转身', argKinds: ['person', 'status', 'status'], summary: '旧身份→新身份，校验当前 from 与 permits' },
      { name: '入门', argKinds: ['person', 'slot'], summary: '娶入第 1–6 房（槽位须空、未在册、活人）' },
      { name: '出门', argKinds: ['person', 'str'], summary: '移出六房册并清除宠爱' },
      { name: '掌家', argKinds: ['person'], summary: '交接内宅掌事权（须在六房册）' },
      { name: '宠爱', argKinds: ['person', 'delta'], summary: '宠爱增减，夹在 0..100' },
      { name: '定签', argKinds: ['jpm', 'str'], summary: '写金/瓶/梅命数判词' },
      { name: '进银', argKinds: ['str', 'money'], summary: '进项入柜（正数）' },
      { name: '使银', argKinds: ['str', 'money'], summary: '支用银两（不得超柜上现银）' },
      { name: '开铺', argKinds: ['shop', 'str', 'money'], summary: '开铺扣本金并登记掌柜' },
      { name: '闭铺', argKinds: ['shop', 'money'], summary: '闭铺收回余款' },
      { name: '靠山', argKinds: ['patron'], summary: '结交靠山（不可重复）' },
      { name: '失靠山', argKinds: ['patron'], summary: '失去靠山（须在簿上）' },
      { name: '授官', argKinds: ['rank'], summary: '授官/升阶（须有靠山、逐级）' },
      { name: '罢官', argKinds: [], summary: '革去现有官阶' },
      { name: '害命', argKinds: ['person', 'person', 'death'], summary: '命案致死并记入索命簿' },
      { name: '自裁', argKinds: ['person', 'selfdeath'], summary: '自缢或暴亡自尽' },
      { name: '超度', argKinds: ['str', 'uint'], summary: '消业（不得超当前孽业）' },
      { name: '索命', argKinds: ['person', 'person', 'ghostdeath'], summary: '亡魂向簿上仇人索命' },
      { name: '托梦', argKinds: ['person', 'str'], summary: '亡魂托梦（题签唯一）' },
      { name: '起因', argKinds: ['thread'], summary: '埋下伏笔（不可重复未了）' },
      { name: '了结', argKinds: ['thread', 'str'], summary: '了结已有未了伏笔' },
    ];
  })();

  function buildArgWidget(kind, idx, defaultVal) {
    const wrap = document.createElement('div');
    wrap.className = 'cb-arg';
    const labels = { person: '人物', jpm: '金/瓶/梅', status: '身份状态', death: '死法', selfdeath: '自尽方式', ghostdeath: '索命死法', slot: '房次', delta: '宠爱增减', money: '银两(两)', uint: '数量', str: '文本', thread: '伏笔题签', shop: '铺面', patron: '靠山', rank: '官阶' };
    const label = document.createElement('label');
    label.textContent = `${labels[kind] || kind}（参数${idx + 1}）`;
    let input;
    const mkSel = list => {
      const s = document.createElement('select');
      for (const v of list) {
        const o = document.createElement('option');
        o.value = String(v); o.textContent = String(v);
        s.appendChild(o);
      }
      if (defaultVal !== undefined) s.value = String(defaultVal);
      return s;
    };
    if (kind === 'person') input = mkSel(LIVE.meta.persons);
    else if (kind === 'jpm') input = mkSel(LIVE.meta.jpmPersons);
    else if (kind === 'status') input = mkSel(LIVE.meta.statuses);
    else if (kind === 'death') input = mkSel(['病故', '夭亡', '毒死', '暴亡', '刑死', '战死']);
    else if (kind === 'selfdeath') input = mkSel(['自缢', '暴亡']);
    else if (kind === 'ghostdeath') input = mkSel(['暴亡', '病故', '毒死']);
    else if (kind === 'slot') input = mkSel([1, 2, 3, 4, 5, 6], defaultVal || 3);
    else if (kind === 'shop') input = mkSel(LIVE.meta.shops);
    else if (kind === 'patron') input = mkSel(LIVE.meta.patrons);
    else if (kind === 'rank') input = mkSel(LIVE.meta.ranks);
    else {
      input = document.createElement('input');
      if (kind === 'delta') { input.type = 'number'; input.min = -20; input.max = 20; input.value = defaultVal || 10; }
      else if (kind === 'money' || kind === 'uint') { input.type = 'number'; input.min = 1; input.value = defaultVal || 50; }
      else {
        input.type = 'text';
        input.value = defaultVal || (kind === 'thread' ? '新起一因' : kind === 'str' ? '试演事由' : '');
      }
    }
    input.dataset.cbIdx = String(idx);
    input.dataset.cbKind = kind;
    label.appendChild(input);
    wrap.appendChild(label);
    return wrap;
  }

  function readFormArgs() {
    const opName = $('#cb-op').value;
    const meta = OPS.find(o => o.name === opName);
    const args = [];
    for (let i = 0; i < meta.argKinds.length; i++) {
      const el = $(`#cb-args [data-cb-idx="${i}"]`);
      const kind = meta.argKinds[i];
      if (!el) { args.push(''); continue; }
      const v = el.value;
      if (['slot', 'delta', 'money', 'uint'].includes(kind)) args.push(Number(v));
      else args.push(v);
    }
    return { op: opName, args };
  }

  function isIdentArg(op, args, val) {
    // 枚举标识符（人物/身份/铺面/靠山/官阶）不加引号，文本类加引号
    return LIVE.meta.persons.includes(val) || LIVE.meta.statuses.includes(val) || LIVE.meta.shops.includes(val) || LIVE.meta.patrons.includes(val) || LIVE.meta.ranks.includes(val);
  }
  function prettyCode(op, args) {
    return op + '(' + args.map(a => (typeof a === 'number' ? String(a) : (isIdentArg(op, args, a) ? a : '"' + String(a) + '"'))).join(', ') + ')';
  }

  function updateCbPreview() {
    if (cbMode === 'form') {
      const { op, args } = readFormArgs();
      const meta = OPS.find(o => o.name === op);
      $('#cb-summary').textContent = meta ? meta.summary : '';
      $('#cb-preview').textContent = args.length ? prettyCode(op, args) : op;
      cbLastSpec = { op, args };
    } else {
      const raw = $('#cb-raw-input').value.trim();
      $('#cb-preview').textContent = raw || '（在上方输入一条 Rust 中文指令）';
      try {
        if (raw) cbLastSpec = JpmEngine.parseLiteralTokens(raw);
      } catch (e) { cbLastSpec = null; }
    }
  }

  $('#cb-op').innerHTML = OPS.map(o => `<option value="${o.name}">${o.name}</option>`).join('');
  function rebuildCbArgs() {
    const opName = $('#cb-op').value;
    const meta = OPS.find(o => o.name === opName);
    const box = $('#cb-args');
    box.innerHTML = '';
    meta.argKinds.forEach((k, i) => box.appendChild(buildArgWidget(k, i, undefined)));
    // 默认给文本参数填一个合理示例
    if (opName === '出门') { const el = $('[data-cb-idx="1"]'); if (el) el.value = '试演逐出门去'; }
    if (opName === '开铺') { const el = $('[data-cb-idx="1"]'); if (el) el.value = '玳安'; }
    if (opName === '托梦' || opName === '超度') { const el = $('[data-cb-idx="1"]'); if (el) el.value = opName === '托梦' ? '自定义幽梦一场' : '自定义超度法事'; }
    if (opName === '定签') { const el = $('[data-cb-idx="1"]'); if (el) el.value = '改书新命'; }
    if (opName === '起因') { const el = $('[data-cb-idx="0"]'); if (el) el.value = '试演新伏笔'; }
    if (opName === '了结') { const el = $('[data-cb-idx="0"]'); if (el) el.value = '武大命案雪冤'; if ($('[data-cb-idx="1"]')) $('[data-cb-idx="1"]').value = '试演了却因果'; }
    updateCbPreview();
  }
  $('#cb-op').onchange = rebuildCbArgs;
  $('#cb-args').addEventListener('input', updateCbPreview);
  $('#cb-args').addEventListener('change', updateCbPreview);
  $('#cb-raw-input').addEventListener('input', updateCbPreview);
  rebuildCbArgs();

  $$('[data-cb-mode]').forEach(b => {
    b.onclick = () => {
      cbMode = b.dataset.cbMode;
      $$('[data-cb-mode]').forEach(x => x.classList.toggle('active', x === b));
      $('#cb-form').hidden = cbMode !== 'form';
      $('#cb-raw').hidden = cbMode !== 'raw';
      updateCbPreview();
    };
  });

  $('#cb-run').onclick = () => {
    try {
      updateCbPreview();
      if (cbMode === 'form') cbLastSpec = readFormArgs();
      else cbLastSpec = JpmEngine.parseLiteralTokens($('#cb-raw-input').value);
      if (!cbLastSpec || !OPS.some(o => o.name === cbLastSpec.op)) throw new Error('指令名须为 21 个合法中文指令之一');
      runLiveCustom(cbLastSpec);
    } catch (err) {
      renderCustomError(String(err.message || err));
    }
  };

  function renderCustomError(msg) {
    $$('.variants button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.customBtn === '1')));
    lab.dataset.issue = 'reject';
    $('.revision', lab).innerHTML = `<del>${esc(originalCodeOf(labTargetId))}</del><ins>${esc('自定义指令解析失败')}</ins>`;
    const vs = $$('.flow > div strong', lab);
    const ss = $$('.flow > div span', lab);
    vs[0].textContent = '保持原局面'; ss[0].textContent = '';
    vs[1].textContent = '未执行'; ss[1].textContent = '';
    vs[2].textContent = '输入有误'; ss[2].textContent = '';
    $('.v-head', lab).textContent = '输入错误';
    $('.v-stop', lab).textContent = '';
    $('.v-code-wrap', lab).hidden = true;
    $('.v-why', lab).textContent = msg;
    $('.v-follow', lab).textContent = '';
    $('.jump', lab).hidden = true;
  }

  function originalCodeOf(id) {
    const el = document.getElementById(id);
    const c = el && el.querySelector('code');
    return c ? c.textContent.trim() : '';
  }

  function verdictTitle(result) {
    return {
      reject: 'Rejected · 当场拒绝',
      conflict: 'Conflict · 后续冲突',
      unfinished: 'Unfinished · 合卷未过',
      ok: 'Consistent · 全部通过',
    }[result];
  }

  function paintTrial({ result, followed, stop, code, why, where, revText, beforeText, afterText }) {
    lab.dataset.issue = result;
    $('.revision', lab).innerHTML = `<del>${esc(originalCodeOf(labTargetId))}</del>` + (revText ? `<ins>${esc(revText)}</ins>` : '<ins>（删去此步，不写入任何替换指令）</ins>');
    const vs = $$('.flow > div strong', lab);
    const ss = $$('.flow > div span', lab);
    vs[0].textContent = '改前快照'; ss[0].textContent = beforeText;
    vs[1].textContent = result === 'reject' ? '未写入（保持改前）' : '改后快照'; ss[1].textContent = afterText;
    vs[2].textContent = { reject: '当场拒绝', conflict: '后续冲突', unfinished: '合卷未过', ok: '全部通过' }[result];
    ss[2].textContent = stop || (result === 'ok' ? '后文与 finish() 均通过' : '');
    $('.v-head', lab).textContent = verdictTitle(result);
    $('.v-stop', lab).textContent = stop || '';
    const vcw = $('.v-code-wrap', lab);
    vcw.hidden = !code && !revText;
    $('.v-code code', lab).textContent = result === 'conflict' ? code : (revText || code || '');
    $('.v-why', lab).textContent = why || '';
    $('.v-follow', lab).textContent = `之后又顺利执行了 ${followed} 条指令`;
    const jump = $('.jump', lab);
    if (where) {
      jump.hidden = false;
      jump.href = `#c${where[0]}-s${where[1]}`;
      jump.textContent = '跳到冲突那一幕';
      jump.dataset.ch = String(where[0]);
      jump.dataset.scene = String(where[1]);
      jump.dataset.step = String(where[2]);
    } else if (result === 'unfinished') {
      jump.hidden = false;
      jump.href = '#c100';
      jump.textContent = '跳到合卷第100回查看终审背景';
      jump.dataset.ch = '100';
      jump.dataset.scene = '';
      jump.dataset.step = '';
    } else {
      jump.hidden = true;
    }
    $('.open-reader-only', lab).href = '#c' + (labTargetId.slice(1).split('-')[0]);
  }

  function precomputedTrial(id, which) {
    const tr = TRIALS[id];
    const t = which === 'a' ? tr.a : tr.d;
    paintTrial({
      result: t.result, followed: t.followed, stop: t.stop,
      code: t.result === 'reject' ? tr.altCode : t.code,
      why: t.why,
      where: t.where,
      revText: which === 'a' ? tr.altCode : null,
      beforeText: t.before, afterText: t.after,
    });
  }

  function runLiveCustom(spec) {
    ensureEngine();
    const flatIdx = idToFlat[labTargetId];
    const r = JpmEngine.rehearseFlat(liveIdx, flatIdx, spec);
    const chShort = r.stop && r.result === 'conflict' ? r.stop : r.stop;
    const where = r.whereCh ? [r.whereCh, r.whereScene, r.whereStep] : null;
    paintTrial({
      result: r.result, followed: r.followed, stop: chShort,
      code: r.result === 'conflict' ? r.code : prettyCode(spec.op, spec.args),
      why: r.why, where,
      revText: prettyCode(spec.op, spec.args),
      beforeText: JpmEngine.headline(r.before),
      afterText: r.result === 'reject' ? JpmEngine.headline(r.before) : JpmEngine.headline(r.after),
    });
  }

  function openLabFor(id, pick = 0) {
    const el = document.getElementById(id);
    if (!el) return;
    labTargetId = id;
    const sceneEl = el.closest('.scene');
    const cn = sceneEl.closest('article').dataset.number;
    const origin = $('.origin', lab);
    origin.href = '#' + sceneEl.id;
    origin.textContent = `${$('h2 a', sceneEl).textContent} · ${el.querySelector('code').textContent}`;

    const preset = LIVE.presets.find(p => p.id === id);
    $('#lab-title').textContent = preset ? `试演名场面：${preset.label}` : `试演 · 第${cn}回`;
    $$('#preset-list .preset').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.target === id)));

    const tr = TRIALS[id];
    const variantsBox = $('.variants', lab);
    variantsBox.innerHTML = '';
    const opts = [
      { label: '删去这步', kind: 'd' },
      { label: tr.altCaption, kind: 'a' },
      { label: '自定义指令（自由拼装）', kind: 'custom' },
    ];
    const select = i => {
      $$('button', variantsBox).forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
      if (opts[i].kind === 'custom') {
        $('#custom-builder').hidden = false;
        updateCbPreview();
      } else {
        $('#custom-builder').hidden = true;
        precomputedTrial(id, opts[i].kind);
      }
    };
    opts.forEach((o, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = o.label;
      b.title = o.kind === 'a' ? tr.altCode : o.label;
      b.onclick = () => select(i);
      variantsBox.appendChild(b);
    });
    $('#custom-builder').hidden = true;
    select(Math.min(pick, 2));
    if (!lab.open) lab.showModal();
    lab.scrollTop = 0;
  }

  $('#preset-list').innerHTML = LIVE.presets.map((p, i) => {
    const ch = Number(p.id.slice(1).split('-')[0]);
    const short = p.label.length > 20 ? p.label.slice(0, 20) + '…' : p.label;
    return `<button type="button" class="preset" data-target="${p.id}" title="${esc(p.label)}">${i + 1}. 第${ch}回 ${esc(short)}</button>`;
  }).join('');
  $$('#preset-list .preset').forEach(b => {
    b.onclick = () => openLabFor(b.dataset.target, 0);
  });

  $('.jump', lab).addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    const ch = Number(e.currentTarget.dataset.ch);
    const sc = e.currentTarget.dataset.scene;
    const stp = Number(e.currentTarget.dataset.step);
    lab.close();
    setComparison(true);
    const targetId = sc ? `c${ch}-s${sc}` : `c${ch}`;
    const target = resolve(targetId) || document.getElementById('c' + ch);
    read(target, true);
    if (sc && stp) {
      const lineEl = document.getElementById(`c${ch}-s${sc}-e${stp}`);
      if (lineEl) {
        lineEl.classList.add('hit');
        lineEl.scrollIntoView({ block: 'center' });
      }
    }
  });
  $('.open-reader-only', lab).addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    const href = e.currentTarget.getAttribute('href');
    lab.close();
    const target = resolve(href.slice(1));
    if (target) read(target, true);
  });
  $('.origin', lab).addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    const target = resolve(e.currentTarget.getAttribute('href').slice(1));
    lab.close();
    if (target) read(target, true);
  });

  $('#rehearse').onclick = () => {
    const target = (current && $('.instruction', current)) || $('.instruction');
    if (target) openLabFor(target.id, 0);
  };

  // 顶部 data-view 按钮
  document.addEventListener('click', e => {
    const tryBtn = e.target.closest('.try');
    if (tryBtn) { e.preventDefault(); e.stopPropagation(); openLabFor(tryBtn.dataset.id, 0); return; }

    const viewBtn = e.target.closest('[data-view]');
    if (viewBtn) {
      e.preventDefault();
      const v = viewBtn.dataset.view;
      if (v === 'toc') showShelf('toc');
      else if (v === 'life') showShelf('life');
      else if (v === 'search') { searchbox.showModal(); runReaderSearch(); setTimeout(() => $('#reader-search').focus(), 30); }
      return;
    }
    const st = e.target.closest('[data-shelf-tab]');
    if (st) { showShelf(st.dataset.shelfTab); return; }
    if (e.target.closest('#appearance')) { $('#options').showModal(); return; }

    const action = e.target.closest('a[href^="#"]');
    if (!action || action.closest('#lab')) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const target = resolve(action.hash.slice(1));
    if (!target) return;
    e.preventDefault();
    read(target, true);
  });

  document.addEventListener('keydown', e => {
    if (e.isComposing) return;
    const anyOpen = dialogs.some(d => d.open);
    if (anyOpen) {
      if (e.key === 'Escape') { /* native dialog handles */ }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
    if (e.key === '/') {
      e.preventDefault();
      searchbox.showModal();
      runReaderSearch();
      setTimeout(() => $('#reader-search').focus(), 30);
    } else if (e.key === 'ArrowLeft') {
      const n = Number(current.dataset.number);
      if (n > 1) { e.preventDefault(); read(document.getElementById('c' + (n - 1)), true); }
    } else if (e.key === 'ArrowRight') {
      const n = Number(current.dataset.number);
      if (n < articles.length) { e.preventDefault(); read(document.getElementById('c' + (n + 1)), true); }
    }
  });

  // 初始位置（支持 ?try=<id> 直接打开某指令试演台）
  let startTarget = resolve(location.hash.slice(1));
  if (!startTarget && store.last) startTarget = resolve(store.last.slice(1));
  if (!startTarget) startTarget = document.getElementById('c1');
  read(startTarget, false);

  const params = new URLSearchParams(location.search);
  const tryId = params.get('try');
  if (tryId && TRIALS[tryId]) {
    const el = document.getElementById(tryId);
    if (el) {
      setComparison(true);
      read(el.closest('.scene') || el.closest('article'), true);
      el.classList.add('hit');
      openLabFor(tryId, 0);
    }
  }
})();
