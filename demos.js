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
  function canvas(draw) {
    const box = h('div', { class: 'cv' });
    let w = 0;
    box.redraw = () => { if (!w) return; box.textContent = ''; draw(box, w); };
    const seen = () => { const n = Math.floor(box.clientWidth); if (n && n !== w) { w = n; box.redraw(); } };
    if (window.ResizeObserver) new ResizeObserver(seen).observe(box); else window.addEventListener('resize', seen);
    requestAnimationFrame(seen);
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
      sec.querySelectorAll('.demo[data-demo]').forEach((f) => {
        const st = f.querySelector('.demo-stage'); const fn = DEMOS[f.getAttribute('data-demo')];
        if (!st || !fn || st.dataset.ready) return;
        st.dataset.ready = '1';
        try { fn(st); hold(f, st); } catch (e) { st.textContent = ''; if (window.console) console.error('[demo] ' + f.getAttribute('data-demo'), e); }
      });
    }
  };
  document.addEventListener('scroll', tipOff, { passive: true });
  const on = document.querySelector('.chapter.on'); if (on) window.TutorialDemos.mount(on);
})();
