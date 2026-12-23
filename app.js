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
      outline(); wideTables();
      if (active === 'start') resume();
      else if (state.at !== active) { state.at = active; state.b = null; save(); }
      if (window.TutorialDemos) window.TutorialDemos.mount(sec);
      if (!keep && !r.el) window.scrollTo(0, 0);
    } else if (!keep && !r.el) window.scrollTo(0, 0);
    if (r.el) { var d = r.el.closest('details'); if (d) d.open = true; requestAnimationFrame(function () { r.el.scrollIntoView(); }); }
    progress();
  }
  /* Where the reader is. A home-screen app and a tab put aside are often loaded again from the start,
     so the place is kept as a block of the text, which also survives turning the screen. */
  var TOP = 64; var goTo = null;
  function blocks() { return $$('.body > *', document.getElementById(active)); }
  function keepPlace() {
    if (active === 'start') return;
    blocks().some(function (x, i) {
      var r = x.getBoundingClientRect();
      if (!r.height || r.bottom <= TOP) return false;
      state.b = i || r.top < TOP ? [i, +Math.max(0, (TOP - r.top) / r.height).toFixed(4)] : null;
      return true;
    });
    save();
  }
  function toPlace(b) {
    var x = b && blocks()[b[0]];
    if (!x) return;
    var r = x.getBoundingClientRect();
    window.scrollTo(0, window.scrollY + r.top + r.height * b[1] - TOP);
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
    var r = sec.getBoundingClientRect();
    var span = Math.max(1, r.height - window.innerHeight);
    $('#bar').style.transform = 'scaleX(' + Math.min(1, Math.max(0, -r.top / span)).toFixed(4) + ')';
    var hs = (window.TUTORIAL_HEADS || {})[active] || [];
    var cur = '';
    hs.forEach(function (h) { var e = document.getElementById(h.id); if (e && e.getBoundingClientRect().top < 140) cur = h.id; });
    $$('#outline a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + cur); });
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
      var b = $('.r-all', r);
      if (b) b.addEventListener('click', function () { var on = r.classList.toggle('all'); b.textContent = on ? '收起导读' : '显示全部导读'; });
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

  function start(data) {
    load(data && data.tutorial);
    safely('questions', questions); safely('scores', scores); safely('readings', readings); safely('popovers', popovers);
    safely('copy', copying); safely('checklists', checklists); safely('writing', writing); safely('library', library);
    $('#tocbtn').addEventListener('click', function () { toc(!$('#toc').classList.contains('open')); });
    window.addEventListener('hashchange', function () { closePop(); show(location.hash); toPlace(goTo); goTo = null; });
    var tick = false; var rest;
    window.addEventListener('scroll', function () {
      clearTimeout(rest); rest = setTimeout(keepPlace, 400);
      if (tick) return; tick = true; requestAnimationFrame(function () { tick = false; progress(); });
    }, { passive: true });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') keepPlace(); });
    window.addEventListener('pagehide', keepPlace);
    window.addEventListener('resize', function () { closePop(); progress(); wideTables(); });
    document.addEventListener('toggle', wideTables, true);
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
