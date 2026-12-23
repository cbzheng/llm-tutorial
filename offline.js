/* Says on the first page whether the whole tutorial is on this device. sw.js does the storing. */
(function () {
  'use strict';
  var box = document.getElementById('saved');
  if (!box) return;
  var EDITION = box.getAttribute('data-edition');
  var alone = navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  var apple = /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var sw = navigator.serviceWorker;
  var reg = null;
  var complete = false;   // a whole version is on this device
  var saving = false;     // and until then: is it being stored right now?
  var tries = 0;
  var why = '';
  var followed = null;
  var asked = Date.now();

  function say(kind, text, note, label, act) {
    box.className = 'saved ' + kind;
    box.textContent = '';
    var line = document.createElement('p');
    line.className = 'saved-line';
    line.appendChild(document.createElement('span')).textContent = text;
    if (label) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'saved-act'; b.textContent = label;
      b.addEventListener('click', act);
      line.appendChild(b);
    }
    box.appendChild(line);
    (note || []).forEach(function (t) { var p = document.createElement('p'); p.className = 'saved-note'; p.textContent = t; box.appendChild(p); });
  }

  // On a bad connection this page itself may have come without one of its parts. Now they are all here: open it again, once.
  function whole() {
    if (window.DATA && window.LIB_MORE && window.TutorialUI && window.TutorialDemos) return true;
    try { if (sessionStorage.getItem('reopened')) return true; sessionStorage.setItem('reopened', '1'); } catch (e) { return true; }
    location.reload();
    return false;
  }
  function done() {
    if (!whole()) return;
    complete = true; saving = false; tries = 0;
    var note = ['这一版更新于 ' + EDITION + '。'];
    if (apple && !alone) note = ['想从主屏幕直接打开：点 Safari 的“共享”按钮，在列表或“查看更多”里选“添加到主屏幕”，让“作为网页 App 打开”开着。', '主屏幕上的那一份要单独存一次：趁有网络，从图标打开，看到这里也写着“已经存好”，再断网。'];
    say('ok', '已经存好，断网也能看。', note);
    if (reg && reg.waiting && reg.active && reg.waiting !== reg.active) offer(reg.waiting);
  }
  function offer(worker) {
    say('ok', '已经存好，断网也能看。有新的一版，也存好了。', null, '换上新版', function () {
      sw.addEventListener('controllerchange', function () { location.reload(); });
      worker.postMessage('use');
    });
  }
  function unfinished() {
    say('bad', '还没有存完，现在断网就看不了。', [navigator.onLine === false ? '这台设备现在没有连上网络。连上以后会接着存。' : '可能是网络不稳。已经存下的部分不用重来。' + (why ? '（' + why + '）' : '')], '再试一次', function () { tries = 0; again(); });
  }
  function failed() {
    complete = saving = false;
    unfinished();
    if (tries < 3) { tries += 1; setTimeout(function () { if (!complete && navigator.onLine !== false) again(); }, 8000 * tries); }
  }
  function cannot() { say('bad', '这个浏览器不能把教程存下来，断网就看不了。', ['请换成 Safari 打开这个网址，也不要用无痕浏览。']); }
  function busy(n, of) { saving = true; say('busy', '正在把整本教程存到这台设备' + (of ? '（' + n + ' / ' + of + '）' : '') + '……'); }

  // the worker reads every stored file and compares it with the list of its version
  function ask(worker, what) {
    var line = new MessageChannel();
    line.port1.onmessage = function (e) {
      if (e.data.have === e.data.total) done();
      else if (what === 'check' && navigator.onLine !== false) { busy(e.data.have, e.data.total); ask(worker, 'fill'); }
      else failed();
    };
    worker.postMessage(what, [line.port2]);
  }
  function follow(worker) {
    if (!worker || worker === followed) return;
    followed = worker;
    worker.addEventListener('statechange', function () {
      if (worker.state === 'installed' && reg.active && reg.active !== worker) offer(worker);
      else if (worker.state === 'activated') ask(worker, 'check');
      else if (worker.state === 'redundant' && !complete && !reg.active) failed();
    });
  }
  function again() {
    if (!complete) busy();
    sw.register('sw.js', { updateViaCache: 'none' }).then(function (r) {
      if (reg !== r) { reg = r; reg.addEventListener('updatefound', function () { follow(reg.installing); }); }
      if (reg.active) ask(reg.active, 'check');
      else follow(reg.installing || reg.waiting);
    }).catch(function (e) { if (e && e.name !== 'TypeError') cannot(); else failed(); });   // TypeError: sw.js could not be fetched
  }

  if (!sw || !window.isSecureContext || !window.caches) { cannot(); return; }
  if (alone && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { /* only a wish */ });
  sw.addEventListener('message', function (e) {
    if (!e.data || complete) return;
    // a message can arrive after the news that storing has failed
    if (e.data.kind === 'saving' && saving) busy(e.data.done, e.data.total);
    if (e.data.kind === 'stopped') { why = e.data.why; if (!saving) unfinished(); }
  });
  if (sw.startMessages) sw.startMessages();
  window.addEventListener('online', function () { if (!complete) again(); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || !reg || !reg.active) return;
    if (complete) ask(reg.active, 'check');
    if (navigator.onLine !== false && Date.now() - asked > 3600000) { asked = Date.now(); reg.update().catch(function () { /* next time */ }); }
  });
  again();
})();
