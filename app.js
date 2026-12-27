/* Reading behaviour of the tutorial: routing, progress, questions, close reading, citations, library. */
(function () {
  'use strict';
  var KEY = 'llm-mi-tutorial-v2';   // v2: the order of the options changed, so answers saved by v1 no longer fit
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var state = { q: {}, ck: {}, w: {}, at: 'start', b: null };   // b: the block being read, as [number, share already read]
  function load(from) {
    var saved = from && from.q ? from : null;
    if (!saved) { try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; } }
    if (saved && saved.q) { state.q = saved.q; state.ck = saved.ck || {}; state.w = saved.w || {}; state.at = saved.at || 'start'; state.b = saved.b || null; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } }
  function safely(name, fn) { try { fn(); } catch (e) { if (window.console) console.error('[tutorial] ' + name, e); } }

  /* The one map of training that stands on top of every chapter. Written once: build.mjs runs it for the page without scripts, app.js for the clicks. */
var TMAP = (function () {
  var FLOW = ['data', 'tok', 'arch', 'pre', 'base', 'sft', 'pref', 'rl', 'chat', 'use'];
  var BREAK = { base: '底座|模型', chat: '对话、|推理|模型', use: '推理与|使用' };
  var MARK = { base: 1, chat: 1 };
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function lines(id, t) { var c = Array.from(t); return (BREAK[id] ? BREAK[id].split('|') : c.length > 3 ? [c.slice(0, Math.ceil(c.length / 2)).join(''), c.slice(Math.ceil(c.length / 2)).join('')] : [t]).map(esc).join('<br>'); }
  var mod = function (id) { return id.split('.')[0]; };
  function find(map, id) {
    var hit = null;
    map.nodes.forEach(function (n) { if (n.id === id) hit = n; (n.kids || []).forEach(function (k) { if (k.id === id) hit = k; }); });
    (map.products || []).forEach(function (p) { if (p.id === id) hit = p; });
    return hit;
  }
  // where a module's small parts unfold: over the map, under the first row of a narrow screen, or under the map
  var zone = function (id) { return id === 'eval' || id === 'look' ? 'T' : FLOW.indexOf(id) >= 0 && FLOW.indexOf(id) < 5 ? 'A' : 'B'; };
  /* o: at = parts this chapter is about; open = modules unfolded now; pick = the part or module being read; plain = no chapter, nothing faded */
  function html(map, o) {
    var at = o.at || []; var on = {}; at.forEach(function (a) { on[mod(a)] = 1; });
    var open = o.open || Object.keys(on); var few = open.length > 2;
    function box(id, cls, inner) {
      var n = find(map, id); if (!n) return '';
      var state = (on[id] ? ' on' : '') + (open.indexOf(id) >= 0 ? ' open' : '') + (o.pick === id ? ' pick' : '');
      return '<button type="button" class="tm-n n-' + id + cls + state + '" data-n="' + id + '"' + (MARK[id] ? '' : ' aria-expanded="' + (open.indexOf(id) >= 0) + '"') + (on[id] ? ' aria-label="' + esc(n.title) + '，本课在这里"' : ' aria-label="' + esc(n.title) + '"') + '><span>' + inner(n) + '</span></button>';
    }
    var flow = FLOW.map(function (id, i) { return box(id, (MARK[id] ? ' prod' : '') + (i < 5 ? ' rA' : ' rB'), function (n) { return lines(id, n.title); }); }).join('');
    var side = ['eval', 'look', 'sys'].map(function (id) { return box(id, '', function (n) { return esc(n.title) + (id === 'sys' ? '<small>托着预训练到强化学习</small>' : ''); }); }).join('');
    var stems = '';
    var panels = ['T', 'A', 'B'].map(function (z) {
      var ms = open.filter(function (id) { return zone(id) === z && find(map, id); }); if (!ms.length) return '';
      var rows = ms.map(function (id) {
        var n = find(map, id);
        var kids = (n.kids || []).filter(function (k) { return !few || at.indexOf(k.id) >= 0 || k.id === o.pick; });
        if (few && !kids.length) return '';      // the module as a whole, with others beside it: its colour says enough
        stems += '<i class="tm-stem s-' + id + ' z' + z + '" aria-hidden="true"></i>';
        return '<div class="tm-row"><b>' + esc(n.title) + '</b><div>' + kids.map(function (k) {
          return '<button type="button" class="tm-k' + (at.indexOf(k.id) >= 0 ? ' on' : '') + (o.pick === k.id ? ' pick' : '') + '" data-k="' + k.id + '" aria-pressed="' + (o.pick === k.id) + '">' + esc(k.title) + '</button>';
        }).join('') + '</div></div>';
      }).join('');
      return rows && '<div class="tm-p p' + z + (few ? ' few' : '') + '">' + rows + '</div>';
    }).join('');
    return '<div class="tm-g' + (at.length ? '' : ' plain') + (/tm-p pA/.test(panels) && /tm-p pB/.test(panels) ? ' split' : '') + '" role="group" aria-label="大模型训练全流程图">' + '<i class="tm-back" aria-hidden="true"><span>量完，回头改</span></i><i class="tm-rail" aria-hidden="true"></i><i class="tm-turn" aria-hidden="true"></i>' + stems + side + flow + panels + '</div>';
  }
  /* the line under the map; no: chapter id -> its number, for the chapters that exist; here: the chapter being read */
  function say(map, id, no, here, text) {
    var n = id && find(map, id); if (!n) return '点一块，看它做什么。';
    var go = n.ch === here ? '<span class="tm-here">就在这一课</span>' : n.ch && no[n.ch] ? '<a href="#' + n.ch + '">去' + no[n.ch].replace(/ /g, '&nbsp;') + '</a>' : '';
    return '<b>' + esc(n.title) + '</b>' + esc(text || n.one || '') + go;
  }
  var strip = function (map, at) {
    var n = at.map(mod).filter(function (x, i, a) { return a.indexOf(x) === i; }).length;
    return '<span class="strip-in' + (n > 3 ? ' many' : '') + '">' + FLOW.concat(['eval', 'look', 'sys']).filter(function (id) { return !MARK[id]; }).map(function (id) { var n = find(map, id); return n ? '<span class="' + (at.some(function (a) { return mod(a) === id; }) ? 'on ' : '') + 'p-' + id + '">' + esc(n.title) + '</span>' : ''; }).join('') + '<em>本课用在 ' + n + ' 处</em></span>';
  };
  return { html: html, say: say, strip: strip, find: find, mod: mod, esc: esc };
})();


  /* ---- routing ---- */
  var chapters = $$('.chapter');
  var ids = chapters.map(function (c) { return c.id; });
  var active = '';
  function chapterOf(hash) {
    var id = (hash || '').replace(/^#/, '');
    if (!id) return { ch: 'start', el: null };
    if (ids.indexOf(id) >= 0) return { ch: id, el: null };
    var el = document.getElementById(id);
    var sec = el && el.closest('.chapter');
    if (sec) return { ch: sec.id, el: el };
    return { ch: ids.indexOf(id.split('-')[0]) >= 0 ? id.split('-')[0] : 'start', el: null };
  }
  function show(hash, keep) {
    var r = chapterOf(hash);
    if (r.ch !== active) {
      active = r.ch;
      chapters.forEach(function (c) { c.classList.toggle('on', c.id === active); });
      var sec = document.getElementById(active);
      $('#where').textContent = active === 'start' ? '' : sec.getAttribute('data-title');
      $$('#toc a').forEach(function (a) { if (a.getAttribute('data-ch') === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      outline(); wideTables(); stripFor(sec);
      var more = $('.toc-x'); if (more && sec.hasAttribute('data-extra')) more.open = true;
      if (active === 'start') resume();
      else if (state.at !== active) { state.at = active; state.b = null; save(); }
      if (window.TutorialDemos) window.TutorialDemos.mount(sec);
      if (!keep && !r.el) window.scrollTo(0, 0);
    } else if (!keep && !r.el) window.scrollTo(0, 0);
    if (r.el) { unfold(r.el); follow(); r.el.scrollIntoView(); requestAnimationFrame(function () { follow(); r.el.scrollIntoView(); }); }
    progress();
  }
  // opens every fold around an element, from the outside in
  function unfold(x) { for (var d = x.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; }
  /* Where the reader is. A home-screen app and a tab put aside are often loaded again from the start,
     so the place is kept as a block of the text, which also survives turning the screen. */
  var goTo = null; function top0() { return document.documentElement.classList.contains('strip') ? 96 : 64; }
  // an optional chapter folds its sections; its blocks are counted as if it did not, so that a place saved earlier still fits
  function blocks() {
    var out = []; var take = function (x) { if (!x.classList.contains('en')) out.push(x); };
    $$('.body > *', document.getElementById(active)).forEach(function (x) { if (x.matches('details.sec')) { out.push(x.firstElementChild); Array.prototype.forEach.call(x.lastElementChild.children, take); } else take(x); });
    return out;
  }
  function keepPlace() {
    if (active === 'start') return; var T = top0();
    blocks().some(function (x, i) {
      var r = x.getBoundingClientRect(), n = x.nextElementSibling;
      var end = r.height && n && n.classList.contains('en') ? n.getBoundingClientRect().bottom : r.bottom;
      if (!r.height || end <= T || (x.tagName !== 'SUMMARY' && x.closest('details.sec:not([open])'))) return false;      // some browsers give a size to what a closed fold hides
      state.b = i || r.top < T ? [i, +Math.max(0, (T - r.top) / r.height).toFixed(4)] : null;
      return true;
    });
    save();
  }
  function toPlace(b) {
    var x = b && blocks()[b[0]];
    if (!x) return;
    var sec = x.closest('details.sec'); if (sec && x.tagName !== 'SUMMARY') sec.open = true;
    follow(); var r = x.getBoundingClientRect();
    window.scrollTo(0, window.scrollY + r.top + r.height * b[1] - 96); follow();      // past the map, so the strip is there
  }
  // After a reload the browser also jumps to #chN by itself, some engines well after 'load'. The place wins, until the reader touches the page.
  function backTo(b) {
    var touched = false;
    ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function (n) { window.addEventListener(n, function () { touched = true; }, { once: true, passive: true }); });
    function later() { [0, 60, 200].forEach(function (ms) { setTimeout(function () { if (!touched) toPlace(b); }, ms); }); }
    toPlace(b);
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later);
  }
  function resume() {
    var a = $('#resume'); var sec = ids.indexOf(state.at) > 0 && document.getElementById(state.at);
    if (!a || !sec) return;
    a.href = '#' + state.at; a.textContent = '接着上次：' + sec.getAttribute('data-title'); a.hidden = false;
  }
  // a table wider than its place says that it can be swiped
  function wideTables() {
    var sec = document.getElementById(active);
    if (sec) sec.querySelectorAll('.tablewrap').forEach(function (t) { if (t.clientWidth) t.classList.toggle('over', t.scrollWidth > t.clientWidth + 2); });
  }
  function outline() {
    var box = $('#outline');
    var hs = (window.TUTORIAL_HEADS || {})[active] || [];
    box.innerHTML = '';
    if (hs.length < 3) return;
    hs.forEach(function (h) { var a = document.createElement('a'); a.href = '#' + h.id; a.textContent = h.t; box.appendChild(a); });
  }
  function progress() {
    var sec = document.getElementById(active);
    if (!sec) return;
    follow();
    var r = sec.getBoundingClientRect();
    var span = Math.max(1, r.height - window.innerHeight);
    $('#bar').style.transform = 'scaleX(' + Math.min(1, Math.max(0, -r.top / span)).toFixed(4) + ')';
    var hs = (window.TUTORIAL_HEADS || {})[active] || [];
    var cur = '';
    hs.forEach(function (h) { var e = document.getElementById(h.id); if (e && e.getBoundingClientRect().top < 160) cur = h.id; });
    $$('#outline a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + cur); });
  }

  /* ---- the map of training: on top of the chapter, as a thin strip while reading, and as a sheet over the page ---- */
  var M = window.TUTORIAL_MAP; var strip; var sheet; var mapNow = null;
  function drive(box) {      // box: .tmap, whose picture is drawn again after every tap
    var id = box.getAttribute('data-map'); var at = M.at[id] || []; var plain = !at.length;
    var first = plain ? (id === 'start' ? ['pre'] : []) : at.map(TMAP.mod).filter(function (x, i, a) { return a.indexOf(x) === i; });
    var open = first; var pick = '';
    function draw(focus) {
      $('.tm-draw', box).innerHTML = TMAP.html(M.map, { at: at, open: open, pick: pick });
      if (focus) { var b = $('[data-n="' + focus + '"],[data-k="' + focus + '"]', box); if (b) b.focus({ preventScroll: true }); }
    }
    function tell(text) { $('.tm-say', box).innerHTML = TMAP.say(M.map, pick, M.no, id, text); }
    function uses(b) { $$('[data-u]', box).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !box.contains(b)) return;
      var n = b.getAttribute('data-n'); var k = b.getAttribute('data-k'); var u = b.getAttribute('data-u');
      if (n) {
        if (pick === n) { pick = ''; open = first; }                       // the same module again: back to how the map was
        else { pick = n; if ((TMAP.find(M.map, n).kids || []).length) open = [n]; }
        uses(); draw(n); tell();
      } else if (k) { pick = pick === k ? '' : k; uses(); draw(k); tell(); }
      else if (u) { var same = b.getAttribute('aria-pressed') === 'true'; pick = same ? '' : u; open = same ? first : [TMAP.mod(u)]; uses(same ? null : b); draw(); tell(same ? '' : b.nextElementSibling.textContent); }
    });
    return box;
  }
  function maps() {
    if (!M) return;
    $$('.tmap').forEach(drive);
    strip = el('button', 'strip-b'); strip.type = 'button'; strip.hidden = true; strip.setAttribute('aria-haspopup', 'dialog');
    $('.top').appendChild(strip); strip.addEventListener('click', function () { openMap(); });
    $$('.sec-all .btn').forEach(function (b) { b.addEventListener('click', function () {
      var all = $$('details.sec', b.closest('.chapter')); var on = all.some(function (d) { return !d.open; });
      all.forEach(function (d) { d.open = on; }); b.textContent = on ? '全部收起' : '全部展开';
    }); });
  }
  function stripFor(sec) {
    mapNow = sec && $('.tmap', sec); if (!strip) return;
    var at = M.at[active] || []; strip.innerHTML = TMAP.strip(M.map, at);
    strip.setAttribute('aria-label', '打开训练全流程图。本课在：' + (at.map(function (a) { return TMAP.find(M.map, TMAP.mod(a)).title; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join('、') || '全流程'));
    follow();
  }
  // the strip comes when the map has gone under the top bar, and moves what sticks below the bar (--top) down with it
  function follow() {
    if (!strip) return;
    var on = !!mapNow && active !== 'start' && mapNow.getBoundingClientRect().bottom < 60;
    if (strip.hidden === on) { strip.hidden = !on; document.documentElement.classList.toggle('strip', on); }
  }
  function openMap() {
    if (sheet) return;
    sheet = document.createElement('dialog'); sheet.className = 'sheet'; sheet.setAttribute('aria-label', '大模型训练全流程');
    sheet.innerHTML = '<div class="sheet-in"><div class="sheet-h"><b>大模型训练全流程</b><button type="button" class="btn">关闭</button></div><div class="tmap" data-map="' + active + '"><div class="tm-draw"></div><p class="tm-say" aria-live="polite">点一块，看它做什么。</p></div></div>';
    var at = M.at[active] || []; $('.tm-draw', sheet).innerHTML = TMAP.html(M.map, { at: at });
    drive($('.tmap', sheet)); document.body.appendChild(sheet); document.documentElement.classList.add('sheeted');
    function shut() { if (!sheet) return; var s = sheet; sheet = null; if (s.close && s.open) s.close(); s.remove(); document.documentElement.classList.remove('sheeted'); if (strip && !strip.hidden) strip.focus({ preventScroll: true }); }
    sheet.addEventListener('close', shut);
    sheet.addEventListener('click', function (e) { if (e.target === sheet || e.target.closest('.sheet-h button') || e.target.closest('a')) shut(); });
    if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', '');
  }

  /* ---- contents panel ---- */
  function toc(open) {
    $('#toc').classList.toggle('open', open);
    var b = $('#tocbtn'); b.setAttribute('aria-expanded', open ? 'true' : 'false'); b.textContent = open ? '收起' : '目录';
  }

  /* ---- questions ---- */
  function finish(q, picks) {
    q.classList.add('done');
    $$('.opt', q).forEach(function (o, i) { var on = picks.indexOf(i) >= 0; o.classList.toggle('picked', on); o.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    if (!$('.again', q)) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn again'; b.textContent = '重做这题';
      b.addEventListener('click', function () { reset(q); });
      q.appendChild(b);
    }
    var chk = $('.q-check', q); if (chk) chk.hidden = true;
  }
  function reset(q) {
    delete state.q[q.getAttribute('data-q')]; save();
    q.classList.remove('done');
    $$('.opt', q).forEach(function (o) { o.classList.remove('picked'); o.setAttribute('aria-pressed', 'false'); });
    var a = $('.again', q); if (a) a.remove();
    var chk = $('.q-check', q); if (chk) chk.hidden = false;
    scores();
  }
  function correct(q, picks) {
    return $$('.opt', q).every(function (o, i) { return (o.getAttribute('data-ok') === '1') === (picks.indexOf(i) >= 0); });
  }
  function questions() {
    $$('.q').forEach(function (q) {
      var id = q.getAttribute('data-q'); var multi = q.hasAttribute('data-multi');
      if (state.q[id]) finish(q, state.q[id].p);
      $$('.opt', q).forEach(function (o, i) {
        o.addEventListener('click', function () {
          if (q.classList.contains('done')) return;
          if (multi) { o.setAttribute('aria-pressed', o.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); return; }
          state.q[id] = { p: [i], ok: correct(q, [i]) }; save(); finish(q, [i]); scores();
        });
      });
      var c = $('.q-check', q);
      if (c) c.addEventListener('click', function () {
        var p = []; $$('.opt', q).forEach(function (o, i) { if (o.getAttribute('aria-pressed') === 'true') p.push(i); });
        if (!p.length) return;
        state.q[id] = { p: p, ok: correct(q, p) }; save(); finish(q, p); scores();
      });
    });
  }
  function scores() {
    chapters.forEach(function (c) {
      var qs = $$('.q[data-kind="quiz"]', c); var n = qs.length; var el = $('[data-score="' + c.id + '"]');
      if (!el || !n) return;
      var tried = 0; var ok = 0;
      qs.forEach(function (q) { var s = state.q[q.getAttribute('data-q')]; if (s) { tried += 1; if (s.ok) ok += 1; } });
      el.textContent = tried ? '自测 ' + ok + '/' + n : '';
    });
  }

  /* ---- close reading ---- */
  function readings() {
    $$('.reading').forEach(function (r) {
      function pick(n) {
        $$('.s', r).forEach(function (s) { var on = s.getAttribute('data-s') === n && !s.classList.contains('on'); s.classList.toggle('on', on); s.setAttribute('aria-expanded', on ? 'true' : 'false'); });
        var cur = $('.s.on', r); var k = cur ? cur.getAttribute('data-s') : '';
        $$('.r-notes li', r).forEach(function (li) { li.classList.toggle('on', li.getAttribute('data-n') === k); });
      }
      $$('.s', r).forEach(function (s) {
        s.addEventListener('click', function () { pick(s.getAttribute('data-s')); });
        s.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(s.getAttribute('data-s')); } });
      });
      // a long passage starts folded: about sixty words, then a button for the rest
      var seen = 0; var far = 0; var all = $$('.s', r);
      all.forEach(function (s) { if (seen >= 60) { s.classList.add('far'); far += 1; } seen += s.textContent.split(/\s+/).length; });
      if (far && seen > 90) {
        $$('.r-body blockquote p', r).forEach(function (p) { if (!$('.s:not(.far)', p)) p.classList.add('far'); });
        var m = document.createElement('button'); m.type = 'button'; m.className = 'btn r-more'; m.textContent = '展开这段原文，还有 ' + far + ' 句';
        m.addEventListener('click', function () { r.classList.remove('folded'); });
        r.classList.add('folded'); $('.r-tools', r).insertBefore(m, $('.r-tools', r).firstChild);
      }
      var b = $('.r-all', r);
      if (b) b.addEventListener('click', function () { r.classList.remove('folded'); var on = r.classList.toggle('all'); b.textContent = on ? '收起导读' : '显示全部导读'; });
    });
  }

  /* ---- citation and term popovers ---- */
  var pop; var popFor;
  function closePop() { if (pop) { pop.remove(); pop = null; popFor = null; } }
  function openPop(anchor, nodes) {
    closePop();
    pop = document.createElement('div'); pop.className = 'pop fade'; pop.setAttribute('role', 'note');
    nodes.forEach(function (n) { pop.appendChild(n); });
    document.body.appendChild(pop); popFor = anchor;
    var a = anchor.getClientRects()[0] || anchor.getBoundingClientRect();
    var w = pop.offsetWidth; var x = Math.min(Math.max(12, a.left), document.documentElement.clientWidth - w - 12);
    var below = a.bottom + pop.offsetHeight + 16 < window.innerHeight;
    pop.style.left = (x + window.scrollX) + 'px';
    pop.style.top = (window.scrollY + (below ? a.bottom + 8 : Math.max(60, a.top - pop.offsetHeight - 8))) + 'px';
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function popovers() {
    var timer;
    function citeNodes(a) {
      var li = document.getElementById(a.getAttribute('data-ref')); if (!li) return null;
      var out = [];
      out.push(el('p', 'l-t', $('.l-t', li).textContent));
      out.push(el('p', 'l-m', $('.l-m', li).textContent.replace(/ · 正文引用：.*$/, '')));
      var f = $('.l-f', li); if (f) out.push(el('p', 'l-f', f.textContent));
      return out;
    }
    document.addEventListener('mouseover', function (e) {
      var a = e.target.closest && e.target.closest('.cite'); clearTimeout(timer);
      if (a && a !== popFor) timer = setTimeout(function () { var n = citeNodes(a); if (n) openPop(a, n); }, 260);
      else if (!a && pop && !pop.contains(e.target) && popFor && popFor.classList.contains('cite')) timer = setTimeout(closePop, 220);
    });
    document.addEventListener('focusin', function (e) { var a = e.target.closest && e.target.closest('.cite'); if (a && a.matches(':focus-visible')) { var n = citeNodes(a); if (n) openPop(a, n); } });
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('.term');
      if (t) {
        if (popFor === t) { closePop(); return; }
        var d = $$('[data-term-def]').filter(function (x) { return x.getAttribute('data-term-def') === t.getAttribute('data-term'); })[0];
        if (d) openPop(t, [el('p', 'l-t', $('dt', d).firstChild.textContent + '　' + $('dt span', d).textContent), el('p', 'l-f', $('dd', d).textContent)]);
        return;
      }
      if (pop && !pop.contains(e.target)) closePop();
      var link = e.target.closest && e.target.closest('#toc a');
      if (link) toc(false);
      else if ($('#toc').classList.contains('open') && !e.target.closest('.top')) toc(false);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closePop(); toc(false); } });
  }

  /* ---- small things ---- */
  function copying() {
    $$('.copy').forEach(function (b) {
      b.addEventListener('click', function () {
        var code = $('code', b.closest('.code')).textContent;
        var ok = function () { b.textContent = '已复制'; setTimeout(function () { b.textContent = '复制'; }, 1600); };
        var fallback = function () { var r = document.createRange(); r.selectNodeContents($('code', b.closest('.code'))); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = '已选中，请手动复制'; };
        try { navigator.clipboard.writeText(code).then(ok, fallback); } catch (e) { fallback(); }
      });
    });
  }
  function checklists() {
    $$('[data-ck]').forEach(function (c) {
      var k = c.getAttribute('data-ck'); c.checked = !!state.ck[k];
      c.addEventListener('change', function () { state.ck[k] = c.checked; save(); });
    });
  }
  function writing() {
    $$('textarea[data-w]').forEach(function (t) {
      var k = t.getAttribute('data-w'); t.value = state.w[k] || '';
      t.addEventListener('input', function () { state.w[k] = t.value; save(); });
    });
  }
  function library() {
    var box = $('#libctl'); if (!box) return;
    var list = $('.lib'); var hold = document.createElement('template');
    (window.LIB_MORE || []).forEach(function (x) { hold.innerHTML = x[1]; list.insertBefore(hold.content.firstChild, list.children[x[0]] || null); });
    var items = $$('.lib li'); var group = 'all'; var year = 'all';
    box.innerHTML = '<label class="skip" for="libq">搜索文献</label><input type="search" id="libq" placeholder="按标题、作者、发现搜索，例如 steering 或 迎合"><div class="ctl"><div class="seg" id="libg"></div><div class="seg" id="liby"></div></div><p class="quiet" id="libn" aria-live="polite"></p>';
    var G = [['all', '全部'], ['used', '正文引用'], ['read', '有原文精读'], ['train', '训练'], ['mi', '可解释性'], ['behavior', '行为与审计'], ['hci', 'HCI'], ['human', '社会与情感'], ['method', '证据与方法'], ['edu', '学习设计']];
    var Y = [['all', '所有年份'], ['2026', '2026'], ['2025', '2025'], ['old', '更早']];
    function seg(host, list, cb) {
      list.forEach(function (g, i) { var b = el('button', '', g[1]); b.type = 'button'; b.setAttribute('aria-pressed', i ? 'false' : 'true'); b.addEventListener('click', function () { $$('button', host).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); cb(g[0]); run(); }); host.appendChild(b); });
    }
    function run() {
      var words = $('#libq').value.toLowerCase().split(/\s+/).filter(Boolean); var n = 0;
      items.forEach(function (li) {
        var y = li.getAttribute('data-y');
        var ok = (group === 'all' || (group === 'used' || group === 'read' ? li.hasAttribute('data-' + group) : (li.getAttribute('data-g') || '').split(' ').indexOf(group) >= 0))
          && (year === 'all' || y === year || (year === 'old' && +y < 2025))
          && words.every(function (w) { return li.textContent.toLowerCase().indexOf(w) >= 0; });
        li.hidden = !ok; if (ok) n += 1;
      });
      $('#libn').textContent = '共 ' + n + ' 篇';
    }
    seg($('#libg'), G, function (v) { group = v; }); seg($('#liby'), Y, function (v) { year = v; });
    $('#libq').addEventListener('input', run); run();
  }

  /* ---- notebook: questions and thoughts, kept on this device under a key of its own, so a new edition of the page never touches them ---- */
  var NOTES = 'llm-mi-notes-v1';
  function notebook() {
    var picked = null; var ctx = null; var editing = null; var gone = null; var clear; var from = null;
    function read() { try { var d = JSON.parse(localStorage.getItem(NOTES) || '{}'); return { notes: Array.isArray(d.notes) ? d.notes : [], draft: d.draft || null }; } catch (e) { return { notes: [], draft: null }; } }
    // reads again before every change, so two open windows do not wipe each other's notes
    function change(fn) { var d = read(); fn(d); try { localStorage.setItem(NOTES, JSON.stringify(d)); return true; } catch (e) { tip.textContent = '没有存下来：这个浏览器不让网页保存内容，或者空间满了。请先把文字复制走。'; return false; } }
    var btn = el('button', 'nb-btn', '笔记本'); btn.type = 'button'; btn.setAttribute('aria-haspopup', 'dialog');
    var box = el('aside', 'nbk'); box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '笔记本');
    var head = el('div', 'nb-head'); head.appendChild(el('span', '', '笔记本'));
    function button(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
    head.appendChild(button('关闭', '', function () { open(false); }));
    var body = el('div', 'nb-body'); var where = el('p', 'nb-where'); var quote = el('p', 'nb-q'); var drop = button('不带这段原文', 'nb-x', function () { ctx.quote = ''; form(); keep(); });
    var ta = el('textarea'); ta.setAttribute('aria-label', '写下疑问或想法'); ta.placeholder = '哪里没看懂？想问什么？先记在这里。';
    var row = el('div', 'nb-row'); var saveB = button('记下', 'btn solid', add); var cancel = button('取消修改', 'btn', function () { editing = null; ta.value = ''; ctx = here(); keep(); form(); }); row.appendChild(saveB); row.appendChild(cancel);
    var tip = el('p', 'nb-tip'); tip.setAttribute('role', 'status');
    var list = el('div', 'nb-list'); var out = el('div', 'nb-out');
    [where, quote, drop, ta, row, tip, list, out].forEach(function (x) { body.appendChild(x); });
    box.appendChild(head); box.appendChild(body); document.body.appendChild(btn); document.body.appendChild(box);

    function name(id) { var c = document.getElementById(id); if (!c) return ''; var p = $('.ch-part', c); var m = p && p.textContent.match(/第 \d+ 课|选修 \d+/); return (m ? m[0] + ' ' : '') + (c.getAttribute('data-title') || ''); }
    function here(node) {
      var hs = $$('h2', document.getElementById(active)); var h = null;
      hs.forEach(function (x) { if (node ? (x === node || x.contains(node) || (x.compareDocumentPosition(node) & 4)) : x.getBoundingClientRect().top < 160) h = x; });
      return { ch: active, id: h ? h.id : '', sec: h ? h.textContent.trim() : '', quote: '' };
    }
    function label() { var n = read().notes.filter(function (x) { return !x.ok; }).length; btn.classList.toggle('pick', !!picked); btn.textContent = picked ? '记下选中的内容' : (n ? '笔记本 ' + n : '笔记本'); }
    document.addEventListener('selectionchange', function () {
      var s = window.getSelection(); var t = s && s.rangeCount ? s.toString().replace(/\s+/g, ' ').trim() : ''; var sec = document.getElementById(active);
      clearTimeout(clear);
      if (t.length > 1 && sec.contains(s.anchorNode) && !(document.activeElement && document.activeElement.tagName === 'TEXTAREA')) { picked = here(s.getRangeAt(0).startContainer); picked.quote = t.length > 800 ? t.slice(0, 800) + '……' : t; label(); }
      else clear = setTimeout(function () { picked = null; label(); }, 700);      // on an iPad the tap on the button itself ends the selection first
    });
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function () { clearTimeout(clear); if (picked && !editing) ctx = picked; else if (!ctx || !ta.value.trim()) ctx = here(); picked = null; open(true); keep(); });
    function open(on) {
      box.hidden = !on; btn.hidden = on; label();
      if (on) { from = document.activeElement; form(); draw(); body.scrollTop = 0; tip.textContent = ''; if (ctx.quote || ta.value) ta.focus({ preventScroll: true }); } else if (from && from.focus) btn.focus();
    }
    function form() {
      where.textContent = name(ctx.ch) + (ctx.sec ? ' · ' + ctx.sec : ''); quote.textContent = ctx.quote; quote.hidden = drop.hidden = !ctx.quote;
      saveB.textContent = editing ? '存好修改' : '记下'; cancel.hidden = !editing;
    }
    function keep() { change(function (d) { d.draft = ta.value.trim() || editing ? { t: ta.value, ctx: ctx, editing: editing } : null; }); }
    ta.addEventListener('input', keep);
    function add() {
      var t = ta.value.trim(); if (!t && !ctx.quote) { ta.focus(); return; }
      var ok = change(function (d) {
        var old = editing && d.notes.filter(function (n) { return n.k === editing; })[0];
        if (old) { old.t = t; old.quote = ctx.quote; } else d.notes.push({ k: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), t: t, ch: ctx.ch, id: ctx.id, sec: ctx.sec, quote: ctx.quote });
        d.draft = null;
      });
      if (!ok) return;
      editing = null; ta.value = ''; ctx = here(); form(); draw(); tip.textContent = '已经记下。';
    }
    function sorted(notes) { return notes.slice().sort(function (a, b) { return ids.indexOf(a.ch) - ids.indexOf(b.ch) || a.at - b.at; }); }
    function when(t) { var d = new Date(t); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); }
    function draw() {
      var notes = sorted(read().notes); var last = ''; list.textContent = '';
      if (gone) { var u = el('p', 'nb-tip', '已删除一条。'); u.appendChild(button('撤销', 'nb-x', function () { var g = gone; gone = null; change(function (d) { d.notes.push(g); }); draw(); label(); })); list.appendChild(u); }
      if (!notes.length) list.appendChild(el('p', 'nb-tip', '还没有笔记。读的时候选中一段文字，右下角的按钮就会变成“记下选中的内容”。不选文字也可以直接写，会记下你正在读的小节。'));
      notes.forEach(function (n) {
        if (n.ch !== last) { list.appendChild(el('h5', '', name(n.ch) || '其他')); last = n.ch; }
        var it = el('div', 'nb-item' + (n.ok ? ' ok' : ''));
        it.appendChild(el('p', 'nb-where', (n.sec ? n.sec + ' · ' : '') + when(n.at) + (n.ok ? ' · 已解决' : '')));
        if (n.quote) it.appendChild(el('p', 'nb-q', n.quote));
        if (n.t) it.appendChild(el('p', 'nb-t', n.t));
        var r = el('div', 'nb-row');
        r.appendChild(button('回到原文', '', function () { jump(n); }));
        r.appendChild(button('修改', '', function () { editing = n.k; ctx = { ch: n.ch, id: n.id, sec: n.sec, quote: n.quote }; ta.value = n.t; form(); keep(); body.scrollTop = 0; ta.focus(); }));
        r.appendChild(button(n.ok ? '重新打开' : '已解决', '', function () { change(function (d) { d.notes.forEach(function (x) { if (x.k === n.k) x.ok = !x.ok; }); }); draw(); label(); }));
        r.appendChild(button('删除', '', function () { change(function (d) { d.notes = d.notes.filter(function (x) { return x.k !== n.k; }); }); gone = n; if (editing === n.k) { editing = null; ta.value = ''; form(); } draw(); label(); }));
        it.appendChild(r); list.appendChild(it);
      });
      exporter(notes);
    }
    function flat(s) { return s.replace(/\s+/g, ''); }
    function jump(n) {
      open(false); if (location.hash !== '#' + n.ch) { location.hash = '#' + n.ch; } show('#' + n.ch);
      setTimeout(function () {
        var sec = document.getElementById(n.ch); var hit = null; if (!sec) return;
        var want = flat(n.quote || '').replace(/……$/, '').slice(0, 40);
        if (want) $$('.body p, .body li, .body td, .body h2, .body h3, .body h4, .body blockquote, .body pre, .body dd, .body figcaption, .body summary', sec).forEach(function (x) { if (flat(x.textContent).indexOf(want) >= 0) hit = x; });
        if (!hit && want) $$('.body p, .body li, .body h2, .body h3, .body h4', sec).some(function (x) { var t = flat(x.textContent); if (t.length > 11 && want.indexOf(t.slice(0, 40)) === 0) { hit = x; return true; } return false; });
        if (!hit && n.sec) hit = $$('h2', sec).filter(function (x) { return x.textContent.trim() === n.sec; })[0];      // by its words: numbers can shift in a new edition
        if (!hit) return;
        unfold(hit); if (!hit.getClientRects().length) { hit = hit.closest('details'); if (!hit) return; }
        var fold = hit.closest('.reading.folded'); if (fold) fold.classList.remove('folded');
        hit.scrollIntoView({ block: 'center' }); hit.classList.remove('nb-flash'); void hit.offsetWidth; hit.classList.add('nb-flash');
        setTimeout(function () { hit.classList.remove('nb-flash'); }, 2600);
      }, 80);
    }
    /* taking the notes out */
    var all = false; var mine = false;
    function answers() {
      return $$('textarea[data-w]').filter(function (t) { return (state.w[t.getAttribute('data-w')] || '').trim(); }).map(function (t) {
        var s = t.closest('section'); return '### ' + name(t.closest('.chapter').id) + '：' + $('h4', s).textContent.trim() + '\n\n我的回答：' + state.w[t.getAttribute('data-w')].trim() + '\n';
      }).concat(Object.keys(state.w).filter(function (k) { return (state.w[k] || '').trim() && !$('textarea[data-w="' + k + '"]'); }).map(function (k) {      // answers to questions that this edition no longer has
        return '### ' + (name(k.split('-')[0]) || '其他') + '：旧版里的一道题，这一版已经拿掉\n\n我的回答：' + state.w[k].trim() + '\n';
      }));
    }
    function text(notes) {
      var use = notes.filter(function (n) { return all || !n.ok; }); var s = '# 读《LLM 训练与可解释性》时的笔记\n\n下面是我离线阅读这份教程（https://cbzheng.github.io/llm-tutorial/）时记下的疑问和想法，每条都带着所在的章节和原文。请逐条回答：先用简单的话解释，再举一个例子；如果教程的说法不准确，请直接指出。\n'; var last = '';
      use.forEach(function (n, i) { if (n.ch !== last) { s += '\n## ' + (name(n.ch) || '其他') + '\n'; last = n.ch; } s += '\n### ' + (i + 1) + '. ' + (n.sec || '本课') + '\n\n' + (n.quote ? '> ' + n.quote + '\n\n' : '') + (n.t || '（只摘了原文，请解释这一段。）') + '\n'; });
      var a = mine ? answers() : []; if (a.length) s += '\n# 我对思考题的回答，请点评\n\n' + a.join('\n');
      return s;
    }
    function exporter(notes) {
      out.textContent = ''; var hasA = answers().length; if (!notes.length && !hasA) { note(); return; }
      var r = el('div', 'nb-row');
      r.appendChild(button('复制全部，拿去问 Claude', 'btn solid', function () {
        var s = text(notes); var done = function () { say.textContent = '已经复制。联网后粘贴给 Claude 就行。'; };
        var plan = function () { var t = document.createElement('textarea'); t.value = s; t.style.position = 'fixed'; t.style.top = '0'; t.style.opacity = '0'; box.appendChild(t); t.select(); t.setSelectionRange(0, s.length); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* not allowed */ } t.remove(); if (ok) done(); else say.textContent = '没有复制成功，请改用旁边的按钮。'; };
        try { navigator.clipboard.writeText(s).then(done, plan); } catch (e) { plan(); }
      }));
      r.appendChild(button('存成文件', 'btn', function () {
        var s = text(notes); var file = null; var fn = 'LLM教程笔记.md';
        try { file = new File([s], fn, { type: 'text/markdown' }); } catch (e) { /* old browser */ }
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(function () { /* closed by the reader */ }); return; }
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/markdown' })); a.download = fn; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      }));
      out.appendChild(r); var say = el('p', 'nb-tip'); say.setAttribute('role', 'status'); out.appendChild(say);
      function tick(t, on, fn) { var l = el('label'); var c = el('input'); c.type = 'checkbox'; c.checked = on; c.addEventListener('change', function () { fn(c.checked); }); l.appendChild(c); l.appendChild(el('span', '', t)); out.appendChild(l); }
      if (notes.some(function (n) { return n.ok; })) tick('也带上已解决的', all, function (v) { all = v; });
      if (hasA) tick('也带上我写的思考题答案（' + hasA + ' 道）', mine, function (v) { mine = v; });
      note();
    }
    function note() { out.appendChild(el('p', 'nb-tip', '笔记只存在这台设备的这个浏览器里，没有上传，断网也能写。更新教程不会动到它，清除网站数据会把它一起删掉。Safari 里的和主屏幕图标里的各存各的。重要的笔记，联网后请复制或存成文件。')); }
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !box.hidden) open(false); });
    window.addEventListener('storage', function (e) { if (e.key === NOTES) { label(); if (!box.hidden) draw(); } });
    var d = read().draft; if (d && d.ctx) { ta.value = d.t || ''; ctx = d.ctx; editing = d.editing || null; }
    label();
  }

  function start(data) {
    load(data && data.tutorial);
    safely('maps', maps); safely('questions', questions); safely('scores', scores); safely('readings', readings); safely('popovers', popovers);
    safely('copy', copying); safely('checklists', checklists); safely('writing', writing); safely('library', library); safely('notebook', notebook);
    $('#tocbtn').addEventListener('click', function () { toc(!$('#toc').classList.contains('open')); });
    window.addEventListener('hashchange', function () { closePop(); var b = goTo; goTo = null; show(location.hash); if (b) backTo(b); });
    var tick = false; var rest;
    window.addEventListener('scroll', function () {
      clearTimeout(rest); rest = setTimeout(keepPlace, 400);
      if (tick) return; tick = true; requestAnimationFrame(function () { tick = false; progress(); });
    }, { passive: true });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') keepPlace(); });
    window.addEventListener('pagehide', keepPlace);
    window.addEventListener('resize', function () { closePop(); progress(); wideTables(); });
    // what was inside a fold had no width until now: tables, and the figures that follow the text (demos.js listens to resize)
    document.addEventListener('toggle', function (e) { wideTables(); if (e.target.open) window.dispatchEvent(new Event('resize')); }, true);
    // a link to the place the address already names opens its fold again
    document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href^="#"]'); if (a && a.getAttribute('href') === location.hash && location.hash.length > 1) { e.preventDefault(); show(location.hash); } });
    if ($('#resume')) $('#resume').addEventListener('click', function () { goTo = state.b; });
    var was = state.b; var again = location.hash === '#' + state.at;   // the tab was loaded again in the middle of a chapter
    show(location.hash);
    if (again) backTo(was);
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) { try { window.claude.hot.snapshot(function () { return { tutorial: state }; }); } catch (e) { /* host without hot reload */ } }
  }
  window.TutorialUI = { el: el, $: $, $$: $$, state: state, save: save };
  document.addEventListener('DOMContentLoaded', function () {
    var hot = window.claude && window.claude.hot;
    if (hot && typeof hot.ready === 'function') hot.ready(start); else start((hot && hot.data) || {});
  });
})();
