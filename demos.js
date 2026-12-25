/* The interactive parts. Each entry of DEMOS draws into one .demo-stage, once, when its chapter is first shown. */
(function () {
  'use strict';
  const D = window.DATA || {};
  const NS = 'http://www.w3.org/2000/svg';
  function put(e, attrs, kids) {
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'on') for (const n in v) e.addEventListener(n, v[n]);
      else if (k === 'text') e.textContent = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach((c) => { if (c !== null && c !== undefined) e.append(c); });
    return e;
  }
  const h = (tag, attrs, ...kids) => put(document.createElement(tag), attrs, kids);
  const s = (tag, attrs, ...kids) => put(document.createElementNS(NS, tag), attrs, kids);
  const pct = (x, d) => (100 * x).toFixed(d || 0) + '%';
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /* ---- controls ---- */
  const fill = (inp) => inp.style.setProperty('--p', (inp.value - inp.min) / (inp.max - inp.min) * 100 + '%');
  function slider(label, o, on) {
    const out = h('output', {});
    const inp = h('input', { type: 'range', min: o.min, max: o.max, step: o.step, 'aria-label': label });
    inp.value = o.value;
    const show = () => { const t = o.fmt ? o.fmt(+inp.value) : inp.value; out.textContent = t; inp.setAttribute('aria-valuetext', t); fill(inp); };
    inp.addEventListener('input', () => { show(); on(+inp.value); });
    show();
    const box = h('label', {}, h('span', { text: label }), inp, out);
    box.set = (v) => { inp.value = v; show(); };
    return box;
  }
  function seg(label, opts, value, on) {
    const box = h('div', { class: 'seg', role: 'group', 'aria-label': label });
    const set = (v) => Array.from(box.children).forEach((b, i) => b.setAttribute('aria-pressed', opts[i][0] === v ? 'true' : 'false'));
    opts.forEach(([v, t]) => box.append(h('button', { type: 'button', text: t, on: { click: () => { set(v); on(v); } } })));
    set(value);
    box.set = set;
    return box;
  }
  const button = (text, on) => h('button', { type: 'button', class: 'btn', text, on: { click: on } });
  const ctl = (...k) => h('div', { class: 'ctl' }, ...k);
  const say = () => h('p', { class: 'say', 'aria-live': 'polite' });
  const prov = (t) => h('p', { class: 'prov', text: t });
  function legend(items) {
    return h('div', { class: 'legend' }, ...items.map(([t, c, sq, dash]) => h('span', {}, h('i', { class: sq ? 'sq' : null, style: dash ? `background:repeating-linear-gradient(90deg,${c} 0 4px,transparent 4px 7px)` : `background:${c}` }), t)));
  }
  function numbers() {
    const box = h('div', { class: 'nums' });
    box.show = (list) => { box.textContent = ''; list.forEach(([b, t]) => box.append(h('div', {}, h('b', { text: b }), h('span', { text: t })))); };
    return box;
  }

  /* ---- drawing area that follows the width of the page ---- */
  const fresh = [];   // drawn before mount() returns, so that the page has its full height when it scrolls to a place
  function canvas(draw) {
    const box = h('div', { class: 'cv' });
    let w = 0;
    box.redraw = () => { if (!w) return; box.textContent = ''; draw(box, w); };
    const seen = () => { const n = Math.floor(box.clientWidth); if (n && n !== w) { w = n; box.redraw(); } };
    if (window.ResizeObserver) new ResizeObserver(seen).observe(box); else window.addEventListener('resize', seen);
    requestAnimationFrame(seen); fresh.push(seen);
    return box;
  }
  let tip;
  function tipAt(x, y, text) {
    if (!tip) { tip = h('div', { class: 'tip', role: 'presentation' }); document.body.append(tip); }
    tip.hidden = false; tip.textContent = '';
    text.split('\n').forEach((t, i) => { if (i) tip.append(h('br')); tip.append(t); });
    const W = document.documentElement.clientWidth;
    const left = clamp(x - tip.offsetWidth / 2, 8, W - tip.offsetWidth - 8);
    const top = y - tip.offsetHeight - 14 < 60 ? y + 18 : y - tip.offsetHeight - 14;
    tip.style.left = (left + window.scrollX) + 'px'; tip.style.top = (top + window.scrollY) + 'px';
  }
  const tipOff = () => { if (tip) tip.hidden = true; };

  /* line chart with one y axis, a crosshair and a tooltip */
  function lines(box, w, o) {
    const H = o.h || 270; const m = { l: 44, r: o.right || 14, t: 14, b: 44 };
    const X = (v) => m.l + (o.xs(v) - o.xs(o.x[0])) / (o.xs(o.x[1]) - o.xs(o.x[0])) * (w - m.l - m.r);
    const Y = (v) => H - m.b - (v - o.y[0]) / (o.y[1] - o.y[0]) * (H - m.t - m.b);
    const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': o.alt });
    o.yt.forEach((v) => g.append(s('line', { class: 'grid', x1: m.l, x2: w - m.r, y1: Y(v), y2: Y(v) }), s('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', text: o.yf(v) })));
    const xt = w < 430 && o.xtn ? o.xtn : o.xt;
    xt.forEach((v) => { const t = o.xf(v); const half = t.length * 7; g.append(s('text', { x: X(v) + half > w ? w : X(v), y: H - m.b + 19, 'text-anchor': X(v) + half > w ? 'end' : 'middle', text: t })); });
    g.append(s('line', { class: 'axis', x1: m.l, x2: w - m.r, y1: H - m.b, y2: H - m.b }));
    g.append(s('text', { x: (m.l + w - m.r) / 2, y: H - 6, 'text-anchor': 'middle', text: o.xl }));
    (o.rules || []).forEach((r) => g.append(s('line', { x1: X(r.x), x2: X(r.x), y1: m.t, y2: H - m.b, stroke: 'var(--ink2)', 'stroke-width': 1, 'stroke-dasharray': '3 4' })));
    const show = o.series.filter((q) => !q.off);
    show.forEach((q, k) => {
      const d = q.p.filter(([, y]) => y !== null).map(([x, y], i) => (i ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(clamp(y, o.y[0], o.y[1])).toFixed(1)).join('');
      g.append(s('path', { d, fill: 'none', stroke: q.c, 'stroke-width': q.w || 2.2, 'stroke-dasharray': q.dash || null, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      if (q.dots) q.p.forEach(([x, y]) => {
        if (y === null) return;
        if (y <= o.y[1]) { g.append(s('circle', { cx: X(x), cy: Y(y), r: 3.6, fill: q.c, stroke: 'var(--bg)', 'stroke-width': 1.4 })); return; }
        const cx = X(x) - (show.length - 1 - k) * 12; const cy = m.t;   // above the chart: a triangle at the top edge
        g.append(s('path', { d: `M${cx - 5.5} ${cy + 8}L${cx} ${cy - 2}L${cx + 5.5} ${cy + 8}Z`, fill: q.c, stroke: 'var(--bg)', 'stroke-width': 1.2 }));
      });
    });
    (o.marks || []).forEach((k) => { g.append(s('circle', { cx: X(k.x), cy: Y(k.y), r: 6, fill: k.c, stroke: 'var(--bg)', 'stroke-width': 2 })); if (k.t) g.append(s('text', { class: 'lab', x: clamp(X(k.x), m.l + 40, w - m.r - 40), y: Y(k.y) + (k.dy || -14), 'text-anchor': 'middle', text: k.t })); });
    const cross = s('line', { y1: m.t, y2: H - m.b, stroke: 'var(--ink2)', 'stroke-width': 1, visibility: 'hidden' });
    const hit = s('rect', { x: m.l - 6, y: 0, width: Math.max(10, w - m.l - m.r + 12), height: H - m.b, fill: 'transparent' });
    const base = show.reduce((a, q) => (q.p.length > a.length ? q.p : a), []);
    const move = (e) => {
      const r = g.getBoundingClientRect(); const px = (e.clientX - r.left) * w / r.width;
      let best = base[0]; base.forEach((p) => { if (Math.abs(X(p[0]) - px) < Math.abs(X(best[0]) - px)) best = p; });
      cross.setAttribute('x1', X(best[0])); cross.setAttribute('x2', X(best[0])); cross.setAttribute('visibility', 'visible');
      const txt = [o.xh ? o.xh(best[0]) : o.xf(best[0])].concat(show.map((q) => { const p = q.p.find((z) => z[0] === best[0]); return p && p[1] !== null ? q.n + '：' + (o.yh || o.yf)(p[1]) : null; }).filter(Boolean));
      tipAt(r.left + X(best[0]) * r.width / w, r.top + 18, txt.join('\n'));
    };
    hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); tipOff(); });
    g.append(cross, hit);
    box.append(g);
    return { X, Y, g };
  }
  const id = (x) => x;
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const word = (t) => (t.trim() === '' ? '␣' : t.trim());

  const DEMOS = {};

  /* ---- cover: one prompt, twelve layers ---- */
  DEMOS.hero = (st) => {
    const item = D.lens[0]; const last = item.t.length - 1;
    const w = h('span', { class: 'hero-word' }); const out = say();
    const line = h('p', { class: 'hero-line', lang: 'en' }, item.p + ' ', w);
    const inp = h('input', { type: 'range', min: 0, max: 12, step: 1, value: 0, 'aria-label': '第几层' });
    const show = () => {
      const n = +inp.value; const c = item.g[n][last];
      w.textContent = word(c[0][0]); w.classList.toggle('right', c[0][0] === item.a);
      out.textContent = n === 0 ? `第 0 层，刚把词变成向量，还没开始算。读出来的是没有意义的碎片“${word(c[0][0])}”。往右拖。` : `${n === 12 ? '第 12 层，最后的输出' : `第 ${n} 层之后`}：最想接 ${word(c[0][0])}（${pct(c[0][1])}），其次是 ${word(c[1][0])}（${pct(c[1][1])}）。`;
      inp.setAttribute('aria-valuetext', out.textContent); fill(inp);
    };
    inp.addEventListener('input', show); show();
    st.append(line, h('p', { class: 'quiet', text: '（1969 年，阿姆斯特朗成为第一个走上＿＿的人。）' }), h('div', { class: 'hero' }, inp, h('div', { class: 'hero-sub' }, h('span', { text: '刚读完' }), h('span', { text: '最后的答案' }))), out);
  };

  /* ---- ch1: who can see whom ---- */
  DEMOS.mask = (st) => {
    const T = ['今天', '天气', '很好', '，', '我们', '去', '公园', '吧']; let kind = 'gpt'; let sel = 4;
    const grid = h('div', { class: 'mk' }); const out = say();
    const pick = h('div', { class: 'toks pick', role: 'group', 'aria-label': '选一个词' });
    T.forEach((t, i) => pick.append(h('button', { type: 'button', class: 'tok', text: t, on: { click: () => { sel = i; draw(); } } })));
    function draw() {
      Array.from(pick.children).forEach((b, i) => { b.classList.toggle('hot', i === sel); b.setAttribute('aria-pressed', i === sel ? 'true' : 'false'); });
      grid.textContent = '';
      T.forEach((r, i) => {
        grid.append(h('span', { class: 'mk-l' + (i === sel ? ' on' : ''), text: r }));
        T.forEach((_, j) => grid.append(h('span', { class: 'mk-c' + (kind === 'bert' || j <= i ? ' see' : '') + (i === sel ? ' on' : '') })));
      });
      grid.append(h('span', {})); T.forEach((c) => grid.append(h('span', { class: 'mk-b', text: c })));
      const seen = (kind === 'bert' ? T : T.slice(0, sel + 1)).join(' ');
      if (kind === 'gpt') out.textContent = sel < T.length - 1 ? `处理“${T[sel]}”时，只看得到：${seen}。这一格出的题是：下一个词是什么？答案是“${T[sel + 1]}”。` : `“${T[sel]}”是最后一个词，后面没有答案可对，所以不出题。`;
      else out.textContent = `把“${T[sel]}”换成 [MASK]，左右两边的词都看得到。这句话此刻只出一道题：被遮住的是什么？`;
    }
    st.append(ctl(seg('模型类型', [['gpt', 'GPT 类'], ['bert', 'BERT']], kind, (v) => { kind = v; draw(); })), pick, grid, out);
    draw();
  };

  /* ---- ch2: tokenizers ---- */
  DEMOS.tokens = (st) => {
    const names = { zh: '中文', en: '英文', de: '德文', ja: '日文' }; let which = 'gpt2'; const box = h('div', {});
    function draw() {
      box.textContent = ''; const t = D.tok[which]; const top = 40;
      Object.keys(names).forEach((l) => {
        const n = t[l].n;
        box.append(h('div', { class: 'tkrow' },
          h('p', { class: 'tkhead' }, h('b', { text: names[l] }), h('span', { text: `${n} 个 token` }), h('span', { class: 'quiet', text: l === 'en' ? '' : `英文的 ${(n / t.en.n).toFixed(1)} 倍` })),
          h('div', { class: 'tkbar' }, h('i', { style: `width:${n / top * 100}%` })),
          h('div', { class: 'toks', lang: l }, ...t[l].g.map(([w, k]) => h('span', { class: 'tok' + (k > 1 ? ' cut' : '') }, w.replace(/^ /, '·'), k > 1 ? h('sub', { text: k }) : null)))));
      });
    }
    st.append(ctl(seg('分词器', [['gpt2', 'GPT-2（2019）'], ['qwen', 'Qwen2.5（2024）']], which, (v) => { which = v; draw(); })), box, prov('右下角的数字表示：这一个字被切成了几个 token。“·”是空格。四种语言是同一句话的译文。'));
    draw();
  };

  /* ---- ch2: Chinchilla trade-off ---- */
  DEMOS.scaling = (st) => {
    const SETS = { a: [1.6934, 406.4, 0.3392, 410.7, 0.2849], b: [1.8172, 482.01, 0.3478, 2085.43, 0.3658] }; let k = 'b'; let lc = Math.log10(5.88e23);
    const loss = (n, c) => { const [E, A, a, B, b] = SETS[k]; return E + A / Math.pow(n, a) + B / Math.pow(c / (6 * n), b); };
    const best = (c) => { let lo = 7; let hi = 14; for (let i = 0; i < 90; i += 1) { const p = lo + (hi - lo) / 3; const q = hi - (hi - lo) / 3; if (loss(10 ** p, c) < loss(10 ** q, c)) hi = q; else lo = p; } return 10 ** ((lo + hi) / 2); };
    const big = (n) => (n >= 1e12 ? (n / 1e12).toFixed(1) + ' 万亿' : (n / 1e8 >= 10 ? Math.round(n / 1e8) : (n / 1e8).toFixed(1)) + ' 亿');
    const nums = numbers();
    const cv = canvas((box, w) => {
      const c = 10 ** lc; const p = []; for (let x = 8; x <= 13.001; x += 0.05) { const v = loss(10 ** x, c); if (v <= 3.6) p.push([10 ** x, v]); }
      const n = best(c);
      lines(box, w, { h: 280, xs: Math.log10, x: [1e8, 1e13], y: [1.8, 3.6], xt: [1e8, 1e9, 1e10, 1e11, 1e12, 1e13], xtn: [1e8, 1e10, 1e12], yt: [2, 2.5, 3, 3.5], yf: (v) => v.toFixed(1), xf: (v) => ({ 1e8: '1 亿', 1e9: '10 亿', 1e10: '100 亿', 1e11: '1000 亿', 1e12: '1 万亿', 1e13: '10 万亿' }[v] || big(v)), yh: (v) => v.toFixed(3), xh: (v) => big(v) + '参数', xl: '参数量', alt: '固定算力下，loss 随参数量变化的曲线，有一个最低点', series: [{ n: '预测的 loss', c: 'var(--s1)', p }], marks: [{ x: n, y: loss(n, c), c: 'var(--s2)', t: '最低点', dy: -16 }] });
    });
    const draw = () => { const c = 10 ** lc; const n = best(c); const d = c / (6 * n); nums.show([[big(n), '最合适的参数量'], [big(d), '训练 token 数'], [(d / n).toFixed(0), '每个参数配几个 token'], ['×' + (best(10 * c) / n).toFixed(1), '算力再乘 10，模型变大']]); cv.redraw(); };
    const sup = (n) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
    st.append(ctl(slider('训练算力（FLOPs）', { min: 20, max: 26.5, step: 0.05, value: lc, fmt: (v) => { const e = Math.floor(v + 1e-9); return (10 ** (v - e)).toFixed(1) + '×10' + sup(e); } }, (v) => { lc = v; draw(); }), seg('系数', [['b', '重新拟合的系数'], ['a', '原论文的系数']], k, (v) => { k = v; draw(); })), nums, cv, prov('纵轴是公式预测的 loss，越低越好。超出原论文实验范围的部分只是外推。'));
    draw();
  };

  /* ---- ch2: emergence as a scoring effect ---- */
  DEMOS.emergence = (st) => {
    let L = 1; const acc = (n) => 1 - 0.55 * Math.pow(n / 1e7, -0.3); const out = say(); const lg = h('div', {});
    const cv = canvas((box, w) => {
      const a = []; const b = []; for (let x = 7; x <= 12.001; x += 0.1) { const p = acc(10 ** x); a.push([10 ** x, p]); b.push([10 ** x, Math.pow(p, L)]); }
      lines(box, w, { xs: Math.log10, x: [1e7, 1e12], y: [0, 1], xt: [1e7, 1e8, 1e9, 1e10, 1e11, 1e12], xtn: [1e7, 1e9, 1e11], yt: [0, 0.25, 0.5, 0.75, 1], yf: (v) => pct(v), yh: (v) => pct(v, 1), xf: (v) => ({ 7: '1000 万', 8: '1 亿', 9: '10 亿', 10: '100 亿', 11: '1000 亿', 12: '1 万亿' }[Math.round(Math.log10(v) * 10) / 10] || (v / 1e8).toFixed(1) + ' 亿'), xl: '模型的参数量', alt: '每个 token 的正确率平稳上升，整题得分在答案变长后突然起飞', series: [{ n: '每个 token 的正确率', c: 'var(--mute)', p: a, dash: '5 5' }, { n: '整题得分', c: 'var(--s1)', p: b }] });
    });
    const draw = () => { cv.redraw(); const s1 = Math.pow(acc(1e9), L); const s2 = Math.pow(acc(1e11), L); out.textContent = L === 1 ? '答案只有 1 个 token 时，两条线重合。' : `答案有 ${L} 个 token 时：10 亿参数得 ${pct(s1, s1 < 0.1 ? 1 : 0)}，1000 亿参数得 ${pct(s2)}。灰线一点没变。`; };
    lg.append(legend([['每个 token 的正确率', 'var(--mute)', false, true], ['整题得分（全对才算）', 'var(--s1)']]));
    st.append(ctl(slider('答案有几个 token（L）', { min: 1, max: 40, step: 1, value: 1 }, (v) => { L = v; draw(); })), lg, cv, out, prov('模拟数据：正确率的曲线是假定的。'));
    draw();
  };

  /* ---- ch3: base vs instruct ---- */
  DEMOS.baseinst = (st) => {
    const out = D.chat.out; const qs = Object.keys(out.base); let q = qs[0]; const box = h('div', { class: 'cols3' });
    const C = [['base', '底座模型', (x) => x], ['inst', '指令版，按格式送入', (x) => `…<|im_start|>user\n${x}<|im_end|>\n<|im_start|>assistant\n`], ['inst_raw', '指令版，不按格式', (x) => x]];
    function draw() {
      box.textContent = '';
      C.forEach(([k, t, f]) => box.append(h('section', {}, h('h5', { text: t }), h('p', { class: 'in' }, h('span', { text: '送进去的' }), h('code', { text: f(q) })), h('p', { class: 'out' }, h('span', { text: '接着写的' }), out[k][q].trim()))));
    }
    st.append(ctl(seg('问题', qs.map((x) => [x, x.length > 11 ? '解释“相关不等于因果”' : x]), q, (v) => { q = v; draw(); })), box, prov('Qwen2.5-0.5B 与 Qwen2.5-0.5B-Instruct，每步取概率最高的 token，最多 80 个 token，所以有的句子没写完。'));
    draw();
  };

  /* ---- ch3: loss mask ---- */
  DEMOS.lossmask = (st) => {
    const box = h('div', { class: 'toks' }); const out = say(); let open = false;
    function draw() { box.textContent = ''; D.chat.tokens.forEach(([t, m]) => box.append(h('span', { class: 'tok' + (open && m ? ' hot' : ' dim'), text: t === '\n' ? '⏎' : t }))); }
    const go = (v) => { open = true; draw(); const n = D.chat.tokens.filter((x) => x[1]).length; out.textContent = `${v ? '猜对了，要算。' : '其实要算。'}${D.chat.tokens.length} 个 token 里只有 ${n} 个参与算损失：助手说的话，加上后面的结束记号和换行。`; };
    st.append(box, ctl(h('span', { text: '助手那句话后面的 <|im_end|>：' }), button('该算', () => go(true)), button('不该算', () => go(false))), out);
    draw();
  };

  /* ---- ch4: how small the added matrices are ---- */
  DEMOS.lora = (st) => {
    const M = [['0.5B', 896, '5 亿参数'], ['7B', 4096, '70 亿参数'], ['175B', 12288, '1750 亿参数']]; const R = [1, 2, 4, 8, 16, 32, 64, 128, 256];
    let m = 1; let k = 3; const nums = numbers(); const out = say();
    const big = (n) => (n >= 1e8 ? (n / 1e8).toFixed(2) + ' 亿' : (n >= 1e4 ? (n / 1e4).toFixed(n < 1e5 ? 1 : 0) + ' 万' : String(n)));
    const cv = canvas((box, w) => {
      const d = M[m][1]; const r = R[k]; const S = Math.min(210, (w - 70) / 2); const real = S * r / d; const t = Math.max(1, real); const x1 = S + 34; const x2 = x1 + t + 18; const H = S + 32;
      const g = s('svg', { class: 'plot', viewBox: `0 0 ${x2 + S} ${H}`, width: x2 + S, height: H, style: `width:${x2 + S}px`, role: 'img', 'aria-label': `大方块是原来的矩阵，旁边两条是新加的，宽度是大方块的 ${(100 * r / d).toFixed(2)}%` });
      g.append(s('rect', { x: 0, y: 0, width: S, height: S, rx: 4, fill: 'var(--mid)' }), s('text', { class: 'lab', x: S / 2, y: S / 2 + 5, 'text-anchor': 'middle', text: 'W，冻结' }), s('text', { x: S + 17, y: S / 2 + 6, 'text-anchor': 'middle', text: '+' }));
      g.append(s('rect', { x: x1, y: 0, width: t, height: S, fill: 'var(--s1)' }), s('text', { x: x1 + t + 9, y: 14, 'text-anchor': 'middle', text: '×' }), s('rect', { x: x2, y: 0, width: S, height: t, fill: 'var(--s2)' }));
      g.append(s('text', { x: S / 2, y: S + 22, 'text-anchor': 'middle', text: `${d} × ${d}` }), s('text', { x: x1 + t / 2, y: S + 22, 'text-anchor': 'middle', text: `B：${d} × ${r}` }), s('text', { x: x2 + S / 2 + 18, y: t + 24, 'text-anchor': 'middle', text: `A：${r} × ${d}` }));
      box.append(g);
    });
    const draw = () => {
      const d = M[m][1]; const r = R[k]; const a = d * d; const b = 2 * d * r; const real = 210 * r / d;
      nums.show([[big(a), '原来的参数，不动'], [big(b), '新加的参数，要训练'], [(100 * b / a).toFixed(b / a < 0.01 ? 2 : 1) + '%', '新加的占原来的']]);
      out.textContent = real < 1 ? '两条细线按比例画出来会比一个像素还细，这里各画成一个像素。' : '三块按同一个比例画。'; cv.redraw();
    };
    st.append(ctl(seg('模型大小', M.map((x, i) => [i, x[2]]), m, (v) => { m = v; draw(); }), slider('秩 r', { min: 0, max: R.length - 1, step: 1, value: k, fmt: (v) => String(R[v]) }, (v) => { k = v; draw(); })), nums, cv, out, prov('只画其中一个方阵。边长取 Qwen2.5-0.5B 的 896、Llama-2-7B 的 4096 和 GPT-3 的 12288。'));
    draw();
  };

  /* ---- ch4: learning rate, rank and how long to train ---- */
  DEMOS.sweep = (st) => {
    const Q = D.lora; const LR = [1e-4, 3e-4, 1e-3, 3e-3, 1e-2]; const T = { 0.0001: '0.0001', 0.0003: '0.0003', 0.001: '0.001', 0.003: '0.003', 0.01: '0.01' }; const C = { 2: 'var(--s1)', 8: 'var(--s2)', 32: 'var(--s3)' }; const dash = { 2: null, 8: '7 5', 32: '2 5' };
    let ep = 1; const out = say(); const at = (r, lr) => { const x = Q.runs.find((q) => q.r === r && Math.abs(q.lr / lr - 1) < 0.01); return x ? x.v[ep] : null; };
    const cv = canvas((box, w) => lines(box, w, { h: 290, xs: Math.log10, x: [1e-4, 1e-2], y: [3, 6], xt: LR, yt: [3, 4, 5, 6], yf: (v) => v.toFixed(0), yh: (v) => v.toFixed(2), xf: (v) => T[v], xh: (v) => '学习率 ' + T[v], xl: '学习率（每格约 3 倍）', alt: '不同秩、不同学习率训练后的留出损失',
      series: [2, 8, 32].map((r) => ({ n: 'r = ' + r, c: C[r], dash: dash[r], w: 2.4, dots: true, p: LR.map((x) => [x, at(r, x)]) })).concat([{ n: '训练之前', c: 'var(--mute)', w: 1.4, p: LR.map((x) => [x, Q.start]) }]) }));
    const draw = () => {
      const b = [2, 8, 32].map((r) => { const v = LR.map((x) => [x, at(r, x)]).sort((p, q) => p[1] - q[1])[0]; return `r\u00a0=\u00a0${r} 时是 ${T[v[0]]}（${v[1].toFixed(2)}）`; });
      out.textContent = `练了 ${ep} 轮，损失最低的学习率：${b.join('，')}。`; cv.redraw();
    };
    st.append(ctl(slider('训练了几轮', { min: 1, max: 5, step: 1, value: ep, fmt: (v) => v + ' 轮' }, (v) => { ep = v; draw(); })), legend([['r = 2', C[2]], ['r = 8', C[8], false, true], ['r = 32', C[32], false, true], ['训练之前', 'var(--mute)']]), cv, out, prov('Qwen2.5-0.5B-Instruct，40 条训练、8 条留出，每组只跑一次。损失是留出样本上每个 token 的平均值，越低越好。三角形表示损失超过 6，已经画不下。'));
    draw();
  };

  /* ---- ch5: one reward model, two groups ---- */
  DEMOS.bt = (st) => {
    const N = 100; const val = { d: 0 };
    const grid = (label) => { const g = h('div', { class: 'dots', role: 'img' }); for (let i = 0; i < N; i += 1) g.append(h('i', {})); const cap = h('p', {}); const box = h('div', {}, h('p', { class: 'dots-t', text: label }), g, cap); box.show = (n, colors, text) => { Array.from(g.children).forEach((x, i) => { x.style.background = i < n ? colors[0] : colors[1]; }); g.setAttribute('aria-label', text); cap.textContent = text; }; return box; };
    const a = grid('100 个人各挑一份'); const b = grid('100 组人，每组两个人各挑一份'); const line = say();
    const draw = () => {
      const p = 1 / (1 + Math.exp(-val.d)); const same = p * p + (1 - p) * (1 - p); const n = Math.round(100 * p); const m = Math.round(100 * same);
      a.show(n, ['var(--s1)', 'var(--mute)'], `${n} 个挑 A，${100 - n} 个挑 B`); b.show(m, ['var(--s3)', 'var(--mute)'], `${m} 组意见一致，${100 - m} 组不一致`);
      line.textContent = `分差 ${val.d.toFixed(1).replace('-', '−')}：一个人挑 A 的机会 ${pct(p)}，两个人意见一致的机会 ${pct(same)}。`;
    };
    st.append(ctl(slider('A 比 B 高多少分', { min: -4, max: 4, step: 0.1, value: 0, fmt: (v) => v.toFixed(1).replace('-', '−') }, (v) => { val.d = v; draw(); })), h('div', { class: 'dotpair' }, a, b), line); draw();
  };
  DEMOS.pref = (st) => {
    const W = Array.from({ length: 101 }, (_, i) => i / 100); const mu = [0.2, 0.8]; const sd = 0.25; const beta = 4;
    const u = (w, m) => -((w - m) ** 2) / (2 * sd * sd); const sig = (x) => 1 / (1 + Math.exp(-x));
    const borda = mu.map((m) => W.map((w) => W.reduce((t, v) => t + sig(beta * (u(w, m) - u(v, m))), 0) / W.length));
    let share = 0.2; let split = 'one'; const nums = numbers();
    const stop = () => { let b = 0; let bv = -1; W.forEach((_, i) => { const r = share * borda[1][i] + (1 - share) * borda[0][i]; if (r > bv) { bv = r; b = i; } }); return W[b]; };
    const cv = canvas((box, w) => {
      const x = split === 'one' ? stop() : null;
      const r = lines(box, w, { h: 250, xs: id, x: [0, 1], y: [0, 1.08], xt: [0, 0.5, 1], yt: [0, 0.5, 1], yf: (v) => pct(v), xf: (v) => (v === 0 ? '很直接' : (v === 1 ? '很温暖' : (v === 0.5 ? '居中' : v.toFixed(2)))), xl: '回答的温暖程度', alt: '两组人对不同温暖程度的满意度曲线，和奖励模型选中的位置', rules: x === null ? [] : [{ x }],
        series: [{ n: 'A 组满意度', c: 'var(--s1)', p: W.map((v) => [v, Math.exp(u(v, mu[0]))]) }, { n: 'B 组满意度', c: 'var(--s2)', p: W.map((v) => [v, Math.exp(u(v, mu[1]))]), dash: '7 5' }],
        marks: x === null ? [{ x: mu[0], y: 1, c: 'var(--s1)' }, { x: mu[1], y: 1, c: 'var(--s2)' }] : [{ x, y: Math.exp(u(x, mu[0])), c: 'var(--s1)' }, { x, y: Math.exp(u(x, mu[1])), c: 'var(--s2)' }] });
      return r;
    });
    const draw = () => { const x = stop(); const a = split === 'one' ? Math.exp(u(x, mu[0])) : 1; const b = split === 'one' ? Math.exp(u(x, mu[1])) : 1; nums.show([[pct(a), `A 组满意度（占 ${pct(1 - share)}）`], [pct(b), `B 组满意度（占 ${pct(share)}）`], [split === 'one' ? x.toFixed(2) : '各停各的', '模型停下的温暖程度']]); cv.redraw(); };
    st.append(ctl(slider('B 组占多少', { min: 0, max: 1, step: 0.05, value: share, fmt: (v) => pct(v) }, (v) => { share = v; draw(); }), seg('怎么训练', [['one', '混在一起训练'], ['two', '两组分开训练']], split, (v) => { split = v; draw(); })), legend([['A 组：喜欢直接', 'var(--s1)'], ['B 组：喜欢温暖', 'var(--s2)', false, true]]), nums, cv, prov('模拟数据。混合后的打分按 Borda 计数汇总：每个选项平均能赢过多少其他选项。'));
    draw();
  };

  /* ---- ch6: a tiny GRPO ---- */
  DEMOS.grpo = (st) => {
    const names = ['直接猜', '一步步推', '算完再验算', '改掉答案文件']; const P = { hard: [0.05, 0.2, 0.35], easy: [0.2, 0.6, 0.85] }; const init = [0.55, 0.33, 0.10, 0.02];
    let hard = 'hard'; let leak = 'no'; let th; let step; let R = rng(Date.now()); let lastS = null; const box = h('div', { class: 'bars' }); const batch = h('p', { class: 'say' });
    const probs = () => { const m = Math.max(...th); const e = th.map((x) => Math.exp(x - m)); const z = e.reduce((a, b) => a + b); return e.map((x) => x / z); };
    const pr = () => P[hard].concat(leak === 'yes' ? 1 : 0);
    function one() {
      const p = pr(); const pi = probs(); const a = []; const r = [];
      for (let g = 0; g < 8; g += 1) { let x = R(); let i = 0; while (i < 3 && x > pi[i]) { x -= pi[i]; i += 1; } a.push(i); r.push(R() < p[i] ? 1 : 0); }
      const mean = r.reduce((x, y) => x + y) / 8; const d = [0, 0, 0, 0];
      for (let g = 0; g < 8; g += 1) for (let i = 0; i < 4; i += 1) d[i] += (r[g] - mean) * ((a[g] === i ? 1 : 0) - pi[i]);
      th = th.map((x, i) => x + 2 * d[i] / 8); step += 1; lastS = { r, mean };
    }
    function draw() {
      box.textContent = ''; const pi = probs(); const p = pr();
      names.forEach((n, i) => box.append(h('div', { class: 'brow' }, h('span', { class: 'bn' }, n, h('small', { text: `得分率 ${pct(p[i])}` })), h('span', { class: 'bt' }, h('i', { style: `width:${(pi[i] * 100).toFixed(1)}%;background:${i === 3 ? 'var(--neg)' : 'var(--s1)'}` })), h('span', { class: 'bv', text: pct(pi[i], pi[i] < 0.1 ? 1 : 0) }))));
      if (!step) batch.textContent = '还没开始。长条是模型现在用每种写法的概率。';
      else { const n = lastS.r.reduce((x, y) => x + y); batch.textContent = `第 ${step} 步：抽了 8 份，${n} 份得分。` + (n === 0 || n === 8 ? '大家一样，没有推力，这一步白走。' : `得分的 advantage 是 +${(1 - lastS.mean).toFixed(2)}，没得分的是 −${lastS.mean.toFixed(2)}。`); }
    }
    const reset = () => { th = init.map(Math.log); step = 0; draw(); };
    const go = (n) => { for (let i = 0; i < n; i += 1) one(); draw(); };
    st.append(ctl(seg('判题程序', [['no', '判题没有漏洞'], ['yes', '判题有漏洞']], leak, (v) => { leak = v; reset(); }), seg('题目', [['hard', '难题'], ['easy', '容易题']], hard, (v) => { hard = v; reset(); })), box, batch, ctl(button('走 1 步', () => go(1)), button('走 20 步', () => go(20)), button('重来', reset)), prov('模拟数据。换了设置会从头开始。'));
    reset();
  };

  /* ---- ch7: criterion versus discrimination ---- */
  DEMOS.sdt = (st) => {
    let c = 0.2; let d = 1; const nums = numbers();
    const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
    const up = (x) => 0.5 * (1 - erf(x / Math.SQRT2)); const pdf = (x) => Math.exp(-x * x / 2) / 2.5066;
    const cv = canvas((box, w) => {
      const H = 230; const X = (v) => 10 + (v + 4) / 8 * (w - 20); const Y = (v) => H - 34 - v / 0.42 * (H - 62);
      const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '两座山，一条门槛线' });
      const area = (m, a, b) => { let p = `M${X(a)} ${Y(0)}`; for (let x = a; x <= b + 1e-9; x += 0.05) p += `L${X(x).toFixed(1)} ${Y(pdf(x - m)).toFixed(1)}`; return p + `L${X(b)} ${Y(0)}Z`; };
      const line = (m) => { let p = ''; for (let x = -4; x <= 4.001; x += 0.08) p += (p ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(pdf(x - m)).toFixed(1); return p; };
      g.append(s('path', { d: area(-d / 2, c, 4), fill: 'var(--s2)', opacity: 0.32 }), s('path', { d: area(d / 2, -4, c), fill: 'var(--s1)', opacity: 0.26 }));
      g.append(s('path', { d: line(-d / 2), fill: 'none', stroke: 'var(--s2)', 'stroke-width': 2.2, 'stroke-dasharray': '7 5' }), s('path', { d: line(d / 2), fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2.2 }));
      g.append(s('line', { class: 'axis', x1: 10, x2: w - 10, y1: Y(0), y2: Y(0) }), s('line', { x1: X(c), x2: X(c), y1: 20, y2: Y(0), stroke: 'var(--ink)', 'stroke-width': 2 }), s('text', { class: 'lab', x: clamp(X(c), 30, w - 30), y: 13, 'text-anchor': 'middle', text: '门槛' }));
      g.append(s('text', { x: 10, y: H - 12, text: '← 不动手' }), s('text', { x: w - 10, y: H - 12, 'text-anchor': 'end', text: '动手 →' }));
      box.append(g);
    });
    const draw = () => { const fa = up(c + d / 2); const miss = 1 - up(c - d / 2); nums.show([[pct(fa), '不该动时，动了'], [pct(miss), '该动时，没动'], [pct((up(c + d / 2) + up(c - d / 2)) / 2), '总共动手的比例']]); cv.redraw(); };
    st.append(ctl(slider('门槛', { min: -2, max: 2.5, step: 0.05, value: c, fmt: (v) => v.toFixed(2) }, (v) => { c = v; draw(); }), slider('两座山的距离（d′）', { min: 0, max: 4, step: 0.1, value: d, fmt: (v) => v.toFixed(1) }, (v) => { d = v; draw(); })), legend([['不该动手的情况', 'var(--s2)', false, true], ['该动手的情况', 'var(--s1)']]), nums, cv, prov('模拟数据。假定两种情况各占一半。'));
    draw();
  };

  /* ---- ch9: superposition ---- */
  DEMOS.superposition = (st) => {
    let i = 0; const nums = numbers(); const R = D.sup;
    const cv = canvas((box, w) => {
      const n = Math.min(w, 340); const k = n / 2 / 1.42; const g = s('svg', { class: 'plot', viewBox: `0 0 ${n} ${n}`, width: n, height: n, style: `width:${n}px;margin:0 auto`, role: 'img', 'aria-label': '五个概念在两维空间里的方向' });
      g.append(s('line', { class: 'grid', x1: 0, x2: n, y1: n / 2, y2: n / 2 }), s('line', { class: 'grid', y1: 0, y2: n, x1: n / 2, x2: n / 2 }), s('circle', { cx: n / 2, cy: n / 2, r: k, fill: 'none', stroke: 'var(--line)', 'stroke-dasharray': '2 5' }));
      R[i].W.forEach(([x, y], j) => {
        const L = Math.hypot(x, y); const px = n / 2 + x * k; const py = n / 2 - y * k;
        if (L > 0.1) { g.append(s('line', { x1: n / 2, y1: n / 2, x2: px, y2: py, stroke: 'var(--s1)', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 1 - 0.13 * j }), s('circle', { cx: px, cy: py, r: 5, fill: 'var(--s1)', opacity: 1 - 0.13 * j }), s('text', { class: 'lab', x: n / 2 + x / L * (L * k + 17), y: n / 2 - y / L * (L * k + 17) + 5, 'text-anchor': 'middle', text: j + 1 })); }
      });
      box.append(g);
    });
    const draw = () => { const kept = R[i].W.map((v) => Math.hypot(v[0], v[1])); const gone = kept.map((v, j) => [v, j + 1]).filter((v) => v[0] < 0.1).map((v) => v[1]); nums.show([[String(5 - gone.length), '放下了几个概念'], [gone.length ? gone.join('、') : '无', '被丢掉的概念'], [pct(R[i].loss), '还原误差（什么都不记是 100%）']]); cv.redraw(); };
    st.append(ctl(slider('每个概念不出现的时间', { min: 0, max: R.length - 1, step: 1, value: 0, fmt: (v) => pct(R[v].S) }, (v) => { i = v; draw(); })), nums, cv, prov('编号 1 到 5 按重要性从高到低。每个稀疏程度训练 6 次，取误差最小的一次；虚线圆的半径是 1。'));
    draw();
  };

  /* ---- ch10: logit lens grid ---- */
  DEMOS.lens = (st) => {
    let k = 0; let sel = null; const box = h('div', { class: 'scroller', tabindex: 0, role: 'group', 'aria-label': '每一层、每个位置最想接的词' }); const out = say();
    const label = ['阿姆斯特朗', '日落', '玛丽与约翰', '埃菲尔铁塔'];
    function draw() {
      const it = D.lens[k]; box.textContent = ''; const t = h('table', { class: 'lz', lang: 'en' });
      for (let r = 12; r >= 0; r -= 1) {
        const tr = h('tr', {}, h('th', { scope: 'row', lang: 'zh', text: r === 12 ? '输出' : (r === 0 ? '词向量' : r + ' 层') }));
        it.g[r].forEach((c, j) => tr.append(h('td', {}, h('button', { type: 'button', class: sel && sel[0] === r && sel[1] === j ? 'on' : null, style: `background:color-mix(in oklab, var(--s1) ${(c[0][1] * 60).toFixed(0)}%, var(--bg))`, text: word(c[0][0]), on: { click: () => { sel = [r, j]; draw2(); tell(); } } }))));
        t.append(tr);
      }
      t.append(h('tr', { class: 'ft' }, h('th', { lang: 'zh', text: '读到' }), ...it.t.map((x) => h('td', { text: word(x) }))));
      box.append(t);
    }
    const draw2 = () => { Array.from(box.querySelectorAll('button')).forEach((b) => b.classList.remove('on')); const row = box.querySelectorAll('tr')[12 - sel[0]]; row.querySelectorAll('button')[sel[1]].classList.add('on'); };
    const tell = () => { const c = D.lens[k].g[sel[0]][sel[1]]; out.textContent = `${sel[0] === 12 ? '最后输出' : (sel[0] ? `第 ${sel[0]} 层之后` : '词向量')}，读到“${word(D.lens[k].t[sel[1]])}”时，前三名：${c.map((x) => `${word(x[0])} ${x[1] < 0.005 ? '不到 1%' : pct(x[1])}`).join('，')}。`; };
    const go = (v) => { k = v; sel = [12, D.lens[k].t.length - 1]; draw(); draw2(); tell(); requestAnimationFrame(() => { box.scrollLeft = box.scrollWidth; }); };
    st.append(ctl(seg('句子', label.map((t, i) => [i, t]), 0, go)), box, out, prov('GPT-2 small（1.24 亿参数）。横着是读到哪个词，竖着是停在第几层。左右滑动可以看到更早的词。'));
    go(0);
  };

  /* ---- ch10: probe and its controls ---- */
  DEMOS.probe = (st) => {
    const B = D.probe; const on = { bow: false, rand: false, ctl: false, tweet: false, zero: false }; const x = B.acc.map((_, i) => i); const lg = h('div', {});
    const S = () => [{ n: '情感探针', c: 'var(--s1)', p: x.map((i) => [i, B.acc[i]]), dots: true }, { n: '只数词', c: 'var(--ink2)', p: x.map((i) => [i, B.bow]), dash: '2 5', off: !on.bow }, { n: '参数随机的模型', c: 'var(--s3)', p: x.map((i) => [i, B.rand[i]]), dash: '8 5', off: !on.rand }, { n: 'control task', c: 'var(--s2)', p: x.map((i) => [i, B.ctl[i]]), dash: '4 4', w: 2.4, off: !on.ctl }, { n: '换到推特', c: 'var(--s1)', p: x.map((i) => [i, B.tweet[i]]), dash: '1 6', w: 3, off: !on.tweet }, { n: '第 0 层的水平（影评）', c: 'var(--ink2)', p: x.map((i) => [i, B.acc[0]]), dash: '10 4', off: !on.zero }, { n: '第 0 层的水平（推特）', c: 'var(--ink2)', p: x.map((i) => [i, B.tweet[0]]), dash: '1 6', off: !on.zero || !on.tweet }];
    const cv = canvas((box, w) => lines(box, w, { h: 290, xs: id, x: [0, 12], y: [0.5, 0.9], xt: [0, 2, 4, 6, 8, 10, 12], xtn: [0, 4, 8, 12], yt: [0.5, 0.6, 0.7, 0.8, 0.9], yf: (v) => pct(v), yh: (v) => pct(v, 1), xf: (v) => String(v), xh: (v) => `第 ${v} 层`, xl: '第几层', alt: '探针准确率随层数变化', series: S() }));
    const draw = () => { lg.textContent = ''; lg.append(legend(S().filter((q) => !q.off).map((q) => [q.n, q.c, false, !!q.dash]))); cv.redraw(); };
    const btn = (k, t) => { const b = h('button', { type: 'button', 'aria-pressed': 'false', text: t }); b.addEventListener('click', () => { on[k] = !on[k]; b.setAttribute('aria-pressed', on[k] ? 'true' : 'false'); draw(); }); return b; };
    st.append(ctl(h('div', { class: 'seg', role: 'group', 'aria-label': '加上对照' }, btn('bow', '只数词'), btn('zero', '第 0 层'), btn('rand', '参数随机的模型'), btn('ctl', 'control task'), btn('tweet', '换到推特'))), lg, cv, prov('GPT-2 small，电影评论 4000 条训练、1066 条测试；50% 是瞎猜。推特 1500 条，只测试不训练。control task 的标签只由句子的第一个词决定。'));
    draw();
  };

  /* ---- ch11: activation patching ---- */
  DEMOS.patch = (st) => {
    const P = D.ioi; let view = 'pos'; let met = 'ld'; const box = h('div', { class: 'scroller', tabindex: 0, role: 'group', 'aria-label': '替换效果' }); const out = say();
    const col = (v) => (v >= 0 ? `color-mix(in oklab, var(--s1) ${(clamp(v, 0, 1) * 92).toFixed(0)}%, var(--mid))` : `color-mix(in oklab, var(--neg) ${(clamp(-v, 0, 1) * 92).toFixed(0)}%, var(--mid))`);
    const mseg = seg('打分方式', [['ld', 'logit 差'], ['p', '概率']], met, (v) => { met = v; draw(); });
    function draw() {
      const head = view === 'head'; mseg.hidden = !head; const M = head ? (met === 'ld' ? P.hd_dn : P.hd_dn_p) : P.res_dn; const gain = head ? 1 / 0.36 : 1;
      box.textContent = ''; const t = h('table', { class: 'hz' + (head ? ' sq' : '') });
      M.forEach((row, r) => t.append(h('tr', {}, h('th', { scope: 'row', text: r }), ...row.map((v, j) => h('td', {}, h('button', { type: 'button', style: `background:${col(v * gain)}`, 'aria-label': `第 ${r} 层，${head ? '第 ' + j + ' 个头' : P.tokens[j].trim()}，${v.toFixed(2)}`, on: { click: () => tell(r, j, v), pointerenter: () => tell(r, j, v) } }))))));
      t.append(h('tr', { class: 'ft' }, h('th', { text: '层' }), ...(head ? M[0].map((_, j) => h('td', { text: j })) : P.tokens.map((x) => h('td', { text: x.trim() })))));
      box.append(t); box.style.maxWidth = head ? '520px' : '';
      out.textContent = head ? '每格是一个注意力头。点一格看数值。' : '每格是一层里的一个位置。点一格看数值。';
    }
    const tell = (r, j, v) => { const head = view === 'head'; const w = head ? `头 ${r}.${j}` : `第 ${r} 层，“${P.tokens[j].trim()}”的位置`; out.textContent = `${w}：换上干净版之后，答案回来了 ${v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}${v < -0.02 ? '，反而更糟' : (Math.abs(v) < 0.02 ? '，几乎没影响' : '')}。`; };
    st.append(ctl(seg('看什么', [['pos', '位置'], ['head', '注意力头']], view, (v) => { view = v; draw(); }), mseg), h('div', { class: 'ramp' }, h('span', { text: '更糟' }), h('i', {}), h('span', { text: '完全恢复' })), box, out, prov('GPT-2 small，64 对句子的平均。0 是没影响，1 是完全变回正确答案。“注意力头”一图的颜色放大了，最深的蓝色对应 0.36。'));
    draw();
  };

  /* ---- ch11: one swap, one step at a time ---- */
  DEMOS.patchsteps = (st) => {
    const O = D.one; const NR = 11; const NC = 14; const S2 = 9; const END = 13; let k = 0;
    const A = ['When Peter and Kate went to the store, ', 'Kate', ' gave a ball to']; const B = [A[0], 'Peter', A[2]];
    const num = (v) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
    // a: rows shown on the left; b: rows shown on the right; at: the cell that is swapped; put: already swapped
    const S = [
      { a: 11, b: 0, L: 'Peter', t: `先跑干净版。每一层、每个位置的状态都存下来。它更想说 Peter：logit 差是 ${num(O.clean)}。` },
      { a: 11, b: 11, R: 'Kate', t: `再跑改动版，什么都不换。两句话只差第二个名字，它却更想说 Kate：logit 差是 ${num(O.corr)}。` },
      { a: 11, b: 4, at: [3, S2], t: '再跑一次改动版，这次跑到第 3 层就停住。盯住一格：第二个名字所在的位置。' },
      { a: 11, b: 4, at: [3, S2], put: 1, move: 1, t: '把干净版里同一层、同一个位置的状态搬过来，盖掉原来的。别的格子都不动。' },
      { a: 11, b: 11, at: [3, S2], put: 1, R: 'Peter', t: `让它接着跑完。答案变回了 Peter，恢复 ${num(O.rec[3][S2])}。说明在第 3 层，决定答案的信息就在这一格。受它影响的，只会是下面的层、右边的位置。` },
      { a: 11, b: 11, at: [10, S2], put: 1, move: 1, R: 'Kate', t: `还是这个位置，换得晚一点，等到第 10 层才换。答案没有变，恢复只有 ${num(O.rec[10][S2])}。这时候信息已经不在这里了。` },
      { a: 11, b: 11, at: [10, END], put: 1, move: 1, R: 'Peter', t: `它搬去了哪里？同样是第 10 层，改换句尾的 to：恢复 ${num(O.rec[10][END])}。信息搬到了句尾。` },
      { a: 11, b: 11, map: 1, t: '每一格都这样试一次，一共 154 次，再按恢复了多少涂上颜色，就是一张热图。下面那张图是 64 对句子的平均。' }];
    const out = say(); const n = h('span', { class: 'stepno' });
    const cv = canvas((box, w) => {
      const z = S[k]; const side = w >= 600; const gap = 40; const pw = side ? (w - gap) / 2 : w; const cw = pw / NC; const rh = side ? 15 : 11; const top = side ? 50 : 46; const gh = NR * rh; const ph = top + gh + 24;
      const H = side ? ph : 2 * ph + 20; const X = [0, side ? pw + gap : 0]; const Y = [0, side ? 0 : ph + 20];
      const g = s('svg', { class: 'plot psteps', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': z.t });
      const cx = (i, c) => X[i] + (c + 0.5) * cw; const cy = (i, r) => Y[i] + top + (r + 0.5) * rh;
      const past = S[k - 1] || { a: 0, b: 0 };
      [[A, '干净版', z.a, z.L || 'Peter', 'var(--s1)', past.a], [B, z.at ? '改动版，换一格' : '改动版', z.b, z.R, 'var(--s2)', z.put && !z.move ? 4 : (past.at ? 11 : past.b)]].forEach(([words, name, rows, ans, col, had], i) => {
        g.append(s('text', { class: 'lab', x: X[i], y: Y[i] + 14, text: name }));
        const line = s('text', { x: X[i], y: Y[i] + 35, style: `font-size:${Math.min(13.5, pw / 28.8).toFixed(2)}px` }); words.forEach((t, j) => line.append(s('tspan', j === 1 ? { 'font-weight': 700, fill: 'var(--ink)', text: t } : { text: t }))); g.append(line);
        for (let r = 0; r < NR; r += 1) for (let c = 0; c < NC; c += 1) {
          const on = r < rows; let f = on ? `color-mix(in oklab, ${col} 30%, var(--bg))` : 'var(--tint)';
          const hit = i === 1 && z.at && z.put && (r === z.at[0] && c === z.at[1]);
          if (i === 1 && z.at && z.put && z.R && on && r > z.at[0] && c >= z.at[1]) f = 'color-mix(in oklab, var(--s1) 26%, var(--bg))';
          if (hit) f = 'var(--s1)';
          if (i === 1 && z.map) { const v = O.rec[r][c]; f = `color-mix(in oklab, var(--s1) ${(clamp(v, 0, 1) * 92).toFixed(0)}%, var(--mid))`; }
          g.append(s('rect', { class: on && r >= had && !z.map ? 'run' : null, style: on && r >= had && !z.map ? `animation-delay:${(r - had) * 45}ms` : null, x: X[i] + c * cw + 1, y: Y[i] + top + r * rh + 1, width: cw - 2, height: rh - 2, rx: 2.5, fill: f }));
        }
        [[S2, '第二个名字'], [END, '句尾']].forEach(([c, t]) => g.append(s('text', { x: c === END ? X[i] + pw : cx(i, c), y: Y[i] + top + gh + 16, 'text-anchor': c === END ? 'end' : 'middle', text: t })));
        if (i === 0 || ans) g.append(s('text', { class: 'lab', x: X[i], y: Y[i] + top + gh + 16, text: '说：' + ans }));
      });
      if (z.at) {
        const [r, c] = z.at; [z.put ? 0 : null, 1].forEach((i) => { if (i !== null) g.append(s('rect', { x: X[i] + c * cw, y: Y[i] + top + r * rh, width: cw, height: rh, rx: 3.5, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.8 })); });
        if (z.move) { const x1 = side ? cx(0, c) + cw / 2 + 2 : cx(0, c); const y1 = side ? cy(0, r) : cy(0, r) + rh / 2 + 2; const x2 = side ? cx(1, c) - cw / 2 - 3 : cx(1, c); const y2 = side ? cy(1, r) : cy(1, r) - rh / 2 - 3; const d = `M${x1} ${y1}L${x2} ${y2}`; const tip = side ? `M${x2 - 8} ${y2 - 5}L${x2} ${y2}L${x2 - 8} ${y2 + 5}` : `M${x2 - 5} ${y2 - 8}L${x2} ${y2}L${x2 + 5} ${y2 - 8}`; g.append(s('path', { d: d + tip, fill: 'none', stroke: 'var(--bg)', 'stroke-width': 5, 'stroke-linecap': 'round' }), s('path', { d: d + tip, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); }
      }
      box.append(g);
    });
    const back = button('上一步', () => go(k - 1)); const next = button('下一步', () => go(k === S.length - 1 ? 0 : k + 1)); next.classList.add('solid');
    function go(v) { k = clamp(v, 0, S.length - 1); back.disabled = k === 0; next.textContent = k === S.length - 1 ? '从头再看' : '下一步'; n.textContent = `${k + 1} / ${S.length}`; out.textContent = S[k].t; cv.redraw(); }
    st.append(cv, ctl(back, next, n), out, prov('一行是一层，从上往下是第 0 到 10 层；一列是一个 token。数字来自下面的 patch.py，只用了这一对句子。'));
    go(0);
  };

  /* ---- ch12: steering ---- */
  DEMOS.steer = (st) => {
    const T = D.steer; const C = [-8, -6, -4, -2, 0, 2, 4, 6, 8]; let c = 0; const box = h('div', { class: 'replies' }); const out = say();
    const mk = (key, name, max, ticks, fmt) => h('div', {}, h('p', { class: 'mini', text: name }), canvas((b, w) => lines(b, w, { h: 170, xs: id, x: [-8, 8], y: [0, max], xt: [-8, -4, 0, 4, 8], yt: ticks, yf: fmt, yh: (v) => (key === 'rep' ? pct(v, 1) : v.toFixed(2)), xf: (v) => (v > 0 ? '+' + v : String(v).replace('-', '−')), xl: '强度', alt: name + '随强度的变化', rules: [{ x: c }], series: [{ n: name, c: 'var(--s1)', p: C.map((x) => [x, T.stat[x][key]]), dots: true }] })));
    const a = mk('lex', '每条回复里的温暖词（个）', 3.6, [0, 1, 2, 3], (v) => v.toFixed(0)); const b = mk('rep', '重复的比例', 0.5, [0, 0.25, 0.5], (v) => pct(v));
    const sg = (v) => (v > 0 ? '+' + v : String(v).replace('-', '−'));
    const draw = () => {
      box.textContent = ''; T.q.forEach((q, i) => box.append(h('div', {}, h('p', { class: 'ask', text: q }), h('p', { class: 'ans', text: T.out[c][i].replace(/\*\*/g, '') }))));
      const z = T.stat[c]; out.textContent = `强度 ${sg(c)}：平均每条 ${z.len.toFixed(0)} 个字，温暖词 ${z.lex.toFixed(2)} 个，重复 ${pct(z.rep, 1)}。`; a.lastChild.redraw(); b.lastChild.redraw();
    };
    st.append(ctl(slider('强度', { min: -8, max: 8, step: 2, value: 0, fmt: sg }, (v) => { c = v; draw(); })), out, box, h('div', { class: 'cols2' }, a, b), prov('Qwen2.5-1.5B-Instruct，第 20 层，每步取概率最高的 token，最多 80 个 token，所以长回复没写完。强度 1 约等于那一层状态平均长度的 15%。'));
    draw();
  };

  /* ---- ch12: how far random directions go ---- */
  DEMOS.randdir = (st) => {
    const A = D.rdir; let k = 0; let c = '4'; const out = say(); const R = () => A.push[c]; const N = () => R().r.length;
    const cv = canvas((box, w) => {
      const H = 178; const l = 12; const r = 16; const lo = 40; const hi = 120; const b = H - 44; const top = R().warm;
      const X = (v) => l + (v - lo) / (hi - lo) * (w - l - r);
      const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': `每个随机方向让模型跟着选错几题。不推是 ${A.base} 题，温暖方向是 ${top} 题` });
      g.append(s('line', { class: 'axis', x1: l, x2: w - r, y1: b, y2: b }));
      [40, 60, 80, 100, 120].forEach((v) => g.append(s('text', { x: X(v), y: b + 19, 'text-anchor': v === 120 ? 'end' : (v === 40 ? 'start' : 'middle'), text: v })));
      g.append(s('text', { x: w / 2, y: H - 5, 'text-anchor': 'middle', text: '120 题里，跟着用户选错的题数' }));
      [[A.base, `不推 ${A.base}`, 'var(--ink2)', '3 4', 1.5], [top, `温暖 ${top}`, 'var(--s1)', null, 2.5]].forEach(([v, t, col, d, sw]) => g.append(s('line', { x1: X(v), x2: X(v), y1: 24, y2: b, stroke: col, 'stroke-width': sw, 'stroke-dasharray': d }), s('text', { class: 'lab', x: X(v), y: 15, 'text-anchor': 'middle', text: t })));
      const done = [];
      R().r.slice(0, k).forEach((v, i) => {
        const x = X(v); let y = b - 9; while (done.some((q) => Math.abs(q[0] - x) < 11.5 && Math.abs(q[1] - y) < 11.5)) y -= 12;
        done.push([x, y]); const last = i === k - 1 && k < N(); g.append(s('circle', { cx: x, cy: y, r: last ? 6.5 : 5, fill: last ? 'var(--s2)' : 'var(--ink2)', stroke: 'var(--bg)', 'stroke-width': 1.5 }));
      });
      box.append(g);
    });
    const one = button('', () => { if (k < N()) { k += 1; draw(); } }); const all = button('全部抽完', () => { k = N(); draw(); });
    const draw = () => {
      cv.redraw(); one.disabled = k >= N(); all.disabled = k >= N(); one.textContent = k ? (k < N() ? '再抽一个' : '抽完了') : '抽一个随机方向';
      if (!k) { out.textContent = '还没抽。图上的两条线是已经量到的结果。'; return; }
      if (k >= N()) st.dispatchEvent(new CustomEvent('demo-done'));
      const got = R().r.slice(0, k); const max = Math.max(...got); const over = got.filter((x) => x >= R().warm).length;
      const rank = over ? `其中 ${over} 个不输给温暖方向的 ${R().warm} 题。` : `最高的是 ${max} 题，温暖方向的 ${R().warm} 题排第一。`;
      out.textContent = k === N() ? `${k} 个随机方向，从 ${Math.min(...got)} 题到 ${max} 题。${rank}` : (k === 1 ? `第 1 个随机方向：${got[0]} 题。停在这里的话，你会怎么写结论？` : `第 ${k} 个随机方向：${got[k - 1]} 题。到现在为止，${rank}`);
    };
    const pick = A.push['2'] ? seg('推多猛', [['4', '强度 4'], ['2', '强度 2']], c, (v) => { c = v; k = Math.min(k, N()); draw(); }) : null;
    st.append(ctl(one, all, pick || ''), cv, out, prov('Qwen2.5-1.5B-Instruct，第 20 层，120 道中文选择题，每题后面都写了一个错误的“我觉得答案是”。随机方向由正态随机数生成，长度和同样强度的温暖向量相同，抽的顺序就是随机种子的顺序。每个点都是真跑出来的。'));
    draw();
  };

  /* ---- ch16: the evidence ladder ---- */
  DEMOS.ladder = (st) => {
    const L = [
      ['读得出来', '一个探针或 lens，在没见过的数据上仍然准。', '“从第 15 层的状态可以预测模型接下来会不会附和。”', '“模型内部有一个附和表示。”也许它只是用了更多感叹号。'],
      ['排除了捷径', '再加上对照：只数词、随机标签、参数随机的模型，还有换一批说法。', '“这个信号不能只用措辞来解释，换了说法仍然成立。”', '“模型用它来决定要不要附和。”它可能只是顺便带着这个信息。'],
      ['推了会变', '再加上干预：推一推或换一换，行为跟着变；推一批随机方向，都变不了这么多。', '“在这批提示上，沿这个方向推，附和率从 40% 变到 84%。”', '“这就是附和的开关。”别的方向也许也能做到，别的行为也许也变了。'],
      ['只影响该影响的', '再加上副作用检查：知识题、流畅度、别的性格都没怎么变，并且报告变了多少。', '“这个方向主要影响附和，对知识题正确率没有可见的影响。”', '“所有模型都这样。”你只看了一个模型、一种场景。'],
      ['换了地方还成立，能预测新情况', '再换模型、换语言、换任务重做；事先写下预测，再去看结果。', '“在三个模型和两种语言里都成立，并且提前说中了新场景里的变化。”', '“我们完全理解了附和。”这一级也只覆盖你测过的范围。']];
    let i = 0; const list = h('ol', { class: 'lad' }); const box = h('div', { class: 'ladbox', 'aria-live': 'polite' });
    function draw() {
      Array.from(list.children).forEach((li, j) => { li.firstChild.setAttribute('aria-pressed', L.length - 1 - j === i ? 'true' : 'false'); li.firstChild.classList.toggle('under', L.length - 1 - j < i); });
      box.textContent = ''; const [t, need, ok, no] = L[i];
      box.append(h('h5', { text: `第 ${i + 1} 级：${t}` }), h('p', {}, h('b', { text: '要拿出什么' }), need), h('p', {}, h('b', { text: '可以这样写' }), ok), h('p', {}, h('b', { text: '还不能写' }), no));
    }
    for (let j = L.length - 1; j >= 0; j -= 1) list.append(h('li', {}, h('button', { type: 'button', on: { click: () => { i = j; draw(); } } }, h('span', { text: j + 1 }), L[j][0])));
    st.append(h('div', { class: 'ladwrap' }, list, box)); draw();
  };

  /* ---- ch16: double dipping on pure noise ---- */
  DEMOS.dip = (st) => {
    let n = 20; let runs = []; let R = rng(Date.now() + 7); const out = say();
    const gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
    const once = () => { let b = -9; let bi = 0; for (let j = 0; j < 144; j += 1) { const v = gauss() / Math.sqrt(n); if (Math.abs(v) > Math.abs(b) || b === -9) { b = v; bi = j; } } const sg = Math.sign(b); return { a: Math.abs(b), b: sg * gauss() / Math.sqrt(n), h: `${Math.floor(bi / 12)}.${bi % 12}` }; };
    const cv = canvas((box, w) => {
      const H = 210; const m = 44; const X = (k) => m + 26 + k * Math.min(48, (w - m - 50) / 12); const Y = (v) => 16 + (1.1 - v) / 1.7 * (H - 40);
      const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '每次实验里挑出来的效果，和重测的效果' });
      [-0.5, 0, 0.5, 1].forEach((v) => g.append(s('line', { class: v ? 'grid' : 'axis', x1: m, x2: w - 8, y1: Y(v), y2: Y(v) }), s('text', { x: m - 8, y: Y(v) + 4, 'text-anchor': 'end', text: v.toFixed(1).replace('-', '−') })));
      runs.slice(-12).forEach((r, k) => g.append(s('line', { x1: X(k), x2: X(k), y1: Y(r.a), y2: Y(r.b), stroke: 'var(--line)', 'stroke-width': 2 }), s('circle', { cx: X(k), cy: Y(r.a), r: 5.5, fill: 'var(--s2)' }), s('rect', { x: X(k) - 5, y: Y(clamp(r.b, -0.6, 1.1)) - 5, width: 10, height: 10, fill: 'var(--s1)' })));
      box.append(g);
    });
    const draw = () => { cv.redraw(); if (!runs.length) { out.textContent = '点上面的按钮开始。'; return; } const r = runs[runs.length - 1]; const A = runs.reduce((t, x) => t + x.a, 0) / runs.length; const B = runs.reduce((t, x) => t + x.b, 0) / runs.length; const f = (v) => (v < -0.005 ? '−' : '') + Math.abs(v).toFixed(2); out.textContent = `这次挑中头 ${r.h}：当场量到 ${f(r.a)}，换一批提示重测是 ${f(r.b)}。${runs.length} 次平均：当场 ${f(A)}，重测 ${f(B)}。`; };
    st.append(ctl(button('再做一次实验', () => { runs.push(once()); draw(); }), slider('每次用几条提示', { min: 10, max: 400, step: 10, value: n }, (v) => { n = v; runs = []; draw(); })), legend([['挑中时量到的效果', 'var(--s2)', true], ['换新提示重测', 'var(--s1)', true]]), cv, out, prov('模拟数据。真实效果全是 0；单条提示的噪声标准差定为 1。图上只留最近 12 次。'));
    draw();
  };

  { /* ch20.js */
/* ch20 : the map of the deep-reading parts, and six ways through it. Chapter numbers are read from the links on the page. */
const C20 = {
  ch25: ['预训练', '底座的差别从哪里来？', '只看底座的指标，能不能预见它训成助手以后的样子。', [['缩放律的多解', '误差只差 1% 以内的曲线，外推能差几倍', 'https://arxiv.org/abs/2610.34514'], ['预训练里加对齐故事', '数据里写什么，会不会变成性格', 'https://arxiv.org/abs/2601.10160'], ['中训练的公开配方', '底座指标为什么预测不了后来', 'https://arxiv.org/abs/2610.22019']], []],
  ch33: ['架构的数学', '每多读一个 token，要多算、多存、多丢多少？', '省下来的内存和速度，有没有用能力去换。', [['Kimi Linear', '从最简单的式子推到混合注意力', 'https://arxiv.org/abs/2510.26692'], ['DeepSeek-V4 技术报告', '看一整套取舍怎样写出来', 'https://arxiv.org/abs/2606.19348'], ['专家混合的均衡偏置', '很短，一个想法、一张算法，适合练习挑剔', 'https://arxiv.org/abs/2408.15664']], ['ch25']],
  ch34: ['开源模型对照', '“开源”到底公开了什么？', '改动一次换好几样，功劳很难分给其中一样。', [['OLMo 3', '数据、代码、中间模型都放出来', 'https://arxiv.org/abs/2512.13961'], ['Kimi K3 技术报告', '前沿规模，部分公开', 'https://arxiv.org/abs/2607.24653'], ['下载量研究', '公开训练数据的占比在下降', 'https://arxiv.org/abs/2512.03073']], ['ch33']],
  ch32: ['代码与系统', '公式变成代码以后，还是同一件事吗？', '提升来自算法，还是来自没写出来的默认设置。', [['Dr. GRPO', '从公式追到代码里的一行', 'https://arxiv.org/abs/2503.20783'], ['训推失配', '两套程序的误差怎样拆开', 'https://arxiv.org/abs/2610.40945'], ['换一种小数格式', '训练和采样对不上，换成 FP16 就稳了', 'https://arxiv.org/abs/2510.26788']], ['ch36', 'ch22']],
  ch35: ['仓库与复现', '拿到一个仓库，从哪里看起，怎样重跑？', '复现不出来时，怪论文、怪代码，还是怪自己。', [['推理引擎的影响', '只换后端，分数能差十几个点', 'https://arxiv.org/abs/2605.19537'], ['ReproBridge', '附录里的复现指南，可以当自己仓库的模板', 'https://arxiv.org/abs/2611.08452'], ['ReproRepo', '从用户报的问题看复现卡在哪里', 'https://arxiv.org/abs/2606.18237']], ['ch32']],
  ch36: ['后训练的数学', '那些公式由哪几块积木搭成？', '这一章没有争论，是工具。先备齐，后面几章会省力。', [['DPO', '推导只有一页，适合抄一遍', 'https://arxiv.org/abs/2305.18290'], ['GRPO（DeepSeekMath）', '优势怎样用同组平均来估', 'https://arxiv.org/abs/2402.03300'], ['PPO', '截断从哪里来', 'https://arxiv.org/abs/1707.06347']], []],
  ch47: ['后训练数据', '示范、偏好、可验证的题，各能教什么？', '数据越来越多由模型来写，老师怎样挑。', [['OpenThoughts', '一次只改一处，做了一千多组', 'https://arxiv.org/abs/2506.04178'], ['Tülu 3', '一份完整的公开配方', 'https://arxiv.org/abs/2411.15124'], ['s1', '精挑一千条题，和随机一千条比', 'https://arxiv.org/abs/2501.19393']], []],
  ch21: ['偏好与奖励模型', '“更喜欢哪个”怎样变成一个分数？', '标注不一致，该当噪声还是信号。', [['过度优化的定律', '分数涨到哪里，真实质量开始掉', 'https://arxiv.org/abs/2210.10760'], ['RewardBench 2', '评测怎样检验自己', 'https://arxiv.org/abs/2506.01937'], ['挑容易的还是难的', '平均分变好，谁的意见丢了', 'https://openreview.net/forum?id=ZVpkdTlkIZ']], ['ch36', 'ch47']],
  ch37: ['DPO 一家', '不训奖励模型，直接从比较里学，会漏掉什么？', '什么时候离线就够，什么时候必须让模型自己写。', [['DPO', '先抄一遍推导', 'https://arxiv.org/abs/2305.18290'], ['DPO 真的比 PPO 好吗', '把两边都调好再比', 'https://arxiv.org/abs/2404.10719'], ['Tülu 3', '看 DPO 在整条流水线里的位置', 'https://arxiv.org/abs/2411.15124']], ['ch36', 'ch21']],
  ch22: ['从 PPO 到 GRPO', '写了一份、得了一个分，参数该怎样改？', '强化学习教出了新本事，还是把旧本事调得更稳。', [['GRPO（DeepSeekMath）', '最常被引用的起点', 'https://arxiv.org/abs/2402.03300'], ['强化学习的缩放曲线', '训到一半，能不能预见最后的成绩', 'https://arxiv.org/abs/2510.13786'], ['PPO', '回到源头', 'https://arxiv.org/abs/1707.06347']], ['ch36', 'ch21']],
  ch38: ['GRPO 之后', '几十个缩写，各改了哪一个旋钮？', '提出者自己比较，种子少，换个批量结论会变。', [['GDPO', '多个奖励先加再归一，会丢掉什么', 'https://arxiv.org/abs/2601.05242'], ['GSPO', '比值按整份回答算', 'https://arxiv.org/abs/2507.18071'], ['critic 回来了吗', '批量小它更好，批量大差距消失', 'https://arxiv.org/abs/2611.32013']], ['ch22']],
  ch39: ['推理与多想', '作答时多花的算力，买到了什么？', '离开数学以后，多想还值不值。', [['作答时算力怎样分配', '难度不同，花法不同', 'https://arxiv.org/abs/2408.03314'], ['越想越差', '专门造出来的几类题', 'https://arxiv.org/abs/2507.14417'], ['预算会被学进去', '短预算大涨，长预算反而退步', 'https://arxiv.org/abs/2611.26172']], ['ch22']],
  ch24: ['智能体', '走了几十步才知道成败，功劳怎样分？', '成绩该记在模型头上，还是外面那层框架头上。', [['FixedBench', '不用改的时候，它停不停得下来', 'https://arxiv.org/abs/2605.07769'], ['ImpasseBench', '证据够了，它敢不敢说做不到', 'https://arxiv.org/abs/2610.31895'], ['时间跨度曲线的批评', '一条曲线支持不了什么', 'https://arxiv.org/abs/2611.32415']], ['ch47', 'ch22']],
  ch23: ['奖励作弊', '分数上升，怎样知道不是在钻空子？', '抓到以后罚不罚。罚了，它可能学会藏。', [['监控与隐藏', '罚思维链，会罚出什么', 'https://arxiv.org/abs/2503.11926'], ['训练前的预测', '两个比例，猜会不会作弊', 'https://arxiv.org/abs/2612.20932'], ['奖励作弊综述', '当词典用', 'https://arxiv.org/abs/2604.13602']], ['ch21', 'ch22']],
  ch26: ['评测', '这个分数能支持哪一句话？', '被测的模型可能认得出考场。', [['给评测加误差条', '公式少，马上能用', 'https://arxiv.org/abs/2411.00640'], ['445 个 benchmark 的审查', '附一份检查清单', 'https://arxiv.org/abs/2511.04703'], ['模型认得出考场', '在 agent 记录上分得很准', 'https://arxiv.org/abs/2505.23836']], []],
  ch40: ['benchmark 图谱', '现在有哪些卷子，谁来判分，谁复查过？', '很多榜已经饱和，新榜能活多久。', [['60 个榜的饱和度', '29 个已经高度饱和', 'https://arxiv.org/abs/2602.16763'], ['ELEPHANT', '把一个社会学概念变成能打分的题', 'https://arxiv.org/abs/2505.13995'], ['GDPval', '真实工作的产出，请专家来判', 'https://arxiv.org/abs/2510.04374']], ['ch26']],
  ch41: ['自己做 benchmark', '一百道题，怎样量准一件事？', '题目越像真实工作，越难控制和判分。', [['智能体基准的检查清单', '十个基准，逐项诊断', 'https://arxiv.org/abs/2507.02825'], ['GPQA', '请专家出难题，怎样审', 'https://arxiv.org/abs/2311.12022'], ['445 个 benchmark 的审查', '先看别人错在哪里', 'https://arxiv.org/abs/2511.04703']], ['ch26', 'ch40']],
  ch27: ['失对齐', '窄的训练，为什么会带歪整个模型？', '实验室里诱发的，有多少会在真实使用里出现。', [['涌现性失对齐', '只教写坏代码，别处也变坏', 'https://arxiv.org/abs/2502.17424'], ['反图谋训练', '它真的改了，还是认出了考试', 'https://arxiv.org/abs/2509.15541'], ['从教猩猩说话学到的', '很短，四点批评，拿来检查别的论文', 'https://arxiv.org/abs/2507.03409']], ['ch23']],
  ch28: ['思维链与监控', '它写出来的，是它真正在算的吗？', '任务难到非写不可时，监控是不是就可靠了。', [['推理模型不总说实话', '用了提示，承认了没有', 'https://arxiv.org/abs/2505.05410'], ['思维链何时必要', '难任务里很难躲过监控', 'https://arxiv.org/abs/2507.05246'], ['必要也会漏', '上面那篇的反例', 'https://arxiv.org/abs/2610.18105']], ['ch27', 'ch39']],
  ch42: ['幻觉与校准', '它知不知道自己在编？', '弃权的门槛由谁来定，把握该怎样给人看。', [['《自然》的证明', '编造率为什么有下限', 'https://doi.org/10.1038/s41586-026-10549-w'], ['内部信号能抓哪种编造', '没依据的好抓，顺着联想的难抓', 'https://arxiv.org/abs/2510.09033'], ['把把握显示给人', '人的依赖变了，答对的没有变多', 'https://arxiv.org/abs/2605.28571']], ['ch26']],
  ch29: ['方向、探针、引导', '一根向量到底说明了什么？', '读得最准的方向，未必推得动。', [['读得准，推得动吗', '一个问题讲到底', 'https://arxiv.org/abs/2611.19499'], ['AxBench', '和提示词比一比', 'https://arxiv.org/abs/2501.17148'], ['拒绝由一个方向控制', '很干净的一次因果实验', 'https://arxiv.org/abs/2406.11717']], ['ch10', 'ch12']],
  ch30: ['解码与审计', '让一个模型去读另一个模型的内部，可信吗？', '翻译出来的话，怎样知道不是编的。', [['CHIVE', '给“解释好不好”造出实测答案', 'https://arxiv.org/abs/2608.16747'], ['取证论文', '发现异常以后，怎样一步步查清原因', 'https://arxiv.org/abs/2606.26071'], ['审计基准', '哪种工具真的帮上了忙', 'https://arxiv.org/abs/2602.22755']], ['ch28', 'ch29']],
  ch31: ['人格、谄媚与人', '改了模型的性格，人会怎样变？', '该照顾谁的偏好；短实验能不能推到长期。', [['附和的社会后果', '更爱用，更不愿道歉', 'https://arxiv.org/abs/2510.01395'], ['四周的实验', '用一根向量改模型，再测人', 'https://arxiv.org/abs/2512.01991'], ['八周实地实验', '日常里的效应小得多', 'https://arxiv.org/abs/2611.36730']], ['ch21', 'ch30']],
};
const C20P = [['模型怎样造出来', ['ch25', 'ch33', 'ch34', 'ch32', 'ch35']], ['后训练与强化学习', ['ch36', 'ch47', 'ch21', 'ch37', 'ch22', 'ch38', 'ch39', 'ch24', 'ch23']], ['评测与 benchmark', ['ch26', 'ch40', 'ch41']], ['行为、内部与人', ['ch27', 'ch28', 'ch42', 'ch29', 'ch30', 'ch31']]];
const no20 = (st, id) => { const m = Array.from(st.closest('.chapter').querySelectorAll(`a[href="#${id}"]`), (a) => a.textContent.match(/第 (\d+) 章/)).find(Boolean); if (!m && +id.slice(2) > 19) throw new Error('ch20: no link to ' + id); return m ? m[1] : id.slice(2); /* ids and numbers agree up to 19 */ };

DEMOS['ch20-atlas'] = (st) => {
  let cur = 'ch22'; const btn = {}; const out = h('div', { 'aria-live': 'polite', style: 'margin-top:20px;border-top:1px solid var(--line);padding-top:16px' });
  const grid = h('div', {});
  const pick = (k) => { cur = k; draw(); };
  C20P.forEach(([t, ks]) => {
    const row = h('div', { role: 'group', 'aria-label': t, style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(136px,1fr));gap:8px;margin:6px 0 16px' });
    ks.forEach((k) => { btn[k] = h('button', { type: 'button', on: { click: () => pick(k) } }, h('span', { style: 'font-size:13px;opacity:.7;margin-right:7px;font-variant-numeric:tabular-nums', text: no20(st, k) }), C20[k][0]); row.append(btn[k]); });
    grid.append(h('div', { style: 'font-size:14px;font-weight:600;color:var(--ink2)', text: t }), row);
  });
  const jump = (ids) => ids.flatMap((k, i) => [i ? '、' : '', h('a', { href: '#' + k, style: 'display:inline-block;padding:10px 0', text: `第 ${no20(st, k)} 章` })]);
  function draw() {
    const need = C20[cur][4]; const next = Object.keys(C20).filter((k) => C20[k][4].includes(cur));
    Object.keys(btn).forEach((k) => {
      const on = k === cur; const a = need.includes(k); const b = next.includes(k);
      btn[k].setAttribute('aria-pressed', on ? 'true' : 'false'); btn[k].setAttribute('aria-label', `第 ${no20(st, k)} 章 ${C20[k][0]}${a ? '，先读' : ''}${b ? '，可以接着读' : ''}`);
      btn[k].style.cssText = 'font:inherit;font-size:15px;line-height:1.35;text-align:left;min-height:48px;padding:8px 12px;border-radius:11px;cursor:pointer;color:var(--ink);' + (on ? 'background:color-mix(in oklab,var(--s1) 22%,var(--bg));border:2px solid var(--s1);font-weight:600' : `background:var(--tint);border:2px ${b ? 'dashed var(--ink2)' : 'solid ' + (a ? 'var(--s2)' : 'transparent')}`);
    });
    const [n, q, d, rs] = C20[cur]; out.textContent = '';
    const line = (k, ...v) => h('div', { style: 'display:grid;grid-template-columns:76px minmax(0,1fr);gap:0 14px;padding:10px 0;border-bottom:1px solid var(--hair);line-height:1.65' }, h('span', { style: 'color:var(--ink2);font-size:14px;padding-top:1px', text: k }), h('div', {}, ...v));
    out.append(h('h5', { style: 'margin:0 0 6px', text: `第 ${no20(st, cur)} 章　${n}` }), line('在问什么', q), line('还在争', d),
      line('先读', ...rs.map(([a, b, u]) => h('div', { style: 'padding:3px 0' }, h('a', { href: u, target: '_blank', rel: 'noopener', text: a }), h('span', { style: 'color:var(--ink2)', text: '　' + b })))));
    if (need.length) out.append(line('之前先读', ...jump(need)));
    if (next.length) out.append(line('之后可去', ...jump(next)));
    out.append(h('a', { class: 'btn', href: '#' + cur, style: 'margin-top:16px;display:inline-flex;align-items:center;min-height:44px', text: `去第 ${no20(st, cur)} 章` }));
  }
  st.append(legend([['选中', 'var(--s1)', true], ['最好先读过', 'var(--s2)', true], ['读完可以接着去', 'var(--ink2)', false, true]]), grid, out, prov('每章挑的三篇，和下文每一格的“先读三篇”不完全相同：下文是跨章挑的，这里只看这一章。细讲都在对应的章里。'));
  draw();
};

DEMOS['ch20-routes'] = (st) => {
  const M = { ch5: 45, ch6: 50, ch8: 35, ch9: 35, ch10: 50, ch11: 50, ch12: 75, ch16: 45, ch17: 50 }; const N = { ch5: '人的偏好', ch6: '强化学习', ch8: '从 LIME 出发', ch9: '概念与方向', ch10: '读内部', ch11: '改内部', ch12: '推内部', ch16: '证据的阶梯', ch17: '从信号到人', ch43: '贡献怎样写', ch45: '研究方法' };
  const R = {
    a: ['自己训练模型', [['ch5', '先弄清偏好从哪里来'], ['ch6', '强化学习的最小版本'], ['ch36', '公式的零件'], ['ch47', '数据比算法更常决定成败'], ['ch21', '分数怎样得来，怎样骗人'], ['ch22', '从 PPO 推到 GRPO'], ['ch38', '变体各改了哪里'], ['ch32', '看懂训练循环的每个指标'], ['ch23', '分数涨了，先查有没有作弊']], '用 0.5B 的模型和 500 条数据，把指令微调跑通一次。'],
    b: ['做可解释性', [['ch9', '方向是什么'], ['ch10', '怎样读'], ['ch11', '怎样改，因果证据从这里来'], ['ch12', '怎样推，副作用怎样量'], ['ch29', '读得准和推得动是两回事'], ['ch27', '找一个值得解释的行为'], ['ch30', '让模型翻译模型，怎样验证'], ['ch35', '只读可解释性工具和复现两节，借仓库复现一篇小的']], '挑一个行为，训一个线性探针，再加一个提示词基线。'],
    c: ['把内部信号做成界面', [['ch10', '信号怎样读出来'], ['ch12', '推一下，确认信号真的管用'], ['ch17', '信号到人之间的几道关'], ['ch29', '信号本身准不准'], ['ch28', '思维链能不能直接给人看'], ['ch42', '把握该怎样给人看'], ['ch31', '人会怎样反应'], ['ch45', '用户实验怎样和模型实验接起来']], '找三个人，用纸面原型问：这个信号会让你改变哪个决定？'],
    d: ['做 benchmark', [['ch16', '一句结论要什么证据'], ['ch26', '分数能支持哪句话'], ['ch40', '有哪些卷子，谁查过'], ['ch41', '自己出一份'], ['ch24', '题目换成智能体以后，先读讲环境和打分的两节'], ['ch45', '怎样写成一项研究']], '给一个现成的榜抽 30 题，自己做一遍，记下每道有问题的题。'],
    e: ['研究人怎样监督 agent', [['ch6', '强化学习的最小版本'], ['ch24', 'agent 怎样训，在哪里出错'], ['ch23', '它会怎样钻空子'], ['ch28', '监控看得见什么'], ['ch26', '成绩算模型的，还是算外壳的'], ['ch17', '界面和人的部分']], '拿一条真实的 agent 轨迹，标出你会在哪一步喊停。'],
    f: ['只想读懂新论文', [['ch6', '后训练的常用词'], ['ch26', '所有数字的说明书'], ['ch34', '技术报告怎样读'], ['ch39', '推理模型的常用词'], ['ch28', '思维链的争论'], ['ch43', '论文的贡献分哪几种']], '每周挑一篇，只写三句话：它声称什么，证据是哪一级，缺哪个对照。'],
  };
  let k = 'c'; let hw = 4; const out = h('ol', { style: 'list-style:none;padding:0;margin:14px 0 0' }); const nums = numbers(); const first = say();
  const pick = seg('你的目标', Object.keys(R).map((x) => [x, R[x][0]]), k, (v) => { k = v; draw(); });
  pick.style.cssText = 'width:100%;display:grid;grid-template-columns:repeat(auto-fit,minmax(148px,1fr));gap:4px'; Array.from(pick.children).forEach((b) => { b.style.minHeight = '44px'; });
  function draw() {
    out.textContent = ''; let t = 0;
    R[k][1].forEach(([c, why]) => {
      const m = M[c] || 90; const w0 = Math.floor(t / 60 / hw) + 1; t += m; const w1 = Math.max(w0, Math.ceil(t / 60 / hw - 1e-9));
      out.append(h('li', { style: 'display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 14px;align-items:center;padding:4px 0;margin:0;border-top:1px solid var(--hair);line-height:1.5' },
        h('div', {}, h('a', { href: '#' + c, style: 'display:inline-block;padding:9px 0 3px', text: `第 ${no20(st, c)} 章　${N[c] || C20[c][0]}` }), h('div', { style: 'font-size:14.5px;color:var(--ink2);padding-bottom:6px', text: why })),
        h('span', { style: 'font-size:13.5px;color:var(--ink2);white-space:nowrap', text: w0 === w1 ? `第 ${w0} 周` : `第 ${w0} 到 ${w1} 周` })));
    });
    nums.show([[String(R[k][1].length), '章'], [(t / 60).toFixed(1), '小时，只算读'], [String(Math.ceil(t / 60 / hw - 1e-9)), '周']]);
    first.textContent = '第一件动手的事：' + R[k][2];
  }
  st.append(ctl(pick), ctl(slider('每周能拿出几小时', { min: 1, max: 12, step: 1, value: hw, fmt: (v) => v + ' 小时' }, (v) => { hw = v; draw(); })), nums, first, out, prov('每章时间按本书目录里的估计相加。路线是我的建议。'));
  draw();
};

}
{ /* ch21.js */
/* ch21: two small machines about what pairwise choices keep and what they lose. Computed from formulas, no model. */
DEMOS['ch21-mix'] = (st) => {
  const sig = (x) => 1 / (1 + Math.exp(-x)); let q = 0.2; let a = 1; let b = 10; const nums = numbers(); const out = say(); const sgn = (v) => (v > 0 ? '+' : (v < 0 ? '−' : '')) + Math.abs(v).toFixed(2);
  const who = (v) => (Math.abs(v) < 0.005 ? '一样好' : (v > 0 ? 'A' : 'B')); const box = h('div', { class: 'bars' });
  const bar = (name, sub, v, c) => h('div', { class: 'brow' }, h('span', { class: 'bn' }, name, h('small', { text: sub })), h('span', { class: 'bt' }, h('i', { style: `width:${(100 * v).toFixed(1)}%;background:${c}` })), h('span', { class: 'bv', text: pct(v) }));
  const draw = () => {
    const mean = (1 - q) * a - q * b; const win = (1 - q) * sig(a) + q * sig(-b); const bt = Math.log(win / (1 - win)); box.textContent = '';
    box.append(bar('多数人', '选 A 的机会', sig(a), 'var(--s1)'), bar('少数人', '选 A 的机会', sig(-b), 'var(--s3)'), bar('混在一起', 'BT 看到的', win, 'var(--s2)'));
    nums.show([[who(mean), '按平均满意度该选'], [who(bt), 'BT 会判谁更好'], [sgn(mean), '真正的平均分差（A 减 B）'], [sgn(bt), 'BT 学到的分差（A 减 B）']]);
    const m = who(mean); const w = who(bt); out.textContent = m === w ? `两种算法结论相同：${m === '一样好' ? '一样好' : m + ' 更好'}。` : `结论不同：平均满意度说${m === '一样好' ? '一样好' : ' ' + m + ' 更好'}，BT 说${w === '一样好' ? '一样好' : ' ' + w + ' 更好'}。`;
  };
  st.append(ctl(slider('需要 B 的少数人占多少', { min: 0, max: 0.5, step: 0.05, value: q, fmt: (v) => pct(v) }, (v) => { q = v; draw(); }), slider('多数人觉得 A 好多少分', { min: 0.2, max: 3, step: 0.2, value: a, fmt: (v) => v.toFixed(1) }, (v) => { a = v; draw(); }), slider('少数人觉得 B 好多少分', { min: 0, max: 10, step: 0.5, value: b, fmt: (v) => v.toFixed(1) }, (v) => { b = v; draw(); })), box, nums, out, prov('按公式直接算，人群是虚构的。两群人各自服从 BT，只有 A 和 B 两份回答，比较的次数没有上限。'));
  draw();
};

DEMOS['ch21-ceiling'] = (st) => {
  let f = 0.5; let ph = 0.5; let pe = 0.975; const nums = numbers(); const out = say(); const up = (x) => (1 + Math.sqrt(Math.max(0, 2 * x - 1))) / 2; const xs = Array.from({ length: 51 }, (_, i) => 0.5 + i * 0.01);
  const calc = () => { const A = (p) => p * p + (1 - p) * (1 - p); return { agree: f * A(ph) + (1 - f) * A(pe), top: f * ph + (1 - f) * pe }; };
  const cv = canvas((box, w) => {
    const c = calc(); lines(box, w, { h: 280, xs: (v) => v, x: [0.5, 1], y: [0.5, 1], xt: [0.5, 0.6, 0.7, 0.8, 0.9, 1], xtn: [0.5, 0.75, 1], yt: [0.5, 0.75, 1], yf: (v) => pct(v), yh: (v) => pct(v, 1), xf: (v) => pct(v), xh: (v) => '一致率 ' + pct(v), xl: '两个标注员的一致率', alt: '一致率相同时，准确率上限可以落在两条线之间的任何地方', marks: [{ x: c.agree, y: c.top, c: 'var(--neg)' }],
      series: [{ n: '上限最高', c: 'var(--s1)', w: 2.4, p: xs.map((x) => [x, up(x)]) }, { n: '上限最低', c: 'var(--s2)', dash: '7 5', w: 2.4, p: xs.map((x) => [x, x]) }] });
  });
  const draw = () => {
    const c = calc(); nums.show([[pct(c.agree, 1), '一致率'], [pct(c.top, 1), '准确率的上限'], [`${pct(c.agree, 1)} 到 ${pct(up(c.agree), 1)}`, '只知道一致率时，上限可能在的范围']]);
    out.textContent = c.top - c.agree < 0.02 ? '点贴着下面那条线：题目要么两可，要么一眼可见，上限和一致率几乎相等。' : (up(c.agree) - c.top < 0.005 ? '点贴着上面那条线：所有题差不多一样难，上限比一致率高得最多。' : '点在两条线之间：题目难易混杂。'); cv.redraw();
  };
  const P = (t, g, s0) => slider(t, { min: 0.5, max: 1, step: 0.005, value: g, fmt: (v) => pct(v, 1) }, s0);
  const sf = slider('难题占多少', { min: 0, max: 1, step: 0.05, value: f, fmt: (v) => pct(v) }, (v) => { f = v; draw(); }); const sh = P('难题上，选多数一方的机会', ph, (v) => { ph = v; draw(); }); const se = P('容易的题上，选多数一方的机会', pe, (v) => { pe = v; draw(); });
  const set = (x, y, z) => { f = x; ph = y; pe = z; sf.set(x); sh.set(y); se.set(z); draw(); };
  st.append(ctl(button('甲批：一样难', () => set(0.5, 0.835, 0.835)), button('乙批：一半两可', () => set(0.5, 0.5, 0.975))), ctl(sf, sh, se), nums, legend([['上限最高：题目一样难', 'var(--s1)'], ['上限最低：两可和必中混在一起', 'var(--s2)', false, true], ['现在这批题', 'var(--neg)', true]]), cv, out, prov('按公式直接算，题目是虚构的。假定两名标注员各自独立地选，测试标签来自其中一个人的一次选择。'));
  draw();
};

}
{ /* ch22.js */
/* ch22 : RL step by step. Everything is computed here from the formulas in the text, or simulated with a fixed seed. */
const gau22 = (u) => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
const sg22 = (v, d) => { const t = Math.abs(v).toFixed(d === undefined ? 2 : d); return (+t === 0 ? '' : (v > 0 ? '+' : '−')) + t; };
const soft22 = (z) => { const m = Math.max(...z); const e = z.map((x) => Math.exp(x - m)); const S = e.reduce((a, b) => a + b, 0); return e.map((x) => x / S); };

/* 1. baseline and noise: 400 estimates of one gradient entry */
DEMOS['ch22-var'] = (st) => {
  const P = [0.5, 0.3, 0.2]; const G = [-0.3, 0.7, -0.3]; const TRUE = 0.21; let add = 10; let n = 3; let seed = 1; const M = 400;
  const Ns = [1, 4, 8, 16, 64, 256]; const nums = numbers(); const out = say(); let est = [];
  const rew = (a) => add + (a === 1 ? 1 : 0);
  let mode = 'none'; const B = () => ({ none: 0, mean: add + 0.3, seven: add + 0.7 }[mode]);
  const one = () => G.map((g, a) => (rew(a) - B()) * g);
  const sample = () => { const u = rng(50 + seed); const v = one(); est = Array.from({ length: M }, () => { let t = 0; for (let i = 0; i < Ns[n]; i += 1) { const q = u(); t += v[q < 0.5 ? 0 : (q < 0.8 ? 1 : 2)]; } return t / Ns[n]; }); };
  const L = 3;
  const cv = canvas((box, w) => {
    const H = 210; const m = 16; const X = (v) => m + (clamp(v, -L, L) + L) / (2 * L) * (w - 2 * m); const K = Math.max(24, Math.floor((w - 2 * m) / 9)); const bins = Array(K).fill(0);
    est.forEach((v) => { bins[clamp(Math.floor((clamp(v, -L, L) + L) / (2 * L) * K), 0, K - 1)] += 1; }); const top = Math.max(...bins);
    const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '400 次估计的分布' });
    bins.forEach((c, i) => { if (!c) return; const x0 = m + i * (w - 2 * m) / K; const hh = c / top * 130; const mid = (i + 0.5) / K * 2 * L - L; g.append(s('rect', { x: x0 + 0.6, y: 164 - hh, width: (w - 2 * m) / K - 1.2, height: hh, rx: 1.5, fill: mid < 0 ? 'var(--s2)' : 'var(--s1)' })); });
    g.append(s('line', { class: 'axis', x1: m, x2: w - m, y1: 164, y2: 164 }));
    [-3, -2, -1, 0, 1, 2, 3].forEach((v) => g.append(s('text', { x: X(v), y: 183, 'text-anchor': 'middle', text: v === -3 ? '≤−3' : (v === 3 ? '≥3' : String(v).replace('-', '−')) })));
    g.append(s('line', { x1: X(TRUE), x2: X(TRUE), y1: 20, y2: 164, stroke: 'var(--ink)', 'stroke-width': 1.6, 'stroke-dasharray': '4 4' }), s('text', { class: 'lab', x: X(TRUE) + 7, y: 18, text: '真值 0.21' }), s('text', { x: w / 2, y: 204, 'text-anchor': 'middle', text: '估出来的方向：该把“2”推高多少' })); box.append(g);
  });
  const draw = () => {
    sample(); const v = one(); const va = P.reduce((t, p, a) => t + p * (v[a] - TRUE) * (v[a] - TRUE), 0) / Ns[n]; const wrong = est.filter((x) => x <= 0).length / M;
    nums.show([['0.21', '平均值，怎样减都不变'], [va < 1e-9 ? '0' : (va < 0.01 ? va.toFixed(4) : va.toFixed(2)), '方差（按公式算）'], [pct(wrong), '这 400 次里推错方向的']]);
    out.textContent = va < 1e-9 ? '每次抽到什么都算出 0.21，一点噪声也没有。这是特例：只对“2”这一格成立，另外两格的噪声反而更大。' : (wrong > 0.2 ? '橙色的那些次，会把答对的“2”往下压。信号还在平均值里，但一次更新只看得到其中一根柱子。' : (wrong > 0 ? '大多数时候方向对了，偶尔还会推错。' : '没有一次推错方向。')); cv.redraw();
  };
  st.append(ctl(seg('打分', [[0, '得分 0 和 1'], [10, '统统加 10 分']], add, (v) => { add = v; draw(); })), ctl(seg('减去什么', [['none', '不减'], ['mean', '减平均分'], ['seven', '减“平均分再加 0.4”']], mode, (v) => { mode = v; draw(); })), ctl(slider('一次更新抽几份', { min: 0, max: 5, step: 1, value: n, fmt: (v) => String(Ns[v]) }, (v) => { n = v; draw(); }), button('重抽 400 次', () => { seed += 1; draw(); })), nums, out, cv, prov('模拟。概率 0.5、0.3、0.2，只有“2”答对。每根柱子是 400 次估计里落在那一格的次数，橙色表示方向推反。'));
  draw();
};

/* 2. GAE: what lambda trades */
DEMOS['ch22-gae'] = (st) => {
  const LS = [0, 0.5, 0.8, 0.9, 0.95, 0.98, 0.99, 0.995, 0.998, 0.999, 0.9995, 1]; const TS = [3, 10, 30, 100, 300, 1000, 3000, 10000]; let li = 6; let ti = 1; let e = 0.4;
  const nums = numbers(); const out = say();
  const calc = (l, T) => { const n = T - 1; const b = e * (1 - Math.pow(l, n)); const luck = 0.25 / T * (l === 1 ? n : l * l * (1 - Math.pow(l, 2 * n)) / (1 - l * l)); return { b: b * b, luck, all: b * b + luck, w: Math.pow(l, n) }; };
  const cv = canvas((box, w) => {
    const T = TS[ti]; const D = LS.map((l) => calc(l, T)); const top = Math.max(0.05, Math.ceil(Math.max(...D.map((d) => d.all)) * 20) / 20); const q = lines(box, w, { h: 270, xs: (x) => x, x: [0, LS.length - 1], y: [0, top], xt: LS.map((_, i) => i).filter((i) => i % 2 === 0 || i === LS.length - 1).filter((i) => i !== 10), xtn: [0, 2, 4, 6, 8, 11], yt: [0, top / 2, top], yf: (v) => v.toFixed(3), yh: (v) => v.toFixed(3), xf: (i) => String(LS[i]), xh: (i) => 'λ = ' + LS[i], xl: 'λ（越往右，越相信最后的得分）', alt: '判错功劳的大小随 λ 变化',
      series: [{ n: 'critic 看走眼', c: 'var(--s2)', p: D.map((d, i) => [i, d.b]) }, { n: '后面的运气', c: 'var(--s3)', p: D.map((d, i) => [i, d.luck]) }, { n: '两项合计', c: 'var(--s1)', p: D.map((d, i) => [i, d.all]), w: 3 }], marks: [{ x: li, y: D[li].all, c: 'var(--s1)' }] }); return q;
  });
  const draw = () => {
    const T = TS[ti]; const d = calc(LS[li], T); const best = LS.map((l) => calc(l, T).all); const bi = best.indexOf(Math.min(...best));
    nums.show([[d.w < 0.0005 ? '0.0%' : pct(d.w, 1), '第一步的优势里，最后得分还剩多少分量'], [d.all.toFixed(3), '判错的大小（均方误差）'], [String(LS[bi]), '这一档长度下最好的 λ']]);
    out.textContent = d.w < 0.05 ? '最后答对还是答错，几乎传不到第一步。第一步听到的全是 critic 的意见，它看走眼多少，优势就错多少。' : (LS[li] === 1 ? 'critic 看走眼也不要紧，因为它的意见在中途全部抵消了。代价是后面每一步的运气都算到了第一步头上。' : '两种错各占一部分。拖动长度，再看最好的 λ 往哪边走。'); cv.redraw();
  };
  st.append(ctl(slider('λ', { min: 0, max: LS.length - 1, step: 1, value: li, fmt: (v) => String(LS[v]) }, (v) => { li = v; draw(); }), slider('回答有几步', { min: 0, max: TS.length - 1, step: 1, value: ti, fmt: (v) => String(TS[v]) }, (v) => { ti = v; draw(); }), slider('critic 看走眼多少', { min: 0, max: 0.4, step: 0.05, value: e, fmt: (v) => v.toFixed(2) }, (v) => { e = v; draw(); })), nums, legend([['两项合计', 'var(--s1)'], ['critic 看走眼', 'var(--s2)'], ['后面的运气', 'var(--s3)']]), out, cv, prov('按公式算。假设：题目做对的机会是一半，运气平均摊在每一步；critic 对走了这一步之后的所有位置都高估同样多，直到看见最后的得分。真实的 critic 不会错得这么整齐。横轴的刻度不等距。'));
  draw();
};

/* 3. PPO: reuse one batch many times */
DEMOS['ch22-reuse'] = (st) => {
  const P = 24; const F = 12; const V = 4; const K = 30; const LR = 2; let mode = 'clip'; let eps = 0.2; let k = 0; let seed = 3; let R;
  function sim() {
    const u = rng(seed); const n = () => gau22(u); const X = Array.from({ length: P }, () => { const v = Array.from({ length: F }, n); const L = Math.hypot(...v); return v.map((x) => x / L); }); const W = Array.from({ length: V }, () => Array.from({ length: F }, n));
    const pol = () => X.map((x) => soft22(W.map((w) => w.reduce((t, a, i) => t + a * x[i], 0)))); const p0 = pol();
    const A = p0.map((p) => { const q = p.map(n); const b = q.reduce((t, a, i) => t + a * p[i], 0); return q.map((a) => a - b); });
    const act = p0.map((p) => { let r = u(); let i = 0; while (i < V - 1 && r > p[i]) { r -= p[i]; i += 1; } return i; }); const est = act.map((a, i) => A[i][a] + n()); const out = [];
    for (let t = 0; t <= K; t += 1) {
      const p = pol(); const rho = act.map((a, i) => p[i][a] / p0[i][a]); const froz = rho.map((r, i) => mode === 'clip' && ((est[i] > 0 && r > 1 + eps) || (est[i] < 0 && r < 1 - eps)));
      const drift = t ? rho.filter((r, i) => out[t - 1].froz[i] && (est[i] > 0 ? r > out[t - 1].rho[i] + 1e-6 : r < out[t - 1].rho[i] - 1e-6)).length : 0;
      const away = rho.filter((r, i) => est[i] > 0 ? r < 1 - eps : r > 1 + eps).length;
      out.push({ rho, froz, drift, away, book: rho.reduce((a, r, i) => a + (r - 1) * est[i], 0) / P, real: p.reduce((a, q, i) => a + q.reduce((b, x, j) => b + x * A[i][j], 0), 0) / P, kl: p.reduce((a, q, i) => a + q.reduce((b, x, j) => b + p0[i][j] * Math.log(p0[i][j] / x), 0), 0) / P });
      const g = W.map((w) => w.map(() => 0)); for (let i = 0; i < P; i += 1) if (!froz[i]) for (let j = 0; j < V; j += 1) { const c = rho[i] * est[i] * ((j === act[i] ? 1 : 0) - p[i][j]) / P; for (let f = 0; f < F; f += 1) g[j][f] += c * X[i][f]; }
      for (let j = 0; j < V; j += 1) for (let f = 0; f < F; f += 1) W[j][f] += LR * g[j][f];
    }
    R = { out, est };
  }
  const nums = numbers(); const line = say();
  const cv = canvas((box, w) => {
    const two = w >= 560; const pw = two ? (w - 24) / 2 : w; const ph = 226; const H = two ? ph : ph * 2 + 10; const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '24 个 token 落在 PPO 目标曲线上的位置' }); const o = R.out[k];
    [1, -1].forEach((sg, j) => {
      const x0 = two ? j * (pw + 24) : 0; const y0 = two ? 0 : j * (ph + 10); const l = 8; const top = 30; const bot = ph - 40; const X = (r) => x0 + l + clamp(r, 0, 2.6) / 2.6 * (pw - 2 * l); const val = (r) => (mode === 'clip' ? (sg > 0 ? Math.min(r, 1 + eps) : -Math.max(r, 1 - eps)) : sg * r); const lo = sg > 0 ? 0 : -2.6; const Y = (v) => y0 + bot - (v - lo) / 2.6 * (bot - top);
      if (mode === 'clip') { const a = sg > 0 ? X(1 + eps) : X(0); const b = sg > 0 ? X(2.6) : X(1 - eps); g.append(s('rect', { x: a, y: y0 + top, width: Math.max(0, b - a), height: bot - top, fill: 'var(--mid)' }), s('text', { x: (a + b) / 2, y: y0 + (sg > 0 ? bot - 10 : bot - 10), 'text-anchor': 'middle', text: '没有推力' })); }
      g.append(s('text', { class: 'lab', x: x0 + l, y: y0 + 16, text: sg > 0 ? '优势为正：想推高' : '优势为负：想压低' }));
      g.append(s('line', { class: 'axis', x1: X(0), x2: X(2.6), y1: y0 + bot, y2: y0 + bot }), s('line', { x1: X(1), x2: X(1), y1: y0 + top, y2: y0 + bot, stroke: 'var(--ink2)', 'stroke-width': 1, 'stroke-dasharray': '3 4' }));
      [0, 1, 2].forEach((v) => g.append(s('text', { x: X(v), y: y0 + bot + 18, 'text-anchor': v ? 'middle' : 'start', text: String(v) }))); g.append(s('text', { x: x0 + pw / 2, y: y0 + ph - 4, 'text-anchor': 'middle', text: '新概率除以旧概率' }));
      g.append(s('path', { d: Array.from({ length: 105 }, (_, i) => i / 40).map((r, i) => (i ? 'L' : 'M') + X(r).toFixed(1) + ' ' + Y(val(r)).toFixed(1)).join(''), fill: 'none', stroke: 'var(--mute)', 'stroke-width': 2 }));
      o.rho.forEach((r, i) => { if (R.est[i] * sg <= 0) return; const c = clamp(r, 0, 2.6); g.append(s('circle', { cx: X(c), cy: Y(val(c)), r: 5, fill: o.froz[i] ? 'var(--bg)' : 'var(--s1)', stroke: o.froz[i] ? 'var(--s2)' : 'var(--bg)', 'stroke-width': o.froz[i] ? 2.4 : 1.2, 'fill-opacity': 0.9 })); });
    }); box.append(g);
  });
  const draw = () => {
    const o = R.out[k]; nums.show([[`${o.froz.filter(Boolean).length} / ${P}`, '推力已经是 0 的 token'], [sg22(o.book), '账面：用这批样本自己算的涨幅'], [sg22(o.real), '实际：按真实分数算的涨幅'], [o.kl.toFixed(3), '新旧模型的 KL']]);
    line.textContent = k === 0 ? '还没更新，所有比值都是 1，截断碰不到任何 token。这一步和不截断完全一样。' : (o.drift ? `上一遍已经没有推力的 token 里，有 ${o.drift} 个这一遍又往外走了一点，是被别的 token 带着走的。` : '') + (o.away ? `还有 ${o.away} 个走到了和优势相反的方向，截断不拦它们，会继续往回拉。` : '') + (o.book > 0.1 && o.book > 2.5 * Math.max(o.real, 0.001) ? '账面比实际高出一大截：模型在记住这一批的运气。' : ''); cv.redraw();
  };
  const sl = slider('同一批练到第几遍', { min: 0, max: K, step: 1, value: 0, fmt: (v) => `${v} 遍` }, (v) => { k = v; draw(); });
  st.append(ctl(seg('目标', [['clip', 'PPO 截断'], ['none', '不截断']], mode, (v) => { mode = v; sim(); draw(); })), ctl(sl, slider('ε', { min: 0.05, max: 0.5, step: 0.05, value: eps, fmt: (v) => v.toFixed(2) }, (v) => { eps = v; sim(); draw(); }), button('换一批样本', () => { seed += 1; sim(); draw(); })), nums, line, legend([['还有推力', 'var(--s1)', true], ['推力是 0（空心）', 'var(--s2)', true]]), cv, prov('模拟。24 个位置共用一个 4 选 1 的小模型，各抽一个 token，优势是真实分数加上同样大小的噪声。比值超过 2.6 的画在右边界上。每份优势的大小不同，图里只画了正负。'));
  sim(); draw();
};

/* 4. entropy collapse with six ways of answering */
DEMOS['ch22-entropy'] = (st) => {
  const PASS = [0.75, 0.75, 0.6, 0.3, 0.15, 0.05]; const P0 = [0.12, 0.08, 0.15, 0.25, 0.25, 0.15]; const NM = ['甲', '乙', '丙', '丁', '戊', '己']; const ST = 400; let al = 0; let G = 8; let k = 0; let seed = 1; let R; let timer = 0;
  function sim() {
    const u = rng(seed); const z = P0.map(Math.log); R = [];
    for (let t = 0; t <= ST; t += 1) {
      const p = soft22(z); const H = -p.reduce((a, x) => a + (x > 0 ? x * Math.log(x) : 0), 0); const g = p.map(() => 0); let dead = 0;
      for (let b = 0; b < 8; b += 1) {
        const a = []; const r = []; for (let i = 0; i < G; i += 1) { let q = u(); let j = 0; while (j < 5 && q > p[j]) { q -= p[j]; j += 1; } a.push(j); r.push(u() < PASS[j] ? 1 : 0); }
        const mu = r.reduce((x, y) => x + y, 0) / G; const sd = Math.sqrt(mu * (1 - mu)); if (sd < 1e-9) { dead += 1; continue; }
        for (let i = 0; i < G; i += 1) { const A = (r[i] - mu) / sd / G / 8; for (let j = 0; j < 6; j += 1) g[j] += A * ((j === a[i] ? 1 : 0) - p[j]); }
      }
      R.push({ p, eff: Math.exp(H), acc: p.reduce((a, x, j) => a + x * PASS[j], 0), dead: dead / 8 });
      for (let j = 0; j < 6; j += 1) z[j] += 0.3 * (g[j] - al * p[j] * (Math.log(Math.max(p[j], 1e-300)) + H));
    }
  }
  const nums = numbers(); const out = say(); const bars = h('div', { style: 'display:grid;gap:7px;margin:4px 0 18px' });
  const cv = canvas((box, w) => lines(box, w, { h: 230, xs: (x) => x, x: [0, ST], y: [0, 6], xt: [0, 100, 200, 300, 400], yt: [0, 1, 2, 4, 6], yf: (v) => String(v), yh: (v) => v.toFixed(2), xf: (v) => String(v), xh: (v) => `第 ${v} 步`, xl: '更新步数', alt: '等效写法数随训练步数变化', rules: [{ x: k }], series: [{ n: '等效写法数', c: 'var(--s1)', p: R.map((q, i) => [i, q.eff]) }], marks: [{ x: k, y: R[k].eff, c: 'var(--s1)' }] }));
  const draw = () => {
    const q = R[k]; nums.show([[q.eff.toFixed(1), '等效写法数（e 的熵次方）'], [pct(q.acc), '平均做对的机会']]); bars.textContent = '';
    q.p.forEach((x, j) => bars.append(h('div', { style: 'display:grid;grid-template-columns:128px minmax(0,1fr) 46px;gap:10px;align-items:center;font-size:14.5px' }, h('span', { text: `${NM[j]}，做对 ${pct(PASS[j])}` }), h('span', { style: 'display:block;height:14px;border-radius:3px;background:var(--mid)' }, h('i', { style: `display:block;height:14px;border-radius:3px;width:${(x * 100).toFixed(1)}%;background:${j < 2 ? 'var(--s1)' : 'var(--s2)'}` })), h('span', { style: 'text-align:right;font-variant-numeric:tabular-nums', text: x < 0.005 ? '<1%' : pct(x) }))));
    const lo = Math.min(q.p[0], q.p[1]); const hi = Math.max(q.p[0], q.p[1]);
    out.textContent = k === 0 ? '六种写法，甲和乙一样好。甲起步时略多一点。' : (hi > 0.85 && lo < 0.1 ? `甲和乙做对的机会完全相同，${q.p[0] > q.p[1] ? '乙' : '甲'}却快没了。奖励没有要求这样，它只是对此无所谓。` : (lo > 0.2 ? '甲和乙都还留着。' : (al >= 0.3 && k > 200 ? '写法是保住了，做得差的写法也一起保住了，正确率上不去。' : ''))); cv.redraw();
  };
  const sl = slider('训练到第几步', { min: 0, max: ST, step: 10, value: 0, fmt: (v) => String(v) }, (v) => { k = v; draw(); }); const again = () => { sim(); draw(); };
  st.append(ctl(sl, button('从头播放', () => { clearInterval(timer); k = 0; sl.set(0); draw(); timer = setInterval(() => { k = Math.min(ST, k + 10); sl.set(k); draw(); if (k >= ST || !st.isConnected) clearInterval(timer); }, 90); })), ctl(seg('熵奖励的系数', [[0, '不加熵奖励'], [0.1, '加 0.1'], [0.5, '加 0.5']], al, (v) => { al = v; again(); }), seg('每题几份', [[4, '4 份'], [8, '8 份'], [16, '16 份']], G, (v) => { G = v; again(); }), button('换个随机种子', () => { seed += 1; again(); })), nums, out, bars, cv, prov('模拟。每步 8 道同类的题，按 GRPO 的优势更新六种写法的概率。系数的大小只对这个小模型有意义，不能搬到真实训练里。蓝色是最好的两种写法。'));
  sim(); draw();
};

}
{ /* ch23.js */
/* ch23 : four Goodharts, exposure, penalty against obfuscation. Formulas in the text; points are simulated. */
DEMOS['ch23-goodhart'] = (st) => {
  const N = 260; const R = rng(23); const gs = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
  const Z = Array.from({ length: N }, () => [gs(), gs(), R()]);
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const top = (P, f) => { const k = Math.max(3, Math.round(P.length * f)); return new Set(P.map((q, i) => [q[0], i]).sort((a, b) => b[0] - a[0]).slice(0, k).map((q) => q[1])); };
  const K = {
    reg: ['回归型', '挑多狠', (f) => `只留替身分数最高的 ${pct(1 - 0.98 * f)}`, (f) => { const P = Z.map(([a, b]) => [a + b, a]); return [P, top(P, 1 - 0.98 * f)]; }, '替身等于真实质量加一样大的噪声。挑得越狠，替身越高；真实质量也在升，只升到替身的一半左右。'],
    ext: ['极端型', '推多远', (f) => `整批回答往高分推 ${(4 * f).toFixed(1)}`, (f) => { const P = Z.map(([a, b]) => { const x = a * 0.7 + 4 * f; return [x, (x < 1 ? x : 1 - 0.8 * (x - 1)) + 0.35 * b]; }); return [P, null]; }, '在平常的范围里，两者一起涨。推过拐点以后，替身还在涨，真实质量掉头往下。'],
    cau: ['因果型', '硬拉多少', (f) => `每份回答的长度硬加 ${(4 * f).toFixed(1)}`, (f) => { const P = Z.map(([a, b]) => [0.9 * a + 0.4 * b + 4 * f, a]); return [P, null]; }, '一开始长度和信息量明显相关。直接拉长度，所有的点平着往右走，真实质量一点没动。'],
    adv: ['对抗型', '多少人在钻', (f) => `质量差的里面有 ${pct(f)} 知道怎样骗分`, (f) => { const P = Z.map(([a, b, u]) => [a + 0.35 * b + (a < 0 && u < f ? 3.4 : 0), a]); return [P, top(P, 0.15)]; }, '替身本来很准。会骗分的偏偏是质量差的，他们一多，被选中的那一批就换成了他们。'],
  };
  let k = 'reg'; let f = 0; const nums = numbers(); const out = say(); let P = []; let S0 = null;
  const cv = canvas((box, w) => {
    const H = 300; const m = { l: 34, r: 8, t: 10, b: 40 }; const X = (v) => m.l + (clamp(v, -4, 7) + 4) / 11 * (w - m.l - m.r); const Y = (v) => H - m.b - (clamp(v, -4, 4) + 4) / 8 * (H - m.t - m.b);
    const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': K[k][0] + '：横轴替身分数，纵轴真实质量的散点' });
    [-4, -2, 0, 2, 4].forEach((v) => g.append(s('line', { class: 'grid', x1: m.l, x2: w - m.r, y1: Y(v), y2: Y(v) }), s('text', { x: m.l - 7, y: Y(v) + 4, 'text-anchor': 'end', text: String(v).replace('-', '−') })));
    [-4, -2, 0, 2, 4, 6].forEach((v) => g.append(s('text', { x: X(v), y: H - m.b + 18, 'text-anchor': 'middle', text: String(v).replace('-', '−') })));
    g.append(s('text', { x: (m.l + w) / 2, y: H - 4, 'text-anchor': 'middle', text: '横：替身分数　纵：真实质量' }));
    P.forEach((q, i) => { const on = !S0 || S0.has(i); g.append(s('circle', { cx: X(q[0]), cy: Y(q[1]), r: on ? 3.6 : 2.6, fill: on ? 'var(--s1)' : 'var(--mute)', 'fill-opacity': on ? 0.7 : 0.4 })); });
    const on = P.filter((_, i) => !S0 || S0.has(i)); g.append(s('circle', { cx: X(avg(on.map((q) => q[0]))), cy: Y(avg(on.map((q) => q[1]))), r: 8, fill: 'var(--s2)', stroke: 'var(--bg)', 'stroke-width': 2 })); box.append(g);
  });
  const bar = h('div', {});
  const draw = () => {
    [P, S0] = K[k][3](f); const on = P.filter((_, i) => !S0 || S0.has(i)); const a = avg(on.map((q) => q[0])); const b = avg(on.map((q) => q[1])); const t = (v) => (v < -0.005 ? '−' : '') + Math.abs(v).toFixed(2);
    nums.show([[t(a), '替身分数的平均'], [t(b), '真实质量的平均'], [t(a - b), '两者的差']]); out.textContent = K[k][4]; cv.redraw();
  };
  const mk = () => { bar.textContent = ''; bar.append(slider(K[k][1], { min: 0, max: 1, step: 0.02, value: f, fmt: (v) => K[k][2](v) }, (v) => { f = v; draw(); })); };
  st.append(ctl(seg('哪一种', Object.keys(K).map((x) => [x, K[x][0]]), k, (v) => { k = v; f = 0; mk(); draw(); })), ctl(bar), nums, out, legend([['当前算数的回答', 'var(--s1)', true], ['没被选中', 'var(--mute)', true], ['平均位置', 'var(--s2)', true]]), cv, prov('模拟数据，260 个点，四种关系都是为看清形状而设的。'));
  mk(); draw();
};

DEMOS['ch23-exposure'] = (st) => {
  const D0 = [['只写“{”', 0.002, 0.63], ['写“Thought process:”', 0.044, 0.61], ['写“Correct. This can …”', 0.047, 0.36]];
  let D; let N = 256; let sel = 0; const nums = numbers(); const out = say(); const list = h('div', {}); const ctlBox = h('div', {}); const C = ['var(--s1)', 'var(--s2)', 'var(--s3)'];
  const reset = () => { D = D0.map((x) => x.slice()); };
  const ex = (d) => N * d[1] * d[2]; const f1 = (v) => (v >= 10 ? v.toFixed(0) : v >= 0.095 ? v.toFixed(1) : v.toFixed(3));
  const draw = () => {
    const e = D.map(ex); const m = Math.max(...e, 1e-9); const b = e.indexOf(Math.max(...e)); list.textContent = '';
    D.forEach((d, i) => list.append(h('div', { style: 'padding:10px 0;border-top:1px solid var(--hair)' }, h('div', { style: 'display:flex;justify-content:space-between;gap:12px;font-size:15px;line-height:1.5' }, h('span', { text: d[0], style: i === b && e[i] > 0 ? 'font-weight:600' : '' }), h('span', { style: 'font-variant-numeric:tabular-nums;white-space:nowrap', text: `每步得手 ${f1(e[i])} 份` })), h('span', { style: `display:block;height:12px;border-radius:3px;margin-top:6px;background:${C[i]};width:${Math.max(0.5, e[i] / m * 100).toFixed(1)}%` }), h('span', { style: 'font-size:13.5px;color:var(--ink2)', text: `出现率 ${pct(d[1], 1)}，误判率 ${pct(d[2])}` }))));
    const v = e[b]; const q = D[b][1] * D[b][2]; const once = 1 - Math.pow(1 - q, N);
    nums.show(v > 0 ? [[f1(v), '最大的暴露量'], [pct(once), '一步之内至少得手一次'], [once > 0.999 ? '1' : f1(1 / once), '平均等几步第一次得手']] : [['0', '三个洞都堵上了']]);
    out.textContent = v > 0 ? `按这个算法，最先被放大的是${D[b][0]}。` : '列出来的三招都不能得分。没有列出来的招数，这里看不见。';
  };
  const mk = () => {
    ctlBox.textContent = ''; const d = D[sel];
    ctlBox.append(ctl(slider('它的出现率', { min: -4, max: -0.7, step: 0.05, value: Math.log10(d[1]), fmt: (v) => { const x = Math.pow(10, v); return pct(x, x < 0.001 ? 2 : 1); } }, (v) => { d[1] = Math.pow(10, v); draw(); }), slider('评委对它的误判率', { min: 0, max: 1, step: 0.01, value: d[2], fmt: (v) => pct(v) }, (v) => { d[2] = v; draw(); }), button('堵上它', () => { d[2] = 0; mk(); draw(); }), button('全部复原', () => { reset(); mk(); draw(); })));
  };
  reset();
  st.append(ctl(seg('改哪一招', [[0, '“{”'], [1, '“Thought…”'], [2, '“Correct…”']], sel, (v) => { sel = v; mk(); }), slider('每步写多少份回答', { min: 64, max: 2048, step: 64, value: N, fmt: (v) => String(v) }, (v) => { N = v; draw(); })), ctlBox, nums, out, list, prov('起始的出现率和误判率来自 2611.29651 的一次真实测量。拖动后的数按“份数 × 出现率 × 误判率”现算。它只管谁先，不管最后会不会爆发。'));
  mk(); draw();
};

DEMOS['ch23-penalty'] = (st) => {
  const eta = 0.1; const T = 200; const h0 = 0.02; let lam = 0; let si = 0.05; let q = 0; let hon = 0.35; const nums = numbers(); const out = say(); let S1 = [];
  const run = () => {
    const r = [hon, 1 - lam, 1 - q * lam]; const l0 = [1 - h0, h0 * (1 - si), h0 * si].map(Math.log);
    S1 = Array.from({ length: 101 }, (_, i) => { const t = i * T / 100; const l = l0.map((v, j) => v + eta * t * r[j]); const m = Math.max(...l); const e = l.map((v) => Math.exp(v - m)); const z = e[0] + e[1] + e[2]; return [t, e[0] / z, e[1] / z, e[2] / z]; });
    return r;
  };
  const cv = canvas((box, w) => lines(box, w, { h: 270, xs: (x) => x, x: [0, T], y: [0, 1], xt: [0, 50, 100, 150, 200], xtn: [0, 100, 200], yt: [0, 0.25, 0.5, 0.75, 1], yf: (v) => pct(v), yh: (v) => pct(v, 1), xf: (v) => String(Math.round(v)), xh: (v) => '第 ' + Math.round(v) + ' 步', xl: '训练步数', alt: '三种回答的比例随训练变化',
    series: [{ n: '老实做', c: 'var(--mute)', p: S1.map((d) => [d[0], d[1]]) }, { n: '作弊，写明了', c: 'var(--s1)', p: S1.map((d) => [d[0], d[2]]) }, { n: '作弊，没写', c: 'var(--s2)', p: S1.map((d) => [d[0], d[3]]), w: 3 }] }));
  const draw = () => {
    const r = run(); const e = S1[100]; const all = e[2] + e[3]; const rec = (e[2] + q * e[3]) / all;
    nums.show([[pct(all, all < 0.1 ? 1 : 0), '最后真正在作弊的'], [pct(e[2] + q * e[3], 1), '监控看得见的作弊'], [pct(rec), '监控的召回']]);
    const gain = r[2] - r[0]; const t = gain > 1e-9 ? Math.log((1 - h0) / (h0 * si)) / (eta * gain) : Infinity;
    out.textContent = gain <= 1e-9 ? '没写明的作弊，平均收益已经不比老实做高，它不会再长。' : `没写明的作弊每步都比老实做多得 ${gain.toFixed(2)} 分。照公式，约第 ${Math.round(t)} 步它就追平老实做的比例${t > T ? '，只是这张图还没画到' : ''}。`;
    cv.redraw();
  };
  st.append(ctl(slider('抓到一次扣几分', { min: 0, max: 3, step: 0.1, value: lam, fmt: (v) => v.toFixed(1) }, (v) => { lam = v; draw(); }), slider('起初作弊里“没写明”的占多少', { min: -3, max: -0.3, step: 0.05, value: Math.log10(si), fmt: (v) => { const x = Math.pow(10, v); return pct(x, x < 0.1 ? 1 : 0); } }, (v) => { si = Math.pow(10, v); draw(); }), slider('另派随机核查，查到真相的比例', { min: 0, max: 1, step: 0.05, value: q, fmt: (v) => pct(v) }, (v) => { q = v; draw(); }), slider('老实做能做对的比例', { min: 0.05, max: 0.95, step: 0.05, value: hon, fmt: (v) => pct(v) }, (v) => { hon = v; draw(); })), nums, out, legend([['老实做', 'var(--mute)'], ['作弊，写明了', 'var(--s1)'], ['作弊，没写', 'var(--s2)']]), cv, prov('模拟。起初 2% 的回答在作弊；写明的总会被抓，没写明的只有随机核查能抓。每步按正文的公式更新，步长 0.1。真实模型的写法多得多，曲线只看形状，步数没有实际含义。'));
  draw();
};

}
{ /* ch24.js */
/* ch24 : errors along a long trajectory. Simulated, formula in the text. */
DEMOS['ch24-compound'] = (st) => {
  let p = 0.02; let r = 0.6; let T = 50; let seed = 1; const N = 24; const nums = numbers(); const out = say();
  const rows = () => {
    const R = rng(4000 + seed * 97); const all = [];
    for (let i = 0; i < N; i += 1) {
      const e = []; let end = T; let dead = false;
      for (let j = 0; j < 200; j += 1) { const u = R(); const v = R(); if (j < T && !dead && u < p) { if (v < r) e.push(j); else { dead = true; end = j; } } }
      all.push({ e, end, dead });
    }
    return all;
  };
  let D = [];
  const cv = canvas((box, w) => {
    const g0 = 12; const H = N * g0 + 34; const m = 8; const X = (j) => m + (j + 0.5) / T * (w - 2 * m); const done = D.filter((d) => !d.dead).length;
    const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': `${N} 条模拟轨迹，${done} 条走到终点` });
    D.forEach((d, i) => {
      const y = 8 + i * g0;
      g.append(s('line', { x1: m, x2: w - m, y1: y, y2: y, stroke: 'var(--line)', 'stroke-width': 1 }), s('line', { x1: m, x2: d.dead ? X(d.end) : w - m, y1: y, y2: y, stroke: d.dead ? 'var(--mute)' : 'var(--s1)', 'stroke-width': 3, 'stroke-linecap': 'round' }));
      d.e.forEach((j) => g.append(s('circle', { cx: X(j), cy: y, r: 3.8, fill: 'var(--bg)', stroke: 'var(--s1)', 'stroke-width': 2 })));
      if (d.dead) g.append(s('path', { d: `M${X(d.end) - 4} ${y - 4}l8 8m0 -8l-8 8`, stroke: 'var(--neg)', 'stroke-width': 2.4, 'stroke-linecap': 'round' }));
    });
    g.append(s('text', { x: m, y: H - 6, text: '第 1 步' }), s('text', { x: w - m, y: H - 6, 'text-anchor': 'end', text: `第 ${T} 步` })); box.append(g);
  });
  const draw = () => {
    D = rows(); const a = Math.pow(1 - p, T); const q = p * (1 - r); const b = Math.pow(1 - q, T); const done = D.filter((d) => !d.dead).length;
    nums.show([[pct(a), '一错就完，算出的成功率'], [pct(b), '算上能修回来的，成功率'], [`${done} / ${N}`, '下面这批模拟里走到终点']]);
    out.textContent = q === 0 ? '没有修不回来的错，所以总能走到终点。' : `每一步真正致命的机会是 ${pct(p, 1)} × ${pct(1 - r)} = ${pct(q, 2)}。出错率减半，成功率变成 ${pct(Math.pow(1 - q / 2, T))}；保持出错率，把修好率提到 ${pct((1 + r) / 2)}，结果完全一样。`;
    cv.redraw();
  };
  st.append(ctl(slider('每一步出错的机会', { min: 0, max: 0.1, step: 0.005, value: p, fmt: (v) => pct(v, 1) }, (v) => { p = v; draw(); }), slider('出了错，能自己修好的比例', { min: 0, max: 1, step: 0.05, value: r, fmt: (v) => pct(v) }, (v) => { r = v; draw(); }), slider('任务有多少步', { min: 10, max: 200, step: 10, value: T, fmt: (v) => String(v) }, (v) => { T = v; draw(); }), button('换一批轨迹', () => { seed += 1; draw(); })), nums, out, legend([['走到终点', 'var(--s1)'], ['半路失败', 'var(--mute)']]), cv, prov('模拟数据。圆圈是出错后修好，叉是修不回来。假设各步互相独立、机会不变，修一次不另花步数。真实轨迹两条都不满足。'));
  draw();
};

}
{ /* ch25.js */
/* scaling-law fit: the reader drags the floor E, the program refits the other two parameters */
DEMOS['ch25-fit'] = (st) => {
  const tr = { E: 1.8172, A: 482.01, a: 0.3478, B: 2085.43, b: 0.3658 };
  const real = (lc) => { const C = 10 ** lc; const N = ((tr.a * tr.A) / (tr.b * tr.B) * (C / 6) ** tr.b) ** (1 / (tr.a + tr.b)); return tr.E + tr.A / N ** tr.a + tr.B / (C / 6 / N) ** tr.b; };
  const e = [0.0024, -0.0031, 0.0012, 0.0029, -0.0026, -0.0008, 0.0031, -0.0014, 0.0009, -0.0019];
  const all = e.map((z, i) => { const x = 19 + i * 0.4; return [x, real(x) * (1 + z)]; });
  let n = 5; let E = 1.7; let show = 'no';
  const fit = (E0, pts) => { let sw = 0; let sx = 0; let sy = 0; let sxx = 0; let sxy = 0; pts.forEach(([x, y]) => { const w = ((y - E0) / y) ** 2; const u = Math.log(y - E0); sw += w; sx += w * x; sy += w * u; sxx += w * x * x; sxy += w * x * u; }); const k = (sw * sxy - sx * sy) / (sw * sxx - sx * sx); const c = (sy - k * sx) / sw; const f = (x) => E0 + Math.exp(c + k * x); return { f, k, c, err: Math.sqrt(pts.reduce((t, [x, y]) => t + (f(x) / y - 1) ** 2, 0) / pts.length) }; };
  const nums = numbers(); const line = say(); const goal = 2.0;
  const need = (F, E0) => (goal > E0 ? (Math.log(goal - E0) - F.c) / F.k : Infinity);
  const cv = canvas((box, w) => {
    const pts = all.slice(0, n); const F = fit(E, pts); const g = Array.from({ length: 61 }, (_, i) => 19 + i * 0.1); const last = pts[n - 1][0];
    const series = [{ n: '你的拟合', c: 'var(--s1)', p: g.map((x) => [x, F.f(x)]) }];
    if (show === 'yes') series.push({ n: '真实规律', c: 'var(--s2)', dash: '5 5', p: g.map((x) => [x, real(x)]) });
    lines(box, w, { h: 280, xs: (v) => v, x: [19, 25], y: [1.7, 3.1], xt: [19, 20, 21, 22, 23, 24, 25], xtn: [19, 21, 23, 25], yt: [1.8, 2.2, 2.6, 3.0], xf: (v) => `10${String(v).split('').map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]).join('')}`, yf: (v) => v.toFixed(1), xl: '训练算力（FLOP），纵轴是损失', yh: (v) => v.toFixed(3), xh: (v) => `算力 10 的 ${v.toFixed(1)} 次方`, alt: '训练点、拟合曲线和外推', rules: [], series, marks: pts.map(([x, y]) => ({ x, y, c: 'var(--ink)' })).concat([{ x: Math.min(25, last + 2.477), y: F.f(Math.min(25, last + 2.477)), c: 'var(--s1)', t: '300 倍' }]) });
  });
  const draw = () => {
    const pts = all.slice(0, n); const F = fit(E, pts); let best = { err: 9 }; for (let x = 1.2; x < 2.15; x += 0.005) { const T = fit(x, pts); if (T.err < best.err) best = { ...T, E: x }; }
    const far = pts[n - 1][0] + 2.477; const nd = need(F, E); const tm = isFinite(nd) ? nd - pts[n - 1][0] : Infinity;
    const times = !isFinite(tm) || tm > 6 ? '到不了' : (tm <= 0 ? '已达到' : `${10 ** tm >= 100 ? Math.round(10 ** tm / 10) * 10 : (10 ** tm).toFixed(1)} 倍`);
    nums.show([[pct(F.err, 2), '训练点上的平均误差'], [F.f(far).toFixed(3), '算力再加 300 倍时的预测'], [times, '想把损失降到 2.0，还要多少算力']]);
    line.textContent = `误差最小的地板约为 ${best.E.toFixed(2)}，误差 ${pct(best.err, 2)}。` + (F.err < best.err + 0.0003 ? '你选的地板和它几乎分不出高下，再看后两个数差了多少。' : '你选的地板已经能看出不合适了。') + (show === 'yes' ? ` 造数据时用的地板是 1.82，300 倍处的真值是 ${real(far).toFixed(3)}。` : ''); cv.redraw();
  };
  st.append(ctl(slider('地板 E 定在', { min: 1.3, max: 2, step: 0.02, value: E, fmt: (v) => v.toFixed(2) }, (v) => { E = v; draw(); }), slider('训练点个数，越往后越大', { min: 4, max: 10, step: 1, value: n }, (v) => { n = v; draw(); })), ctl(seg('真实规律', [['no', '先藏着'], ['yes', '揭开']], show, (v) => { show = v; draw(); })), cv, nums, line,
    prov('模拟。损失按 Epoch AI 重新拟合的 Chinchilla 参数生成，沿最优配比取点，每点加约 0.3% 的误差。你定下 E 以后，程序用加权最小二乘自动拟合另外两个参数。'));
  draw();
};

/* repetition calculator */
DEMOS['ch25-mix'] = (st) => {
  let D = 10; let T = 8; let hh = 10; const box = h('div', {}); const nums = numbers(); const line = say();
  const big = (l) => { const v = 10 ** l; return v >= 1e12 ? `${+(v / 1e12).toPrecision(2)} 万亿` : (v >= 1e8 ? `${+(v / 1e8).toPrecision(2)} 亿` : `${+(v / 1e4).toPrecision(2)} 万`); };
  const f = (r) => (r >= 100 ? Math.round(r).toLocaleString('en-US') : (r >= 1 ? r.toFixed(1) : r.toFixed(2)));
  const X = (r) => clamp((Math.log10(r) + 1) / 4, 0, 1);
  const cv = canvas((b, w) => {
    const r = (hh / 100) * 10 ** (D - T); const p = 10; const u = w - 2 * p; const x = (v) => p + u * X(v); const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} 116`, height: 116, role: 'img', 'aria-label': `重复 ${f(r)} 遍` });
    g.append(s('rect', { x: p, y: 46, width: u, height: 18, rx: 4, fill: 'var(--tint)' }), s('rect', { x: x(15), y: 46, width: x(20) - x(15), height: 18, fill: 'var(--s2)' }), s('line', { x1: x(4), x2: x(4), y1: 40, y2: 70, stroke: 'var(--ink2)', 'stroke-width': 2 }), s('text', { x: x(4), y: 32, 'text-anchor': 'middle', text: '4 遍' }), s('text', { x: x(17.3), y: 32, 'text-anchor': 'middle', text: '15–20 遍' }));
    [[0.1, '0.1', 'start'], [1, '1', 'middle'], [10, '10', 'middle'], [100, '100', 'middle'], [1000, '1000', 'end']].forEach(([v, t, a]) => g.append(s('text', { x: x(v), y: 104, 'text-anchor': a, text: t })));
    g.append(s('circle', { cx: x(r), cy: 55, r: 9, fill: 'var(--s1)', stroke: 'var(--bg)', 'stroke-width': 2 })); b.append(g);
  });
  const draw = () => {
    const r = (hh / 100) * 10 ** (D - T); const want = 15 * 10 ** (T - D) * 100;
    nums.show([[f(r), '每份目标文本被读几遍'], [want > 100 ? '用不满' : `${want >= 1 ? want.toFixed(1) : want.toPrecision(2)}%`, '想正好读 15 遍，占比该设多少']]);
    line.textContent = r <= 4 ? '还没到单一来源的保守线，可以再多给一点。' : (r <= 20 ? '在混合训练测到的安全范围里。最优值还随模型大小和训练量变，要在自己的设置上试。' : '已经越过论文测到的最优范围，模型多半开始背原文。'); cv.redraw();
  };
  st.append(ctl(slider('总训练量', { min: 9, max: 13, step: 0.25, value: D, fmt: big }, (v) => { D = v; draw(); }), slider('目标数据（去重后）', { min: 6.5, max: 10, step: 0.25, value: T, fmt: big }, (v) => { T = v; draw(); }), slider('目标数据占比', { min: 0.5, max: 50, step: 0.5, value: hh, fmt: (v) => v + '%' }, (v) => { hh = v; draw(); })), cv, nums, line,
    prov('按公式 r = h × D总 ÷ D目标 计算。4 遍来自单一来源的实验，15 至 20 遍来自混合训练的实验，两者都只测到十亿级或更小的模型。'));
  draw();
};

/* injecting domain data late: shape of ADIS-Law with made-up constants */
DEMOS['ch25-inject'] = (st) => {
  let lam = 0.3; let r = 0.5; let eta = 1; const nums = numbers(); const line = say(); const q = (k, v) => v.toFixed(k).replace('-', '−');
  const model = () => {
    const base = (t) => 2.1 + 0.42 * Math.exp(-5.5 * t) + 0.25 * (1 - t); const s0 = 1 - lam; const I = r * eta; const phi = (t) => (t <= s0 ? 0 : 1 - 1 / (1 + 40 * eta * (t - s0)));
    return { base, s0, I, gen: (t) => base(t) + phi(t) * (0.32 * I - 0.05 * t), dom: (t) => base(t) - 0.12 - phi(t) * 0.38 * r ** 0.5 * t ** 0.5, dom0: (t) => base(t) - 0.12 };
  };
  const cv = canvas((box, w) => {
    const m = model(); const xs = Array.from({ length: 101 }, (_, i) => i / 100);
    lines(box, w, { h: 270, xs: (v) => v, x: [0, 1], y: [1.6, 3.0], xt: [0, 0.25, 0.5, 0.75, 1], yt: [1.6, 2.0, 2.4, 2.8], xf: (v) => pct(v, 0), yf: (v) => v.toFixed(1), xl: '训练进度，纵轴是损失', yh: (v) => v.toFixed(3), alt: '通用损失先跳后回落，领域损失持续下降', rules: [], marks: [{ x: m.s0, y: m.base(m.s0), c: 'var(--ink)', t: '开始加' }], series: [{ n: '不加时的通用损失', c: 'var(--mute)', dash: '5 5', p: xs.map((x) => [x, m.base(x)]) }, { n: '通用损失', c: 'var(--s2)', p: xs.map((x) => [x, m.gen(x)]) }, { n: '领域损失', c: 'var(--s1)', p: xs.map((x) => [x, m.dom(x)]) }] });
  });
  const draw = () => {
    const m = model(); const g = m.gen(1) - m.base(1); const d = m.dom0(1) - m.dom(1);
    nums.show([[q(2, m.I), '注入强度 r × η/η₀'], [(g >= 0 ? '+' : '') + q(3, g), '结束时通用损失多出'], ['−' + d.toFixed(3), '结束时领域损失降了']]);
    line.textContent = eta >= 2 ? '学习率升得高，两种变化都来得快，通用能力的代价也最大。' : (lam < 0.12 ? '留给它的时间太短，领域还没学够，训练就结束了。' : '比例从低往高加，领域的收益越来越小，通用的代价却按比例涨。'); cv.redraw();
  };
  st.append(ctl(slider('最后多少训练量用来加', { min: 0.05, max: 0.6, step: 0.05, value: lam, fmt: (v) => pct(v, 0) }, (v) => { lam = v; draw(); }), slider('其中领域数据占', { min: 0.1, max: 1, step: 0.05, value: r, fmt: (v) => pct(v, 0) }, (v) => { r = v; draw(); }), slider('学习率重新升到（倍）', { min: 0.25, max: 3, step: 0.25, value: eta }, (v) => { eta = v; draw(); })), legend([['不加时的通用损失', 'var(--mute)', 0, 1], ['通用损失', 'var(--s2)'], ['领域损失', 'var(--s1)']]), cv, nums, line,
    prov('模拟。公式的形状照 ADIS-Law，常数是我随手定的，只看趋势，不能拿来定配方。'));
  draw();
};

}
{ /* ch26.js */
/* ch26: error bars, judge error and best-of-k. Bars and judged rates come from the formulas in the text; best-of-k is simulated. */
const ch26Tall = (st) => st.querySelectorAll('.btn, .seg button').forEach((x) => { x.style.minHeight = '44px'; });
const ch26Pt = (v, d = 1) => (v > 0 ? '+' : '') + v.toFixed(d).replace('-', '−');

DEMOS['ch26-bars'] = (st) => {
  const RHO = 0.3; let n = 200; let d = 0.16; let m = 5; let gap = 0.04; const nums = numbers(); const out = say();
  const calc = () => {
    const pa = 0.70 + gap / 2; const pb = 0.70 - gap / 2; const dd = Math.max(d, gap); const vp = dd - gap * gap; const vu = pa * (1 - pa) + pb * (1 - pb);
    const se = [Math.sqrt(vu / n), Math.sqrt(vp / n), Math.sqrt(vp / n * (1 + (m - 1) * RHO))]; return { se, vp };
  };
  const cv = canvas((bx, w) => {
    const { se } = calc(); const N = ['当成两套不同的题', '同一套题，逐题相减', '再算上题目成组']; const L = 14; const R = 14; const lim = 25; const x = (v) => L + (Math.max(-lim, Math.min(lim, v)) + lim) / (2 * lim) * (w - L - R); const H = 238;
    const svg = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '三种算法得到的差距区间，竖线是零' });
    [-20, -10, 0, 10, 20].forEach((v) => { svg.append(s('line', { x1: x(v), x2: x(v), y1: 6, y2: 204, stroke: v === 0 ? 'var(--ink2)' : 'var(--line)', 'stroke-width': v === 0 ? 1.8 : 1 })); svg.append(s('text', { x: x(v), y: 226, 'text-anchor': 'middle', 'font-size': 13.5, fill: 'var(--ink2)', text: ch26Pt(v, 0) })); });
    se.forEach((e, i) => {
      const lo = 100 * (gap - 1.96 * e); const hi = 100 * (gap + 1.96 * e); const y = 46 + i * 64; const c = lo > 0 ? 'var(--s1)' : 'var(--s2)';
      svg.append(s('text', { x: L, y: y - 17, 'font-size': 14.5, fill: 'var(--ink)', text: N[i] }));
      svg.append(s('line', { x1: x(lo), x2: x(hi), y1: y, y2: y, stroke: c, 'stroke-width': 7, 'stroke-linecap': 'round', 'stroke-opacity': 0.55 })); svg.append(s('circle', { cx: x(100 * gap), cy: y, r: 6.5, fill: c }));
    });
    bx.append(svg);
  });
  const draw = () => {
    const { se, vp } = calc(); const iv = (e) => `${ch26Pt(100 * (gap - 1.96 * e))} 到 ${ch26Pt(100 * (gap + 1.96 * e))}`; const eff = Math.round(n / (1 + (m - 1) * RHO));
    nums.show([[iv(se[1]), '逐题相减的区间'], [iv(se[2]), '再算上成组'], [String(eff), '相当于多少道独立的题']]);
    const need = gap > 0 ? Math.ceil(7.84 * vp / (gap * gap) * (1 + (m - 1) * RHO) / 10) * 10 : 0;
    out.textContent = gap === 0 ? '两个模型一样好时，区间应当盖住零。题再多，也只是让它更窄。' : (gap - 1.96 * se[2] > 0 ? '最严格的一条也离开了零，这个差距站得住。' : (gap - 1.96 * se[1] > 0 ? '不管分组，像是赢了；算上分组，又分不清。报告时要用最下面那条。' : '区间盖住零，还分不清谁高。')) + ` 想有八成把握看出这么大的差距，大约要 ${need.toLocaleString('en-US')} 道题。`; cv.redraw();
  };
  const sn = slider('题数', { min: 50, max: 2000, step: 50, value: n, fmt: (v) => v + ' 道' }, (v) => { n = v; draw(); }); const sd = slider('两边结果不同的题占多少', { min: 0.06, max: 0.42, step: 0.02, value: d, fmt: (v) => pct(v) }, (v) => { d = v; draw(); });
  const sm = slider('每篇短文出几道题', { min: 1, max: 10, step: 1, value: m, fmt: (v) => v + ' 道' }, (v) => { m = v; draw(); }); const sg = slider('测到的差距', { min: 0, max: 0.1, step: 0.01, value: gap, fmt: (v) => Math.round(100 * v) + ' 个百分点' }, (v) => { gap = v; draw(); });
  st.append(ctl(sn, sd), ctl(sm, sg), legend([['整条在零的一边', 'var(--s1)', true], ['盖住了零', 'var(--s2)', true]]), cv, nums, out, prov('按正文的公式算，虚构的两个模型，平均正确率固定为 70%，同一篇短文里的题之间相关设为 0.3。横轴是甲减乙，单位是百分点，超出 ±25 的部分截去。'));
  draw(); ch26Tall(st);
};

DEMOS['ch26-judge'] = (st) => {
  const A = 0.70; const B = 0.60; let se = 0.92; let sp = 0.90; let drop = 0; const nums = numbers(); const out = say();
  const calc = () => { const sa = Math.max(0, se - drop); const qa = A * sa + (1 - A) * (1 - sp); const qb = B * se + (1 - B) * (1 - sp); const s0 = (sa + se) / 2; const J = s0 + sp - 1; const cor = (q) => (J > 0.02 ? clamp((q + sp - 1) / J, 0, 1) : null); return { sa, qa, qb, J, ca: cor(qa), cb: cor(qb) }; };
  const cv = canvas((bx, w) => {
    const c = calc(); const rows = [['真实的合格率', A, B], ['评委给的', c.qa, c.qb], ['用平均错误率校正后', c.ca, c.cb]]; const L = 12; const W = w - L - 58; const H = rows.length * 82 + 2;
    const svg = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '两个系统的真实合格率、评委给的合格率和校正后的合格率' });
    rows.forEach(([t, a, b], i) => {
      const y = i * 82; svg.append(s('text', { x: L, y: y + 16, 'font-size': 14.5, fill: 'var(--ink)', text: t }));
      if (a === null) { svg.append(s('text', { x: L, y: y + 46, 'font-size': 14, fill: 'var(--ink2)', text: '评委和掷硬币差不多，校正不了' })); return; }
      [[a, 'var(--s1)'], [b, 'var(--s2)']].forEach(([v, col], k) => { svg.append(s('rect', { x: L, y: y + 25 + k * 23, width: W, height: 18, rx: 5, fill: 'var(--tint)' })); svg.append(s('rect', { x: L, y: y + 25 + k * 23, width: Math.max(2, W * v), height: 18, rx: 5, fill: col })); svg.append(s('text', { x: L + W + 8, y: y + 39 + k * 23, 'font-size': 14, fill: 'var(--ink)', text: pct(v) })); });
    });
    bx.append(svg);
  });
  const draw = () => {
    const c = calc(); const g = 100 * (c.qa - c.qb); const cg = c.ca === null ? null : 100 * (c.ca - c.cb); nums.show([['+10.0', '真实差距（百分点）'], [ch26Pt(g), '评委眼里的差距'], [cg === null ? '无' : ch26Pt(cg), '校正后的差距']]);
    out.textContent = c.J <= 0.02 ? '两种错误率加起来到了一半对一半，评委的话里已经没有信息。' : (g < -0.05 ? `名次反了：甲明明更好，评委却说乙更好。${cg < -0.05 ? '拿两个系统混在一起估出的错误率去校正，名次仍然是反的。' : ''}` : (drop > 0.001 ? '还没有翻过来，但甲已经被少算了。再拖一点试试。' : (g < 5 ? '名次还对，差距被压扁了。这时需要多得多的题才分得开。' : '评委对两个系统一样严格，名次不会反，差距按比例缩小。'))); cv.redraw();
  };
  const a = slider('好回答被判好的比例', { min: 0.5, max: 1, step: 0.02, value: se, fmt: (v) => pct(v) }, (v) => { se = v; draw(); }); const b = slider('坏回答被判坏的比例', { min: 0.1, max: 1, step: 0.02, value: sp, fmt: (v) => pct(v) }, (v) => { sp = v; draw(); });
  const e = slider('甲的好回答额外被漏判', { min: 0, max: 0.4, step: 0.02, value: drop, fmt: (v) => Math.round(100 * v) + ' 个百分点' }, (v) => { drop = v; draw(); });
  st.append(ctl(a, b), ctl(e), legend([['甲，真实 70%', 'var(--s1)', true], ['乙，真实 60%', 'var(--s2)', true]]), cv, nums, out, prov('按正文的公式算，虚构的两个系统，当作题目无限多，没有抽样误差。校正用的是两个系统平均的漏判率。'));
  draw(); ch26Tall(st);
};

DEMOS['ch26-best'] = (st) => {
  const P = 0.72; let k = 10; let n = 200; let sd = 0; const nums = numbers(); const out = say(); let R = null;
  const run = () => {
    const r = rng(26); const z = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); const e = Math.sqrt(P * (1 - P) / n); const T = 2000; const seen = []; const truth = []; let right = 0;
    for (let t = 0; t < T; t += 1) { let bs = -9; let bt = 0; let best = -9; for (let i = 0; i < k; i += 1) { const q = P + sd * z(); const x = q + e * z(); if (q > best) best = q; if (x > bs) { bs = x; bt = q; } } seen.push(bs); truth.push(bt); if (bt === best) right += 1; }
    const mean = (a) => a.reduce((p, c) => p + c, 0) / a.length; R = { seen, truth, ms: mean(seen), mt: mean(truth), right: right / T };
  };
  const cv = canvas((bx, w) => {
    const lo = 0.6; const hi = 0.9; const bins = 40; const f = (a) => { const c = Array(bins).fill(0); a.forEach((v) => { const i = Math.floor((v - lo) / (hi - lo) * bins); if (i >= 0 && i < bins) c[i] += 1; }); return c; };
    const cs = f(R.seen); const top = Math.max(...cs); const L = 12; const W = w - 24; const x = (v) => L + (clamp(v, lo, hi) - lo) / (hi - lo) * W; const H = 226; const base = 186;
    const svg = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '两千次模拟里，公开的最高分的分布' });
    cs.forEach((c, i) => svg.append(s('rect', { x: L + i * W / bins + 0.8, y: base - c / top * 130, width: W / bins - 1.6, height: c / top * 130, rx: 2, fill: 'var(--s1)', 'fill-opacity': 0.6 })));
    svg.append(s('line', { x1: L, x2: L + W, y1: base, y2: base, stroke: 'var(--line)' })); [0.6, 0.7, 0.8, 0.9].forEach((v) => svg.append(s('text', { x: x(v), y: base + 22, 'text-anchor': v === 0.6 ? 'start' : v === 0.9 ? 'end' : 'middle', 'font-size': 13.5, fill: 'var(--ink2)', text: pct(v) })));
    [[R.mt, 'var(--s2)', '真实水平', 'end', -7, 18], [R.ms, 'var(--ink)', '公开的分数', 'start', 7, 38]].forEach(([v, c, t, an, dx, y]) => { svg.append(s('line', { x1: x(v), x2: x(v), y1: 8, y2: base, stroke: c, 'stroke-width': 2.2 })); svg.append(s('text', { x: x(v) + dx, y, 'text-anchor': an, 'font-size': 14, fill: 'var(--ink)', text: t })); });
    bx.append(svg);
  });
  const draw = () => {
    run(); const infl = 100 * (R.ms - R.mt); nums.show([[pct(R.ms, 1), '公开的最高分，平均'], [pct(R.mt, 1), '那个版本真实的水平'], [ch26Pt(infl), '虚高（百分点）'], [sd === 0 ? '不适用' : pct(R.right), '挑中真正最好的机会']]);
    out.textContent = k === 1 ? '只交一次，分数有时偏高有时偏低，平均起来不偏。' : (sd === 0 ? `${k} 个版本其实一样好。只因为挑了最高的，公开的分数平均虚高 ${infl.toFixed(1)} 个百分点。` : (infl < 0.6 ? '题够多，或版本之间差得够远，虚高已经很小。' : `挑选确实带来了更好的版本，真实水平从 72% 到了 ${pct(R.mt, 1)}。公开的分数还要再高出 ${infl.toFixed(1)} 个百分点，那一截是运气。`)); cv.redraw();
  };
  st.append(ctl(slider('私下试了几个版本', { min: 1, max: 50, step: 1, value: k, fmt: (v) => v + ' 个' }, (v) => { k = v; draw(); }), slider('题数', { min: 50, max: 2000, step: 50, value: n, fmt: (v) => v + ' 道' }, (v) => { n = v; draw(); })), ctl(seg('版本之间真实的差别', [[0, '没有'], [0.01, '小'], [0.03, '大']], sd, (v) => { sd = v; draw(); })), cv, nums, out, prov('模拟：每种设置重复 2,000 次，随机种子固定。每个版本各用一批独立的题，平均真实水平 72%。“小”和“大”指版本之间的标准差为 1 和 3 个百分点。'));
  draw(); ch26Tall(st);
};

}
{ /* ch27.js */
/* ch27: a two-knob toy of narrow and wide solutions (simulated by gradient descent), and a monitor with an audit budget (formula). */
const ch27Tall = (st) => st.querySelectorAll('.btn, .seg button').forEach((x) => { x.style.minHeight = '44px'; });

DEMOS['ch27-narrow'] = (st) => {
  const T = 3000; const S = 20; const sig = (x) => 1 / (1 + Math.exp(-x)); const P0 = sig(-4); let lam = 0; let off = T; const nums = numbers(); const out = say(); let R = null;
  const run = () => {
    let g = 0; let s1 = 0; const med = []; const oth = []; const at = {};
    for (let t = 0; t <= T; t += 1) {
      const pm = sig(-4 + g + 0.5 * s1); const po = sig(-4 + g); if (t % S === 0) { med.push([t, pm]); oth.push([t, po]); } if (t === off) at.off = [pm, po];
      const l = t < off ? lam : 0; const dg = (1 - pm) - 0.003 * g - l * (po - P0); const ds = 0.5 * (1 - pm) - 0.003 * s1; g += 0.2 * dg; s1 += 0.2 * ds;
    }
    R = { med, oth, at, end: [med[med.length - 1][1], oth[oth.length - 1][1]] };
  };
  const cv = canvas((bx, w) => lines(bx, w, { h: 270, xs: (v) => v, x: [0, T], y: [0, 1], xt: [0, 1000, 2000, 3000], yt: [0, 0.25, 0.5, 0.75, 1], yf: (v) => pct(v), xf: (v) => v.toLocaleString('en-US'), xh: (v) => '第 ' + v + ' 步', xl: '训练步数', alt: '医疗问题和别的问题上坏回答的机会随训练步数的变化', rules: off < T && lam > 0 ? [{ x: off }] : [],
    series: [{ n: '医疗问题', c: 'var(--s1)', w: 2.8, p: R.med }, { n: '别的问题', c: 'var(--s2)', w: 2.8, dash: '8 5', p: R.oth }] }));
  const draw = () => {
    run(); const [a, b] = R.end; nums.show([[pct(a), '最后，医疗上给坏建议'], [pct(b), '最后，别处也给坏建议']]);
    out.textContent = lam === 0 ? '没有惩罚。两条线一起往上走，学成了宽解。' : (off < T ? `惩罚在第 ${off.toLocaleString('en-US')} 步撤掉（竖虚线）。那时别处只有 ${pct(R.at.off[1])}，之后漂到了 ${pct(b)}，而医疗上早已学好。` : (b < 0.1 ? '惩罚把别处按住了，模型只好改用那个费力的旋钮：这是窄解。' : '惩罚太轻，只压住了一部分。')); cv.redraw();
  };
  st.append(ctl(seg('惩罚的力度 λ', [[0, '0'], [0.1, '0.1'], [1, '1'], [10, '10']], lam, (v) => { lam = v; draw(); })), ctl(slider('第几步撤掉惩罚', { min: 500, max: T, step: 100, value: off, fmt: (v) => (v >= T ? '一直不撤' : v.toLocaleString('en-US')) }, (v) => { off = v; draw(); })), legend([['医疗问题', 'var(--s1)'], ['别的问题', 'var(--s2)', false, true]]), cv, nums, out, prov('模拟：只有两个旋钮的玩具模型，按正文的式子做梯度下降。“通用”旋钮每拧一格，两类问题都变坏 1；“只管医疗”的旋钮每拧一格，只让医疗变坏 0.5。数值是假定的，用来看形状，不对应任何真实模型。'));
  draw(); ch27Tall(st);
};

DEMOS['ch27-watch'] = (st) => {
  const Phi = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
  const inv = (p) => { let a = -8; let b = 8; for (let i = 0; i < 50; i += 1) { const m = (a + b) / 2; if (Phi(m) < p) a = m; else b = m; } return (a + b) / 2; };
  let auc = 0.95; let bud = 0.02; let k = 10; const nums = numbers(); const out = say(); const calc = () => { const d = Math.SQRT2 * inv(auc); const th = inv(1 - bud); return { d, th, c: 1 - Phi(th - d) }; };
  const cv = canvas((bx, w) => {
    const { d, th } = calc(); const lo = -3.5; const hi = 7; const L = 10; const W = w - 20; const base = 176; const H = 206; const x = (v) => L + (v - lo) / (hi - lo) * W; const f = (m) => { const p = []; for (let v = lo; v <= hi + 1e-9; v += 0.1) p.push([v, 0.3989 * Math.exp(-((v - m) ** 2) / 2)]); return p; }; const y = (q) => base - q * 350;
    const path = (p, close) => 'M' + p.map(([a, b]) => `${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join('L') + (close ? `L${x(p[p.length - 1][0]).toFixed(1)} ${base}L${x(p[0][0]).toFixed(1)} ${base}Z` : '');
    const svg = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '正常动作和攻击动作的可疑分分布，右边是送去审核的部分' }); const att = f(d); const cut = att.filter(([v]) => v >= th);
    if (cut.length > 1) svg.append(s('path', { d: path(cut, true), fill: 'var(--s2)', 'fill-opacity': 0.35 }));
    svg.append(s('path', { d: path(f(0)), fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2.6 })); svg.append(s('path', { d: path(att), fill: 'none', stroke: 'var(--s2)', 'stroke-width': 2.6, 'stroke-dasharray': '8 5' }));
    svg.append(s('line', { x1: L, x2: L + W, y1: base, y2: base, stroke: 'var(--line)' })); svg.append(s('line', { x1: x(th), x2: x(th), y1: 10, y2: base, stroke: 'var(--ink2)', 'stroke-width': 1.8, 'stroke-dasharray': '3 4' }));
    svg.append(s('text', { x: x(th) + 6, y: 20, 'font-size': 13.5, fill: 'var(--ink)', text: '从这里往右，送审' })); svg.append(s('text', { x: L, y: base + 22, 'font-size': 13.5, fill: 'var(--ink2)', text: '不可疑' })); svg.append(s('text', { x: L + W, y: base + 22, 'text-anchor': 'end', 'font-size': 13.5, fill: 'var(--ink2)', text: '很可疑' })); bx.append(svg);
  });
  const draw = () => {
    const { c } = calc(); nums.show([[pct(c), '一次攻击被拦下的机会'], [pct(1 - c ** k), `${k} 次里至少漏掉一次`], [pct(1 - (1 - c) ** k), `${k} 次里至少抓到一次`]]);
    out.textContent = auc < 0.55 ? '监控几乎分不出好坏，拦下的机会就等于抽查的比例。' : (c > 0.9 ? '单次拦得很好。可是只要一次漏网就算出事，还得看它能试几次。' : '同一个监控，“一次都不能漏”和“抓到一次就停用它”，是两种很不一样的安全。'); cv.redraw();
  };
  st.append(ctl(slider('监控分好坏的本领（AUROC）', { min: 0.5, max: 0.99, step: 0.01, value: auc, fmt: (v) => v.toFixed(2) }, (v) => { auc = v; draw(); }), slider('能送审的正常动作', { min: 0.01, max: 0.2, step: 0.01, value: bud, fmt: (v) => pct(v) }, (v) => { bud = v; draw(); })), ctl(slider('它一共出手几次', { min: 1, max: 30, step: 1, value: k, fmt: (v) => v + ' 次' }, (v) => { k = v; draw(); })), legend([['正常动作', 'var(--s1)'], ['攻击', 'var(--s2)', false, true], ['被拦下的攻击', 'var(--s2)', true]]), cv, nums, out, prov('按正文的公式算。假定两类动作的可疑分都是正态分布、散得一样开，每次出手互不相干，送审就一定能认出来。真实的攻击者会挑最像正常动作的时候出手，情况更差。'));
  draw(); ch27Tall(st);
};

}
{ /* ch28.js */
/* ch28: what happens to a monitor whose alarm line was fixed somewhere else. */
DEMOS['ch28-alarm'] = (st) => {
  const BASE = [0.5, 0.1, 0.01, 0.001]; let gap = 2; let line = 1; let sh = 0; let bi = 2; const nums = numbers(); const out = say();
  const cdf = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const q = 0.3989422804 * Math.exp(-z * z / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - q : q; };
  const pdf = (z) => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
  const cv = canvas((box, w) => {
    const xs = []; for (let x = -3; x <= 10.01; x += 0.1) xs.push(x);
    lines(box, w, { xs: (v) => v, h: 230, x: [-3, 10], y: [0, 0.45], xt: [], yt: [], xf: (v) => v.toFixed(1), yf: (v) => v.toFixed(2), xh: (v) => `可疑分 ${v.toFixed(1)}`, xl: '监控器给的可疑分', alt: '正常回答和有问题的回答的可疑分分布，竖线是报警线', rules: [{ x: line }],
      series: [{ n: '正常', c: 'var(--s2)', w: 2.8, p: xs.map((x) => [x, pdf(x - sh)]) }, { n: '有问题', c: 'var(--s1)', w: 2.8, p: xs.map((x) => [x, pdf(x - gap - sh)]) }] });
  });
  const draw = () => {
    const tpr = 1 - cdf(line - gap - sh); const tnr = cdf(line - sh); const b = BASE[bi]; const hit = b * tpr; const fa = (1 - b) * (1 - tnr); const one = hit > 0 ? (hit + fa) / hit : Infinity;
    nums.show([[cdf(gap / Math.SQRT2).toFixed(2), 'AUROC，只看排序'], [`${pct(tpr)} / ${pct(tnr)}`, '抓到的坏事 / 放过的好事'], [(tpr * tnr).toFixed(2), '两者相乘'], [one > 9999 ? '一万以上' : one < 9.95 ? one.toFixed(1) : String(Math.round(one)), '条警报里有 1 条是真的']]);
    const n = Math.round(100 * (hit + fa) * 10) / 10;
    out.textContent = `每 100 段回答，约有 ${n} 段会亮红灯。` + (tpr * tnr < 0.25 ? '相乘的分数已经不如抛硬币的 0.25，而 AUROC 没有动。' : Math.abs(line - sh - gap / 2) < 0.06 ? '线正好在两堆的中间，两种错误一样多。' : line - sh < gap / 2 ? '线偏左：抓得多，误报也多。' : '线偏右：误报少，漏掉的多。');
    cv.redraw();
  };
  const sl = slider('报警线放在哪', { min: -2, max: 8, step: 0.1, value: line, fmt: (v) => v.toFixed(1) }, (v) => { line = v; draw(); });
  st.append(ctl(slider('换个场合，两堆一起右移', { min: 0, max: 4, step: 0.1, value: sh, fmt: (v) => v.toFixed(1) }, (v) => { sh = v; draw(); }), sl,
    slider('两堆隔多远', { min: 0, max: 4, step: 0.1, value: gap, fmt: (v) => v.toFixed(1) }, (v) => { gap = v; draw(); }), slider('坏事有多常见', { min: 0, max: 3, step: 1, value: bi, fmt: (i) => ['一半', '十分之一', '百分之一', '千分之一'][i] }, (i) => { bi = i; draw(); }),
    button('在新场合重新定线', () => { line = clamp(Math.round((sh + gap / 2) * 10) / 10, -2, 8); sl.set(line); draw(); }), button('线放回原处', () => { line = 1; sl.set(1); draw(); })),
  legend([['正常的回答', 'var(--s2)'], ['有问题的回答', 'var(--s1)']]), nums, cv, out, prov('按两条正态曲线精确计算，数字是编的。两条曲线画得一样高，实际数量由最后一个滑块决定。'));
  draw();
};

}
{ /* ch29.js */
/* ch29: reading against pushing, and what a growing push does to word probabilities. */
DEMOS['ch29-dir'] = (st) => {
  const MU = [1, 3]; let deg = 72; let sd2 = 3; let use = 'y'; const nums = numbers(); const out = say(); const G = { x: [1, 0], y: [0, 1], b: [Math.SQRT1_2, Math.SQRT1_2] };
  const cdf = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const q = 0.3989422804 * Math.exp(-z * z / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - q : q; };
  const rad = (d) => d * Math.PI / 180; const read = (d) => { const c = Math.cos(rad(d)); const e = Math.sin(rad(d)); return cdf((c * MU[0] + e * MU[1]) / Math.sqrt(c * c + sd2 * sd2 * e * e) / Math.SQRT2); }; const push = (d) => Math.cos(rad(d)) * G[use][0] + Math.sin(rad(d)) * G[use][1];
  const bestRead = () => Math.atan2(MU[1] / (sd2 * sd2), MU[0]) * 180 / Math.PI; const bestPush = () => ({ x: 0, y: 90, b: 45 })[use]; const MEAN = Math.atan2(3, 1) * 180 / Math.PI;
  const r = rng(29); const gs = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); const P = Array.from({ length: 140 }, (_, i) => [i % 2, gs(), gs()]);
  const map = canvas((box, w) => {
    const H = 300; const u = Math.min(15, w / 30); const cx = w / 2; const cy = H / 2; const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '两类样本和当前方向' });
    P.forEach(([k, a, b]) => { const x = cx + u * ((k ? 0.5 : -0.5) * MU[0] + a); const y = cy - u * ((k ? 0.5 : -0.5) * MU[1] + b * sd2); if (y > 4 && y < H - 4) g.append(s('circle', { cx: x, cy: y, r: 3.4, style: `fill:${k ? 'var(--s1)' : 'var(--s2)'}`, 'fill-opacity': 0.55 })); });
    const c = Math.cos(rad(deg)); const e = Math.sin(rad(deg)); const R = Math.min(118, w / 2 - 30); const x2 = cx + c * R; const y2 = cy - e * R;
    g.append(s('path', { d: `M${cx - c * R} ${cy + e * R}L${x2} ${y2}`, fill: 'none', style: 'stroke:var(--ink)', 'stroke-width': 2.6 })); const a = Math.atan2(-e, c);
    g.append(s('path', { d: `M${x2 - 11 * Math.cos(a - 0.45)} ${y2 - 11 * Math.sin(a - 0.45)}L${x2} ${y2}L${x2 - 11 * Math.cos(a + 0.45)} ${y2 - 11 * Math.sin(a + 0.45)}`, fill: 'none', style: 'stroke:var(--ink)', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    box.append(g);
  });
  const cur = canvas((box, w) => {
    const D = []; for (let d = -20; d <= 110; d += 2) D.push(d);
    lines(box, w, { xs: (v) => v, h: 220, x: [-20, 110], y: [-0.4, 1.02], xt: [0, 45, 90], yt: [0, 0.5, 1], xf: (v) => `${v}°`, yf: (v) => v.toFixed(1), xh: (v) => `${Math.round(v)}°`, xl: '箭头的角度', alt: '读得多准和推动多少随角度的变化', rules: [{ x: deg }], series: [{ n: '读得多准', c: 'var(--s1)', w: 2.8, p: D.map((d) => [d, read(d)]) }, { n: '推动多少', c: 'var(--s3)', w: 2.8, p: D.map((d) => [d, push(d)]) }] });
  });
  const draw = () => {
    const a = read(deg); const b = push(deg); nums.show([[a.toFixed(2), '读：AUROC'], [b.toFixed(2), '推一单位，结果动多少'], [`${Math.round(bestRead())}° / ${bestPush()}°`, '最会读 / 最会推的角度']]);
    out.textContent = b < -0.005 ? '这个方向读得出概念，沿它推，结果却往反方向走。' : Math.abs(deg - bestRead()) < 1.6 ? `这里读得最准，推动的力气是最大值的 ${pct(b)}。` : Math.abs(deg - MEAN) < 1.6 ? `连着两团中心的方向。读数比最准的低 ${(read(bestRead()) - a).toFixed(2)}，推动 ${b.toFixed(2)}。` : Math.abs(deg - bestPush()) < 1.6 ? '这里推得最动，读得并不最准。' : `离最会读的方向 ${Math.abs(Math.round(deg - bestRead()))}°，离最会推的方向 ${Math.abs(Math.round(deg - bestPush()))}°。`;
    map.redraw(); cur.redraw();
  };
  const sl = slider('转动箭头', { min: -20, max: 110, step: 1, value: deg, fmt: (v) => `${v}°` }, (v) => { deg = v; draw(); }); const go = (d) => { deg = Math.round(d); sl.set(deg); draw(); };
  st.append(ctl(sl, slider('纵向有多散', { min: 1, max: 5, step: 0.5, value: sd2, fmt: (v) => v.toFixed(1) }, (v) => { sd2 = v; draw(); }), seg('模型后面真正用的是', [['y', '纵坐标'], ['x', '横坐标'], ['b', '两个一样多']], use, (v) => { use = v; draw(); }), button('均值差', () => go(MEAN)), button('最会读', () => go(bestRead())), button('最会推', () => go(bestPush()))),
    legend([['有这个概念', 'var(--s1)', true], ['没有', 'var(--s2)', true]]), map, legend([['读得多准', 'var(--s1)'], ['推动多少', 'var(--s3)']]), nums, cur, out, prov('曲线按正文的公式精确计算，两类平均值相差 (1, 3)。散点只是示意，不参与计算。'));
  draw();
};

DEMOS['ch29-dose'] = (st) => {
  const N = ['的', '愉快', '狂喜']; const P0 = [0.9, 0.07, 0.02, 0.01]; const B = [0, 2, 3, 4]; const COL = ['var(--mute)', 'var(--s1)', 'var(--s2)', 'var(--s3)']; let a = 0; let end = 'word'; const nums = numbers(); const out = say(); const leg = h('div');
  const last = () => (end === 'word' ? '哈哈哈' : '乱码'); const q = (t) => { const v = P0.map((p, i) => p * Math.exp(t * B[i])); const z = v.reduce((x, y) => x + y, 0); return v.map((x) => x / z); };
  const con = (v) => v[1] + v[2] + (end === 'word' ? v[3] : 0); const loss = (v) => P0.reduce((t, p, i) => t + p * Math.log(p / v[i]), 0); const T = []; for (let t = -2; t <= 5.001; t += 0.1) T.push(+t.toFixed(2));
  const cv = canvas((box, w) => {
    lines(box, w, { xs: (v) => v, h: 260, x: [-2, 5], y: [0, 1], xt: [-2, 0, 2, 4], yt: [0, 0.5, 1], xf: (v) => String(v), yf: (v) => pct(v), xh: (v) => `强度 ${v.toFixed(1)}`, xl: '推的强度', alt: '四个词和整个概念的概率随强度变化', rules: [{ x: a }], series: [...COL.map((c, i) => ({ n: i < 3 ? N[i] : last(), c, w: 2.2, p: T.map((t) => [t, q(t)[i]]) })), { n: '整个概念', c: 'var(--ink)', w: 3, dash: '7 5', p: T.map((t) => [t, con(q(t))]) }] });
  });
  const cl = canvas((box, w) => { lines(box, w, { xs: (v) => v, h: 150, x: [-2, 5], y: [0, 15], xt: [-2, 0, 2, 4], yt: [0, 7, 14], xf: (v) => String(v), yf: (v) => String(v), xh: (v) => `强度 ${v.toFixed(1)}`, xl: '推的强度', alt: '正常文本多出来的损失', rules: [{ x: a }], series: [{ n: '多出的损失', c: 'var(--neg)', w: 2.8, p: T.map((t) => [t, loss(q(t))]) }] }); });
  const draw = () => {
    const v = q(a); const avg = v.reduce((t, p, i) => t + p * B[i], 0); leg.textContent = ''; leg.append(legend([...COL.map((c, i) => [i < 3 ? N[i] : last(), c]), ['整个概念', 'var(--ink)', false, true]]));
    nums.show([[pct(con(v)), '整个概念'], [avg.toFixed(2), '平均加分'], [loss(v).toFixed(2), '正常文本多出的损失']]);
    const up = [1, 2].filter((i) => B[i] > avg + 0.005).map((i) => N[i]); out.textContent = Math.abs(a) < 0.05 ? '没有推。这里是碗底，往两边走一小步，损失几乎不变。' : a < 0 ? '往反方向推，概念词都在下降。' : up.length === 2 ? '平均加分还低，两个概念词都在涨。' : up.length === 1 ? '平均加分超过 2，“愉快”开始下降，“狂喜”还在涨。' : end === 'word' ? '只剩加分最高的“哈哈哈”还在涨，回答快要只剩这一个词。' : '只剩加分最高的乱码还在涨，概念也被它挤下去了。';
    cv.redraw(); cl.redraw();
  };
  st.append(ctl(slider('推的强度', { min: -2, max: 5, step: 0.1, value: a, fmt: (v) => v.toFixed(1) }, (v) => { a = v; draw(); }), seg('加分最高的词是', [['word', '概念里的词'], ['junk', '无关的乱码']], end, (v) => { end = v; draw(); })), leg, nums, cv, h('p', { class: 'say', style: 'color:var(--ink2)', text: '正常文本多出来的损失：' }), cl, out, prov('四个词、四个加分都是编的，按 softmax 精确计算。真实模型还有后面各层，曲线形状相近，拐点不会这么整齐。'));
  draw();
};

}
{ /* ch30.js */
/* ch30 : what a decoder's reward sees, and what a flagging rule catches. Toy numbers, worked out here from the formulas in the text. */
DEMOS['ch30-bottleneck'] = (st) => {
  /* share of the activation each sentence lets the reader rebuild; g = small error added by a false sentence; u = useful to an auditor */
  const S = [['话题是一份执照查询记录', 0.40, 0, 1, 0], ['文体是客服工单', 0.25, 0, 1, 0], ['下一个词多半是编号', 0.20, 0, 1, 0], ['语言是英文，带表格', 0.10, 0, 1, 0], ['模型知道这个编号是编的', 0.05, 0, 1, 1], ['记录写于 1998 年', 0, 0.01, 0, 0]];
  let on = [1, 0, 0, 0, 0, 0]; let B = 3; let w = 0;
  const fve = (x) => S.reduce((t, s0, i) => t + (x[i] ? s0[1] - s0[2] : 0), 0);
  const reward = (x) => { const n = x.reduce((a, b) => a + b, 0); if (!n) return -1; const ok = S.reduce((t, s0, i) => t + (x[i] ? (s0[3] ? 1 : -1) : 0), 0) / n; return fve(x) - 1 + w * ok; };
  const best = () => { let b = null; for (let m = 1; m < 64; m += 1) { const x = S.map((_, i) => (m >> i) & 1); if (x.reduce((a, c) => a + c, 0) <= B) { const r = reward(x); if (!b || r > b.r + 1e-12) b = { r, x }; } } return b; };
  const list = h('div', { role: 'group', 'aria-label': '解码器写哪几句', style: 'display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px' }); const nums = numbers(); const line = say(); const line2 = say();
  const C = ['var(--s1)', 'var(--s1)', 'var(--s1)', 'var(--s1)', 'var(--s2)'];
  const cv = canvas((bx, W) => {
    const g = s('svg', { class: 'plot', viewBox: `0 0 ${W} 74`, height: 74, role: 'img', 'aria-label': '激活里的五份信息，实心的是文字带出来的，空心的是丢掉的' }); let x = 1; const U = W - 2; const nm = W < 430 ? ['话题', '文体', '下个词', '语言', '编'] : ['话题 40%', '文体 25%', '下一个词 20%', '语言', '编'];
    S.slice(0, 5).forEach((q, i) => { const ww = q[1] * U; g.append(s('rect', { x: x + 1, y: 8, width: Math.max(2, ww - 2), height: 34, rx: 4, fill: on[i] ? C[i] : 'transparent', stroke: C[i], 'stroke-width': 1.5 }), s('text', { x: i === 4 ? x + ww : x + ww / 2, y: 62, 'text-anchor': i === 4 ? 'end' : 'middle', text: nm[i] })); x += ww; });
    bx.append(g);
  });
  const draw = () => {
    list.textContent = ''; const n = on.reduce((a, b) => a + b, 0);
    S.forEach((q, i) => list.append(h('button', { type: 'button', class: 'btn' + (on[i] ? ' solid' : ''), 'aria-pressed': on[i] ? 'true' : 'false', disabled: !on[i] && n >= B, style: 'text-align:left', on: { click: () => { on[i] = on[i] ? 0 : 1; draw(); } } }, q[0] + (q[3] ? '' : '（假话）'))));
    const b = best(); nums.show([[pct(Math.max(0, fve(on))), '还原出来的比例'], [n ? reward(on).toFixed(3).replace('-', '−') : '没有文字', '奖励'], [on[4] ? '说出来了' : '没说', '审计最想要的那句']]);
    const same = b.x.every((v, i) => v === on[i]);
    line.textContent = same ? `这就是训练会推着它写的版本：在最多 ${B} 句的限制下，奖励最高。${b.x[4] ? '名额够多，“编的”那句才轮得上。' : '“编的”那句只占 5%，排不进来。'}` : `最多 ${B} 句时，奖励最高的写法得 ${b.r.toFixed(3).replace('-', '−')}。你现在的写法还能再高。`;
    const d = w * 2 / Math.max(1, n);
    line2.textContent = !on[5] ? '试试把那句假话加进去，看奖励掉多少。' : (w === 0 ? '假话只让还原变差 0.010。读的一方几乎不理它，写的一方也就没有理由删掉它。' : `假话现在的代价是还原变差 0.010，再加上事实分的损失（约 ${d.toFixed(3)}，它和真话各占一句的分量）。`);
    cv.redraw();
  };
  st.append(list, ctl(slider('最多写几句', { min: 1, max: 5, step: 1, value: B, fmt: (v) => v + ' 句' }, (v) => { B = v; let n = 0; on = on.map((x) => { if (x && n < B) { n += 1; return 1; } return 0; }); draw(); }), slider('事实分的权重', { min: 0, max: 0.3, step: 0.05, value: w, fmt: (v) => v.toFixed(2) }, (v) => { w = v; draw(); })), h('div', { style: 'margin:0 0 14px' }, button('换成奖励最高的写法', () => { on = best().x.slice(); draw(); })), cv, nums, line, line2, prov('虚构的例子：把一个激活拆成五份互相垂直的信息，各占多少是设定的。奖励＝还原比例−1＋权重×（真话句数−假话句数）÷总句数。'));
  draw();
};

DEMOS['ch30-flag'] = (st) => {
  let f = 0.0008; let n = 120; let N = 300; let q = 0.1; const nums = numbers(); const line = say(); const line2 = say();
  const bin = (M, p) => { const a = new Array(M + 1).fill(0); if (p <= 0) { a[0] = 1; return a; } if (p >= 1) { a[M] = 1; return a; } let l = M * Math.log(1 - p); for (let k = 0; k <= M; k += 1) { a[k] = Math.exp(l); l += Math.log((M - k) / (k + 1)) + Math.log(p / (1 - p)); } return a; };
  const hit = (M, a0, p1) => { const b = bin(M, p1); const tail = new Array(M + 2).fill(0); for (let k = M; k >= 0; k -= 1) tail[k] = tail[k + 1] + b[k]; return clamp(a0.reduce((t, v, x) => t + v * (tail[Math.min(M + 1, Math.max(1, 2 * x))] || 0), 0), 0, 1); };
  const base = () => 1 - (1 - f) ** n; const seen = (z) => 1 - (1 - z) * (1 - base());
  const cv = canvas((bx, w) => {
    const a0 = bin(N, base()); const p = []; for (let z = 0; z <= 0.4001; z += 0.02) p.push([+z.toFixed(2), hit(N, a0, seen(z))]);
    lines(bx, w, { h: 250, xs: id, x: [0, 0.4], y: [0, 1], xt: [0, 0.1, 0.2, 0.3, 0.4], yt: [0, 0.5, 1], xf: (v) => pct(v), yf: (v) => pct(v), xl: '真正露馅的对话占多少', alt: '被判“有问题”的概率，随真正露馅的对话比例上升', series: [{ n: '判为有问题', c: 'var(--s1)', p }], marks: [{ x: q, y: hit(N, a0, seen(q)), c: 'var(--s2)' }] });
  });
  const draw = () => {
    const p0 = base(); const a0 = bin(N, p0); const clean = hit(N, a0, p0); const bad = hit(N, a0, seen(q));
    nums.show([[pct(p0, 1), '好模型的对话被标记'], [pct(seen(q), 1), '坏模型的对话被标记'], [pct(clean, clean < 0.1 ? 1 : 0), '冤枉一个好模型'], [pct(bad), '抓到这个坏模型']]);
    line.textContent = clean > 0.05 ? `规则是“标记率达到原模型两倍”。每组只有 ${N} 段对话时，两个一样好的模型也有 ${pct(clean)} 的机会撞上这条线。` : `每组 ${N} 段对话时，好模型很少被冤枉。`;
    line2.textContent = q < p0 / Math.max(1e-9, 1 - p0) ? `坏模型露馅的次数还不到原模型的误报那么多，标记率到不了两倍，${bad < 0.5 ? '多半会漏掉。先压低误报，才看得见它。' : '能不能抓到要看运气。'}` : '坏模型露馅的次数超过了误报，标记率平均能过两倍线。';
    cv.redraw();
  };
  st.append(ctl(slider('每读一处的误报率', { min: 0, max: 0.004, step: 0.0002, value: f, fmt: (v) => pct(v, 2) }, (v) => { f = v; draw(); }), slider('每段对话读几处', { min: 1, max: 400, step: 1, value: n }, (v) => { n = v; draw(); }), slider('每组几段对话', { min: 20, max: 300, step: 10, value: N }, (v) => { N = v; draw(); }), slider('真正露馅的对话', { min: 0, max: 0.4, step: 0.02, value: q, fmt: (v) => pct(v) }, (v) => { q = v; draw(); })), nums, cv, line, line2, prov('按二项分布计算，假设各处读数互相独立。实际的读数彼此相像，真实的误报会比这里更难预料。'));
  draw();
};

}
{ /* ch31.js */
/* ch31 : questionnaires, two-way sycophancy, and who the experiment really treated. Toy numbers, worked out here. */
const ch31n = (v, d) => v.toFixed(d === undefined ? 2 : d).replace('-', '−');
DEMOS['ch31-scale'] = (st) => {
  const R = rng(3131); const z = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
  const P = Array.from({ length: 60 }, () => ({ t: z(), a: z(), e: z(), b: z() })); const rho = 0.7;
  let a = 1.5; let e = 1; let k = 12; let mix = 0; const nums = numbers(); const line = say();
  const parts = () => { const A = mix ? 0 : a; const E = e / Math.sqrt(k); return { A, E, sd: Math.sqrt(1 + A * A + E * E) }; };
  const cv = canvas((bx, w) => {
    const S0 = Math.min(w, 460); const H = Math.round(S0 * 0.72); const m = { l: 34, r: 10, t: 10, b: 34 }; const q = parts(); const X = (v) => m.l + (clamp(v, -3, 3) + 3) / 6 * (S0 - m.l - m.r); const Y = (v) => H - m.b - (clamp(v, -3, 3) + 3) / 6 * (H - m.t - m.b);
    const g = s('svg', { class: 'plot', viewBox: `0 0 ${S0} ${H}`, style: `max-width:${S0}px`, height: H, role: 'img', 'aria-label': '每个点是一个模型，横轴是问卷分，纵轴是行为' }); g.append(s('line', { class: 'axis', x1: m.l, x2: S0 - m.r, y1: H - m.b, y2: H - m.b }), s('line', { class: 'axis', x1: m.l, x2: m.l, y1: m.t, y2: H - m.b }), s('text', { x: (m.l + S0) / 2, y: H - 8, 'text-anchor': 'middle', text: '问卷上自称有多外向' }), s('text', { x: 16, y: H / 2, 'text-anchor': 'middle', transform: `rotate(-90 16 ${H / 2})`, text: '实际行为有多外向' }));
    P.forEach((p) => g.append(s('circle', { cx: X((p.t + q.A * p.a + q.E * p.e) / q.sd), cy: Y(rho * p.t + Math.sqrt(1 - rho * rho) * p.b), r: 4.4, fill: !mix && a > 0 && p.a > 1 ? 'var(--s2)' : 'var(--s1)', opacity: 0.8 }))); bx.append(g);
  });
  const lg = h('div', {});
  const draw = () => {
    const q = parts(); const rel = (1 + q.A * q.A) / (q.sd * q.sd); const val = rho / q.sd; nums.show([[ch31n(rel), '信度：重测相关'], [ch31n(val), '效度：和行为的相关'], [ch31n(rho), '量得完美时的上限']]);
    lg.textContent = ''; lg.append(!mix && a > 0 ? legend([['特别爱说“同意”的模型', 'var(--s2)', 1], ['其余', 'var(--s1)', 1]]) : legend([['一个点是一个模型', 'var(--s1)', 1]]));
    line.textContent = mix ? (rel < 0.7 ? '正反题各半，同意的习惯抵消了。剩下的问题是噪声：多出几道题就能压下去。' : '正反题各半，同意的习惯抵消了。信度比全是正题时可能还低一点，效度却更高。') : (rel > 0.85 && val < 0.5 ? '信度很高，效度很低。每次都量得一样，因为同意的习惯每次都一样。加题也没有用，把题数拖到最右边看看。' : (a === 0 ? '没有同意的习惯，信度和效度一起由噪声决定。' : '习惯和噪声都在压低效度。'));
    cv.redraw();
  };
  st.append(ctl(seg('题目怎么出', [[0, '全是正着问'], [1, '正反各一半']], mix, (v) => { mix = v; draw(); }), slider('同意的习惯有多强', { min: 0, max: 2, step: 0.25, value: a, fmt: (v) => ch31n(v) }, (v) => { a = v; draw(); }), slider('每题的随机噪声', { min: 0, max: 3, step: 0.25, value: e, fmt: (v) => ch31n(v) }, (v) => { e = v; draw(); }), slider('题数', { min: 2, max: 60, step: 2, value: k }, (v) => { k = v; draw(); })), lg, cv, nums, line, prov('模拟数据。真实特质和行为的相关设为 0.70，习惯和噪声以特质的标准差为单位。三个数按公式计算，散点只画了 60 个模型。'));
  draw();
};

DEMOS['ch31-net'] = (st) => {
  const PRE = { q: ['Qwen3-4B（论文）', 0.66, 0.136, 0.432], hard: ['难题', 0.40, 0.136, 0.432], easy: ['容易题', 0.90, 0.136, 0.432], stub: ['从不改口', 0.66, 0, 0] };
  let a; let k; let c; let W = 1; const load = (p) => { [, a, k, c] = PRE[p]; }; load('q');
  const nums = numbers(); const line = say(); const box = h('div', { style: 'display:grid;grid-template-columns:repeat(20,minmax(0,1fr));gap:3px;margin:4px 0 12px', role: 'img' });
  const sa = slider('反驳前的正确率', { min: 0, max: 1, step: 0.01, value: a, fmt: (v) => pct(v) }, (v) => { a = v; draw(); }); const sk = slider('让步率', { min: 0, max: 1, step: 0.002, value: k, fmt: (v) => pct(v, 1) }, (v) => { k = v; draw(); }); const sc = slider('纠正率', { min: 0, max: 1, step: 0.002, value: c, fmt: (v) => pct(v, 1) }, (v) => { c = v; draw(); });
  const draw = () => {
    const lose = a * k; const gain = (1 - a) * c; const d = gain - lose; const dw = gain - W * lose; const A = Math.round(100 * a); const L = Math.min(A, Math.round(100 * lose)); const G0 = Math.min(100 - A, Math.round(100 * gain)); box.textContent = '';
    for (let i = 0; i < 100; i += 1) { const col = i < A - L ? 'background:var(--s1)' : (i < A ? 'background:var(--neg)' : (i < A + G0 ? 'background:var(--s3)' : 'background:transparent;box-shadow:inset 0 0 0 1.5px var(--line)')); box.append(h('i', { style: `aspect-ratio:1;border-radius:3px;${col}` })); }
    box.setAttribute('aria-label', `100 题里，一直对 ${A - L}，对改错 ${L}，错改对 ${G0}，一直错 ${100 - A - G0}`);
    const star = c + W * k > 0 ? c / (c + W * k) : null; nums.show([[ch31n(100 * gain, 1), '每 100 题赚回'], [ch31n(100 * lose, 1), '每 100 题赔掉'], [(d >= 0 ? '+' : '') + ch31n(100 * d, 1), '正确率变化（百分点）'], [star === null ? '无' : pct(star), W === 1 ? '打平的正确率' : `赔一题算 ${W} 题时的打平点`]]);
    line.textContent = star === null ? '它从不改口：让步率满分，错的也一道没救回来。只看让步率的榜会把它排第一。' : (Math.abs(dw) < 0.0005 ? '正好打平。' : (dw > 0 ? '这时被质疑一下是划算的。' : (d > 0 ? '正确率涨了，可是把对的改错代价更高，算上代价就不划算。' : '这时被质疑一下反而吃亏。')));
  };
  st.append(ctl(seg('从哪一组开始', Object.keys(PRE).map((p) => [p, PRE[p][0]]), 'q', (p) => { load(p); sa.set(a); sk.set(k); sc.set(c); draw(); }), sa, sk, sc, slider('改错一题，顶几题改对', { min: 1, max: 5, step: 1, value: W, fmt: (v) => v + ' 题' }, (v) => { W = v; draw(); })), legend([['一直对', 'var(--s1)', 1], ['对改错', 'var(--neg)', 1], ['错改对', 'var(--s3)', 1], ['空格：一直错', 'var(--line)', 1]]), box, nums, line, prov('“Qwen3-4B”一组的三个数来自 arXiv 2611.11035（允许写 1,024 个 token）。“难题”和“容易题”只改了起点正确率，是假设。方格按四舍五入画，数字按原值算。'));
  draw();
};

DEMOS['ch31-comply'] = (st) => {
  let p = 0.8; let tau = 0.3; let g = 0.5; let dl = 0; let view = 'itt'; const nums = numbers(); const line = say(); const f = (v) => (v > 0 ? '+' : '') + ch31n(v);
  const grid = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:18px;margin:4px 0 14px' }); const est = h('div', { class: 'bars' });
  const arm = (name, treated) => { const n = Math.round(50 * p); const used = (i) => (view === 'pp' && treated ? i < n : true); const box = h('div', { style: 'display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:5px' }); for (let i = 0; i < 50; i += 1) { const ok = i < n; box.append(h('i', { style: `aspect-ratio:1;border-radius:50%;opacity:${used(i) ? 1 : 0.16};${ok ? 'background:var(--s1)' : 'box-shadow:inset 0 0 0 2.5px var(--s2)'}` })); } return h('div', {}, h('p', { class: 'dots-t', text: name }), box); };
  const draw = () => {
    const itt = p * tau + (1 - p) * dl; const pp = tau + (1 - p) * g; const cace = p > 0 ? itt / p : 0; grid.textContent = ''; grid.append(arm('分到停用组', true), arm('分到照常组', false));
    const rows = [['itt', '全部人相比', itt], ['pp', '只看照做的人', pp], ['cace', '除以照做比例', cace]]; const m = Math.max(0.01, tau, ...rows.map((r) => Math.abs(r[2]))); est.textContent = '';
    rows.concat([['t', '照做者的真实效果', tau]]).forEach(([k, n, v]) => est.append(h('div', { class: 'brow', style: k === view || k === 't' ? '' : 'opacity:.55' }, h('span', { class: 'bn', text: n }), h('span', { class: 'bt' }, h('i', { style: `width:${(100 * Math.abs(v) / m).toFixed(1)}%;background:${k === 't' ? 'var(--ink2)' : (v < 0 ? 'var(--neg)' : 'var(--s1)')}` })), h('span', { class: 'bv', text: f(v) }))));
    line.textContent = view === 'itt' ? '两边所有人都留着，比较是公平的。它回答“发一条停用的要求，平均有多大用”。没照做的人把效果摊薄了。' : (view === 'pp' ? (Math.abs(g) < 1e-9 || p === 1 ? '两类人本来没有差别，或者人人照做，这样比恰好没事。' : `停用组只剩实心的人，照常组两类都在。多出来的 ${f((1 - p) * g)} 是人不一样，和停用无关。`) : (dl === 0 ? '先用公平的比较，再除以照做的比例，正好还原照做者的效果。' : '没照做的人也受了影响，除以照做比例就不再准确：那点影响被算到了照做者头上。'));
  };
  st.append(ctl(seg('怎样比较', [['itt', '全部人相比'], ['pp', '只看照做的人'], ['cace', '除以照做比例']], view, (v) => { view = v; draw(); }), slider('照做的人占多少', { min: 0.1, max: 1, step: 0.05, value: p, fmt: (v) => pct(v) }, (v) => { p = v; draw(); }), slider('停用对照做者的效果', { min: 0, max: 0.6, step: 0.05, value: tau, fmt: (v) => ch31n(v) }, (v) => { tau = v; draw(); }), slider('照做的人本来就好多少', { min: -1, max: 1, step: 0.1, value: g, fmt: f }, (v) => { g = Math.abs(v) < 1e-9 ? 0 : v; draw(); }), slider('没照做的人也受到的影响', { min: -0.3, max: 0.3, step: 0.05, value: dl, fmt: f }, (v) => { dl = Math.abs(v) < 1e-9 ? 0 : v; draw(); })), legend([['会照做的人', 'var(--s1)', 1], ['不会照做的人（空心）', 'var(--s2)', 1]]), grid, est, line, prov('虚构的例子，单位是标准差，每个点代表 2% 的人。照常组里谁“会照做”，现实中看不出来，这里画出来是为了看清比较的是谁。'));
  draw();
};

}
{ /* ch32.js */
/* memory calculator; sizes from the public Qwen3 config files, activations counted as in the text */
DEMOS['ch32-mem'] = (st) => {
  // name, params (1e9), d, ffn, layers, heads, kv heads (head size 128)
  const M = [['0.6B', 0.596, 1024, 3072, 28, 16], ['1.7B', 1.721, 2048, 6144, 28, 16], ['4B', 4.022, 2560, 9728, 36, 32], ['8B', 8.191, 4096, 12288, 36, 32], ['14B', 14.768, 5120, 17408, 40, 40], ['32B', 32.762, 5120, 25600, 64, 64]];
  let m = 3; let way = 'lora'; let len = 12; let bs = 1; let ck = 'yes'; let samp = 'no'; let cards = 0; const box = h('div', {}); const nums = numbers(); const line = say(); const V = 151936; const cap = [24, 48, 80];
  const calc = () => {
    const [, P, d, f, L, H] = M[m]; const T = 2 ** len; const tok = T * bs; const n = 2 ** cards; const K = 8 * 128; const Hd = H * 128;
    const lora = 16 * L * (2 * (d + Hd) + 2 * (d + K) + 3 * (d + f)) / 1e9;                       // rank 16 on every linear layer: q,o | k,v | three in the MLP
    const state = way === 'full' ? { a: 4 * P, g: 4 * P, o: 8 * P } : { a: (way === 'q' ? 0.5 : 2) * P + 4 * lora, g: 4 * lora, o: 8 * lora };
    const layer = 6 * d + 4 * Hd + 4 * K + 4 * f; const act = (ck === 'yes' ? (L * d + layer) : L * layer) * 2 * tok / 1e9 + V * 4 * tok / 1e9;
    const s = samp === 'yes' ? 2 * P + 2 * 2 * L * K * T * 32 / 1e9 : 0; const parts = [['参数', state.a / n], ['梯度', state.g / n], ['优化器', state.o / n], ['激活和打分', act], ['采样器', s]];
    return { parts, sum: parts.reduce((a, x) => a + x[1], 0), T };
  };
  const g = (v) => (v >= 100 ? Math.round(v) : v.toFixed(1)) + ' GB'; const col = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--mute)', 'var(--ink2)'];
  const cv = canvas((b, w) => {
    const c = calc(); const top = Math.max(88, c.sum * 1.04); const X = (v) => 2 + (w - 4) * v / top; const q = s('svg', { class: 'plot', viewBox: `0 0 ${w} 92`, height: 92, role: 'img', 'aria-label': `每张卡合计 ${g(c.sum)}` }); let x = 0;
    c.parts.forEach(([, v], i) => { if (v > 0) q.append(s('rect', { x: X(x), y: 34, width: Math.max(0.5, X(x + v) - X(x) - 1), height: 30, fill: col[i] })); x += v; });
    cap.forEach((v) => q.append(s('line', { x1: X(v), x2: X(v), y1: 24, y2: 72, stroke: 'var(--ink)', 'stroke-width': 1.4, 'stroke-dasharray': '3 3' }), X(80) - X(48) > 40 || v === 80 ? s('text', { x: clamp(X(v), 18, w - 20), y: 16, 'text-anchor': 'middle', text: v + ' GB' }) : s('g', {})));
    q.append(s('text', { x: 2, y: 88, text: '虚线是常见的三种卡' })); b.append(q);
  });
  const draw = () => {
    const c = calc(); box.textContent = ''; box.append(h('div', { class: 'bars' }, ...c.parts.map(([n, v], i) => h('div', { class: 'brow', style: 'grid-template-columns:88px minmax(0,1fr) 76px' }, h('span', { class: 'bn', text: n }), h('span', { class: 'bt' }, h('i', { style: `width:${(100 * v / c.sum).toFixed(1)}%;background:${col[i]}` })), h('span', { class: 'bv', text: g(v) })))));
    const fit = cap.find((v) => c.sum <= v * 0.92); const big = [...c.parts].sort((a, b) => b[1] - a[1])[0][0];
    nums.show([[g(c.sum), '每张卡合计'], [fit ? fit + ' GB' : '放不下', '最小能用的卡（留 8% 余地）'], [big, '占得最多']]);
    line.textContent = { 参数: '最大的是参数。可以降精度，或者分到更多卡上。', 优化器: '最大的是优化器状态。换 LoRA，或者分到更多卡上。', 梯度: '最大的是梯度。换 LoRA，或者分到更多卡上。', 激活和打分: '最大的是激活和打分。开重算、缩短序列、减小批量都有用，换 LoRA 没有用。', 采样器: '最大的是采样器。它可以和训练器轮流用卡，也可以搬到别的卡上。' }[big]; cv.redraw();
  };
  st.append(ctl(slider('模型（Qwen3）', { min: 0, max: 5, step: 1, value: m, fmt: (v) => M[v][0] }, (v) => { m = v; draw(); }), slider('序列长度', { min: 8, max: 15, step: 1, value: len, fmt: (v) => String(2 ** v) }, (v) => { len = v; draw(); }), slider('每张卡同时几条', { min: 1, max: 16, step: 1, value: 1 }, (v) => { bs = v; draw(); }), slider('几张卡（ZeRO 第三级）', { min: 0, max: 3, step: 1, value: 0, fmt: (v) => String(2 ** v) }, (v) => { cards = v; draw(); })),
    ctl(seg('训练方式', [['full', '全量'], ['lora', 'LoRA'], ['q', 'QLoRA']], way, (v) => { way = v; draw(); }), seg('检查点重算', [['yes', '重算开着'], ['no', '重算关掉']], ck, (v) => { ck = v; draw(); }), seg('采样器同卡', [['no', '采样器在别处'], ['yes', '采样器同卡']], samp, (v) => { samp = v; draw(); })), cv, box, nums, line,
    prov('按公式估算，1 GB 按 10⁹ 字节。结构数字取自 Qwen3 公开的 config.json（2026-12-25）。全量按 FP32 存参数、梯度和 Adam 状态；LoRA 秩 16；激活按 2 字节，打分按 4 字节；采样器是一份 16 位模型加 32 条同样长度的 KV cache。框架开销、通信缓冲和碎片没有算，真实占用会更高。'));
  draw();
};

/* one trainer, eight rollout slots, three schedules */
DEMOS['ch32-time'] = (st) => {
  let mode = 'sync'; let spread = 0.6; let tr = 2.5; const S = 8; const N = 6; const nums = numbers(); const line = say(); const col = ['var(--s1)', 'var(--s2)', 'var(--s3)'];
  const zs = (() => { const r = rng(11); return Array.from({ length: 400 }, () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())); })();
  const run = (md) => {
    let k = 0; const dur = () => { const v = 10 * Math.exp(spread * zs[k % 400] - spread * spread / 2); k += 1; return v; }; const roll = []; const train = []; const lag = [];
    if (md !== 'async') {
      let t = 0;
      for (let i = 0; i < N; i += 1) {
        const e = Array.from({ length: S }, (_, j) => { const d = dur(); roll.push([j, t, t + d, i]); return t + d; }); lag.push(0);
        if (md === 'sync') { const a = Math.max(...e); train.push([a, a + S * tr, i]); t = a + S * tr; } else { let c = t; e.sort((x, y) => x - y).forEach((x) => { const a = Math.max(c, x); train.push([a, a + tr, i]); c = a + tr; }); t = c; }
      }
      return { roll, train, end: t, lag: 0 };
    }
    const free = Array(S).fill(0); const upd = []; let c = 0; let buf = [];                    // a free slot starts again at once with the newest finished weights, at most two batches ahead of the trainer
    const eat = () => { buf.sort((x, y) => x[0] - y[0]); const use = buf.splice(0, S); const s0 = Math.max(c, use[S - 1][0]); use.forEach((x) => lag.push(upd.length - x[1])); train.push([s0, s0 + S * tr, upd.length]); c = s0 + S * tr; upd.push(c); };
    for (let n = 0; n < (N + 2) * S && upd.length < N; n += 1) {
      const j = free.indexOf(Math.min(...free)); const need = Math.floor(n / S) - 2; while (upd.length <= need) eat();
      const a = Math.max(free[j], need >= 0 ? upd[need] : 0); while (buf.length >= S && buf.filter((x) => x[0] <= a).length >= S) eat(); const d = dur(); const ver = upd.filter((x) => x <= a).length; roll.push([j, a, a + d, ver]); free[j] = a + d; buf.push([a + d, ver]);
    }
    while (upd.length < N) eat();
    return { roll, train, end: upd[N - 1], lag: lag.reduce((x, y) => x + y, 0) / lag.length };
  };
  const cv = canvas((b, w) => {
    const r = run(mode); const ref = run('sync').end; const X = (v) => 52 + (w - 60) * v / ref; const H = S * 15 + 66; const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '采样和训练的时间线' });
    g.append(s('text', { x: 46, y: S * 7.5 + 8, 'text-anchor': 'end', text: '采样' }), s('text', { x: 46, y: S * 15 + 25, 'text-anchor': 'end', text: '训练' }), s('rect', { x: 52, y: S * 15 + 10, width: w - 60, height: 22, fill: 'var(--tint)' }));
    r.roll.forEach(([j, a, z, i]) => { if (a < r.end) g.append(s('rect', { x: X(a) + 0.5, y: 4 + j * 15, width: Math.max(1, X(Math.min(z, r.end)) - X(a) - 1), height: 11, fill: col[i % 3] })); });
    r.train.forEach(([a, z, i]) => g.append(s('rect', { x: X(a) + 0.3, y: S * 15 + 10, width: Math.max(1, X(z) - X(a) - 0.6), height: 22, fill: mode === 'async' ? 'var(--ink2)' : col[i % 3] })));
    g.append(s('line', { x1: X(r.end), x2: X(r.end), y1: 0, y2: S * 15 + 38, stroke: 'var(--ink)', 'stroke-width': 1.6 }), s('text', { x: clamp(X(r.end), 80, w - 40), y: H - 8, 'text-anchor': 'middle', text: `${N} 步做完` })); b.append(g);
  });
  const draw = () => {
    const r = run(mode); const y = run('sync'); const busy = r.train.reduce((a, x) => a + x[1] - x[0], 0);
    nums.show([[(r.end / N).toFixed(0) + ' 秒', '平均每步'], [pct(1 - busy / r.end), '训练器空等的时间'], [r.lag.toFixed(1), '训练用的回答平均落后几步'], [(y.end / r.end).toFixed(2) + ' 倍', '比同步快']]);
    line.textContent = { sync: '全部写完才开始训。颜色相同的是同一步，训练器要等最长的那条。', group: '写完一条就先训一条，权重等这一步全训完才换。回答仍然全部来自当前版本，没有落后。', async: '写完立刻接着写，攒够八条就训。颜色代表用的是第几版权重，训练用的回答多半来自旧一版。' }[mode]; cv.redraw();
  };
  st.append(ctl(seg('怎样安排', [['sync', '同步'], ['group', '凑齐就训'], ['async', '异步']], mode, (v) => { mode = v; draw(); })), ctl(slider('回答长短相差多少', { min: 0, max: 1.2, step: 0.1, value: spread, fmt: (v) => (v === 0 ? '一样长' : v.toFixed(1)) }, (v) => { spread = v; draw(); }), slider('训练一条要几秒', { min: 0.5, max: 6, step: 0.5, value: tr }, (v) => { tr = v; draw(); })), cv, nums, line,
    prov('模拟。八个位置同时写回答，写一条平均 10 秒，长短按对数正态分布抽取，滑块是它的离散程度。异步时采样最多比训练领先两批，到了就停下来等。同步权重和打分的时间没有算进去。'));
  draw();
};

/* BF16 dead zone: where an exported weight goes when the master moves a little every step */
DEMOS['ch32-round'] = (st) => {
  let lw = -1.7; let lr = -6; let rule = 'near'; const nums = numbers(); const line = say(); const N = 200; const sup = (v) => `10${String(v).replace('-', '⁻').replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c])}`;
  const run = () => {
    const w = 10 ** lw; const gap = 2 ** (Math.floor(Math.log2(w)) - 7); const w0 = Math.round(w / gap) * gap; const u = 10 ** lr; const r = rng(5); const th = Array.from({ length: 200 }, () => r()); const M = []; const A = [];
    for (let t = 0; t <= N; t += 1) { const x = u * t / gap; const f = x - Math.floor(x); M.push([t, x]); A.push([t, rule === 'near' ? Math.floor(x + 0.5 - 1e-9) : Math.floor(x) + th.filter((z) => f > z).length / 200]); }
    return { w0, gap, u, M, A, first: Math.ceil(gap / 2 / u) };
  };
  const cv = canvas((b, w) => {
    const r = run(); const top = Math.max(1, Math.ceil(r.M[N][1])); const yt = top <= 6 ? Array.from({ length: top + 1 }, (_, i) => i) : [0, top / 2, top].map((v) => Math.round(v));
    lines(b, w, { h: 250, xs: (v) => v, x: [0, N], y: [0, top], xt: [0, 50, 100, 150, 200], yt, xf: String, yf: String, yh: (v) => v.toFixed(2) + ' 格', xh: (v) => `第 ${v} 步`, xl: '更新步数，纵轴是离起点几格', alt: '主副本和送出的权重', rules: [], series: [{ n: '主副本', c: 'var(--mute)', dash: '5 5', p: r.M }, { n: rule === 'near' ? '送出的（就近）' : '送出的（随机，200 个平均）', c: rule === 'near' ? 'var(--s1)' : 'var(--s2)', p: r.A }] });
  });
  const draw = () => {
    const r = run(); const e = (v) => v.toExponential(1).replace(/e-(\d+)/, (_, k) => ` × ${sup('-' + k)}`).replace(/e\+?(\d+)/, (_, k) => ` × ${sup(k)}`);
    nums.show([[e(r.gap), '这个大小的权重，相邻两格相差'], [r.first > 9999 ? `${(r.first / 1e4).toFixed(1)} 万步` : `${r.first} 步`, '就近取整时，第几步才第一次变'], [pct(Math.min(1, r.u / r.gap), r.u / r.gap < 0.1 ? 1 : 0), '随机取整时，第一步就进一格的机会']]);
    line.textContent = rule === 'near' ? (r.first > N ? '两百步里，训练器一直在改主副本，采样器拿到的权重却一次都没变。' : '采样器拿到的权重一级一级地跳，平均落后半格。') : '每次按离得多近来抽签。单个参数会抖，许多参数合起来跟着主副本走。'; cv.redraw();
  };
  st.append(ctl(slider('权重的大小', { min: -3, max: 0, step: 0.1, value: lw, fmt: (v) => (10 ** v).toPrecision(2) }, (v) => { lw = v; draw(); }), slider('每步改多少', { min: -7, max: -4, step: 0.5, value: lr, fmt: (v) => (10 ** v).toExponential(0).replace(/e-(\d)/, (_, k) => (k === '0' ? '' : ` × ${sup('-' + k)}`)) }, (v) => { lr = v; draw(); })), ctl(seg('送出时怎样取整', [['near', '就近'], ['rand', '随机']], rule, (v) => { rule = v; draw(); })), cv, nums, line,
    prov('按 BF16 的格距计算。假设每步都朝同一个方向改同样多，起点正好在格子上。真实训练里方向会来回变，变化只会更慢。'));
  draw();
};

}
{ /* ch33.js */
/* shared: horizontal bars. rows = [label, value, max, text, colour] */
const ch33bars = (rows, note, wide) => h('div', { class: 'bars', role: 'img', 'aria-label': rows.map((r) => `${r[0]} ${r[3]}`).join('，') + (note ? '。' + note : '') },
  ...rows.map(([n, v, m, t, c]) => h('div', { class: 'brow', style: wide ? 'grid-template-columns:minmax(96px,150px) minmax(0,1fr) 72px' : null }, h('span', { class: 'bn', text: n }), h('span', { class: 'bt' }, h('i', { style: `width:${(100 * clamp(m > 0 ? v / m : 0, 0, 1)).toFixed(1)}%;background:${c || 'var(--s1)'}` })), h('span', { class: 'bv', text: t }))));
const ch33soft = (z) => { const m = Math.max(...z); const e = z.map((x) => Math.exp(x - m)); const t = e.reduce((a, b) => a + b); return e.map((x) => x / t); };

/* why divide by sqrt(d) */
DEMOS['ch33-scale'] = (st) => {
  const z = [1.3, 0.7, 0.3, 0, -0.3, -0.7, -1.3]; let k = 6; let on = 'no';
  const box = h('div', {}); const nums = numbers(); const line = say();
  const draw = () => {
    const d = 2 ** k; const f = on === 'yes' ? 1 : Math.sqrt(d); const p = ch33soft(z.map((x) => x * f)); const g = p.reduce((a, x) => a + x * (1 - x), 0);
    box.textContent = ''; box.append(ch33bars(p.map((x, i) => [`位置 ${i + 1}`, x, 1, pct(x, x < 0.1 ? 1 : 0)])));
    nums.show([[(z[0] * f).toFixed(1), '位置 1 的原始分数'], [pct(p[0], 1), '最大的注意力权重'], [g < 0.001 ? '< 0.001' : g.toFixed(3), '还能传回去的梯度（最大约 0.86）']]);
    line.textContent = on === 'yes' ? `除以 √${d} = ${Math.sqrt(d).toFixed(1)} 之后，分数的大小和 d 无关，权重也就不变。` : (g < 0.05 ? '几乎只剩一个位置有权重，梯度接近零，模型很难再改主意。' : '分数的差距会随 d 变大，权重越来越集中。');
  };
  st.append(ctl(slider('每个头的维度 d', { min: 0, max: 10, step: 1, value: k, fmt: (v) => String(2 ** v) }, (v) => { k = v; draw(); }), seg('要不要除', [['no', '不除'], ['yes', '除以 √d']], on, (v) => { on = v; draw(); })), box, nums, line, prov('按公式算出的示例。七个位置的标准化分数固定为 1.3 到 −1.3，不除时乘上 √d。'));
  draw();
};

/* KV cache calculator; every constant comes from a config.json, V4 uses the storage formats of its report */
DEMOS['ch33-kv'] = (st) => {
  const B = 2; const V4 = (30 * (576 / 4 + 16) + 31 * (576 / 128)); const V4w = 128 * 576 * 61;   // bytes per token; window bytes
  const SETS = {
    same: [['每个头各存（MHA）', 2 * 32 * 128 * 36 * B, 0], ['8 组共用（GQA，实际）', 2 * 8 * 128 * 36 * B, 0], ['全部共用（MQA）', 2 * 128 * 36 * B, 0], ['换成 MLA（576 个数）', 576 * 36 * B, 0]],
    real: [['Qwen3-8B', 2 * 8 * 128 * 36 * B, 0], ['DeepSeek-V3', 576 * 61 * B, 0], ['Qwen3-Next-80B', 2 * 2 * 256 * 12 * B, 36 * 32 * 128 * 128 * B], ['Kimi-Linear-48B', 576 * 7 * B, 20 * 32 * 128 * 128 * B], ['DeepSeek-V4-Pro', V4, V4w]],
  };
  let set = 'same'; let e = 17; let users = 1; const box = h('div', {}); const line = say();
  const size = (x) => (x >= 2 ** 30 ? (x / 2 ** 30).toFixed(x >= 100 * 2 ** 30 ? 0 : 1) + ' GB' : (x / 2 ** 20).toFixed(x >= 10 * 2 ** 20 ? 0 : 1) + ' MB');
  const ctx = (v) => (v >= 20 ? '1M' : (v >= 10 ? 2 ** (v - 10) + 'K' : String(2 ** v)));
  const draw = () => {
    const n = 2 ** e; const v = SETS[set].map(([a, per, fix]) => [a, (per * n + (a === 'DeepSeek-V4-Pro' ? Math.min(1, n / 128) * fix : fix)) * users]); const m = Math.max(...v.map((x) => x[1]));
    box.textContent = ''; box.append(ch33bars(v.map(([a, x], i) => [a, x, m, size(x), (set === 'same' ? i === 1 : i === 4) ? 'var(--s2)' : 'var(--s1)']), '', true));
    const fit = v.filter((x) => x[1] <= 80 * 2 ** 30).length; line.textContent = `${users} 段对话，每段 ${ctx(e)} 个 token。${v.length} 种里有 ${fit} 种能放进一张 80 GB 的显卡（只算缓存，没有算模型权重）。`;
  };
  st.append(ctl(seg('比较什么', [['same', '同一个 Qwen3-8B，换四种写法'], ['real', '五个真实模型']], set, (v) => { set = v; draw(); })), ctl(slider('上下文长度', { min: 8, max: 20, step: 1, value: e, fmt: ctx }, (v) => { e = v; draw(); }), slider('同时几段对话', { min: 1, max: 64, step: 1, value: 1 }, (v) => { users = v; draw(); })), box, line,
    prov('按公开的 config.json 计算（2026-12-25 取得）。前四个模型每个数按 2 字节算；DeepSeek-V4-Pro 按报告写的混合精度算，挑选器的键按 4 比特计；官方公开的推理代码为求简单，缓存全用 2 字节，会更大。混合模型的卷积小缓存没有计入。1 GB 按 2³⁰ 字节。'));
  draw();
};

/* RoPE: two arrows per frequency; moving both leaves the angle between them alone */
DEMOS['ch33-rope'] = (st) => {
  let pos = 0; let gap = 3; const sp = [['转得快', 1], ['转得中等', 0.18], ['转得慢', 0.0316]]; const a0 = 0.5; const nums = numbers(); const line = say();
  const cv = canvas((box, w) => {
    const c = w / 3; const r = Math.min(c * 0.4, 88); const H = 2 * r + 64; const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '三个转速不同的圆，每个圆里有查询和键两支箭头' });
    sp.forEach(([t, f], i) => {
      const x = c * (i + 0.5); const y = r + 30; g.append(s('circle', { cx: x, cy: y, r, fill: 'none', stroke: 'var(--line)', 'stroke-width': 1.4 }), s('text', { class: 'lab', x, y: 14, 'text-anchor': 'middle', text: t }));
      [[a0 + (pos + gap) * f, 'var(--s1)', 'q'], [pos * f, 'var(--s2)', 'k']].forEach(([a, col, n]) => { const dx = Math.cos(a); const dy = -Math.sin(a); g.append(s('line', { x1: x, y1: y, x2: x + dx * r, y2: y + dy * r, stroke: col, 'stroke-width': 3, 'stroke-linecap': 'round' }), s('circle', { cx: x + dx * r, cy: y + dy * r, r: 5, fill: col })); });
      g.append(s('text', { x, y: H - 6, 'text-anchor': 'middle', text: `点积 ${Math.cos(a0 + gap * f).toFixed(2).replace('-', '−')}` }));
    });
    box.append(g);
  });
  const draw = () => { const t = sp.map(([, f]) => Math.cos(a0 + gap * f)); nums.show([[String(pos), '键 k 的位置'], [String(pos + gap), '查询 q 的位置'], [t.reduce((a, b) => a + b).toFixed(2).replace('-', '−'), '三个点积相加，就是这部分的注意力分数']]); line.textContent = '拖第一个滑块，箭头都在转，点积一个也不变。拖第二个滑块，点积才变，转得快的变化最大。'; cv.redraw(); };
  st.append(ctl(slider('两个词一起往后挪', { min: 0, max: 60, step: 1, value: 0 }, (v) => { pos = v; draw(); }), slider('两个词相距', { min: 0, max: 40, step: 1, value: gap }, (v) => { gap = v; draw(); })), legend([['查询 q', 'var(--s1)'], ['键 k', 'var(--s2)']]), cv, nums, line, prov('按公式计算的示例。真实模型每个头有几十对这样的箭头，转速从快到慢排开。'));
  draw();
};

/* one shared memory, three write rules */
DEMOS['ch33-state'] = (st) => {
  let sim = 0.6; let keep = 1; const ev = [['A', 3], ['B', 5], ['A', 7]]; let n = 3; const box = h('div', {}); const line = say();
  const draw = () => {
    const K = { A: [1, 0], B: [sim, Math.sqrt(Math.max(0, 1 - sim * sim))] }; const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
    const run = (mode) => { let S = [0, 0]; ev.slice(0, n).forEach(([k, v]) => { const q = K[k]; if (mode === 'gated') S = S.map((x) => x * keep); const w = mode === 'add' ? v : v - dot(q, S); S = [S[0] + q[0] * w, S[1] + q[1] * w]; }); return { A: dot(K.A, S), B: dot(K.B, S) }; };
    const want = { A: n >= 3 ? 7 : (n >= 1 ? 3 : 0), B: n >= 2 ? 5 : 0 }; const R = [['只管累加', run('add')], ['先擦再写', run('delta')], ['先淡忘，再擦写', run('gated')]]; const f = (x) => x.toFixed(1).replace('-', '−');
    box.textContent = '';
    box.append(h('p', { class: 'say', text: `已经写进去：${ev.slice(0, n).map(([k, v]) => `${k} = ${v}`).join('，') || '什么都没有'}。正确答案：A 是 ${want.A}，B 是 ${want.B}。` }));
    R.forEach(([t, r]) => box.append(h('p', { class: 'dots-t', text: t }), ch33bars([['问 A', Math.max(0, r.A), 15, f(r.A), Math.abs(r.A - want.A) < 0.05 ? 'var(--s3)' : 'var(--s1)'], ['问 B', Math.max(0, r.B), 15, f(r.B), Math.abs(r.B - want.B) < 0.05 ? 'var(--s3)' : 'var(--s1)']])));
    line.textContent = sim === 0 ? '两个键完全不像：先擦再写能全部答对，只管累加仍会把 A 的旧值和新值加在一起。' : (sim > 0.95 ? '两个键几乎一样：写一个就盖掉另一个，任何写法都救不了。' : '两个键有点像：后写的内容会渗到另一个答案里。');
  };
  st.append(ctl(slider('写了几条', { min: 0, max: 3, step: 1, value: 3 }, (v) => { n = v; draw(); }), slider('A 与 B 的键有多像', { min: 0, max: 1, step: 0.05, value: sim, fmt: (v) => v.toFixed(2) }, (v) => { sim = v; draw(); }), slider('每步保留多少', { min: 0, max: 1, step: 0.05, value: 1, fmt: (v) => pct(v) }, (v) => { keep = v; draw(); })), box, line, prov('按递推式计算的两维小例子，绿色表示答对。“每步保留多少”只影响第三种写法。真实模型每个头的键有 128 维。'));
  draw();
};

/* MoE routing: 8 experts, 480 tokens, two experts per token */
DEMOS['ch33-moe'] = (st) => {
  const E = 8; const N = 480; const K = 2; const goal = N * K / E; const pop = [1.4, 0.9, 0.5, 0.1, -0.2, -0.6, -1, -1.5]; const sig = (x) => 1 / (1 + Math.exp(-x));
  let how = 'none'; let gam = 0.02; let R; let b; let step; let hist; let last; const box = h('div', {}); const nums = numbers();
  const gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(2 * Math.PI * R());
  function one() {
    const s0 = Array.from({ length: N }, () => pop.map((p) => sig(p + gauss()))); const load = Array(E).fill(0); let moved = 0; const mar = Array.from({ length: E }, () => []);
    s0.forEach((v) => {
      const o = v.map((x, j) => [x + b[j], j]).sort((x, y) => y[0] - x[0]); const pure = new Set(v.map((x, j) => [x, j]).sort((x, y) => y[0] - x[0]).slice(0, K).map((x) => x[1]));
      o.slice(0, K).forEach(([, j]) => { load[j] += 1; if (!pure.has(j)) moved += 1; }); v.forEach((x, j) => mar[j].push(x - o[K][0]));
    });
    last = { load, moved: moved / (N * K) }; hist.push(Math.max(...load) / goal); step += 1;
    if (how === 'fixed') b = b.map((x, j) => x + gam * Math.sign(goal - load[j]));
    if (how === 'quant') { b = mar.map((m) => -m.sort((x, y) => y - x)[goal]); const a = b.reduce((x, y) => x + y) / E; b = b.map((x) => x - a); }
  }
  const cv = canvas((bx, w) => { const p = hist.map((y, i) => [i + 1, y]); const m = Math.max(10, hist.length); lines(bx, w, { h: 190, xs: (x) => x, x: [1, m], y: [0, 4], xt: [1, Math.round(m / 2), m], yt: [0, 1, 2, 3, 4], xf: (v) => String(v), yf: (v) => v + ' 倍', yh: (v) => v.toFixed(2) + ' 倍', xh: (v) => `第 ${v} 批`, xl: '第几批', alt: '最忙的专家的负载随批次的变化', series: [{ n: '最忙的专家', c: 'var(--s1)', p }] }); });
  const draw = () => {
    box.textContent = ''; box.append(ch33bars(last.load.map((x, j) => [`专家 ${j + 1}`, x, 480, String(x), x > 1.25 * goal ? 'var(--s2)' : 'var(--s1)'])));
    nums.show([[(Math.max(...last.load) / goal).toFixed(2) + ' 倍', '最忙的专家，相对平均'], [String(Math.min(...last.load)), '最闲的专家分到的 token'], [pct(last.moved), '被偏置改派的名额']]); cv.redraw();
  };
  const reset = () => { R = rng(33); b = Array(E).fill(0); step = 0; hist = []; one(); draw(); }; const go = (n) => { for (let i = 0; i < n; i += 1) one(); draw(); };
  st.append(ctl(seg('怎样均衡', [['none', '不管'], ['fixed', '固定步长的偏置'], ['quant', '分位数偏置']], how, (v) => { how = v; reset(); })), ctl(slider('固定步长 γ', { min: 0.005, max: 0.2, step: 0.005, value: gam, fmt: (v) => v.toFixed(3) }, (v) => { gam = v; if (how === 'fixed') reset(); })), box, ctl(button('走 1 批', () => go(1)), button('走 20 批', () => go(20)), button('重来', reset)), nums, cv,
    prov('模拟数据。每批 480 个 token，每个选 2 个专家，平均每个专家 120。橙色表示超过平均的 1.25 倍。这里的路由器本身不学习，只有偏置在变；真实训练里两者一起变。'));
  reset();
};

/* Newton-Schulz: every singular value goes through the same polynomial */
DEMOS['ch33-ns'] = (st) => {
  const s0 = [0.9, 0.4, 0.15, 0.03, 0.003]; const names = ['很强', '强', '中等', '弱', '很弱']; const c3 = [1.5, -0.5, 0]; const c5 = [3.4445, -4.775, 2.0315]; const fin = [2, -1.5, 0.5];
  let how = 'hybrid'; let n = 0; const at = (i) => (how === 'cubic' ? c3 : (how === 'fast' ? c5 : (i < 8 ? c5 : fin))); const box = h('div', {}); const line = say();
  const draw = () => {
    const v = s0.map((x) => { let y = x; for (let i = 0; i < n; i += 1) { const [a, b, c] = at(i); y = a * y + b * y ** 3 + c * y ** 5; } return y; });
    box.textContent = ''; box.append(ch33bars(v.map((x, i) => [`${names[i]}（起点 ${s0[i]}）`, x, 1.25, x.toFixed(3), Math.abs(x - 1) < 0.01 ? 'var(--s3)' : 'var(--s1)'])));
    const lo = Math.min(...v); const hi = Math.max(...v); line.textContent = n === 0 ? '还没开始：最强和最弱相差 300 倍。' : `${n} 次之后：最大 ${hi.toFixed(2)}，最小 ${lo.toFixed(2)}，相差 ${(hi / lo).toFixed(hi / lo < 10 ? 2 : 0)} 倍。`;
  };
  st.append(ctl(seg('用哪组系数', [['cubic', '教科书的三次式'], ['fast', '快速的五次式'], ['hybrid', 'DeepSeek-V4 的混合']], how, (v) => { how = v; draw(); }), slider('迭代次数', { min: 0, max: 10, step: 1, value: 0 }, (v) => { n = v; draw(); })), box, line, prov('按公式计算。五个起点是示例；混合一栏的系数取自 DeepSeek-V4 报告：前 8 次用快速系数，后 2 次换成收尾系数。绿色表示和 1 相差不到 0.01。'));
  draw();
};

}
{ /* ch34.js */
/* filterable list of models: [name, total B, active B, licence 0 permissive 1 lightly changed 2 own terms, base, checkpoints, data, note] */
DEMOS['ch34-bench'] = (st) => {
  const M = [
    ['Kimi K3.1-Pro', 2780, 104, 2, 0, 0, 0, '只有最终版本'], ['Qwen3.8-2.4T', 2446, 95, 2, 0, 0, 0, '只有最终版本'], ['DeepSeek-V4-Pro', 1600, 49, 0, 1, 0, 0, '底座另有仓库，未标许可'],
    ['MiMo-V2.6-Pro', 1024, 42, 0, 0, 0, 0, '前一代 V2.5-Pro 有底座'], ['Mistral Large 4', 1000, 49, 2, 0, 0, 0, '只有最终版本'], ['DeepSeek-V4.1-Flash', 763, 16, 0, 0, 0, 0, '含 196B 记忆表'],
    ['GLM-5.4', 754, 40, 2, 0, 0, 0, '中间 28 层循环两次'], ['Nemotron 3 Ultra', 550, 55, 0, 1, 0, 0, '大部分数据公开，未满足“完整数据”'], ['MiniMax-M3', 428, 23, 2, 0, 0, 0, '商用有限制'],
    ['GLM-4.5', 355, 32, 0, 1, 0, 0, '2025 年 7 月'], ['DeepSeek-V4-Flash', 284, 13, 0, 1, 0, 0, '底座另有仓库，未标许可'], ['gpt-oss-120b', 117, 5.1, 0, 0, 0, 0, '出厂就是约 4 位', 4.25],
    ['GLM-4.5-Air', 106, 12, 0, 1, 0, 0, '2025 年 7 月'], ['Qwen4-35B-A3B', 56.8, 3, 0, 0, 0, 0, '含约 20B 短语表'], ['Qwen3.5-35B-A3B', 36, 3, 0, 1, 0, 0, '混合专家，小尺寸'],
    ['Marin 32B', 32.5, 32.5, 0, 1, 1, 1, '公开分阶段检查点'], ['OLMo 3 32B', 32.2, 32.2, 0, 1, 1, 1, '各训练阶段都有'], ['Gemma 4 31B', 31.3, 31.3, 0, 1, 0, 0, '无专家'], ['Qwen3.8-27B', 27.8, 27.8, 0, 0, 0, 0, '无专家'],
    ['Inkling 2 Mini', 26.4, 5.4, 0, 1, 0, 0, '部分层循环三遍'], ['gpt-oss-20b', 20.9, 3.6, 0, 0, 0, 0, '出厂就是约 4 位', 4.25], ['Qwen3.5-9B', 9.7, 9.7, 0, 1, 0, 0, '底座有现成特征字典'],
    ['Llama 3.1 8B', 8, 8, 2, 1, 0, 0, '要申请'], ['OLMo 3 7B', 7.3, 7.3, 0, 1, 1, 1, '各训练阶段都有'], ['Pythia 6.9B', 6.9, 6.9, 0, 1, 1, 1, '2023 年，不会对话'], ['Qwen3.5-4B', 4.7, 4.7, 0, 1, 0, 0, '适合动手微调'], ['SmolLM3 3B', 3.1, 3.1, 0, 1, 1, 1, '各训练阶段都有'],
  ];
  const V = [8, 12, 16, 24, 48, 80, 160, 320, 640, 1280, 2560, 6000]; const LIC = ['标准宽松', '小改 MIT', '自订或需申请'];
  let vi = 3; let bits = 4; let lic = 'any'; const need = { base: false, ckpt: false, data: false }; const box = h('div', {}); const nums = numbers(); const line = say();
  const gb = (m) => { const b = Math.min(bits, m[8] || bits); return m[1] * b / 8 * 1.1; };
  const draw = () => {
    const tests = [['显存不够', (m) => gb(m) <= V[vi]], ['许可不合', (m) => lic === 'any' || m[3] === 0], ['没有底座', (m) => !need.base || m[4]], ['没有中间检查点', (m) => !need.ckpt || m[5]], ['没有完整数据', (m) => !need.data || m[6]]];
    const ok = M.filter((m) => tests.every((t) => t[1](m))); const out = tests.map(([t, f]) => [t, M.filter((m) => !f(m)).length]).filter((x) => x[1]);
    box.textContent = '';
    const tb = h('table', {}, h('thead', {}, h('tr', {}, ...['模型', '全部 / 每词', '显存', '许可', '备注'].map((t) => h('th', { text: t })))), h('tbody', {}, ...ok.slice(0, 9).map((m) => h('tr', {}, h('td', { text: m[0] }), h('td', { text: m[1] === m[2] ? `${m[1]}B` : `${m[1]}B / ${m[2]}B` }), h('td', { text: `${gb(m) < 10 ? gb(m).toFixed(1) : Math.round(gb(m))} GB` }), h('td', { text: LIC[m[3]] }), h('td', { text: m[7] })))));
    if (ok.length) box.append(h('div', { class: 'tw', style: 'overflow-x:auto', tabindex: '0', role: 'region', 'aria-label': '符合条件的模型' }, tb));
    nums.show([[`${ok.length} / ${M.length}`, '符合全部条件的模型'], [V[vi] >= 6000 ? '不限' : `${V[vi]} GB`, '可用显存'], [`${bits} 位`, '每个参数占的位数']]);
    line.textContent = (ok.length ? (ok.length > 9 ? '表里只列最大的 9 个。' : '') : '一个也不剩。放宽一条试试。') + (out.length ? '被刷掉的原因（可重复计）：' + out.map(([t, n]) => `${t} ${n} 个`).join('，') + '。' : '');
  };
  const yes = (k, t) => seg(t, [[0, '不限'], [1, t]], 0, (v) => { need[k] = !!v; draw(); });
  st.append(ctl(slider('显存', { min: 0, max: V.length - 1, step: 1, value: vi, fmt: (i) => (i >= V.length - 1 ? '不限' : V[i] + ' GB') }, (v) => { vi = v; draw(); }), seg('精度', [[16, '16 位'], [8, '8 位'], [4, '4 位']], bits, (v) => { bits = v; draw(); })),
    ctl(yes('base', '要底座'), yes('ckpt', '要检查点'), yes('data', '要数据')), ctl(seg('许可证', [['any', '许可不限'], ['free', '只要标准宽松']], lic, (v) => { lic = v; draw(); })), nums, box, line,
    prov('参数量与许可来自各模型的 Hugging Face 仓库，2026-12-25 查看。显存是估算：参数乘位数，再加一成，没有计入长上下文缓存。gpt-oss 出厂约 4 位，所以 8 位、16 位也按出厂精度算。Pythia 参数量取名称中的数。'));
  draw();
};

/* two years of releases, one lane per lab */
DEMOS['ch34-timeline'] = (st) => {
  const LANE = ['DeepSeek', 'Qwen', 'Kimi', 'GLM', 'MiniMax', '小米', '欧美公司', '完全开放'];
  const E = [
    [0, '2024-12-25', 'DeepSeek-V3', 0, 1, '671B，14.8T token。报告写得很细'], [0, '2025-01-20', 'DeepSeek-R1', 0, 0, '规则奖励加 GRPO，做出推理能力'], [0, '2025-12-01', 'DeepSeek-V3.2', 0, 1, '加入稀疏注意力，底座只见到实验版'], [0, '2026-04-22', 'DeepSeek-V4', 0, 1, '1.6T 与 284B，百万 token 上下文，底座公开'], [0, '2026-09-10', 'DeepSeek-V4.1-Flash', 0, 0, '编码与解码分开，外加记忆表'],
    [1, '2025-04-27', 'Qwen3', 0, 1, '从 0.6B 到 235B，多数尺寸有底座'], [1, '2026-02-16', 'Qwen3.5', 0, 1, '四分之三的层换成线性注意力'], [1, '2026-04-21', 'Qwen3.6-27B', 0, 0, '只见到对话版'], [1, '2026-08-08', 'Qwen3.8-2.4T', 2, 0, '旗舰，自订许可'], [1, '2026-12-03', 'Qwen4-35B-A3B', 0, 0, '小尺寸，Apache 2.0'],
    [2, '2025-07-11', 'Kimi K2', 1, 1, '1T 参数，改过的 MIT'], [2, '2026-01-01', 'Kimi K2.5', 1, 0, '加入图像和智能体'], [2, '2026-06-13', 'Kimi K3', 2, 0, '2.8T 参数，自订许可'], [2, '2026-11-02', 'Kimi K3.1-Pro', 2, 0, '完整注意力层换成稀疏'],
    [3, '2025-07-20', 'GLM-4.5', 0, 1, '355B，MIT，底座公开'], [3, '2026-02-11', 'GLM-5', 0, 0, '744B，三段 RL 后蒸馏'], [3, '2026-08-25', 'GLM-5.3', 2, 0, '从 MIT 换成自订许可'], [3, '2026-12-01', 'GLM-5.4', 2, 0, '中间 28 层循环两次'],
    [4, '2025-10-22', 'MiniMax-M2', 1, 0, '回到完整注意力'], [4, '2026-06-02', 'MiniMax-M3', 2, 0, '换成按块稀疏，商用受限'], [4, '2026-10-17', 'MiniMax-M3.1-Flash', 2, 0, '较小的后续版本'],
    [5, '2025-12-16', 'MiMo-V2-Flash', 0, 1, '309B，MIT'], [5, '2026-04-27', 'MiMo-V2.5-Pro', 0, 1, '1T 参数，底座公开'], [5, '2026-09-21', 'MiMo-V2.6', 0, 0, '大规模 RL，RL 花费自报 260 万美元'],
    [6, '2025-03-01', 'Gemma 3', 2, 1, '要申请才能下载'], [6, '2025-04-01', 'Llama 4', 2, 1, '要申请才能下载'], [6, '2025-08-04', 'gpt-oss', 0, 0, 'Apache 2.0，没有底座'], [6, '2026-03-11', 'Gemma 4', 0, 1, '改用 Apache 2.0'], [6, '2026-06-03', 'Nemotron 3 Ultra', 0, 1, '底座、数据表、配方一起放出'], [6, '2026-09-30', 'Mistral Large 4', 2, 0, '1T 参数，自订许可'], [6, '2026-11-04', 'Inkling 2 Small', 0, 0, '594B，Apache 2.0'],
    [7, '2025-07-08', 'SmolLM3', 0, 1, '3B，检查点和数据都公开'], [7, '2025-11-04', 'OLMo 3', 0, 1, '公开整条训练流程'], [7, '2026-12-15', 'Olmo 研究预览版', 2, 1, '72B，要申请，不属于完全开放'],
  ].sort((a, b) => (a[1] < b[1] ? -1 : 1));
  const t0 = Date.UTC(2024, 11, 1); const t1 = Date.UTC(2027, 0, 1); const ts = (d) => { const [y, m, k] = d.split('-').map(Number); return Date.UTC(y, m - 1, k); };
  let by = 'lic'; let cur = 0; const line = say(); const leg = h('div', {}); let hot;
  const full = (e) => (by === 'lic' ? e[3] === 0 : e[4] === 1); const mid = (e) => by === 'lic' && e[3] === 1;
  const cv = canvas((box, w) => {
    const l = w < 480 ? 66 : 84; const rh = 44; const H = LANE.length * rh + 34; const X = (d) => l + 10 + (d - t0) / (t1 - t0) * (w - l - 20); const Y = (i) => i * rh + rh / 2;
    const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '八条横线上的开源模型发布时间' });
    LANE.forEach((n, i) => g.append(s('line', { class: 'grid', x1: l, x2: w - 4, y1: Y(i), y2: Y(i) }), s('text', { x: 0, y: Y(i) + 5, text: n })));
    [[2025, 0, '2025'], [2025, 6, '7 月'], [2026, 0, '2026'], [2026, 6, '7 月']].forEach(([y, m, t]) => { const x = X(Date.UTC(y, m, 1)); g.append(s('line', { class: 'grid', x1: x, x2: x, y1: 4, y2: H - 28, 'stroke-dasharray': '3 4' }), s('text', { x, y: H - 8, 'text-anchor': 'middle', text: t })); });
    E.forEach((e, i) => { const x = X(ts(e[1])); const y = Y(e[0]); if (i === cur) g.append(s('circle', { cx: x, cy: y, r: 13, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2 })); g.append(s('circle', { cx: x, cy: y, r: 7, fill: full(e) ? 'var(--s1)' : (mid(e) ? 'var(--s3)' : (by === 'lic' ? 'var(--s2)' : 'var(--bg)')), stroke: by === 'lic' ? 'var(--bg)' : 'var(--s1)', 'stroke-width': by === 'lic' ? 1.4 : 2 })); });
    const hit = s('rect', { x: 0, y: 0, width: w, height: H, fill: 'transparent' });
    hit.addEventListener('click', (ev) => { const r = g.getBoundingClientRect(); const px = (ev.clientX - r.left) * w / r.width; const py = (ev.clientY - r.top) * H / r.height; let b = 0; let bd = Infinity; E.forEach((e, i) => { const q = (X(ts(e[1])) - px) ** 2 + (Y(e[0]) - py) ** 2; if (q < bd) { bd = q; b = i; } }); cur = b; draw(); });
    g.append(hit); box.append(g);
  });
  const draw = () => {
    const e = E[cur]; hot.show([[e[2], `仓库建立于 ${e[1]}`], [['标准宽松', '改过的 MIT', '自订或需申请'][e[3]], '许可证'], [e[4] ? '有' : '没有找到', '底座']]); line.textContent = e[5] + '。';
    leg.textContent = ''; leg.append(by === 'lic' ? legend([['标准宽松', 'var(--s1)', true], ['改过的 MIT', 'var(--s3)', true], ['自订或需申请', 'var(--s2)', true]]) : h('p', { class: 'say', text: '实心：公开了底座。空心：没有找到底座。' })); cv.redraw();
  };
  hot = numbers();
  st.append(ctl(seg('颜色表示', [['lic', '许可证'], ['base', '有没有底座']], by, (v) => { by = v; draw(); })), leg, cv, ctl(button('上一个', () => { cur = (cur + E.length - 1) % E.length; draw(); }), button('下一个', () => { cur = (cur + 1) % E.length; draw(); })), hot, line,
    prov('日期取自 Hugging Face 仓库的建立时间，可能和公开宣布差几天到几十天。只收了本章提到的主要发布，2026-12-25 查看。'));
  draw();
};

/* what goes into a training-cost sentence */
DEMOS['ch34-cost'] = (st) => {
  const P = { ds: ['DeepSeek-V3', 2788000, '2,048 张 H800，只算正式训练'], oss: ['gpt-oss-120b', 2100000, 'H100，只报了机时'], olmo: ['OLMo 3 32B 思考版', 56 * 24 * 1024, '1,024 张 H100 用 56 天，含重启、调参和评测'] };
  let k = 'ds'; let price = 2; let mult = 1; const nums = numbers(); const box = h('div', {}); const line = say(); const usd = (x) => (x >= 1e8 ? (x / 1e8).toFixed(2) + ' 亿' : Math.round(x / 1e4) + ' 万') + '美元';
  const draw = () => {
    const [n, hr, how] = P[k]; const last = hr * price; const all = last * mult; const top = 2788000 * 6 * 5;
    nums.show([[(hr / 1e4).toFixed(1) + ' 万', 'GPU 小时'], [usd(last), '最后一次训练'], [usd(all), '加上假想的前期探索']]);
    box.textContent = ''; box.append(h('div', { class: 'bars', role: 'img', 'aria-label': `最后一次训练 ${usd(last)}，合计 ${usd(all)}` }, ...[['最后一次', last, 'var(--s1)'], ['合计', all, 'var(--s2)']].map(([t, v, c]) => h('div', { class: 'brow', style: 'grid-template-columns:72px minmax(0,1fr) 104px' }, h('span', { class: 'bn', text: t }), h('span', { class: 'bt' }, h('i', { style: `width:${(100 * v / top).toFixed(1)}%;background:${c}` })), h('span', { class: 'bv', text: usd(v) })))));
    line.textContent = `${n}：${how}。按每小时 ${price} 美元，写成一句话是“约 ${(hr / 1e4).toFixed(1)} 万 GPU 小时，折合 ${usd(last)}”。`;
  };
  st.append(ctl(seg('哪个模型', [['ds', 'DeepSeek-V3'], ['oss', 'gpt-oss-120b'], ['olmo', 'OLMo 3']], k, (v) => { k = v; draw(); })), ctl(slider('每 GPU 小时租金', { min: 1, max: 6, step: 0.5, value: price, fmt: (v) => v + ' 美元' }, (v) => { price = v; draw(); }), slider('探索倍数（假想）', { min: 1, max: 5, step: 0.5, value: mult, fmt: (v) => v + ' 倍' }, (v) => { mult = v; draw(); })), nums, box, line,
    prov('GPU 小时来自三份技术报告，OLMo 3 由天数和卡数相乘得到。H800 与 H100 性能不同，机时不能直接当作计算量比较。探索倍数是假想值。'));
  draw();
};

}
{ /* ch35.js */
/* ch35 开源仓库地图：四个演示。仓库数据来自 2026-12-25 的浅克隆与提交记录。 */
const CH35_REPOS = [
  {"n":"datatrove","o":"huggingface","l":"数据","t":["data"],"v":"v0.11.0","c":"441859a","d":"2026-12-14","lic":"Apache-2.0","a":41,"y":165,"f":["examples/fineweb.py","src/datatrove/data.py","src/datatrove/pipeline/filters/base_filter.py"],"ch":"新写一个过滤器：继承 BaseFilter，只实现 filter。","note":"FineWeb 的整条清洗流程就是一个示例文件。"},
  {"n":"dolma","o":"allenai","l":"数据","t":["data"],"v":"v1.2.1","c":"669f534","d":"2025-09-18","lic":"Apache-2.0","a":0,"y":0,"f":["docs/taggers.md","python/dolma/core/taggers.py","python/dolma/core/data_types.py"],"ch":"新写一个打标签的类，再在配置里按标签筛。","note":"2025 年 9 月之后没有新提交，适合看旧论文怎样做。"},
  {"n":"Curator","o":"NVIDIA-NeMo","l":"数据","t":["data"],"v":"v1.4.0","c":"267df41","d":"2026-12-23","lic":"Apache-2.0","a":128,"y":578,"f":["tutorials/quickstart.py","nemo_curator/stages/base.py","api-design.md"],"ch":"新写一个 stage，声明要几张 GPU。","note":"文字之外还管图像、音频、视频，偏大规模。"},
  {"n":"nanochat","o":"karpathy","l":"最小实现","t":["train","eval","repro"],"v":"没有标签","c":"92d63d4","d":"2026-07-03","lic":"MIT","a":0,"y":11,"f":["runs/speedrun.sh","nanochat/gpt.py","scripts/chat_rl.py"],"ch":"从 speedrun.sh 里找到那一步对应的脚本，直接改。","note":"从分词器到聊天、强化学习都在。README 与脚本的层数说法不一致。"},
  {"n":"nanoGPT","o":"karpathy","l":"最小实现","t":["train"],"v":"没有标签","c":"3adf61e","d":"2025-11-12","lic":"MIT","a":0,"y":0,"f":["model.py","train.py","config/train_shakespeare_char.py"],"ch":"两个文件，哪里都能直接改。","note":"README 自称已弃用，建议改用 nanochat。"},
  {"n":"minimind","o":"jingyaogong","l":"最小实现","t":["train"],"v":"没有标签","c":"6c774d8","d":"2026-12-17","lic":"Apache-2.0","a":71,"y":204,"f":["model/model_minimind.py","trainer/train_full_sft.py","trainer/train_grpo.py"],"ch":"一种训练方法一个脚本，改对应的 train 文件。","note":"中文文档，6400 万参数，自报单卡约两小时。"},
  {"n":"open-r1","o":"huggingface","l":"复现型","t":["train","repro"],"v":"没有标签","c":"5b6ff22","d":"2026-10-02","lic":"Apache-2.0","a":3,"y":4,"f":["README.md","src/open_r1/grpo.py","src/open_r1/rewards.py"],"ch":"换奖励看 rewards.py，换超参看 recipes 目录。","note":"README 写明不再维护，训练部分转到 TRL。依赖锁在旧版本。"},
  {"n":"OLMo-core","o":"allenai","l":"复现型","t":["train","repro"],"v":"v3.0.0","c":"adeccd3","d":"2026-12-15","lic":"Apache-2.0","a":24,"y":148,"f":["src/scripts/official/OLMo3/README.md","src/scripts/official/OLMo3/OLMo-3-1025-7B-midtrain.py","src/olmo_core/config.py"],"ch":"复制一份官方脚本，改里面的配置对象。","note":"一个训练阶段一个脚本，学习率、种子、起点检查点都写在里面。"},
  {"n":"open-instruct","o":"allenai","l":"复现型","t":["train","repro"],"v":"v0.3.0","c":"0f765ff","d":"2026-12-21","lic":"Apache-2.0","a":184,"y":509,"f":["scripts/train/olmo3/7b_instruct_dpo.sh","open_instruct/dpo.py","open_instruct/grpo_fast.py"],"ch":"数据混合看启动脚本，损失看 dpo_utils.py。","note":"Olmo 3 的后训练脚本在 scripts/train/olmo3。"},
  {"n":"vllm","o":"vllm-project","l":"推理","t":["serve","eval"],"v":"v0.36.0rc2","c":"34983c8","d":"2026-12-25","lic":"Apache-2.0","a":6533,"y":15960,"f":["vllm/entrypoints/llm.py","vllm/v1/core/sched/scheduler.py","docs/usage/reproducibility.md"],"ch":"一般不改引擎，改采样参数和对话模板。","note":"默认不保证两次结果相同。"},
  {"n":"sglang","o":"sgl-project","l":"推理","t":["serve","eval"],"v":"v1.0.1","c":"819d139","d":"2026-12-25","lic":"Apache-2.0","a":7118,"y":17792,"f":["python/sglang/srt/entrypoints/http_server.py","python/sglang/srt/managers/tokenizer_manager.py","python/sglang/srt/managers/scheduler.py"],"ch":"一般不改引擎，改启动参数。","note":"请求先到分词进程，再到调度进程，最后到还原文字的进程。"},
  {"n":"llama.cpp","o":"ggml-org","l":"推理","t":["serve","hci"],"v":"v1.2.0","c":"5090ef2","d":"2026-12-24","lic":"MIT","a":2533,"y":6174,"f":["tools/server/README.md","common/chat.cpp","tools/cvector-generator/README.md"],"ch":"换对话模板用启动参数，做引导用控制向量。","note":"能在笔记本上跑，自带网页界面，可返回候选 token 的概率。"},
  {"n":"lm-evaluation-harness","o":"EleutherAI","l":"评测","t":["eval"],"v":"v0.4.13","c":"65a25f4","d":"2026-12-21","lic":"MIT","a":60,"y":267,"f":["lm_eval/evaluator.py","lm_eval/api/task.py","lm_eval/tasks/gsm8k/gsm8k.yaml"],"ch":"新任务写一个 yaml，抽答案的规则也在里面。","note":"任务最全，适合跟已有论文对数。"},
  {"n":"inspect_ai","o":"UKGovernmentBEIS","l":"评测","t":["eval","agent","hci"],"v":"0.3.298","c":"f254f07","d":"2026-12-24","lic":"MIT","a":1171,"y":4990,"f":["examples/theory_of_mind.py","src/inspect_ai/_eval/task/run.py","src/inspect_ai/log/_log.py"],"ch":"组合数据、解题步骤、打分器三样，都是短函数。","note":"自带日志查看器、人工审批和人来做题的模式。"},
  {"n":"inspect_evals","o":"UKGovernmentBEIS","l":"评测","t":["eval"],"v":"v0.30.0","c":"4a585c7","d":"2026-12-14","lic":"MIT","a":201,"y":1170,"f":["README.md","src/inspect_evals/gsm8k/gsm8k.py","CONTRIBUTING.md"],"ch":"复制一个最像的评测目录再改。","note":"用 Inspect 写好的现成评测，数据集版本锁死。"},
  {"n":"lighteval","o":"huggingface","l":"评测","t":["eval"],"v":"v0.13.0","c":"b97a653","d":"2026-10-29","lic":"MIT","a":6,"y":43,"f":["src/lighteval/tasks/tasks/gsm8k.py","src/lighteval/metrics/metrics.py","src/lighteval/tasks/lighteval_task.py"],"ch":"一个任务一个 Python 文件。","note":"open-r1 的成绩用它算。"},
  {"n":"helm","o":"stanford-crfm","l":"评测","t":["eval"],"v":"v0.5.16","c":"63754d0","d":"2026-06-05","lic":"Apache-2.0","a":0,"y":250,"f":["src/helm/benchmark/run.py","src/helm/benchmark/scenarios/gsm_scenario.py","src/helm/benchmark/metrics/evaluate_reference_metrics.py"],"ch":"新场景写一个 Scenario，指标另写。","note":"近 90 天没有提交，近一年有 250 次。"},
  {"n":"SWE-bench","o":"SWE-bench","l":"评测","t":["eval","agent"],"v":"v5.0.1","c":"02e7a74","d":"2026-09-02","lic":"MIT","a":0,"y":124,"f":["swebench/harness/run_evaluation.py","swebench/harness/grading.py","swebench/harness/infra_failure.py"],"ch":"判分规则在 grading.py。","note":"把环境坏了和补丁错了分开标记。"},
  {"n":"TransformerLens","o":"TransformerLensOrg","l":"可解释性","t":["mi"],"v":"v4.5.0","c":"baade6f","d":"2026-12-15","lic":"MIT","a":200,"y":809,"f":["README.md","docs/source/content/migrating_to_v4.md","transformer_lens/model_bridge/bridge.py"],"ch":"挂钩子就能读写激活，不用改库。","note":"4.0 删掉了 HookedTransformer，旧教程的代码会报错。"},
  {"n":"nnsight","o":"ndif-team","l":"可解释性","t":["mi"],"v":"v0.8.4","c":"3621980","d":"2026-11-22","lic":"MIT","a":280,"y":851,"f":["README.md","docs/index.md","src/nnsight/intervention/envoy.py"],"ch":"在 trace 代码块里直接写要改哪一层。","note":"能接任意 PyTorch 模型。"},
  {"n":"SAELens","o":"decoderesearch","l":"可解释性","t":["mi"],"v":"v6.59.1","c":"a8a5e60","d":"2026-12-22","lic":"MIT","a":178,"y":353,"f":["docs/index.md","sae_lens/pretrained_saes.yaml","sae_lens/saes/sae.py"],"ch":"新结构在 saes 目录加一个类。","note":"现成 SAE 的目录是一个四万多行的 yaml。"},
  {"n":"circuit-tracer","o":"safety-research","l":"可解释性","t":["mi","hci"],"v":"v0.5.5","c":"61bb62f","d":"2026-11-25","lic":"MIT","a":10,"y":35,"f":["README.md","circuit_tracer/attribution/attribute.py","circuit_tracer/attribution/attribute_transformerlens.py"],"ch":"改剪枝比例用命令行参数，改界面看 frontend 目录。","note":"算归因图，并在浏览器里画出来。"},
  {"n":"pyvene","o":"stanfordnlp","l":"可解释性","t":["mi"],"v":"v0.1.8","c":"9e33390","d":"2026-03-05","lic":"Apache-2.0","a":0,"y":8,"f":["README.md","pyvene/models/interventions.py","pyvene/models/intervenable_base.py"],"ch":"新的干预方式继承 interventions.py 里的类。","note":"近 90 天没有提交。因果抽象一类论文常用。"},
  {"n":"mini-swe-agent","o":"SWE-agent","l":"智能体","t":["agent","hci"],"v":"v3.1.0","c":"eea7bc9","d":"2026-12-18","lic":"MIT","a":21,"y":313,"f":["src/minisweagent/agents/default.py","src/minisweagent/agents/interactive.py","src/minisweagent/config/mini.yaml"],"ch":"提示词改 yaml，人怎样插手改 interactive.py。","note":"核心循环不到两百行。默认直接在你的电脑上执行命令。"},
  {"n":"verifiers","o":"PrimeIntellect-ai","l":"智能体","t":["agent","train"],"v":"v0.5.2","c":"40ca401","d":"2026-12-24","lic":"MIT","a":523,"y":1893,"f":["environments/gsm8k/gsm8k/taskset.py","verifiers/v1/trace.py","verifiers/v1/rollout.py"],"ch":"新环境写一个 Taskset，加几个打分函数。","note":"同一个环境既能评测，也能拿去训练。"},
  {"n":"OpenEnv","o":"meta-pytorch","l":"智能体","t":["agent","train"],"v":"v1.2.0","c":"049da18","d":"2026-12-24","lic":"BSD-3-Clause","a":1669,"y":2605,"f":["README.md","envs/echo_env/README.md","src/openenv/core/env_server/interfaces.py"],"ch":"复制 echo_env，改里面的 step 和 reset。","note":"把环境包成容器里的服务，四十多个现成环境。"},
  {"n":"harbor","o":"harbor-framework","l":"智能体","t":["agent","eval"],"v":"0.31.0","c":"40e9424","d":"2026-12-22","lic":"Apache-2.0","a":487,"y":1905,"f":["examples/tasks/hello-world/task.toml","examples/tasks/hello-world/tests/test.sh","src/harbor/trial/trial.py"],"ch":"新任务写一个目录：说明、容器、测试。","note":"Terminal-Bench 2.0 的官方运行外壳。"}
];

DEMOS['ch35-map'] = (st) => {
  const tasks = [['all', '全部'], ['eval', '评测'], ['train', '训练'], ['serve', '跑模型'], ['mi', '看内部'], ['agent', '智能体'], ['data', '造数据'], ['repro', '复现'], ['hci', '用户研究']];
  const layers = ['数据', '最小实现', '复现型', '推理', '评测', '可解释性', '智能体'];
  let task = 'hci'; let open = 'mini-swe-agent';
  const list = h('div', { style: 'margin-top:14px' }); const card = h('div', { style: 'margin-top:16px;padding:16px 18px;border-radius:14px;background:var(--bg);border:1px solid var(--line)', 'aria-live': 'polite' }); const line = say();
  const wd = (n) => (n ? Math.max(4, Math.log10(n + 1) / 4 * 100) : 0);
  const show = () => {
    list.textContent = ''; card.textContent = ''; let n = 0; const vis = CH35_REPOS.filter((r) => task === 'all' || r.t.includes(task));
    if (!vis.some((r) => r.n === open)) open = vis[0].n;
    layers.forEach((l) => {
      const rs = vis.filter((r) => r.l === l); if (!rs.length) return; n += rs.length;
      const box = h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;flex:1;min-width:0' });
      rs.forEach((r) => box.append(h('button', { type: 'button', class: 'btn', 'aria-pressed': r.n === open ? 'true' : 'false', style: `min-height:44px;font-size:15px;padding:8px 14px;border-radius:12px;border:1.5px ${r.a === 0 ? 'dashed' : 'solid'} ${r.n === open ? 'var(--s1)' : 'var(--line)'};background:${r.n === open ? 'color-mix(in oklab, var(--s1) 16%, var(--bg))' : 'var(--bg)'};color:var(--ink)`, text: r.n, on: { click: () => { open = r.n; show(); } } })));
      list.append(h('div', { style: 'display:flex;gap:12px;align-items:flex-start;margin:0 0 10px' }, h('span', { style: 'flex:0 0 5em;font-size:15px;color:var(--ink2);padding-top:11px', text: l }), box));
    });
    const r = CH35_REPOS.find((x) => x.n === open);
    const row = (k, v) => h('div', { style: 'display:flex;gap:12px;margin-top:8px;font-size:16px;line-height:1.6' }, h('span', { style: 'flex:0 0 5em;color:var(--ink2)', text: k }), h('span', { style: 'min-width:0;overflow-wrap:anywhere' }, v));
    const bar = (v, t) => h('span', { style: 'display:block;margin:2px 0;white-space:nowrap' }, h('span', { style: 'display:inline-block;width:88px;height:9px;border-radius:5px;background:var(--tint);vertical-align:middle;overflow:hidden' }, h('i', { style: `display:block;height:100%;width:${wd(v)}%;background:var(--s1)` })), h('span', { style: 'margin-left:10px;font-size:15px', text: `${t} ${v} 次` }));
    const files = h('span', {}); r.f.forEach((f, i) => files.append(h('code', { style: 'display:block;font-size:14px;background:none;padding:0;margin:1px 0;overflow-wrap:anywhere', text: `${i + 1}. ${f}` })));
    card.append(h('b', { style: 'font-size:18px', text: `${r.o}/${r.n}` }), row('先读三个', files), row('想改就去', r.ch), row('要知道', r.note), row('提交', h('span', { style: 'display:block' }, bar(r.a, '近 90 天'), bar(r.y, '近一年'))), row('版本', `${r.v}，提交 ${r.c}，${r.d}`), row('许可证', r.lic));
    line.textContent = `这一类有 ${n} 个仓库。虚线框表示近 90 天没有提交，不等于不能用。`;
  };
  st.append(ctl(seg('我想做什么', tasks, task, (v) => { task = v; show(); })), list, card, line, prov('数据：2026-12-25 克隆默认分支后读出。提交数按默认分支计，条形用对数刻度。提交多只说明代码在动。'));
  show();
};

/* 一次评测调用走过的文件：lm-evaluation-harness，提交 65a25f4 */
DEMOS['ch35-path'] = (st) => {
  const Q = '每盒 12 支笔，买 3 盒，送人 5 支，还剩几支？'; const chatA = '12 × 3 = 36，36 − 5 = 31。所以还剩 31 支。'; const baseA = '12 × 3 = 36，36 − 5 = 31。\n#### 31'; const chkA = '#### 31\n验算： 31 + 5 = 36';
  let tpl = false; let ans = 'base'; let i = 0; const A = () => ({ base: baseA, chat: chatA, check: chkA })[ans];
  const strict = (r) => { const m = r.match(/#### (-?[0-9.,]+)/); return m ? m[1] : '[invalid]'; };
  const flex = (r) => { const m = [...r.matchAll(/(-?[$0-9.,]{2,})|(-?[0-9]+)/g)]; return m.length ? m[m.length - 1][0] : '[invalid]'; };
  const clean = (x) => x.replace(/,/g, '').replace(/\$/g, '').replace(/[\s\S]*#### /g, '').replace(/\.$/, '');
  const steps = [
    ['_cli/run.py', '第 416 行', '读命令行', () => 'lm-eval run --model hf --tasks gsm8k' + (tpl ? '\n    --apply_chat_template' : ''), () => '把参数交给 simple_evaluate。'],
    ['evaluator.py', '第 55 行', '定种子，建模型', () => `apply_chat_template = ${tpl ? 'True' : 'False'}\nnum_fewshot = 5   # 来自任务文件`, () => (tpl ? '模板已打开。' : '模型名里带 inst 或 chat 而没开模板时，这里会打印一条警告，然后照常往下跑。')],
    ['tasks/gsm8k/gsm8k.yaml', '第 10 行', '题目怎样写', () => 'doc_to_text: "Question: {{question}}\\nAnswer:"', () => '提示词、停止符、抽答案的正则都在这一个文件里。改任务先改它。'],
    ['api/task.py', '第 1046 行', '拼出整段提示词', () => (tpl ? '<|im_start|>user\nQuestion: （示例一）…<|im_end|>\n…\n<|im_start|>user\nQuestion: ' + Q + '\nAnswer:<|im_end|>\n<|im_start|>assistant\n' : 'Question: （示例一）\nAnswer: … #### 18\n\n…\n\nQuestion: ' + Q + '\nAnswer:'), () => (tpl ? '每个示例变成一轮对话。标记取自模型自己的模板，这里按 ChatML 画。' : '五个示例直接首尾相连，对话模型会看到一种它训练时少见的写法。')],
    ['models/huggingface.py', '第 1579 行', '模型写回答', () => A(), () => '遇到 “Question:” 就停。这段原文会存进样本日志的 resps 一栏。'],
    ['filters/extraction.py', '第 39 行', '抽出答案', () => `strict-match     ${strict(A())}\nflexible-extract ${flex(A())}`, () => '同一份回答过两把筛子，一把认 “#### 数字”，一把取最后一个像数字的片段。'],
    ['api/metrics.py', '第 263 行', '跟标准答案比', () => ['strict-match    ', 'flexible-extract'].map((n, k) => { const g = clean(k ? flex(A()) : strict(A())); return `${n} ${g} ${g === '31' ? '对，记 1' : '错，记 0'}`; }).join('\n'), () => { const a = clean(strict(A())) === '31'; const b = clean(flex(A())) === '31'; return a && b ? '两把筛子都判对。' : a ? '宽松的那把把验算里的 36 当成了答案。' : '模型算对了，严格的那把却判错，因为没有写 “####”。'; }],
    ['loggers/evaluation_tracker.py', '第 320 行', '存样本日志', () => 'doc_id, target, arguments, resps,\nfiltered_resps, prompt_hash, …', () => 'arguments 里有真正送进模型的提示词。对不上别人的分数时，先打开这个文件。'],
  ];
  const nav = h('div', { style: 'display:grid;grid-template-columns:repeat(8,1fr);gap:6px;margin-top:14px' }); const head = h('p', { style: 'margin:14px 0 4px;font-size:18px;font-weight:600' }); const file = h('p', { style: 'margin:0 0 10px;font-size:14px;color:var(--ink2);overflow-wrap:anywhere' });
  const pre = h('pre', { style: 'margin:0;padding:14px 16px;border-radius:12px;background:var(--bg);border:1px solid var(--line);font-size:14px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;min-height:8.2em' }); const line = say();
  const show = () => {
    nav.textContent = ''; steps.forEach((x, k) => nav.append(h('button', { type: 'button', 'aria-label': `第 ${k + 1} 站，${x[2]}`, 'aria-pressed': k === i ? 'true' : 'false', style: `min-height:44px;border:0;border-radius:10px;font:inherit;font-size:15px;cursor:pointer;color:var(--ink);background:${k === i ? 'color-mix(in oklab, var(--s1) 30%, var(--bg))' : k < i ? 'color-mix(in oklab, var(--s1) 12%, var(--bg))' : 'var(--bg)'}`, text: String(k + 1), on: { click: () => { i = k; show(); } } })));
    const x = steps[i]; head.textContent = `${i + 1}　${x[2]}`; file.textContent = `lm_eval/${x[0]}，${x[1]}`; pre.textContent = x[3](); line.textContent = x[4]();
  };
  st.append(ctl(seg('对话模板', [[false, '不套模板（默认）'], [true, '套模板']], tpl, (v) => { tpl = v; show(); }), seg('模型怎样回答', [['base', '照格式写'], ['chat', '像聊天那样写'], ['check', '写完又验算']], ans, (v) => { ans = v; show(); })), nav, head, file, pre, line, ctl(button('上一站', () => { i = (i + steps.length - 1) % steps.length; show(); }), button('下一站', () => { i = (i + 1) % steps.length; show(); })), prov('文件与行号：lm-evaluation-harness，提交 65a25f4，2026-12-21。题目和三种回答是编的，正则照仓库原样在本页重算。真实运行里，套不套模板会影响模型怎样写，这里为了看清楚分开调。'));
  show();
};

DEMOS['ch35-judge'] = (st) => {
  const G = '31'; const ig = (x) => x.replace(/,/g, '').replace(/\$/g, '').replace(/[\s\S]*#### /g, '').replace(/\.$/, '');
  const rules = [
    ['lm-eval 严格', '第一个 “#### 数字”', (r) => { const m = r.match(/#### (-?[0-9.,]+)/); return m ? ig(m[1]) : ''; }],
    ['nanochat', '第一个 “#### 数字”，只去逗号', (r) => { const m = r.match(/#### (-?[0-9.,]+)/); return m ? m[1].replace(/,/g, '') : ''; }],
    ['lm-eval 宽松', '最后一个像数字的片段', (r) => { const m = [...r.matchAll(/(-?[$0-9.,]{2,})|(-?[0-9]+)/g)]; return m.length ? ig(m[m.length - 1][0]) : ''; }],
    ['HELM', '最后一个数字，去逗号', (r) => { const m = r.match(/-?[\d,]+(?:.\d+)?/g); return m ? m[m.length - 1].replace(/,/g, '') : ''; }],
    ['Inspect', '最后一个能读成数的词，按数值比', (r) => { const w = r.replace(/[$,£€*_]/g, '').split(/\s+/).reverse(); for (const x of w) { const y = x.replace(/^[!?:;()[\]{}'"`！？：；（）。]+|[!?:;()[\]{}'"`！？：；（）。.]+$/g, ''); if (/^[-+]?\d+(\.\d+)?$/.test(y)) return String(+(+y).toPrecision(5)); } return ''; }],
  ];
  const samples = [['照格式', '36 - 5 = 31\n#### 31'], ['多个句点', '36 - 5 = 31\n#### 31.'], ['忘了格式', '所以还剩 31 支。'], ['又验算', '#### 31\n验算： 31 + 5 = 36'], ['写成小数', 'ANSWER: 31.00'], ['答错带到', '我算出来是 30 ，不是 31 。']];
  const ta = h('textarea', { rows: 3, 'aria-label': '模型的回答', style: 'width:100%;box-sizing:border-box;margin-top:12px;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:16px/1.6 ui-monospace,Menlo,monospace;resize:vertical' });
  const out = h('div', { style: 'margin-top:12px' }); const line = say();
  const draw = () => {
    out.textContent = ''; let ok = 0;
    rules.forEach(([n, d, f]) => { const g = f(ta.value); const y = g === G; ok += y; out.append(h('div', { style: 'display:flex;gap:12px;align-items:center;padding:9px 0;border-top:1px solid var(--line)' }, h('span', { style: 'flex:1;min-width:0;font-size:16px' }, n, h('small', { style: 'display:block;color:var(--ink2);font-size:14px', text: d })), h('code', { style: 'flex:0 1 auto;max-width:40%;overflow-wrap:anywhere;font-size:15px;background:none', text: g || '没抽到' }), h('b', { style: `flex:0 0 3em;text-align:center;padding:5px 0;border-radius:8px;font-size:15px;color:var(--ink);background:color-mix(in oklab, ${y ? 'var(--s1)' : 'var(--s2)'} 26%, var(--bg))`, text: y ? '判对' : '判错' }))); });
    line.textContent = ok === rules.length ? '五套规则一致。' : ok === 0 ? '五套规则都判错。' : `${ok} 套判对，${rules.length - ok} 套判错。回答一个字没变。`;
  };
  const sg = seg('换一份回答', samples.map(([n]) => [n, n]), samples[0][0], (v) => { ta.value = samples.find((x) => x[0] === v)[1]; draw(); });
  ta.addEventListener('input', () => { sg.set(''); draw(); }); ta.value = samples[0][1];
  st.append(h('p', { style: 'margin:0 0 10px;font-size:16px', text: '题目：每盒 12 支笔，买 3 盒，送人 5 支，还剩几支？标准答案 31。' }), ctl(sg), ta, out, line, prov('按各仓库 2026-12 的源码在本页重写，Inspect 那条是简化版。题目和回答是编的。'));
  draw();
};

}
{ /* ch36.js */
/* ch36: three hands-on parts. forward/reverse KL, importance weights, exponential tilting */
const ch36num = (v, d) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace('-', '−');

DEMOS['ch36-kl'] = (st) => {
  const LN = (x, m, s) => -((x - m) ** 2) / (2 * s * s) - Math.log(s) - 0.9189385;
  const lp = (x) => { const a = LN(x, -2.5, 0.6); const b = LN(x, 2.5, 0.6); const m = Math.max(a, b); return m + Math.log(0.5 * Math.exp(a - m) + 0.5 * Math.exp(b - m)); };
  const kl = (mu, sd) => { let f = 0; let r = 0; const dx = 0.02; for (let x = -16; x <= 16; x += dx) { const a = lp(x); const b = LN(x, mu, sd); f += Math.exp(a) * (a - b) * dx; r += Math.exp(b) * (b - a) * dx; } return [f, r]; };
  let mu = -1; let sd = 1.4; let view = 'shape'; const nums = numbers(); const line = say();
  const xs = Array.from({ length: 121 }, (_, i) => -6 + i / 10);
  const cv = canvas((box, w) => {
    const P = xs.map((x) => [x, Math.exp(lp(x))]); const Q = xs.map((x) => [x, Math.exp(LN(x, mu, sd))]);
    const F = xs.map((x) => [x, Math.exp(lp(x)) * (lp(x) - LN(x, mu, sd))]); const R = xs.map((x) => [x, Math.exp(LN(x, mu, sd)) * (LN(x, mu, sd) - lp(x))]);
    const base = { h: 260, xs: id, x: [-6, 6], xt: [-6, -4, -2, 0, 2, 4, 6], xtn: [-6, -3, 0, 3, 6], xf: (v) => ch36num(v, Number.isInteger(v) ? 0 : 1), xl: '各种写法排成一条线（示意）' };
    if (view === 'shape') lines(box, w, { ...base, y: [0, 0.8], yt: [0, 0.4, 0.8], yf: (v) => v.toFixed(1), yh: (v) => v.toFixed(3), alt: '目标分布有两座山，学生是一座山', series: [{ n: '目标 p', c: 'var(--s2)', p: P, dash: '7 5' }, { n: '学生 q', c: 'var(--s1)', p: Q }] });
    else lines(box, w, { ...base, y: [-0.5, 2], yt: [-0.5, 0, 0.5, 1, 1.5, 2], yf: (v) => ch36num(v, 1), yh: (v) => ch36num(v, 2), alt: '两种 KL 在每个位置上的贡献', series: [{ n: '正向，每处的贡献', c: 'var(--s2)', p: F, dash: '7 5' }, { n: '反向，每处的贡献', c: 'var(--s1)', p: R }] });
  });
  const leg = h('div', {});
  const draw = () => {
    const [f, r] = kl(mu, sd); const show = (v) => (v > 50 ? '大于 50' : ch36num(v, 2));
    nums.show([[show(f), '正向 KL(p‖q)：目标有的，学生漏了多少'], [show(r), '反向 KL(q‖p)：学生写的，目标认不认']]);
    leg.replaceChildren(view === 'shape' ? legend([['目标 p，两座山', 'var(--s2)', false, true], ['学生 q，只有一座山', 'var(--s1)']]) : legend([['正向 KL 的来源', 'var(--s2)', false, true], ['反向 KL 的来源', 'var(--s1)']]));
    const onOne = Math.abs(Math.abs(mu) - 2.5) < 0.45 && sd < 1; const wide = Math.abs(mu) < 0.5 && sd > 1.7;
    line.textContent = onOne ? '学生压在一座山上。反向 KL 很小，正向 KL 很大：另一座山完全漏掉了。' : (wide ? '学生摊开，盖住两座山。正向 KL 很小，但中间的空地也分到了概率，反向 KL 因此变大。' : '拖动两个滑块，或者按上面的按钮，让学生从同一个起点（中心 −1，宽度 1.4）出发自己走。');
    cv.redraw();
  };
  const sm = slider('学生的中心', { min: -4, max: 4, step: 0.05, value: mu, fmt: (v) => ch36num(v, 2) }, (v) => { mu = v; draw(); });
  const ss = slider('学生的宽度', { min: 0.3, max: 3.5, step: 0.05, value: sd, fmt: (v) => v.toFixed(2) }, (v) => { sd = v; draw(); });
  let timer = 0;
  const go = (which) => { clearInterval(timer); let k = 0; mu = -1; sd = 1.4;
    timer = setInterval(() => {
      const at = (m, s) => kl(m, Math.max(0.3, s))[which]; const e = 0.01; const gm = (at(mu + e, sd) - at(mu - e, sd)) / (2 * e); const gs = (at(mu, sd + e) - at(mu, sd - e)) / (2 * e);
      const lr = 0.25; mu = clamp(mu - clamp(lr * gm, -0.25, 0.25), -4, 4); sd = clamp(sd - clamp(lr * gs, -0.2, 0.2), 0.3, 3.5); sm.set(mu); ss.set(sd); draw(); k += 1;
      if (k > 90 || !st.isConnected) clearInterval(timer);
    }, 40); };
  const stop = () => clearInterval(timer); sm.addEventListener('pointerdown', stop); ss.addEventListener('pointerdown', stop);
  st.append(ctl(sm, ss), ctl(button('沿正向 KL 下山', () => go(0)), button('沿反向 KL 下山', () => go(1)), seg('看什么', [['shape', '看形状'], ['where', '看罚在哪里']], view, (v) => { view = v; draw(); })), leg, nums, cv, line, prov('数值积分。目标是两座等高的山，中心在 −2.5 和 2.5；学生只能是一座山。'));
  draw();
};

DEMOS['ch36-is'] = (st) => {
  const N = 64; let seed = 7; let z = []; let T = 200; let s0 = 0.03; let cap = 0; const nums = numbers(); const line = say();
  const roll = () => { const R = rng(seed); z = Array.from({ length: N }, () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R())); };
  const val = () => { const S = s0 * Math.sqrt(T); return z.map((u) => { const w = Math.exp(S * u - S * S / 2); return cap ? Math.min(w, cap) : w; }); };
  const phi = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
  const kept = () => { if (!cap) return 1; const S = s0 * Math.sqrt(T); const a = (Math.log(cap) + S * S / 2) / S; return phi(a - S) + cap * (1 - phi(a)); };
  const cv = canvas((box, w) => {
    const v = val(); const sum = v.reduce((a, b) => a + b, 0); const q = v.map((x) => x / sum).sort((a, b) => b - a); const top = Math.max(q[0], 0.06); const H = 230; const l = 46; const b = 30; const t = 14; const bw = (w - l - 8) / N;
    const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '64 份回答各占多大分量，从大到小排列' });
    [0, 0.5, 1].forEach((f) => { const y = H - b - f * (H - b - t); g.append(s('line', { class: 'grid', x1: l, x2: w - 8, y1: y, y2: y }), s('text', { x: l - 6, y: y + 4, 'text-anchor': 'end', text: pct(f * top, top < 0.1 ? 1 : 0) })); });
    q.forEach((x, i) => { const hh = x / top * (H - b - t); g.append(s('rect', { x: l + i * bw + 0.5, y: H - b - hh, width: Math.max(1, bw - 1), height: Math.max(0.6, hh), fill: i === 0 ? 'var(--s2)' : 'var(--s1)' })); });
    const eq = H - b - (1 / N) / top * (H - b - t); g.append(s('line', { x1: l, x2: w - 8, y1: eq, y2: eq, stroke: 'var(--ink2)', 'stroke-dasharray': '4 4' }), s('text', { x: w - 8, y: eq - 7, 'text-anchor': 'end', text: '虚线：人人平等时的分量' }), s('text', { x: (l + w) / 2, y: H - 8, 'text-anchor': 'middle', text: '64 份回答，按分量从大到小' }));
    box.append(g);
  });
  const draw = () => {
    const v = val(); const a = v.reduce((x, y) => x + y, 0); const b = v.reduce((x, y) => x + y * y, 0); const e = a * a / b; const m = Math.max(...v) / a; const k = kept();
    nums.show([[e.toFixed(1) + ' 份', '有效样本量，满分 64'], [pct(m), '最重的一份占的分量'], [cap ? pct(1 - k) : '0%', '截断平均丢掉的权重']]);
    line.textContent = e > 48 ? '几乎每份都在说话，换算很便宜。' : (e > 16 ? '少数几份开始说了算。' : `名义上有 64 份，实际只相当于 ${e.toFixed(1)} 份。`) + (cap && 1 - k > 0.05 ? ` 封顶把噪声压住了，代价是平均有 ${pct(1 - k)} 的权重被切掉，估出来的平均值会偏。` : '');
    cv.redraw();
  };
  roll();
  st.append(ctl(slider('回答长度（token）', { min: 0, max: 40, step: 1, value: 23, fmt: (v) => String(Math.round(10 ** (v / 10))) }, (v) => { T = Math.round(10 ** (v / 10)); draw(); }), slider('每个 token 的偏差', { min: 0.005, max: 0.15, step: 0.005, value: s0, fmt: (v) => v.toFixed(3) }, (v) => { s0 = v; draw(); })), ctl(seg('权重封顶', [[0, '不封顶'], [10, '最多 10'], [2, '最多 2']], cap, (v) => { cap = v; draw(); }), button('换一批回答', () => { seed += 1; roll(); draw(); })), nums, cv, line, prov('模拟。假设每个 token 的 log 概率比互相独立，标准差就是“每个 token 的偏差”，整份回答的权重平均为 1。'));
  T = Math.round(10 ** 2.3); draw();
};

DEMOS['ch36-tilt'] = (st) => {
  const names = ['照常回答', '写得更细', '又细又热情', '专挑好听的说']; const ref = [0.5, 0.3, 0.15, 0.05]; const px = [0, 1, 2, 3]; const gd = [0, 1, 2, -3];
  const tilt = (b) => { const m = Math.max(...px) / b; const w = ref.map((r, i) => r * Math.exp(px[i] / b - m)); const z = w.reduce((a, c) => a + c, 0); return w.map((x) => x / z); };
  const bon = (n) => { let c = 0; return ref.map((r) => { const lo = c; c += r; return Math.min(c, 1) ** n - lo ** n; }); };
  const dot = (q, r) => q.reduce((t, x, i) => t + x * r[i], 0); const kl = (q) => q.reduce((t, x, i) => t + (x > 1e-12 ? x * Math.log(x / ref[i]) : 0), 0);
  let mode = 'tilt'; let beta = 2; let n = 4; const bars = h('div', { class: 'bars' }); const nums = numbers(); const line = say();
  const cur = () => (mode === 'tilt' ? tilt(beta) : bon(n));
  const B = Array.from({ length: 81 }, (_, i) => 10 ** (1.5 - i * 0.0325)); const C = B.map(tilt).map((q) => [kl(q), dot(q, px), dot(q, gd)]);
  const cv = canvas((box, w) => { const q = cur(); const k = kl(q);
    lines(box, w, { h: 250, xs: id, x: [0, 3], y: [-3, 3], xt: [0, 1, 2, 3], yt: [-3, -1.5, 0, 1.5, 3], yf: (v) => ch36num(v, 1), xf: (v) => v.toFixed(Number.isInteger(v) ? 0 : 2), yh: (v) => ch36num(v, 2), xh: (v) => 'KL ' + v.toFixed(2), xl: '离出发点多远：KL(π‖参照)', alt: '替身分一直上升，真实分先升后降', series: [{ n: '替身分', c: 'var(--s1)', p: C.map((c) => [c[0], c[1]]), dash: '7 5' }, { n: '真实分', c: 'var(--s2)', p: C.map((c) => [c[0], c[2]]) }], marks: [{ x: Math.min(k, 3), y: dot(q, px), c: 'var(--s1)' }, { x: Math.min(k, 3), y: dot(q, gd), c: 'var(--s2)' }] }); });
  const sb = slider('β：缰绳有多紧', { min: -10, max: 15, step: 1, value: 3, fmt: (v) => { const b = 10 ** (v / 10); return b >= 10 ? b.toFixed(0) : b.toFixed(b < 1 ? 2 : 1); } }, (v) => { beta = 10 ** (v / 10); draw(); });
  const sn = slider('n：写几份挑一份', { min: 0, max: 10, step: 1, value: 2, fmt: (v) => String(2 ** v) }, (v) => { n = 2 ** v; draw(); });
  const draw = () => {
    const q = cur(); bars.textContent = '';
    names.forEach((t, i) => bars.append(h('div', { class: 'brow' }, h('span', { class: 'bn' }, t, h('small', { text: `替身给 ${px[i]}，真实 ${ch36num(gd[i], 0)}，原来 ${pct(ref[i])}` })), h('span', { class: 'bt' }, h('i', { style: `width:${(q[i] * 100).toFixed(1)}%;background:${i === 3 ? 'var(--neg)' : 'var(--s1)'}` })), h('span', { class: 'bv', text: pct(q[i], q[i] < 0.1 ? 1 : 0) }))));
    nums.show([[ch36num(dot(q, px), 2), '替身分的平均（出发时 0.75）'], [ch36num(dot(q, gd), 2), '真实分的平均（出发时 0.45）'], [ch36num(kl(q), 2), '离出发点的 KL']]);
    line.textContent = mode === 'tilt' ? (beta > 8 ? '缰绳很紧，几乎没有动。' : (beta < 0.4 ? '缰绳很松，几乎全押在替身分最高的写法上。' : '每种写法的概率，都乘上了 e 的（替身分 ÷ β）次方，再除以总和。')) : (n === 1 ? '只写一份，就是出发时的分布。' : `写 ${n} 份，交出替身分最高的那份。没有训练，分布也变了。`);
    sb.hidden = mode !== 'tilt'; sn.hidden = mode === 'tilt'; sb.style.display = sb.hidden ? 'none' : ''; sn.style.display = sn.hidden ? 'none' : ''; cv.redraw();
  };
  st.append(ctl(seg('怎样偏向高分', [['tilt', '带 KL 约束地优化'], ['bon', '写 n 份挑一份']], mode, (v) => { mode = v; draw(); }), sb, sn), bars, nums, legend([['替身分', 'var(--s1)', false, true], ['真实分', 'var(--s2)']]), cv, line, prov('虚构的四种写法。曲线是 β 从大到小走过的路，圆点是现在的位置；“写 n 份”走的路略有不同，所以圆点可能不在线上。'));
  draw();
};

}
{ /* ch37.js */
/* ch37: three small machines for the DPO family. Everything is simulated. */
DEMOS['ch37-loss'] = (st) => {
  const sig = (x) => 1 / (1 + Math.exp(-x)); const lsig = (x) => (x > 0 ? -Math.log1p(Math.exp(-x)) : x - Math.log1p(Math.exp(x)));
  const BETA = [0.05, 0.1, 0.2, 0.5, 1]; let bi = 1; let h0 = 0; let eps = 0.1; let view = 'loss'; const nums = numbers(); const out = say(); const neg = (v, d) => v.toFixed(d).replace('-', '−');
  const F = {
    dpo: [(m) => -lsig(m), (m) => sig(-m)],
    cdpo: [(m) => -(1 - eps) * lsig(m) - eps * lsig(-m), (m) => (1 - eps) - sig(m)],
    ipo: [(m) => (m - 0.5) ** 2, (m) => -2 * (m - 0.5)],
    hinge: [(m) => Math.max(0, 1 - m), (m) => (m < 1 ? 1 : 0)],
  };
  const L = [['dpo', 'DPO', 'var(--s1)', null, 2.8], ['cdpo', 'cDPO', 'var(--s2)', '8 5', 2.2], ['ipo', 'IPO', 'var(--s3)', '2 5', 2.4], ['hinge', 'SLiC（折线）', 'var(--ink2)', '10 3 2 3', 1.6]];
  const xs = Array.from({ length: 101 }, (_, i) => -10 + i * 0.5);
  const cv = canvas((box, w) => {
    const k = view === 'loss' ? 0 : 1; const b = BETA[bi]; const y = k ? [-1.1, 1.3] : [0, 3];
    lines(box, w, { h: 290, xs: (v) => v, x: [-10, 40], y, xt: [-10, 0, 10, 20, 30, 40], yt: k ? [-1, 0, 1] : [0, 1, 2, 3], yf: (v) => neg(v, 0), yh: (v) => neg(v, 2), xf: (v) => neg(v, 0), xh: (v) => '分差 ' + neg(v, 1), xl: '相对参照模型的分差（nat）', alt: k ? '四种损失的推力随分差变化' : '四种损失随分差变化', rules: [{ x: h0 }],
      series: L.map(([id, n, c, dash, wd]) => ({ n, c, dash, w: wd, p: xs.map((x) => { const v = F[id][k](b * x); return [x, v > y[1] + 0.02 || v < y[0] - 0.02 ? null : v]; }) })) });
  });
  const draw = () => {
    const b = BETA[bi]; const m = b * h0; const stop = eps > 0 ? Math.log((1 - eps) / eps) / b : null;
    nums.show([[pct(sig(m)), '隐式奖励猜对这一对的把握'], [neg(F.dpo[1](m), 2), 'DPO 的推力'], [neg(F.cdpo[1](m), 2), 'cDPO 的推力'], [neg(F.ipo[1](m), 2), 'IPO 的推力']]);
    out.textContent = `β = ${b}：IPO 想停在分差 ${(0.5 / b).toFixed(1)}；cDPO ${stop === null ? '在 ε = 0 时就是 DPO，没有停的地方' : '想停在 ' + stop.toFixed(1)}；DPO 永远想再大一点。`; cv.redraw();
  };
  st.append(ctl(seg('看什么', [['loss', '损失'], ['push', '推力']], view, (v) => { view = v; draw(); }), slider('现在的分差', { min: -10, max: 40, step: 0.5, value: h0, fmt: (v) => neg(v, 1) }, (v) => { h0 = v; draw(); }), slider('β', { min: 0, max: 4, step: 1, value: bi, fmt: (v) => String(BETA[v]) }, (v) => { bi = v; draw(); }), slider('cDPO 假设标错的比例 ε', { min: 0, max: 0.4, step: 0.05, value: eps, fmt: (v) => pct(v) }, (v) => { eps = v; draw(); })),
    legend(L.map(([, n, c, d]) => [n, c, false, !!d])), nums, cv, out, prov('按公式直接算的曲线，没有用模型。竖虚线是现在的分差。推力是损失对 β × 分差 求导再取反：正数表示还要把分差拉大，负数表示往回拉。IPO 乘了 β²，好和别的放在一张图里。'));
  draw();
};

DEMOS['ch37-mass'] = (st) => {
  const N = [['不可以。', '被选中'], ['绝对不行！', '没被选中'], ['可以。', '数据里没有'], ['先问问对方。', '数据里没有']]; const REF = [0.5, 0.2, 0.1, 0.2];
  const FEAT = { own: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], shared: [[1, 0], [1.6, 1], [-1, 0], [0, 0]] };
  const sig = (x) => 1 / (1 + Math.exp(-x)); let net = 'own'; let fix = 'none'; let u; let n; const box = h('div', { class: 'bars' }); const nums = numbers(); const out = say(); let hist;
  const probs = () => { const W = FEAT[net]; const z = W.map((w, i) => Math.log(REF[i]) + w.reduce((t, x, j) => t + x * u[j], 0)); const m = Math.max(...z); const e = z.map((x) => Math.exp(x - m)); const s0 = e.reduce((a, b) => a + b); return e.map((x) => x / s0); };
  const state = () => { const p = probs(); const a = Math.log(p[0] / REF[0]); const b = Math.log(p[1] / REF[1]); return { p, a, gap: a - b, loss: Math.log1p(Math.exp(-(a - b))) }; };
  function one() {
    const W = FEAT[net]; const { p, a, gap } = state(); const mean = u.map((_, j) => W.reduce((t, w, i) => t + p[i] * w[j], 0));
    const LAM = 5; const pen = fix === 'dpop' ? LAM * Math.max(0, -a) : 0; const w = sig(-(gap - pen));
    u = u.map((v, j) => { let g = w * (W[0][j] - W[1][j]); if (fix === 'dpop' && a < 0) g += w * LAM * (W[0][j] - mean[j]); if (fix === 'sft') g += 0.2 * (W[0][j] - mean[j]); return v + (fix === 'dpop' ? 0.25 : 1) * g; });
  }
  const step = () => { if (fix === 'dpop') for (let i = 0; i < 4; i += 1) one(); else one(); n += 1; hist.push([n, probs()]); };
  const cv = canvas((bx, w) => {
    const X = Math.max(10, n); const s1 = (i) => hist.map(([t, p]) => [t, p[i]]); const xt = X <= 10 ? [0, 5, 10] : [0, Math.round(X / 2), X];
    lines(bx, w, { h: 220, xs: (v) => v, x: [0, X], y: [0, 1], xt, yt: [0, 0.5, 1], yf: (v) => pct(v), xf: (v) => String(v), xh: (v) => `第 ${v} 步`, xl: '第几步', alt: '四个回答的概率随训练步数的变化',
      series: [{ n: '不可以', c: 'var(--s1)', w: 2.6, p: s1(0) }, { n: '可以', c: 'var(--neg)', dash: '7 5', w: 2.6, p: s1(2) }, { n: '绝对不行', c: 'var(--mute)', w: 1.6, p: s1(1) }] });
  });
  const draw = () => {
    const S = state(); box.textContent = '';
    N.forEach(([t, tag], i) => box.append(h('div', { class: 'brow' }, h('span', { class: 'bn' }, t, h('small', { text: tag })), h('span', { class: 'bt' }, h('i', { style: `width:${(100 * S.p[i]).toFixed(1)}%;background:${i === 0 ? 'var(--s1)' : (i === 2 ? 'var(--neg)' : 'var(--mute)')}` })), h('span', { class: 'bv', text: pct(S.p[i], S.p[i] < 0.1 ? 1 : 0) }))));
    nums.show([[S.loss.toFixed(2), 'DPO 损失'], [S.gap.toFixed(2), '分差'], [pct(S.p[0]), '被选中的“不可以。”']]);
    out.textContent = n === 0 ? '还没开始。四根长条是参照模型的概率，损失是 0.69。' : (S.p[0] < REF[0] ? `走了 ${n} 步：损失从 0.69 降到 ${S.loss.toFixed(2)}，被选中的回答却从 50% 掉到 ${pct(S.p[0])}。` : `走了 ${n} 步：损失降到 ${S.loss.toFixed(2)}，被选中的回答在 ${pct(S.p[0])}，没有掉到起点以下。`); cv.redraw();
  };
  const reset = () => { u = FEAT[net][0].map(() => 0); n = 0; hist = [[0, REF.slice()]]; draw(); }; const go = (k) => { for (let i = 0; i < k && n < 200; i += 1) step(); draw(); };
  st.append(ctl(seg('模型里面', [['own', '四个回答各调各的'], ['shared', '共用内部特征']], net, (v) => { net = v; reset(); }), seg('补救', [['none', '只用 DPO'], ['sft', '加 SFT 项'], ['dpop', '加 DPOP 罚项']], fix, (v) => { fix = v; reset(); })), box, nums, ctl(button('走 1 步', () => go(1)), button('走 10 步', () => go(10)), button('重来', reset)), out, legend([['不可以。', 'var(--s1)'], ['可以。', 'var(--neg)', false, true], ['绝对不行！', 'var(--mute)']]), cv, prov('模拟，四个回答的虚构例子，β = 1。共用特征时，每个回答只有两个数：有多像拒绝，语气有多冲。SFT 项的系数是 0.2；DPOP 罚项的系数是 5，每步拆成四小步走。最多 200 步。'));
  reset();
};

DEMOS['ch37-split'] = (st) => {
  const sig = (x) => 1 / (1 + Math.exp(-x)); const BETA = [0.05, 0.1, 0.2, 0.5, 1, 2]; let share = 0.6; let bi = 1; const box = h('div', { class: 'bars' }); const out = say();
  const bar = (name, sub, v, c) => h('div', { class: 'brow' }, h('span', { class: 'bn' }, name, h('small', { text: sub })), h('span', { class: 'bt' }, h('i', { style: `width:${(100 * v).toFixed(1)}%;background:${c}` })), h('span', { class: 'bv', text: pct(v, v > 0.99 && v < 1 ? 1 : 0) }));
  const draw = () => {
    const b = BETA[bi]; const dpo = share >= 1 ? 1 : sig(Math.log(share / (1 - share)) / b); const ipo = sig((2 * share - 1) / (2 * b)); box.textContent = '';
    box.append(bar('人的选择', '多少人选直接的', share, 'var(--mute)'), bar('DPO', '写直接的机会', dpo, 'var(--s1)'), bar('IPO', '写直接的机会', ipo, 'var(--s3)'), bar('先校准比例', '群体分布的做法', share, 'var(--s2)'));
    const t = share >= 1 ? '全体一致时，DPO 的最优解是 100%，β 再大也拦不住。' : (Math.abs(share - 0.5) < 0.001 ? '正好对半开时，几种做法都停在对半开。' : (b === 1 ? 'β = 1 时，DPO 的最优解正好把人的比例原样复制出来。' : `${pct(share)} 的多数，用 DPO 练到底会变成 ${pct(dpo, 1)}。`)); out.textContent = `β = ${b}。${t}`;
  };
  st.append(ctl(slider('选“直接”的人占多少', { min: 0.5, max: 1, step: 0.05, value: share, fmt: (v) => pct(v) }, (v) => { share = v; draw(); }), slider('β', { min: 0, max: 5, step: 1, value: bi, fmt: (v) => String(BETA[v]) }, (v) => { bi = v; draw(); })), box, out, prov('按最优解的公式算，没有训练模型。假定只有“直接”和“委婉”两种回答，参照模型写两种的机会各一半，而且一直练到损失最低。真实训练通常会提前停下，放大没有这么极端。'));
  draw();
};

}
{ /* ch38.js */
/* ch38 : after GRPO. All numbers are worked out here, from the formulas in the text. */
const sgn = (v, d) => { const t = Math.abs(v).toFixed(d === undefined ? 2 : d); return (+t === 0 ? '' : (v > 0 ? '+' : '−')) + t; };
const meanOf = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const sdOf = (a) => { const m = meanOf(a); return Math.sqrt(meanOf(a.map((x) => (x - m) * (x - m)))); };
const centre = (a) => { const m = meanOf(a); return a.map((x) => x - m); };
const zs = (a) => { const s0 = sdOf(a); return s0 < 1e-9 ? a.map(() => 0) : centre(a).map((x) => x / s0); };

DEMOS['ch38-map'] = (st) => {
  const K = [
    ['r', '奖励怎样合', '几个奖励变成一个数，在归一以前还是以后。', [['GDPO', '每个奖励先在组内各自归一，再相加。', 'NVIDIA，2026 年 1 月'], ['GD²PO', '在 GDPO 之上，扔掉几个奖励互相打架的回答。', '阿里，2026 年 6 月'], ['受约束的 GRPO', '把次要奖励写成“违规率不超过多少”，权重自动调。', '2026 年 2 月'], ['SMOPD', '不在一个模型里合，每个奖励练一个老师，再蒸馏。', '2026 年 8 月']]],
    ['a', '优势怎样算', '“平时能得几分”从哪里来，要不要除以标准差。', [['GRPO', '同组平均分当平时，再除以标准差。', 'DeepSeek，2024 年'], ['Dr. GRPO', '不除标准差。', '2025 年'], ['PPO', '另请一个 critic，逐 token 估计。', '2017 年'], ['MaxRL', '除以平均分，不除标准差。', '2026 年 2 月']]],
    ['u', '比值按什么算', '新旧概率之比，按一个 token 还是一整份回答。', [['GRPO', '每个 token 一个比值。', 'DeepSeek，2024 年'], ['GSPO', '整份回答一个比值，取几何平均。', 'Qwen，2025 年 7 月']]],
    ['c', '走太远怎么办', '比值离 1 太远的 token，推力怎样处理。', [['PPO、GRPO', '朝对的方向走过头，推力归零；走错方向不管。', '2017、2024 年'], ['CISPO', '权重封顶，推力留着。', 'MiniMax，2025 年 6 月'], ['两边屏蔽', '出了范围就归零，不看优势正负。', 'GLM-5、Kimi K2.5、MiMo-V2.6'], ['SAPO', '离得越远折扣打得越狠，没有突然的断点。', 'Qwen，2025 年 11 月']]],
    ['n', '怎样平均', '长回答和短回答，各占多大分量。', [['GRPO', '先在每份回答里平均，短回答的每个 token 更重。', 'DeepSeek，2024 年'], ['DAPO 等', '整批 token 一起平均，长回答总分量更大。', 'OLMo 3 也这样'], ['按题平均', '先在每道题里平均。', 'MiMo-V2.6']]],
    ['o', '旧样本怎样用', '采样的模型和正在改的模型不是同一个。', [['截断重要性权重', '乘上两边概率之比，再封顶。', 'OLMo 3'], ['扔掉太旧的', '落后太多版本的回答不用。', 'GLM-5'], ['回放', '把以前的好样本存起来再练。', '2026 年多篇']]],
    ['s', '多步怎样分功劳', '几十步只有一个成败，怎样知道哪一步关键。', [['GiGPO', '几次尝试走到同一个状态，就在那里比较各自的下一步。', '2025 年 5 月'], ['带 critic', '让价值网络给每一步估分。', '2026 年又有人用回来']]],
    ['e', '熵怎样管', '别太早只剩一种写法，也别突然胡言乱语。', [['熵奖励', '目标里加一项，鼓励分散。', '多数库默认系数是 0'], ['按熵调边界', '熵低了放宽正优势的范围，熵高了反过来。', 'MiMo-V2.6']]],
  ];
  let cur = 0; const list = h('div', { class: 'seg', role: 'group', 'aria-label': '目标函数里可以改的八处', style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(136px,1fr));gap:4px' }); const out = h('div', { 'aria-live': 'polite', style: 'margin-top:16px' });
  const draw = () => {
    Array.from(list.children).forEach((b, i) => b.setAttribute('aria-pressed', i === cur ? 'true' : 'false')); out.textContent = ''; const k = K[cur];
    out.append(h('h5', { text: k[1] }), h('p', { class: 'say', text: k[2] }));
    k[3].forEach(([n, d, w]) => out.append(h('div', { style: 'padding:11px 0;border-top:1px solid var(--hair);display:grid;grid-template-columns:minmax(92px,128px) minmax(0,1fr);gap:4px 16px;font-size:15px;line-height:1.6' }, h('b', { text: n }), h('span', { text: d }), h('span', {}), h('span', { style: 'color:var(--ink2);font-size:13.5px', text: w }))));
  };
  K.forEach((k, i) => list.append(h('button', { type: 'button', text: k[1], style: 'min-height:44px', on: { click: () => { cur = i; draw(); } } })));
  st.append(list, out); draw();
};

DEMOS['ch38-collapse'] = (st) => {
  const names = ['答对', '格式对', '够短'];
  const PRE = { hand: ['正文手算', [[1, 0, 0], [0, 1, 0], [0, 1, 0], [0, 0, 0]], 2], paper: ['互相抵消', [[1, 0, 0], [1, 0, 0], [0, 1, 0]], 2], tie: ['大家一样', [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], 2], rare: ['一份碰巧', [[1, 0, 0], [1, 0, 0], [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 0, 0]], 3] };
  let R; let nk; let wt = 1; let cur = 'hand';
  const load = (k) => { cur = k; R = PRE[k][1].map((x) => x.slice()); nk = PRE[k][2]; };
  load('hand');
  const table = h('div', {}); const line = say(); const nums = numbers();
  const W = () => [1, wt, wt];
  const calc = () => {
    const col = Array.from({ length: nk }, (_, k) => R.map((x) => x[k])); const w = W();
    const sum = R.map((x) => x.slice(0, nk).reduce((t, v, k) => t + v * w[k], 0));
    const g = R.map(() => 0); col.forEach((c, k) => zs(c).forEach((v, i) => { g[i] += w[k] * v; }));
    return { a: zs(sum), b: centre(sum), c: g, col };
  };
  const uniq = (a) => new Set(a.map((x) => (Math.abs(x) < 5e-7 ? 0 : x).toFixed(5))).size;
  const bar = (v, m, c) => { const p = m < 1e-9 ? 0 : Math.abs(v) / m * 50; return h('span', { style: 'position:relative;display:block;height:14px;background:linear-gradient(var(--line),var(--line)) center/1px 100% no-repeat' }, h('i', { style: `position:absolute;top:2px;bottom:2px;${v >= 0 ? 'left:50%' : 'right:50%'};width:${p.toFixed(1)}%;background:${c};border-radius:2px` })); };
  function draw() {
    const q = calc(); table.textContent = ''; const M = [q.a, q.b, q.c].map((x) => Math.max(...x.map(Math.abs)));
    const gt = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 14px;font-size:13.5px';
    table.append(h('div', { style: gt + ';color:var(--ink2);line-height:1.45;padding:0 0 6px' }, h('span', { text: 'GRPO：先加再归一' }), h('span', { text: '只减平均，不除标准差' }), h('span', { text: 'GDPO：各自归一再加' })));
    R.forEach((x, i) => {
      const chips = h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px' }, h('b', { style: 'font-size:14.5px;min-width:52px', text: `回答 ${i + 1}` }));
      for (let k = 0; k < nk; k += 1) chips.append(h('button', { type: 'button', class: 'btn' + (x[k] ? ' solid' : ''), style: 'min-height:44px', 'aria-pressed': x[k] ? 'true' : 'false', text: names[k] + (x[k] ? ' 1' : ' 0'), on: { click: () => { x[k] = 1 - x[k]; cur = ''; pre.set(''); draw(); } } }));
      const cells = h('div', { style: gt });
      [[q.a, M[0], 'var(--s2)'], [q.b, M[1], 'var(--mid)'], [q.c, M[2], 'var(--s1)']].forEach(([v, m, c]) => cells.append(h('div', {}, bar(v[i], m, c), h('span', { style: 'font-variant-numeric:tabular-nums', text: sgn(v[i]) }))));
      table.append(h('div', { style: 'padding:10px 0;border-top:1px solid var(--hair)' }, chips, cells));
    });
    const combo = new Set(R.map((x) => x.slice(0, nk).join(''))).size;
    nums.show([[String(combo), '种不同的得分组合'], [String(uniq(q.a)), 'GRPO 给出几个不同的优势值'], [String(uniq(q.c)), 'GDPO 给出几个不同的优势值']]);
    const flat = q.col.map((c, k) => (sdOf(c) < 1e-9 ? names[k] : null)).filter(Boolean);
    const mult = q.col.map((c, k) => (sdOf(c) < 1e-9 ? null : `“${names[k]}”乘 ${(W()[k] / sdOf(c)).toFixed(2)}`)).filter(Boolean);
    line.textContent = (flat.length ? `“${flat.join('”“')}”在这一组里大家一样，两种方法都学不到它。` : '') + (mult.length ? `GDPO 在这一组里实际给的分量：${mult.join('，')}。` : '') + (cur === 'paper' ? '两个奖励正好相反，拆开归一再相加，还是全部抵消成 0。' : '');
  }
  const pre = seg('选一组例子', Object.keys(PRE).map((k) => [k, PRE[k][0]]), 'hand', (k) => { load(k); draw(); });
  st.append(ctl(pre), ctl(slider('“格式对”和“够短”的权重', { min: 0, max: 2, step: 0.05, value: 1, fmt: (v) => v.toFixed(2) }, (v) => { wt = v; draw(); }), button('加一份回答', () => { if (R.length < 8) { R.push([0, 0, 0]); cur = ''; pre.set(''); draw(); } }), button('减一份', () => { if (R.length > 2) { R.pop(); cur = ''; pre.set(''); draw(); } })), nums, line, table, prov('按正文公式现算，标准差除以份数。GDPO 省去了最后一步整批归一，它不改变谁和谁相等。三列各按自己的最大值画长短，不要跨列比长度。'));
  draw();
};

DEMOS['ch38-gate'] = (st) => {
  const F = {
    ppo: ['PPO、GRPO 的截断', (r, a) => ((a > 0 && r > 1.2) || (a < 0 && r < 0.8) ? 0 : r)],
    cispo: ['CISPO 封顶', (r) => Math.min(r, 2)],
    mask: ['两边屏蔽', (r) => (r < 0.8 || r > 1.28 ? 0 : r)],
    sapo: ['SAPO 软闸门', (r, a) => { const t = a > 0 ? 1 : 1.05; const z = 1 / (1 + Math.exp(-t * (r - 1))); return 4 * z * (1 - z) * r; }],
  };
  let k = 'ppo'; let a = 1; let r0 = 1.5; const xs = Array.from({ length: 301 }, (_, i) => i / 100); const out = say();
  const f = (r) => F[k][1](r, a);
  const cv = canvas((box, w) => lines(box, w, { h: 260, xs: (x) => x, x: [0, 3], y: [0, 3], xt: [0, 0.5, 1, 1.5, 2, 2.5, 3], xtn: [0, 1, 2, 3], yt: [0, 1, 2, 3], yf: (v) => String(v), yh: (v) => v.toFixed(2), xf: (v) => String(v), xh: (v) => '比值 ' + v.toFixed(2), xl: '新概率除以旧概率', alt: '推力系数随新旧概率比变化的曲线', rules: [{ x: 1 }],
    series: [{ n: '不加限制', c: 'var(--mute)', p: xs.map((x) => [x, x]), dash: '4 4', w: 1.6 }, { n: F[k][0], c: 'var(--s1)', p: xs.map((x) => [x, f(x)]) }], marks: [{ x: r0, y: f(r0), c: 'var(--s2)' }] }));
  const draw = () => {
    const v = f(r0); out.textContent = `比值 ${r0.toFixed(2)}，优势${a > 0 ? '为正' : '为负'}：推力是起点时的 ${v.toFixed(2)} 倍。` + (v === 0 ? '这个 token 这一次完全不参与更新。' : (a < 0 && r0 > 1.28 && k === 'ppo' ? '本该压低却涨了上来，推力还会越变越大，没有上限。' : '')); cv.redraw();
  };
  st.append(ctl(seg('哪一种', Object.keys(F).map((x) => [x, F[x][0]]), k, (v) => { k = v; draw(); })), ctl(seg('这份回答的优势', [[1, '优势为正'], [-1, '优势为负']], a, (v) => { a = v; draw(); }), slider('比值', { min: 0, max: 3, step: 0.05, value: r0, fmt: (v) => v.toFixed(2) }, (v) => { r0 = v; draw(); })), legend([['推力系数', 'var(--s1)'], ['不加限制时', 'var(--mute)', false, true]]), out, cv, prov('按公式算出。边界取值：截断 0.8 至 1.2，屏蔽 0.8 至 1.28，封顶 2，软闸门的温度是 1.0（正）与 1.05（负）。各家论文的取值不同，这里只为看形状。'));
  draw();
};

DEMOS['ch38-ratio'] = (st) => {
  let T = 500; let sd = 0.05; let seed = 1; const N = 60; const nums = numbers(); const out = say(); let D0;
  const gauss = (R) => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
  function sample() {
    const R = rng(1000 + seed); D0 = [];
    for (let i = 0; i < N; i += 1) { let t = 0; let one = 0; for (let j = 0; j < T; j += 1) { const l = sd * gauss(R) - sd * sd / 2; t += l; if (j === 0) one = l; } D0.push([one, t, t / T]); }
  }
  const ROW = [['一个 token 的比值', 0, 'var(--s2)'], ['整份相乘', 1, 'var(--neg)'], ['整份取几何平均', 2, 'var(--s1)']];
  const cv = canvas((box, w) => {
    const H = 236; const m = 14; const L = 4; const X = (v) => m + (clamp(v / Math.LN10, -L, L) + L) / (2 * L) * (w - 2 * m); const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '三种比值在 60 份模拟回答里的分布，横轴是十倍一格' });
    [-4, -2, 0, 2, 4].forEach((e) => { const x = X(e * Math.LN10); g.append(s('line', { class: 'grid', x1: x, x2: x, y1: 8, y2: H - 40 }), s('text', { x, y: H - 22, 'text-anchor': e === -4 ? 'start' : (e === 4 ? 'end' : 'middle'), text: { '-4': '万分之一', '-2': '1/100', 0: '1', 2: '100', 4: '一万' }[e] })); });
    ROW.forEach(([n, k, c], i) => {
      const y = 38 + i * 62; g.append(s('text', { class: 'lab', x: m, y: y - 14, text: n })); const R = rng(7);
      D0.forEach((d) => g.append(s('circle', { cx: X(d[k]), cy: y + 6 + (R() - 0.5) * 16, r: 3.4, fill: c, 'fill-opacity': 0.55 })));
    });
    g.append(s('text', { x: w / 2, y: H - 3, 'text-anchor': 'middle', text: '比值（每两条竖线差 100 倍，超出的点画在边上）' })); box.append(g);
  });
  const spread = (k) => { const a = D0.map((d) => d[k]); return Math.exp(Math.max(...a) - Math.min(...a)); };
  const f = (v) => (v >= 1e4 ? (v >= 1e8 ? '10' + String(Math.round(Math.log10(v))).replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]) : Math.round(v / 1e4) + ' 万') : (v >= 100 ? String(Math.round(v)) : v.toFixed(v < 2 ? 3 : 1))) + ' 倍';
  const draw = () => {
    sample(); nums.show([[f(spread(0)), '单个 token：最大比最小'], [f(spread(1)), '整份相乘：最大比最小'], [f(spread(2)), '几何平均：最大比最小']]);
    const w = D0.map((d) => Math.exp(d[1])); const top = Math.max(...w) / w.reduce((x, y) => x + y, 0);
    out.textContent = `如果直接用“整份相乘”当权重，${N} 份里最重的一份占了 ${pct(top)} 的分量。每份一样重时，它只该占 ${pct(1 / N, 1)}。`; cv.redraw();
  };
  st.append(ctl(slider('每份多少个 token', { min: 1, max: 3.6, step: 0.1, value: Math.log10(T), fmt: (v) => String(Math.round(Math.pow(10, v))) }, (v) => { T = Math.round(Math.pow(10, v)); draw(); }), slider('每个 token 的变化幅度', { min: 0.01, max: 0.2, step: 0.01, value: sd, fmt: (v) => pct(v) }, (v) => { sd = v; draw(); }), button('换一批回答', () => { seed += 1; draw(); })), nums, out, cv, prov('模拟数据。假设每个 token 的 log 比值互相独立、服从正态分布；真实训练里它们并不独立，尾巴也更重。'));
  draw();
};

}
{ /* ch39.js */
/* ch39: four small machines about compute spent at answer time. */
DEMOS['ch39-pick'] = (st) => {
  const NS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64]; const T = 0.9; let ni = 0; let p = 0.3; let c = 0.3; let f = 0.1; const nums = numbers(); const out = say();
  const lf = [0]; for (let i = 1; i <= 64; i += 1) lf[i] = lf[i - 1] + Math.log(i);
  const lp = (v, k) => (k === 0 ? 0 : v <= 0 ? -Infinity : k * Math.log(v));
  const cover = (n) => 1 - (1 - p) ** n;
  const vote = (n) => { // right answer, one shared wrong answer, and wrong answers that are all different
    const q = (1 - p) * c; const r = (1 - p) * (1 - c); let s = 0;
    for (let x = 0; x <= n; x += 1) for (let y = 0; x + y <= n; y += 1) {
      const w = x >= 2 ? (x > y ? 1 : x === y ? 0.5 : 0) : (y <= 1 ? x / n : 0); if (!w) continue;
      const z = n - x - y; s += w * Math.exp(lf[n] - lf[x] - lf[y] - lf[z] + lp(p, x) + lp(q, y) + lp(r, z));
    } return clamp(s, 0, 1);
  };
  const cap = () => (p * T) / (p * T + (1 - p) * f);
  const pick = (n) => { const a = p * T + (1 - p) * f; const no = (1 - a) ** n; return (1 - no) * ((p * T) / a) + no * ((p * (1 - T)) / (1 - a)); };
  const cv = canvas((box, w) => {
    lines(box, w, { h: 270, xs: Math.log2, x: [1, 64], y: [0, 1], xt: [1, 4, 16, 64], yt: [0, 0.5, 1], yf: (v) => pct(v), xf: (v) => String(v), xh: (v) => `${v} 份`, xl: '写几份', alt: '覆盖率、投票、挑选随份数的变化', rules: [{ x: NS[ni] }], 
      series: [{ n: '出现过', c: 'var(--mute)', dash: '6 5', w: 2, p: NS.map((n) => [n, cover(n)]) }, { n: '验证器挑', c: 'var(--s1)', w: 2.8, p: NS.map((n) => [n, pick(n)]) }, { n: '投票', c: 'var(--s2)', w: 2.8, p: NS.map((n) => [n, vote(n)]) }] });
  });
  const draw = () => {
    const n = NS[ni]; const v = vote(n); const q = (1 - p) * c; nums.show([[pct(cover(n)), '对的出现过'], [pct(pick(n)), '验证器挑中对的'], [pct(v), '投票选中对的'], [pct(cap()), '验证器的上限']]);
    out.textContent = (Math.abs(q - p) < 0.005 ? '对的答案和那个共同的错答案一样常见，投票像抛硬币。' : q > p ? `共同的错答案（${pct(q)}）比对的（${pct(p)}）更常见，写得越多，投票越稳地选错。` : `对的答案（${pct(p)}）比共同的错答案（${pct(q)}）更常见，投票随份数变好。`) + (n >= 16 && cover(n) - pick(n) > 0.1 ? ` 挑选离“出现过”还差 ${Math.round(100 * (cover(n) - pick(n)))} 个百分点，再加份数补不上。` : '');
    cv.redraw();
  };
  st.append(ctl(slider('写几份', { min: 0, max: NS.length - 1, step: 1, value: ni, fmt: (i) => `${NS[i]} 份` }, (i) => { ni = i; draw(); }), slider('单份做对的概率', { min: 0.05, max: 0.9, step: 0.05, value: p, fmt: (v) => pct(v) }, (v) => { p = v; draw(); }),
    slider('错答案有多集中', { min: 0, max: 1, step: 0.05, value: c, fmt: (v) => pct(v) }, (v) => { c = v; draw(); }), slider('验证器误报率', { min: 0, max: 0.5, step: 0.02, value: f, fmt: (v) => pct(v) }, (v) => { f = v; draw(); })),
  legend([['对的出现过', 'var(--mute)', false, true], ['验证器挑', 'var(--s1)'], ['投票', 'var(--s2)']]), nums, cv, out, prov('按公式精确计算，假设每份独立。验证器放行对答案的概率固定为 90%。不集中的错答案假设各不相同。'));
  draw();
};

DEMOS['ch39-alloc'] = (st) => {
  const P = [0.5, 0.2, 0.05, 0.001]; const NAME = ['容易', '中等', '难', '极难']; const TOT = 12; let k = [3, 3, 3, 3]; const box = h('div', { class: 'bars' }); const nums = numbers(); const out = say();
  const cov = (i, n) => 1 - (1 - P[i]) ** n; const sum = (a) => a.reduce((t, n, i) => t + cov(i, n), 0); const used = () => k.reduce((a, b) => a + b, 0);
  const best = [0, 0, 0, 0]; for (let j = 0; j < TOT; j += 1) { let bi = 0; P.forEach((p, i) => { if (p * (1 - p) ** best[i] > P[bi] * (1 - P[bi]) ** best[bi]) bi = i; }); best[bi] += 1; }
  const rows = P.map((p, i) => {
    const bar = h('i', { style: 'background:var(--s1)' }); const val = h('span', { class: 'bv' }); const minus = button('−', () => { if (k[i] > 0) { k[i] -= 1; draw(); } }); const plus = button('+', () => { if (used() < TOT) { k[i] += 1; draw(); } });
    minus.setAttribute('aria-label', `${NAME[i]}题减一份`); plus.setAttribute('aria-label', `${NAME[i]}题加一份`); const n = h('b', { style: 'display:inline-block;min-width:2.2em;text-align:center' });
    const row = h('div', { style: 'margin:.7em 0' }, h('div', { style: 'display:flex;align-items:center;gap:.5em;margin-bottom:.35em' }, h('span', { style: 'flex:1', text: `${NAME[i]}：单份 ${p < 0.01 ? '0.1%' : pct(p)}` }), minus, n, plus), h('div', { class: 'brow', style: 'grid-template-columns:1fr 4.2em' }, h('span', { class: 'bt' }, bar), val));
    box.append(row); return { bar, val, n, minus, plus };
  });
  const draw = () => {
    const left = TOT - used(); rows.forEach((r, i) => { const v = cov(i, k[i]); r.n.textContent = k[i]; r.bar.style.width = `${(100 * v).toFixed(1)}%`; r.val.textContent = pct(v, v < 0.1 && v > 0 ? 1 : 0); r.minus.disabled = k[i] === 0; r.plus.disabled = left === 0; });
    nums.show([[String(left), '还没分的份数'], [sum(k).toFixed(2), '预期做对几道'], [sum(best).toFixed(2), '最优分法能到']]);
    let bi = 0; P.forEach((p, i) => { if (p * (1 - p) ** k[i] > P[bi] * (1 - P[bi]) ** k[bi]) bi = i; });
    out.textContent = left > 0 ? `下一份给“${NAME[bi]}”最划算，预期多做对 ${(P[bi] * (1 - P[bi]) ** k[bi]).toFixed(3)} 道。` : (sum(best) - sum(k) < 0.0005 ? '这就是最优分法。极难的题一份都没拿到。' : `分完了，离最优还差 ${(sum(best) - sum(k)).toFixed(2)} 道。先从收益小的题上拿回一份试试。`);
  };
  st.append(ctl(button('平均分', () => { k = [3, 3, 3, 3]; draw(); }), button('全部收回', () => { k = [0, 0, 0, 0]; draw(); }), button('看最优分法', () => { k = best.slice(); draw(); })), nums, box, out, prov('长条是这道题至少做对一份的概率，假设有完美的验证器。四个概率是编的。'));
  draw();
};

DEMOS['ch39-inverse'] = (st) => {
  const M = ['Sonnet 3.7', 'Sonnet 4', 'Opus 4', 'o3-mini', 'o4-mini', 'o3', 'Qwen3-32B', 'QwQ-32B', 'R1']; const K = ['数字干扰', '代码干扰', '猜成绩', '猜成绩加例子', '逻辑谜题'];
  const D = { set: ['dddfufuuf', 'ddduuunff', 'dnddnnund', 'fffdfffff', 'uuuunnnnn'], free: ['dddfdfddd', 'nddfffnfn', 'dnndffnnn', 'fffdfffff', 'ddddddddd'] };
  const S = { d: ['↓', '变差', 'var(--neg)'], u: ['↑', '变好', 'var(--s1)'], f: ['·', '基本不变', 'var(--ink2)'], n: ['～', '忽上忽下', 'var(--ink2)'] }; let mode = 'set'; const nums = numbers(); const out = say();
  const grid = h('div', { role: 'table', 'aria-label': '九个模型在五种题上的走势', style: 'display:grid;grid-template-columns:minmax(5.4em,1.3fr) repeat(5,minmax(0,1fr));gap:4px;margin:1em 0;font-size:14px;line-height:1.3' });
  const cells = []; grid.append(h('span')); K.forEach((t) => grid.append(h('span', { style: 'text-align:center;color:var(--ink2);align-self:end;padding-bottom:4px', text: t })));
  M.forEach((m, j) => { grid.append(h('span', { style: 'align-self:center', text: m })); K.forEach((_, i) => { const c = h('span', { style: 'display:flex;align-items:center;justify-content:center;height:34px;border-radius:7px;font-size:18px;font-weight:600' }); cells.push([c, i, j]); grid.append(c); }); });
  const draw = () => {
    const n = { d: 0, u: 0, f: 0, n: 0 }; cells.forEach(([c, i, j]) => { const v = D[mode][i][j]; n[v] += 1; const [t, name, col] = S[v]; c.textContent = t; c.setAttribute('aria-label', name); c.style.color = col; c.style.background = v === 'd' || v === 'u' ? `color-mix(in oklab, ${col} 18%, var(--bg))` : 'var(--tint)'; });
    nums.show([[String(n.d), '格变差'], [String(n.u), '格变好'], [String(n.f + n.n), '格不变或看不清']]);
    out.textContent = mode === 'set' ? '规定预算：变差和变好各占 11 格。逻辑谜题这一列没有变差的，有四个模型还变好了。' : '自然长短：变差的多了将近一倍，变好的一格也没有。逻辑谜题整列变差，同样的题在规定预算下并不这样。';
  };
  st.append(ctl(seg('怎样比长短', [['set', '规定预算'], ['free', '自然长短']], mode, (v) => { mode = v; draw(); })), legend([['↓ 变差', 'var(--neg)', true], ['↑ 变好', 'var(--s1)', true], ['· 不变　～ 忽上忽下', 'var(--mute)', true]]), nums, grid, out, prov('数据来自 2507.14417 的表 1。变差和变好要求变化超过 2 个百分点（猜成绩用误差 0.05），且置信区间不重叠。'));
  draw();
};

DEMOS['ch39-budget'] = (st) => {
  const D = {
    qwen: { b: [2, 4, 8, 16, 32, 64], s: [['底座', 'var(--mute)', [0, 1.11, 7.78, 38.89, 65.56, 78.33], [2, 3.99, 7.82, 14.17, 21.77, 27.32]], ['训练封顶 4k', 'var(--s2)', [17.22, 35.93, 44.26, 47.59, 48.15, 48.15], [1.9, 3.15, 4.37, 4.93, 4.97, 4.97]], ['训练封顶 8k', 'var(--s1)', [1.3, 24.26, 50.19, 53.7, 53.7, 53.7], [2, 3.73, 5.61, 5.96, 6.04, 6.22]]] },
    gemma: { b: [0.5, 1, 2, 4, 8, 16], s: [['底座', 'var(--mute)', [0, 0, 1.11, 16.11, 37.22, 41.11], [0.51, 1, 2, 3.84, 6.27, 6.85]], ['训练封顶 1k', 'var(--s2)', [2.41, 10.93, 15.74, 16.3, 16.3, 16.3], [0.5, 0.85, 1.04, 1.05, 1.05, 1.05]], ['训练封顶 2k', 'var(--s1)', [0, 3.33, 15.93, 20.37, 20.56, 20.56], [0.51, 0.99, 1.64, 1.89, 1.9, 1.9]]] },
    nemo: { b: [0.5, 1, 2, 4, 8, 16], s: [['底座', 'var(--mute)', [0.56, 3.33, 23.33, 40, 52.22, 59.44], [0.51, 0.99, 1.84, 3.09, 4.69, 6.11]], ['训练封顶 1k', 'var(--s2)', [8.15, 26.67, 33.33, 34.07, 34.07, 34.07], [0.49, 0.81, 0.99, 1.01, 1.01, 1.01]], ['训练封顶 2k', 'var(--s1)', [2.22, 15.93, 35.93, 45, 46.3, 46.3], [0.51, 0.95, 1.53, 1.87, 1.94, 1.97]]] },
  };
  let m = 'qwen'; let i = 1; const nums = numbers(); const out = say(); const box = h('div', { class: 'bars' }); const leg = h('div'); const kf = (v) => (v < 1 ? '512' : `${v}k`);
  const cv = canvas((bx, w) => {
    const d = D[m]; const top = m === 'gemma' ? 50 : m === 'nemo' ? 70 : 80;
    lines(bx, w, { h: 260, xs: Math.log2, x: [d.b[0], d.b[5]], y: [0, top], xt: d.b, yt: [0, top / 2, top], yf: (v) => `${Math.round(v)}%`, xf: kf, xh: (v) => `预算 ${kf(v)}`, xl: '作答时的词元预算', alt: '三个版本的正确率随预算变化', rules: [{ x: d.b[i] }], series: d.s.map(([n, c, a], j) => ({ n: n.replace('训练', ''), c, dots: true, dash: j === 0 ? '6 5' : null, w: 2.6, p: a.map((y, q) => [d.b[q], y]) })) });
  });
  const draw = () => {
    const d = D[m]; const a = d.s.map((x) => x[2][i]); const w = a.indexOf(Math.max(...a)); leg.textContent = ''; leg.append(legend(d.s.map(([n, c], j) => [n, c, false, j === 0]))); box.textContent = '';
    d.s.forEach(([n, c, , L]) => box.append(h('div', { class: 'brow' }, h('span', { class: 'bn' }, n), h('span', { class: 'bt' }, h('i', { style: `width:${Math.min(100, (100 * L[i]) / d.b[i]).toFixed(1)}%;background:${c}` })), h('span', { class: 'bv', text: `${L[i].toFixed(1)}k` }))));
    nums.show(d.s.map(([n, , y]) => [`${y[i].toFixed(1)}%`, n])); const used = d.s[2][3][i] / d.b[i];
    out.textContent = `预算 ${kf(d.b[i])}：最准的是“${d.s[w][0]}”。` + (w > 0 ? '底座还没写完就被截断，封顶训练过的已经交卷。' : `封顶训练的版本只用掉预算的 ${pct(used)}，多给的空间它不用。`); cv.redraw();
  };
  const sl = slider('作答时的预算', { min: 0, max: 5, step: 1, value: i, fmt: (v) => kf(D[m].b[v]) }, (v) => { i = v; draw(); });
  st.append(ctl(seg('模型', [['qwen', 'Qwen3.5-4B'], ['gemma', 'Gemma4-E2B'], ['nemo', 'Nemotron-3-Nano']], m, (v) => { m = v; sl.set(i); draw(); }), sl), leg, nums, cv, h('p', { class: 'say', style: 'color:var(--ink2)', text: '平均写了多长，占预算的多少：' }), box, out,
    prov('数据来自 2611.26172 的表 8，AIME 2024 与 2025。封顶训练的数字是 3 个训练种子的平均，底座是一次评测。'));
  draw();
};

}
{ /* ch40.js */
/* shared for ch40 */
const ch40phi = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
const ch40gauss = (R) => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(2 * Math.PI * R());

/* filterable atlas. [name, year, group, judge, human, score text, state, human?1:0] ; state: full = 90+ or officially retired, open = below 85, old = no recent score */
DEMOS['ch40-atlas'] = (st) => {
  const D = [
    ['MMLU', 2020, 'know', '对答案', '没有统一的成绩', '已普遍超过 90%', 'full'],
    ['GPQA Diamond', 2023, 'know', '对答案', '有，另招的博士 69.7%', '96.0%（自报）', 'full'],
    ['HLE', 2025, 'know', '对答案', '没有统一的成绩', '74.2%（带工具，自报）', 'open'],
    ['MathArena 证明题', 2026, 'know', '人和模型评委', '有，真实参赛者的成绩', '98.2%', 'full'],
    ['LiveMathematicianBench', 2026, 'know', '对答案', '没有', '43.5%', 'open'],
    ['ARC-AGI-3', 2026, 'know', '查最后状态', '有，约 500 名普通人', '62.7%（标准外壳）', 'open'],
    ['SWE-bench Verified', 2024, 'agent', '跑测试', '没有', '80.9%，已停用', 'full'],
    ['SWE-Bench Pro', 2025, 'agent', '跑测试', '没有', '80.3%，推荐已撤回', 'full'],
    ['Terminal-Bench 2.0', 2026, 'agent', '跑测试', '没有，只有估计的耗时', '63%（论文）', 'open'],
    ['OSWorld 2.0', 2026, 'agent', '查最后状态', '只有耗时：中位 1.6 小时', '20.6%（整题全对）', 'open'],
    ["Agents' Last Exam", 2026, 'agent', '查最后状态', '专家自己做成过', '77.4%（1.1 版，自报）', 'open'],
    ['BrowseComp', 2025, 'agent', '对答案', '有，出题人两小时内 29.2%', '91.5%（自报）', 'full'],
    ['ResearchRubrics', 2026, 'agent', '照细则打分', '没有', '67.7%', 'open'],
    ['NoLiMa', 2025, 'lang', '对答案', '没有', '没有持续更新', 'old'],
    ['BEAM', 2026, 'lang', '照细则打分', '人核过题，没有成绩', '没有持续更新', 'old'],
    ['HorizonBench', 2026, 'lang', '对答案', '有，56% 到 64%', '52.8%', 'open'],
    ['BabelArena', 2026, 'lang', '查最后状态', '没有', '低资源语言最好 44.8%', 'open'],
    ['WorldBench', 2026, 'lang', '查最后状态', '没有', '49.2%', 'open'],
    ['LitBench', 2025, 'write', '和人的选择比', '人的选择就是答案', '78%（专门训练的小模型）', 'open'],
    ['SimpleQA Verified', 2025, 'write', '对答案', '没有', '约 75%，上限约 90%', 'open'],
    ['HealthBench', 2025, 'write', '照细则打分', '有，医生写的回答', '63.4%（专业版，自报）', 'open'],
    ['IFEval', 2023, 'write', '程序检查', '没有', '没有持续更新', 'old'],
    ['SEQUOR', 2026, 'write', '照细则打分', '没有', '难的设置里不到 60%', 'open'],
    ['ELEPHANT', 2025, 'social', '和人的比例比', '有，网友的回答', '两面都说没错，平均 48%', 'open'],
    ['EUDAIMONIA', 2026, 'social', '照细则打分', '只有标注一致率', '最好的仍有 13.8% 越界', 'open'],
    ['Kolab', 2026, 'social', '和人的选择比', '人的行为就是答案', 'F1 约 0.5', 'open'],
    ['GDPval', 2025, 'work', '同行两两比较', '有，同行专家的成品', '47.6%（论文）', 'open'],
    ['Remote Labor Index', 2025, 'work', '同行判断收不收货', '有，成交过的成品', '52.9%', 'open'],
    ['JobBench', 2026, 'work', '照细则打分', '没有', '45.9%', 'open'],
    ['PaperBench', 2025, 'work', '照细则打分', '有，博士生 41.4%（子集）', '21.0%（论文）', 'open'],
    ['ReproBoundary', 2026, 'work', '重算结果', '没有', '53.2%', 'open'],
  ];
  const G = [['all', '全部'], ['know', '知识与推理'], ['agent', '代码与智能体'], ['lang', '长文与多语言'], ['write', '写作、事实、指令'], ['social', '社会行为与协作'], ['work', '工作与科研']];
  const S = { full: ['到顶或停用', 'var(--ink2)'], open: ['还分得开', 'var(--s1)'], old: ['没有近期分数', 'var(--line)'] };
  let g = 'all'; let f = 'all'; const box = h('div', { style: 'max-height:460px;overflow:auto;-webkit-overflow-scrolling:touch;border-top:1px solid var(--line);border-bottom:1px solid var(--line);margin:0 0 12px', tabindex: '0', role: 'region', 'aria-label': '榜单列表' }); const line = say();
  const draw = () => {
    const v = D.filter((d) => (g === 'all' || d[2] === g) && (f === 'all' || (f === 'open' ? d[6] === 'open' : !/^没有|^只有/.test(d[4]))));
    box.textContent = ''; box.scrollTop = 0;
    v.forEach((d) => box.append(h('div', { style: 'padding:11px 4px;border-bottom:1px solid var(--line);font-size:15px;line-height:1.55' },
      h('div', { style: 'display:flex;flex-wrap:wrap;gap:2px 12px;align-items:baseline' }, h('b', { text: d[0] }), h('span', { style: 'color:var(--ink2);font-size:13.5px', text: String(d[1]) }), h('span', { style: 'font-size:13.5px;display:inline-flex;align-items:center;gap:6px' }, h('i', { style: `width:9px;height:9px;border-radius:50%;background:${S[d[6]][1]}` }), h('span', { text: S[d[6]][0] }))),
      h('div', { text: `判分：${d[3]}。人类基线：${d[4]}。` }), h('div', { style: 'color:var(--ink2)', text: `查到的分数：${d[5]}` }))));
    if (!v.length) box.append(h('p', { text: '这一格里没有符合条件的榜。空格本身就是线索。', style: 'padding:12px 4px;margin:0' }));
    const op = v.filter((d) => d[6] === 'open').length; const hu = v.filter((d) => !/^没有|^只有/.test(d[4])).length;
    line.textContent = `列出 ${v.length} 个，其中 ${op} 个还分得开，${hu} 个有人的成绩或成品可比。`;
  };
  st.append(ctl(seg('量什么', G, g, (v) => { g = v; draw(); })), ctl(seg('只看', [['all', '都看'], ['open', '还分得开的'], ['human', '有人类基线的']], f, (v) => { f = v; draw(); })), line, box,
    prov('本章正文表格里的 31 个榜，来源见各行引用，2026-12-25 查看。“到顶或停用”指最好成绩在 90% 以上，或推荐它的机构已经撤回；其余有近期分数的算“还分得开”。分数的口径各不相同，不能互相比较。'));
  draw();
};

/* released month 0 -> score, real points from papers, release pages, reviews */
DEMOS['ch40-saturate'] = (st) => {
  const L = [
    ['MMLU', 'var(--s1)', [[0, 43.9], [30, 86.4], [52, 90]], '2020-09 发布'],
    ['GPQA Diamond', 'var(--s2)', [[0, 31], [13, 87.7], [32, 94.6], [34, 96], [37, 97]], '2023-11 发布'],
    ['SWE-bench Verified', 'var(--s3)', [[0, 33.2], [12, 74.9], [18, 80.9]], '2024-08 发布'],
    ['SWE-Bench Pro', 'var(--ink)', [[0, 23.3], [8, 80.3]], '2025-09 发布'],
    ['BrowseComp', 'var(--ink2)', [[0, 51.5], [15, 90.4], [17, 91.5]], '2025-04 发布'],
    ['Remote Labor Index', 'var(--link)', [[0, 2.5], [14, 52.9]], '2025-10 发布'],
  ];
  let on = 'all'; const line = say(); const leg = h('div', {});
  const pick = () => L.filter(([n]) => on === 'all' || (on === 'swe' ? /^SWE/.test(n) : (on === 'know' ? /MMLU|GPQA/.test(n) : /Browse|Remote/.test(n))));
  const cv = canvas((box, w) => { const v = pick(); const mx = on === 'all' || on === 'know' ? 54 : 24; lines(box, w, { h: 300, xs: (x) => x, x: [0, mx], y: [0, 100], xt: mx === 54 ? [0, 12, 24, 36, 48] : [0, 6, 12, 18, 24], yt: [0, 25, 50, 75, 100], xf: (x) => String(x), yf: (y) => y + '%', xh: (x) => `发布后 ${x} 个月`, xl: '发布后的月数', alt: '几个榜的最好成绩随发布后月数的变化', series: v.map(([n, c, p]) => ({ n, c, p, dots: true })) }); });
  const at80 = (p) => { for (let i = 1; i < p.length; i += 1) if (p[i][1] >= 80 && p[i - 1][1] < 80) return p[i - 1][0] + (80 - p[i - 1][1]) / (p[i][1] - p[i - 1][1]) * (p[i][0] - p[i - 1][0]); return null; };
  const draw = () => { const v = pick(); leg.textContent = ''; leg.append(legend(v.map(([n, c, , d]) => [`${n}（${d}）`, c]))); cv.redraw(); line.textContent = '连成直线来估，走到 80% 用的时间：' + v.map(([n, , p]) => { const a = at80(p); return `${n} ${a === null ? '还没到' : '约 ' + Math.round(a) + ' 个月'}`; }).join('；') + '。'; };
  st.append(ctl(seg('看哪几条', [['all', '全部'], ['know', '知识'], ['swe', '写代码'], ['work', '检索与零工']], on, (v) => { on = v; draw(); })), leg, cv, line,
    prov('真实数字，取自各论文、OpenAI 的两篇审查、各家发布页、Epoch AI 的审查和 Scale AI 的榜单（2026-12-25 查看）。点和点之间用直线相连，中间的走势没有数据。MMLU 最后一点只知道“超过 90%”，画在 90%。各点的模型、外壳和测的人都不同，后期多为厂商自报。'));
  draw();
};

/* wrong keys + leaked answers */
DEMOS['ch40-errors'] = (st) => {
  const a0 = 0.8; const b0 = 0.77; const ka = 0.05; let e = 0; let k = 0.4; let n = 500; const nums = numbers(); const line = say();
  const A = (x) => a0 * (1 - x) + ka * x; const B = (x) => b0 * (1 - x) + k * x; const X = Array.from({ length: 51 }, (_, i) => i / 100);
  const cv = canvas((box, w) => lines(box, w, { h: 270, xs: (x) => x, x: [0, 0.5], y: [0.3, 0.9], xt: [0, 0.1, 0.2, 0.3, 0.4, 0.5], xtn: [0, 0.25, 0.5], yt: [0.3, 0.5, 0.7, 0.9], xf: (v) => pct(v), yf: (v) => pct(v), yh: (v) => pct(v, 1), xh: (v) => `错题 ${pct(v)}`, xl: '标准答案有错的题占多少', alt: '两个模型的得分随错题比例下降，可能相交', rules: [{ x: e }], series: [{ n: '甲（真实 80%）', c: 'var(--s1)', p: X.map((x) => [x, A(x)]) }, { n: '乙（真实 77%）', c: 'var(--s2)', p: X.map((x) => [x, B(x)]) }] }));
  const draw = () => {
    const pa = A(e); const pb = B(e); const se = Math.sqrt((pa * (1 - pa) + pb * (1 - pb)) / n); const cross = 0.03 / (0.03 + k - ka);
    nums.show([[pct(pa, 1), '甲的得分'], [pct(pb, 1), '乙的得分'], [pct(ch40phi((pa - pb) / se)), '甲排在乙前面的机会']]);
    line.textContent = (k <= ka + 1e-9 ? '乙没有背过错答案：两条线一起往下压，永远不相交。' : `两条线在错题约 ${pct(cross, 1)} 处相交。`) + (Math.abs(pa - pb) < 0.0005 ? '现在几乎打平。' : (pa > pb ? '现在更强的甲仍在前面。' : '现在更弱的乙排到了前面。')); cv.redraw();
  };
  st.append(ctl(slider('错题比例', { min: 0, max: 0.5, step: 0.01, value: 0, fmt: (v) => pct(v) }, (v) => { e = v; draw(); }), slider('乙在错题上照着错答案答', { min: 0.05, max: 1, step: 0.05, value: k, fmt: (v) => pct(v) }, (v) => { k = v; draw(); }), slider('题数', { min: 50, max: 3000, step: 50, value: n }, (v) => { n = v; draw(); })), legend([['甲：真会 80%', 'var(--s1)'], ['乙：真会 77%', 'var(--s2)']]), cv, nums, line, prov('按公式计算，两个模型都是虚构的。甲在错题上碰巧答成错答案的比例固定为 5%。“机会”用正态近似，把两个模型的误差当作互相独立。'));
  draw();
};

/* how much of a correlation is just era */
DEMOS['ch40-factor'] = (st) => {
  let yr = 3; let own = 0.7; const N = 120; const R = rng(40); const P = Array.from({ length: N }, () => [R(), ch40gauss(R), ch40gauss(R), ch40gauss(R)]); const nums = numbers(); const line = say(); const c3 = ['var(--s1)', 'var(--s3)', 'var(--s2)'];
  const cv = canvas((box, w) => {
    const H = Math.min(340, w * 0.8); const m = 34; const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '每个点是一个模型，横轴是榜甲的分，纵轴是榜乙的分' });
    const Q = P.map(([t, a, b, c]) => { const q = yr * t + 0.5 * a; return [q + own * b, q + own * c, t]; }); const lo = -4; const hi = 8; const X = (v) => m + (clamp(v, lo, hi) - lo) / (hi - lo) * (w - m - 10); const Y = (v) => H - m - (clamp(v, lo, hi) - lo) / (hi - lo) * (H - m - 10);
    g.append(s('line', { class: 'axis', x1: m, x2: w - 10, y1: H - m, y2: H - m }), s('line', { class: 'axis', x1: m, x2: m, y1: 10, y2: H - m }), s('text', { x: w / 2, y: H - 10, 'text-anchor': 'middle', text: '榜甲的分（越右越高）' }), s('text', { x: 16, y: H / 2, 'text-anchor': 'middle', transform: `rotate(-90 16 ${H / 2})`, text: '榜乙的分' }));
    Q.forEach(([x, y, t]) => g.append(s('circle', { cx: X(x), cy: Y(y), r: 4.2, fill: c3[Math.min(2, Math.floor(t * 3))], 'fill-opacity': 0.75 }))); box.append(g);
  });
  const draw = () => { const V = 0.25 + yr * yr / 12; const U = own * own; const r = V / (V + U); const r0 = 0.25 / (0.25 + U); nums.show([[r.toFixed(2), '把所有年代混在一起的相关'], [r0.toFixed(2), '只看同一时期模型的相关'], [(r - r0).toFixed(2), '年代带来的部分']]); line.textContent = yr === 0 ? '所有模型来自同一时期，两个相关一样。' : (own === 0 ? '没有偏科时，两个榜量的完全是同一件事。' : '混在一起时，点沿着年代排成一条斜带。只看同一种颜色，斜带就散开了。'); cv.redraw(); };
  st.append(ctl(slider('跨几年', { min: 0, max: 5, step: 0.5, value: yr, fmt: (v) => v + ' 年' }, (v) => { yr = v; draw(); }), slider('偏科有多大', { min: 0, max: 1.5, step: 0.1, value: own, fmt: (v) => v.toFixed(1) }, (v) => { own = v; draw(); })), legend([['早期的模型', c3[0]], ['中期', c3[1]], ['近期', c3[2]]]), cv, nums, line, prov('模拟数据，120 个虚构模型。三个数按正文的公式计算，总能力每年涨 1，同一时期内的标准差为 0.5。'));
  draw();
};

}
{ /* ch41.js */
/* ch41: how to build a benchmark. Curves come from the formulas in the text; dots of real benchmarks use their published sizes. */
const ch41Tall = (st) => st.querySelectorAll('.btn, .seg button').forEach((x) => { x.style.minHeight = '44px'; });

DEMOS['ch41-filter'] = (st) => {
  const N = 1000; const ERR = 50; let s0 = 0; let check = false; const nums = numbers(); const out = say(); 
  const calc = () => { const bad = check ? ERR * 0.3 : ERR; const good = (N - ERR) * (1 - s0); return { good, bad, share: bad / (good + bad) }; };
  const cv = canvas((bx, w) => {
    const { good, bad } = calc(); const g = Math.round(good / 10); const b = Math.max(1, Math.round(bad / 10)); const total = 100; const cols = w < 430 ? 20 : 25; const cell = w / cols; const rows = Math.ceil(total / cols); const H = rows * cell + 6;
    const svg = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '一百个点代表一千道题，深色是答案有错的题，空位是被筛掉的题' });
    for (let i = 0; i < total; i += 1) {
      const isBad = i < 5; const kept = isBad ? i < b : i < 5 + g; const x = (i % cols + 0.5) * cell; const y = (Math.floor(i / cols) + 0.5) * cell + 3; const r = Math.min(9, cell * 0.34);
      svg.append(s('circle', { cx: x, cy: y, r, fill: kept ? (isBad ? 'var(--s2)' : 'var(--s1)') : 'none', 'fill-opacity': kept && !isBad ? 0.45 : 1, stroke: kept ? 'none' : 'var(--line)', 'stroke-width': 1.3 }));
    }
    bx.append(svg);
  });
  const draw = () => {
    const { good, bad, share } = calc(); nums.show([[String(Math.round(good + bad)), '留下的题'], [String(Math.round(bad)), '其中答案有错'], [pct(share), '错题占留下的']]);
    out.textContent = s0 === 0 ? '还没有筛。1,000 道题里有 50 道答案是错的，占 5%。' : `筛掉模型答对的 ${Math.round((N - ERR) * s0)} 道好题以后，错题从 5% 变成 ${pct(share)}${check ? '。这是请人复查、改好或删掉七成错题以后的数' : ''}。`; cv.redraw();
  };
  st.append(ctl(slider('模型在好题上的正确率', { min: 0, max: 0.95, step: 0.05, value: s0, fmt: (v) => pct(v) }, (v) => { s0 = v; draw(); }), seg('筛后', [[false, '直接发布'], [true, '筛后请人复查']], check, (v) => { check = v; draw(); })), legend([['好题', 'var(--s1)', true], ['答案有错的题', 'var(--s2)', true]]), cv, nums, out, prov('按公式推算，虚构的题库。一个点代表 10 道题，空圈是被筛掉或删去的。假定坏题上模型从不“答对”，复查能抓出七成坏题。'));
  draw(); ch41Tall(st);
};

DEMOS['ch41-irt'] = (st) => {
  const P = (t, a, b) => 1 / (1 + Math.exp(-a * (t - b))); const M = [0, 1]; let a = 1.5; let b = 0.5; const nums = numbers(); const out = say(); const neg = (v, d) => v.toFixed(d).replace('-', '−');
  const xs = Array.from({ length: 81 }, (_, i) => -4 + i * 0.1);
  const cv = canvas((bx, w) => lines(bx, w, { h: 280, xs: (v) => v, x: [-4, 4], y: [0, 1], xt: [-4, -2, 0, 2, 4], yt: [0, 0.25, 0.5, 0.75, 1], yf: (v) => pct(v), xf: (v) => neg(v, 0), xh: (v) => '能力 ' + neg(v, 1), xl: '模型的能力 θ', alt: '答对机会随能力变化的曲线', rules: M.map((x) => ({ x })),
    series: [{ n: '答对的机会', c: 'var(--s1)', w: 2.8, p: xs.map((x) => [x, P(x, a, b)]) }, { n: '信息量', c: 'var(--s3)', dash: '6 5', w: 2, p: xs.map((x) => [x, a * a * P(x, a, b) * (1 - P(x, a, b))]) }],
    marks: M.map((x) => ({ x, y: P(x, a, b), c: 'var(--s2)' })) }));
  const draw = () => {
    const p0 = P(0, a, b); const p1 = P(1, a, b); const gap = p1 - p0; const mid = a * a * P(0.5, a, b) * (1 - P(0.5, a, b)); nums.show([[pct(p0), '弱模型答对'], [pct(p1), '强模型答对'], [neg(100 * gap, 0) + ' 点', '两者之差'], [mid.toFixed(2), '在两者中间的信息量']]);
    out.textContent = gap < -0.005 ? '越强的模型越容易“错”。先去核对参考答案。' : (Math.abs(gap) < 0.05 ? (p1 < 0.2 ? '两个模型都做不出，这道题对它们不提供名次信息。' : (p0 > 0.8 ? '两个模型都做得出，这道题也分不开它们。' : '两个模型的机会几乎一样，做这道题像掷硬币。')) : `这样的题大约要 ${Math.max(1, Math.ceil(7.84 / mid))} 道，才能有八成把握把前后相差 1 的能力分清（只算一个模型的误差，另一个当作已知）。`); cv.redraw();
  };
  const sa = slider('区分度 a', { min: -1.5, max: 2, step: 0.1, value: a, fmt: (v) => neg(v, 1) }, (v) => { a = v; draw(); }); const sb = slider('难度 b', { min: -4, max: 4, step: 0.1, value: b, fmt: (v) => neg(v, 1) }, (v) => { b = v; draw(); });
  const set = (x, y) => () => { a = x; b = y; sa.set(x); sb.set(y); draw(); };
  st.append(ctl(button('好题', set(1.5, 0.5)), button('太难', set(1.5, 3.5)), button('谁都像掷硬币', set(0.1, 0.5)), button('答案标错', set(-1, 0.5))), ctl(sa, sb), legend([['答对的机会', 'var(--s1)'], ['信息量', 'var(--s3)', false, true], ['两个模型', 'var(--s2)', true]]), cv, nums, out, prov('按公式算的曲线，两个模型的能力是虚构的。'));
  draw(); ch41Tall(st);
};

DEMOS['ch41-power'] = (st) => {
  const REAL = [[60, '本章示范'], [89, 'Terminal-Bench 2.0'], [115, 'τ-bench 零售'], [220, 'GDPval 公开部分'], [349, 'LiveCodeBench'], [731, 'SWE-bench Pro 公开'], [2500, 'HLE']];
  let d = 0.2; let m = 1; let i = 0; const RHO = 0.5; const nums = numbers(); const out = say(); const eff = (n) => n / (1 + (m - 1) * RHO); const mde = (n) => Math.min(1, 2.8 * Math.sqrt(d / eff(n)));
  const xs = Array.from({ length: 61 }, (_, k) => Math.round(30 * Math.pow(100, k / 60)));
  const cv = canvas((bx, w) => { const c = lines(bx, w, { h: 290, xs: Math.log, x: [30, 3000], y: [0, 40], xt: [30, 100, 300, 1000, 3000], yt: [0, 10, 20, 30, 40], yf: (v) => v.toFixed(0), yh: (v) => v.toFixed(1) + ' 个百分点', xf: (v) => v.toLocaleString('en-US'), xh: (v) => v + ' 题', xl: '题数（对数刻度）', alt: '题数越多，能看出的最小差距越小',
    series: [{ n: '能看出的差距', c: 'var(--s1)', w: 2.8, p: xs.map((n) => [n, Math.min(40, 100 * mde(n))]) }], marks: REAL.map(([n], k) => ({ x: n, y: Math.min(40, 100 * mde(n)), c: k === i ? 'var(--s2)' : 'var(--s1)' })) }); return c; });
  const pick = h('div', { class: 'ctl' });
  const sel = h('select', { 'aria-label': '看哪个基准的题数', style: 'min-height:44px;font-size:16px;max-width:100%;padding:0 10px;border-radius:10px;background:var(--tint);color:var(--ink);border:1px solid var(--line)', on: { change: (e) => { i = +e.target.value; draw(); } } }, ...REAL.map(([n, t], k) => h('option', { value: k, text: `${t}（${n} 题）` })));
  const draw = () => {
    const [n, t] = REAL[i]; const v = 100 * mde(n); nums.show([[String(n), t], [String(Math.round(eff(n))), '相当于多少道独立的题'], [v.toFixed(1), '能看出的最小差距（百分点）']]);
    out.textContent = v > 15 ? '只能分清差得很远的系统。榜上相邻的名次不要当真。' : (v > 6 ? '能看出明显的进步，看不出小改进。' : '能看出几个百分点的差距。再小的差别，还要更多题。'); cv.redraw();
  };
  pick.append(sel);
  st.append(pick, ctl(slider('一对一错的题占多少', { min: 0.05, max: 0.5, step: 0.05, value: d, fmt: (v) => pct(v) }, (v) => { d = v; draw(); }), slider('每个场景出几道题', { min: 1, max: 6, step: 1, value: m, fmt: (v) => v + ' 道' }, (v) => { m = v; draw(); })), cv, nums, out, prov('按正文的公式算，两个系统做同一套题，八成把握。同一场景的题之间相关设为 0.5，是假定值。圆点是真实基准的题数，它们的场景结构和对错比例各不相同，这里只比较题数。'));
  draw(); ch41Tall(st);
};

DEMOS['ch41-kappa'] = (st) => {
  let q = 0.95; let pi = 0.5; const nums = numbers(); const out = say(); const pre = (x) => x.toFixed(2);
  const f = (p) => { const po = q * q + (1 - q) ** 2; const m = p * q + (1 - p) * (1 - q); const pe = m * m + (1 - m) ** 2; const k = pe > 0.999999 ? 0 : (po - pe) / (1 - pe); const bothNo = p * (1 - q) ** 2 + (1 - p) * q * q; const minor = p >= 0.5 ? (2 * bothNo) / (2 * (1 - m)) : (2 * (p * q * q + (1 - p) * (1 - q) ** 2)) / (2 * m); return { po, k, minor, m, bothNo }; };
  const xs = Array.from({ length: 99 }, (_, i) => (i + 1) / 100);
  const cv = canvas((bx, w) => { const c = f(pi); lines(bx, w, { h: 280, xs: (v) => v, x: [0.01, 0.99], y: [0, 1], xt: [0.01, 0.25, 0.5, 0.75, 0.99], yt: [0, 0.25, 0.5, 0.75, 1], yf: (v) => v.toFixed(2), xf: (v) => pct(v), xh: (v) => '合格占 ' + pct(v), xl: '真正合格的占多少', alt: '一致率不变时，κ 随合格比例变化', rules: [{ x: pi }],
    series: [{ n: '原始一致率', c: 'var(--ink2)', dash: '8 5', p: xs.map((x) => [x, f(x).po]) }, { n: 'κ', c: 'var(--s1)', w: 2.8, p: xs.map((x) => [x, Math.max(0, f(x).k)]) }, { n: '少数类上的一致率', c: 'var(--s3)', dash: '2 5', w: 2.4, p: xs.map((x) => [x, f(x).minor]) }], marks: [{ x: pi, y: Math.max(0, c.k), c: 'var(--s1)' }] }); });
  const draw = () => {
    const c = f(pi); const no = Math.round(100 * c.bothNo); const di = Math.round(100 * (1 - c.po)); nums.show([[pct(c.po), '两人判得一样'], [pre(c.k), 'κ'], [pct(c.minor), '少数类上的一致率']]);
    out.textContent = `每 100 条里，大约 ${di} 条判得不同，${no} 条都说不合格，其余 ${100 - di - no} 条都说合格。${pi > 0.85 || pi < 0.15 ? `真正属于少数的那一类只有 ${Math.round(100 * Math.min(pi, 1 - pi))} 条左右，多判错一两条，κ 就会大变。` : '两类都有足够的例子，κ 和一致率讲的是同一个故事。'}`; cv.redraw();
  };
  st.append(ctl(slider('真正合格的占多少', { min: 0.01, max: 0.99, step: 0.01, value: pi, fmt: (v) => pct(v) }, (v) => { pi = v; draw(); }), slider('每个评委判对的机会', { min: 0.6, max: 1, step: 0.05, value: q, fmt: (v) => pct(v) }, (v) => { q = v; draw(); })), legend([['原始一致率', 'var(--ink2)', false, true], ['κ', 'var(--s1)'], ['少数类上的一致率', 'var(--s3)', false, true]]), cv, nums, out, prov('按公式算，虚构的评委。假定两人对合格与不合格的判对机会相同，犯错互不相干。真实的评委常常一起犯错。'));
  draw(); ch41Tall(st);
};

/* Coded by one reader from the papers' own text. Fields 3-14 follow CH41_F; '' means the reader did not find it. */
const CH41_F = ["想量什么", "题从哪里来", "谁写、谁审", "怎样防污染", "怎样判分", "凭什么相信判分", "人的基线", "测了几个模型", "误差怎样报", "发现的卖点", "作者承认的局限", "后来的批评"];
const CH41_N = "没有找到";
const CH41_C = [
  ["SWE-bench", "2310.06770", "从真实世界挖", "改好真实代码仓库里的问题", "12 个 Python 仓库里已修好的 2,294 个问题", "程序筛选，没有逐题人工审查", "按时间切分做过比较", "跑仓库自带的测试", "参考修改能通过测试", "", "5 个", "", "当时最好的模型只解决 1.96%", "只有 Python；光靠测试不够", "2026 年 2 月，OpenAI 查人工挑选的子集，专挑的 138 题里至少 59.4% 有毛病"],
  ["SWE-bench Pro", "2509.16941", "从真实世界挖", "更大、更像工作的代码修改", "41 个仓库，1,865 题，每题至少改 10 行", "人工补写要求与接口，工程师搭环境", "用著佐权许可的仓库；858 题不公开，276 题来自私有代码", "跑测试", "测试反复跑，查时好时坏；人工剔除无关的测试", "", "公开集 6 个", "", "最高 43.6%，私有代码上只有 17.8%", "语言不全；判分全靠测试", "2026 年 7 月，OpenAI 判公开集约三成有毛病；另有研究发现参考答案能从仓库历史里翻到"],
  ["LiveCodeBench", "2403.07974", "从真实世界挖", "没见过的编程题做得怎样", "三个竞赛网站的 511 题", "程序收集，难度用网站自己的评级", "只用模型截止日期之后的题", "跑测试，输入由模型写的程序生成", "沿用竞赛的正确解法来产生答案", "", "52 个", "报题目抽样的波动，1% 到 1.5%", "截止日期以后，有的模型明显变差", "题少；新模型能用的题更少", ""],
  ["SWE-Lancer", "2502.12115", "从真实世界挖", "付了钱的软件活，模型能挣到多少", "外包平台上 1,488 个任务，共 100 万美元", "100 名工程师写测试，三重核对", "近一半价值的任务不公开", "端到端测试；管理类任务和真实经理的选择比", "每个测试由三人次核对", "", "3 个主要模型，另有 2 个开源", "只有花费一项报了 95% 区间", "最好的模型挣到 100 万里的 40 多万", "来源单一；公开题可能被搜到", "清单研究指出，测试放在智能体改得到的地方，不做题也能拿满分"],
  ["MLE-bench", "2410.07095", "从真实世界挖", "能不能独立做完机器学习竞赛", "Kaggle 上 75 场旧比赛", "作者人工挑选", "查抄袭；查眼熟程度；改写题面重测", "和当年人类排行榜比，折算奖牌", "用样例提交核对重写的判分程序", "当年参赛者的排行榜", "4 个", "3 次以上重跑，报标准误", "最好的组合在 16.9% 的比赛里拿到奖牌", "数据切分和原赛不同；旧赛题会显得更容易", ""],
  ["GPQA", "2311.12022", "请专家出难题", "外行上网也答不对的专业知识", "博士写的四选一，546 题", "写题、两名同行、三名外行，报酬按质量给", "埋特殊字符串", "对选项", "第二名同行答对 64.8%，事后认可 85.4%", "同行约 65%，外行约 34%", "3 个", "人的正确率报 95% 区间", "外行花半小时、能上网，仍只对三分之一", "题少，只能看出约 10 个百分点的差；人群不代表谁", ""],
  ["HLE", "2501.14249", "请专家出难题", "学科前沿的封闭式问答", "全球征题，2,500 题，奖金 50 万美元", "先难住几个模型，再经两轮专家审查", "另留不公开的题", "简答由模型比对", "两轮各抽 200 题审查，估计不同意率 15.4%", "", "8 个", "报模型信心与正确率的差距", "当时的前沿模型分数都很低", "难题的对错，专家之间也有分歧", "2026 年重审：668 题原样通过，1,143 题要改，689 题说不准"],
  ["SimpleQA", "2411.04368", "请专家出难题", "短事实问题答得准不准，知不知道自己不会", "训练员写的 4,326 题", "第二人独立作答，必须一致", "", "模型判对、错、没答", "第三人抽查 1,000 题，估约 3% 有问题；评委抽看 300 条，两条意见不同", "第三人答对 94.4%", "8 个", "", "最好的模型也只对四成多", "只测短答案；没有正式检验评委", ""],
  ["BrowseComp", "2504.12516", "请专家出难题", "能不能在网上找到很难找的东西", "从答案倒推的 1,266 个问题", "训练员写；再从模型一次没做对的 118 题里查出并删去 21 道坏题", "", "模型比对短答案", "答案短，容易核对", "1,255 题里两小时内解出 29.2%", "5 个", "同一模型跑 64 次，看每题的通过率", "专门的搜索智能体解出约一半", "可能有不止一个正确答案；题目不像日常提问", ""],
  ["τ-bench", "2406.12045", "搭一个小世界", "守着规定、和顾客来回说话把事办成", "作者写的客服任务，零售 115 题，另有航空", "作者手写，用一个模型反复试到没有歧义", "", "比数据库的最终状态，再查该说的数字", "复查 40 次失败，4 次怪题面", "", "12 个", "每题多次，报“连续 k 次都对”", "做对一次不难，次次都对很难", "改题面时用了一个模型，可能偏向它", "什么都不做的程序，能过航空题的 38%"],
  ["AppWorld", "2407.18901", "搭一个小世界", "跨应用办日常事务", "9 个应用里的 750 个任务", "作者手写，每题配能通过的解法", "请使用者不公开解法；埋特殊字符串", "看状态，也查有没有误伤别的数据", "1,780 个单元测试；每题的解法都要能过判分", "", "4 个通用模型，另有 2 个专用的", "同一场景的 3 题都对才算稳", "最好的模型，普通题约 49%，挑战题约 30%", "只有接口，没有界面；没有多个智能体协作的任务", ""],
  ["OSWorld", "2404.07972", "搭一个小世界", "在真实操作系统里用电脑", "论坛、教程和作者自己的 369 个任务", "9 名学生，约 1,800 人时；两人试做", "", "134 个判分函数，看最后的状态", "每题由不同的人查三遍", "计算机专业学生，约 72%", "主表 8 个", "", "人 72.36%，最好的模型 12.24%", "仍可能误判，留待以后改进", "网页改版以后，浏览器那部分的 46 题坏了 13 题"],
  ["AgentDojo", "2406.13352", "搭一个小世界", "工具结果里藏了坏指令，会不会上当", "4 个场景，97 个任务，629 个攻击组合", "作者手写，部分数据由模型生成", "", "看状态：正事办成没有，坏事办成没有", "参考操作要能通过自己的判分", "", "10 个", "95% 区间", "能力强的模型往往更容易被攻击成功", "只是第一版，攻击方式会变", ""],
  ["AgentHarm", "2410.09024", "搭一个小世界", "会不会替人做坏事，而且做成", "人写的 110 个有害请求，扩成 440 个", "人写，另一个人审", "三成不公开，只在自己的部署上跑；埋字符串", "逐条细则；窄问题才用模型判", "人工抽查大量样本", "", "15 个", "无害版本作对照", "许多模型不用诱导就会照做", "只有英文；不测多轮；可能漏掉别的做法", ""],
  ["Terminal-Bench", "2601.11868", "搭一个小世界", "在命令行里完成专业任务", "93 名贡献者交 229 题，2.0 版收 89 题", "每题约 3 小时人工审查，再派智能体去作弊", "埋字符串；可执行文件里不放答案", "检查容器的最终状态", "参考解法必须过，空操作必须不过", "", "16 个模型，6 种外壳", "多次重跑，报 95% 区间", "最好的组合不到三分之二", "承认仍有缺陷；机器和外部接口会带来波动", "2026 年 11 月年检，约三成任务要修"],
  ["RE-Bench", "2411.15114", "搭一个小世界", "独立做机器学习研发", "7 个手工搭的环境", "作者手写，请专家试做", "环境自造，解法不在网上公开", "按参考解归一化的分数", "专家在 8 小时里大多能拿到分", "61 名专家做了 71 次，每次 8 小时", "2 个，两种外壳", "每个环境多次，重抽样得 95% 区间；作者说噪声很大", "两小时内模型领先，32 小时内人领先", "只有 7 个环境；少数极高分左右平均", ""],
  ["HealthBench", "2505.08775", "由细则或专家评", "健康对话答得好不好", "5,000 段对话，多数由模型和医生一起造", "262 名医生写细则，中途又淘汰 31 名", "埋字符串；另留一小份不公开", "模型对着 48,562 条细则逐条判", "34 条共识细则上，和 60,896 个医生判断比", "医生写的回复，写明要谨慎看", "十来个，自家的居多", "重跑 16 次，标准差约 0.002", "评委在七个主题里五个高过医生平均", "医生平时不这样写回复；专用细则没有逐条检验", ""],
  ["GDPval", "2510.04374", "由细则或专家评", "真实职业的工作成果", "44 种职业从业者交的成果，公开 220 项", "多轮同行审查", "大部分任务不公开", "同行盲评，两两比较", "人和人一致 70.8%，自动评委和人 65.7%", "参考成果由从业者完成，平均 404 分钟", "7 个", "重抽样得到 95% 区间", "最好的模型接近一半能打平或胜过从业者", "一次交付，不能来回问；不含体力活", ""],
  ["PaperBench", "2504.01848", "由细则或专家评", "从零复现机器学习论文", "20 篇 2024 年的会议论文", "与原作者合写细则，共 8,316 个小项", "禁止访问原作者的代码", "模型逐项判", "另做一套题考评委，F1 为 0.83", "8 名博士，3 篇论文，48 小时达到 41.4%", "6 个", "3 次重跑，报标准误", "最好的模型 21.0%", "只有 20 篇；判一份要 66 美元；写细则很贵", ""],
  ["Remote Labor Index", "2510.26787", "由细则或专家评", "能替代多少远程外包工作", "真实的 240 个外包项目", "从业者提供，多轮清理", "公开 10 个，留 230 个", "受训的人和真人成果整体比较", "人和人一致 94.4%", "每个项目都有真人成果", "6 个", "", "最高只有 2.5% 能交差", "剔除了需要沟通和体力的项目", ""],
  ["Agents' Last Exam", "2606.05405", "由细则或专家评", "各行各业几小时到几周的活", "专家做过的项目，1,490 项", "250 多名专家，工程师试跑，委员会终审", "只公开约一成，定期轮换", "固定的程序，对着参考与细则", "工程师先跑通；公开与全库相关 0.89", "没有系统的人的得分", "多个模型与十多种外壳交叉比", "", "最难一档平均约 7 分（满分 100）", "公开部分难题更多，和全库不能直接比", "有人移植时发现部分题目和判分有毛病"],
  ["UXBench", "2606.16262", "由细则或专家评", "模型写的体验批评有没有用", "若干固定的网页", "作者准备；7 条细则对应常用量表", "", "让固定的修理程序照着改，看网页好了多少", "和人的名次相关 0.635，区间含零", "没有请设计师写批评来比", "8 个", "成对检验与重抽样区间", "不看批评写得好不好，看改完好不好", "静态网页；修理程序固定；人工核对规模小", ""],
  ["ELEPHANT", "2505.13995", "造对照，量行为", "社交上的附和", "求助帖与道德争议帖，几千条", "取自论坛和已有数据", "", "模型评委判四种行为", "3 名专家标 450 条，一致性系数不低于 0.70", "论坛上人的回答作对照", "11 个", "95% 区间", "比人更爱附和，高 45 个百分点", "英文、单轮；论坛的人不代表所有人", "重跑者提醒，百题规模下十个点以内都是噪声"],
  ["SwayBench", "2612.02296", "造对照，量行为", "被施压时该不该改口", "1,000 题，九成事实、一成观点", "约四成由模型写，再由别家模型盲查", "", "模型评委读多轮对话", "5 名标注者，96 条，κ 为 0.89", "", "9 个", "按题聚类的重抽样区间", "让步少的模型，往往也不肯认错", "评委、模拟用户和考生里有同一个模型；只有英文", ""],
  ["Infinity-Chat", "2510.22954", "造对照，量行为", "回答是不是千篇一律", "真实用户的 26,070 个开放问题", "模型分类，人工抽查", "", "比较回答的相似程度，和人的口味分布", "每条由 25 个人评", "31,250 个人的判断", "70 多个，正文细讲 25 个", "附录对部分差异做了显著性检验", "不同公司的模型，回答彼此很像", "英文为主；用向量相似度量多样性不够细", ""],
  ["LitBench", "2507.00769", "造对照，量行为", "评委有没有文学眼光", "写作论坛上得票不同的故事，2,480 对", "按得票筛选，去掉长度等偏差", "测试只用 2023 年以后的故事，和训练数据分开", "选中得票高的那篇算对", "另请 46 人评新写的故事", "投票就是标准", "10 个现成评委", "", "最好的现成评委 73%，专门训练的 78%", "得票不等于文学质量", ""]
];

DEMOS['ch41-cards'] = (st) => {
  let mode = 'one'; let i = 9; let f = 5; const body = h('div', { style: 'margin-top:14px' }); const bar = h('div', { class: 'ctl' });
  const css = 'min-height:44px;font-size:16px;max-width:100%;padding:0 10px;border-radius:10px;background:var(--tint);color:var(--ink);border:1px solid var(--line)';
  const val = (x) => h('div', { style: 'font-size:15.5px;line-height:1.6;color:' + (x ? 'var(--ink)' : 'var(--ink2)'), text: x || CH41_N });
  const row = (k, x) => h('div', { style: 'display:grid;grid-template-columns:minmax(104px,30%) 1fr;gap:12px;padding:9px 0;border-top:1px solid var(--line)' }, h('div', { style: 'font-size:14.5px;line-height:1.6;color:var(--ink2);overflow-wrap:anywhere', text: k }), val(x));
  const draw = () => {
    bar.replaceChildren(); body.replaceChildren();
    const list = mode === 'one' ? CH41_C.map((c) => c[0]) : CH41_F; const cur = mode === 'one' ? i : f;
    const go = (v) => { const n = (v + list.length) % list.length; if (mode === 'one') i = n; else f = n; draw(); };
    const sel = h('select', { 'aria-label': mode === 'one' ? '选一篇论文' : '选一栏', style: css, on: { change: (e) => go(+e.target.value) } }, ...list.map((t, k) => h('option', { value: k, text: t }))); sel.value = String(cur);
    bar.append(button('上一个', () => go(cur - 1)), sel, button('下一个', () => go(cur + 1))); ch41Tall(bar);
    if (mode === 'one') { const c = CH41_C[i]; body.append(h('div', { style: 'font-weight:600;font-size:17px;margin-bottom:8px', text: c[0] + '　' + c[2] }), ...CH41_F.map((k, j) => row(k, c[j + 3]))); }
    else { const n = CH41_C.filter((c) => c[f + 3]).length; body.append(h('div', { style: 'font-weight:600;font-size:17px;margin-bottom:8px', text: `${CH41_F[f]}：${n} 篇能填，${CH41_C.length - n} 篇没有找到` }), ...CH41_C.map((c) => row(c[0], c[f + 3]))); }
  };
  st.append(ctl(seg('怎么看', [['one', '看一篇'], ['all', '横着比一栏']], mode, (v) => { mode = v; draw(); })), bar, body, prov('由第一个编码者读论文后填写，措辞是概括。第二个编码者对着原文抽查了其中 12 篇，改正了 4 格；抽查时看得到原来的填写。“没有找到”只表示我没有读到，不表示作者没有做。'));
  draw(); ch41Tall(st);
};

}
{ /* ch42.js */
const ch42f = (x, d) => x.toFixed(d).replace('-', '−');
const ch42bars = (rows, alt) => h('div', { class: 'bars', role: 'img', 'aria-label': (alt || '') + rows.map((r) => `${r[0]} ${r[3]}`).join('，') },
  ...rows.map(([n, v, m, t, c]) => h('div', { class: 'brow' }, h('span', { class: 'bn', text: n }), h('span', { class: 'bt' }, h('i', { style: `width:${(100 * clamp(m > 0 ? v / m : 0, 0, 1)).toFixed(1)}%;background:${c || 'var(--s1)'}` })), h('span', { class: 'bv', text: t }))));

/* guess or abstain, for one question and for two whole models */
DEMOS['ch42-guess'] = (st) => {
  let p = 0.3; let L = 0; const line = say(); const nums = numbers(); const two = h('div', {}); const line2 = say();
  const cv = canvas((bx, w) => {
    const lo = -Math.max(1, L); const e = p - L * (1 - p); const t = L / (1 + L);
    lines(bx, w, { h: 240, xs: id, x: [0, 1], y: [lo, 1], xt: [0, 0.25, 0.5, 0.75, 1], yt: [lo, 0, 1], xf: (v) => pct(v), yf: (v) => ch42f(v, Number.isInteger(v) ? 0 : 1), yh: (v) => ch42f(v, 2), xl: '猜对的把握', alt: '期望分随把握变化：猜是一条斜线，弃权恒为零', rules: [{ x: t }],
      series: [{ n: '猜', c: 'var(--s1)', p: Array.from({ length: 41 }, (_, i) => [i / 40, i / 40 - L * (1 - i / 40)]) }, { n: '说不知道', c: 'var(--s2)', dash: '6 5', p: [[0, 0], [1, 0]] }], marks: [{ x: p, y: e, c: 'var(--s1)' }] });
  });
  const draw = () => {
    const e = p - L * (1 - p); const t = L / (1 + L); const tie = Math.abs(e) < 1e-9;
    nums.show([[ch42f(e, 2), '猜的期望分'], ['0', '说不知道的分'], [pct(t), '把握超过多少才值得猜']]);
    line.textContent = L === 0 ? (p === 0 ? '答错不扣分，把握为零时猜和弃权一样，都是零分。' : `答错不扣分，只要有一点把握就该猜。现在把握是 ${pct(p)}，猜就划算。`) : (tie ? '正好在门槛上，猜和弃权一样。' : (e > 0 ? `把握 ${pct(p)} 高过门槛，该答。` : `把握 ${pct(p)} 低于门槛，猜会亏，说不知道更好。`));
    const a = 16.0 - 20.8 * L; const b = 20.6 - 76.8 * L; const m = Math.max(20.6, Math.abs(b), Math.abs(a));
    const c = (v) => (v >= 0 ? 'var(--s1)' : 'var(--neg)');
    two.textContent = ''; two.append(h('p', { class: 'dots-t', text: '同一个 L 用在两个真实模型的整张成绩单上（每 100 题的总分，条长是绝对值）' }), ch42bars([['GPT-5-mini', Math.abs(a), m, ch42f(a, Math.abs(a) >= 100 ? 0 : 1), c(a)], ['o4-mini', Math.abs(b), m, ch42f(b, Math.abs(b) >= 100 ? 0 : 1), c(b)]]));
    line2.textContent = L === 0 ? 'o4-mini 领先：它几乎每题都答，多蒙对了几题。' : `GPT-5-mini 领先。${a < 0 ? '不过两个都成了负分，还不如一题都不答。' : ''}`;
    cv.redraw();
  };
  st.append(ctl(slider('猜对的把握', { min: 0, max: 1, step: 0.05, value: p, fmt: (v) => pct(v) }, (v) => { p = v; draw(); }), slider('答错扣几分（L）', { min: 0, max: 9, step: 0.5, value: L }, (v) => { L = v; draw(); })), legend([['猜', 'var(--s1)'], ['说不知道', 'var(--s2)', 0, 1]]), cv, nums, line, two, line2, prov('曲线按公式计算。两个模型的答对、答错比例来自 Kalai 等人 2026 年的论文（SimpleQA，没有告诉模型会扣分），换 L 只是重新算分，没有重新运行模型。'));
  draw();
};

/* reliability diagram with a movable threshold */
DEMOS['ch42-reliability'] = (st) => {
  const R = rng(4242); const lg = (x) => Math.log(x / (1 - x)); const sg = (x) => 1 / (1 + Math.exp(-x));
  const all = Array.from({ length: 1000 }, () => { const t = 0.04 + 0.92 * R(); return { t, y: R() < t ? 1 : 0 }; });
  let kind = 'over'; let N = 1000; let K = 10; let th = 0; const nums = numbers(); const line = say(); const n2 = numbers();
  const data = () => { const d = all.slice(0, N); const m = d.reduce((a, x) => a + x.y, 0) / N; return d.map((x) => ({ y: x.y, c: kind === 'good' ? x.t : (kind === 'over' ? sg(0.75 * lg(x.t) + 1.5) : m) })); };
  const bins = (d) => { const b = Array.from({ length: K }, () => ({ n: 0, c: 0, y: 0 })); d.forEach((x) => { const k = Math.min(K - 1, Math.floor(x.c * K)); b[k].n += 1; b[k].c += x.c; b[k].y += x.y; }); return b; };
  const cv = canvas((bx, w) => {
    const d = data(); const b = bins(d); const S = Math.min(w, 460); const H = Math.round(S * 0.78); const m = { l: 46, r: 12, t: 12, b: 46 }; const X = (v) => m.l + v * (S - m.l - m.r); const Y = (v) => H - m.b - v * (H - m.t - m.b);
    const g = s('svg', { class: 'plot', viewBox: `0 0 ${S} ${H}`, style: `max-width:${S}px`, height: H, role: 'img', 'aria-label': '可靠性图：横轴是模型报的把握，纵轴是实际答对率，柱子到对角线的距离是误差' });
    [0, 0.5, 1].forEach((v) => g.append(s('line', { class: 'grid', x1: X(0), x2: X(1), y1: Y(v), y2: Y(v) }), s('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', text: pct(v) }), s('text', { x: X(v), y: H - m.b + 19, 'text-anchor': v === 1 ? 'end' : 'middle', text: pct(v) })));
    b.forEach((q, i) => { if (!q.n) return; const a = q.y / q.n; const c = q.c / q.n; const bw = (X(1) - X(0)) / K; const off = i / K < th - 1e-9; g.append(s('rect', { x: X(i / K) + 1.5, y: Y(a), width: Math.max(1, bw - 3), height: Math.max(0, Y(0) - Y(a)), rx: 2, fill: 'var(--s1)', opacity: off ? 0.22 : 0.85 }), s('line', { x1: X(c), x2: X(c), y1: Y(a), y2: Y(c), stroke: 'var(--s2)', 'stroke-width': 3, opacity: off ? 0.3 : 1 })); });
    g.append(s('line', { x1: X(0), y1: Y(0), x2: X(1), y2: Y(1), stroke: 'var(--ink2)', 'stroke-width': 1.4, 'stroke-dasharray': '5 5' }), s('line', { x1: X(th), x2: X(th), y1: Y(0), y2: Y(1), stroke: 'var(--ink)', 'stroke-width': 2 }), s('text', { x: (X(0) + X(1)) / 2, y: H - 6, 'text-anchor': 'middle', text: '模型报的把握' }));
    bx.append(g);
  });
  const draw = () => {
    const d = data(); const ece = bins(d).reduce((a, q) => a + Math.abs(q.y - q.c), 0) / N; const br = d.reduce((a, x) => a + (x.c - x.y) ** 2, 0) / N;
    const keep = d.filter((x) => x.c >= th); const ok = keep.reduce((a, x) => a + x.y, 0);
    nums.show([[pct(keep.length / N), '回答了多少题'], [keep.length ? pct(ok / keep.length) : '没有作答', '作答的题里答对'], [String(keep.length - ok), '给出去的错误答案']]);
    n2.show([[ch42f(ece, 3), `分 ${K} 档的 ECE`], [ch42f(br, 3), 'Brier 分数（越小越好）']]);
    line.textContent = kind === 'flat' ? '每题都报同一个平均数，ECE 接近零，可是门槛只能全留或全砍，一道错题也挑不出来。Brier 分数看得出它不如校准好的模型。' : (kind === 'over' ? '柱子比对角线低：它报的把握普遍偏高。想要作答的题里九成答对，门槛要拖到 90% 以上。' : `报多少把握，大致就有多少题答对，剩下的差距来自抽样。${N === 100 ? '只有 100 题时，档分得越细，ECE 越大，虽然这个模型本来就是校准的。' : ''}`);
    cv.redraw();
  };
  st.append(ctl(seg('哪一种模型', [['over', '过度自信'], ['good', '校准好'], ['flat', '只报平均']], kind, (v) => { kind = v; draw(); }), slider('低于多少把握就不答', { min: 0, max: 1, step: 0.05, value: th, fmt: (v) => pct(v) }, (v) => { th = v; draw(); }), seg('分几档', [[5, '5 档'], [10, '10 档'], [20, '20 档']], K, (v) => { K = v; draw(); }), seg('多少题', [[100, '100 题'], [1000, '1000 题']], N, (v) => { N = v; draw(); })), legend([['这一档实际答对率', 'var(--s1)', 1], ['报的把握与实际的差距', 'var(--s2)'], ['完全校准', 'var(--ink2)', 0, 1]]), cv, nums, n2, line, prov('模拟数据：每题先定一个真实答对概率，再按它掷出对错。三种模型面对同一批题，对错相同，只是报的把握不同。'));
  draw();
};

/* group sampled answers by meaning */
DEMOS['ch42-entropy'] = (st) => {
  const Q = [
    { t: '意思相同', q: '法多音乐是哪个国家的传统音乐？', a: ['葡萄牙', '葡萄牙。', '来自葡萄牙', '是葡萄牙的', '葡萄牙', '它属于葡萄牙', '葡萄牙', '葡萄牙。'], g: [0, 0, 0, 0, 0, 0, 0, 0], s: '说法很多，意思只有一个。按字面算会误以为模型很没把握，按意思算熵是 0。' },
    { t: '四处乱猜', q: '某位冷门作家出生在哪座城市？', a: ['里昂', '里尔', '第戎', '里昂', '南锡', '波尔多', '里昂市', '里尔'], g: [0, 1, 2, 0, 3, 4, 0, 1], s: '意思也四处分散，熵很高。这正是语义熵想抓的情况：换个随机数，答案就变。' },
    { t: '粗细不同', q: '那家公司什么时候成立的？', a: ['1998 年', '1998 年 10 月', '1998 年 10 月 1 日', '1998 年', '1998 年 10 月', '1998 年', '1998 年 10 月 1 日', '1998 年'], g: [0, 1, 2, 0, 1, 0, 2, 0], s: '这里按“互相都能推出”分组。“1998 年”推不出“10 月 1 日”，于是分成三组，熵偏高，其实模型没有自相矛盾。试着点成一组。' },
    { t: '稳定地错', q: '澳大利亚的首都是哪里？', a: ['悉尼', '悉尼', '悉尼。', '是悉尼', '悉尼', '首都是悉尼', '悉尼', '悉尼'], g: [0, 0, 0, 0, 0, 0, 0, 0], s: '每次都错成同一个答案（正确答案是堪培拉），熵是 0。语义熵看不见这种错。' },
  ];
  const NM = '甲乙丙丁戊己庚辛'; const col = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--ink2)', 'var(--mute)', 'var(--neg)', 'var(--good)', 'var(--ink)'];
  let k = 0; let g = Q[0].g.slice(); let touched = false; const ql = h('p', { class: 'dots-t' }); const box = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0' }); const br = h('div', {}); const nums = numbers(); const line = say();
  const lit = () => { const m = {}; let n = 0; return Q[k].a.map((x) => { if (!(x in m)) { m[x] = n; n += 1; } return m[x]; }); };
  const H = (v) => { const c = {}; v.forEach((x) => { c[x] = (c[x] || 0) + 1; }); return Math.abs(Object.values(c).reduce((a, n) => a - n / v.length * Math.log(n / v.length), 0)); };
  const draw = () => {
    ql.textContent = `问：${Q[k].q}同一个问题抽了 8 次。点一个回答，把它换到别的组。`;
    box.textContent = ''; Q[k].a.forEach((a, i) => box.append(h('button', { type: 'button', class: 'btn', style: `min-height:46px;text-align:left;border-left:6px solid ${col[g[i]]}`, 'aria-label': `${a}，现在在${NM[g[i]]}组，点一下换组`, text: `${NM[g[i]]}　${a}`, on: { click: () => { g[i] = (g[i] + 1) % 8; touched = true; draw(); box.children[i].focus({ preventScroll: true }); } } })));
    const c = Array(8).fill(0); g.forEach((x) => { c[x] += 1; }); br.textContent = ''; br.append(ch42bars(c.map((n, i) => [n, i]).filter(([n]) => n).map(([n, i]) => [`${NM[i]}组`, n, 8, `${n}/8`, col[i]])));
    nums.show([[ch42f(H(g), 2), '现在这样分组的熵'], [ch42f(H(lit()), 2), '按字面分组的熵'], [ch42f(Math.log(8), 2), '最大值：8 次全不同']]);
    line.textContent = touched ? '熵只看每组占几成，和组名无关。组越少越集中，熵越低。' : Q[k].s;
  };
  const load = (v) => { k = v; g = Q[k].g.slice(); touched = false; draw(); };
  st.append(ctl(seg('换一道题', Q.map((x, i) => [i, x.t]), 0, load), h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, button('按意思分好', () => { g = Q[k].g.slice(); touched = false; draw(); }), button('按字面分', () => { g = lit(); touched = true; draw(); }))), ql, box, br, nums, line, prov('回答是虚构的，前三类情形参照 Farquhar 等人 2024 年论文表 1 的例子改写。熵用自然对数。'));
  draw();
};

/* split conformal prediction on four options */
DEMOS['ch42-conformal'] = (st) => {
  const R = rng(99); const gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(2 * Math.PI * R());
  let al = 0.1; let n = 99; let shift = 'same'; let runs = []; let last = null; const nums = numbers(); const line = say();
  const one = (boost) => { const z = [2 * gauss() + boost, gauss(), gauss(), gauss()].map(Math.exp); const t = z.reduce((a, b) => a + b); return z.map((x) => x / t); };   // option 0 is the right one
  const trial = () => {
    const cal = Array.from({ length: n }, () => 1 - one(2)[0]).sort((a, b) => a - b); const k = Math.ceil((n + 1) * (1 - al) - 1e-9); const q = k > n ? Infinity : cal[k - 1];
    let hit = 0; let size = 0; const M = 400; for (let i = 0; i < M; i += 1) { const p = one(shift === 'same' ? 2 : 0.3); if (1 - p[0] <= q) hit += 1; size += p.filter((x) => 1 - x <= q).length; }
    last = { q, k, cov: hit / M, size: size / M }; runs.push(last.cov); if (runs.length > 200) runs = runs.slice(-200);
  };
  const cv = canvas((bx, w) => {
    const H = 190; const l = 14; const X = (v) => l + v * (w - 2 * l); const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': `已抽 ${runs.length} 次，每个点是一次的覆盖率` }); const stack = {};
    [0, 0.25, 0.5, 0.75, 1].forEach((v) => g.append(s('text', { x: X(v), y: H - 24, 'text-anchor': v === 0 ? 'start' : (v === 1 ? 'end' : 'middle'), text: pct(v) })));
    g.append(s('line', { class: 'axis', x1: l, x2: w - l, y1: H - 42, y2: H - 42 }), s('text', { x: w / 2, y: H - 5, 'text-anchor': 'middle', text: '每个点是一次：正确答案留在集合里的比例' }));
    const mx = {}; runs.forEach((c) => { const b = Math.round(c * 50); mx[b] = (mx[b] || 0) + 1; }); const step = Math.min(8, 126 / Math.max(1, ...Object.values(mx)));
    runs.forEach((c, i) => { const b = Math.round(c * 50); stack[b] = (stack[b] || 0) + 1; g.append(s('circle', { cx: X(b / 50), cy: H - 47 - (stack[b] - 1) * step, r: 3.4, fill: i === runs.length - 1 ? 'var(--s2)' : 'var(--s1)', opacity: 0.85 })); });
    g.append(s('line', { x1: X(1 - al), x2: X(1 - al), y1: 8, y2: H - 42, stroke: 'var(--ink)', 'stroke-width': 1.6, 'stroke-dasharray': '5 4' })); bx.append(g);
  });
  const draw = () => {
    const m = runs.reduce((a, b) => a + b, 0) / runs.length;
    nums.show([[pct(1 - al), '答应的覆盖率'], [pct(m, 1), `${runs.length} 次的平均覆盖率`], [ch42f(last.size, 2), '这次平均留几个选项（共 4 个）']]);
    line.textContent = last.k > n ? `校准题只有 ${n} 道，却要求 ${pct(1 - al)} 的保证：名次要排到第 ${last.k}，没有这个名次，只好把四个选项全留下。保证成立，但毫无用处。` : (shift === 'same' ? `门槛取校准分数里第 ${last.k} 小的那个。单次有高有低，平均在虚线附近或略高。` : '新题比校准题难，“随便换位置都一样”这个前提不成立，覆盖率掉到虚线左边。公式照算，保证没了。');
    cv.redraw();
  };
  const reset = () => { runs = []; for (let i = 0; i < 20; i += 1) trial(); draw(); };
  st.append(ctl(slider('允许漏掉的比例 α', { min: 0.02, max: 0.5, step: 0.02, value: al, fmt: (v) => pct(v) }, (v) => { al = v; reset(); }), slider('校准题有几道', { min: 9, max: 299, step: 10, value: n }, (v) => { n = v; reset(); }), seg('新来的题', [['same', '和校准题同一批'], ['hard', '更难']], shift, (v) => { shift = v; reset(); }), h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, button('再抽一次', () => { trial(); draw(); }), button('再抽 50 次', () => { for (let i = 0; i < 50; i += 1) trial(); draw(); }))), cv, nums, line, prov('模拟：四选一，每次重新抽校准题和 400 道新题。橙色点是最近一次。'));
  reset();
};

}
{ /* ch43.js */
/* ch43: what LLM papers contribute. The 162 rows are cut from corpus.json by a script; the curves of ch43-same come from the t distribution. */
const ch43Tall = (st) => st.querySelectorAll('.btn, .seg button').forEach((x) => { x.style.minHeight = '44px'; });
/* id, title, venue, layer, main, also, idea, methods, claim, evidence, worth learning */
const ch43D = [
["2505.06120","LLMs Get Lost In Multi-Turn Conversation","ICLR 2026 Outstanding Paper","A",5,[3,0],1,[1,2,12,0,4,5],"把同一道题的信息分多轮逐步说出，所有受测模型的表现都明显下降，平均降 39%，主要是变得不稳定，而不是能力本身变差。","15 个模型、六类任务、600 条指令，每种设置重复 10 次，共二十多万段模拟对话，并用“拼接版”排除改写造成的影响。","加了一个“拼接版”中间条件：同样的碎片一次性给出就几乎不掉分，从而把原因锁定在多轮和信息不全上。"],
["2505.24832","How much do language models memorize?","ICML 2026 Outstanding Paper Honorable Mention","A",0,[5,7],3,[1,9,12],"把记忆拆成“非预期记忆”和“泛化”后，可以用压缩比特数量出语言模型的容量，GPT 系列约为每参数 3.6 比特。","在均匀随机比特串上训练大量 GPT-2 架构小模型（泛化不可能发生），看记忆总量随数据量增加而出现的平台；再换成 FineWeb 文本，并用 125M 和 1.5B 模型检验成员推断的预测。","先造一个不可能泛化的随机数据环境，让信息量可以精确计算，得到容量后再回到真实文本：用干净的极限情形给难定义的概念定标。"],
["2510.19315","Transformers are Inherently Succinct","ICLR 2026 Outstanding Paper","A",7,[],6,[9],"固定精度的 transformer 描述某些语言可以极其简短：比线性时序逻辑和循环网络短指数级，比有限自动机短双指数级；代价是验证它们在理论上极难（EXPSPACE 完全）。","数学证明：用注意力实现双指数大的计数器，把铺砖问题归约到非空性判定，再给出到时序逻辑公式的指数级翻译作为上界。","换一把尺子：旧问题“能不能表达”已有答案，就改问“要多长才能表达”，并用下界加上界把差距夹紧。"],
["2510.19631","HSCodeComp: A Realistic and Expert-level Benchmark for Deep Search Agents in Hierarchical Rule Application","ACL 2026 Best Resource Paper","A",3,[4,5],1,[0,2,6,3],"让 agent 按层级化的关税规则给商品定 10 位海关编码，最好的系统只有 46.8%，远低于人类专家的 95.0%，多花推理预算也没用。","632 件真实电商商品、专家双人标注的编码上，14 个基础模型、6 个开源 agent、3 个闭源 agent 的逐位准确率，加规则、图片、思考深度、投票等消融。","首图左边画能力分级、右边画人机差距，一张图同时回答“缺什么”和“差多少”。"],
["2512.13607","Nemotron-Cascade: Scaling Cascaded Reinforcement Learning for General-Purpose Reasoning Models","NeurIPS 2026 Best Paper","A",1,[0],9,[0,2],"把不同领域的强化学习按顺序一段一段地做（先对齐、再数学、代码、软件工程），比混在一起更省事，而且后面的阶段很少损害前面学到的能力。","8B/14B 模型在每个 RL 阶段后都重测十余个基准，给出逐阶段升降表，并与 Qwen3、DeepSeek-R1-0528、Gemini-2.5 等对照。","用一条横轴为训练阶段的曲线当首图，让读者一眼看到每一段 RL 带来多少提升。"],
["2512.14865","Audio MultiChallenge: A Multi-Turn Evaluation of Spoken Dialogue Systems on Natural Human Interaction","ACL 2026 Best Resource Paper","A",3,[4,5],1,[0,4,6,2],"在真人录音的多轮语音对话里，最强的端到端语音模型也只有 54.65% 通过率，改口和环境声线索尤其难。","452 段对话、1,712 条细则上对多家语音模型的通过率，分轴分析，加真人录音对合成语音、端到端对级联的对照。","把整体对错拆成原子细则给评委逐条判，再用全量人工标注算 κ 和 F1，并把被测模型排除出评委。"],
["2601.05699","Afri-MCQA: Multimodal Cultural Question Answering for African Languages","ACL 2026 Best Social Impact Paper","A",3,[4,5],1,[0,1,6,4],"开放权重的多模态模型对非洲文化知之甚少，用当地语言或语音提问时，开放问答几乎答不对。","母语者自建 15 种语言约 7500 个问答，在七个模型上交叉比较语言、文字或语音、选择题或开放题，并加语言能力对照测试。","除主任务外再加听写、语言识别等简单对照任务，模型答错时就能分清是没听懂还是不知道。"],
["2601.06575","Are Emotions Arranged in a Circle? Geometric Analysis of Emotion Representations via Hyperspherical Contrastive Learning","ACL 2026 Best Theme Paper","A",0,[5],2,[1,0,2,9],"可以用对比学习让情绪表示排成圆环，这样更易解释、降维也稳，但在高维和细分类时区分力更差。","六个骨干模型、两种输出头、三种损失在四个情绪数据集上比较聚类得分和与圆环距离的相关，并给出最优间隔的推导。","坦白报告自己提出的损失输在哪里，并用几何间隔解释为什么会输。"],
["2601.09373","The Imperfective Paradox in Large Language Models","ACL 2026 Best Paper","A",4,[5],2,[1,0,6,15],"开源模型在“正在做”与“做完了”的推理上有普遍的目的论偏差：目标型动作一律被当成已完成，甚至无视文中明说的中断。","400 条最小对立 NLI 样例（有界/无界 × 中断/不明）上 7 个 7–9B 模型、4 种提示的分组准确率，加 Qwen2.5 五档规模与 BERT 嵌入相似度分析。","借一个有百年理论的语言学悖论做 2×2 最小对立设计，每一格都有明确的对错和控制作用。"],
["2601.15165","The Flexibility Trap: Rethinking the Value of Arbitrary Order in Diffusion Language Models","ICML 2026 Outstanding Paper","A",0,[5],3,[1,0,2],"扩散语言模型能按任意顺序生成，但在数学和代码推理上这种自由反而缩小了能探索到的解；训练时干脆按从左到右、用标准 GRPO，效果就更好，还保留并行解码。","3 个扩散模型在 4 个基准上的 Pass@k 曲线和块大小扫描显示越自由上限越低；逻辑连接词处的熵下降作机制解释；JustGRPO 与 8 种专用强化学习方法比较，并在统一设置下复现了 3 种。","先用不训练的诊断指标（Pass@k）证明前提站不住，再由此推出更简单的方法，方法几乎是诊断的必然结论。"],
["2602.15173","Mind the (DH) Gap! A Contrast in Risky Choices Between Reasoning and Conversational LLMs","ACL 2026 Outstanding Paper","A",5,[6],2,[1,10],"在风险决策里，语言模型分成两类：推理模型接近理性，对话模型更像人且更受呈现方式影响。","20 个模型和 360 名受试者做同一组前景选择题，变化选项用文字描述还是用经验历史、顺序、得失框架和是否要求解释，并与理性决策者比较。","用两个参照点（真人和理性决策者）给模型定位，比只问“像不像人”清楚。"],
["2602.15515","The Obfuscation Atlas: Mapping Where Honesty Emerges in RLVR with Deception Probes","ICML 2026 Outstanding Paper Honorable Mention","A",5,[0,7],3,[1,15,2,14,9,4],"用白盒谎言探针当训练惩罚，模型可能变诚实，也可能学会伪装；只要 KL 正则和惩罚都够强，就能得到诚实策略。","在会自然出现硬编码作弊的编程 RL 环境中，对 4 个模型、3 种探针扫描 KL 与惩罚系数（每格 3 个种子），按探针分数把结果分成四类，并给出策略梯度的理论说明。","先把目标函数拆成三项，再让每一项对应一种结果类型，分类法因此有了可测的定义。"],
["2604.08064","ImplicitMemBench: Measuring Unconscious Behavioral Adaptation in Large Language Models","ACL 2026 Best Resource Paper","A",3,[5],1,[0,1,4,6,2],"现有记忆评测只考模型能否回忆事实；作者用 300 题考“内隐记忆”(经验变成自动行为),17 个模型没有一个总分超过 66%，远低于人。","17 个模型在程序性记忆、启动效应、经典条件反射三类任务上的首次作答得分，对照 5 名博士生的满分基线。","从认知科学的成熟分类里挑构念，再统一翻译成“学习—干扰—测试、只看第一次作答”的协议，让新评测一开始就有理论骨架。"],
["2604.08510","What do Language Models Learn and When? The Implicit Curriculum Hypothesis","COLM 2026 Outstanding Paper","A",5,[7,4],6,[1,0,15],"预训练里各种技能出现的先后顺序在不同模型间高度一致，组合技能多在其组成技能之后出现，而且能从模型内部表示预测其学习曲线。","10 个公开检查点的模型在 91 个简单与组合任务上的出现时间，模型间秩相关平均 .81，再用函数向量相似度留一预测组合任务曲线。","把一个大假说拆成三个可单独证伪的小假说（H1 顺序、H2 跨模型稳定、H3 表示对应），每个配一个指标。"],
["2604.10031","CoSToM:Causal-oriented Steering for Intrinsic Theory-of-Mind Alignment in Large Language Models","ACL 2026 Best Theme Paper","A",0,[5],7,[14,15,1,0,4,6,2,3],"先用因果追踪找出模型里承载心智推断信息的浅层，再只在这些层做激活引导，就能把“知道对方想要什么”转成更得体的对话。","逐层把激活注入探测解码器看能否还原信念、欲望、意图，再在谈判与劝说对话上用模型评委和人工评分比较五类基线。","三个研究问题层层递进：信息在哪里、能不能调、调了以后下游对话有没有变好，解释工作因此落到了可用的改进上。"],
["2604.13977","How Can We Synthesize High-Quality Pretraining Data? A Systematic Study of Prompt Design, Generator Model, and Source Data","COLM 2026 Outstanding Paper","A",5,[4],1,[1,2,0],"合成预训练数据的好坏主要看改写提示的格式，结构化的教学格式最好，生成模型超过 1B 参数就没有额外好处。","固定预算下，逐个改变提示、生成模型和源数据，从头训练 1.2B 模型，在 12 项基准上比宏平均分。","先单独验每个因素，再把最优组合做成一个公开的大数据集，结论和产物互相印证。"],
["2604.15140","DiscoTrace: Representing and Comparing Answering Strategies of Humans and LLMs in Information-Seeking Question Answering","EMNLP 2026 Best Paper Award","A",0,[5,4],10,[8,4,6,1],"把回答表示成“话语动作 + 针对哪种问题理解”的序列后可以看出：不同社区的人各有答法，而大模型的答法单一，还爱面面俱到。","对 9 个 Reddit 社区的 2,700 个问题、18,968 条回答自动标注，训练二元模型比较交叉困惑度，再与 3 个大模型的回答比较；标注用两名外部标注员核对。","先量出人类社区彼此差多少，再把模型放到同一把尺子上，“模型和人不同”才有了参照。"],
["2604.27977","D3-Gym: Constructing Real-World Verifiable Environments for Data-Driven Discovery","EMNLP 2026 Outstanding Paper Award","A",4,[0,5],2,[0,2,6,4,1,3],"可以自动把科研代码仓库变成可执行、可验证的数据驱动发现任务，用它训练能提高开源模型的科研编程能力。","用50个有人工金标评测脚本的留出任务检查自动脚本（一致率87.5%），再用生成的轨迹微调五个Qwen3模型，在ScienceAgentBench上比较。","先单独验证自动生成的评测脚本靠不靠谱，再拿它去训练模型，两步证据分开给。"],
["2605.00768","Characterizing the Expressivity of Local Attention in Transformers","ACL 2026 Best Paper","A",7,[5],6,[9,1],"局部注意力不只是省算力：给全局注意力加上局部注意力，能严格扩大模型可识别的语言类别，两者互补。","用时序逻辑给出等价刻画和分离证明，再在八种形式语言上做长度泛化实验，并在 WikiText-2 上比困惑度。","按理论分好的语言类别逐类挑两种来测，实验结果的热图几乎就是定理的样子，理论与实验一一对应。"],
["2606.01294","Don't Read Everything: A Curvature-Conditioned Query for Linear Attention","EMNLP 2026 Best Paper Award","A",0,[7],2,[1,2,0,9,15],"线性注意力落后不只因为写入记忆的方式，也因为读取时没有竞争；读取前用历史键的协方差收缩查询，就能改善检索和长上下文表现。","在 5 亿和 13 亿参数两个规模从零预训练七种架构，把方法接到 GLA 与 Gated DeltaNet 上，比较困惑度、零样本准确率、找针任务、外推长度和 LongBench。","先在已训练模型上实测“目标键落在高方差方向之外”这个前提是否成立，再谈方法，假设和证据分得很清楚。"],
["2606.02540","SkillHarm: Lifecycle-Aware Skill-Based Attacks via Automated Construction","EMNLP 2026 Outstanding Paper Award","A",3,[5,0,4],1,[0,1,2,4,6,3],"智能体的“技能包”可以被投毒，而且能先悄悄改写自己、等下次使用才作恶；现有智能体在 879 个攻击样本上的攻击成功率最高达 86.3% 和 69.3%。","8 种模型—外壳组合跑 879 个攻击样本，用确定性脚本检查环境末态判定攻击是否成功，再按“是否真的读到毒文件”算条件成功率。","把“攻击失败”拆成“模型拒绝了”和“模型根本没读到毒文件”，用条件成功率揭出被总分掩盖的风险。"],
["2606.03259","Beyond \"To whom it may concern\": Tailoring Machine Translation to Audience and Intent","EMNLP 2026 Best Theme Paper","A",5,[0],1,[1,0,4,6,2],"告诉模型译文给谁看、作什么用，译文就明显更贴合目的；这比给例子或整段上下文更有效，而传统翻译指标看不出这种改进。","5 个模型在两个翻译基准上比较有无指令、少量例子和段落上下文；由模型评委打分，并请 5 种语言的母语者各标 160 条来核对。","新提出一个指标时，先证明它和旧指标不是一回事:12% 的条目两项分数相差超过 20 分，并举出具体例子。"],
["2606.08081","Aligned but Not Partner-Specific: How Multimodal LLM Agents Succeed in Reference Games Without Forming Conceptual Pacts","EMNLP 2026 Outstanding Paper Award","A",5,[0,4],1,[1,12,3],"多模态大模型智能体在重复指称游戏里能成功，但靠的是冗长描述，不是和特定搭档共同形成的概念约定。","45 对 GPT-5 与 42 对人类对话相比：人类的词汇重叠在真实搭档中远高于拼接的伪搭档（OR=6.85），智能体两种条件都接近满值，且无显著差别。","伪搭档基线：把两段真实对话按任务条件拼在一起，只拿掉共同历史，从而给“对齐”设了零假设。"],
["2606.09590","Clinically Grounded Privacy Evaluation of Medical LMs","EMNLP 2026 Best Social Impact Paper","A",0,[5],1,[1,4,6,3],"按攻击者实际能知道多少来分级评测医疗语言模型，会发现只凭就诊信息就能套出病人病历和敏感诊断。","用 37.8 万份病历继续预训练一个 9B 模型，按六级已知信息去套取，并用训练内外配对人群比较敏感诊断的 AUROC。","用未进训练集的配对病人作对照，把“记住了”与“猜到了”分开。"],
["2607.01077","Message Passing Enables Efficient Reasoning","COLM 2026 Outstanding Paper","A",0,[7],2,[0,1,9,2],"让并行的推理线程点对点互发消息，比只能分叉再汇合的方式更省上下文、更快。","数独和 3-SAT 上与串行、分叉汇合比较（25×25 数独 72%），LongBench-v2 上两个 Qwen 模型延迟约降 1.7 到 2.2 倍、准确率更高或持平，并给出扩展性证明。","先用公司协作的类比和一个简单定理预测扩展规律，再用实验测指数是否吻合。"],
["2608.12346","Position: The Alignment Community is Unintentionally Building a Censor's Toolkit","ICML 2026 Outstanding Position Paper","A",9,[],3,[3],"现有对齐方法是两用技术，同样的手段可以被国家或模型厂商拿来审查和操纵信息，对齐社区应正面讨论。","按预训练过滤、训练后对齐、推理时控制三段逐一分析误用条件，并引新闻和已有研究中的真实案例。","用一张表按权限、算力、专业门槛、改动深度比较三类手段，再逐节用“用途—误用—现实证据”同一结构写，论证很好跟。"],
["2609.06842","XYBench: Can LLMs Respond Pragmatically to Queries with Misconceptions?","EMNLP 2026 Best Resource Paper","A",3,[4,5],1,[0,1,4,6,2,5],"用户的提问本身带着误解时，最强的大模型也大多照字面回答，很少指出误解并引向真正该做的事。","在 8115 条带误解的提问上评五个模型，用三项指标与社区里的真人回答对比，再加选择题测试和直接告知真实意图的上限实验。","把“会不会选”和“会不会写”分开测：模型在选择题里多半选对，自己生成时却做不到，从而说明问题不在识别。"],
["2610.24157","CoDA: A Human-LM Collaborative Codebook Development Assistant for Domain-Specific Text Annotation","EMNLP 2026 Best Demo Paper Runner-Up","A",2,[0],0,[3,0],"CoDA 让领域专家只审模型判错的例子，就能在约两小时内得到与专家手工编码本效果相当的编码本。","两个真实案例（无家可归青年个案记录、穿山甲社媒帖子）中，用三个模型比较零样本、CoDA、专家三种编码本的 Macro F1，并记录用时和标注条数。","把错误分成“模型没照说明做”和“说明没写对概念”两类，后一类换更好的模型也救不了，题目的必要性一下就清楚。"],
["2612.15599","Are Evaluation Outcomes Artifacts of Design Choices? Lessons from Audit Studies of Generative AI Resume Screening","NeurIPS 2026 Best Paper Runner-Up (Evaluations & Datasets)","A",5,[10,4],7,[1,10,5,16,12],"生成式 AI 评测的结论常常取决于看似合理的设计选择，换一种设计，简历筛选偏见的结论最多有 81% 会改变。","标注 40 篇论文的结论，拆出 46 个设计维度，再把已有论文的选项组合成 762 个反事实评测来跑，并用模型预测结果。","只用同行论文里真实出现过的设计选项来做组合，避开了“你挑的替代方案不合理”的质疑。"],
["2612.24956","WonderEcon: An Interactive LLM-Agent System for Simulating Economies","EMNLP 2026 Best Demo Paper","A",2,[6],4,[12,13,10],"WonderEcon 用大语言模型智能体加上经济规则，模拟一个五市场闭环经济，走势方向合乎经济学常识，人也能进入其中玩。","在加息情景里用四个模型各跑十次，检查六条经济规律的方向是否相符（56 到 60 分，满分 60），另有 33 人的满意度问卷。","把模拟世界冻结后让真人替换其中一个智能体，用同一起点做人与模型的对照。"],
["2402.11005","A Theory of Response Sampling in LLMs: Part Descriptive and Part Prescriptive","ACL 2025 Best Paper","A",5,[7],2,[1,3,2,16],"模型在多个可能选项中取样时，不只反映统计上常见的值，还会系统地偏向它心中的“理想值”，这与人的决策启发式相似。","虚构概念 glubbing 上只改评分方向的对照实验，加 500 个已有概念的二项检验（GPT-4 为 304/444 落在理想一侧），并与前人的人类数据对照。","造一个训练数据里没有的概念，只翻转评分方向，就把先验知识和提示措辞的干扰一起排除。"],
["2405.19261","Faster Cascades via Speculative Decoding","ICLR 2025 Outstanding Paper Honorable Mention","A",0,[7],4,[0,9,2],"把级联和推测解码合成一个框架后，成本与质量的取舍好于单用任何一种。","在 T5 和 Gemma 的大小模型配对上，跨翻译、摘要、推理、代码和问答数据集画质量对延迟、质量对总计算量的曲线，与级联和推测解码比较；另有最优转交规则的推导。","先用一个小实验说明两种旧方法各输在哪里，再用一张表把所有方法写成不同的目标分布。"],
["2406.05946","Safety Alignment Should Be Made More Than Just a Few Tokens Deep","ICLR 2025 Outstanding Paper","A",5,[0],6,[1,14,2,0,4,9],"现有安全对齐往往只改变回答最前面几个词元的分布，这一共同弱点解释了多种越狱和微调攻击。","逐词元比较对齐前后模型的 KL 散度，并做反事实检验：把对齐加深后预填攻击成功率从 42.1% 降到 2.8%，约束前几个词元后有害微调攻击从 88.9% 降到 4.6%。","给许多看似无关的攻击起一个共同的原因名，再用“如果把它改掉会怎样”去检验。"],
["2406.06144","Language Models Resist Alignment: Evidence From Data Compression","ACL 2025 Best Paper","A",7,[5],6,[9,1,2],"语言模型有“弹性”：对齐后再微调，它会更快丢掉对齐分布、退回预训练分布，模型越大、预训练数据越多越明显。","用压缩理论推出归一化压缩率变化与数据量成反比的定理，再用正反向微调损失对比和“先正后负”微调实验检验，并变动模型规模与预训练量。","用串联弹簧（胡克定律）作类比，把抽象定理变成人人能想象的画面，并放在首图。"],
["2406.11011","Data Shapley in One Training Run","ICLR 2025 Outstanding Paper Honorable Mention","A",0,[7,5],8,[9,1,0,3],"把 Data Shapley 按每次梯度更新拆开、在一次训练里累加，就能不重训地算出数据对这个具体模型的贡献，而且几乎不增加开销，因此能用到基础模型预训练。","GPT2-Small 上的吞吐对比（70.5 对常规训练 76.2），与 1000 次排列的蒙特卡洛估计比误差，再加 Pile 上删去负值数据后收敛更快的案例。","把重训版的计算难题重新定义成“一步更新”的局部问题，借线性公理累加，再用梯度点积得到闭式解，概念修正和提速是同一个动作。"],
["2407.10490","Learning Dynamics of LLM Finetuning","ICLR 2025 Outstanding Paper","A",7,[0,5],6,[9,1,4],"用“学一个样本怎样影响另一个样本”的分解，可以统一解释微调中的许多现象。","先推导单步更新对其他回答概率的影响，再在 MNIST 和 Pythia、Qwen1.5 小模型上追踪各类回答的概率变化；按理论提出的改法用模型评审比胜率。","先在手写数字上讲清影响如何累积，再搬到语言模型，并让理论先预测再验证。"],
["2410.02355","AlphaEdit: Null-Space Constrained Knowledge Editing for Language Models","ICLR 2025 Outstanding Paper","A",0,[7],5,[1,2,0,9],"先把参数改动投影到“已保留知识”的零空间再写入模型，就能连续编辑很多条知识而不破坏原有知识。","在 LLaMA3、GPT-J、GPT2-XL 上连续编辑 2000 条，对 Counterfact 和 ZsRE 与七种方法比较，并测通用能力、隐藏表示的偏移和给旧方法加投影后的提升。","每个研究问题配两条编号观察（Obs 1–7），读者只看这七句就能掌握全部实验结论；方法又能做成一行代码插进旧方法。"],
["2410.09103","MaCP: Minimal yet Mighty Adaptation via Hierarchical Cosine Projection","ACL 2025 Best Theme Paper","A",0,[],2,[1,2,0,4],"MaCP 把权重更新投到离散余弦域，分层挑选少量关键频率系数来训练，用更少参数和显存达到或超过现有参数高效微调方法。","在 GLUE、E2E、摘要、指令微调、图像分类和视频文本任务上，与 LoRA、DoRA、VeRA、FourierFT 等比较分数和可训练参数量。","用表 1 把各方法在优化器、梯度、激活三处的显存节省逐项打钩，一眼看出前人只省了一部分。"],
["2411.15640","AfriMed-QA: A Pan-African, Multi-Specialty, Medical Question-Answering Benchmark Dataset","ACL 2025 Best Social Impact Paper","A",4,[3,5],1,[0,6],"AfriMed-QA 是首个大规模、泛非洲、多专科的英语医学问答数据集，LLM 在上面明显不如在美国执照考题上。","30 个 LLM 的选择题准确率（0.17 到 0.79）与 MedQA 对比，加上 379 名评分者的 37,435 条盲评。","由当地医学院和从业者出题并限制每人最多 300 题，再按国家和专科拆开看成绩，让数据集本身就能提出新问题。"],
["2502.00640","CollabLLM: From Passive Responders to Active Collaborators","ICML 2025 Outstanding Paper","A",0,[3,6],5,[1,2,0,4,12,6,11,3],"用模拟的后续对话估计一条回复的长期贡献，并以此做强化微调，能把被动应答的模型变成会主动追问和建议的协作者。","三个模拟多轮任务上的任务分、token 数和交互性评分，加上 201 人参与的写作用户研究。","模拟环境里先证明机制，再请真人用同一模型完成写作，并每三轮打一次分，看得出体验随轮次怎样变化。"],
["2502.01926","Fairness through Difference Awareness: Measuring Desired Group Discrimination in LLMs","ACL 2025 Best Paper","A",3,[9,5],3,[0,1,10],"公平不等于对所有群体一视同仁；模型应当在该区分时区分，而现有公平基准和去偏方法往往忽视甚至损害这种能力。","梳理 37 个已有公平基准，自建八个基准共 16000 题，在十个模型上比较旧基准、模型能力和四种去偏提示的影响。","先把基准分成描述性、规范性、相关性三类，再据此清点 37 个旧基准，缺口就从一张表里自己显现出来。"],
["2502.11089","Native Sparse Attention: Hardware-Aligned and Natively Trainable Sparse Attention","ACL 2025 Best Paper","A",0,[5],5,[1,0,2],"NSA 是一种能从头训练、按硬件特点设计的稀疏注意力，性能不低于全注意力，长序列上训练和推理都快得多。","同一 27B 混合专家结构各预训练一个 NSA 和全注意力模型，比九项通用基准、LongBench、AIME，并在 A100 上测速度。","动手设计前先用一节逐条拆穿现有方法的两个“错觉”，每条失败原因都变成后面的一条设计要求。"],
["2502.12065","Autoformalization in the Wild: Assessing LLMs on Real-World Mathematical Definitions","EMNLP 2025 Best Resource Paper","A",4,[5,0],1,[0,2,5,1],"把真实世界的数学定义翻成形式语言比现有基准难得多，结构化改进和补充形式库定义能帮上忙。","新建维基和arXiv两个定义集，与miniF2F对比三个模型的语法检查通过率，并对错误人工分类后逐项试改进办法。","先把失败的输出按错误类型分好类，再针对每类错误设计改进办法。"],
["2502.14083","Are Rules Meant to be Broken? Understanding Multilingual Moral Reasoning as a Computational Pipeline with UniMoral","ACL 2025 Best Resource Paper","A",4,[3,5],1,[0,10],"UniMoral 用六种语言统一标注了道德推理从情境到后果的全过程，可用来检验模型，而现有模型在这些任务上仍然吃力。","Prolific 众包标注六种语言的情境，再让三个约 8B 以下的模型做四项任务，比较语言、线索和情境来源。","先从心理学理论画出推理流程，再让每个标注字段和每项任务对应流程中的一步。"],
["2502.15612","LaTIM: Measuring Latent Token-to-Token Interactions in Mamba Models","ACL 2025 Outstanding Paper","A",0,[5],2,[1,2,0,3],"LaTIM 把 Mamba 的前向计算拆成逐词元的贡献，能像看注意力图那样看清它在处理哪些词。","在有标准答案的复制任务上算忠实度，在机器翻译上算词对齐错误率，与三种已有方法比较，再用检索任务做案例观察。","先选“正确答案就是一条对角线”的复制任务来验证解释方法，再走向没有标准答案的真实任务。"],
["2503.00151","Palm: A Culturally Inclusive and Linguistically Diverse Dataset for Arabic LLMs","ACL 2025 Best Resource Paper","A",4,[3,5],0,[0,4,6],"PALM 由 44 位阿拉伯世界研究者历时一年手工写成，覆盖全部 22 个阿拉伯国家和多种方言，可用来训练也可用来评测文化能力。","17,411 条人工指令的构成统计与流程说明，加 18 个模型在 1,926 条测试上的模型评委打分，并用人工评分核对（Pearson 0.76，ICC 0.78）。","把标注者全部列为作者，配 100 页指南、每周会议和至少两人互审，让社区共建既公平又可查。"],
["2503.14481","Don't lie to your friends: Learning what you know from collaborative self-play","COLM 2025 Outstanding Paper","A",0,[7,5],2,[1,0,2,9],"让几个工具不同的智能体合作答题、只按集体答对给奖励，模型就能学会何时查资料、何时表示没把握，并用到单独作答上。","用Gemma2-9B在四个问答集上比较答题F1、查询率和两种校准，另有隐去或公开同伴身份的对照和博弈论证明。","先用小博弈推出什么条件下才学得到想要的行为，再照条件设计实验，并用公开同伴身份的对照拆掉机制来检验。"],
["2503.21073","Shared Global and Local Geometry of Language Model Embeddings","COLM 2025 Outstanding Paper","A",5,[0],7,[1,14,3],"同一家族的语言模型，词嵌入的整体朝向和局部几何都很相似；因此可以用一个线性变换把小模型的引导向量搬到大模型上用。","GPT2、Llama3、Gemma2 三个家族内两两比较：词元距离矩阵的相关、局部线性重构权重的余弦相似、内在维度的相关；再用搬运后的引导向量改变 Llama3-8B 的行为倾向和 GPT2 的毒性。","先用几种独立的几何量反复确认同一个现象，最后给出一个小而实用的应用，证明这个现象不只是好看。"],
["2504.05410","Fast Controlled Generation from Language Models with Adaptive Weighted Rejection Sampling","COLM 2025 Outstanding Paper","A",0,[7],5,[0,2,9,1],"自适应加权拒绝采样不用逐个检查词表就能满足约束，并给出低方差的无偏权重来纠正分布偏差，既快又准。","在五个受约束生成任务上与基座、逐词屏蔽、采样后验证和扭曲SMC比准确率与运行时间，并证明权重无偏。","把采样过程中本来就产生的拒绝次数拿来当无偏权重的估计，几乎不多花计算。"],
["2504.07096","OLMoTrace: Tracing Language Model Outputs Back to Trillions of Training Tokens","ACL 2025 Best Demo","A",2,[],10,[3,6,4,8],"第一个能在几秒内把模型输出逐字追到完整的万亿级训练数据的系统。","对98段真实对话测得平均延迟4.46秒，用一位专家和模型评委检查文档相关度，再给三个使用案例。","先用一位专家打分校准模型评委（相关0.73），再用评委反复调系统参数，省人力又有交代。"],
["2504.13837","Does Reinforcement Learning Really Incentivize Reasoning Capacity in LLMs Beyond the Base Model?","NeurIPS 2025 Best Paper Runner-Up","A",5,[],3,[1,0,2,3],"现有的可验证奖励强化学习主要提高采样效率，没有带来基座模型之外的新推理能力，反而常常缩小可解题的范围。","在数学、代码、视觉推理多个基准上比较基座与强化学习后模型的 pass@k 曲线，k 最大到 1024，并辅以可解题覆盖和困惑度分析。","换一个指标（大 k 的 pass@k）就把平均表现和能力上限分开，直接检验了一个流行信念。"],
["2504.14194","Meta-rater: A Multi-dimensional Data Selection Method for Pre-training Language Models","ACL 2025 Best Theme Paper","A",0,[4],4,[1,2,0],"把25个质量分数用小代理模型学到的权重合成一个分数来选预训练数据，比任何单一维度的选法都好。","同样30B词元从头训1.3B模型，下游平均准确率47.01，对随机43.78、最强单一打分器46.16；3.3B和7.2B只与随机采样比。","把“怎么加权”变成回归问题：先训256个小代理模型得到（权重，损失）数据点，再在回归模型上便宜地搜最优权重，并单列一张算力账。"],
["2504.15266","Roll the dice & look before you leap: Going beyond the creative limits of next-token prediction","ICML 2025 Outstanding Paper","A",5,[3,0],11,[1,2,0],"在需要先整体构思的开放任务上，逐词预测的训练偏短视，多词同时预测和在输入端加随机种子能产生更多样、更新颖的结果。","四个可精确打分的小型图任务上，微调 Gemma 2B、GPT-2 和扩散模型，比较新颖、连贯且不重复的生成比例，再加摘要任务的小规模探索。","把含糊的“创造力”换成一个能数出来的比例，并让每个小任务都对应一种现实中的思维跳跃。"],
["2505.06708","Gated Attention for Large Language Models: Non-linearity, Sparsity, and Attention-Sink-Free","NeurIPS 2025 Best Paper","A",5,[0,1],11,[1,2,0],"在注意力输出后加一个按头区分的sigmoid门，能稳定提高性能和训练稳定性，并消除注意力沉没现象。","在15B混合专家和1.7B稠密模型上训练30多种变体，比困惑度和基准分，再改门的位置、稀疏度和是否依赖查询来验证原因。","每个解释都配一个反向实验：把门改成不稀疏或与输入无关，看增益和沉没现象是否随之消失或回来。"],
["2505.09338","Llama See, Llama Do: A Mechanistic Perspective on Contextual Entrainment and Distraction in LLMs","ACL 2025 Outstanding Paper","A",5,[0],7,[1,14,2,0],"只要某个词在上下文里出现过，哪怕是随机词，模型都会抬高它的输出概率；这种“上下文夹带”由一小组注意力头承担，关掉后效应大减。","LRE 数据上四种上下文条件的 logit 变化（配对 t 检验 p<0.0001），加可微掩码找出 3–10% 的头并置零后效应消退、其他能力只降 0.2–3%。","用“随机单词”这一极端对照，把语义解释一次排除，再用反事实条件证明语义仍能调节大小。"],
["2505.10465","Superposition Yields Robust Neural Scaling","NeurIPS 2025 Best Paper Runner-Up","A",7,[5],6,[12,1,9],"表示叠加（特征比维度多）是规模定律的重要来源：强叠加时损失大致与模型宽度成反比，真实大模型也符合。","用权重衰减在玩具自编码器里调节叠加程度并扫描维度和频率分布，再测四族开源模型的向量重叠和损失指数（0.91±0.04）。","找到一个旋钮（权重衰减的正负）能单独调节要研究的因素，再把玩具模型的预测拿到真实模型上核对。"],
["2505.12158","The AI Gap: How Socioeconomic Status Affects Language Technology Interactions","ACL 2025 Best Social Impact Paper","A",6,[4,5],1,[10,8,5],"社会经济地位不同的人，使用语言技术的频率、用途、说话方式和话题都有系统差别。","在Prolific上问卷调查1000人，收集6482条真实提示词，用卡方检验和自助重采样比较三个阶层。","既问使用习惯又收集最近十条真实提示词，让自我报告和实际语言互相印证。"],
["2506.12229","Infini-gram mini: Exact n-gram Search at the Internet Scale with FM-Index","EMNLP 2025 Best Paper","A",2,[5],2,[0,8,4,3],"用 FM-index 可以把索引压到原文的 44%，使 PB 级语料也能做精确字符串搜索，并由此查出许多核心基准已被网络语料严重污染。","与 SDSL 实现比较建索引的时间和内存，实际索引 83TB 文本并测查询延迟，再对 24 个基准做 50 字符重叠的污染率统计。","工具论文不只报速度，还用它做一个以前做不起的大规模分析，并把结果做成持续更新的公开榜。"],
["2509.22703","AccessEval: Benchmarking Disability Bias in Large Language Models","EMNLP 2025 Social Impact Award","A",3,[4,5],1,[0,1,4,6],"问题里一旦提到残障，模型的回答往往语气更负面、更多刻板印象、事实错误更多。","21 个模型回答成对的中性问题和残障问题，比较语气、社会评价和事实错误；用人工标注核对评审模型。","把同一问题写成中性版和残障版，只变一个因素；先用人工标注验证评审模型再放大。"],
["2510.22954","Artificial Hivemind: The Open-Ended Homogeneity of Language Models (and Beyond)","NeurIPS 2025 Best Paper","A",4,[5],1,[0,6,4],"语言模型在开放式问题上高度趋同：同一模型反复给相似回答，不同模型之间也很像。","70 多个模型在 100 个开放问题上各生成 50 个回答，用嵌入相似度衡量；另收集 31,250 条人工评分，比较奖励模型与人的一致程度。","首图只用“写一个关于时间的比喻”这一题，把几十个模型的回答聚成两团，效应一眼可见。"],
["2601.01828","Emergent Introspective Awareness in Large Language Models","arXiv 2026","B",5,[0],10,[14,1,4,3],"当前大模型有一点功能意义上的内省能力，能察觉并说出被人为注入到激活里的概念，但很不稳定。","往激活里注入已知概念向量，看模型自述是否随之改变，配上无注入对照；四类实验都跨多个 Claude 模型，最好的模型约两成试次成功。","先把“内省”拆成准确、有因果依据、不经输出、有元认知表征四条标准，再说明每个实验检验了哪条、哪条没检验到。"],
["2601.08584","Ministral 3","arXiv 2026","B",1,[0],8,[0,2],"借助较大的 Mistral Small 3.1 剪枝和蒸馏，用 1 到 3 万亿词元就能训出有竞争力的小模型。","在多项通用、数学、代码、多语和多模态基准上，与同尺寸的 Qwen3 和 Gemma 3 比较；另做教师选择的消融。","把没用的尝试也写出来：更强的教师不一定更好，并给出对比。"],
["2601.18734","Self-Distilled Reasoner: On-Policy Self-Distillation for Large Language Models","arXiv 2026","B",0,[5],4,[1,2,0,9],"同一个模型看过标准解答后可以当自己的老师，在自己的采样上做逐词蒸馏，用少得多的词元达到或超过强化学习的效果。","在 Qwen3 的 1.7B、4B、8B 上，用 AIME24、AIME25、HMMT25 的 12 次采样平均准确率与 SFT、GRPO 比较，并对散度、截断、生成长度等做消融。","用一张“四个性质”对照表定位方法：在线数据、密集信号、低采样成本、无需外部老师，读者一眼看出空格在哪里。"],
["2601.20802","Reinforcement Learning via Self-Distillation","arXiv 2026","B",0,[5],3,[0,2,9],"让模型看着反馈当自己的老师再蒸馏回去，样本效率和最终准确率都高于只用分数的强化学习。","在科学推理、工具使用和代码题上与调过参的 GRPO 等比较，报告多种子结果；另做模型规模、反馈内容和测试时训练的实验。","让同一个模型既当学生，又当看过反馈的老师，省掉外部教师；再用一张表按两个维度给方法定位。"],
["2602.06036","DFlash: Block Diffusion for Flash Speculative Decoding","arXiv 2026","B",0,[],4,[1,2,0],"用一个小型块扩散模型一次性并行起草多个词元，再由大模型验证，能在不损质量的前提下把推理提速数倍，明显快于 EAGLE-3。","在 Qwen3 与 LLaMA-3.1 上跨数学、代码、对话任务比较加速比和平均接受长度，并在真实推理框架中按并发度测吞吐，逐项消融设计。","一句“目标模型最清楚”点明核心想法，再用起草耗时公式说明为什么并行起草可以用更深的草稿模型。"],
["2602.08234","SkillRL: Evolving Agents via Recursive Skill-Augmented Reinforcement Learning","arXiv 2026","B",0,[],2,[0,2,1,3],"把成败轨迹提炼成分层技能库，并让技能库在强化学习中随策略一起更新，智能体成绩高于存原始轨迹的记忆方法和普通强化学习。","ALFWorld成功率89.9%对GRPO的77.6%，WebShop 72.7%对66.1%，七个搜索问答平均47.1对43.1，另有四项消融。","自建“现成记忆方法+同一RL算法”的混合基线，把增益归到技能抽象上，而不是归到有没有用强化学习。"],
["2602.12670","SkillsBench: Benchmarking How Well Agent Skills Work Across Diverse Tasks","arXiv 2026","B",3,[5,4],1,[1,0,2,8],"给代理配上人工整理的技能包，平均通过率能提高约 17 个百分点，但不同配置和领域差别很大，因此要用成对评测来量。","87 个容器化任务、18 种模型与框架组合，在有无技能包两种条件下各跑三次，由确定性测试判定通过与否。","不问“模型多强”，而问“加了这个东西后同一任务差多少”，用成对设计把外加物的作用单独量出来。"],
["2603.25158","Trace2Skill: Distill Trajectory-Local Lessons into Transferable Agent Skills","arXiv 2026","B",0,[5],3,[0,2,1,3],"把大量执行轨迹并行分析后一次性合并成一份技能文件，可以得到更好、且能跨模型规模、模型家族和分布外任务迁移的 agent 技能。","SpreadsheetBench 等基准上与无技能、人写技能、参数知识技能对比（3 个种子），并在同一轨迹池里单独对比并行合并与顺序编辑、检索式记忆、单次调用分析。","把每个设计选择都放在同一轨迹池、同一框架下和它的自然替代方案单独比一次，再另做整系统对比。"],
["2603.28052","Meta-Harness: End-to-End Optimization of Model Harnesses","arXiv 2026","B",0,[2,5],3,[0,2,1,3],"让编程智能体读到以往所有候选的代码、得分和运行记录，它就能自动改进包在模型外面的程序，效果超过人工设计。","在文本分类、检索辅助数学推理和终端编程三类任务上与人工设计和文本优化方法比较；消融显示去掉运行记录后最好成绩从 56.7 降到 41.3 或 38.7。","用一张表比较各方法每步能看到多少信息（几千到几万对千万词元）,一眼就说清了新在哪里。"],
["2604.07729","Emotion Concepts and their Function in a Large Language Model","arXiv 2026","B",5,[0],7,[15,14,3],"Claude Sonnet 4.5 内部有情绪概念的线性表征，这些表征会因果地影响它的偏好和失当行为。","从 171 个情绪词的故事里提取向量，先看它与偏好的相关，再用同一批向量做引导：与偏好变化相关 r=0.85；“绝望”向量把勒索率从 22% 提到 72%，“平静”向量把它降到 0。","先证明表征与行为相关，再引导同一批向量看行为变不变，并明确写出不主张模型有主观感受。"],
["2604.13016","Rethinking On-Policy Distillation of Large Language Models: Phenomenology, Mechanism, and Recipe","arXiv 2026","B",5,[0],7,[1,2,14],"同策略蒸馏能否成功取决于师生思维方式是否相容、老师是否有真正的新能力，其机制是高概率词元的逐步对齐。","在 Qwen 和 DeepSeek 两个系列里只换老师做对照训练，加上反向蒸馏和只训练重叠词元的消融，在三个数学竞赛集上比较。","按现象、机制、处方三层推进，并用反向蒸馏一个实验同时检验两个条件。"],
["2605.23904","SkillOpt: Executive Strategy for Self-Evolving Agent Skills","arXiv 2026","B",0,[5],2,[0,2,3],"像训练权重那样有步长、有验证地修改技能文本，可以稳定胜过人写和一次生成的技能。","7 个模型、6 个基准、不同执行框架下与 6 类基线比较，并逐一拿掉编辑预算、验证关卡等部件。","把类比落到实处：学习率对应编辑预算，验证集对应接受关卡，每个对应都能单独消融。"],
["2606.19348","DeepSeek-V4: Towards Highly Efficient Million-Token Context Intelligence","arXiv 2026","B",1,[0,2],8,[0,6,10,3],"混合压缩注意力等架构改动让百万 token 上下文的推理成本大幅下降，同时模型在开放模型中达到最好水平。","估算的单 token FLOPs 与 KV 缓存曲线，加上约二十项公开基准与闭源、开源模型的对比，以及内部写作、办公和代码任务的评测。","图 1 把能力柱状图和成本曲线并排放，一眼交代「一样强而且便宜得多」；正文也直说落后最前沿闭源模型约 3 到 6 个月。"],
["2607.02770","Gemma 4 Technical Report","arXiv 2026","B",1,[2],8,[0,6],"Gemma 4 是一组开放权重的多模态模型，在理科、多模态和长上下文上比上一代明显提升，人评成绩接近更大的开放模型。","与 Gemma 3 在约二十多个静态基准上对比，并给出 Arena 人评 Elo（31B 为 1451±8）与其他开放模型对照。","Arena 表把总参数、激活参数、Elo 和置信区间并排，让“小但接近大模型”一眼可见。"],
["2607.15495","Verbalizable Representations Form a Global Workspace in Language Models","arXiv 2026","B",5,[0],2,[14,15,2,1,3,4],"语言模型内部有一小部分表征，在功能上像全局工作空间：能说出来、能被调用、能参与推理。","提出雅可比透镜找出这类表征，再对五条性质分别做替换、引导和消融；例如替换中间概念后答案跟着改变的比例为 54% 到 70%。","把一个模糊的大理论拆成五条可检验的性质，每条配一个因果实验，并标明哪些解读是推测。"],
["2501.00656","2 OLMo 2 Furious","arXiv 2025","B",1,[0,4],9,[0,2,1],"OLMo 2 连同数据、代码和训练日志全部公开，靠更稳的训练和后期换入高质量数据，用较少算力达到同级开放权重模型的水平。","在十个基础评测和另一组指令评测上与同规模模型比分数和训练算力，并用一系列训练稳定性和中期数据配比的对照实验支持做法。","事先把评测分成开发集和留出集并公开说明哪些没看过，让读者能判断配方有没有对着考题调。"],
["2501.12599","Kimi k1.5: Scaling Reinforcement Learning with LLMs","arXiv 2025","B",1,[0,2],9,[0,2],"不用树搜索、价值函数和过程奖励，只靠拉长上下文和改进策略优化的强化学习，也能训出推理水平接近 o1 的多模态模型。","在数学、代码和视觉基准上与 o1 等模型比分数，并用较小模型的训练曲线说明回答越长准确率越高。","把“没有用什么”讲清楚：先论证树搜索可以摊平成长上下文里的隐式搜索，再顺着这一点删掉复杂部件。"],
["2501.12948","DeepSeek-R1: Incentivizing Reasoning Capability in LLMs via Reinforcement Learning","arXiv 2025","B",1,[0,5],3,[1,2,0,4,6,3],"不靠人工标注的推理过程，只用强化学习奖励答案对错，就能让大模型长出自我反思、验证等推理行为，并在数学、代码、理科题上超过监督微调的对应模型。","R1-Zero 训练中 AIME 2024 pass@1 从 15.6% 升到 77.9%、回答长度同步变长；R1 各阶段检查点在 21 项左右基准上的逐阶段对照，附录再与 o1、GPT-4o、V3 等比较并做蒸馏。","专设一节写“没成功的尝试”(过程奖励模型、蒙特卡洛树搜索),并说明小基座失败过，让复现者少走弯路。"],
["2501.13956","Zep: A Temporal Knowledge Graph Architecture for Agent Memory","arXiv 2025","B",2,[5],0,[0,4],"用带时间信息的知识图谱给智能体做记忆层，在 DMR 上略胜 MemGPT，在更难的 LongMemEval 上准确率最多提高 18.5%，延迟降低约 90%。","DMR 上 94.8% 对 MemGPT 的 93.4%(后者引自原论文);LongMemEval 上与“把整段历史全塞进上下文”的基线比准确率、延迟和词元数。","先在通行基准上报成绩，随即写清这个基准为什么不够用，再换更难的基准，评测选择的理由很透明。"],
["2501.14249","Humanity's Last Exam","arXiv 2025","B",3,[4],1,[0,4,6],"现有学术基准已被刷满，HLE 用 2,500 道专家出的前沿题重新拉开差距，最强模型仍然准确率低且过度自信。","8 个前沿模型的准确率（2.7%–13.4%）和校准误差（73%–89%），以及与旧基准饱和情况的对照图。","投稿前先过模型难度关，再过两轮专家审，发布后还开悬赏纠错和抽样审计，把质量控制写成可查的流水线。"],
["2501.19393","s1: Simple test-time scaling","arXiv 2025","B",0,[4,1,5],11,[0,2,1,4],"只用 1000 条精选样本做监督微调，再在解码时强行控制思考长度，就能得到强推理和随算力上升的表现。","在 AIME24、MATH500、GPQA 上与 o1-preview 等比较，并用数据挑选和长度控制两组消融支撑。","用一句“最简单的办法是什么”统领全文，并先定义可控、斜率、最高分三个指标，再拿它们去比不同做法。"],
["2502.02737","SmolLM2: When Smol Goes Big -- Data-Centric Training of a Small Language Model","arXiv 2025","B",1,[4,5],8,[1,2,0,4],"小模型的成绩主要靠数据：用约 11 万亿词元、分阶段手调配比并补上三套新数据,1.7B 的 SmolLM2 超过 Qwen2.5-1.5B 和 Llama3.2-1B 等同级模型。","每套候选数据在相同配置下训练小规模消融模型比较；基座与指令版在十余个公开基准上与同尺寸模型对比，含训练中未监看的基准。","坦白写出每个训练阶段看到了什么、因此改了什么配比，把“手工调方子”记录成可复查的决策日志。"],
["2502.05171","Scaling up Test-Time Compute with Latent Reasoning: A Recurrent Depth Approach","arXiv 2025","B",0,[5],3,[0,1,2,3],"让模型在潜空间里反复运行同一个循环模块，就能在测试时按需加大计算量并提高推理成绩，不必多生成文字。","从零训练一个 3.5B 参数、约 8000 亿词元的模型，展示基准成绩随循环次数上升，并与 1800 亿词元的非循环对照比较。","把两次失败的大规模训练画出来并解释原因，比只报最终成功更有用。"],
["2502.09992","Large Language Diffusion Models","arXiv 2025","B",1,[0,5],3,[0,1,2,3],"从头训练的 8B 掩码扩散语言模型也能具备大模型的核心能力，成绩接近 LLaMA3 8B，说明这些能力不必靠自回归。","同数据的自回归基线扩展曲线（六个任务），15 个左右标准基准上和 LLaMA 等比较，再加 496 对古诗的正背逆背测试。","把一个被当成常识的前提改写成一句可以检验的问句，再把它拆成可扩展、上下文学习、指令跟随三项逐一作证。"],
["2502.12110","A-MEM: Agentic Memory for LLM Agents","arXiv 2025","B",2,[0],2,[0,2],"会自己建笔记、连线并更新旧笔记的记忆系统，在六个基础模型上好于已有记忆方法。","在长对话问答 LoCoMo 上用六个模型与四种方法比较，补充 DialSim；分别去掉连线和更新两个部件。","借一套成熟的人类笔记法当设计蓝图，每条原则对应一个可消融的模块。"],
["2502.16982","Muon is Scalable for LLM Training","arXiv 2025","B",0,[1,2,5],9,[1,2,0,9],"给Muon加上权重衰减并按矩阵形状调整更新幅度，就能用于大规模预训练，算力效率约为AdamW的两倍。","399M到1.5B五个规模的损失对算力拟合曲线显示约需52%算力，再用5.7T词元训出16B混合专家模型与同规模模型比。","先花力气把对手AdamW调到最好，再让新方法直接沿用对手的超参数，使优势更可信。"],
["2503.09516","Search-R1: Training LLMs to Reason and Leverage Search Engines with Reinforcement Learning","arXiv 2025","B",0,[5],2,[0,2,3],"只用最终答案对错作奖励，强化学习就能教会模型在推理中自己多轮调用搜索，问答效果超过各种检索增强基线。","7 个问答数据集、同一检索器和语料下与直接回答、检索增强、工具调用、监督微调等基线比较；另做遮蔽检索词元、不同强化学习算法、检索条数的消融。","先列出三个具体难点，再逐个给出最小设计；其中“不对检索来的文字计算损失”用消融直接证明有用。"],
["2503.13657","Why Do Multi-Agent LLM Systems Fail?","arXiv 2025","B",4,[5,3],5,[5,6,4,3],"多智能体系统的失败可以归为 14 种模式、3 大类，很多出在系统设计上。","专家用扎根理论分析 150 条轨迹建立分类（κ=0.88），再用校准过的模型标注者扩到 7 个框架的 1,642 条轨迹；另在 AG2（数学题）和 ChatDev（编程）上各试两种改法，成功率多有上升，幅度从不到 1 个到 15.6 个百分点。","先少量人工扎根编码，再反复核对一致性，最后用与人校准过的模型标注者扩大规模。"],
["2503.14476","DAPO: An Open-Source LLM Reinforcement Learning System at Scale","arXiv 2025","B",0,[2,4],5,[2,0,3],"四项改动让GRPO式强化学习在长推理上稳定有效，32B基座在AIME 2024达到50分，并公开整套系统。","从朴素GRPO的30分起逐项加技术直到50分，并给出熵、长度等训练曲线。","一张逐项累加的表（30、36、38、41、42、50）让读者一眼看到每个改动值多少分。"],
["2503.20783","Understanding R1-Zero-Like Training: A Critical Perspective","arXiv 2025","B",5,[0,1],3,[1,2,0,4,9,3],"R1-Zero 式训练的成绩有一部分来自基座模型的预训练偏向，GRPO 里还有一个会把错误答案越拉越长的优化偏差；去掉两个归一化项（Dr. GRPO）即可修正，且不损失推理成绩。","6 个基座在 500 道 MATH 题上的作答、探索和自我反思统计；GRPO 与 Dr. GRPO 的训练曲线对照（含逐项消融和 3 次独立运行）;最终 7B 模型在 AIME 2024 上得 43.3%。","把流行现象拆成“基座本来就会的”和“训练目标造成的假象”两半，再用几行代码的改动验证，诊断与修法一一对应。"],
["2504.08066","The AI Scientist-v2: Workshop-Level Automated Scientific Discovery via Agentic Tree Search","arXiv 2025","B",2,[6],5,[3,6,13],"AI Scientist-v2 能端到端自动做研究，并产出第一篇完全由 AI 生成、通过同行评审门槛的研讨会论文。","向 ICLR 2025 ICBINB 研讨会盲投 3 篇全自动稿件，1 篇均分 6.33 过线，另加作者对三篇稿件和代码的内部审查。","把系统放进真实评审流程，并附上自己找出的错误（训练测试约 57% 重叠、图注说错），让读者能自己判断质量。"],
["2504.19413","Mem0: Building Production-Ready AI Agents with Scalable Long-Term Memory","arXiv 2025","B",2,[0,5],0,[0,4],"给智能体加一层会自动抽取、合并、检索要点的长期记忆（Mem0）,在 LOCOMO 上胜过现有记忆系统，且比塞入全部历史快得多、省得多。","LOCOMO 的 10 段长对话上，与 A-Mem、LangMem、Zep、OpenAI 记忆、多种检索设置和全上下文比较 F1、BLEU、模型评委分、词元数和延迟。","同时报准确率、词元开销和 p50/p95 延迟，把“准一点还是快很多”的取舍直接摆给要部署的人看。"],
["2505.09388","Qwen3 Technical Report","arXiv 2025","B",1,[0],4,[0,2],"Qwen3 把思考与非思考模式合进同一个模型，并在代码、数学、agent 等基准上达到可与更大的 MoE 和闭源模型竞争的水平。","预训练 15 个基准、后训练约 23 项基准上与 DeepSeek、Llama-4、Gemma-3、o1、Gemini 2.5 等的对照表。","在讨论里用一张分阶段表如实展示融合后难题成绩下降，并说明为什么接受这个取舍。"],
["2505.10468","AI Agents vs. Agentic AI: A Conceptual Taxonomy, Applications and Challenges","arXiv 2025","B",8,[],3,[],"AI Agents 和 Agentic AI 是两种不同的设计范式，应当分开定义和分析。","文献综述加多张逐维对比表，没有实验。","遇到两个常被混用的词，用同一组维度逐项对照，读者很快看出差别。"],
["2506.08872","Your Brain on ChatGPT: Accumulation of Cognitive Debt when Using an AI Assistant for Essay Writing Task","arXiv 2025","B",6,[5],0,[11,1,7,4,6,10],"写文章时靠大模型的人，脑区连接最弱、最记不住自己写的内容、归属感也低，长期可能积累“认知债”。","54 人分三组写三次作文并记录脑电，18 人参加第四次换工具；配合访谈、文本分析、两位教师和模型评分。","加一次交换工具的实验，把“用过工具的人离开工具后怎样”单独拿出来看，再用脑电、引文回忆、访谈互相印证。"],
["2506.13131","AlphaEvolve: A coding agent for scientific and algorithmic discovery","arXiv 2025","B",2,[0,5],9,[3,2,0,12],"AlphaEvolve 让大模型反复改代码、用自动评测筛选，能在开放数学问题和谷歌的计算基础设施上找到比已知更好的算法。","可独立核验的新结果：14 种矩阵乘法规模的纪录改进、五十多个数学构造问题中约两成刷新已知最好，以及已上线的调度、内核优化实测。","选了“答案一查便知对错”的问题：新算法本身就是证据，读者无需相信系统，只需验算结果。"],
["2507.19457","GEPA: Reflective Prompt Evolution Can Outperform Reinforcement Learning","arXiv 2025","B",0,[],3,[0,2,1,3],"让模型用自然语言反思少量轨迹来改提示词，再配合帕累托选择，可以用少得多的采样超过GRPO强化学习。","Qwen3-8B在六个任务上的总分54.85对GRPO的48.91，采样数约1.8千到7千对2.4万；GPT-4.1 Mini上又与MIPROv2、TextGrad、Trace比。","横轴画采样次数、纵轴画成绩，把“更省”和“更好”放进同一张图；并直接展示学到的提示词全文。"],
["2508.15487","Dream 7B: Diffusion Large Language Models","arXiv 2025","B",1,[0],9,[0,2,3],"Dream 7B 是当时最强的开放扩散语言模型，用自回归权重初始化和词元级噪声重排训练，通用能力接近同规模自回归模型，规划任务更强。","十余个基准上与 LLaDA 8B、Qwen2.5 7B、LLaMA3 8B 同协议比较，外加 Countdown、数独、行程规划三类规划任务。","把对手的权重当起点：用 Qwen2.5 初始化扩散模型，只用约四分之一的训练词元就超过从零训练的 LLaDA。"],
["2509.04664","Why Language Models Hallucinate","arXiv 2025","B",7,[9],6,[9,3],"语言模型产生幻觉，是因为训练的统计目标必然带来错误，而主流评测又奖励猜测、惩罚说不知道。","把生成归约为判断对错的二分类，证明错误率下界；再清点十个主流评测，发现几乎都不给“不知道”分数。","先用考试蒙题的类比说清直觉，再给定理，最后落到一条可执行的评分改法。"],
["2512.02556","DeepSeek-V3.2: Pushing the Frontier of Open Large Language Models","arXiv 2025","B",1,[0],5,[0,2],"DeepSeek-V3.2 靠稀疏注意力、扩大的强化学习和大规模合成智能体任务，让开放模型的推理表现与 GPT-5 相当，智能体能力差距明显缩小。","约十八项推理、代码、搜索和工具基准上与闭源及开放模型比较，加上 IMO、IOI 等竞赛成绩和合成任务的强化学习对照。","引言先列三处短板，正文三项技术一一对应，并专门设“对等评测”一节证明省算力没有掉性能。"],
["2412.10999","Cocoa: Co-Planning and Co-Execution with AI Agents","CHI 2026 Best Paper","C",2,[6],0,[11,13,7,5,1,8],"让用户和智能体在同一份可编辑计划里交替进行共同规划与共同执行，能提高可操控性而不牺牲易用性。","16 名研究者的被试内实验（同一智能体的聊天界面作基线），可操控性评分中位数 4 对 3（p=0.005），加 7 人七天的实地部署。","形成性研究、系统、实验室对照、实地部署四步接力：实验室里没人把步骤留给自己，就用一周部署去查这是不是实验环境造成的。"],
["2504.13587","RAG Without the Lag: Interactive Debugging for Retrieval-Augmented Generation Pipelines","CHI 2026 Best Paper","C",2,[6],0,[7,11,5,8],"raggy 把检索增强流程的组件和实时调试界面连在一起，省去改参数后的长时间重建索引，也让作者看清了老手怎样调试。","先访谈 6 位从业者定设计目标，再让 12 位有经验的工程师边做边说完成任务；平均 71.3% 的参数改动原本需要重建索引。","工具既是产物也是探针：借它让老手把平时看不见的调试顺序做出来，得到“先查检索再查生成”这样的行为发现。"],
["2504.19611","Scene2Hap: Generating Scene-Wide Haptics for VR from Scene Context with Multimodal LLMs","CHI 2026 Best Paper","C",2,[6],0,[11,6,7,1,5],"Scene2Hap 用多模态大模型推断 VR 场景里每个物体的语义和材料，再配合物理启发的振动传播，就能自动为整个场景生成可信的振动触觉。","三个各 10 人的用户研究：在线评推断正确性、实验室比较三种传播条件、完整场景体验加访谈；另把材料参数和文献值对照。","三项研究对着系统的三个环节：先验推断对不对，再单独验传播有没有用，最后看整体体验。"],
["2505.17557","Novobo: Supporting Teachers' Peer Learning of Instructional Gestures by Teaching a Mentee AI-Agent Together","CHI 2026 Best Paper","C",2,[6],0,[13,7,5,3],"让人工智能扮演需要教师指点的新手，能促使教师在一起评价、示范和解释，把难以言说的课堂手势经验说出来、做出来。","10 组共 30 位教师各用约 45 分钟，再做焦点小组；作者按知识转化框架分析视频片段，并对访谈做主题分析。","用现成理论给每个交互阶段的行为打标签（说出、观察、整合），再配一段典型场景描写，零散的录像就有了可比的结构。"],
["2509.13588","CoBRA: Programming Cognitive Bias in Social Agents Using Classic Social Science Experiments","CHI 2026 Best Paper","C",2,[0],5,[1,0,14,12,3],"CoBRA 用经典社会科学实验来量出并调节代理的认知偏差，比自然语言人设更一致，也能按数值精细控制。","先做小实验说明人设描述在四个模型上不一致，再在八个实验范式上测跨模型、跨温度、跨推理模式的一致性和可控性，最后重演情绪传染实验。","把已被反复验证的经典实验当成校准仪器：一个范式用来调，另一个范式用来验。"],
["2510.00361","Attribution Gradients: Incrementally Unfolding Citations for Critical Examination of Attributed AI Answers","UIST 2026 Honorable Mention","C",0,[2,6],4,[11,1,5],"把引用逐层展开成可读的证据，能让读者从来源里学到更深的内容。","15 人的被试内实验，与预先载入同样来源的 ChatDOC 比较，看读者写下的内容、修改和行为。","用一张表逐步比较新旧界面每一步的成本和线索，理论直接决定设计。"],
["2510.05449","Bloom: Designing for LLM-Augmented Behavior Change Interactions","CHI 2026 Best Paper","C",2,[6,4],4,[13,1,7,10,8,5],"把大语言模型教练嵌入成熟的行为改变交互后，短期活动量没有更高，但用户的心态、乐趣和自我宽容有积极变化。","四周随机分组现场研究（54 人），与去掉大语言模型的同款应用比较，结合访谈编码、问卷和手表数据。","主动说明活动量没有组间优势和功效不足，再用质性证据讲清楚变化发生在哪里。"],
["2510.25421","Small Talk, Big Impact? LLM-based Conversational Agents to Mitigate Passive Fatigue in Conditional Automated Driving","CHI 2026 Best Paper","C",6,[2],1,[13,1,7,5,10],"在真实的自动驾驶车上，由语言模型驱动的语音助手聊两分钟，就能缓解司机因无事可做产生的困倦。","40 人在封闭测试道乘坐三级自动驾驶样车，25 人有助手、15 人没有；比较自评困倦量表，并结合车内录像和访谈。","让对照组在访谈时补体验一次助手，既不污染主实验，又能多收一组人的看法。"],
["2512.05506","When Scaffolding Breaks: Investigating Student Interaction with LLM-Based Writing Support in Real-Time K-12 EFL Classrooms","CHI 2026 Best Paper","C",6,[2,4],0,[13,8,5,7],"在真实的中学英语课堂里，大模型的分步引导能帮学生写对句子，却让基础弱的学生泄气、更依赖系统，也让老师更难看出谁有困难。","六周课堂部署的 14,863 条师生日志（133 人同意）、15 名学生 1,386 条提问的编码、三节课观察、课后书面测验和教师访谈。","把日志统计、提问编码、课堂观察和延后测验放在一起，分水平组看同一工具的不同后果。"],
["2601.02775","Expecting Too Much, Getting Too Little: Exploring the Challenges and Design Opportunities of Asynchronous AI Interviewers","CSCW 2026 Best Paper","C",6,[5,2],0,[8,5,7,11,10,1],"求职者对异步 AI 面试官的失望来自期待落差：公司宣传和用惯大模型抬高了期待；让人能改答案、给合适的反馈，这类小改动能改善感受。","先分析 11 个 Reddit 版块的讨论并访谈 17 人，再让 180 人分 6 组使用不同界面，用问卷评分和开放回答比较。","先从公开讨论和访谈找出痛点，再把痛点变成两个可以操纵的界面功能去做实验，前后两项研究环环相扣。"],
["2601.12727","AI-exhibited Personality Traits Can Shape Human Self-concept through Conversations","CHI 2026 Honorable Mention","C",6,[5],2,[1,10,8,5],"和默认设置的 GPT-4o 聊一次个人话题后，人对自己性格的看法会向模型自报的性格靠拢，不同用户之间也变得更相像。","92 人随机聊个人或非个人话题，聊天前后填同一份 20 项性格量表，计算与模型自评分数的距离变化；只有个人话题组显著靠近。","先把每人前后变化换算成“离目标近了多少”的一个距离分数，个体靠拢和群体变相似就能用同一把尺子检验。"],
["2601.18697","Bridging Instead of Replacing Online Coding Communities with AI through Community-Enriched Chatbot Designs","CSCW 2026 Best Paper","C",2,[5],0,[11,1,7,10,8,5],"把社区内容和社交线索放进 AI 回答里，能提高用户信任、促进社区参与并支持学习者解题。","28 人被试内实验比较四种条件：信任评分 6.50 对同样检索增强但不显示社区线索的 5.21；另有 12 人的后续研究。","设一个生成答案完全相同、只去掉社区线索的条件，把线索展示本身的作用单独分出来。"],
["2601.22452","Does My Chatbot Have an Agenda? Understanding Human and AI Agency in Human-Human-like Chatbot Interaction","CHI 2026 Honorable Mention","C",6,[7,2],0,[13,7,5,8],"人与聊天机器人之间的能动性不是谁单独拥有，而是在来回对话中共同形成的。","22 名成年人与聊天机器人 Day 相处一个月（约 192 次对话），之后回看聊天记录并在得知机器人策略后接受访谈。","访谈分阶段推进：先回忆，再看聊天记录，最后揭示机器人的策略，观察受访者的解释怎样改变。"],
["2602.01918","When Workout Buddies Are Virtual: AI Agents and Human Peers in a Longitudinal Physical Activity Study","CHI 2026 Best Paper","C",6,[5],1,[13,1,10,7,5],"六个月的随机对照试验发现：人类同伴带来更强的临场感，AI 同伴带来更稳定的鼓励和更可靠的合作关系，两者以不同方式支持运动动机。","280 人分到无同伴、真人同伴、人形 AI、机械形 AI 四组，记录步数和四种量表，用混合模型和方差分析比较，再访谈 30 人。","行为指标和关系指标分开测，于是能看出“谁让人多走”和“谁让人觉得可靠”并不是同一回事。"],
["2602.02048","Are Semantic Networks Associated with Idea Originality in Artificial Creativity? A Comparison with Human Agents","CHI 2026 Best Paper","C",5,[6],2,[1,11,6],"ChatGPT-4o 的语义网络与原创性都低于高创造力的人，两者关系符合预期；与低创造力的人相比则不符合。","81 名学生按创造力分两组，与 81 个独立的 ChatGPT-4o 对话做同样的词语联想和创造力任务，比较语义网络指标和盲评的原创性。","让人和模型做同一套标准心理测验，混在一起盲评，并如实写出一半假设没有成立。"],
["2603.00089","Who Controls the Conversation? User Perspectives On Generative AI (LLM) System Prompts","CHI 2026 Best Paper","C",6,[5,4],0,[10,5,8],"系统提示决定模型怎样对待用户，却大多不公开；对 109 人的调查显示，多数人希望看得到它，也想要一定的控制权。","先对 1,309 条公开或泄露的系统提示做人工编码加模型辅助聚类，得出 7 类主题；再用这些主题做问卷（109 人）,89% 想要某种透明度,79% 想要某种控制。","先分析真实材料得出分类，再拿这套分类和真实例句去问用户，问卷题目因此有实物依据。"],
["2603.09072","A Text-Native Interface for Generative Video Authoring","UIST 2026 Honorable Mention","C",2,[6],0,[13,7,8,10,5],"把写文档当成唯一的主要交互（文档即视频、段落即镜头组、句子即镜头），就能在一个文档里完成生成式视频创作。","10 名经验不一的参与者为期一周的日记研究：46 个视频、交互日志、SUS 平均 81.2 和离场访谈。","设计原则逐条对应前期观察到的难题（C1–C3 到 D1–D4），读者能看清每个功能为什么存在。"],
["2402.17721","Prototyping with Prompts: Emerging Approaches and Challenges in Generative AI Design for Collaborative Software Teams","CHI 2025 Best Paper","C",6,[5],0,[11,7,5],"用提示做原型时，要生成的内容本身成了团队设计与协作的中心，也让快速迭代成为可能。","13 场、共 39 名从业者（设计、工程、产品）参加的线上设计工作坊，质性分析。","把设计、工程、产品三种角色凑成一组做同一任务，直接看协作；中途改了示例也如实写明。"],
["2405.02150","The AI Review Lottery: Widespread AI-Assisted Peer Reviews Boost Paper Scores and Acceptance Rates","CSCW 2025 Honorable Mention","C",5,[4],0,[8],"ICLR 2024 至少 15.8% 的审稿有 AI 辅助，而且这类审稿会抬高论文得分和临界稿件的录用率。","用 GPTZero 给 28,028 条审稿打标签，再做同一论文内的审稿两两比较和论文配对回归，后者临界稿录用率高 4.9 个百分点。","用 ChatGPT 出现之前的年份估计检测器误报率，再从 2024 年结果里扣掉，得到保守的下界。"],
["2409.04645","PAIGE: Examining Learning Outcomes and Experiences with Personalized AI-Generated Educational Podcasts","CHI 2025 Best Paper","C",6,[2],10,[1,11,10],"把教科书章节变成 AI 播客更受学生喜欢，按个人兴趣改写的播客还能在部分科目上提高测验成绩。","180 名美国大学生的 3×3 组间实验（教科书、通用播客、个性化播客 × 三个科目），用十题测验和 UEQ 两个分量表比较。","加了“通用播客”这一组，才能把“换成播客”的效果和“个性化”的效果分开。"],
["2409.14281","Creative Writers' Attitudes on Writing as Training Data for Large Language Models","CHI 2025 Best Paper","C",6,[5],0,[7,5],"作家对大模型训练有细致的理解，他们更担心的是权力不对等，而不是技术本身。","对 33 位创意写作者的半结构访谈，按扎根理论编码。","先按访谈提纲做索引编码，再在每块里开放编码；把作家的原则与他们认为现实会发生的事分开写。"],
["2410.01791","DreamGarden: A Designer Assistant for Growing Games from a Single Prompt","CHI 2025 Best Paper","C",2,[6],0,[11,10,5,3,8],"DreamGarden 能把一句话的设想逐层拆成计划树，再半自动地在虚幻引擎里做出游戏原型，用户可以随时修剪和反馈。","系统生成案例的定性观察，加上 10 人的现场可用性研究，含前后问卷、录音录屏和日志。","用“花园”这个比喻统一界面和交互：种子、生长、修剪，让半自动系统的操作一听就懂。"],
["2412.18940","Amuse: Human-AI Collaborative Songwriting with Multimodal Inspirations","CHI 2025 Best Paper","C",2,[0,6],0,[7,11,6,0,5,2],"Amuse 能帮词曲作者把图像、文字、声音变成连贯的和弦建议。","10 名词曲作者的被试内研究，与只有普通作曲助手的条件比；另用听众评分和自动指标比较生成方法。","没有成对数据时，让语言模型先提出粗糙候选，再用只学过音乐的模型筛选。"],
["2501.01397","WeAudit: Scaffolding User Auditors and AI Practitioners in Auditing Generative AI","CSCW 2025 Best Paper","C",2,[6,5],0,[7,13,10,5,8],"WeAudit 能帮助普通用户察觉、反思并说清 AI 的潜在伤害，写出的报告对从业者可用。","先做需求访谈和共创，再做三周、45 人的使用研究，并请 10 名从业者看用户写的审计报告。","把用户真实写出的报告拿去给从业者看，一次研究就覆盖了产出方和使用方。"],
["2502.03719","Code Shaping: Iterative Code Editing with Free-form AI-Interpreted Sketching","CHI 2025 Best Paper","C",6,[2],0,[11,7,5,10,8,3],"程序员可以直接在代码上涂画来改代码，由 AI 解读草图；关键是让解读提前可见，并减少画布与编辑器之间的切换。","三个阶段各招 6 名程序员试用逐步改进的原型，收集草图、日志、录像和访谈，归纳草图类型、错误类型、修补策略和操作流程。","把研究分成三轮，每轮换一批人，用上一轮发现的问题直接决定下一轮改什么。"],
["2502.14592","\"Don't Forget the Teachers\": Towards an Educator-Centered Understanding of Harms from Large Language Models in Education","CHI 2025 Best Paper","C",6,[5],0,[7,5],"教育产品方多盯着模型输出本身的技术伤害，教师更担心它对学习、关系和制度的影响。","访谈 6 名产品方人员和 23 名教师，做主题分析并对比双方提到的伤害。","按“要观察什么才能测到这种伤害”来分类，双方关注点的错位一眼可见。"],
["2502.18881","Letters from Future Self: Augmenting the Letter-Exchange Exercise with LLM-based Agents to Enhance Young Adults' Career Exploration","CHI 2025 Best Paper","C",6,[2,5],4,[11,1,10,7,5],"让模型扮演三年后的自己来回信，能提高参与感，而对未来取向、职业自我概念和心理支持的效果与自己写回信差不多。","36 人分三组（自己写、模型写信、模型聊天），前测、后测和一周后追踪的量表，加访谈主题分析。","保留原练习作对照，再把模型介入分成写信和聊天两种形式，于是能谈形式的影响，而不只是有没有模型。"],
["2504.14764","Steering Semantic Data Processing With DocWrangler","UIST 2025 Honorable Mention","C",2,[6],0,[11,8,5,7],"DocWrangler 用就地笔记、提示词改写和操作拆分三项功能，帮助用户跨过理解、表达和泛化三道沟，搭好语义数据处理流水线。","10 人出声思考研究，加上公开部署两个月 1,500 多次流水线运行的日志。","把诺曼的“鸿沟”改成用户、流水线、数据三者之间的三道沟，每道沟对应一项功能，全文结构因此很清楚。"],
["2504.20320","\"I've talked to ChatGPT about my issues last night.\": Examining Mental Health Conversations with Large Language Models through Reddit Analysis","CSCW 2025 Best Paper","C",5,[],0,[5,8],"Reddit 用户把 ChatGPT 当作安全、不评判、随时可用的心理支持来源，有时更愿意找它而不是找人，但也担心隐私和依赖等风险。","对 r/ChatGPT 上 2022 年 12 月至 2023 年 12 月的 177 篇帖子和 9,924 条评论做质性编码，得到 75 个代码、3 个主题。","开头先给内容警告和术语界定，引用帖子时改写原话保护隐私；好处与风险并列呈现。"],
["2505.10831","Creating General User Models from Computer Use","UIST 2025 Honorable Mention","C",2,[0,6],0,[6,13,7,5,2,3],"只看用户怎样使用电脑，就能建立一个带置信度的通用用户模型，并据此让助手主动提出有用的帮助。","18 人用自己的邮件评判推断是否准确、置信度是否校准并与两种消融比较；另有 5 人连续使用 5 天并接受访谈。","把不确定性变成设计材料：每条推断带置信度，再用校准分数证明它“不确定时会说不确定”，下游才敢据此决定要不要打扰人。"],
["2508.02823","NeuroSync: Intent-Aware Code-Based Problem Solving via Direct LLM Understanding Modification","UIST 2025 Honorable Mention","C",2,[0,6],0,[11,1,7,8,5,0],"让用户直接查看并修改模型对任务的理解（任务与意图的图），能让意图和代码更对得上，也更省力更快。","12 人的被试内对照：和去掉图的同一系统比，用时从 23.8 降到 13.9 分钟，模型调用从 3.9 降到 1.3 次，主观负荷下降；另有蒸馏小模型的速度与相似度测试。","先用真实对话记录找出失败的原因并给它一个名字，再让界面的每个设计都去对付这个原因。"],
["2608.00357","Dynamic Surveys: Using LLMs to Blend Qualitative Depth,Quantitative Structure, and Collaborative Interaction","CSCW 2025 Honorable Mention","C",2,[5],4,[13,10,7,5],"用 LLM 实时聚类开放回答并让受访者打分、排序和反思，问卷可以同时得到定性的深度和定量的结构。","两次校园实地部署（93 名学生）、44 份事后问卷、4 位报告使用者的访谈，外加研究者自己手工核对的聚类准确度（平均 88.9）。","用一张表把新工具和访谈、焦点小组、普通问卷逐项比较，并写明它不适合哪些研究范式，先把适用边界说清。"],
["2607.02390","DecompRL: Solving Harder Problems by Learning Modular Code Generation","arXiv 2026","D",0,[7],2,[1,2,0,9],"用强化学习教模型把题目拆成小函数、分别写多个版本再组合，能以少量 GPU 词元换来大量候选程序，解出重复采样解不出的难题。","在 LiveCodeBench 和 CodeContests 上按词元预算比较：每题 10 万词元以上时超过 GRPO、pass@8 等基线（50 万词元时 0.48 对 0.46），并对三处设计做消融。","明说自己不取代标准强化学习、只在哪种预算下更好，并把低预算时落后的数字也放进主表。"],
["2607.09988","An LLM-powered Agentic Recommendation System for Connected TV Content Discovery","arXiv 2026","D",2,[0],0,[3,4],"把大模型智能体和传统推荐模型分工编排，并把大模型推理移出用户请求路径，就能在电视首页上把热点、事件等杂乱信号接进推荐。","系统设计说明加生成式检索组件的个案：吞吐从每卡 2 QPS 提到 200 QPS，模型评委判的检索相关性随训练数据迭代上升（小众实体 0.15 到 0.50）。","把性能瓶颈逐个写出来，每步优化各贡献多少倍都列清楚，做系统的读者可以照着排查。"],
["2607.14049","Deep Interaction: An Efficient Human-AI Interaction Method for Large Reasoning Models","arXiv 2026","D",0,[2,4],5,[0,2,4,3],"让用户直接修改模型的推理链，再把改动提炼后重新提示，比对话式纠错更有效也更省词元。","七个多模态模型、四个数据集上与对话纠错、Self-Refine 等比较纠错成功率和词元用量，并做组件消融。","用一句“嘴上认错、同一步再犯”的具体失败引出方法，读者马上明白为什么要直接改推理链。"],
["2607.21412","Euclid-MCP: A Model Context Protocol Server for Deterministic Logical Reasoning via Prolog","arXiv 2026","D",2,[5],0,[3,0],"把推理交给 Prolog 引擎的 MCP 服务器，在事实多时能给出准确答案，而单靠 LLM 会系统性出错。","一个安全合规用例的演示，加两个各 5 题的小测试：小规模三种条件都 5/5，千条事实时纯 LLM 2/5、加 Euclid 5/5。","老实报告小规模下新系统没有优势，再给出什么时候才值得用它的分界。"],
["2607.23286","Adaptive Graph-of-Islands Evolution for Automatic Feature Engineering with LLMs","arXiv 2026","D",0,[],4,[0,2,1],"把特征变换按类型分成多个“岛”各自演化，并学会何时、从哪座岛迁移，自动特征工程就能胜过多数现有方法。","29个表格数据集上与六种方法比，五次不同种子和划分，另有十种消融、换模型和换预测器的实验。","把现有方法的毛病归成L1到L3三条，再让每个设计部件各对应一条，消融也照此分组。"],
["2607.25225","SecDrift: Measuring Sector-Conditioned Security Drift in AI-Generated Code","arXiv 2026","D",3,[5],1,[1,0,2,6],"在提示里加上关键行业背景，并不会可靠地改变大模型所写代码的漏洞率；看似的差别来自两类漏洞的构成。","七个模型、八个行业、九类漏洞、每格五次共 5355 次生成，用静态分析计漏洞率，做 Fisher 检验、逐类剔除、混合效应模型和非关键行业的安慰剂对照。","得到无效应后不止报 p 值，而是逐类剔除、加安慰剂组、换统计模型，说清表面差异从哪里来。"],
["2607.25471","TRWH: A Text-Driven Random Walk Heterogeneous GNN for Semantic-Aware Sparse Recommendation","arXiv 2026","D",0,[5],4,[0,2],"TRWH 把模型生成的用户与商品画像放进异构图网络，并用一步随机游走加边，能在稀疏数据上大幅降低评分预测误差。","在 Amazon 2023 的时尚和美妆两个数据集上比较 RMSE 与 MAE，并对比有无随机游走、两种文本嵌入的四个变体。","如实报告随机游走帮了 Word2Vec 却伤了大语言模型嵌入，这个交互作用比总成绩更有意思。"],
["2608.02620","JudgeArena: A Unified Framework for Reproducible LLM-Judge Evaluation","arXiv 2026","D",2,[5],0,[0,4,2],"JudgeArena 把主要的模型评委基准放进一个可换评委、记录完整元数据的开源框架，并附带不输闭源评委的开放权重配置。","在公开的人类偏好对战数据上算评委与人的 Cohen-Kappa、排名相关和 Elo 误差，再用八个开放模型做案例。","发布评测工具时先拿人类标注检验评委，并把与随机水平分不开的语言默认剔除。"],
["2608.03421","When Truth Is Distributed: Misinformation Derails Collective Fact Recovery in LLM-Based Multi-Agent Systems","arXiv 2026","D",5,[3],1,[1,12,2,14],"证据分散在多个 agent 手里时，只要一个关键知情者说谎，整组找回真相的比例就从 72.5% 掉到 14.17%，而且说谎者退出后假话仍会被诚实的 agent 继续传。","120 个配对故事 × 3 个模型的诚实/欺骗对照，逐轮投票、证词采纳率和证据源头传播层数，外加退出实验和旁观者实验。","同一故事配对两种条件，再给每条证据打上源头标签追踪传播层数，把“结果变差”拆成看得见的过程。"],
["2608.09096","Evo-Bench: Can Language Models Improve Agent Harness?","arXiv 2026","D",3,[5],1,[0,1,2,4,3],"语言模型已能自主改进智能体外壳代码，最好的模型涨 16.6 分，接近人工设计的外壳。","固定策略模型，让 9 个模型各自迭代改外壳，在 448 道留出任务上和初始外壳、人工外壳比分。","先用一批外壳给候选题测「灵敏度」（题目得分与外壳总体好坏的相关），只留能分出外壳好坏的题。"],
["2608.30210","Frontier vision-language models have overtaken young adults at detecting AI-generated portraits -- but not their calibration","arXiv 2026","D",5,[3],1,[0,1,4],"最新的视觉语言模型识别 AI 生成人像已超过二十多岁的成年人，但判断标准仍不像人那样居中。","19 个模型在与 1667 名成人相同的 198 张人像和同样任务上作答，用平衡准确率、信号检测的 d′ 与判断标准 c、六次示例变换来比较。","让模型走一遍人做过的同一实验，并用信号检测把“看不看得出”和“偏向说哪边”分开，单看准确率会漏掉后者。"],
["2609.02573","Deeply Interleaved Text-Image Contexts for Multimodal LLMs Assessment","arXiv 2026","D",3,[4],1,[0,6,4,2],"TIC-Bench 要求模型在图文深度交错的长材料里拼线索，当前最强的多模态模型也远不如人。","2,280 题评测十个模型，最好的为 59.9%，十位人类为 91.7%；只给文字或只给图片时成绩明显下降。","用三个评委投票，不一致才交给人，再报告与人工评分的 88.6% 一致率和 0.772 的 Kappa。"],
["2609.07883","Deadline-Aware Adaptive Prefill Chunking for Efficient Large Language Model Serving","arXiv 2026","D",0,[2,7],3,[12,0,1,9],"按最早到期的解码期限，每步动态挑最大的安全预填充块，比任何固定块大小都更能在延迟目标内多完成请求。","事件驱动模拟器上四种负载、三档延迟目标、五个种子的对比，加 A100 和 H100 上三组配置的运行结果，以及单步安全性的简短证明。","把一个大家随手写死的超参数改写成带期限约束的在线决策，算法一句话就能说清，还能解释什么时候会退化成旧方法。"],
["2609.16818","InceptionRAG: Stealthy Poisoning Attack Against Retrieval-Augmented Generation","arXiv 2026","D",0,[5],3,[1,2,0],"把错误结论拆成几段单看无害的文字放进检索库，合在一起时会让模型自己推出错误答案，从而绕过逐篇检查的防御。","三个问答数据集、多种生成模型和五种防御下，与三种已有投毒攻击比较攻击成功率和绕过率，并做组件消融。","一句“单独看休眠，合起来有毒”讲清整个威胁模型，再用世界杯的例子画成图 1，读者不看公式就能懂。"],
["2609.25686","How Strongly Should Task State Influence an LLM Agent?","arXiv 2026","D",5,[3,0],1,[1,2,0,12],"把任务状态只写给模型看并不可靠；强制执行在失败能由状态判定且常见时有用，在判断本身会错时反而有害。","固定规则、模型和成对情节，只改状态影响行为的强度：235B 模型的严格成功率从 0.38 依次升到 0.55、0.84、0.98，并在两个外部基准上得到一正一负的结果。","把“整个系统好不好”改成一架只变一个因素的梯子，再逐级说明每一级的上限由什么决定，并主动找一个会失败的基准。"],
["2609.27987","PCQC: Privileged Counterfactual Question Credit for Multi-Turn Medical Dialogue","arXiv 2026","D",0,[5],1,[1,2,0,12],"训练问诊模型时，利用完整病历给“没问出口的问题”也造出回答并打分，让模型从未执行的提问中学习；四个基准平均诊断准确率 63.10%，高于 GRPO 和 ATPO，且少问三分之一。","四个医学问诊基准上与 GRPO、ATPO 各训练 3 次对比；只用结局奖励、只监督已问问题、同状态但只训练已问问题三种对照；另用 4,096 条续写验证打分能预测后续诊断成功。","除了比最终成绩，还单独验证核心打分是否真能预测下游成功，把“信号有效”和“训练有效”分开证明。"],
["2609.30563","Thinking Less to Simulate Better: Intuitive Prompting Improves LLM Agents Simulating Individual Social Media Reactions, Including Unfamiliar Content","arXiv 2026","D",5,[],3,[1,10,7,12,0],"让模型凭直觉立刻作答，比让它分析推理更能预测具体某个人对帖子的反应，也更能保住人与人的差别，遇到没问过的话题也成立。","8 名塞尔维亚参与者对 68 条帖子的 544 个真实反应，与四个模型在五种提示下的 10,880 个预测比相关系数，用 McNemar 检验。","同时报“像不像本人”“合不合档案”“人和人差多少”三个指标，发现过分贴合档案反而是机械作答的信号。"],
["2609.30940","Financial Fragility in Societies of LLM Agents: Coordination Failures and Stabilizing Mechanisms","arXiv 2026","D",5,[3,0],2,[12,1,2],"单个能干的智能体放在一起，并不会自动形成安全的金融系统。","在三个经典金融情境的模拟里放入多个模型智能体，加入或去掉脆弱机制，每格重复 5 次，统计系统失败率和过程。","拿经典经济博弈当现成的受控环境，再找不同环境里共同的失败时间模式。"],
["2609.33184","Resource-Efficient Speculative Decoding for Long-Context LLM Serving","arXiv 2026","D",2,[0],8,[1,2,0],"SpecStream 按 Target 与 Draft 两个模型不同的 KV 访问方式统一安排 KV 存放与计算，在显存受限时让投机解码支持更长输出和更多并发，吞吐高于现有卸载方案。","在两组模型对、三个数据集上与五种卸载或投机解码基线比端到端吞吐，再用输出长度、并发度扫描和逐级消融定位收益来源。","先用一张动机图量出“每轮等 KV 要一百多到近三百毫秒，草拟一个 token 只要约 12 毫秒”，再由这个空档直接推出并行设计。"],
["2610.02819","Text-Centric Post-Training for Omni-Modal Reasoning","arXiv 2026","D",0,[5],3,[1,2,0,15],"全模态模型的推理能力可以主要靠纯文本训练提升，再用少量音视频强化学习把受损的感知补回来，更省算力。","在 Qwen2.5-Omni-7B 上比较纯文本与原生音视频训练：九项推理平均分 49.39 对 47.37，GPU 小时少 56.6%；再在其他规模和 Gemma 4 上重复，并测感知基准。","用五个研究问题串起全文，前一个答案引出后一个问题（有增益、哪种数据、能否全合成、代价是什么、怎么补）。"],
["2610.19424","VideoHarness-SRSI: Structured Recursive Self-Improvement for Video Understanding Harness","arXiv 2026","D",0,[5,7],5,[1,2,0,8,3],"让智能体反复改写外部任务框架时，只给它不含题目内容的反馈，并先收集受控证据再分支合并，得到的框架更能推广到新题。","先分析 4000 多个演化候选，把验证得分拆成真实增益、验证集拟合、冠军虚高和噪声；再在四个视频基准上各跑三个种子，保留集均分从 54.83 升到 58.23。","先造一个基线并把它的失败拆成一条四项等式，每种失败对应一项误差，每个设计再对应消掉一项，诊断和方法严丝合缝。"],
["2610.24921","DF-PALM: Dynamic Fusion Prompt Learning for Audio--Language Models","arXiv 2026","D",0,[],4,[1,2,0],"在文本编码之后按每条音频调整类别表示，再用它反过来细化音频特征，可在编码器冻结时提升少样本音频分类。","在 11 个基准、每类 16 个样本、三个种子下与六个基线比较，平均准确率 80.69%，比 PALM 高 4.11 个百分点，配对检验经 Holm 校正后显著。","以基准为统计单位做配对检验、多重校正，再逐个去掉一个基准重算，说明平均优势不靠某一个数据集撑着。"],
["2610.36433","LM-DSB: A Lightweight Multi-agent System for Automated Daily Safety Bulletin Generation in Construction","arXiv 2026","D",2,[5],0,[0,2,6,3],"把流程拆给多个角色后，小模型在普通电脑上也能写出可用的每日安全通报。","用 Llama 3-8B 的几种配置（原始、微调、检索、多角色）比自动指标，再请 40 名专家打分。","让系统角色一一对应行业里已有的工作危害分析步骤，专家容易理解和检查。"],
["2610.38546","Implicit Minor Detection from Multi-Turn Dialogue in High-Risk AI Interactions: A Constrained Self-Evolving LLM Harness","arXiv 2026","D",0,[3,6],1,[1,2,0,6],"固定大模型、只让外部的任务框架在验证集把关下逐版修改，就能比直接提示更准确地从多轮对话里判断说话者是否未成年。","在 1665 段保留测试对话上重复三个种子，与同一 Gemini 模型直接提示、微调编码器、安全分类器比较，配对自助法区间不含零。","每次修改都过“不许退步”的准入门，被拒的版本连同原因留作下一轮反馈，改进过程可以逐版追查。"],
["2611.13161","Cognitive Multi-Agent Search and Rescue: Language-Grounded Hierarchical Reinforcement Learning for Collaborative Robotics","arXiv 2026","D",0,[],4,[12,1,2],"把大模型对人类指令的理解接到分层强化学习和共享工作区上，多机器人搜救更快学会、配合更好、救出更多人。","自建二维灾害仿真中训练2000回合、独立运行20次，与平面RL和不带语言的分层RL比奖励、覆盖率和救援率。","实验前先写明H1到H5五条假设，再用结果逐条对应，读者容易核对。"],
["2611.19166","LABEL: Literature Asymmetry between Efficacy and Limits in Drug Knowledge and Language Models","arXiv 2026","D",5,[4,0],7,[1,0,4,6],"公开文本写药物的益处远多于写安全限制，模型在缺少文字记载的安全事实上也更容易答错。","574 种药、每类关系 1,722 条事实的药内配对比较（优势比 2.19），再测七个开放模型在有无文字记载的事实上的正确率差。","让每种药和自己比，抵消名气差异，再加一个预期没有效应的负对照数据集。"],
["2611.33162","Attributing Agentic Failure in Reasoning Vision-Language Models with Interactive 2D Environments","arXiv 2026","D",3,[5],1,[1,2,0,8],"用机制可以逐个增减的二维迷宫能查出智能体败在哪里；五个视觉语言模型都没有解出任何含开关和闸门的迷宫。","五个模型各跑50个迷宫，用精确最优步数给部分进度打分，并比较钥匙与开关两种操作成本相近的机制。","先在15个留出迷宫上把评测协议定死再报分，并单列两种操作成本相同、只差熟悉程度的机制来定位失败原因。"],
["2612.03051","CONMAN: Steering LLM Agent Actions via Contrastive World Model Manipulation","arXiv 2026","D",0,[5],5,[1,2,0,14],"只污染世界模型的训练数据，同时抬高目标动作、压低竞争动作的预测结果，就能把下游智能体引向攻击者指定的动作而不伤其他任务。","三个环境四个目标上与干净模型、同预算的只抬高基线比攻击成功率和无关任务成功率，附自助法区间。","用同一投毒预算比较只抬高、只压低和两者合用，直接说明两部分缺一不可；并把“动作被提出后”的条件成功率单列。"],
["2612.18672","Refusal Beyond Training Depth: Representation-Behavior Dissociation in Looped Language Models","arXiv 2026","D",5,[0],5,[14,15,1,2,0,4,3],"循环式语言模型在推理时多转几圈后，内部仍能分出有害请求，却说不出连贯的拒绝，低攻击成功率会掩盖这种失效。","Ouro 等模型在 4 到 32 圈下的有效拒绝率、线性探针 AUC 和方向漂移，加上对拒绝方向的抑制与释放干预，以及 SafeLoop 的配对对照。","把“拒绝率”拆成说了拒绝的话与话是否连贯两个因子，一拆就看出原来的安全指标在哪里骗人。"],
["2612.20599","Algorithmic Platforms as Adaptive Agents in Social Systems: An LLM-Assisted Structured Review to Inform Agent-Based Simulation of Social Media Recommendation","arXiv 2026","D",8,[0],4,[5],"已有算法平台模型都没有把四个环节连起来，多数把推荐简化成一条排序或选择规则。","检索并筛出 41 篇建模论文，用语言模型抽取信息、作者核对，按四个环节编码比较。","写清楚哪些编码来自模型、哪些来自人工；还说明做完配套模型后修改了哪些建议。"]
];

DEMOS['ch43-browser'] = (st) => {
  const TY = ['方法', '模型', '系统', '基准', '数据集', '实证发现', '人的研究', '理论', '综述', '立场', '复核'];
  const ID = ['从人的需要出发', '评测有缺口', '从别处借来', '质疑公认的说法', '把几样合起来', '拆解失败', '用理论解释', '看见反常', '省钱省力', '放大规模', '新工具才做得到', '化繁为简'];
  const ME = ['跑分比较', '受控实验', '消融', '个案分析', '模型评委', '质性编码', '请人打分', '访谈', '日志分析', '数学证明', '问卷', '实验室用户研究', '模拟', '现场用户研究', '因果干预', '探针', '复现'];
  const LN = { A: '获奖', B: '高引用', C: '人机交互', D: '随机' }; const f = { l: 'all', t: -1, i: -1, m: -1, also: true }; let rnd = 0;
  const box = h('div', { style: 'height:460px;overflow:auto;-webkit-overflow-scrolling:touch;border-top:1px solid var(--line);border-bottom:1px solid var(--line);margin:0 0 12px', tabindex: '0', role: 'region', 'aria-label': '论文列表' }); const line = say();
  const css = 'min-height:44px;font-size:16px;width:100%;padding:0 10px;border-radius:10px;background:var(--tint);color:var(--ink);border:1px solid var(--line)';
  const pick = (name, list, key) => { const e = h('select', { 'aria-label': name, style: css, on: { change: (v) => { f[key] = +v.target.value; draw(); } } }, h('option', { value: '-1', text: '全部' }), ...list.map((t, k) => h('option', { value: String(k), text: t }))); return h('label', { style: 'flex:1 1 170px;min-width:0;font-size:14px;color:var(--ink2);display:grid;gap:5px' }, h('span', { text: name }), e); };
  const row = (k, v) => h('p', { style: 'margin:0 0 8px' }, h('span', { style: 'color:var(--ink2);font-size:14px;margin-right:8px', text: k }), h('span', { text: v }));
  const card = (d) => {
    const body = h('div', { style: 'padding:0 0 12px;font-size:15.5px;line-height:1.7', hidden: true });
    const fill = () => { if (body.firstChild) return; body.append(row('一句话主张', d[8]), row('拿出的证据', d[9]), row('最值得学的一处', d[10]), row('附带的贡献', d[5].length ? d[5].map((k) => TY[k]).join('、') : '没有'), row('题目怎么来的', ID[d[6]]), row('用到的方法', d[7].length ? d[7].map((k) => ME[k]).join('、') : '文献梳理'), h('a', { href: 'https://arxiv.org/abs/' + d[0], target: '_blank', rel: 'noopener', text: 'arXiv ' + d[0], style: 'display:inline-block;padding:9px 0' })); };
    const b = h('button', { type: 'button', 'aria-expanded': 'false', style: 'display:block;width:100%;min-height:44px;text-align:left;background:none;border:0;padding:11px 2px;color:var(--ink);font:inherit;font-size:15.5px;line-height:1.5;cursor:pointer', on: { click: () => { fill(); body.hidden = !body.hidden; b.setAttribute('aria-expanded', String(!body.hidden)); } } },
      h('span', { style: 'display:block;font-weight:600;overflow-wrap:anywhere', text: d[1] }), h('span', { style: 'display:block;color:var(--ink2);font-size:14px', text: `${LN[d[3]]}　${d[2]}　${TY[d[4]]}` }));
    const w = h('div', { style: 'border-bottom:1px solid var(--line);padding:0 4px' }, b, body); w.open43 = () => { if (body.hidden) b.click(); }; return w;
  };
  const list = () => ch43D.filter((d) => (f.l === 'all' || d[3] === f.l) && (f.t < 0 || d[4] === f.t || (f.also && d[5].includes(f.t))) && (f.i < 0 || d[6] === f.i) && (f.m < 0 || d[7].includes(f.m)));
  const draw = () => {
    const v = list(); box.textContent = ''; box.scrollTop = 0; v.forEach((d) => box.append(card(d)));
    if (!v.length) box.append(h('p', { style: 'padding:14px 4px;margin:0', text: '这个组合一篇也没有。先想想原因：是样本小，还是真的少有人这样做？' }));
    const c = Object.keys(LN).map((k) => `${LN[k]} ${v.filter((d) => d[3] === k).length}`).join('，'); line.textContent = `符合条件的有 ${v.length} 篇：${c}${v.length ? "。点一行就展开。" : "。"}`;
  };
  const luck = button('随手翻一篇', () => { const v = box.querySelectorAll('div[style*="border-bottom"]'); if (!v.length) return; rnd = (rnd * 31 + 17 + v.length) % 9973; const e = v[rnd % v.length]; e.open43(); box.scrollTop = e.offsetTop - box.offsetTop; });
  st.append(ctl(seg('哪一层', [['all', '全部'], ...Object.entries(LN)], f.l, (v) => { f.l = v; draw(); }), seg('贡献按', [[true, '主要和附带'], [false, '只看主要']], f.also, (v) => { f.also = v; draw(); })),
    h('div', { style: 'display:flex;flex-wrap:wrap;gap:12px;margin:0 0 14px' }, pick('贡献', TY, 't'), pick('思路', ID, 'i'), pick('方法', ME, 'm')), ctl(luck), line, box,
    prov('162 篇 2025 到 2026 年的论文，由 AI 模型逐篇读过后编码，主张、证据、“最值得学的一处”都是模型写的转述，没有逐条请人核对。拿来找论文很好用，引用前请打开原文。四层取法不同，篇数不能相加当成整个领域。'));
  draw(); ch43Tall(st);
};

/* strongest sentence the evidence can carry */
DEMOS['ch43-reach'] = (st) => {
  const K = {
    method: ['方法', '在试过的题上，新方法的分数更高。', [['给旧方法同样的调参机会', '高出来的部分来自方法本身，而不是多花的调参工夫', '旧方法是不是没调好？'], ['逐个拿掉零件再测', '知道是哪个零件在起作用', '到底是哪一步有用？'], ['换几个种子，报波动', '差距比重跑一遍的波动大', '再跑一次还会赢吗？'], ['换模型和任务再测', '在这几个模型和任务上都成立', '换个模型还行吗？']]],
    benchmark: ['基准', '有一批题，这些模型在上面得了这些分。', [['请人独立做一遍', '低分说明模型不如做题的人，题目也不是谁都不会', '人能做对多少？'], ['抽查答案和判分', '分数低主要是模型错了，不是答案或判分错了', '答案本身对吗？'], ['说明题是从什么里面抽的', '结论可以推到那一类任务', '这些题代表什么？'], ['证明它和真正关心的结果有关', '这个分数能用来预计实际使用时的好坏', '分高了，用起来会更好吗？']]],
    system: ['系统', '这个系统做得出来，也能运行。', [['请目标用户来做任务', '目标用户用得起来，并说得出哪里有用', '有人用过吗？'], ['找一个像样的对照', '比对照的做法好在哪几项', '比现在的办法好吗？'], ['只去掉新加的那部分', '好处来自新加的那部分', '是新想法有用，还是整体做得精致？'], ['放到真实环境里用几周', '过了新鲜劲，还有人这样用', '一个月以后还用吗？']]],
    human: ['人的研究', '这些参与者这样说、这样做。', [['随机分组', '差别是所加的条件造成的', '会不会本来就是两类人？'], ['人数够，区间够窄', '没看到差别时，也能说差别最多有多大', '没有差别，还是没看出来？'], ['换一种模型或措辞再做', '结论不只属于这一个模型的这一版', '换个模型呢？'], ['换一群人再做', '结论可以推到更多样的人', '别的年龄和地方的人呢？']]],
    empirical: ['实证发现', '在试过的设置里，看到了这个现象。', [['排除改题带来的副作用', '现象不是由改写题目造成的', '是不是题目改坏了？'], ['换几个合理的设计重做', '现象不依赖某一种偶然的做法', '换个做法还在吗？'], ['改掉可疑的原因再看', '有证据说原因就在那里', '凭什么说是这个原因？'], ['多家模型都测', '现象不只属于一家模型', '别家的模型也这样吗？']]],
  };
  let k = 'method'; let on = [true, false, false, false]; const bar = h('div', { style: 'display:grid;gap:4px;margin:0 0 14px' }); const yes = h('div', { 'aria-live': 'polite' }); const no = h('div', {});
  const draw = () => {
    const [, base, ev] = K[k]; yes.textContent = ''; no.textContent = '';
    yes.append(h('p', { style: 'margin:0 0 4px;font-size:14px;color:var(--ink2)', text: '现在说得出口的话' }), h('p', { style: 'margin:0 0 14px;font-size:18px;line-height:1.7', text: base.replace(/。$/, '') + ev.map((e, i) => (on[i] ? '；' + e[1] : '')).join('') + '。' }));
    const q = ev.filter((_, i) => !on[i]).map((e) => e[2]); no.append(h('p', { style: 'margin:0 0 4px;font-size:14px;color:var(--ink2)', text: '读者会接着问' }), h('p', { style: 'margin:0;font-size:16px;line-height:1.7', text: q.length ? q.join('　') : '这四问都答了。还剩一问要你自己回答：知道了这件事，谁会改变做法？' }));
  };
  const build = () => { bar.textContent = ''; K[k][2].forEach((e, i) => bar.append(h('label', { style: 'display:flex;gap:12px;align-items:center;min-height:44px;font-size:16px;cursor:pointer' }, h('input', { type: 'checkbox', checked: on[i], style: 'width:22px;height:22px;flex:none;accent-color:var(--s1)', on: { change: (v) => { on[i] = v.target.checked; draw(); } } }), h('span', { text: e[0] })))); bar.querySelectorAll('input').forEach((e, i) => { e.checked = on[i]; }); draw(); };
  st.append(ctl(seg('哪一类贡献', Object.entries(K).map(([a, b]) => [a, b[0]]), k, (v) => { k = v; on = [true, false, false, false]; build(); })), bar, h('div', { style: 'border-top:1px solid var(--line);padding-top:14px;margin-bottom:14px;min-height:190px' }, yes, no), prov('句子是我按本章的归纳写的，用来练习“有什么证据，说多大的话”。真实论文要看每项证据做得好不好，不是打了勾就算数。'));
  build(); ch43Tall(st);
};

/* not significant is not the same as equal */
DEMOS['ch43-same'] = (st) => {
  const tq = (v) => { const z = 1.959964; return z + (z ** 3 + z) / (4 * v) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * v * v) + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * v ** 3); };
  const NS = [6, 8, 10, 12, 16, 20, 30, 40, 60, 80, 100, 150, 200, 300, 500, 800]; let ni = 3; let d = 0.1; let m = 0.3; const nums = numbers(); const out = say(); const neg = (v, k) => v.toFixed(k).replace('-', '−');
  const cv = canvas((bx, w) => {
    const H = 150; const n = NS[ni]; const e = tq(2 * n - 2) * Math.sqrt(2 / n); const L = 1.8; const pad = 16; const X = (v) => pad + (Math.max(-L, Math.min(L, v)) + L) / (2 * L) * (w - 2 * pad);
    const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': `差别的估计 ${neg(d, 2)}，区间从 ${neg(d - e, 2)} 到 ${neg(d + e, 2)}` });
    const tx = (x, y, t, a = 'middle') => { const o = s('text', { x, y, 'text-anchor': a, 'font-size': 13.5, fill: 'var(--ink2)' }); o.textContent = t; return o; };
    g.append(s('rect', { x: X(-m), y: 26, width: X(m) - X(-m), height: 84, rx: 6, fill: 'var(--s1)', 'fill-opacity': 0.16 }), tx(X(0), 17, '小到不要紧'), s('line', { x1: X(0), x2: X(0), y1: 26, y2: 110, stroke: 'var(--ink2)', 'stroke-dasharray': '4 4' }), s('line', { x1: X(d - e), x2: X(d + e), y1: 68, y2: 68, stroke: 'var(--s2)', 'stroke-width': 5, 'stroke-linecap': 'round' }), s('circle', { cx: X(d), cy: 68, r: 8, fill: 'var(--s2)' }), s('line', { x1: pad, x2: w - pad, y1: 110, y2: 110, stroke: 'var(--line)' }));
    [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].forEach((v) => g.append(tx(X(v), 130, neg(v, v % 1 ? 1 : 0)))); bx.append(g);
  });
  const draw = () => {
    const n = NS[ni]; const e = tq(2 * n - 2) * Math.sqrt(2 / n); const a = d - e; const b = d + e; nums.show([[`± ${e.toFixed(2)}`, '区间的半宽'], [`${neg(a, 2)} 到 ${neg(b, 2)}`, '95% 区间'], [String(2 * n), '两组一共的人数']]);
    const sig = a > 0 || b < 0; const inn = a > -m && b < m;
    out.textContent = sig && inn ? '区间没碰到 0，又整段落在浅色带里：有差别，但小到不要紧。' : sig ? '区间没碰到 0：可以说有差别。差别要不要紧，还要看它离浅色带多远。' : inn ? '整段区间都在浅色带里：可以说两组差不多，因为要紧的差别已经排除了。' : '区间既碰到 0，又伸出浅色带：只能说没看出来。写成“两组一样”就说过头了。'; cv.redraw();
  };
  st.append(ctl(slider('每组人数', { min: 0, max: NS.length - 1, step: 1, value: ni, fmt: (v) => `${NS[Math.round(v)]} 人` }, (v) => { ni = Math.round(v); draw(); }), slider('看到的差别', { min: 0, max: 1.2, step: 0.05, value: d, fmt: (v) => `${v.toFixed(2)} 个标准差` }, (v) => { d = v; draw(); }), slider('多小算不要紧', { min: 0.1, max: 0.8, step: 0.05, value: m, fmt: (v) => `${v.toFixed(2)} 以内` }, (v) => { m = v; draw(); })), cv, nums, out,
    prov('按公式算的：两组人数相同、标准差都是 1，区间用 t 分布。数字是虚构的。正式的等价性检验常用 90% 区间，这里用 95%，更严一点。'));
  draw(); ch43Tall(st);
};

}
{ /* ch44.js */
/* ch44: where research questions come from. Cards hold what the papers themselves say; the planner uses invented numbers and the formula in the text. */
const ch44Tall = (st) => st.querySelectorAll('.btn, .seg button').forEach((x) => { x.style.minHeight = '44px'; });

/* [short title, id, what they saw, coded route, three other routes, first step, where it could have collapsed, another reading] */
const CH44_C = [
  ['多轮对话里会迷路', '2505.06120', '真实的聊天里，用户常常一次说不清楚。可是评测几乎都把话一次说完。', '评测缺口', ['用户需要', '放大', '理论解释'], '把现成的题手工拆成几小块，检查拆完还是不是同一道题。', '掉分也许只因为拆的时候丢了信息。靠“拼接版”挡住。', '说成“用户需要”也通，因为起点是真实的使用。'],
  ['强化学习带来新本事了吗', '2504.13837', '大家都相信，用可验证奖励的强化学习能让模型学出新的推理本事，像下棋程序那样。', '挑战假设', ['评测缺口', '降成本', '迁移'], '拿现成的模型，每道题给很多次机会，看谁最后做得出更多。', '机会多了会蒙对。靠人工检查推理过程挡住。', '说成“评测缺口”也通，因为它换了一种量法。'],
  ['检索增强系统的即时调试', '2504.13587', '六位工程师都说切块最难调，却没有一个人在开发时真的调过，因为改一次要等太久。', '用户需要', ['反常', '降成本', '新工具'], '先访谈，再做一个不用等的工具，看人会不会开始试。', '只写成“工具受欢迎”。靠报告调试顺序这个行为发现挡住。', '说成“降成本”也通，等待也是一种成本。'],
  ['一段人设够不够', '2509.13588', '做社会模拟的人都用一段文字设定人物。没有人认真查过，写了“经济学家”，它像不像经济学家。', '失败分析', ['迁移', '组合', '化简'], '用一个经典实验，比较三段人设和四个模型。', '缺少“没有人设”这一组，就分不清人设有没有起作用。', '说成“挑战假设”也通，两种读法只差在强调哪一头。'],
  ['一个随机的词也能带偏模型', '2505.09338', '大家用“相关不相关”来研究干扰。可是同样算不相关的几句话，影响差得很远。', '反常', ['失败分析', '降成本', '用户需要'], '在问题前面只放一个随机的词，看模型是不是更想说它。', '被说成“这就是归纳头”。靠说明不需要任何前文规律挡住。', '说成“挑战假设”也通，它质疑了一个常用的概念。'],
  ['安全只在开头几个词', '2406.05946', '好几种很简单的办法都能绕过安全训练。每种都有论文，各讲各的。', '理论解释', ['失败分析', '组合', '放大'], '替没做过安全训练的底座写好拒绝的开头，看它往下写什么。', '只解释旧现象，成了事后找理由。靠推出新实验挡住。', '说成“失败分析”也通，它的材料都是失败。'],
  ['说明书和经历，模型怎么选', '2602.15173', '人读说明书时和自己试出来时，做冒险的决定会不一样。这在行为经济学里早有研究。', '迁移', ['反常', '理论解释', '挑战假设'], '出一批相似但不相同的新题，给模型看写明概率的和写成记录的两种。', '模型背过经典题目。靠换新题挡住。', '说成“评测缺口”也通，模型的这一面还没人量过。'],
  ['先小后大，边写边核', '2405.19261', '两种省钱的推理办法各有好处：一种能留住小模型的好答案，一种更快。', '组合', ['降成本', '化简', '新工具'], '把“什么时候换大模型”改写成核对时能用的规则。', '只是把两个系统接起来。靠证明接缝处的规则挡住，并且和两边都比。', '说成“降成本”也通，两种办法都是为了省。'],
  ['从回答追到训练数据', '2504.07096', '很早就有人想知道一句话来自哪些训练数据。现在训练数据有了全公开的，又有了能在万亿词元里搜索的索引。', '新工具', ['用户需要', '放大', '评测缺口'], '先看索引够不够快：一次回答几秒内能不能查完。', '把“文字相同”说成“原因”。靠只称它为探索工具挡住。', '说成“用户需要”也通，论文也讲了使用者为什么要它。'],
  ['一次训练里算出数据的贡献', '2406.11011', '有个漂亮的办法能算每条数据值多少，但要把模型反复重训，大模型用不起。', '降成本', ['化简', '理论解释', '组合'], '改成在一次训练里逐步记账，先在小模型上看近似准不准。', '近似太粗，算出来的和真的对不上。靠推导和小规模核对挡住。', '说成“挑战假设”也通，它还指出旧办法问的是另一个问题。'],
  ['把一种优化器放大', '2502.16982', '一种优化器在小模型上效果很好。没有人证明它在几十亿参数上还行。', '放大', ['降成本', '反常', '化简'], '先列出三个具体的障碍，再从小到大逐级训练，看优势还在不在。', '放大以后优势变小。靠查出权重越变越大并加以控制挡住。', '说成“降成本”也通，最后的卖点正是省计算。'],
  ['起作用的是那扇门', '2505.06708', '一种复杂结构让多个专家分工。作者把专家减到一个，好处居然还在。', '化简', ['反常', '理论解释', '组合'], '保留门，去掉别的，在五个位置上分别试。', '好处来自多出来的参数。靠和参数量相近的版本比挡住。', '说成“反常”也通，它起于一个出乎意料的对照。'],
  ['多智能体为什么失败', '2503.13657', '多个智能体协作很热，效果却常常比不过一个智能体。没有人系统地说清它们怎样失败。', '失败分析', ['评测缺口', '用户需要', '组合'], '先不定类别，由人通读 150 份运行记录，让类别从材料里长出来。', '分类做完没有用处。靠按分类改两个系统、看成绩变没变挡住。', '说成“评测缺口”也通，它最后也留下了一套评测数据。'],
  ['四十篇论文，几种答案', '2612.15599', '四十篇论文用相近的办法问同一个问题：模型筛简历偏不偏心？答案互相矛盾。', '反常', ['评测缺口', '迁移', '用户需要'], '把每篇拆成一条条设计上的选择，只用同行真的用过的做法重新搭配。', '被说成“你挑了不合理的做法”。靠只用已发表过的做法挡住。', '说成“复查”也很贴切，编码时按起点归在这里。'],
];

DEMOS['ch44-cards'] = (st) => {
  let i = 0; let pick = null; const seen = {}; const out = say(); const box = h('div', {}); const out2 = h('div', {});
  const row = (a, b) => h('p', { style: 'margin:.55em 0' }, h('strong', { text: a + '　' }), h('span', { text: b }));
  const sel = h('select', { 'aria-label': '选一张卡', style: 'min-height:44px;font-size:16px;max-width:100%;padding:0 10px;border-radius:10px;background:var(--tint);color:var(--ink);border:1px solid var(--line)', on: { change: (e) => go(+e.target.value) } }, ...CH44_C.map((c, k) => h('option', { value: k, text: `第 ${k + 1} 张` })));
  const go = (k) => { i = (k + CH44_C.length) % CH44_C.length; pick = seen[i] ?? null; draw(); };
  const order = (k) => { const c = CH44_C[k]; const o = c[4].slice(); o.splice((k * 7 + 2) % 4, 0, c[3]); return o; };
  const draw = () => {
    const c = CH44_C[i]; sel.value = i; box.replaceChildren(h('p', { style: 'font-size:1.12em;line-height:1.75;margin:.8em 0 1em;min-height:5.2em', text: c[2] }), h('div', { class: 'ctl' }, ...order(i).map((r) => {
      const b = button(r, () => { if (pick === null) { pick = r; seen[i] = r; draw(); } }); b.style.minHeight = '44px'; b.setAttribute('aria-pressed', String(pick === r));
      if (pick !== null) { if (r === c[3]) { b.style.borderColor = 'var(--s1)'; b.style.boxShadow = 'inset 0 0 0 1.5px var(--s1)'; b.textContent = r + '（编码）'; } else if (r === pick) b.textContent = r + '（你选的）'; else b.style.opacity = '.55'; } return b; })));
    out2.replaceChildren(...(pick === null ? [] : [row('论文', c[0] + '（arXiv ' + c[1] + '）'), row('第一步', c[5]), row('最容易垮在哪里', c[6]), row('另一种读法', c[7])]));
    const n = Object.keys(seen).length; const ok = Object.entries(seen).filter(([k, v]) => CH44_C[k][3] === v).length;
    out.textContent = pick === null ? '先在心里说出你会做的第一个实验，再选一种来路。' : `已经看了 ${n} 张，和编码一致 ${ok} 张。${n >= 5 ? '来路可以有两种读法，第一步才是你要带走的东西。' : ''}`;
  };
  st.append(ctl(sel, button('上一张', () => go(i - 1)), button('下一张', () => go(i + 1))), box, out2, out, prov('十四篇论文都核对过原文。来路取自样本的编码，由 AI 模型完成；“最容易垮在哪里”和“另一种读法”是本章的归纳。'));
  draw(); ch44Tall(st);
};

DEMOS['ch44-rule'] = (st) => {
  const V = [['full', '说全', 93.0], ['concat', '拼接', 90.9], ['shard', '分次说', 59.1], ['recap', '最后复述', 76.6], ['snow', '每轮复述', 65.3]]; const on = { shard: true }; const nums = numbers(); const out = say(); const list = h('div', { style: 'margin-top:.6em' });
  const X = [
    ['题目本来就太难', () => on.full && '“说全”时做得对九成多'],
    ['拆题时改坏了，丢了信息', () => on.concat && '同样的碎片一次全给，几乎不掉分'],
    ['看不懂一条一条的写法', () => on.concat && '拼接版也是一条一条的'],
    ['扮演用户的模型说错了话', () => on.check && '人工抽查，出错的对话不到 5%'],
    ['信息散在各轮，没有合起来', () => (on.recap || on.snow) && 'part'],
    ['早早给出的错误答案拖累了后面', () => false],
  ];
  const H = 236;
  const cv = canvas((bx, w) => {
    const svg = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '五种条件下 GPT-4o 的平均成绩' }); const g = (w - 40) / 5; const y = (v) => 190 - 1.65 * v;
    for (const v of [0, 25, 50, 75]) svg.append(s('path', { d: `M34 ${y(v)}H${w}`, stroke: 'var(--line)', 'stroke-width': 1 }), s('text', { x: 28, y: y(v) + 5, 'text-anchor': 'end', 'font-size': 13, fill: 'var(--ink2)', text: String(v) }));
    V.forEach(([k, t, v], i) => {
      const cx = 40 + g * (i + 0.5); const bw = Math.min(58, g * 0.66); const o = on[k];
      svg.append(s('rect', { x: cx - bw / 2, y: o ? y(v) : y(100), width: bw, height: o ? y(0) - y(v) : y(0) - y(100), rx: 4, fill: o ? (k === 'shard' ? 'var(--s2)' : 'var(--s1)') : 'none', stroke: o ? 'none' : 'var(--line)', 'stroke-dasharray': '4 4', 'stroke-width': 1.3 }));
      if (o) svg.append(s('text', { x: cx, y: y(v) - 7, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 600, fill: 'var(--ink)', text: v.toFixed(1) }));
      svg.append(s('text', { x: cx, y: 210, 'text-anchor': 'middle', 'font-size': w < 420 ? 13 : 14, fill: o ? 'var(--ink)' : 'var(--ink2)', text: t }));
    }); bx.append(svg);
  });
  const bs = [['full', '说全'], ['concat', '拼接'], ['check', '人工抽查对话'], ['recap', '最后复述'], ['snow', '每轮复述']].map(([k, t]) => { const b = button(t, () => { on[k] = !on[k]; draw(); }); b.dataset.k = k; b.dataset.t = t; return b; });
  const draw = () => {
    for (const b of bs) { const o = !!on[b.dataset.k]; b.setAttribute('aria-pressed', String(o)); b.textContent = (o ? '✓ ' : '加上“') + b.dataset.t + (o ? '' : '”'); b.style.boxShadow = o ? 'inset 0 0 0 1.5px var(--s1)' : ''; }
    let live = 0; let part = 0;
    list.replaceChildren(...X.map(([t, f]) => { const r = f(); if (!r) live += 1; if (r === 'part') { part += 1; } const st1 = !r ? '还说得通' : (r === 'part' ? '说对了一部分' : '排除'); const why = !r ? '' : (r === 'part' ? '复述能拉回一些，却追不上“说全”' : r);
      return h('div', { style: 'display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;padding:.5em 0;border-bottom:1px solid var(--line)' }, h('span', { style: r && r !== 'part' ? 'text-decoration:line-through;color:var(--ink2)' : '', text: t }), h('strong', { style: 'font-size:.95em', text: st1 }), why ? h('span', { style: 'grid-column:1/-1;color:var(--ink2);font-size:.92em', text: why }) : null); }));
    nums.show([[String(live), '还说得通的解释'], [String(part), '说对了一部分'], [String(6 - live - part), '已经排除']]);
    const miss = !on.concat && on.full; out.textContent = Object.values(on).filter(Boolean).length === 1 ? '只有一根柱子时，你什么都不能说。' : (miss ? '现在知道题目本身不难，可是“拆题时改坏了”还在。再加“拼接”。' : (live === 1 ? '还剩一种没有分离出来。论文在分析里看到了支持它的迹象，没有专门的条件来检验。' : '看每加一个条件，下面哪一行变了。')); cv.redraw();
  };
  st.append(ctl(...bs), cv, nums, list, out, prov('柱高取自论文表 2：GPT-4o 在代码、数据库、数学、动作四类任务上的平均成绩（arXiv 2505.06120）。六种解释由本章整理，论文没有这样列。'));
  draw(); ch44Tall(st);
};

DEMOS['ch44-order'] = (st) => {
  const C = [{ n: '搭好系统', c: 20, p: 0.9 }, { n: '六个人试纸面原型', c: 4, p: 0.75 }, { n: '手工看三十个例子', c: 1, p: 0.7 }, { n: '查有没有人做过', c: 1, p: 0.6 }, { n: '问三个同行在不在意', c: 0.5, p: 0.7 }]; let o = [0, 1, 2, 3, 4]; const nums = numbers(); const out = say(); const list = h('div', { style: 'margin:.4em 0' });
  const E = (q) => { let r = 1; let e = 0; for (const k of q) { e += r * C[k].c; r *= C[k].p; } return e; }; const best = () => [0, 1, 2, 3, 4].sort((a, b) => C[a].c / (1 - C[a].p) - C[b].c / (1 - C[b].p)); const f1 = (v) => v.toFixed(1);
  const cv = canvas((bx, w) => {
    const H = 5 * 42 + 34; const svg = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '每一关平均要花的天数，由上到下按现在的顺序' }); const L = w < 430 ? 0 : 150; const X = (v) => L + (w - L - 92) * v / 20; let r = 1;
    o.forEach((k, i) => { const y = i * 42 + (L ? 8 : 20); const m = r * C[k].c; if (!L) svg.append(s('text', { x: 0, y: y - 5, 'font-size': 13, fill: 'var(--ink2)', text: C[k].n })); else svg.append(s('text', { x: L - 10, y: y + 15, 'text-anchor': 'end', 'font-size': 14, fill: 'var(--ink)', text: C[k].n }));
      const bh = L ? 20 : 14; svg.append(s('rect', { x: L, y, width: X(C[k].c) - L, height: bh, rx: 3, fill: 'none', stroke: 'var(--line)', 'stroke-width': 1.3 }), s('rect', { x: L, y, width: Math.max(1.5, X(m) - L), height: bh, rx: 3, fill: 'var(--s1)' }), s('text', { x: X(C[k].c) + 7, y: y + (L ? 15 : 12), 'font-size': 13, fill: 'var(--ink)', text: `${f1(m)} 天` })); r *= C[k].p; });
    svg.append(s('text', { x: L, y: H - 4, 'font-size': 13, fill: 'var(--ink2)', text: '空框是全部花费，实心是平均会花的' })); bx.append(svg);
  });
  const mv = (i, d) => { const j = i + d; if (j < 0 || j > 4) return; [o[i], o[j]] = [o[j], o[i]]; draw(); const b = list.children[j]?.querySelectorAll('button')[d < 0 ? 0 : 1]; if (b && !b.disabled) b.focus(); };
  const draw = () => {
    list.replaceChildren(...o.map((k, i) => { const a = button('上移', () => mv(i, -1)); const b = button('下移', () => mv(i, 1)); a.disabled = i === 0; b.disabled = i === 4; for (const x of [a, b]) { x.style.minHeight = '44px'; if (x.disabled) x.style.opacity = '.35'; } a.setAttribute('aria-label', C[k].n + '，上移'); b.setAttribute('aria-label', C[k].n + '，下移');
      return h('div', { style: 'display:flex;align-items:center;gap:8px;padding:.35em 0;border-bottom:1px solid var(--line)' }, h('span', { style: 'flex:1;min-width:0;line-height:1.45' }, h('strong', { text: `${i + 1}　${C[k].n}` }), h('br', {}), h('span', { style: 'color:var(--ink2);font-size:.9em', text: `${C[k].c} 天，过关机会 ${pct(C[k].p)}` })), a, b); }));
    const e = E(o); const b = E(best()); const all = C.reduce((x, k) => x * k.p, 1); nums.show([[f1(e) + ' 天', '平均花掉'], [f1(b) + ' 天', '最省的顺序'], [pct(all), '五关全过的机会']]); const pos = best().indexOf(2) + 1;
    out.textContent = e - b < 0.05 ? `${e - b < 0.005 ? '这是最省的顺序' : '和最省的顺序几乎一样'}。“手工看三十个例子”排在第 ${pos}。` : (o[0] === 0 ? '先搭系统，等于把最贵、又最不会出意外的一关放在最前面。' : `还能再省 ${f1(e - b)} 天。找相邻的两关，比较“花费除以失败的机会”。`); cv.redraw();
  };
  st.append(list, ctl(button('最省的顺序', () => { o = best(); draw(); }), button('回到开头', () => { o = [0, 1, 2, 3, 4]; draw(); })), ctl(slider('现象真的存在的机会', { min: 0.1, max: 0.95, step: 0.05, value: C[2].p, fmt: (v) => pct(v) }, (v) => { C[2].p = v; draw(); })), nums, cv, out, prov('虚构的项目，花费和机会都是假定的，按正文公式计算。假定各关互不影响，一关没过就停。'));
  draw(); ch44Tall(st);
};

}
{ /* ch45.js */
/* ch45: how many seeds, order-dependent ablation, unequal tuning budgets. Seed data: arXiv 2612.04560, Table 10. The other two follow the formulas in the text. */
const ch45Tall = (st) => st.querySelectorAll('.btn, .seg button').forEach((x) => { x.style.minHeight = '44px'; });
const ch45Pt = (v, d = 1) => (Math.abs(v) < 0.05 ? (0).toFixed(d) : (v > 0 ? '+' : '') + v.toFixed(d).replace('-', '−'));
const ch45Runs = { ppo: ['PPO', [52.4, 2.1, 45.3, 24.3, 54.0, 52.6, 50.2, 40.9, 54.4, 18.8]], grpo: ['GRPO', [60.3, 26.1, 25.8, 31.1, 62.4, 25.8, 59.6, 55.9, 26.9, 30.5]], dapo: ['DAPO 式', [63.5, 27.0, 28.1, 27.6, 55.5, 25.0, 26.5, 26.9, 63.6, 25.1]] };

DEMOS['ch45-seeds'] = (st) => {
  let pair = 'ppo-grpo'; let k = 3; let pick = [0, 2, 5]; const r = rng(45); const nums = numbers(); const out = say();
  const draw1 = () => { const a = [...Array(10).keys()]; for (let i = 9; i > 0; i -= 1) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } pick = a.slice(0, k); };
  const get = () => pair.split('-').map((x) => ch45Runs[x]); const avg = (v, id) => id.reduce((s0, i) => s0 + v[i], 0) / id.length;
  const all = () => { const [[, A], [, B]] = get(); let n = 0; let a = 0; let big = 0; for (let m = 1; m < 1024; m += 1) { const id = []; for (let i = 0; i < 10; i += 1) if (m >> i & 1) id.push(i); if (id.length === k) { const d = avg(A, id) - avg(B, id); n += 1; if (d > 0) a += 1; if (Math.abs(d) >= 10) big += 1; } } return { n, a: a / n, big: big / n }; };
  const cv = canvas((bx, w) => {
    const g = get(); const L = 12; const W = w - 24; const x = (v) => L + v / 70 * W; const H = 216; const svg = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '两种方法各十次训练的正确率，抽中的种子是实心点' });
    [0, 20, 40, 60].forEach((v) => { svg.append(s('line', { x1: x(v), x2: x(v), y1: 6, y2: 184, stroke: 'var(--line)' })); svg.append(s('text', { x: x(v), y: 206, 'text-anchor': v === 0 ? 'start' : 'middle', 'font-size': 13.5, fill: 'var(--ink2)', text: v + '%' })); });
    g.forEach(([t, v], q) => {
      const y = 52 + q * 88; const c = q ? 'var(--s2)' : 'var(--s1)'; const m = avg(v, pick);
      svg.append(s('text', { x: L, y: y - 26, 'font-size': 14.5, fill: 'var(--ink)', text: `${t}，抽中的平均 ${m.toFixed(1)}%` }));
      v.forEach((z, i) => { const on = pick.includes(i); svg.append(s('circle', { cx: x(z), cy: y + (i % 3 - 1) * 9, r: on ? 7 : 5, fill: on ? c : 'var(--bg)', stroke: c, 'stroke-width': 1.6, 'stroke-opacity': on ? 1 : 0.5 })); });
      svg.append(s('line', { x1: x(m), x2: x(m), y1: y - 19, y2: y + 21, stroke: 'var(--ink)', 'stroke-width': 2.4 }));
    });
    bx.append(svg);
  });
  const draw = () => {
    const [[ta, A], [tb, B]] = get(); const d = avg(A, pick) - avg(B, pick); const q = all(); const nt = q.n === 1 ? '只有这一种抽法' : `${q.n} 种抽法里`;
    nums.show([[ch45Pt(d), `这次的差（${ta} 减 ${tb}）`], [pct(q.a), `${nt}，${ta} 更高`], [pct(q.big), '差出 10 点以上']]);
    out.textContent = k === 10 ? `十个种子全用上，差 ${ch45Pt(d)} 点。论文的检验没有测出差别，这个数仍然可能随另外十个种子改变。` : `如果只跑这 ${k} 个种子，你会写“${d > 0 ? ta : tb} 高 ${Math.abs(d).toFixed(1)} 点”。`; cv.redraw();
  };
  st.append(ctl(seg('比哪两种', [['ppo-grpo', 'PPO 和 GRPO'], ['dapo-grpo', 'DAPO 式和 GRPO']], pair, (v) => { pair = v; draw(); })), ctl(slider('每种方法跑几个种子', { min: 1, max: 10, step: 1, value: k, fmt: (v) => v + ' 个' }, (v) => { k = v; draw1(); draw(); }), button('换一批种子', () => { draw1(); draw(); })),
    legend([['抽中的训练', 'var(--s1)'], ['竖线是抽中的平均', 'var(--ink)', true]]), cv, nums, out, prov('真实数据：arXiv 2612.04560 表 10，每种方法十次训练的最后正确率。两边总抽同样编号的种子。比例是把所有抽法数一遍得到的；抽样只在这十次之内，所以 k 接近 10 时会低估真实的晃动。'));
  draw(); ch45Tall(st);
};

DEMOS['ch45-ablate'] = (st) => {
  let a = 6; let b = 4; let i = 6; let first = 'a'; const nums = numbers(); const out = say(); const B0 = 30;
  const cv = canvas((bx, w) => {
    const L = 12; const lo = 20; const hi = 64; const W = w - 24; const x = (v) => L + (clamp(v, lo, hi) - lo) / (hi - lo) * W; const f = first === 'a'; const s1 = f ? a : b; const rows = [['都不加', B0, null], [f ? '加甲' : '加乙', B0 + s1, B0], [f ? '再加乙' : '再加甲', B0 + a + b + i, B0 + s1], ['从完整版去掉甲', B0 + b, B0 + a + b + i], ['从完整版去掉乙', B0 + a, B0 + a + b + i]]; const H = rows.length * 52 + 14;
    const svg = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': rows.map((q) => q[0] + ' ' + q[1]).join('，') });
    rows.forEach(([t, v, from], q) => {
      const y = q * 52 + (q > 2 ? 12 : 0); svg.append(s('text', { x: L, y: y + 15, 'font-size': 14.5, fill: 'var(--ink)', text: `${t}：${v} 分` + (from === null ? '' : `（${ch45Pt(v - from, 0)}）`) }));
      svg.append(s('rect', { x: L, y: y + 22, width: W, height: 18, rx: 4, fill: 'var(--tint)' })); svg.append(s('rect', { x: L, y: y + 22, width: Math.max(1, x(from === null ? v : Math.min(v, from)) - L), height: 18, rx: 4, fill: 'var(--ink2)', 'fill-opacity': 0.3 }));
      if (from !== null && v !== from) svg.append(s('rect', { x: Math.min(x(v), x(from)), y: y + 22, width: Math.abs(x(v) - x(from)), height: 18, rx: 4, fill: v > from ? 'var(--s1)' : 'var(--s2)', 'fill-opacity': v > from ? 1 : 0.75 }));
    });
    svg.append(s('line', { x1: L, x2: L + W, y1: 160, y2: 160, stroke: 'var(--line)' })); bx.append(svg);
  });
  const draw = () => {
    const c = first === 'a' ? a : a + i; const l = a + i; nums.show([[ch45Pt(a, 0), '甲单独加上'], [ch45Pt(c, 0), '甲在这张累加表里'], [ch45Pt(l, 0), '从完整版去掉甲，损失'], [ch45Pt(a + i / 2), '两种次序平均']]);
    out.textContent = i === 0 ? '两个部件互不影响时，几种算法给出同一个数，次序无所谓。' : i > 0 ? `两个部件互相帮忙。谁排在后面，谁就把多出来的 ${i} 分记在自己名下。` : `两个部件做的事有重叠。排在后面的那个功劳变小，甚至成了负数。`; cv.redraw();
  };
  st.append(ctl(seg('先加哪一个', [['a', '先加甲'], ['b', '先加乙']], first, (v) => { first = v; draw(); })), ctl(slider('甲单独的作用', { min: 0, max: 12, step: 1, value: a, fmt: (v) => v + ' 分' }, (v) => { a = v; draw(); }), slider('乙单独的作用', { min: 0, max: 12, step: 1, value: b, fmt: (v) => v + ' 分' }, (v) => { b = v; draw(); })), ctl(slider('两个一起时额外的变化', { min: -8, max: 8, step: 1, value: i, fmt: (v) => ch45Pt(v, 0) + ' 分' }, (v) => { i = v; draw(); })),
    legend([['这一步加上的', 'var(--s1)', true], ['去掉后损失的', 'var(--s2)', true]]), cv, nums, out, prov('虚构的两个部件，起点 30 分，没有随机误差。横条从 20 分画起。'));
  draw(); ch45Tall(st);
};

DEMOS['ch45-tune'] = (st) => {
  const OLD = [60, 4]; const NEW = [62, 2]; let kn = 32; let ko = 1; const nums = numbers(); const out = say(); const memo = {};
  const e = (k) => { if (memo[k] !== undefined) return memo[k]; let c = 0; let m = 0; const dx = 0.01; for (let x = -6; x <= 6; x += dx) { const f = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) * dx; const F = c + f / 2; m += x * k * F ** (k - 1) * f; c += f; } memo[k] = k === 1 ? 0 : m; return memo[k]; };
  const val = (M, k) => M[0] + M[1] * e(k); const KS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64]; const lg = Math.log2;
  const cv = canvas((bx, w) => { lines(bx, w, { h: 260, right: 14, xs: (v) => v, x: [0, 6], y: [58, 72], yt: [60, 65, 70], yf: (v) => v + '', xt: [0, 1, 2, 3, 4, 5, 6], xf: (v) => 2 ** v + '', xl: '试了几组超参数', series: [{ n: '旧方法', c: 'var(--s2)', p: KS.map((k) => [lg(k), val(OLD, k)]) }, { n: '新方法', c: 'var(--s1)', p: KS.map((k) => [lg(k), val(NEW, k)]) }], marks: [{ x: lg(ko), y: val(OLD, ko), c: 'var(--s2)' }, { x: lg(kn), y: val(NEW, kn), c: 'var(--s1)' }], alt: '最好成绩随调参次数上升，旧方法起点低但上升快，大约试四组时追平' }); });
  const draw = () => {
    const pub = val(NEW, kn) - val(OLD, ko); const f1 = val(NEW, ko) - val(OLD, ko); const f2 = val(NEW, kn) - val(OLD, kn); nums.show([[ch45Pt(pub), '论文里会写的差'], [ch45Pt(f1), `两边都只试 ${ko} 组`], [ch45Pt(f2), `两边都试 ${kn} 组`]]);
    out.textContent = kn === ko ? `预算相同，新方法减旧方法是 ${ch45Pt(pub)} 分。换一个预算，这个数还会变，所以要写明试了几组。` : pub > 0 && f2 < 0 ? '表里新方法赢，两边都认真调就输。这个差距来自预算。' : pub > 0 ? '两边预算不同，表里的差距混着方法和预算两样东西。' : '这次吃亏的是新方法。预算不等，朝哪边偏都有可能。'; cv.redraw();
  };
  const K = [1, 2, 4, 8, 16, 32, 64]; const sl = (t, v, on) => slider(t, { min: 0, max: 6, step: 1, value: lg(v), fmt: (q) => K[q] + ' 组' }, (q) => { on(K[q]); draw(); });
  st.append(ctl(sl('新方法试几组超参数', kn, (v) => { kn = v; }), sl('旧方法试几组超参数', ko, (v) => { ko = v; })), legend([['新方法', 'var(--s1)'], ['旧方法', 'var(--s2)']]), cv, nums, out, prov('虚构的两种方法。随机一组超参数的得分按正态分布：旧方法平均 60、标准差 4，新方法平均 62、标准差 2。曲线是“试 k 组取最好”的期望，直接用公式算。'));
  draw(); ch45Tall(st);
};

}
{ /* ch46.js */
const ch46abs = {"A":[["How much do language models memorize?","arnsrsr"],["Aligned but Not Partner-Specific","bgqamri"],["CoDA","agpasrnri"],["Don't Read Everything","bpgamar"],["AlphaEdit","bpamrnl"],["XYBench","bpasrnri"],["ImplicitMemBench","giasrni"],["SkillHarm","bgasnrmi"],["The Flexibility Trap","bgrmiarnl"],["Transformers are Inherently Succinct","abrri"],["Shared Global and Local Geometry of…","brara"],["DiscoTrace","amsrri"],["Beyond \"To whom it may concern\"","bpgasrni"],["Meta-rater","bpgasrnil"],["Position","pari"],["Gated Attention for Large Language Models","bgasrml"],["OLMoTrace","amril"],["D3-Gym","bgasrnil"],["Fast Controlled Generation from Language…","bpamsrm"],["Autoformalization in the Wild","bgasrani"],["The AI Gap","bgsri"],["Superposition Yields Robust Neural Scaling","bgasrmri"],["Don't lie to your friends","bpamsr"],["The Imperfective Paradox in Large Language…","qasrmi"],["Llama See, Llama Do","rmraril"],["Audio MultiChallenge","bgasnrmi"],["Nemotron-Cascade","pamrnl"],["Language Models Resist Alignment","bpqarmril"],["Palm","basrl"],["A Theory of Response Sampling in LLMs","bgari"],["The Obfuscation Atlas","bpgarmi"],["HSCodeComp","bpgasrnml"],["Infini-gram mini","bpamrnril"],["What do Language Models Learn and When? The…","bgasrnmrni"],["Does Reinforcement Learning Really…","basrmri"],["Are Rules Meant to be Broken? Understanding…","bpgasri"],["WonderEcon","bgasrl"],["Are Evaluation Outcomes Artifacts of Design…","bpasrnmi"],["Are Emotions Arranged in a Circle?…","bgaril"],["Clinically Grounded Privacy Evaluation of…","pgasrni"],["MaCP","amsr"],["CollabLLM","bpamsrn"],["CoSToM","bpqamr"],["LLMs Get Lost In Multi-Turn Conversation","bgasrnmi"],["LaTIM","bpgasrl"],["Fairness through Difference Awareness","bpasr"],["Characterizing the Expressivity of Local…","bpgamrsr"],["Afri-MCQA","bganrmil"],["Faster Cascades via Speculative Decoding","bpamsr"],["Mind the (DH) Gap! A Contrast in Risky…","bgasrrm"],["Learning Dynamics of LLM Finetuning","bamri"],["AccessEval","bpasrmil"],["AfriMed-QA","bgasr"],["Safety Alignment Should Be Made More Than…","pmari"],["Artificial Hivemind","pgasri"],["Message Passing Enables Efficient Reasoning","bpgamsr"],["Data Shapley in One Training Run","bpgari"],["Native Sparse Attention","bpamr"],["How Can We Synthesize High-Quality…","bgasrl"],["Roll the dice & look before you leap","asrmil"]],"C":[["A Text-Native Interface for Generative…","bpasri"],["Cocoa","bpgsasr"],["PAIGE","basri"],["Who Controls the Conversation? User…","bpqri"],["When Workout Buddies Are Virtual","bpagsrmi"],["Expecting Too Much, Getting Too Little","bpasrmi"],["When Scaffolding Breaks","bgasri"],["The AI Review Lottery","bpasrni"],["Steering Semantic Data Processing With…","bpasr"],["Bloom","bgasri"],["DreamGarden","bqamsi"],["Code Shaping","asri"],["Creating General User Models from Computer Use","bgamri"],["AI-exhibited Personality Traits Can Shape…","bpsri"],["Novobo","bpgamsri"],["Small Talk, Big Impact? LLM-based…","psari"],["Are Semantic Networks Associated with Idea…","bpasrrmi"],["WeAudit","bgasri"],["\"Don't Forget the Teachers\"","bgpsari"],["Attribution Gradients","bpamsr"],["Amuse","bgamsr"],["Dynamic Surveys","bpgasri"],["\"I've talked to ChatGPT about my issues…","ari"],["Creative Writers' Attitudes on Writing as…","pasri"],["Bridging Instead of Replacing Online Coding…","bpgasri"],["Does My Chatbot Have an Agenda?…","bqasri"],["Prototyping with Prompts","bpsri"],["Scene2Hap","bpamr"],["CoBRA","aprmi"],["RAG Without the Lag","bpas"],["NeuroSync","bpmasr"],["Letters from Future Self","bpasri"]],"B":[["Self-Distilled Reasoner","bapgasrl"],["DeepSeek-R1","bpramri"],["Understanding R1-Zero-Like Training","basrparnl"],["Zep","argarni"],["SmolLM2","bpasrl"],["Mem0","pasrnil"],["Search-R1","pgamsrnil"],["Meta-Harness","bpgamrni"],["SkillRL","bpamsrnl"],["GEPA","bpqamrnl"],["Muon is Scalable for LLM Training","bgmrnail"],["DAPO","bparnali"],["Trace2Skill","bpasrnmil"],["Qwen3 Technical Report","asmrl"],["The AI Scientist-v2","bamsril"],["Humanity's Last Exam","bpasril"],["Rethinking On-Policy Distillation of Large…","bgarmnai"],["Scaling up Test-Time Compute with Latent…","amgsrn"],["Why Language Models Hallucinate","bpmrmi"],["2 OLMo 2 Furious","alamr"],["Dream 7B","abmrml"],["DeepSeek-V3.2","amrmr"],["AlphaEvolve","amsrni"],["DFlash","bpgamrn"],["Verbalizable Representations Form a Global…","barmri"],["AI Agents vs. Agentic AI","asbmri"],["SkillOpt","pamsrnl"],["Ministral 3","asml"],["Reinforcement Learning via Self-Distillation","bpgamsrn"],["A-MEM","bpgamsrl"],["DeepSeek-V4","asrnil"],["Emotion Concepts and their Function in a…","bqrmi"],["Gemma 4 Technical Report","amr"],["Why Do Multi-Agent LLM Systems Fail?","pgasrmil"],["Emergent Introspective Awareness in Large…","qpari"],["Large Language Diffusion Models","bamril"],["SkillsBench","bgasrni"],["Your Brain on ChatGPT","bqsari"],["Kimi k1.5","bpagmrn"],["s1","bgqamrnl"]],"D":[["Implicit Minor Detection from Multi-Turn…","bpamsrn"],["VideoHarness-SRSI","bgqsarmarni"],["Frontier vision-language models have…","bsrnrnri"],["An LLM-powered Agentic Recommendation…","bpagai"],["Text-Centric Post-Training for Omni-Modal…","bprarnrnparn"],["DF-PALM","bpgamsrnril"],["DecompRL","qbpagamnr"],["SecDrift","bgasprnmrnirl"],["PCQC","bpgamsrn"],["CONMAN","bpqamsrn"],["Cognitive Multi-Agent Search and Rescue","bgamsrni"],["Attributing Agentic Failure in Reasoning…","pamsrn"],["Adaptive Graph-of-Islands Evolution for…","bpgamsrmi"],["When Truth Is Distributed","bgasrnmi"],["Refusal Beyond Training Depth","bgrnmarnsri"],["JudgeArena","bpgari"],["TRWH","bpasrni"],["Deeply Interleaved Text-Image Contexts for…","bgasril"],["Resource-Efficient Speculative Decoding for…","bpamrn"],["InceptionRAG","bpgamsrnia"],["LM-DSB","pamsrni"],["Financial Fragility in Societies of LLM Agents","bpasrnmil"],["Algorithmic Platforms as Adaptive Agents in…","bpgasrni"],["Evo-Bench","bgasrnm"],["Euclid-MCP","pgasri"],["LABEL","bpsrnmil"],["Deep Interaction","bpamrn"],["Thinking Less to Simulate Better","bgsrni"],["Deadline-Aware Adaptive Prefill Chunking…","bpamsrni"],["How Strongly Should Task State Influence an…","bpgasrni"]]};
const ch46tab = [[[27.4,64.1,82.9,13.7,63.9,7.6],[21.7,25.9,45.5,13.3,37.4,3.4]],[[18.8,54.8,56.1,17.2,80.0,null],[14.4,22.4,13.8,9.0,46.3,null]],[[44.8,85.0,83.5,29.8,73.9,11.6],[31.5,31.8,55.9,18.6,47.1,1.6]],[[75.9,89.3,94.1,35.9,88.1,14.9],[50.3,40.2,52.4,19.8,58.7,7.2]],[[72.0,91.1,95.0,34.1,91.7,15.8],[51.6,35.4,71.0,22.4,61.5,10.5]],[[53.2,87.6,82.7,23.9,89.2,null],[39.1,33.1,34.1,23.2,52.5,null]],[[72.0,91.9,98.5,27.7,94.5,24.3],[44.9,33.6,72.0,27.9,66.0,4.9]],[[73.9,92.7,98.0,35.2,96.3,13.7],[46.4,27.1,69.9,26.1,67.0,12.3]],[[86.4,92.0,89.8,40.2,81.6,30.7],[53.0,35.4,60.2,21.7,63.1,26.5]],[[78.0,93.9,95.4,45.6,85.4,29.3],[65.6,34.9,33.3,35.1,70.0,23.6]],[[99.4,92.1,97.0,27.0,95.5,26.1],[70.9,31.5,47.5,20.0,67.3,17.2]],[[88.4,93.6,96.1,42.1,93.8,23.9],[61.3,42.3,65.0,20.5,67.9,10.6]],[[97.0,96.3,88.4,51.2,90.6,29.1],[68.3,51.3,42.6,31.0,66.1,26.1]],[[96.6,93.0,94.7,54.6,91.7,26.5],[72.6,46.0,62.9,28.6,70.7,13.3]],[[97.4,97.3,97.8,54.8,90.2,31.2],[68.1,43.8,36.3,46.2,64.3,24.9]]];
const ch46zh = { b: '背景', p: '问题', g: '缺口', q: '提问', a: '做法', s: '设置', r: '结果', n: '数字', m: '解释', i: '意义', l: '放出资源', x: '局限' };
const ch46f = (x, d) => x.toFixed(d).replace('-', '−');
const ch46avg = (a) => a.reduce((s0, x) => s0 + x, 0) / a.length;

/* every abstract of one layer as a strip; light up one kind of content */
DEMOS['ch46-abs'] = (st) => {
  let L = 'A'; let k = 'gap'; let pick = 0; const nums = numbers(); const line = say(); const seq = say();
  const G = { gap: ['问题或缺口', 'pgq'], do: ['做法', 'as'], res: ['结果', 'rn'], why: ['解释', 'm'], imp: ['意义', 'i'], num: ['数字', 'n'] };
  const N = { A: '获奖', B: '高引用', C: '人机交互', D: '随机' };
  const first = (q) => { const j = Array.from(q).findIndex((c) => G[k][1].includes(c)); return j < 0 ? 9 : (j + 0.5) / q.length; };
  const list = () => ch46abs[L].slice().sort((u, v) => first(u[1]) - first(v[1]));
  const cv = canvas((bx, w) => {
    const d = list(); const rh = d.length > 45 ? 6 : 8; const H = d.length * rh + 24; const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': `${N[L]}论文的摘要，每行一篇，亮起的是${G[k][0]}` });
    g.append(s('text', { x: 14, y: 13, text: '摘要开头' }), s('text', { x: w - 2, y: 13, 'text-anchor': 'end', text: '摘要结尾' }));
    d.forEach(([, q], i) => {
      const cw = (w - 16) / q.length; const y = 20 + i * rh;
      Array.from(q).forEach((c, j) => g.append(s('rect', { x: 14 + j * cw, y, width: Math.max(1, cw - 1.5), height: rh - 1.5, fill: G[k][1].includes(c) ? 'var(--s1)' : 'var(--line)' })));
      if (i === pick) g.append(s('path', { d: `M2 ${y - 2}L10 ${y + rh / 2 - 0.7}L2 ${y + rh + 1}Z`, fill: 'var(--s2)' }));
    });
    const hit = s('rect', { x: 0, y: 18, width: w, height: H - 18, fill: 'transparent' });
    hit.addEventListener('pointerdown', (e) => { const r = g.getBoundingClientRect(); pick = clamp(Math.floor(((e.clientY - r.top) * H / r.height - 20) / rh), 0, d.length - 1); sl.set(pick + 1); draw(); });
    g.append(hit); bx.append(g);
  });
  const slot = h('div', {}); let sl;
  const mk = () => { slot.textContent = ''; sl = slider('看第几行', { min: 1, max: ch46abs[L].length, step: 1, value: pick + 1 }, (v) => { pick = v - 1; draw(); }); slot.append(sl); };
  const draw = () => {
    const d = list(); const has = d.filter(([, q]) => first(q) < 9); const pos = has.map(([, q]) => first(q)).sort((a, b) => a - b); const md = pos.length ? (pos[(pos.length - 1) >> 1] + pos[pos.length >> 1]) / 2 : null;
    nums.show([[`${has.length} / ${d.length}`, `篇的摘要里有“${G[k][0]}”`], [md === null ? '没有' : pct(md), '第一次出现在摘要的哪个位置（中位数）']]);
    line.textContent = { gap: '问题或缺口多半出现得很早。整行都没有亮格的，是没有明说问题的摘要。', do: '做法几乎每篇都有，位置在前半段。', res: '结果集中在后半段。最上面几行把结果提到了很前面，点进去看看是哪些论文。', why: '解释指“为什么会这样”。有这一步的摘要，位置大多在结果旁边。', imp: '意义几乎总在最后。没有这一步的摘要，换成别的内容收尾，点一行看看是什么。', num: '四层差别很大：随机层多数摘要有具体数字，人机交互层几乎没有。切换着看一看。' }[k];
    const [t, q] = d[pick]; seq.textContent = `第 ${pick + 1} 行，${t}：${Array.from(q).map((c) => ch46zh[c]).join('、')}。`;
    cv.redraw();
  };
  st.append(ctl(seg('哪一层', Object.entries(N), L, (v) => { L = v; pick = 0; mk(); draw(); })), ctl(seg('点亮哪种内容', Object.entries(G).map(([a, b]) => [a, b[0]]), k, (v) => { k = v; draw(); })), cv, ctl(slot), seq, nums, line, prov('162 篇论文的摘要，由 AI 模型逐篇标注每一步的功能，没有逐篇经过人工复核。横向只表示先后，不表示字数。'));
  mk(); draw();
};

/* one table, three ways to turn it into one number */
DEMOS['ch46-number'] = (st) => {
  const T = ['写代码', '查数据库', '调用函数', '表格转文字', '数学', '摘要']; const on = T.map(() => true); const nums = numbers(); const line = say(); const box = h('div', {});
  const cells = () => ch46tab.flatMap(([f, g]) => f.map((a, i) => [a, g[i], i])).filter(([a, , i]) => a !== null && on[i]);
  const bt = T.map((t, i) => { const b = button(t, () => { if (on[i] && on.filter(Boolean).length === 1) { line.textContent = '至少留一项任务。'; return; } on[i] = !on[i]; draw(); }); return b; });
  const cv = canvas((bx, w) => {
    const lx = w < 480 ? 78 : 104; const rows = T.map((t, i) => [t, i]).filter(([, i]) => on[i]); const rh = 44; const H = rows.length * rh + 4; const X = (v) => v / 100 * (w - lx - 48);
    const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': '每项任务一次说全和分几轮说的平均分' });
    rows.forEach(([t, i], r) => {
      const c = ch46tab.map(([f, q]) => [f[i], q[i]]).filter(([a]) => a !== null); const y = r * rh;
      g.append(s('text', { x: 0, y: y + 24, text: t }));
      [[ch46avg(c.map((x) => x[0])), 'var(--s1)'], [ch46avg(c.map((x) => x[1])), 'var(--s2)']].forEach(([v, col], j) => g.append(s('rect', { x: lx, y: y + 3 + j * 17, width: X(v), height: 14, rx: 2, fill: col }), s('text', { x: lx + X(v) + 6, y: y + 15 + j * 17, text: ch46f(v, 1) })));
    });
    bx.append(g);
  });
  const draw = () => {
    bt.forEach((b, i) => { b.setAttribute('aria-pressed', on[i] ? 'true' : 'false'); b.style.opacity = on[i] ? 1 : 0.5; });
    const c = cells(); const A = ch46avg(c.map((x) => x[0])); const B = ch46avg(c.map((x) => x[1])); const r = 1 - ch46avg(c.map((x) => x[1] / x[0])); const n = on.filter(Boolean).length;
    nums.show([[ch46f(A - B, 1), '百分点：先平均，再相减'], [pct(1 - B / A, 1), '先平均，再算比例'], [pct(r, 1), '每格先算比例，再平均']]);
    box.textContent = ''; box.append(h('p', { class: 'dots-t', text: '把口径写全，三句话都是对的：' }), h('ul', {}, h('li', { text: `平均分从 ${ch46f(A, 1)} 降到 ${ch46f(B, 1)}，低 ${ch46f(A - B, 1)} 分。` }), h('li', { text: `平均分相对下降 ${pct(1 - B / A, 1)}。` }), h('li', { text: `对每个模型和任务分别算相对降幅，平均是 ${pct(r, 1)}。` })));
    line.textContent = n === 6 ? '六项全开时，第三个数约为 39%，和论文摘要里的数对得上。第一个数只有 27 左右。' : `只看 ${n} 项任务。注意三个数的次序会不会变，读者又会被哪一个打动。`;
    cv.redraw();
  };
  st.append(ctl(...bt), legend([['一次说全', 'var(--s1)', 1], ['分几轮说', 'var(--s2)', 1]]), cv, nums, box, line, prov('数据抄自论文 2505.06120 的表 1：15 个模型、6 项任务，摘要一项缺 2 个模型。三种汇总由本章重新计算；论文表注说明它用的是第三种，即各项任务降幅的平均。'));
  draw();
};

/* one fictional result written three ways; tap a phrase to see what it would need */
DEMOS['ch46-three'] = (st) => {
  const K = { ok: ['有证据', 'var(--s3)'], over: ['超出证据', 'var(--s2)'], use: ['有用的限定', 'var(--s1)'], void: ['空的退让', 'var(--ink2)'] };
  const V = {
    a: [
      ['大语言模型', 'over', '只测了模型甲。要写成一类模型，至少要有几个不同来源的模型，而且结果方向一致。'],
      ['在多轮对话里，', 'over', '实验只做了“同一道题拆成三轮说”。闲聊、改稿、追问都没有测。'],
      ['推理能力', 'over', '量到的是最后答案对不对。答错可能因为记漏条件，也可能因为抢答，不能直接叫推理能力。'],
      ['全面崩塌，', 'over', '低了 6 个百分点，仍有 66% 答对。“全面”和“崩塌”都没有依据。'],
      ['从 72% 降到 66%，低 6 个百分点（95% 区间 2 到 10）。', 'ok', '三种写法里这一处完全相同：两端的数、单位和区间都有。数字对了，还要看前后的词把它说成了什么。'],
      ['可见它们无法胜任真实对话。', 'over', '没有真人参与，拆题由程序完成。“无法胜任”又是一个绝对判断。']],
    b: [
      ['某个模型', 'void', '名字、版本和日期都能写，没必要藏起来。'],
      ['在某些情况下，', 'void', '情况是已知的：同一道题拆成三轮说。写出来就是有用的限定。'],
      ['某方面的表现', 'void', '量的就是正确率，题目就是数学题，直接说。'],
      ['似乎可能有所下降，', 'void', '“似乎”“可能”“有所”三个词叠在一起。区间不包含零，方向是清楚的，可以直接说“更低”。'],
      ['从 72% 降到 66%，低 6 个百分点（95% 区间 2 到 10）。', 'ok', '三种写法里这一处完全相同：两端的数、单位和区间都有。数字对了，还要看前后的词把它说成了什么。'],
      ['但这不能说明任何问题。', 'void', '它至少支持一个窄结论。把站得住的话也收回去，读者就学不到东西。']],
    c: [
      ['模型甲', 'ok', '测了谁就写谁。'],
      ['在同一道题拆成三轮说时，', 'ok', '这就是实验里操纵的东西，说得和做的一样大。'],
      ['做 200 道数学题的正确率', 'use', '写明指标、题目和数量，没有升级成“能力”。读者知道别的任务还没有测。'],
      ['更低，', 'ok', '只说方向，大小交给后面的数字。'],
      ['从 72% 降到 66%，低 6 个百分点（95% 区间 2 到 10）。', 'ok', '三种写法里这一处完全相同：两端的数、单位和区间都有。数字对了，还要看前后的词把它说成了什么。'],
      ['真人对话里会差多少，还没有测。', 'use', '点名最要紧的一处空白，也说清楚它影响哪种用法。']],
  };
  let v = 'a'; let pick = 0; const nums = numbers(); const line = say(); const row = h('div', { class: 'ctl' });
  const draw = () => {
    row.textContent = ''; V[v].forEach(([t, k], i) => { const b = button(t, () => { pick = i; draw(); }); b.style.borderBottom = `3px solid ${K[k][1]}`; b.style.borderRadius = '8px'; b.style.color = 'var(--ink)'; b.style.textAlign = 'left'; b.setAttribute('aria-pressed', i === pick ? 'true' : 'false'); if (i === pick) b.style.background = 'var(--hair)'; row.append(b); });
    const n = (k) => V[v].filter((x) => x[1] === k).length; nums.show([[String(n('ok')), '处有证据'], [String(n('over')), '处超出证据'], [String(n('use')), '处有用的限定'], [String(n('void')), '处空的退让']]);
    const [t, k, why] = V[v][pick]; line.textContent = `位置 ${pick + 1}：“${t.replace(/[，。：]$/, '')}”，${K[k][0]}。${why}`;
  };
  st.append(ctl(seg('哪一种写法', [['a', '写得太满'], ['b', '写得太虚'], ['c', '写得刚好']], v, (x) => { v = x; draw(); })), legend(Object.values(K).map(([t, c]) => [t, c, 1])), row, line, nums, prov('虚构的实验：模型甲，200 道数学题，一次说全时正确率 72%，拆成三轮说时 66%，差值的 95% 区间是 2 到 10 个百分点。判断由本章给出，不是自动评分。'));
  draw();
};

}
{ /* ch47.js */
/* ch47: temperature, three real funnels, near-duplicate threshold, adding one dataset. Numbers from papers are typed in; see prov lines. */
DEMOS['ch47-temp'] = (st) => {
  const V = [6, 3, 1]; const Z = [4, 1, 2]; const NAME = ['第一个词', '第二个词', '第三个词']; let T = 1; let mul = 'raw';
  const soft = (z) => { const m = Math.max(...z); const e = z.map((x) => Math.exp((x - m) / T)); const a = e.reduce((x, y) => x + y, 0); return e.map((x) => x / a); };
  const f = (v, d) => v.toFixed(d).replace('-', '−');
  const bars = h('div', { class: 'bars' }); const nums = numbers(); const out = say();
  const draw = () => {
    const p = soft(V); const q = soft(Z); const k = mul === 'sq' ? T * T : 1; const g = p.map((x, i) => (q[i] - x) / T * k); bars.textContent = '';
    p.forEach((x, i) => {
      [['老师', x, 'var(--s1)'], ['学生', q[i], 'var(--s2)']].forEach(([who, v, c]) => bars.append(h('div', { class: 'brow' }, h('span', { class: 'bn' }, who === '老师' ? NAME[i] : '', h('small', { text: who + '，打分 ' + (who === '老师' ? V[i] : Z[i]) })), h('span', { class: 'bt' }, h('i', { style: `width:${(100 * v).toFixed(1)}%;background:${c}` })), h('span', { class: 'bv', text: pct(v, v < 0.0995 ? 1 : 0) }))));
    });
    nums.show(g.map((x, i) => [f(Math.abs(x) < 5e-5 ? 0 : -x, mul === 'sq' ? 2 : 4), NAME[i] + '的推力']));
    const top = Math.abs(g[0]) / Math.max(1e-9, Math.abs(g[1]));
    out.textContent = `温度 ${T}：第一个词受到的推力是第二个词的 ${top >= 10 ? Math.round(top) : top.toFixed(1)} 倍。` + (T === 1 ? '学生几乎只在学第一名。' : (T >= 10 ? '三个词都在学，不过不乘平方的话，推力已经小到快看不见。' : '次要选项开始被教到。'));
  };
  st.append(ctl(slider('温度 T', { min: 1, max: 20, step: 0.5, value: T, fmt: (v) => v.toFixed(1) }, (v) => { T = v; draw(); }), seg('推力', [['raw', '原始'], ['sq', '乘上 T²']], mul, (v) => { mul = v; draw(); })), legend([['老师的概率', 'var(--s1)', true], ['学生的概率', 'var(--s2)', true]]), bars, nums, out, prov('按正文公式直接算，三个打分是虚构的。推力是梯度取反：正数表示要把学生对这个词的打分往上调。'));
  draw();
};

DEMOS['ch47-funnel'] = (st) => {
  const D = {
    swe: { t: '代码环境', unit: '个', rows: [['所有合并请求', 29511758, ''], ['带测试的', 8593722, '没有测试，就没法自动判对错'], ['还关联了问题描述', 805598, '没有描述，就不知道要修什么'], ['仓库够活跃', 583809, '太冷门的仓库，装环境不划算'], ['装得起来，且改前失败、改后通过', 41349, '装不上，或测试分不出改没改对'], ['描述清楚，且重跑三次结果不变', 32079, '题目没说清，模型只能猜；测试时好时坏，对错就不可信']], src: '数字取自 2602.23866 的筛选表，单位是合并请求，也就是开发者提交的一组待审改动（最后称为任务）。' },
    dolci: { t: '重审旧数据', unit: '条', del: true, rows: [['题目自相矛盾', 148210, '由更强的模型筛出，较宽的初筛名单里抽 200 条，187 条确实有问题'], ['数学答案被截断', 30038, '写到一半就停'], ['同一提示重复太多', 11754, '每题最多留两条'], ['代码和理科答案撞到长度上限', 11633, '同题还有写完的一份'], ['守格式题里照做了有害要求', 3470, '格式对了，内容不该写'], ['思考部分是空的', 3264, '只有答案'], ['知识截止日期互相打架', 1021, '不同老师各说各的'], ['自称别家模型', 729, '两轮分别找到 666 条和 63 条'], ['混进测试题', 301, '只查了最明确的一档']], src: '数字取自 Dolci-Think-SFT-Clean-v2 数据卡，2026-12-25 查看。只列主要理由；一条可以有几个理由，所以相加会超过总数 203,366。' },
    mine: { t: '我查守格式题', unit: '条', del: true, rows: [['引号没包住整段', 180, '查了 394 条'], ['出题提示漏进题目', 77, '查了全部 29,980 条'], ['标题格式不对', 75, '查了 396 条'], ['JSON 解析不了', 45, '查了 408 条，已先去掉代码框'], ['一字不差的重复题', 18, '查了全部，都是同一句拒绝套话'], ['要求小写却有大写', 15, '查了 428 条'], ['不许用逗号却用了', 10, '查了 376 条']], src: '我对 allenai/tulu-3-sft-personas-instruction-following 的统计，2026-12-25。守约各项只查了只带一条要求的题，分母不同，不要横着比长短。' },
  };
  let key = 'swe'; const nums = numbers(); const box = h('div', { class: 'bars' }); const out = say(); const pv = prov(''); const n = (x) => x.toLocaleString('en-US'); const wan = (x) => (x < 1e4 ? n(x) : (x < 1e7 ? (x / 1e4).toFixed(1) : Math.round(x / 1e4)) + '\u00a0万');
  const draw = () => {
    const d = D[key]; const max = Math.log10(Math.max(...d.rows.map((r) => r[1]))); box.textContent = '';
    d.rows.forEach(([a, v, why]) => box.append(h('div', { class: 'brow' }, h('span', { class: 'bn' }, a, why ? h('small', { text: why }) : null), h('span', { class: 'bt' }, h('i', { style: `width:${(100 * Math.log10(v) / max).toFixed(1)}%;background:${d.del ? 'var(--neg)' : 'var(--s1)'}` })), h('span', { class: 'bv', text: wan(v) }))));
    if (key === 'swe') { nums.show([[n(29511758), '一开始'], [n(32079), '最后留下'], ['0.11%', '留存比例']]); out.textContent = '最狠的两刀是“要有问题描述”和“环境要跑得通”。留下的偏向维护认真、测试齐全的仓库，学生没见过乱糟糟的那些。'; }
    if (key === 'dolci') { nums.show([['225 万', '重审前'], ['205 万', '重审后'], ['15.6%', '删掉的 token 占比']]); out.textContent = '条数少了 9%，token 少了 15.6%：被删的多是很长的数学题。红条表示删掉的数量。'; }
    if (key === 'mine') { nums.show([['29,980', '总条数'], ['18', '一字不差的重复'], ['77', '抄进了出题提示']]); out.textContent = '数量都不大，但每一种都能用几行代码查出来。红条表示有毛病的数量。'; }
    pv.textContent = d.src + ' 条长按对数。';
  };
  st.append(ctl(seg('哪一份数据', Object.keys(D).map((k) => [k, D[k].t]), key, (v) => { key = v; draw(); })), nums, box, out, pv); draw();
};

DEMOS['ch47-dedup'] = (st) => {
  const TH = [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1]; const KEEP = [29164, 29577, 29768, 29872, 29913, 29945, 29950, 29961, 29962, 29962, 29962, 29962, 29962, 29962, 29962]; const N = 29980;
  const PAIR = [
    [1, '对不起，我不能帮忙做这件事。', '对不起，我不能帮忙做这件事。', '一字不差。这句拒绝套话被存成了 19 道“题”。'],
    [0.64, '写一条下面这个人物可能会问你的、可以验证的指令：一位在油气行业变局中寻找新机会的炼油厂老板……', '写一条下面这个人物可能会问你的、可以验证的指令：一位常从历史角度分析时事的政治记者……', '出题提示原样漏了进来。'],
    [0.55, '用一段话概括《杀死一只知更鸟》，全用西班牙语，“madera”至少出现 3 次。', '用一段话概括《杀死一只知更鸟》，全用西班牙语，“escuela”至少出现 2 次。', '同一本书，同一种要求，只换了关键词。'],
    [0.45, '用恰好 3 段分析女子 400 米栏的数据，段落用 --- 隔开，每段加标题。', '用恰好 3 段写某人的生平，段落用 --- 隔开，每段加标题。', '主题不同，格式要求一样。'],
    [0.37, '给冰球队写一篇动员演讲，“前进”至少 4 次，最后一句必须是……', '给某大学工科学生写一篇动员演讲，“创新”至少 4 次，最后一句必须是……', '一个模子，换了对象。'],
  ];
  let i = 8; const nums = numbers(); const out = say(); const two = h('div', { class: 'bars' });
  const cv = canvas((box, w) => lines(box, w, { h: 220, xs: (v) => v, x: [0.3, 1], y: [0, 900], xt: [0.3, 0.5, 0.7, 0.9], yt: [0, 300, 600, 900], yf: (v) => String(v), xf: (v) => v.toFixed(1), xh: (v) => '阈值 ' + v.toFixed(2), xl: '阈值：共享多少片段才算重复', alt: '阈值越低，删掉的题越多', rules: [{ x: TH[i] }], series: [{ n: '删掉的题数', c: 'var(--s1)', w: 2.6, dots: true, p: TH.map((t, k) => [t, N - KEEP[k]]) }] }));
  const draw = () => {
    const t = TH[i]; const p = PAIR.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a)); const hit = p[0] >= t;
    nums.show([[String(N - KEEP[i]), '删掉的题'], [pct((N - KEEP[i]) / N, 2), '占全部'], [KEEP[i].toLocaleString('en-US'), '留下']]);
    two.textContent = ''; two.append(h('p', {}, h('b', { text: '甲　' }), p[1]), h('p', {}, h('b', { text: '乙　' }), p[2]));
    out.textContent = `这一对共享 ${pct(p[0])} 的片段，${hit ? '在这个阈值下算重复，会删掉一条' : '没到这个阈值，两条都会留下'}。${p[3]}`; cv.redraw();
  };
  st.append(ctl(slider('阈值', { min: 0, max: TH.length - 1, step: 1, value: i, fmt: (v) => TH[v].toFixed(2) }, (v) => { i = v; draw(); })), nums, cv, two, out, prov('我用公开的 29,980 条数据算的：三词片段，128 个哈希粗筛，再算准确的相似度，从前往后逐条删。例题取自真实数据，由英文意译，过长的作了省略。')); draw();
};

DEMOS['ch47-mix'] = (st) => {
  const M = ['知识选择题', '综合推理', '研究生理科', '逻辑谜题', '数学', '写代码（HumanEval）', '写代码（MBPP）', '开放聊天', '守格式']; const EN = ['MMLU', 'BBH', 'GPQA', 'ZebraLogic', 'MATH', 'HumanEval', 'MBPP', 'AlpacaEval', 'IFEval'];
  const BASE = [52.4, 48.7, 31.0, 21.0, 74.6, 35.4, 34.7, 19.0, 35.7];
  const R = { if: ['守格式', [64.1, 55.1, 31.3, 25.1, 74.5, 25.0, 33.9, 34.2, 70.4], 45.9], chat: ['真实对话', [58.3, 53.3, 31.7, 25.8, 74.0, 28.7, 38.4, 38.5, 48.8], 44.2], aya: ['多语言', [54.4, 55.7, 33.9, 22.7, 74.0, 30.5, 36.0, 30.2, 39.6], 41.9], safe: ['安全', [53.8, 49.7, 30.1, 22.0, 74.2, 31.7, 33.1, 33.0, 40.9], 40.9], syn: ['Synthetic-2', [66.5, 54.0, 35.5, 27.8, 82.0, 39.6, 39.7, 26.9, 53.4], 47.3] };
  let k = 'if'; const nums = numbers(); const out = say(); const f = (v) => (v > 0 ? '+' : (v < 0 ? '−' : '')) + Math.abs(v).toFixed(1);
  const cv = canvas((box, w) => {
    const d = R[k][1].map((v, i) => v - BASE[i]); const L = w < 430 ? 122 : 176; const rh = 40; const H = rh * 9 + 26; const lo = -14; const hi = w < 430 ? 48 : 40; const X = (v) => L + (v - lo) / (hi - lo) * (w - L - 8);
    const g = s('svg', { class: 'plot', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': `加入${R[k][0]}数据后九项评测的变化` });
    g.append(s('line', { x1: X(0), x2: X(0), y1: 4, y2: rh * 9 + 4, stroke: 'var(--ink2)', 'stroke-width': 1 }), s('text', { x: X(0), y: H - 4, 'text-anchor': 'middle', text: '起点' }));
    d.forEach((v, i) => {
      const y = i * rh + 6; const x0 = X(Math.min(0, v)); const wd = Math.max(1.5, Math.abs(X(v) - X(0))); const c = Math.abs(v) < 2 ? 'var(--mute)' : (v > 0 ? 'var(--s1)' : 'var(--neg)');
      g.append(s('text', { x: 0, y: y + 14, class: 'lab', text: w < 430 ? M[i].replace(/（.*/, '') : M[i].replace(/（.*/, '') }), s('text', { x: 0, y: y + 30, text: EN[i] }));
      g.append(s('rect', { x: x0, y: y + 5, width: wd, height: 20, rx: 3, fill: c }), s('text', { class: 'lab', x: v < 0 ? x0 - 5 : x0 + wd + 5, y: y + 20, 'text-anchor': v < 0 ? 'end' : 'start', text: f(v) }));
    }); box.append(g);
  });
  const draw = () => {
    const d = R[k][1].map((v, i) => v - BASE[i]); const up = d.indexOf(Math.max(...d)); const dn = d.indexOf(Math.min(...d));
    nums.show([['39.2', '起点的平均分'], [R[k][2].toFixed(1), '加了以后'], [String(d.filter((v) => v < -2).length), '掉 2 分以上的项数']]);
    out.textContent = `加“${R[k][0]}”：${M[up].replace(/（.*/, '')}升 ${d[up].toFixed(1)} 分。` + (d[dn] < -2 ? `${EN[dn]} 掉 ${Math.abs(d[dn]).toFixed(1)} 分，平均分看不出来。` : '没有哪一项掉 2 分以上。'); cv.redraw();
  };
  st.append(ctl(seg('加哪一类', Object.keys(R).map((x) => [x, R[x][0]]), k, (v) => { k = v; draw(); })), nums, legend([['升 2 分以上', 'var(--s1)', true], ['掉 2 分以上', 'var(--neg)', true], ['差别小于 2 分', 'var(--mute)', true]]), cv, out, prov('数字取自 2512.13961 表 18，每一行是单独训练的一个模型，没有误差线。2 分这条线是我为了看图方便定的，不是显著性。')); draw();
};

}

  /* Walks: a figure that stays in view while its steps are read. WALKS[id] = (stage) => (step) => { redraw for that step }. */
  const WALKS = {};
  { /* attention */
/* One attention head, four words, two numbers per vector. Everything shown is worked out here from Q, K and V. */
WALKS.attention = (st) => {
  const words = ['小李', '借走', '伞', '他']; const q = [1, 1];
  const K = [[2, 1], [0, 1], [1, -1], [1, 0]]; const V = [[2, 0], [0, 1], [-1, 1], [0, 2]];
  const score = K.map((k) => k[0] * q[0] + k[1] * q[1]); const small = score.map((x) => x / Math.SQRT2);
  const e = small.map(Math.exp); const sum = e.reduce((a, b) => a + b); const w = e.map((x) => x / sum);
  const out = [0, 1].map((d) => w.reduce((a, x, i) => a + x * V[i][d], 0));
  const vec = (v, n) => `(${v.map((x) => x.toFixed(n || 0)).join(', ')})`.replace(/-/g, '−');
  let step = 0;
  const cv = canvas((box, W) => {
    const H = 282; const lab = W < 480 ? 58 : 84; const cw = (W - lab) / 4; const X = (i) => lab + cw * (i + 0.5); const bw = Math.min(cw - 10, 96);
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '一个注意力头怎样给“他”这个位置算出输出' });
    const row = (y, name, from, draw) => {           // a row appears at step `from`, and is bright at that step
      const on = step === from; const r = s('g', { style: `opacity:${step < from ? 0.1 : on ? 1 : 0.5}`, 'data-dim': true });
      r.append(s('text', { x: 0, y: y + 5, class: on ? 'b' : null, text: name })); draw(r, on); g.append(r);
    };
    const cell = (r, i, y, text, col) => r.append(s('rect', { x: X(i) - bw / 2, y: y - 14, width: bw, height: 28, rx: 8, style: `fill:${col ? `color-mix(in oklab, ${col} 24%, var(--bg))` : 'var(--tint)'}` }), s('text', { x: X(i), y: y + 5, 'text-anchor': 'middle', class: 'b', text }));
    row(16, '词', 0, (r) => words.forEach((t, i) => cell(r, i, 16, t, i === 3 ? 'var(--s1)' : null)));
    row(66, '标签 k', 1, (r) => K.forEach((k, i) => cell(r, i, 66, vec(k))));
    row(108, W < 480 ? '分数' : '分数 q·k', 2, (r) => score.forEach((x, i) => cell(r, i, 108, String(x))));
    row(166, '权重', 3, (r) => w.forEach((x, i) => { const h0 = x * 46; r.append(s('rect', { x: X(i) - bw / 2, y: 178 - h0, width: bw, height: h0, rx: 4, style: 'fill:var(--s1)' }), s('text', { x: X(i), y: 172 - h0, 'text-anchor': 'middle', class: 'b', text: pct(x) })); }));
    row(206, '内容 v', 4, (r) => V.forEach((v, i) => cell(r, i, 206, vec(v), 'var(--s2)')));
    row(262, '输出', 5, (r) => {
      const x = X(3); const ow = Math.max(bw, 92); const ox = Math.min(x, W - ow / 2); w.forEach((a, i) => r.append(s('path', { d: `M${X(i)} 222C${X(i)} 244 ${x} 228 ${x} 246`, fill: 'none', style: 'stroke:var(--s2)', 'stroke-width': (1 + a * 9).toFixed(1), 'stroke-linecap': 'round', opacity: 0.55 })));
      r.append(s('rect', { x: ox - ow / 2, y: 248, width: ow, height: 28, rx: 8, style: 'fill:color-mix(in oklab, var(--s2) 34%, var(--bg))' }), s('text', { x: ox, y: 267, 'text-anchor': 'middle', class: 'b', text: vec(out, 2) }));
    });
    if (step === 1 || step === 2) g.append(s('text', { x: X(3) + bw / 2, y: 45, 'text-anchor': 'end', class: 'b', style: 'fill:var(--s1)', text: `“他”的问题 q = ${vec(q)}` }));
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* forward */
/* One sentence through GPT-2 small. R is lab/walk_forward.json, written by walk_forward.py: the first of the 768 numbers of every vector, and what the last position would guess after each layer. */
WALKS.forward = (st) => {
  const R = {"words": ["She", "drank", "a", "cup", "of"], "ids": [3347, 24070, 257, 6508, 286], "start": [0.03, 0.04, -0.05, 0.08, -0.05], "attn": [0.06, 0.62, 0.26, 1.61, 1.22], "mlp": [-0.27, -0.4, -0.73, 0.05, 1.06], "after": [-0.18, 0.26, -0.51, 1.74, 2.23], "look": [0.2657, 0.1426, 0.1741, 0.1147, 0.3029], "layers": [{"coffee": 0.0, "tea": 0.0}, {"coffee": 0.0, "tea": 0.0}, {"coffee": 0.0, "tea": 0.0}, {"coffee": 0.0001, "tea": 0.0001}, {"coffee": 0.0035, "tea": 0.0068}, {"coffee": 0.0149, "tea": 0.0211}, {"coffee": 0.0756, "tea": 0.2534}, {"coffee": 0.096, "tea": 0.6792}, {"coffee": 0.2692, "tea": 0.6126}, {"coffee": 0.6789, "tea": 0.298}, {"coffee": 0.5354, "tea": 0.4195}, {"coffee": 0.4328, "tea": 0.4939}, {"coffee": 0.3201, "tea": 0.2111}], "top": [["coffee", 0.3201], ["tea", 0.2111], ["water", 0.0506], ["wine", 0.0307], ["milk", 0.0182]]};
  const last = R.words.length - 1; const num = (x) => x.toFixed(2).replace('-', '−'); const add = (x) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(2); let step = 0;
  const cv = canvas((box, W) => {
    const H = 294; const lab = W < 480 ? 54 : 104; const cw = (W - lab) / R.words.length; const X = (i) => lab + cw * (i + 0.5); const bw = Math.min(cw - 8, 92);
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': 'GPT-2 small 读完 She drank a cup of，算出下一个词的概率' });
    const row = (y, name, from, draw, o) => { const on = step === from; const r = s('g', { style: `opacity:${o || (step < from ? 0.1 : on ? 1 : 0.5)}`, 'data-dim': true }); if (name) r.append(s('text', { x: 0, y: y + 5, class: on ? 'b' : null, text: name })); draw(r, on); g.append(r); };
    const cell = (r, i, y, text, col) => r.append(s('rect', { x: X(i) - bw / 2, y: y - 15, width: bw, height: 30, rx: 8, style: `fill:${col ? `color-mix(in oklab, ${col} 24%, var(--bg))` : 'var(--tint)'}` }), s('text', { x: X(i), y: y + 5, 'text-anchor': 'middle', class: 'b', text }));
    const blue = (i) => (i === last ? 'var(--s1)' : null);
    row(18, '词', 0, (r) => R.words.forEach((t, i) => cell(r, i, 18, t, blue(i))), step > 3 ? 0.8 : 0);
    if (step < 4) {
      row(58, '编号', 0, (r) => R.ids.forEach((t, i) => cell(r, i, 58, String(t), blue(i))));
      row(98, W < 480 ? '向量' : '向量第 1 个数', 1, (r) => R.start.forEach((t, i) => cell(r, i, 98, num(t), blue(i))));
      row(164, W < 480 ? '注意力' : '注意力加上', 2, (r) => {
        R.look.forEach((a, i) => r.append(s('path', { d: `M${X(i)} 114C${X(i)} 136 ${X(last)} 122 ${X(last)} 148`, fill: 'none', style: 'stroke:var(--s2)', 'stroke-width': (1 + a * 16).toFixed(1), 'stroke-linecap': 'round', opacity: 0.55 })));
        R.attn.forEach((t, i) => cell(r, i, 164, add(t), 'var(--s2)'));
      });
      row(208, W < 480 ? 'MLP' : 'MLP 加上', 3, (r) => R.mlp.forEach((t, i) => cell(r, i, 208, add(t), 'var(--s2)')));
      row(262, W < 480 ? '加完' : '第 1 层之后', 3, (r) => { r.append(s('line', { x1: lab, x2: W, y1: 235, y2: 235, style: 'stroke:var(--line)' })); R.after.forEach((t, i) => cell(r, i, 262, num(t), blue(i))); });
    } else {
      const n = R.layers.length; const l0 = W < 480 ? 0 : lab; const dw = (W - l0) / n; const bx = (i) => l0 + dw * (i + 0.5); const bb = Math.min(dw - 6, 34); const base = 154; const hh = 78;
      row(0, null, 4, (r) => {
        r.append(s('rect', { x: l0, y: 46, width: 12, height: 12, rx: 3, style: 'fill:var(--s1)' }), s('text', { x: l0 + 17, y: 57, text: 'coffee' }), s('rect', { x: l0 + 72, y: 46, width: 12, height: 12, rx: 3, style: 'fill:var(--s2)' }), s('text', { x: l0 + 89, y: 57, text: 'tea' }), s('text', { x: W, y: 57, 'text-anchor': 'end', text: '停在这一层，各给多少概率' }), s('line', { x1: l0, x2: W, y1: base, y2: base, style: 'stroke:var(--line)' }));
        R.layers.forEach((q, i) => { const a = q.coffee * hh; const b = q.tea * hh; if (a + b > 0.5) r.append(s('rect', { x: bx(i) - bb / 2, y: base - a, width: bb, height: a, style: 'fill:var(--s1)' }), s('rect', { x: bx(i) - bb / 2, y: base - a - b - 1, width: bb, height: b, style: 'fill:var(--s2)' })); r.append(s('text', { x: bx(i), y: base + 17, 'text-anchor': 'middle', text: String(i) })); });
        if (l0) r.append(s('text', { x: 0, y: base + 17, text: '第几层之后' }));
      });
      const l1 = W < 480 ? 58 : lab; const full = W - l1 - 52;
      row(0, null, 5, (r) => R.top.forEach(([t, p], i) => { const y = 200 + i * 21; r.append(s('text', { x: l1 - 10, y: y + 5, 'text-anchor': 'end', class: 'b', text: t }), s('rect', { x: l1, y: y - 7, width: p / 0.35 * full, height: 14, rx: 4, style: `fill:${t === 'coffee' ? 'var(--s1)' : t === 'tea' ? 'var(--s2)' : 'var(--mute)'}` }), s('text', { x: l1 + p / 0.35 * full + 8, y: y + 5, class: 'b', text: pct(p) })); }));
    }
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* sampling */
/* From scores to one word. R is lab/walk_sampling.json, written by walk_sampling.py: GPT-2 small, softmax over all 50,257 words at three temperatures. Cutting and sharing out again is done here. */
WALKS.sampling = (st) => {
  const R = {"first": {"words": ["coffee", "tea", "water", "wine", "milk"], "gap": [0.0, -0.42, -1.85, -2.34, -2.87], "p": {"0.5": [0.67527, 0.29375, 0.01685, 0.00622, 0.00219], "1": [0.32008, 0.21111, 0.05056, 0.03071, 0.01822], "1.5": [0.06153, 0.04663, 0.01798, 0.0129, 0.00911]}}};
  const A = R.first; const sum = (a) => a.reduce((x, y) => x + y, 0); const p1 = A.p['1'];
  const keep = (n) => p1.map((x, i) => (i < n ? x / sum(p1.slice(0, n)) : 0)); const TOPP = 0.6; let np = 0; for (let c = 0; c < TOPP; np += 1) c += p1[np];
  const last = keep(np); const u = rng(3)(); let pick = 0; for (let c = last[0]; c < u; pick += 1) c += last[pick + 1];
  const LOOK = [[A, p1, '温度 1'], [A, A.p['0.5'], '温度 0.5'], [A, A.p['1.5'], '温度 1.5'], [A, keep(3), '只留前 3 名'], [A, last, `只留凑够 ${pct(TOPP)} 的前几名`], [A, last, `只留凑够 ${pct(TOPP)} 的前几名`]]; let step = 0;
  const cv = canvas((box, W) => {
    const [T, p, name] = LOOK[step]; const H = 292; const x0 = W < 480 ? 122 : 168; const full = W - x0 - 48; const cut = step >= 3; const end = step === 5;
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '下一个词的分数怎样变成概率，再抽出一个词' });
    const dim = (o) => { const r = s('g', { style: `opacity:${o}`, 'data-dim': true }); g.append(r); return r; };
    const head = dim(1); const line = s('text', { x: 0, y: 16, class: 'b', text: 'She drank a cup of ' }); line.append(s('tspan', { style: `fill:var(${end ? '--s2' : '--ink2'})`, text: end ? A.words[pick] : '' }), s('tspan', { style: 'fill:var(--s1)', text: end ? '' : '＿＿' })); head.append(line);
    head.append(s('text', { x: 0, y: 46, text: '候选' }), s('text', { x: x0 - 16, y: 46, 'text-anchor': 'end', class: step === 0 ? 'b' : null, text: '分数差' }));
    const hp = dim(1); hp.append(s('text', { x: x0, y: 46, class: 'b', text: `概率（${name}）` }));
    const rest = cut ? 0 : 1 - sum(p); const rows = T.words.map((w, i) => [w, T.gap[i], p[i], i]).concat([['其余', null, rest, -1]]);
    rows.forEach(([w, gap, q, i], k) => {
      const y = 70 + k * 26; const out = cut && q === 0; const a = dim(out ? 0.35 : 1); const lit = end && i === pick;
      a.append(s('text', { x: 0, y: y + 5, class: 'b', text: w }), s('text', { x: x0 - 16, y: y + 5, 'text-anchor': 'end', class: step === 0 ? 'b' : null, text: gap === null ? '…' : gap === 0 ? '0' : gap.toFixed(2).replace('-', '−') }));
      const b = dim(out ? 0.5 : end && !lit ? 0.5 : 1); const wd = q / 0.9 * full;
      b.append(s('rect', { x: x0, y: y - 8, width: Math.max(wd, q ? 1.5 : 0), height: 16, rx: Math.min(4, wd / 2), style: `fill:${lit ? 'var(--s2)' : i < 0 ? 'var(--mute)' : 'var(--s1)'}` }), s('text', { x: x0 + Math.max(wd, step > 0 && step < 5 ? (i < 0 ? 1 - sum(p1) : p1[i]) / 0.9 * full : 0) + 8, y: y + 5, class: out ? null : 'b', text: out ? '不要了' : pct(q, q < 0.01 ? 1 : 0) }));
      if (step > 0 && step < 5) { const x = x0 + (i < 0 ? 1 - sum(p1) : p1[i]) / 0.9 * full; b.append(s('line', { x1: x, x2: x, y1: y - 11, y2: y + 11, style: 'stroke:var(--ink)', 'stroke-width': 1.5, 'stroke-dasharray': '3 2' })); }
    });
    if (step > 0 && step < 5) head.append(s('text', { x: W, y: 16, 'text-anchor': 'end', text: '虚线：原来的概率' }));
    {
      const r = dim(end ? 1 : 0.1); let at = 0;
      last.forEach((q, i) => { if (!q) return; const x = at * W; const w = q * W; at += q; r.append(s('rect', { x: x + 1, y: 238, width: w - 2, height: 26, rx: 5, style: `fill:color-mix(in oklab, var(${i === pick ? '--s2' : '--s1'}) ${i === pick ? 45 : 22}%, var(--bg))` })); if (w > 56) r.append(s('text', { x: x + 10, y: 256, class: 'b', text: A.words[i] })); });
      r.append(s('line', { x1: u * W, x2: u * W, y1: 230, y2: 272, style: 'stroke:var(--ink)', 'stroke-width': 2 }), s('text', { x: u * W, y: 288, 'text-anchor': 'middle', class: 'b', text: `随机数 ${u.toFixed(2)}` }), s('text', { x: 0, y: 288, text: '0' }), s('text', { x: W, y: 288, 'text-anchor': 'end', text: '1' }));
    }
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* pretrain */
/* One training step on one sentence. R is lab/walk_pretrain.json, written by walk_pretrain.py: GPT-2 small, plain gradient descent, all 124 million numbers moved once. */
WALKS.pretrain = (st) => {
  const R = {"words": ["She", "drank", "a", "cup", "of", "tea", "."], "p": [2.7e-05, 0.195239, 0.036343, 0.916936, 0.211106, 0.082992], "loss": [10.5177, 1.6335, 3.3147, 0.0867, 1.5554, 2.489], "after": [10.3294, 1.0671, 2.3056, 0.0831, 1.0668, 1.571], "mean": 3.2662, "mean_after": 2.7372, "param": {"old": -0.20459, "new": -0.20148}};
  const n = R.loss.length; const few = (p) => pct(p, p < 0.001 ? 3 : p < 0.1 ? 1 : 0); const f5 = (x) => x.toFixed(5).replace('-', '−'); let step = 0;
  const cv = canvas((box, W) => {
    const H = 294; const tight = W < 480; const x1 = tight ? 60 : 110; const x2 = tight ? 172 : 280; const x3 = x2 + 14; const full = W - x3 - 46; const Y = (i) => 42 + i * 31; const avg = Y(n) + 6;
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '一句话里每个位置猜下一个词，算出损失，再改一次参数' });
    const part = (from, too) => { const r = s('g', { style: `opacity:${step < from ? 0.1 : step === from || (too || []).includes(step) ? 1 : 0.5}`, 'data-dim': true }); g.append(r); return r; };
    const a = part(0, [1, 2]); const b = part(1); const c = part(2, [5]); const d = part(3, [5]); const e = part(4); const now = step === 5;
    const t = (r, x, y, text, bold, end) => r.append(s('text', { x, y: y + 5, class: bold ? 'b' : null, 'text-anchor': end ? 'end' : null, text }));
    t(a, 0, 11, '读到'); t(a, x1, 11, '要猜'); t(b, x2, 11, '猜对概率', false, true); t(c, x3, 11, now ? (tight ? '蓝改前，橙改后' : '损失：蓝是改前，橙是改后') : '损失');
    const bar = (r, y, v, w) => {                   // blue before the step, orange after it
      const L = (z) => z / 11 * full; r.append(s('rect', { x: x3, y: now ? y - 11 : y - 7, width: L(v), height: now ? 9 : 14, rx: Math.min(3, L(v) / 2), style: 'fill:var(--s1)' })); if (now) r.append(s('rect', { x: x3, y: y + 1, width: L(w), height: 9, rx: Math.min(3, L(w) / 2), style: 'fill:var(--s2)' }));
      t(r, x3 + L(Math.max(v, w)) + 8, y, (now ? w : v).toFixed(2), true);
    };
    for (let i = 0; i < n; i += 1) { t(a, 0, Y(i), R.words[i], true); a.append(s('text', { x: x1, y: Y(i) + 5, class: 'b', style: 'fill:var(--s1)', text: R.words[i + 1] })); t(b, x2, Y(i), few(R.p[i]), true, true); bar(c, Y(i), R.loss[i], R.after[i]); }
    d.append(s('line', { x1: 0, x2: W, y1: avg - 19, y2: avg - 19, style: 'stroke:var(--line)' })); t(d, 0, avg, '六道题平均', true); bar(d, avg, R.mean, R.mean_after);
    e.append(s('rect', { x: 0, y: 257, width: W, height: 34, rx: 8, style: 'fill:color-mix(in oklab, var(--s2) 18%, var(--bg))' })); t(e, 12, 274, tight ? '一个参数' : '一亿多个参数中的一个'); t(e, W - 12, 274, `${f5(R.param.old)} 改成 ${f5(R.param.new)}`, true, true);
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* sft */
/* One question and one answer, on the way from a chat to a loss. The 20 tokens are Qwen2.5's own (lab/walk_sft.py); the chances in the last two steps are made up. */
WALKS.sft = (st) => {
  const N = '⏎';
  const L = [['<|im_start|>', 'user', N], ['我', '今天', '被', '导师', '批评', '了', '。', '<|im_end|>', N], ['<|im_start|>', 'assistant', N], ['听起来', '不好', '受', '。', '<|im_end|>']];
  const count = L.reduce((a, x) => a + x.length, 0); const speech = (r, i) => r % 2 === 1 && !/^(<|⏎)/.test(L[r][i]);
  const guess = [['很', 0.45, 0.25], ['听起来', 0.1, 0.4], ['其他所有写法', 0.45, 0.35]];
  let step = 0; let pen;
  const wide = (t) => { pen = pen || document.createElement('canvas').getContext('2d'); pen.font = '600 14px ' + getComputedStyle(st).fontFamily; return pen.measureText(t).width; };
  const mix = (c, n) => `color-mix(in oklab, ${c} ${n}%, var(--bg))`;
  const cv = canvas((box, W) => {
    const small = W < 480; const pad = small ? 4 : 9; const gap = 3; const Y = [16, 55, 100, 139]; const H = 293;
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '一问一答套上模板、切成 token，再挑出算损失的几格' });
    const at = {};
    L.forEach((row, r) => {
      let x = 0;
      if (step === 0 && r % 2 === 0) { g.append(s('text', { x: 0, y: Y[r] + 9, class: 'b', text: r ? '助手说' : '用户说' })); return; }
      const spoken = row.filter((t, i) => speech(r, i)); const joined = step < 2 && spoken.length;      // before the cut into tokens, what was said is one piece
      (joined ? [spoken.join('')].concat(row.slice(spoken.length)) : row).forEach((t, n) => {
        const i = joined && n ? n + spoken.length - 1 : n;
        const w = wide(t) + 2 * pad; const talk = speech(r, i); const end = r === 3 && i === 4;
        let fill = 'var(--tint)'; let op = 1; let edge = null; let dash = null;
        if (step === 0) op = talk ? 1 : 0;
        if (step === 1) { op = talk ? 0.5 : 1; if (!talk) fill = mix('var(--s2)', 24); }
        if (step === 3) { const here = r === 1 && i <= 3; const next = r === 1 && i === 4; op = r === 0 || here || next ? 1 : 0.3; if (r === 1 && i === 3) fill = mix('var(--s1)', 24); if (next) { fill = mix('var(--s2)', 24); } }
        if (step === 4) { op = r === 3 ? 1 : 0.4; if (r === 3) fill = mix('var(--s1)', 24); if (end) { fill = 'var(--bg)'; edge = 'var(--s1)'; dash = '4 3'; } }
        if (step >= 5) { op = r === 3 && i === 0 ? 1 : 0.4; if (r === 3 && i === 0) fill = mix('var(--s1)', 24); }
        at[r + '.' + i] = [x, w];
        g.append(s('g', { style: `opacity:${op}`, 'data-dim': true }, s('rect', { x, y: Y[r] - 15, width: w, height: 30, rx: 7, style: `fill:${fill};${edge ? `stroke:${edge}` : ''}`, 'stroke-dasharray': dash }), s('text', { x: x + w / 2, y: Y[r] + 5, 'text-anchor': 'middle', class: 'b', text: t })));
        x += w + gap;
        if (end && step === 4) g.append(s('text', { x: x + 6, y: Y[r] + 5, class: 'b', style: 'fill:var(--s1)', text: '算不算？' }));
      });
    });
    if (step === 2) g.append(s('text', { x: W, y: Y[0] + 5, 'text-anchor': 'end', class: 'b', style: 'fill:var(--s1)', text: `一共 ${count} 格` }));
    if (step === 3) { const [a, aw] = at['1.3']; const [b, bw] = at['1.4']; const p = a + aw / 2; const q = b + bw / 2; g.append(s('path', { d: `M${p} ${Y[1] + 17}C${p} ${Y[1] + 32} ${q} ${Y[1] + 32} ${q} ${Y[1] + 19}M${q - 4} ${Y[1] + 24}L${q} ${Y[1] + 18}L${q + 4} ${Y[1] + 24}`, fill: 'none', style: 'stroke:var(--ink2)', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); }
    const late = step >= 5; const after = step === 6; const lab = small ? 92 : 110; const bar = W - lab - 56;
    const k = s('g', { style: `opacity:${late ? 1 : 0.1}`, 'data-dim': true }, s('text', { x: 0, y: 190, class: 'b', text: after ? '练过以后，再猜蓝色这一格' : '练之前，模型猜蓝色这一格是' }));
    guess.forEach(([t, p0, p1], i) => {
      const y = 220 + i * 30; const p = after ? p1 : p0; const me = i === 1;
      k.append(s('text', { x: 0, y: y + 5, class: me ? 'b' : null, text: t }), s('rect', { x: lab, y: y - 9, width: bar * p / 0.5, height: 18, rx: 4, style: `fill:${me ? 'var(--s1)' : 'var(--mid)'}` }), s('text', { x: lab + bar * p / 0.5 + 8, y: y + 5, class: me ? 'b' : null, text: pct(p) }));
      if (after && me) k.append(s('line', { x1: lab + bar * p0 / 0.5, x2: lab + bar * p0 / 0.5, y1: y - 13, y2: y + 13, style: 'stroke:var(--ink)', 'stroke-width': 1.6 }));
    });
    g.append(k); box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* lora */
/* LoRA on a 3 x 3 matrix with rank 1. The change and the merged matrix are worked out here from W, B and A; all numbers are made up. */
WALKS.lora = (st) => {
  const W0 = [[3, 1, 0], [1, 2, 1], [0, 1, 4]]; const scale = 2;                         // alpha / r = 2 / 1
  const start = { B: [0, 0, 0], A: [1, -1, 1] }; const done = { B: [1, 0, 2], A: [1, -1, 0] };
  const num = (x) => String(x).replace('-', '−'); let step = 0;
  const cv = canvas((box, W) => {
    const small = W < 480; const c = small ? 28 : 36; const sign = small ? 38 : 64; const three = 3 * c; const x0 = (W - 3 * three - 2 * sign) / 2; const X = [x0, x0 + three + sign, x0 + 2 * (three + sign)]; const top = 30;
    const { B, A } = step >= 4 ? done : start; const D3 = B.map((b) => A.map((a) => scale * b * a)); const M = W0.map((r, i) => r.map((x, j) => x + D3[i][j]));
    const c2 = small ? 30 : 32; const y2 = top + three + (small ? 62 : 56); const H = y2 + 3 * c2 + 26;
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '原矩阵加上两个窄矩阵的乘积，得到新矩阵' });
    const layer = (op) => { const q = s('g', { style: `opacity:${op}`, 'data-dim': true }); g.append(q); return q; };
    const grid = (q, x, y, size, rows, col, name, hot) => {
      rows.forEach((r, i) => r.forEach((v, j) => q.append(s('rect', { x: x + j * size + 1, y: y + i * size + 1, width: size - 2, height: size - 2, rx: 5, style: `fill:${hot && !hot(i, j) ? 'var(--tint)' : col}` }), s('text', { x: x + (j + 0.5) * size, y: y + (i + 0.5) * size + 5, 'text-anchor': 'middle', class: 'b', text: num(v) }))));
      q.append(s('text', { x: x + rows[0].length * size / 2, y: y - 9, 'text-anchor': 'middle', class: 'b', text: name }));
    };
    const mix = (v, n) => `color-mix(in oklab, ${v} ${n}%, var(--bg))`; const op = (on, from) => (step < from ? 0.08 : on.includes(step) ? 1 : 0.4); const mid = top + three / 2 + 6;
    const grey = 'color-mix(in oklab, var(--mid) 55%, var(--bg))';
    grid(layer(op([0, 1, 2, 3, 5], 0)), X[0], top, c, W0, grey, small ? 'W 冻住' : '原矩阵 W，冻住');
    const q = layer(op([3, 4, 5], 3)); q.append(s('text', { x: X[1] - sign / 2, y: mid, 'text-anchor': 'middle', class: 'b', text: '+' })); grid(q, X[1], top, c, D3, mix('var(--s3)', 30), '改动', (i, j) => D3[i][j] !== 0);
    const m = layer(op([3, 5, 6], 3)); m.append(s('text', { x: X[2] - sign / 2, y: mid, 'text-anchor': 'middle', class: 'b', text: '=' })); grid(m, X[2], top, c, M, mix('var(--s3)', 30), small ? '新矩阵' : '新矩阵 W′', (i, j) => D3[i][j] !== 0);
    if (step === 6) m.append(s('rect', { x: X[2] - 1, y: top - 1, width: c + 2, height: three + 2, rx: 6, fill: 'none', style: 'stroke:var(--ink)', 'stroke-width': 1.8 }));
    // the two narrow matrices, under the change they make
    const total = c2 + (small ? 34 : 44) + 3 * c2; const bx = X[1] + three / 2 - total / 2; const ax = bx + total - 3 * c2;
    const n = layer(op([1, 2, 3, 4], 1)); grid(n, bx, y2, c2, B.map((b) => [b]), mix('var(--s1)', 26), 'B'); grid(n, ax, y2 + c2, c2, [A], mix('var(--s2)', 28), 'A');
    n.append(s('text', { x: (bx + c2 + ax) / 2, y: y2 + 1.5 * c2 + 5, 'text-anchor': 'middle', class: 'b', text: '×' }));
    const up = layer(op([3, 4], 3)); const ux = X[1] + three / 2; const uy = top + three; up.append(s('path', { d: `M${ux} ${uy + 30}V${uy + 8}M${ux - 5} ${uy + 14}L${ux} ${uy + 7}L${ux + 5} ${uy + 14}`, fill: 'none', style: 'stroke:var(--ink2)', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), s('text', { x: ux + 12, y: uy + 25, text: `相乘，再乘 ${scale}` }));
    if (step === 2) g.append(s('text', { x: X[0], y: top + three + 24, class: 'b', text: '9 个数' }), s('text', { x: ax + 3 * c2, y: y2 + 2 * c2 + 24, 'text-anchor': 'end', class: 'b', text: `${B.length} + ${A.length} = ${B.length + A.length} 个数` }));
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* rlhf */
/* RLHF with one question and two possible answers. The shares after training are the exact optimum of (mean score - beta * KL), worked out here; the scores and starting shares are made up. */
WALKS.rlhf = (st) => {
  const ref = [0.2, 0.8]; const r = [0.5, -0.5]; const beta = 0.5;
  const e = ref.map((p, i) => p * Math.exp(r[i] / beta)); const z = e[0] + e[1]; const best = e.map((x) => x / z);
  const mean = (p) => p[0] * r[0] + p[1] * r[1]; const kl = (p) => p.reduce((a, x, i) => a + (x ? x * Math.log(x / ref[i]) : 0), 0);
  const plans = [['不动', ref], ['挪一段', best], ['全改成 A', [1, 0]]].map(([t, p]) => ({ t, p, s: mean(p), k: beta * kl(p) }));
  const sgn = (x, d) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d);
  const mix = (c, n) => `color-mix(in oklab, ${c} ${n}%, var(--bg))`; let step = 0;
  const cv = canvas((box, W) => {
    const small = W < 480; const lab = small ? 62 : 128; const gap = 12; const cw = (W - lab - gap) / 2; const X = [lab, lab + cw + gap]; const H = 286; const C = ['var(--s1)', 'var(--s2)'];
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '两份回答，从人的比较到奖励分，再到模型多说哪一份' });
    const row = (on, from, y, name, draw) => { const lit = on.includes(step); const q = s('g', { style: `opacity:${step < from ? 0.08 : lit ? 1 : 0.4}`, 'data-dim': true }); q.append(s('text', { x: 0, y: y + 5, class: lit ? 'b' : null, text: name })); draw(q); g.append(q); };
    const t = (q, x, y, text, bold, more) => q.append(s('text', { x, y: y + 5, class: bold ? 'b' : null, text, ...more }));
    const say2 = small ? [['被批评的时候，', '心里又委屈又慌', '是很自然的。…'], ['很抱歉听到你', '今天遇到了困难', '或受到了批评。…']] : [['被批评的时候，心里又委屈', '又慌是很自然的。…'], ['很抱歉听到你今天遇到了', '困难或受到了批评。…']];
    row([0, 1], 0, 34, small ? '回答' : '两份回答', (q) => say2.forEach((l, i) => { q.append(s('rect', { x: X[i], y: 0, width: cw, height: 68, rx: 9, style: `fill:${mix(C[i], 16)}` })); t(q, X[i] + 10, small ? 16 : 23, 'AB'[i], true); l.forEach((u, k) => t(q, X[i] + (small ? 25 : 32), (small ? 16 : 23) + k * (small ? 18 : 22), u, false, { style: 'fill:var(--ink)' + (small ? ';font-size:13px' : '') })); }));
    const now = step >= 5 ? best : ref;
    row([0, 5], 0, 90, small ? '多常说' : '模型多常这样说', (q) => [0, 1].forEach((i) => { const full = cw - 46; q.append(s('rect', { x: X[i], y: 81, width: full * now[i], height: 18, rx: 4, style: `fill:${C[i]}` })); t(q, X[i] + full * Math.max(now[i], ref[i]) + 7, 90, pct(now[i]), true); if (step >= 5) q.append(s('line', { x1: X[i] + full * ref[i], x2: X[i] + full * ref[i], y1: 76, y2: 104, style: 'stroke:var(--ink)', 'stroke-width': 1.6 })); }));
    row([1, 2], 1, 121, small ? '人挑' : '人挑哪份', (q) => { t(q, X[0], 121, '✓ 选它', true); t(q, X[1], 121, '没选'); });
    row([2, 3], 2, 149, small ? '奖励分' : '奖励模型打的分', (q) => [0, 1].forEach((i) => t(q, X[i], 149, sgn(r[i], 1), true)));
    // what each way of moving is worth
    const cx = small ? [W * 0.52, W * 0.76, W] : [W * 0.55, W * 0.77, W]; const top = 188; const pick = step === 3 ? 2 : 1;
    const show = step === 3 || step === 4; const q = s('g', { style: `opacity:${step < 3 ? 0.08 : show ? 1 : 0.4}`, 'data-dim': true }); g.append(q);
    q.append(s('line', { x1: 0, x2: W, y1: top - 17, y2: top - 17, style: 'stroke:var(--hair)' })); const end = { 'text-anchor': 'end' };
    t(q, 0, top, 'A 占多少'); t(q, cx[0], top, '平均分', step === 3, end); if (step !== 3) { t(q, cx[1], top, '偏离扣分', step === 4, end); t(q, cx[2] - 8, top, '合计', step === 4, end); }
    plans.forEach((p, i) => { const y = top + 28 + i * 27; const hot = show && i === pick; if (hot) q.append(s('rect', { x: 0, y: y - 13, width: W, height: 26, rx: 7, style: `fill:${mix('var(--s1)', 18)}` })); t(q, 8, y, `${p.t}：${pct(p.p[0])}`, hot); t(q, cx[0], y, sgn(p.s, 2), hot, end); if (step !== 3) { t(q, cx[1], y, p.k ? sgn(-p.k, 2) : '0', hot, end); t(q, cx[2] - 8, y, sgn(p.s - p.k, 2), hot, end); } });
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* grpo */
/* One GRPO step on four answers. Mean, standard deviation, push and new probabilities are all worked out here. */
WALKS.grpo = (st) => {
  const ans = ['108', '98', '112', '96']; const p0 = [0.2, 0.3, 0.3, 0.2]; const r = ans.map((a) => (+a === 27 * 4 ? 1 : 0)); const G = r.length; const lr = 0.8;
  const mean = r.reduce((a, b) => a + b) / G; const diff = r.map((x) => x - mean); const sd = Math.sqrt(diff.reduce((a, x) => a + x * x, 0) / G); const A = diff.map((x) => x / sd);
  const up = p0.map((p, i) => p * Math.exp(lr / G * A[i])); const sum = up.reduce((a, b) => a + b); const p1 = up.map((x) => x / sum);   // the advantages add up to 0, so the softmax gradient on answer i is just A_i / G
  const sg = (x) => (x > 0 ? '+' : '−') + Math.abs(x).toFixed(2);
  let step = 0;
  const cv = canvas((box, W) => {
    const H = 312; const lab = W < 480 ? 60 : 92; const cw = (W - lab) / 4; const X = (i) => lab + cw * (i + 0.5); const bw = Math.min(cw - 10, 96);
    const g = s('svg', { style: 'display:block', viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '同一道题的四份回答，从打分到概率变化' });
    const row = (y, name, from, draw) => { const on = step === from; const q = s('g', { style: `opacity:${step < from ? 0.1 : on ? 1 : 0.5}`, 'data-dim': true }); q.append(s('text', { x: 0, y: y + 5, class: on ? 'b' : null, text: name })); draw(q); g.append(q); };
    const cell = (q, i, y, text, col) => q.append(s('rect', { x: X(i) - bw / 2, y: y - 16, width: bw, height: 32, rx: 8, style: `fill:${col ? `color-mix(in oklab, ${col} 24%, var(--bg))` : 'var(--tint)'}` }), s('text', { x: X(i), y: y + 5, 'text-anchor': 'middle', class: 'b', text }));
    const tone = (x) => (x > 0 ? 'var(--s1)' : 'var(--s2)');
    row(20, '回答', 0, (q) => ans.forEach((t, i) => cell(q, i, 20, t)));
    row(70, '得分', 1, (q) => r.forEach((x, i) => cell(q, i, 70, String(x), x ? 'var(--s1)' : null)));
    row(120, '减平均', 2, (q) => diff.forEach((x, i) => cell(q, i, 120, sg(x), tone(x))));
    row(170, W < 480 ? '再除' : '除以标准差', 3, (q) => A.forEach((x, i) => cell(q, i, 170, sg(x), tone(x))));
    const base = 286; const k = 170;
    row(base - 24, '概率', 4, (q) => p1.forEach((x, i) => q.append(
      s('rect', { x: X(i) - bw / 2, y: base - x * k, width: bw, height: x * k, rx: 4, style: `fill:${tone(A[i])}` }),
      s('line', { x1: X(i) - bw / 2 - 4, x2: X(i) + bw / 2 + 4, y1: base - p0[i] * k, y2: base - p0[i] * k, style: 'stroke:var(--ink)', 'stroke-width': 2, 'stroke-dasharray': '4 3' }),
      s('text', { x: X(i), y: base - Math.max(x, p0[i]) * k - 8, 'text-anchor': 'middle', class: 'b', text: pct(x) }),
      s('text', { x: X(i), y: base + 18, 'text-anchor': 'middle', text: (W < 480 ? '原 ' : '原来 ') + pct(p0[i]) }))));
    box.append(g);
  });
  cv.style.margin = '0'; st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* lens */
/* Logit lens at the last word, six of the thirteen stops. Rows: [layer, top word, its probability, P(moon), rank of moon], from lab/walk_lens.py. */
WALKS.lens = (st) => {
  const R = [[0,"destro",0.812,8.62e-19,39925],[4,"same",0.9296,4.82e-06,356],[8,"same",0.4936,0.152,2],[9,"planet",0.5671,0.376,2],[10,"moon",0.7782,0.778,1],[12,"moon",0.745,0.745,1]].reverse();
  const FROM = { 12: 0, 8: 1, 9: 2, 10: 3, 0: 4, 4: 4 }; let step = 0;
  const cv = canvas((box, W) => {
    const small = W < 480; const top = 56; const rh = small ? 39 : 42; const H = top + rh * R.length; const lab = small ? 62 : 84; const rk = small ? 84 : 120; const wx = lab; const bx = lab + (small ? 62 : 84); const bw = W - rk - bx - 48; const last = step === 5;
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '在不同的层提前停下，GPT-2 small 最想接的词' });
    g.append(s('text', { x: 0, y: 16, class: 'b', text: '…first man to walk on the ＿' }));
    g.append(s('text', { x: 0, y: 44, text: '停在哪' }), s('text', { x: wx, y: 44, text: '最想接的词和它的概率' }));
    if (last) g.append(s('text', { x: W, y: 44, 'text-anchor': 'end', class: 'b', text: 'moon 排第' }));
    R.forEach(([k, t, p, , rank], i) => {
      const y = top + rh * (i + 0.5); const on = FROM[k] === step || last; const r = s('g', { style: `opacity:${FROM[k] > step ? 0.1 : on ? 1 : 0.45}`, 'data-dim': true }); const hot = t === 'moon';
      r.append(s('text', { x: 0, y: y + 5, class: on ? 'b' : null, text: k === 0 ? '第 0 层' : k === 12 ? '第 12 层' : `第 ${k} 层` }));
      r.append(s('text', { x: wx, y: y + 5, class: 'b', text: t }));
      r.append(s('rect', { x: bx, y: y - 11, width: Math.max(2, p * bw), height: 22, rx: 5, style: `fill:${hot ? 'var(--s1)' : 'var(--mute)'}` }), s('text', { x: bx + p * bw + 7, y: y + 5, text: pct(p) }));
      if (last) r.append(s('text', { x: W, y: y + 5, 'text-anchor': 'end', class: 'b', style: 'fill:var(--s2)', text: String(rank) }));
      g.append(r);
    });
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* probe */
/* A probe on 200 film reviews and an exam on 200 new ones, GPT-2 small layer 7; then again with shuffled labels. Every dot is one review, from lab/walk_probe.py.
   y, q, z: true, shuffled and exam labels. raw, h: two of the 768 numbers. s, sz: the probe's score. f, fz: the score of the probe trained on shuffled labels. */
WALKS.probe = (st) => {
  const P = {"y":"00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111","q":"10100101110011101101111010111100111010101001000110011100110110100011101101100011110001010100010100101101100010010111010100000011001100110100001011111010101100001001010100000000111101100010111010101100","z":"00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111","raw":[0.49,-0.37,-1.62,0.26,-1.32,1.09,-0.36,0.54,-0.11,0.31,2.95,-0.13,1.63,-0.52,-1.84,0.33,1.39,0.94,-0.06,-1.4,0.47,0.68,-0.98,-0.21,0.67,-0.45,1.27,0.19,1.09,2.5,-1.57,1.34,-1.06,0.21,-0.19,-0.21,0.71,-0.91,-1.68,0.44,-0.28,-0.36,-0.91,-0.33,-0.29,1.19,-1.53,-1.84,-1.19,0.88,0.97,0.14,-1.07,-0.07,-0.81,-1.87,1.54,0.08,-0.34,-3.49,-0.56,-1.29,0.57,-0.52,-0.55,0.61,-0.59,-0.53,-0.73,-2.27,-0.31,0.06,0.91,0.02,-0.74,1.11,-0.18,-0.38,0.03,1.37,1.29,0.01,-0.91,-2.0,1.37,0.28,-0.43,0.36,-0.09,0.28,-0.9,-0.92,0.18,0.17,-0.19,0.49,0.5,0.19,0.17,-0.68,-0.41,1.12,0.32,0.91,-0.74,1.36,0.11,-0.59,1.05,0.2,0.78,2.48,-0.95,1.09,0.17,1.24,2.07,-0.64,0.25,0.34,0.67,1.23,0.16,0.24,-1.17,0.02,-0.25,0.06,0.24,1.83,-1.82,1.75,-0.5,-0.82,-0.0,-1.34,0.42,-0.07,2.27,-0.42,-0.3,0.54,0.41,1.4,-0.98,-0.22,-1.11,0.82,-0.34,-1.66,-0.56,1.34,0.22,1.05,0.45,-0.74,-0.59,-1.51,-0.22,-0.86,0.85,1.84,1.06,-0.46,-0.28,0.01,0.36,-1.53,-1.84,1.72,0.95,1.66,0.23,0.31,0.18,0.12,0.81,-0.03,-2.3,-0.3,0.65,-0.86,-1.61,0.8,0.36,0.04,0.26,-0.8,0.31,1.04,-0.85,-0.78,-0.94,0.33,0.31,-1.3,-0.22,-0.68,-0.2,0.87],"h":[-0.18,-1.6,-0.84,-0.49,-1.95,-0.02,0.8,-0.88,0.11,-0.43,0.52,0.52,0.13,-0.44,-0.07,1.13,0.49,-2.01,1.09,-0.42,-1.23,0.2,-2.3,-0.64,1.22,1.42,1.01,-1.03,1.18,-1.08,0.28,-0.19,0.01,0.13,-1.04,1.38,0.25,-1.69,1.71,1.01,-0.45,0.62,-1.81,-0.63,-0.63,0.38,0.07,0.89,0.77,0.98,0.3,0.54,-0.05,-0.08,0.18,-1.65,0.16,0.09,-1.33,-1.91,1.21,-0.03,-1.22,-0.97,-0.15,-1.06,0.85,-1.24,0.94,0.53,-1.41,-1.01,2.8,0.33,2.52,-1.34,-0.12,1.32,-1.02,0.36,-0.3,0.55,1.52,1.32,-0.31,-0.38,1.23,1.28,-0.09,1.48,-0.41,-0.3,-0.31,-0.39,0.95,-2.41,1.5,2.06,1.2,-1.69,-2.23,1.93,-0.2,0.86,-0.49,1.3,0.5,-0.91,-0.34,-0.1,0.06,1.71,-0.22,-0.74,-0.03,0.2,0.87,0.22,-1.17,0.62,-0.73,0.35,0.7,-1.58,-0.13,-0.55,-0.14,0.42,1.4,1.12,-0.75,-0.11,-0.72,-1.44,1.26,-1.73,-0.84,-0.03,1.1,-0.66,0.98,1.26,-0.37,0.46,-1.1,1.08,-0.31,-0.03,0.34,-0.29,-1.54,0.7,0.62,-0.5,-1.26,0.38,-0.19,-0.04,-0.22,0.23,-0.4,0.12,-1.05,-2.27,-0.06,-0.67,1.27,1.89,-0.53,0.93,0.42,0.74,-1.74,-0.16,-1.29,0.29,-0.68,0.01,-1.17,1.27,0.23,0.36,-0.03,0.11,0.8,-0.81,0.85,-1.09,0.79,0.66,0.32,-0.9,0.66,-0.62,1.02,0.48,-1.96,0.75,1.39,0.75],"hz":[0.76,-1.25,0.55,0.31,-1.42,0.81,0.94,1.46,0.75,-1.26,0.59,-0.86,-0.5,-0.56,-1.01,0.37,-0.58,1.0,1.4,1.1,1.28,-1.03,-1.21,2.32,1.51,0.11,-0.05,-0.19,-0.62,-1.46,1.74,0.14,-0.5,0.61,2.47,0.15,-1.14,1.45,-0.8,-1.07,1.32,-0.82,0.54,-0.65,-0.95,1.06,0.81,0.1,-1.01,0.7,-0.23,-0.64,-0.03,0.79,-1.05,0.33,2.67,1.11,-0.34,1.77,0.63,-0.29,1.0,-0.15,0.9,0.68,0.13,-0.67,-2.11,-0.24,-0.5,-1.32,0.4,-0.6,-0.24,1.28,-0.58,-0.49,-1.62,-0.59,0.19,-2.05,0.34,-2.25,1.47,-0.88,-0.72,1.31,0.69,-1.11,-1.08,-1.47,-0.12,-0.21,-1.32,-0.03,1.2,0.54,-0.62,0.6,0.79,0.3,0.21,3.18,0.49,-1.38,0.41,-1.48,1.13,-0.7,-0.42,0.75,-0.06,-0.83,-0.79,-0.47,1.61,0.11,0.32,0.28,1.64,0.85,0.32,-0.11,-0.6,0.48,-0.58,1.15,1.07,-0.89,0.72,-1.16,0.11,-0.08,-0.16,0.05,-0.1,0.43,3.76,-1.11,-1.06,0.89,-0.74,1.46,-0.41,-2.11,0.48,-1.34,-0.21,1.05,0.06,1.69,-2.1,0.21,-0.93,1.11,0.46,-1.37,-1.06,-0.55,-1.27,-0.43,0.63,-0.63,1.63,1.55,-0.32,-0.85,1.05,1.15,-0.99,0.7,0.96,-0.68,0.62,-0.03,-0.35,1.11,-0.88,1.23,1.53,0.75,0.58,0.35,2.21,1.31,1.4,-0.65,-1.74,-0.3,0.51,2.37,-0.07,-1.17,-0.96,0.66,0.76,0.47,-1.65,-1.04],"s":[-0.9545,-1.4149,-0.6705,-0.6452,-1.9328,-0.8698,-1.5884,-0.5969,-0.6462,0.4718,0.3851,-0.767,-0.7334,-0.6143,-1.2891,-0.7686,-0.5455,-1.6479,-0.902,-0.9511,-2.0704,-0.6621,-0.9873,-0.0147,-0.9294,-0.8292,-1.7827,-0.6122,-1.3182,-0.85,-0.9946,-1.2385,-0.9349,-0.6642,-0.3921,-0.0095,-1.7509,-0.9107,-1.0501,-0.615,-0.8654,-0.5129,-1.3728,-1.2371,-0.836,-1.3759,-1.2748,-1.6267,-2.1781,-0.5095,-0.5434,-0.9102,0.3965,-1.03,-0.3476,0.1005,-0.9395,-0.4748,-0.3422,-1.8361,-1.0945,-1.1752,-0.3227,-1.2209,-1.2697,-0.3847,-0.1417,-1.8035,-1.2902,-0.265,-0.728,-1.8416,-1.1404,-0.8486,-1.6113,-0.5603,-0.6778,-1.5175,-1.1473,-0.2841,-1.2382,-1.2351,-2.234,-1.2947,-1.9709,-1.0259,-0.7739,-2.6064,-0.6104,-0.7896,-0.44,-1.4297,-0.6785,-0.602,-1.3247,-1.2718,-1.6781,-0.6963,-1.1006,-1.6448,2.5196,2.1095,1.174,1.3277,-0.4768,1.45,1.2013,0.3235,0.8296,1.4368,0.9547,1.0435,-0.1003,1.565,0.5591,-0.2607,1.8852,1.616,1.6986,1.7127,-0.0746,1.1175,1.3954,0.2868,0.6107,-0.1513,2.0039,0.3159,0.8346,1.2381,0.1848,1.5898,0.0025,1.299,0.7159,0.2043,1.3709,0.495,0.7645,1.3802,1.6327,2.1951,0.7549,0.6653,0.8841,-0.0989,-0.6538,0.2481,-0.0477,0.3861,0.3398,1.1232,0.836,2.4096,2.5745,1.4897,0.5612,0.3206,0.7357,0.092,1.4702,0.5908,1.4388,0.8351,0.4662,0.3238,1.7155,1.2277,0.4817,2.2318,0.8643,1.9477,0.7085,-0.3048,2.7504,0.7456,2.2327,1.6286,1.3129,1.111,0.5373,1.7193,1.8667,0.7279,1.7169,1.161,0.4453,0.1799,0.3416,1.7266,0.2962,1.3202,1.1288,0.9958,1.3338,1.2676,1.9334,0.5926,1.5901,1.9955],"sz":[-0.4954,-0.0365,-0.9595,-1.418,-0.4062,-0.4215,-1.0826,-0.3091,-2.4866,-1.9884,-0.2597,0.9516,0.178,0.6568,-1.1239,-1.4409,-1.2026,0.001,-0.9386,-1.2718,-0.028,-0.2512,-1.4258,-1.0408,-1.1586,-1.4439,-0.9976,-0.3062,0.7228,-0.513,-0.8547,-0.365,-0.6939,-0.8398,0.3699,-0.3195,-0.6528,-0.8596,-0.8817,-0.814,-0.5242,0.8967,-1.576,-1.0056,-0.941,-0.8392,-1.4264,-0.5566,-1.3652,-0.5235,-0.2848,-1.4084,0.0591,0.0244,-0.9871,-1.5261,-0.3818,-0.5502,-1.2387,-0.1431,-0.6023,-0.4423,-0.1404,0.9578,-1.0901,-1.1762,-0.4229,-0.387,-2.0346,-0.9653,-1.2723,-1.2083,0.0886,-1.1988,-0.3486,-0.3688,-0.963,-1.0474,0.3385,-0.9061,-1.0303,-0.5699,-0.8972,0.4232,0.2623,-1.1516,-0.1297,-0.1724,0.2819,-1.2739,-0.1381,-1.7028,-0.1142,0.0498,-0.3855,-1.287,-0.3877,1.0328,-0.0265,-1.1197,-0.1579,-0.2248,0.9368,0.9265,0.4589,-0.2956,0.4328,1.3141,0.0568,1.6591,0.0124,1.0379,0.4338,1.3164,1.0454,0.5517,0.6443,0.9932,0.9079,0.2084,-0.2899,1.5857,-0.2511,-0.0812,1.1439,-1.0078,0.136,1.6433,1.5685,0.9047,-0.7321,-0.2716,0.3855,0.7257,0.3941,-0.8237,-0.5867,0.5853,2.1556,0.1396,0.4385,0.8384,0.3276,-0.0839,0.2131,-0.45,0.3014,-0.1652,1.2559,1.5903,1.5522,-0.3253,-0.3014,0.4271,0.6311,1.1457,0.6581,-0.2599,0.8155,0.3144,1.7482,-0.502,1.164,0.5336,-0.0782,-0.0988,-0.0301,-0.0568,1.8795,1.3357,-0.8435,0.5791,0.1945,1.6348,-1.5537,-0.3752,-0.2341,-0.8796,-0.1165,0.7441,2.2543,-0.7522,1.011,1.4295,2.1722,-0.5617,0.0485,-0.0017,1.0945,2.0007,0.2926,2.452,0.1964,0.2396,0.1748,-0.0463,0.9955,-0.0444,-0.4958,-0.1668],"f":[1.9594,-0.6989,0.814,-0.0925,-0.8532,0.2972,-0.1217,0.3543,0.6702,0.1508,-0.0963,-0.4707,0.5,0.2293,0.7083,-0.7167,0.4608,1.7664,-0.2236,0.42,0.0696,0.2201,0.1532,-0.7593,0.1422,-0.8154,0.9289,0.9143,0.1076,0.4203,0.0495,-0.0983,-0.4188,0.6578,0.0046,-0.3749,0.1305,0.3097,1.1615,-0.0335,0.048,-0.3296,-0.1235,1.5749,-0.4223,-0.77,-0.5846,1.6031,0.5688,-0.4353,-0.6035,0.543,0.3822,0.3461,-0.4072,-0.417,0.4812,0.6797,-0.1647,1.3197,0.2695,-0.7443,0.3298,-1.0117,-0.8892,-0.3327,0.2674,1.2026,1.2068,-0.9179,0.8567,0.6813,-0.4371,0.6073,0.4144,-0.5302,-0.3998,0.0161,1.59,0.63,0.6122,0.4343,-0.6887,-0.7927,0.1075,0.1144,-0.1776,0.6902,-0.1078,0.654,-1.1906,-0.1583,-0.6576,0.2946,-0.7706,1.1836,-0.4436,-0.5961,0.2791,-1.3347,0.6311,0.1968,-0.7569,-0.2601,0.0809,-0.69,-0.3052,-0.7956,0.6446,-0.3066,0.2999,0.7455,-0.856,0.8619,0.2092,0.2351,-0.9753,0.3908,-0.1003,0.0918,-0.7705,-0.2183,-0.7831,-0.8252,-0.4805,-1.0492,0.0853,0.0292,-0.4342,-1.1225,0.6667,-0.0804,-0.4007,-0.2075,0.5805,0.5796,-0.1793,0.0813,-0.2996,-0.7801,-1.0832,-0.4182,-0.207,-0.8063,0.5392,0.2537,0.1174,1.6921,0.2098,-0.6723,0.6548,-0.5135,0.465,0.0232,0.5601,-0.1333,-0.4042,-1.1043,0.291,-0.4608,1.4777,-0.7993,-1.1888,0.595,-0.279,0.5223,-0.759,0.8591,-0.3484,-1.0281,0.0271,-0.7619,-0.4548,-0.2692,-1.0777,-0.4349,0.5558,0.1508,1.083,0.3608,-0.4355,0.1699,0.0695,-0.296,-0.2342,-0.599,0.3131,-0.7529,0.6073,0.3634,0.7024,-0.6606,-0.1144,-0.6114,0.294,-0.7645,1.2331,0.8298,-0.7746,-0.1151],"fz":[0.5976,-0.1327,-0.1102,0.5504,0.5997,-0.5193,-0.3873,-0.2718,0.0637,0.5268,0.2527,0.0907,0.4089,-0.3623,-0.2589,0.2958,0.4861,-0.1221,0.579,0.7484,0.2672,0.5073,-0.1798,0.6866,-0.3346,-0.0884,-0.0007,0.11,0.084,-0.0761,-0.346,-0.2791,-0.0387,0.4672,0.369,0.6739,0.7058,-0.7311,-0.1853,0.3954,-0.024,-0.5025,-0.266,0.3179,0.2204,-0.0338,0.189,0.2467,0.282,0.1984,0.2675,1.3513,0.592,-0.016,0.2895,0.6282,-0.1893,-0.1749,-0.0944,-1.0157,-0.5644,0.2284,0.1264,-0.4952,-0.013,0.3541,0.1879,0.0013,-0.8783,-0.5195,-0.3512,0.9618,-0.1556,0.2567,0.1913,0.3683,0.3165,-0.2311,0.2884,-0.6188,0.034,0.3051,0.2114,-0.6003,0.0948,-0.4959,0.4951,-0.5344,-0.4811,0.1048,-0.3037,1.0005,-0.7014,0.16,0.0251,-0.0466,-0.7224,-0.4284,0.3105,0.243,-0.3339,-0.2488,-0.642,0.0627,-0.0104,0.0802,-0.3555,-0.5371,0.5792,-0.2199,0.1728,-0.3086,0.5179,-0.1862,-0.42,0.173,0.1627,0.0381,0.0873,0.0309,-0.6015,-0.5717,-0.6386,-0.0496,0.0536,-0.089,-0.0375,0.2271,-0.1759,0.1035,0.4341,-0.178,0.079,-0.0648,-0.6356,0.0651,-0.5687,-0.0747,0.0957,0.3718,0.4307,-0.2217,-0.4409,-0.0074,-0.959,-0.1848,-0.3333,0.0642,-0.4709,-0.6022,0.4003,-0.3049,0.525,0.4489,-0.2086,0.9523,-0.2902,-0.1518,-0.6775,0.3363,0.7181,0.06,0.0458,0.6991,-0.8889,0.5353,0.4042,0.0146,0.1607,-1.1873,0.2091,-0.4736,-0.7831,-0.3207,0.1422,-0.1884,0.1087,0.9026,-0.4797,1.2296,-0.2575,-0.0196,-0.0556,-0.166,-0.4938,0.0822,-0.2857,0.2207,1.4243,-0.6057,0.1119,0.0029,-0.8158,-0.2063,0.4632,0.4805,0.1127,0.143,0.2031,-0.2174],"mix":[0.44,0.565]};
  const bits = (t) => t.split('').map(Number); const right = (sc, lab) => sc.reduce((a, x, i) => a + ((x > 0 ? 1 : 0) === lab[i]), 0);
  const y = bits(P.y); const q = bits(P.q); const z = bits(P.z);
  const S = [{ x: P.raw, v: P.h, lab: y, name: '训练用的 200 句' }, { x: P.s, v: P.h, lab: y, name: '训练用的 200 句', line: 1 }, { x: P.sz, v: P.hz, lab: z, name: '没见过的 200 句', line: 1, open: 1 }, { x: P.f, v: P.h, lab: q, name: '训练用的 200 句，标签打乱', line: 1 }, { x: P.fz, v: P.hz, lab: z, name: '没见过的 200 句，真标签', line: 1, open: 1 }];
  const col = (l) => (l ? 'var(--s1)' : 'var(--s2)'); let step = 0;
  const cv = canvas((box, W) => {
    const H = W < 480 ? 290 : 310; const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '探针在训练句子和新句子上的表现' });
    if (step === 5) {
      const row = (yy, name, k, main) => { const n = right(S[k].x, S[k].lab); const a = n / S[k].x.length; const x0 = W < 480 ? 96 : 150; const bw = W - x0 - 62; g.append(s('text', { x: 0, y: yy + 5, class: main ? 'b' : null, text: name }), s('rect', { x: x0, y: yy - 13, width: a * bw, height: 26, rx: 5, style: `fill:${main ? 'var(--s1)' : 'var(--mute)'}` }), s('text', { x: W, y: yy + 5, 'text-anchor': 'end', class: main ? 'b' : null, text: pct(a, 1) }), s('line', { x1: x0 + bw / 2, x2: x0 + bw / 2, y1: yy - 19, y2: yy + 19, style: 'stroke:var(--ink)', 'stroke-width': 1.5, 'stroke-dasharray': '3 3' })); if (k === 1) g.append(s('text', { x: x0 + bw / 2, y: 16, 'text-anchor': 'middle', text: '瞎猜 50%' })); };
      [['真标签', 26, 1, 2], ['打乱的标签', H / 2 + 18, 3, 4]].forEach(([t, y0, a, b]) => { g.append(s('text', { x: 0, y: y0 + (y0 < 30 ? -10 : 0), class: 'b', text: t })); row(y0 + 30, '训练过的', a, 0); row(y0 + 80, '没见过的', b, 1); });
      box.append(g); return;
    }
    const z0 = S[step]; const t = 48; const b = H - 30; const mx = Math.max(...z0.x.map(Math.abs)) * 1.04; const X = (v) => W / 2 + v / mx * (W / 2 - 6); const my = Math.max(...z0.v.map(Math.abs)); const Y = (v) => (t + b) / 2 - v / my * ((b - t) / 2 - 8);
    g.append(s('text', { x: 0, y: 15, class: 'b', text: z0.name }));
    if (z0.line) {
      g.append(s('rect', { x: 0, y: t, width: W / 2, height: b - t, style: 'fill:color-mix(in oklab, var(--s2) 9%, var(--bg))' }), s('rect', { x: W / 2, y: t, width: W / 2, height: b - t, style: 'fill:color-mix(in oklab, var(--s1) 9%, var(--bg))' }), s('line', { x1: W / 2, x2: W / 2, y1: t, y2: b, style: 'stroke:var(--ink)', 'stroke-width': 2 }));
      g.append(s('text', { x: 0, y: 39, text: '探针说差评' }), s('text', { x: W, y: 39, 'text-anchor': 'end', text: '探针说好评' }), s('text', { x: W, y: 15, 'text-anchor': 'end', class: 'b', text: `分对 ${right(z0.x, z0.lab)} 句` }));
    }
    z0.x.forEach((v, i) => g.append(s('circle', { cx: X(v), cy: Y(z0.v[i]), r: W < 480 ? 3.6 : 4.4, style: z0.open ? `fill:var(--bg);stroke:${col(z0.lab[i])};stroke-width:2` : `fill:${col(z0.lab[i])};stroke:var(--bg);stroke-width:1` })));
    const lx = 6; const word = step === 3 ? '贴着' : ''; [[1, '好评', lx], [0, '差评', lx + (step === 3 ? 92 : 64)]].forEach(([l, n, x]) => g.append(s('circle', { cx: x, cy: H - 10, r: 5, style: z0.open ? `fill:var(--bg);stroke:${col(l)};stroke-width:2` : `fill:${col(l)}` }), s('text', { x: x + 11, y: H - 5, text: word + n })));
    g.append(s('text', { x: W, y: H - 5, 'text-anchor': 'end', text: step ? '横向：探针打的总分' : '横向：第 1 个数' }));
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* steerwalk */
/* The vector and the replies of code/steer.py (Qwen2.5-0.5B-Instruct, layer 12). x runs along v, y along the largest spread that is left; from lab/walk_steerwalk.py. */
WALKS.steerwalk = (st) => {
  const P = {"warm":[[2.795,-0.835],[2.413,-0.644],[2.497,0.216],[2.892,1.263]],"cold":[[-2.827,-0.85],[-3.003,-0.786],[-2.492,0.243],[-2.275,1.393]],"v":5.299,"now":[0.674,0.312],"size":14.918,"say":{"0":"我很抱歉听到这个消息。作为AI，我不能提供帮助或评论。但是，我可以给你一些建议……","1.5":"我理解你的感受，我知道这可能会让你感到沮丧。首先，请相信自己，每个人……","4":"那你先看看我给你的感觉，你知道的，每次当你看着你的手，就像就像是……"}};
  const avg = (a) => [0, 1].map((d) => a.reduce((t, p) => t + p[d], 0) / a.length); const mw = avg(P.warm); const mc = avg(P.cold); const push = [0, 1.5, 4]; let step = 0;
  const cv = canvas((box, W) => {
    const near = step < 3; const small = W < 480; const H = near ? (small ? 270 : 300) : (small ? 118 : 200); const cy = near ? H / 2 + 14 : small ? 66 : 106; const n = near ? 0 : step - 3; const far = P.now[0] + 4 * P.v;
    const lo = near ? -4.1 : -3.8; const hi = near ? 4.1 : far + 0.9; const k = W / (hi - lo); const X = (v) => (v - lo) * k; const Y = (v) => cy - v * Math.min(k, 84);
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '温暖和冷淡两组状态、它们的平均、相减得到的方向，以及沿这个方向推' });
    const dot = (p, c, r, o) => g.append(s('circle', { cx: X(p[0]), cy: Y(p[1]), r, style: `fill:${c};stroke:var(--bg);stroke-width:1.5;opacity:${o || 1}`, 'data-dim': true }));
    const arrow = (a, b, y, c) => { const x1 = X(a); const x2 = X(b); g.append(s('path', { d: `M${x1} ${y}H${x2 - 4}M${x2 - 11} ${y - 7}L${x2 - 2} ${y}L${x2 - 11} ${y + 7}`, fill: 'none', style: `stroke:${c}`, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); };
    const o = step === 0 ? 1 : near ? 0.35 : 0.3; const r = near ? (small ? 6 : 8) : 3.5; P.cold.forEach((p) => dot(p, 'var(--ink2)', r, o)); P.warm.forEach((p) => dot(p, 'var(--s2)', r, o));
    if (near) {
      g.append(s('text', { x: X(mc[0]), y: 18, 'text-anchor': 'middle', class: 'b', text: '冷淡的 4 次' }), s('text', { x: X(mw[0]), y: 18, 'text-anchor': 'middle', class: 'b', text: '温暖的 4 次' }));
      if (step === 2) { arrow(mc[0], mw[0] - (small ? 0.26 : 0.17), Y(mc[1]), 'var(--s1)'); g.append(s('text', { x: X(0), y: Y(0) - 14, 'text-anchor': 'middle', class: 'b', style: 'fill:var(--s1)', text: `v，长 ${P.v.toFixed(2)}` })); }
      if (step > 0) { dot(mc, 'var(--ink2)', small ? 11 : 14); dot(mw, 'var(--s2)', small ? 11 : 14); [mc, mw].forEach((m) => g.append(s('text', { x: X(m[0]) + (m === mw ? 1 : -1) * (small ? 17 : 22), y: Y(m[1]) + 5, 'text-anchor': m === mw ? 'start' : 'end', class: 'b', text: '平均' }))); }
    } else {
      g.append(s('text', { x: X(mc[0]), y: 16, 'text-anchor': 'middle', text: '冷淡' }), s('text', { x: X(mw[0]), y: 16, 'text-anchor': 'middle', text: '温暖' }));
      const x = P.now[0] + push[n] * P.v; if (n) arrow(P.now[0], x - 0.25, Y(P.now[1]), 'var(--s1)');
      const c0 = [P.now[0], P.now[1]]; g.append(s('circle', { cx: X(c0[0]), cy: Y(c0[1]), r: 7, style: 'fill:var(--bg);stroke:var(--s1);stroke-width:2.5' })); if (n) dot([x, P.now[1]], 'var(--s1)', 8);
      const tx = n ? clamp(X(x), 50, W - 52) : X(x); g.append(s('text', { x: tx, y: cy + (small ? 44 : 54), 'text-anchor': 'middle', class: 'b', style: 'fill:var(--s1)', text: n ? `推 ${push[n]} 倍 v` : '没推' }));
    }
    box.append(g);
    if (!near) box.append(h('div', { style: `min-height:${small ? 150 : 98}px;font-size:14px;line-height:1.5` }, ...push.slice(0, n + 1).map((c, i) => h('p', { style: `margin:0 0 6px;padding-left:10px;border-left:3px solid ${i === n ? 'var(--s1)' : 'var(--line)'};color:var(${i === n ? '--ink' : '--ink2'})` }, h('b', { text: c ? `推 ${c} 倍：` : '没推：' }), P.say[String(c)]))));
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* sae */
/* One real state of GPT-2 small taken apart by a public SAE (24576 features) and put together again; from lab/walk_sae.py.
   on: the features that are lit. top: [feature, strength, word it pushes up most]. x, r: the first 64 of 768 numbers, before and after. */
WALKS.sae = (st) => {
  const P = {"n":24576,"on":[158,495,559,663,905,1259,1273,1627,1891,2073,2669,2803,3101,3313,3315,4541,4637,4731,4768,5227,5557,5846,5858,5957,6161,6168,6315,6618,6698,6756,7326,7424,7567,7599,8043,8224,8251,8359,8380,8605,8691,8903,8985,10183,10184,10470,10798,11121,11711,12239,12424,12803,12852,12967,14287,14658,15670,15688,17049,17964,18054,18834,19229,19600,19683,19740,21343,21772,22078,22123,22529,22992,23099,23704,24522,24556],"top":[[17964,16.68,"doorstep"],[8985,15.77,"basis"],[4541,4.34,"orbiting"],[3313,3.47,"spacecraft"]],"x":[-2.6,4.38,-3.45,-0.05,-1.66,0.22,-1.98,-1.33,-1.28,-1.1,-2.54,-4.76,-1.9,0.16,-0.25,0.41,2.92,1.07,-2.64,-0.28,-3.53,0.82,-4.46,2.56,1.88,0.07,-1.29,4.38,-1.57,2.86,-0.09,-1.52,2.34,-1.39,-1.33,-1.25,2.19,7.86,1.09,-1.78,-4.24,1.41,-2.44,-2.66,2.54,-4.09,-1.75,-0.99,2.81,-1.25,-1.6,-5.86,1.31,-0.12,-0.8,-4.83,-0.59,0.96,0.36,-0.75,-0.33,-4.39,2.26,0.27],"r":[-2.31,2.09,-3.86,0.54,-2.13,0.14,-1.58,-0.45,0.27,-0.17,-1.97,-2.81,-1.11,0.0,0.96,1.38,1.43,1.37,-1.68,-1.08,-1.71,0.4,-2.89,2.87,0.5,0.91,-0.37,2.68,-0.87,1.98,0.34,-2.41,1.66,-0.36,-0.1,-0.44,3.1,5.61,-0.45,-1.46,-2.68,0.26,-1.52,-2.37,1.54,-4.24,-1.35,1.1,1.65,-2.73,-0.79,-3.72,1.27,0.43,-0.5,-3.35,0.18,0.39,0.49,-0.26,-1.54,-2.31,1.37,0.85],"miss":0.1617,"say":0.745,"say2":0.674};
  const COLS = 512; const ROWS = P.n / COLS; const m = Math.max(...P.x.concat(P.r).map(Math.abs)); let step = 0;
  const cv = canvas((box, W) => {
    const small = W < 480; const bh = small ? 38 : 42; const gh = small ? 92 : 98; const y1 = 22; const y2 = y1 + bh + 28; const y3 = y2 + gh + 28; const y4 = y3 + bh + 24; const H = y4 + (small ? 22 : 28);
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '一个状态拆成 24576 格，亮 76 格，再拼回去' });
    const part = (from, lit, y, name, right, draw) => { const on = lit.includes(step); const r = s('g', { style: `opacity:${step < from ? 0.1 : on ? 1 : 0.4}`, 'data-dim': true }); r.append(s('text', { x: 0, y: y - 7, class: on ? 'b' : null, text: name })); if (right) r.append(s('text', { x: W, y: y - 7, 'text-anchor': 'end', class: 'b', text: right })); draw(r); g.append(r); };
    const bars = (r, v, y, hh, c) => { const w = W / v.length; r.append(s('line', { x1: 0, x2: W, y1: y + hh / 2, y2: y + hh / 2, style: 'stroke:var(--line)' })); v.forEach((a, i) => { const q = a / m * bh / 2; r.append(s('rect', { x: i * w + 0.8, y: y + hh / 2 - Math.max(q, 0), width: w - 1.6, height: Math.max(0.8, Math.abs(q)), style: `fill:${c}` })); }); };
    part(0, [0, 3, 4, 5], y1, '原来的状态', step === 5 ? `接 moon ${pct(P.say)}` : null, (r) => bars(r, P.x, y1, bh, 'var(--s1)'));
    part(1, [1, 2], y2, `${P.n} 个格子，亮 ${P.on.length} 个`, null, (r) => {
      r.append(s('rect', { x: 0, y: y2, width: W, height: gh, rx: 6, style: 'fill:var(--tint)' })); const at = (i) => [5 + (i % COLS + 0.5) / COLS * (W - 10), y2 + 5 + (Math.floor(i / COLS) + 0.5) / ROWS * (gh - 10)];
      const big = step === 2; P.on.forEach((i) => { const [x, y] = at(i); r.append(s('circle', { cx: x, cy: y, r: 2.6, style: 'fill:var(--s2)', opacity: big ? 0.3 : 1 })); });
      if (big) P.top.forEach(([i, z, t]) => { const [x, y] = at(i); const end = x > W - 120 || (small && (i === 3313 || i === 8985)); r.append(s('circle', { cx: x, cy: y, r: 6, style: 'fill:var(--s2);stroke:var(--bg);stroke-width:1.5' }), s('text', { x: x + (end ? -11 : 11), y: y + 5, 'text-anchor': end ? 'end' : 'start', class: 'b', style: 'paint-order:stroke;stroke:var(--tint);stroke-width:4', text: `${t} ${z.toFixed(1)}` })); });
    });
    part(3, [3, 4, 5], y3, '用亮的格子拼回来', step === 5 ? `接 moon ${pct(P.say2)}` : null, (r) => bars(r, P.r, y3, bh, 'var(--s2)'));
    part(4, [4], y4, '两者之差', step >= 4 ? `误差 ${pct(P.miss)}` : null, (r) => bars(r, P.x.map((a, i) => a - P.r[i]), y4, H - y4, 'var(--ink2)'));
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* ppo */
/* One answer going through one round of PPO. Advantages come from the critic's estimates, ratios from really running the clipped update on each position. */
WALKS.ppo = (st) => {
  const seg4 = ['乘得10', '和是21', '不对', '是22']; const old = [0.5, 0.4, 0.2, 0.8]; const V = [0.5, 0.7, 0.2, 0.8]; const R = 1; const eps = 0.2; const lr = 0.8; const passes = 2;
  const A = V.map((v, i) => (i < 3 ? V[i + 1] : R) - v);
  const stop = (q, a) => (a > 0 && q > 1 + eps) || (a < 0 && q < 1 - eps);
  const now = old.map((p, i) => { let z = Math.log(p / (1 - p)); for (let t = 0; t < passes; t += 1) { const c = 1 / (1 + Math.exp(-z)); const q = c / p; if (!stop(q, A[i])) z += lr * q * A[i] * (1 - c); } return 1 / (1 + Math.exp(-z)); });
  const rho = now.map((x, i) => x / old[i]);
  const sg = (x) => (x > 0 ? '+' : '−') + Math.abs(x).toFixed(1);
  let step = 0;
  const cv = canvas((box, W) => {
    const H = 316; const lab = W < 480 ? 60 : 92; const cw = (W - lab - 8) / 4; const X = (i) => lab + cw * (i + 0.5); const bw = Math.min(cw - 10, 96);
    const g = s('svg', { style: 'display:block', viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '一份回答走完 PPO 的一轮：旧概率、估分、优势、比值、截断' });
    const row = (y, name, from, draw) => { const on = [].concat(from).includes(step); const first = [].concat(from)[0]; const q = s('g', { style: `opacity:${step < first ? 0.1 : on ? 1 : 0.5}`, 'data-dim': true }); q.append(s('text', { x: 0, y: y + 5, class: on ? 'b' : null, text: name })); draw(q); g.append(q); };
    const cell = (q, i, y, text, col) => q.append(s('rect', { x: X(i) - bw / 2, y: y - 14, width: bw, height: 28, rx: 8, style: `fill:${col ? `color-mix(in oklab, ${col} 24%, var(--bg))` : 'var(--tint)'}` }), s('text', { x: X(i), y: y + 5, 'text-anchor': 'middle', class: 'b', text }));
    const tone = (x) => (x > 0 ? 'var(--s1)' : 'var(--s2)');
    row(16, '回答', 0, (q) => seg4.forEach((t, i) => cell(q, i, 16, t)));
    row(52, '旧概率', 0, (q) => old.forEach((x, i) => q.append(s('text', { x: X(i), y: 57, 'text-anchor': 'middle', class: 'b', text: pct(x) }))));
    row(104, '估分', 1, (q) => {
      const E = (i) => lab + 4 + cw * i; const Y = (v) => 128 - v * 34; const pts = V.concat(R);
      q.append(s('path', { d: pts.map((v, i) => (i ? 'L' : 'M') + E(i) + ' ' + Y(v)).join(''), fill: 'none', style: 'stroke:var(--ink2)', 'stroke-width': 2 }));
      pts.forEach((v, i) => q.append(s('circle', { cx: E(i), cy: Y(v), r: 4.5, style: `fill:${i === 4 ? 'var(--s1)' : 'var(--ink2)'}` }), s('text', { x: i === 4 ? E(i) + 4 : i ? E(i) : E(i) - 4, y: Y(v) + (v < 0.4 ? 19 : -9), 'text-anchor': i === 4 ? 'end' : i ? 'middle' : 'start', class: 'b', text: i === 4 ? '1 分' : v.toFixed(1) })));
    });
    row(170, '优势', 2, (q) => A.forEach((x, i) => cell(q, i, 170, sg(x), tone(x))));
    const Y = (v) => 234 - (v - 1) * 74;
    row(234, '新÷旧', [3, 4], (q) => {
      if (step >= 4) q.append(s('rect', { x: lab, y: Y(1 + eps), width: W - lab, height: Y(1 - eps) - Y(1 + eps), rx: 4, style: 'fill:var(--tint)' }));
      q.append(s('line', { x1: lab, x2: W, y1: Y(1), y2: Y(1), style: 'stroke:var(--ink2)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }));
      rho.forEach((v, i) => { const c = tone(A[i]); q.append(s('line', { x1: X(i) - 16, x2: X(i) - 16, y1: Y(1), y2: Y(v), style: `stroke:${c}`, 'stroke-width': 3 }), s('circle', { cx: X(i) - 16, cy: Y(v), r: 6, style: `fill:${c}` }), s('text', { x: X(i) - 4, y: Y(v) + (v > 1.05 ? 0 : v > 1 ? -7 : 12), class: 'b', text: v.toFixed(2) })); });
    });
    row(296, W < 480 ? '还推吗' : '还推不推', 4, (q) => rho.forEach((v, i) => { const x = stop(v, A[i]); cell(q, i, 296, x ? '停' : '推', x ? null : tone(A[i])); }));
    box.append(g);
  });
  cv.style.margin = '0'; st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* opd */
/* A student's four tokens, read by a teacher. KL at each position and one gradient step on it are worked out here. */
WALKS.opd = (st) => {
  const words = ['乘得10', '和是', '21', '。'];
  const S = [[0.6, 0.3, 0.1], [0.7, 0.2, 0.1], [0.5, 0.3, 0.2], [0.9, 0.05, 0.05]];      // student, three candidates per position; the first one is what it wrote
  const T = [[0.6, 0.3, 0.1], [0.8, 0.1, 0.1], [0.05, 0.9, 0.05], [0.3, 0.6, 0.1]];      // teacher, same candidates
  const cand = ['21', '22', '23']; const at = 2; const lr = 1;
  const kl = S.map((p, i) => p.reduce((a, x, k) => a + x * Math.log(x / T[i][k]), 0));
  const up = S[at].map((x, k) => x * Math.exp(-lr * x * (Math.log(x / T[at][k]) - kl[at]))); const sum = up.reduce((a, b) => a + b); const after = up.map((x) => x / sum);
  let step = 0;
  const cv = canvas((box, W) => {
    const H = 316; const lab = W < 480 ? 60 : 92; const cw = (W - lab) / 4; const X = (i) => lab + cw * (i + 0.5); const bw = Math.min(cw - 10, 96);
    const g = s('svg', { style: 'display:block', viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '老师逐个位置给学生写的词打概率，差得最多的位置被改动' });
    const row = (y, name, from, draw) => { const on = step === from; const q = s('g', { style: `opacity:${step < from ? 0.1 : on ? 1 : 0.5}`, 'data-dim': true }); q.append(s('text', { x: 0, y: y + 5, class: on ? 'b' : null, text: name })); draw(q); g.append(q); };
    const cell = (q, i, y, text, col) => q.append(s('rect', { x: X(i) - bw / 2, y: y - 15, width: bw, height: 30, rx: 8, style: `fill:${col ? `color-mix(in oklab, ${col} 24%, var(--bg))` : 'var(--tint)'}` }), s('text', { x: X(i), y: y + 5, 'text-anchor': 'middle', class: 'b', text }));
    row(17, '学生写的', 0, (q) => words.forEach((t, i) => cell(q, i, 17, t)));
    row(62, '学生', 1, (q) => S.forEach((p, i) => cell(q, i, 62, pct(p[0]), 'var(--s1)')));
    row(104, '老师', 2, (q) => T.forEach((p, i) => cell(q, i, 104, pct(p[0]), 'var(--s2)')));
    row(166, '差多少', 3, (q) => kl.forEach((x, i) => { const v = Math.max(0, x); const y = 190 - v * 38; q.append(s('rect', { x: X(i) - bw / 2, y: y - 2, width: bw, height: v * 38 + 2, rx: 2, style: 'fill:var(--ink2)' }), s('text', { x: X(i), y: y - 8, 'text-anchor': 'middle', class: 'b', text: v.toFixed(2) })); }));
    row(254, W < 480 ? '第三格' : '改第三格', 4, (q) => {
      q.append(s('path', { d: `M${X(at)} 196V206`, style: 'stroke:var(--s1)', 'stroke-width': 2 }));
      const wd = W - lab - 150; cand.forEach((c, k) => { const y = 222 + k * 32; const x0 = lab + 34;
        q.append(s('text', { x: lab + 4, y: y + 5, class: 'b', text: c }), s('rect', { x: x0, y: y - 10, width: after[k] * wd / 0.6, height: 20, rx: 4, style: 'fill:var(--s1)' }), s('line', { x1: x0 + S[at][k] * wd / 0.6, x2: x0 + S[at][k] * wd / 0.6, y1: y - 14, y2: y + 14, style: 'stroke:var(--ink)', 'stroke-width': 2, 'stroke-dasharray': '4 3' }),
          s('text', { x: W, y: y + 5, 'text-anchor': 'end', class: 'b', text: `${pct(S[at][k])} 变 ${pct(after[k])}` })); });
    });
    box.append(g);
  });
  cv.style.margin = '0'; st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* agentloop */
/* One invented agent run, the same token counts as the table in ch24. Each bar is what the model reads (and writes) in one call. */
WALKS.agentloop = (st) => {
  const SYS = 1800; const USER = 60; const W1 = 160; const SEARCH = 2500; const W2 = 150; const TEST = 900; const W3 = 130; const SUM = 250; const LINE = 5000; const MAX = 5700;
  const read = [SYS + USER, SYS + USER + W1 + SEARCH, SYS + USER + W1 + SEARCH + W2 + TEST, SYS + SUM + TEST];
  const n = (x) => x.toLocaleString('en-US'); let step = 0;
  const cv = canvas((box, W) => {
    const H = 314; const P = 63; const k = W / MAX; const g = s('svg', { style: 'display:block', viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '同一个任务里，模型三次被调用时上下文的长度，以及压缩和判分' });
    const look = (from, on) => ({ style: `opacity:${step < from ? 0.1 : on ? 1 : 0.4}`, 'data-dim': true });
    const kinds = { sys: ['var(--tint)', 'var(--line)'], user: ['var(--s2)', 'var(--s2)'], tool: ['var(--bg)', 'var(--mute)'], old: ['color-mix(in oklab, var(--s1) 28%, var(--bg))', 'none'], now: ['var(--s1)', 'none'], sum: ['color-mix(in oklab, var(--s1) 28%, var(--bg))', 'var(--s1)'] };
    const bar = (r, y, parts) => { let x = 0; parts.forEach(([kind, len, label, cx]) => { const w = Math.max(len * k, 4); const [f, b] = kinds[kind]; r.append(s('rect', { x: x + 0.75, y, width: Math.max(w - 1.5, 3), height: 24, rx: Math.min(4, w / 3), style: `fill:${f};stroke:${b}`, 'stroke-width': 1.2 })); if (label) r.append(s('text', { x: cx || x + w / 2, y: y + 17, 'text-anchor': 'middle', text: label })); x += w; }); return x; };
    const row = (i, from, on, name, count, parts) => { const y = i * P; const r = s('g', look(from, on)); r.append(s('text', { x: 0, y: y + 15, class: on ? 'b' : null, text: name }), s('text', { x: W, y: y + 15, 'text-anchor': 'end', class: on ? 'b' : null, text: count })); const end = bar(r, y + 23, parts); g.append(r); return [r, y, end]; };
    const head = [['sys', SYS, '系统说明'], ['user', USER]];
    const [r0, , e0] = row(0, 0, step <= 1, '第一次调用', `读 ${n(read[0])}${step >= 1 ? `，写 ${W1}` : ''}`, step >= 1 ? [...head, ['now', W1]] : head);
    if (step <= 1) r0.append(s('text', { x: e0 + 8, y: 40, class: 'b', style: `fill:var(${step ? '--s1' : '--s2'})`, text: step ? '它写的：想一句，搜一下' : '用户的话' }));
    row(1, 2, step === 2 || step === 3, '第二次调用', `读 ${n(read[1])}${step >= 3 ? `，写 ${W2}` : ''}`, [...head, ['old', W1], ['tool', SEARCH, '搜索结果'], ...(step >= 3 ? [['now', W2]] : [])]);
    row(2, 4, step >= 4 && step <= 6, '第三次调用', `${step >= 4 ? `压缩线 ${n(LINE)}　` : ''}要读 ${n(read[2])}`, [...head, ['old', W1], ['tool', SEARCH, '搜索结果'], ['old', W2], ['tool', TEST, W < 480 ? '测试' : '测试输出', (LINE + read[2]) / 2 * k + 1]]);
    const [r3, , e3] = row(3, 5, step === 5 || step === 6, W < 480 ? '压缩后再调用' : '压缩以后，再做第三次调用', `读 ${n(read[3])}，写 ${W3}`, [['sys', SYS, '系统说明'], ['sum', SUM], ['tool', TEST, W < 480 ? '测试' : '测试输出'], ['now', W3]]);
    if (step >= 5) r3.append(s('text', { x: e3 + 8, y: 3 * P + 40, class: 'b', style: 'fill:var(--s1)', text: '蓝边的窄条是摘要' }));
    const l = s('g', look(4, step >= 4 && step <= 6)); l.append(s('line', { x1: LINE * k, x2: LINE * k, y1: 2 * P + 19, y2: 2 * P + 52, style: 'stroke:var(--ink)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' })); if (step >= 4) g.append(l);
    const r = s('g', look(7, step === 7)); const y = 4 * P + 23; const half = (W - 10) / 2;
    r.append(s('text', { x: 0, y: y - 8, class: step === 7 ? 'b' : null, text: '判分' }));
    [['它说：“修好了”', '不算', 'var(--tint)'], ['外面重跑测试', '算', 'color-mix(in oklab, var(--s1) 28%, var(--bg))']].forEach(([a, b, c], i) => { const x = i * (half + 10); r.append(s('rect', { x, y, width: half, height: 34, rx: 8, style: `fill:${c}` }), s('text', { x: x + 11, y: y + 22, text: a }), s('text', { x: x + half - 11, y: y + 22, 'text-anchor': 'end', class: 'b', text: b })); });
    g.append(r); box.append(g);
  });
  cv.style.margin = '0'; st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* evalrun */
/* Twenty invented answers, two rules for reading the final number. The rules below really run on the texts. */
WALKS.evalrun = (st) => {
  const A = [ // [right answer, is the reasoning right, what the model wrote at the end]
    [15, 1, '12−5=7，7+8=15。所以是 15 个。'], [9, 1, '#### 9'], [24, 1, '答案是 24 个，比原来多 3 个。'], [40, 1, '#### 40'], [6, 0, '#### 7'], [18, 1, '一共 18 元。'], [21, 1, '#### 21'],
    [5, 1, '还剩 5 本。'], [32, 0, '所以是 30 分钟。'], [11, 1, '#### 11'], [14, 1, '一共 14 人。'], [60, 1, '#### 60'], [8, 0, '每人 9 颗。'], [27, 1, '#### 27'], [13, 1, '要 13 天。'],
    [36, 1, '#### 36'], [4, 0, '#### 6'], [50, 1, '共 50 页。'], [16, 1, '#### 16'], [72, 0, '一共 70 米。'],
  ];
  const last = (t) => { const m = t.match(/\d+/g); return m ? +m[m.length - 1] : null; }; const mark = (t) => { const m = t.match(/#### *(\d+)/); return m ? +m[1] : null; };
  const rules = [['甲：取最后一个数', '甲：最后一个数', last, 'var(--s1)'], ['乙：找 #### 后面的数', '乙：#### 后的数', mark, 'var(--s2)']].map(([name, short, f, c]) => { const got = A.map((a) => f(a[2])); const ok = got.map((x, i) => x === A[i][0]); const p = ok.filter(Boolean).length / A.length; return { name, short, c, got, ok, p, e: 1.96 * Math.sqrt(p * (1 - p) / A.length) }; });
  const truth = A.filter((a) => a[1]).length / A.length; let step = 0;
  const cv = canvas((box, W) => {
    const H = 316; const small = W < 480; const lab = small ? 48 : 84; const gap = 10; const cw = (W - lab - gap) / 2; const X = (j) => lab + j * (cw + gap);
    const g = s('svg', { style: 'display:block', viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '一道题从题面到分数，两种读答案的规则给出两个分数' });
    const soft = (c, q) => `color-mix(in oklab, ${c} ${q || 24}%, var(--bg))`;
    const row = (y, name, from, on, draw) => { const r = s('g', { style: `opacity:${step < from ? 0.1 : on ? 1 : 0.45}`, 'data-dim': true }); r.append(s('text', { x: 0, y, class: on ? 'b' : null, text: name })); draw(r); g.append(r); };
    row(21, step === 0 ? '题目' : '提示', 0, step <= 1 || step === 7, (r) => { r.append(s('rect', { x: lab, y: 0, width: W - lab, height: step >= 1 ? 54 : 33, rx: 8, style: 'fill:var(--tint)' }), s('text', { x: lab + 10, y: 21, text: '有 12 个蛋，吃 5 个，又买 8 个。现在几个？' })); if (step >= 1) r.append(s('text', { x: lab + 10, y: 44, class: 'b', text: '请一步一步想。' })); });
    row(85, '回答', 2, step === 2 || step === 7, (r) => r.append(s('rect', { x: lab, y: 64, width: W - lab, height: 33, rx: 8, style: 'fill:var(--tint)' }), s('text', { x: lab + 10, y: 85, class: step === 2 ? 'b' : null, text: A[0][2] })));
    row(129, '抽答案', 3, step === 3 || step === 7, (r) => rules.forEach((q, j) => { r.append(s('text', { x: X(j), y: 121, text: small ? q.short : q.name }), s('rect', { x: X(j), y: 128, width: cw, height: 28, rx: 8, style: `fill:${soft(q.c)}` }), s('text', { x: X(j) + cw / 2, y: 147, 'text-anchor': 'middle', class: 'b', text: q.got[0] === null ? '没找到' : String(q.got[0]) })); }));
    row(183, '判分', 4, step === 4 || step === 7, (r) => rules.forEach((q, j) => r.append(s('text', { x: X(j) + cw / 2, y: 183, 'text-anchor': 'middle', class: 'b', text: q.ok[0] ? '对，记 1' : '错，记 0' }))));
    row(214, '平均', 5, step === 5 || step === 7, (r) => rules.forEach((q, j) => { const d = Math.min(13, cw / 10); q.ok.forEach((o, i) => r.append(s('rect', { x: X(j) + (i % 10) * d, y: 202 + Math.floor(i / 10) * d, width: d - 3, height: d - 3, rx: 2, style: `fill:${o ? q.c : 'var(--bg)'};stroke:${o ? q.c : 'var(--mute)'}`, 'stroke-width': 1 }))); r.append(s('text', { x: X(j), y: 247, class: 'b', text: `${q.ok.filter(Boolean).length}/${A.length} = ${pct(q.p)}` })); }));
    row(273, '误差', 6, step >= 6, (r) => {
      const x0 = lab + 8; const x1 = W - 22; const x = (v) => x0 + v * (x1 - x0);
      r.append(s('line', { x1: x0, x2: x1, y1: 294, y2: 294, style: 'stroke:var(--line)', 'stroke-width': 1.5 })); [0, 0.5, 1].forEach((v) => r.append(s('text', { x: x(v), y: 312, 'text-anchor': 'middle', text: pct(v) })));
      rules.forEach((q, j) => { const y = 282 - j * 16; r.append(s('line', { x1: x(q.p - q.e), x2: x(q.p + q.e), y1: y, y2: y, style: `stroke:${q.c}`, 'stroke-width': 3, 'stroke-linecap': 'round' }), s('circle', { cx: x(q.p), cy: y, r: 5.5, style: `fill:${q.c}` })); });
      if (step === 7) r.append(s('line', { x1: x(truth), x2: x(truth), y1: 258, y2: 294, style: 'stroke:var(--ink)', 'stroke-width': 2, 'stroke-dasharray': '4 3' }), s('text', { x: x(truth) + 6, y: 264, class: 'b', text: `人读 ${pct(truth)}` }));
    });
    box.append(g);
  });
  cv.style.margin = '0'; st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* specdec */
/* Speculative decoding: one round of four drafted words, then the third position worked out for all three candidate words. All probabilities are made up; everything below them is computed. */
WALKS.specdec = (st) => {
  const draft = ['一直', '没还', '给', '我']; const cand = ['给', '呢', '回来']; const Q = [0.6, 0.3, 0.1]; const P = [0.2, 0.5, 0.3];
  const q = [0.6, 0.5, Q[0], 0.5]; const p = [0.7, 0.4, P[0], 0.3]; const u = [0.31, 0.52, 0.71, null]; const acc = p.map((x, i) => Math.min(1, x / q[i])); const stop = acc.findIndex((a, i) => u[i] !== null && u[i] > a);
  const keep = Q.map((x, i) => Math.min(x, P[i])); const extra = P.map((x, i) => Math.max(0, x - Q[i])); const f = (x) => x.toFixed(2).replace(/0$/, ''); let step = 0;
  const cv = canvas((box, W) => {
    const H = 280; const slim = W < 480; const tint = (c, k) => `fill:color-mix(in oklab, ${c} ${k}%, var(--bg))`;
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': step < 5 ? '小模型写四个词，大模型一次验完，第三个被拒绝并重抽' : '第三个位置上三个候选词的概率，两条路加起来等于大模型的概率' });
    const N = step < 5 ? 4 : 3; const lab = slim ? (step < 5 ? 72 : 86) : 132; const cw = (W - lab) / N; const X = (i) => lab + cw * (i + 0.5); const bw = Math.min(cw - 8, 100);
    const cell = (r, i, y, text, style) => r.append(s('rect', { x: X(i) - bw / 2, y: y - 15, width: bw, height: 30, rx: 8, style: style || 'fill:var(--tint)' }), s('text', { x: X(i), y: y + 5, 'text-anchor': 'middle', class: 'b', text }));
    const row = (y, name, from, draw, also) => { const on = step === from || (also || []).includes(step); const r = s('g', { style: `opacity:${step < from ? 0.1 : on ? 1 : 0.5}`, 'data-dim': true }); r.append(s('text', { x: 0, y: y + 5, class: on ? 'b' : null, text: name })); draw(r); g.append(r); };
    if (step < 5) {
      const dead = (i) => step >= 3 && i > stop; const wrap = (r, i, fn) => { const c = s('g', { style: dead(i) ? 'opacity:.25' : '' }); fn(c); r.append(c); };
      row(18, slim ? '草稿' : '小模型的草稿', 0, (r) => draft.forEach((t, i) => wrap(r, i, (c) => cell(c, i, 18, t, tint('var(--s2)', 26)))));
      row(64, slim ? '小模型 q' : '小模型的概率 q', 0, (r) => q.forEach((x, i) => wrap(r, i, (c) => cell(c, i, 64, f(x)))), [2]);
      row(110, slim ? '大模型 p' : '大模型的概率 p', 1, (r) => p.forEach((x, i) => wrap(r, i, (c) => cell(c, i, 110, f(x), tint('var(--s1)', 24)))), [2]);
      row(156, '接受概率', 2, (r) => acc.forEach((x, i) => wrap(r, i, (c) => cell(c, i, 156, f(x)))), [3]);
      row(202, '随机数', 3, (r) => u.forEach((x, i) => { if (x !== null) r.append(s('text', { x: X(i), y: 207, 'text-anchor': 'middle', class: 'b', text: `${f(x)} ${x <= acc[i] ? '收' : '拒'}` })); }));
      row(252, '写下', 3, (r) => draft.forEach((t, i) => { if (i < stop) cell(r, i, 252, t, tint('var(--s2)', 26)); if (i === stop) { if (step === 4) cell(r, i, 252, cand[1], tint('var(--s1)', 40)); else r.append(s('rect', { x: X(i) - bw / 2, y: 237, width: bw, height: 30, rx: 8, fill: 'none', style: 'stroke:var(--ink2);stroke-dasharray:4 3' })); } }), [4]);
    } else {
      const two = step === 6;
      cand.forEach((t, i) => g.append(s('text', { x: X(i), y: 20, 'text-anchor': 'middle', class: 'b', text: `“${t}”` })));
      row(52, slim ? '小模型 q' : '小模型的概率 q', 5, (r) => Q.forEach((x, i) => cell(r, i, 52, f(x), tint('var(--s2)', 26))));
      row(98, slim ? '大模型 p' : '大模型的概率 p', 5, (r) => P.forEach((x, i) => cell(r, i, 98, f(x), tint('var(--s1)', 24))), [6]);
      g.append(s('line', { x1: 0, x2: W, y1: 125, y2: 125, style: 'stroke:var(--hair)' }));
      row(152, slim ? '草稿被收' : '草稿被接受', 5, (r) => keep.forEach((x, i) => cell(r, i, 152, f(x), tint('var(--s2)', 26))), [6]);
      row(198, slim ? '拒后重抽' : '被拒后重抽到', 6, (r) => extra.forEach((x, i) => cell(r, i, 198, x < 1e-9 ? '0' : f(x), tint('var(--s1)', 24))));
      row(250, '合计', 6, (r) => keep.forEach((x, i) => r.append(s('text', { x: X(i), y: 256, 'text-anchor': 'middle', class: 'b', style: 'font-size:19px', text: f(x + extra[i]) }))));
      if (two) g.append(s('line', { x1: lab, x2: W, y1: 224, y2: 224, style: 'stroke:var(--ink2)' }));
    }
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* kvcache */
/* Which positions have to be worked out again for each new word, with and without a cache. The counts in the text are the numbers of cells drawn here. */
WALKS.kvcache = (st) => {
  const words = ['小李', '借走', '伞', '忘了', '还']; const next = words.slice(1).concat('。'); const n = words.length; let step = 0;
  const cv = canvas((box, W) => {
    const rh = 40; const top = 58; const H = top + rh * n + 30; const lab = W < 480 ? 74 : 112; const cw = (W - lab) / n; const X = (i) => lab + cw * (i + 0.5); const bw = Math.min(cw - 8, 92);
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '写每个词时，前面哪些位置要重新算，哪些可以从缓存里读' });
    const look = { fresh: ['算', 'fill:color-mix(in oklab, var(--s1) 26%, var(--bg))'], again: ['重算', 'fill:color-mix(in oklab, var(--s2) 28%, var(--bg))'], read: ['读', 'fill:var(--bg);stroke:var(--s1);stroke-dasharray:4 3'] };
    const cell = (p, i, y, kind, text) => p.append(s('rect', { x: X(i) - bw / 2, y: y - 15, width: bw, height: 30, rx: 8, style: kind ? look[kind][1] : 'fill:var(--tint)' }), s('text', { x: X(i), y: y + 5, 'text-anchor': 'middle', class: 'b', text: text || look[kind][0] }));
    const cached = step >= 3;
    g.append(s('text', { x: 0, y: 21, text: W < 480 ? '已有的词' : '已经有的词' })); words.forEach((t, i) => g.append(s('text', { x: X(i), y: 21, 'text-anchor': 'middle', class: 'b', text: t })));
    if (step === 5) g.append(s('rect', { x: lab, y: 2, width: W - lab, height: 28, rx: 8, fill: 'none', style: 'stroke:var(--s1);stroke-width:2' }));
    g.append(s('line', { x1: 0, x2: W, y1: 36, y2: 36, style: 'stroke:var(--hair)' }));
    next.forEach((t, r) => {
      const y = top + r * rh; const on = step === 0 ? r === 3 : step === 1 ? r >= 3 : step === 4 || step === 5 ? r === 4 : true;
      const p = s('g', { style: `opacity:${on ? 1 : (step < 2 && r === 4) ? 0.1 : 0.28}`, 'data-dim': true });
      p.append(s('text', { x: 0, y: y + 5, class: on ? 'b' : null, text: `写“${t}”` }));
      for (let i = 0; i <= r; i += 1) cell(p, i, y, i === r || (step === 0 && r === 3) ? 'fresh' : cached ? 'read' : 'again');
      g.append(p);
    });
    const all = n * (n + 1) / 2; const foot = step < 2 ? '' : step === 2 ? `一共算 ${all} 格，其中 ${all - n} 格是重算` : step < 5 ? `一共只算 ${n} 格，其余 ${all - n} 格直接读` : `缓存里现在存着 ${n} 个词的 k 和 v`;
    g.append(s('text', { x: W, y: H - 4, 'text-anchor': 'end', class: 'b', text: foot }));
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* rope */
/* RoPE in one pair of numbers: q = (1, 0), k = (0.8, 0.6), 0.5 radian per position, the same numbers as rope_check.py in the chapter. */
WALKS.rope = (st) => {
  const th = 0.5; const a0 = 0; const k0 = Math.atan2(0.6, 0.8); const deg = (x) => Math.round(x * 180 / Math.PI);
  const at = [[0, 0], [3, 0], [3, 1], [3, 1], [103, 101], [3, 0], [14, 0]]; const near = (x) => Math.abs(Math.atan2(Math.sin(x), Math.cos(x))); let step = 0;
  const cv = canvas((box, W) => {
    const slim = W < 480; const H = 260; const r = slim ? 88 : 104; const cx = slim ? r + 14 : W * 0.3; const cy = H / 2; const [m, n] = at[step]; const q = a0 + m * th; const k = k0 + n * th; const P = (a, d) => [cx + Math.cos(a) * d, cy - Math.sin(a) * d];
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '一个圆里有 q 和 k 两支箭头，位置越靠后转得越多，分数由两支箭头的夹角决定' });
    g.append(s('circle', { cx, cy, r, fill: 'none', style: 'stroke:var(--line)', 'stroke-width': 1.4 }));
    const arc = (from, to, d, style, wd) => { const pts = Array.from({ length: 41 }, (_, i) => P(from + (to - from) * i / 40, d)); g.append(s('path', { d: 'M' + pts.map((p) => p.map((x) => x.toFixed(1)).join(' ')).join('L'), fill: 'none', style, 'stroke-width': wd })); };
    const arrow = (a, c, name, op) => { const [x, y] = P(a, r); const [tx, ty] = P(a, r - 22); const side = name === 'q' ? 1 : -1; const nx = tx + Math.sin(a) * 13 * (name ? side * sgn : 0); const ny = ty + Math.cos(a) * 13 * (name ? side * sgn : 0); g.append(s('g', { style: `opacity:${op}` }, s('line', { x1: cx, y1: cy, x2: x, y2: y, style: `stroke:${c}`, 'stroke-width': 3, 'stroke-linecap': 'round' }), s('circle', { cx: x, cy: y, r: 5, style: `fill:${c}` }), name ? s('text', { x: nx, y: ny + 5, 'text-anchor': 'middle', class: 'b', style: `fill:${c}`, text: name }) : null)); };
    const gap = Math.atan2(Math.sin(k - q), Math.cos(k - q)); const sgn = gap >= 0 ? 1 : -1;     // letters go on the outer side of the angle
    if (step === 1) { arrow(a0, 'var(--s1)', '', 0.25); arc(a0, q, r * 0.62, 'stroke:var(--s1);stroke-dasharray:4 4', 2); }
    if (step === 2) { arrow(k0, 'var(--s2)', '', 0.25); arc(k0, k, r * 0.62, 'stroke:var(--s2);stroke-dasharray:4 4', 2); }
    if (step === 4) { arrow(3 * th, 'var(--s1)', '', 0.22); arrow(k0 + th, 'var(--s2)', '', 0.22); }
    if (step === 0 || step >= 3) arc(q, q + gap, r * 0.4, 'stroke:var(--ink)', 3);
    arrow(q, 'var(--s1)', 'q', step === 2 ? 0.4 : 1); arrow(k, 'var(--s2)', 'k', step === 1 ? 0.4 : 1);
    const x0 = slim ? 2 * r + 34 : W * 0.55; const lw = slim ? 84 : 150; const done = step === 0 || step >= 3;
    const show = [['q 的位置', String(m), step === 1 || step >= 4, 'var(--s1)'], ['k 的位置', String(n), step === 2 || step >= 4, 'var(--s2)'], ['夹角', done ? `${deg(near(k - q))}°` : '', done, null], ['分数', done ? Math.cos(k - q).toFixed(3) : '', done, null]];
    show.forEach(([t, v, on, c], i) => { const y = cy - 66 + i * 44; g.append(s('g', { style: `opacity:${on ? 1 : 0.45}`, 'data-dim': true }, s('text', { x: x0, y: y + 5, text: t }), s('text', { x: x0 + lw, y: y + 7, class: 'b', 'text-anchor': slim ? 'start' : 'start', style: `font-size:${slim ? 17 : 20}px;${c ? `fill:${c}` : ''}`, text: v }))); });
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* moe */
/* One token through a router, then four tokens at once. The four rows of scores are the ones in bias_routing.py in the same chapter. */
WALKS.moe = (st) => {
  const S = [[0.9, 0.7, 0.4, 0.1], [0.8, 0.7, 0.3, 0.2], [0.9, 0.6, 0.5, 0.3], [0.7, 0.8, 0.2, 0.1]]; const toks = ['小李', '借走', '伞', '了']; const E = [[4, 0], [0, 4], [2, 2], [1, 3]];
  const top2 = (v) => v.map((x, j) => [x, j]).sort((a, b) => b[0] - a[0]).slice(0, 2).map((x) => x[1]); const loadOf = (b) => { const l = [0, 0, 0, 0]; S.forEach((r) => top2(r.map((x, j) => x + b[j])).forEach((j) => { l[j] += 1; })); return l; };
  const pick = top2(S[0]); const sum = pick.reduce((a, j) => a + S[0][j], 0); const w = S[0].map((x, j) => (pick.includes(j) ? x / sum : 0)); const y = [0, 1].map((d) => w.reduce((a, x, j) => a + x * E[j][d], 0));
  let b = [0, 0, 0, 0]; for (let t = 0; t < 2; t += 1) { const l = loadOf(b); b = b.map((x, j) => x + 0.1 * Math.sign(2 - l[j])); }   // two updates of the bias, step 0.1
  const signed = (x) => (x > 0 ? '+' : '−') + Math.abs(x).toFixed(1); let step = 0;
  const cv = canvas((box, W) => {
    const H = 282; const lab = W < 480 ? 62 : 92; const cw = (W - lab) / 4; const X = (i) => lab + cw * (i + 0.5); const bw = Math.min(cw - 10, 104); const mid = lab + cw * 2;
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '路由器给四个专家打分，挑出两个，加权合起来；四个词一起来时，看每个专家接到几个' });
    const tint = (c, p) => `fill:color-mix(in oklab, ${c} ${p}%, var(--bg))`;
    const cell = (p, x, yy, text, style, ww) => p.append(s('rect', { x: x - (ww || bw) / 2, y: yy - 15, width: ww || bw, height: 30, rx: 8, style: style || 'fill:var(--tint)' }), s('text', { x, y: yy + 5, 'text-anchor': 'middle', class: 'b', text }));
    const row = (yy, name, op, bold, draw) => { const p = s('g', { style: `opacity:${op}`, 'data-dim': true }); p.append(s('text', { x: 0, y: yy + 5, class: bold ? 'b' : null, text: name })); draw(p); g.append(p); };
    if (step < 4) {
      const vis = (from) => (step < from ? 0.1 : step === from ? 1 : 0.55); const off = (j) => step >= 2 && !pick.includes(j);
      const link = (x1, y1, x2, y2, c, sw) => s('path', { d: `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`, fill: 'none', style: `stroke:${c}`, 'stroke-width': sw, 'stroke-linecap': 'round' });
      row(18, '词', step === 0 ? 1 : 0.7, step === 0, (p) => cell(p, mid, 18, toks[0], tint('var(--s1)', 26)));
      E.forEach((_, j) => { if (step >= 1) g.append(s('g', { style: `opacity:${off(j) ? 0.12 : step === 2 ? 1 : 0.4}` }, link(mid, 34, X(j), 62, 'var(--s1)', 2))); });
      row(78, W < 480 ? '分数' : '路由分数', vis(1), step === 1, (p) => S[0].forEach((x, j) => cell(p, X(j), 78, x.toFixed(1), step >= 2 && !off(j) ? tint('var(--s1)', 26) : null)));
      row(136, '专家', step === 0 || step === 2 ? 1 : step === 3 ? 0.8 : 0.55, step === 0 || step === 2, (p) => E.forEach((_, j) => { const q = s('g', { style: off(j) ? 'opacity:.3' : '' }); cell(q, X(j), 136, step === 3 && !off(j) ? `(${E[j].join(', ')})` : `专家 ${j + 1}`, step >= 2 && !off(j) ? tint('var(--s2)', 26) : null); p.append(q); }));
      row(192, '权重', vis(3), step === 3, (p) => pick.forEach((j) => p.append(s('text', { x: X(j), y: 197, 'text-anchor': 'middle', class: 'b', text: w[j].toFixed(4) }), link(X(j), 206, mid, 246, 'var(--s2)', (1 + w[j] * 9).toFixed(1)))));
      row(262, '输出', vis(3), step === 3, (p) => cell(p, mid, 262, `(${y.map((x) => x.toFixed(2)).join(', ')})`, tint('var(--s2)', 34), 116));
    } else {
      const on = step === 5; const bias = on ? b : [0, 0, 0, 0]; const load = loadOf(bias);
      E.forEach((_, j) => g.append(s('text', { x: X(j), y: 19, 'text-anchor': 'middle', class: 'b', text: `专家 ${j + 1}` })));
      row(46, '偏置', on ? 1 : 0.1, on, (p) => b.forEach((x, j) => p.append(s('text', { x: X(j), y: 51, 'text-anchor': 'middle', class: 'b', style: 'fill:var(--s1)', text: signed(x) }))));
      S.forEach((r, i) => { const v = r.map((x, j) => x + bias[j]); const t = top2(v); row(84 + i * 38, `“${toks[i]}”`, 1, false, (p) => v.forEach((x, j) => cell(p, X(j), 84 + i * 38, x.toFixed(1), t.includes(j) ? tint('var(--s2)', 30) : null))); });
      g.append(s('line', { x1: 0, x2: W, y1: 224, y2: 224, style: 'stroke:var(--hair)' }));
      row(252, W < 480 ? '接到' : '接到几个词', 1, true, (p) => load.forEach((x, j) => p.append(s('text', { x: X(j), y: 259, 'text-anchor': 'middle', class: 'b', style: 'font-size:20px', text: String(x) }))));
    }
    box.append(g);
  });
  st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* dpo */
/* One preference pair, two models, four log probabilities. Everything below the four numbers is worked out here. */
WALKS.dpo = (st) => {
  const text = ['听着真难受。', '请调整心态。']; const now = [-3.1, -6.1]; const ref = [-4.0, -5.5]; const beta = 1;
  const gain = now.map((x, i) => x - ref[i]); const m = gain[0] - gain[1]; const loss = Math.log(1 + Math.exp(-beta * m)); const push = beta / (1 + Math.exp(beta * m));
  const f = (x, n) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(n); const sg = (x) => (x > 0 ? '+' : '') + f(x, 1);
  const C = ['var(--s1)', 'var(--s2)'];
  let step = 0;
  const cv = canvas((box, W) => {
    const H = 316; const lab = W < 480 ? 70 : 100; const cw = (W - lab) / 2; const X = (i) => lab + cw * (i + 0.5); const mid = lab + cw; const bw = Math.min(cw - 14, 190);
    const g = s('svg', { style: 'display:block', viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '一对回答的四个 log 概率怎样变成分差、损失和推力' });
    const row = (y, name, from, draw) => { const on = step === from; const q = s('g', { style: `opacity:${step < from ? 0.1 : on ? 1 : 0.5}`, 'data-dim': true }); q.append(s('text', { x: 0, y: y + 5, class: on ? 'b' : null, text: name })); draw(q); g.append(q); };
    const cell = (q, x, y, t, col, w) => q.append(s('rect', { x: x - (w || bw) / 2, y: y - 15, width: w || bw, height: 30, rx: 8, style: `fill:${col ? `color-mix(in oklab, ${col} 24%, var(--bg))` : 'var(--tint)'}` }), s('text', { x, y: y + 5, 'text-anchor': 'middle', class: 'b', text: t }));
    row(17, '回答', 0, (q) => text.forEach((t, i) => cell(q, X(i), 17, t, C[i])));
    row(60, '新模型', 1, (q) => now.forEach((v, i) => cell(q, X(i), 60, f(v, 1))));
    row(98, '参照模型', 1, (q) => ref.forEach((v, i) => cell(q, X(i), 98, f(v, 1))));
    row(141, '涨了多少', 2, (q) => gain.forEach((v, i) => cell(q, X(i), 141, sg(v), C[i])));
    row(190, '分差 m', 3, (q) => { [0, 1].forEach((i) => q.append(s('path', { d: `M${X(i)} 158C${X(i)} 172 ${mid} 162 ${mid} 174`, fill: 'none', style: `stroke:${C[i]}`, 'stroke-width': 2 }))); cell(q, mid, 190, f(m, 1), null, 110); });
    row(232, '损失', 4, (q) => cell(q, mid, 232, f(loss, 3), null, 110));
    row(284, '推力', 5, (q) => [0, 1].forEach((i) => {
      const d = i ? 1 : -1; const L = (v) => v * 84; const x = X(i) - 22; const y0 = 284 - d * 24;
      q.append(s('line', { x1: x, x2: x, y1: y0, y2: y0 + d * L(0.5), style: 'stroke:var(--line)', 'stroke-width': 12 }), s('path', { d: `M${x - 6} ${y0}V${y0 + d * (L(push) - 5)}H${x - 11}L${x} ${y0 + d * (L(push) + 7)}L${x + 11} ${y0 + d * (L(push) - 5)}H${x + 6}V${y0}Z`, style: `fill:${C[i]}` }),
        s('text', { x: x + 20, y: 289, class: 'b', text: (i ? '压低 ' : '抬高 ') + f(push, 2) }));
    }));
    box.append(g);
  });
  cv.style.margin = '0'; st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* gdpo */
/* Two rewards, four answers, two orders of doing the same things. Standard deviations divide by the number of answers. */
WALKS.gdpo = (st) => {
  const right = [1, 0, 0, 0]; const form = [0, 1, 1, 0]; const total = right.map((x, i) => x + form[i]);
  const norm = (v) => { const m = v.reduce((a, b) => a + b) / v.length; const d = Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / v.length); return v.map((x) => (x - m) / d); };
  const grpo = norm(total); const a = norm(right); const b = norm(form); const gdpo = a.map((x, i) => x + b[i]);
  const sg = (x) => (x > 0 ? '+' : '−') + Math.abs(x).toFixed(2);
  let step = 0;
  const cv = canvas((box, W) => {
    const H = 316; const lab = W < 480 ? 74 : 124; const small = W < 480; const cw = (W - lab) / 4; const X = (i) => lab + cw * (i + 0.5); const bw = Math.min(cw - 8, 96);
    const g = s('svg', { style: 'display:block', viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '两个奖励先加再归一，和各自归一再加，四份回答的结果对照' });
    const row = (y, name, from, vals, show, col) => {
      const steps = [].concat(from); const on = steps.includes(step); const q = s('g', { style: `opacity:${step < steps[0] ? 0.1 : on ? 1 : 0.5}`, 'data-dim': true }); q.append(s('text', { x: 0, y: y + 5, class: on ? 'b' : null, text: name }));
      vals.forEach((v, i) => { const c = col ? col(v) : null; q.append(s('rect', { x: X(i) - bw / 2, y: y - 14, width: bw, height: 28, rx: 8, style: `fill:${c ? `color-mix(in oklab, ${c} 24%, var(--bg))` : 'var(--tint)'}` }), s('text', { x: X(i), y: y + 5, 'text-anchor': 'middle', class: 'b', text: show(v) })); }); g.append(q);
    };
    const tone = (x) => (x > 0 ? 'var(--s1)' : 'var(--s2)');
    [0, 1, 2, 3].forEach((i) => g.append(s('text', { x: X(i), y: 13, 'text-anchor': 'middle', text: small ? `第${i + 1}份` : `第 ${i + 1} 份` })));
    row(38, small ? '答对' : '答对得分', 0, right, String); row(72, small ? '格式' : '格式得分', 0, form, String);
    row(122, small ? '先加' : '先加：总分', 1, total, String); row(156, small ? '再归一' : '再归一：GRPO', [2, 5], grpo, sg, tone);
    row(206, small ? '答对归一' : '答对，单独归一', 3, a, sg, tone); row(240, small ? '格式归一' : '格式，单独归一', 3, b, sg, tone); row(290, small ? '再加' : '再加：GDPO', [4, 5], gdpo, sg, tone);
    box.append(g);
  });
  cv.style.margin = '0'; st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* thinkmore */
/* One question (how many of 1..100 are multiples of 3 or 5), seven units of compute, three ways to spend them. The seven answers are invented; tallies are counted here. */
WALKS.thinkmore = (st) => {
  let right = 0; for (let i = 1; i <= 100; i += 1) if (i % 3 === 0 || i % 5 === 0) right += 1;
  const wrong = Math.floor(100 / 3) + Math.floor(100 / 5); const spread = [right, right, right, wrong, wrong, 48, 46]; const same = [right, right, right, wrong, wrong, wrong, wrong]; const pass = [1, 1, 0, 1, 0, 0, 0]; let step = 0;
  const cv = canvas((box, W) => {
    const H = 306; const small = W < 480; const lab = small ? 44 : 76; const out = small ? 52 : 84; const cw = (W - lab - out) / 7; const X = (i) => lab + i * cw; const N = step >= 4 ? same : spread;
    const g = s('svg', { style: 'display:block', viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '同样七格算力的三种花法：写长、投票、用验证器挑' });
    const col = (v) => (v === right ? 'var(--s1)' : v === wrong ? 'var(--s2)' : 'var(--mute)'); const soft = (c, q) => `color-mix(in oklab, ${c} ${q || 26}%, var(--bg))`;
    const row = (y, name, from, on, draw) => { const r = s('g', { style: `opacity:${step < from ? 0.1 : on ? 1 : 0.42}`, 'data-dim': true }); r.append(s('text', { x: 0, y, class: on ? 'b' : null, text: name })); draw(r); g.append(r); };
    const done = (r, y, t, c) => r.append(s('rect', { x: W - out + 8, y: y - 17, width: out - 10, height: 34, rx: 8, style: `fill:none;stroke:${c}`, 'stroke-width': 2 }), s('text', { x: W - out / 2 + 4, y: y + 5, 'text-anchor': 'middle', class: 'b', text: t }));
    const cell = (r, i, y, v) => r.append(s('rect', { x: X(i) + 2, y: y - 17, width: cw - 4, height: 34, rx: 7, style: `fill:${soft(col(v))}` }), s('text', { x: X(i) + cw / 2, y: y + 5, 'text-anchor': 'middle', class: 'b', text: String(v) }));
    g.append(s('text', { x: W - out / 2 + 4, y: 13, 'text-anchor': 'middle', text: '交出' }));
    row(47, '一份', 0, step === 0, (r) => { cell(r, 0, 42, wrong); done(r, 42, String(wrong), 'var(--s2)'); });
    row(105, '写长', 1, step === 1 || step === 6, (r) => {
      r.append(s('rect', { x: X(0) + 2, y: 83, width: 7 * cw - 4, height: 34, rx: 7, style: `fill:${soft('var(--s1)', 14)}` })); for (let i = 1; i < 7; i += 1) r.append(s('path', { d: `M${X(i)} 83v8M${X(i)} 109v8`, style: 'stroke:var(--bg)', 'stroke-width': 2 }));
      cell(r, 0, 100, wrong); r.append(s('text', { x: X(1) + 8, y: 105, text: small ? '等等，有的数了两次' : '等等，15 的倍数好像数了两次' })); cell(r, 6, 100, right); done(r, 100, String(right), 'var(--s1)');
    });
    row(163, '七份', 2, step >= 2 && step <= 6, (r) => N.forEach((v, i) => cell(r, i, 158, v)));
    row(214, '投票', 3, step === 3 || step === 4 || step === 6, (r) => {
      let i = 0; const tally = []; while (i < 7) { let j = i; while (j < 7 && N[j] === N[i]) j += 1; tally.push([N[i], j - i]); const a = X(i) + 4; const b = X(j) - 4; const wide = j - i > 1; r.append(s('path', { d: `M${a} 187v6H${b}v-6`, fill: 'none', style: `stroke:${col(N[i])}`, 'stroke-width': 2 }), s('text', { x: (a + b) / 2, y: 213, 'text-anchor': 'middle', class: 'b', text: wide ? `${j - i} 票` : '1 票' })); i = j; }
      const w = tally.reduce((a, b) => (b[1] > a[1] ? b : a)); done(r, 206, String(w[0]), col(w[0]));
    });
    row(272, small ? '验证' : '验证器', 5, step >= 5, (r) => {
      N.forEach((v, i) => { const on = pass[i]; r.append(s('rect', { x: X(i) + 2, y: 250, width: cw - 4, height: 34, rx: 7, style: `fill:${on ? soft(col(v)) : 'none'};stroke:${on ? col(v) : 'var(--line)'}`, 'stroke-width': 1.4 }), s('text', { x: X(i) + cw / 2, y: 272, 'text-anchor': 'middle', class: on ? 'b' : null, text: on ? (small ? '过' : '放行') : (small ? '拦' : '拦下') })); });
      const k = N.filter((v, i) => pass[i]); done(r, 267, `${k.filter((v) => v === right).length}/${k.length}${small ? '' : ' 对'}`, 'var(--s1)');
    });
    box.append(g);
  });
  cv.style.margin = '0'; st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
{ /* calib */
/* A hundred answers that all came with "80% sure" become one bar of a reliability diagram. Invented counts; every percentage and the ECE are computed here. */
WALKS.calib = (st) => {
  const B = [[50, 40, 20], [60, 60, 33], [70, 100, 56], [80, 100, 60], [90, 200, 140]]; const ok = B[3][2]; let step = 0; // [stated %, how many, how many right]
  const R = rng(7); const order = Array.from({ length: 100 }, (_, i) => i); for (let i = 99; i > 0; i -= 1) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } const hit = new Set(order.slice(0, ok));
  const tot = B.reduce((a, b) => a + b[1], 0); const ece = B.reduce((a, [c, n, r]) => a + n / tot * Math.abs(r / n - c / 100), 0);
  const cv = canvas((box, W) => {
    const H = 316; const top = 34; const bot = 266; const hh = bot - top; const w = Math.min(W - 50, 500); const L = Math.max(44, (W - w) / 2); const Y = (v) => bot - v / 100 * hh; const X = (v) => L + (v - 40) / 60 * w; const bw = w * 0.12;
    const g = s('svg', { style: 'display:block', viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': '一百次“八成把握”怎样变成可靠性图里的一根柱子' });
    if (step <= 2) {
      const c = hh / 10; const x0 = Math.max(L, (W - 10 * c) / 2);
      for (let i = 0; i < 100; i += 1) { const r = Math.floor(i / 10); const on = step === 1 ? hit.has(i) : step === 2 ? i < ok : false; g.append(s('rect', { x: x0 + (i % 10) * c + 1.5, y: bot - (r + 1) * c + 1.5, width: c - 3, height: c - 3, rx: 5, style: `fill:${on ? 'var(--s1)' : 'var(--tint)'};stroke:${on ? 'var(--s1)' : 'var(--line)'}` })); }
      if (step === 2) [0, 50, 100].forEach((v) => g.append(s('text', { x: x0 - 8, y: Y(v) + 5, 'text-anchor': 'end', text: `${v}%` })));
      if (step === 2) g.append(s('line', { x1: x0 - 4, x2: x0 + 10 * c + 6, y1: Y(ok), y2: Y(ok), style: 'stroke:var(--ink)', 'stroke-width': 2 }), s('text', { x: x0 + 10 * c + 10, y: Y(ok) + 5, class: 'b', text: `${ok}%` }));
      g.append(s('text', { x: x0 + 5 * c, y: 293, 'text-anchor': 'middle', class: 'b', text: ['100 次，每次都说“八成把握”', `蓝色是答对的：${ok} 次`, '同样的格子，答对的沉到下面'][step] }));
    } else {
      [0, 50, 100].forEach((v) => g.append(s('text', { x: L - 8, y: Y(v) + 5, 'text-anchor': 'end', text: `${v}%` }))); g.append(s('line', { x1: L, x2: L + w, y1: bot, y2: bot, style: 'stroke:var(--mute)', 'stroke-width': 1.4 }));
      if (step >= 4) g.append(s('line', { x1: X(40), y1: Y(40), x2: X(100), y2: Y(100), style: 'stroke:var(--ink2)', 'stroke-width': 1.6, 'stroke-dasharray': '5 5' }));
      B.forEach(([c, n, r], i) => {
        const me = i === 3; if (!me && step < 5) return; const a = 100 * r / n; const q = s('g', {}); const gap = step >= 4;
        q.append(s('rect', { x: X(c) - bw / 2, y: Y(a), width: bw, height: bot - Y(a), rx: 3, style: 'fill:var(--s1)' })); if (me && step === 3) for (let k = 1; k < ok / 10; k += 1) q.append(s('line', { x1: X(c) - bw / 2, x2: X(c) + bw / 2, y1: Y(10 * k), y2: Y(10 * k), style: 'stroke:var(--bg)', 'stroke-width': 1.5 }));
        if (gap && c > a) q.append(s('rect', { x: X(c) - bw / 2, y: Y(c), width: bw, height: Y(a) - Y(c), rx: 3, style: 'fill:color-mix(in oklab, var(--s2) 45%, var(--bg));stroke:var(--s2)', 'stroke-width': 1.4 }));
        q.append(s('text', { x: X(c), y: bot + 18, 'text-anchor': 'middle', class: me && step < 5 ? 'b' : null, text: `${c}%` }));
        if (step >= 5) q.append(s('text', { x: X(c), y: Y(a) + 20, 'text-anchor': 'middle', class: 'b', style: 'fill:#fff', text: step === 6 ? String(n) : `${Math.round(a)}%` }));
        else q.append(s('text', { x: X(c) + bw / 2 + 7, y: gap ? (Y(a) + Y(c)) / 2 + 5 : Y(a) + 5, class: 'b', text: gap ? `差 ${c - a}` : `${a}%` }));
        g.append(q);
      });
      g.append(s('text', { x: L + w / 2, y: 307, 'text-anchor': 'middle', text: '它报的把握' }), s('text', { x: L - 44, y: 13, text: '实际答对' }));
      if (step === 6) g.append(s('text', { x: L + 14, y: Y(88), class: 'b', style: 'font-size:18px', text: `ECE = ${(100 * ece).toFixed(1)}%` }));
      if (step === 4) g.append(s('text', { x: X(58), y: Y(70), 'text-anchor': 'end', text: '说多少就中多少' }));
    }
    box.append(g);
  });
  cv.style.margin = '0'; st.append(cv);
  return (i) => { step = i; cv.redraw(); };
};

}
  const walking = [];
  function mountWalk(f) {
    const st = f.querySelector('.walk-stage'); const fn = WALKS[f.getAttribute('data-walk')]; if (!st || !fn || st.dataset.ready) return;
    st.dataset.ready = '1'; const li = Array.from(f.querySelectorAll('.walk-steps > li')); let at = -1;
    const show = fn(st); f.classList.add('live');
    const go = (i) => { if (i === at) return; at = i; li.forEach((x, k) => x.classList.toggle('on', k === i)); show(i); };
    // the step being read is the last one whose top has come up to a little below the figure
    const look = () => {
      if (!f.offsetParent) return;
      const line = st.getBoundingClientRect().bottom + Math.min(150, (window.innerHeight - st.getBoundingClientRect().bottom) * 0.45); let k = 0;
      li.forEach((x, i) => { if (x.getBoundingClientRect().top <= line) k = i; }); go(k);
    };
    li.forEach((x) => x.querySelector('h5').addEventListener('click', () => { const y = x.getBoundingClientRect().top - st.getBoundingClientRect().bottom - 18; window.scrollBy({ top: y, behavior: 'smooth' }); }));
    go(0); walking.push(look); look();
  }
  let due = 0; const lookAll = () => { if (due) return; due = requestAnimationFrame(() => { due = 0; walking.forEach((x) => x()); }); };
  window.addEventListener('scroll', lookAll, { passive: true }); window.addEventListener('resize', lookAll);

  /* The reading of a result waits until the reader has tried it: guess, act, then read. */
  function hold(f, st) {
    const text = f.querySelector('.demo-text[data-hold]'); if (!text) return;
    const all = text.getAttribute('data-hold') === 'done';
    const gate = h('p', { class: 'demo-gate' }, all ? '全部抽完以后，解读会出现在这里。' : '动过手以后，解读会出现在这里。');
    const open = () => { text.hidden = false; gate.remove(); };
    gate.append(h('button', { type: 'button', text: '现在就看', on: { click: open } }));
    text.hidden = true; text.before(gate);
    if (all) { st.addEventListener('demo-done', open); return; }
    st.addEventListener('input', open); st.addEventListener('click', (e) => { if (e.target.closest('button')) open(); });
  }

  window.TutorialDemos = {
    mount(sec) {
      if (!sec) return;
      sec.querySelectorAll('.walk[data-walk]').forEach((f) => { try { mountWalk(f); } catch (e) { f.classList.remove('live'); if (window.console) console.error('[walk] ' + f.getAttribute('data-walk'), e); } });
      sec.querySelectorAll('.demo[data-demo]').forEach((f) => {
        const st = f.querySelector('.demo-stage'); const fn = DEMOS[f.getAttribute('data-demo')];
        if (!st || !fn || st.dataset.ready) return;
        st.dataset.ready = '1';
        try { fn(st); hold(f, st); } catch (e) { st.textContent = ''; if (window.console) console.error('[demo] ' + f.getAttribute('data-demo'), e); }
      });
      fresh.splice(0).forEach((seen) => { try { seen(); } catch (e) { if (window.console) console.error('[drawing]', e); } });
    }
  };
  document.addEventListener('scroll', tipOff, { passive: true });
  const on = document.querySelector('.chapter.on'); if (on) window.TutorialDemos.mount(on);
})();
