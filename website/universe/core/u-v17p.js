/* SOST V17 portal pages + Dashboard: shared helpers (owner 30-Nov-2026).
 * - language: the site's languages are English and Spanish (same pattern as Protocol Registry); one key for every V17 page
 * - reveal-on-scroll, step explainers, tabs, hero scenes (canvas, paused when hidden / reduced motion)
 * - live chain height from the same-origin collector snapshot (../api/control_room.json); never calls a wallet, never signs
 */
(function (root) {
  'use strict';
  var U = root.SOSTU = root.SOSTU || {};
  // owner 30-Nov: the website is in English. English is always the default (the browser language is ignored);
  // Spanish only if the visitor explicitly presses ES. New key: the old one stored the auto-detected browser language.
  var KEY = 'sost-v17-lang-choice';
  try { localStorage.removeItem('sost-v17-lang'); } catch (e) {}
  function getLang() { var l = null; try { l = localStorage.getItem(KEY); } catch (e) {} return l === 'es' ? 'es' : 'en'; }
  function setLang(l, user) {
    document.body.setAttribute('data-lang', l); document.documentElement.setAttribute('lang', l);
    if (user) try { localStorage.setItem(KEY, l); } catch (e) {}
    document.querySelectorAll('.lang button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.l === l)); });
    document.dispatchEvent(new CustomEvent('sost:lang', { detail: l }));
  }
  function langCss() {
    if (document.getElementById('v17-lang-css')) return;
    var s = document.createElement('style'); s.id = 'v17-lang-css';
    s.textContent = 'body[data-lang="en"] [lang="es"]:not(html),body[data-lang="es"] [lang="en"]:not(html){display:none!important}';
    document.head.appendChild(s);
  }
  function langSwitch() {
    var d = document.createElement('div'); d.className = 'lang'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Language / Idioma');
    d.innerHTML = '<button type="button" data-l="en">EN</button><button type="button" data-l="es">ES</button>';
    d.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setLang(b.dataset.l, true); });
    document.body.appendChild(d);
  }
  // t(en, es): text in the current language (for strings built in JS)
  function t(en, es) { return document.body.getAttribute('data-lang') === 'es' ? es : en; }

  function reveal() {
    var els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in root)) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }

  // steps: <ol class="steps" data-stage="id"><li><button data-k="x">…</button></li></ol>, panels <div data-step="x"> inside #id
  function steps(ol, onChange) {
    var bs = ol.querySelectorAll('button'), st = document.getElementById(ol.dataset.stage);
    ol.setAttribute('role', 'tablist');
    function sel(b) {
      bs.forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); x.tabIndex = x === b ? 0 : -1; });
      st.querySelectorAll('[data-step]').forEach(function (p) { p.hidden = p.dataset.step !== b.dataset.k; });
      if (onChange) onChange(b.dataset.k, [].indexOf.call(bs, b));
    }
    bs.forEach(function (b, i) {
      b.setAttribute('role', 'tab');
      b.addEventListener('click', function () { sel(b); });
      b.addEventListener('keydown', function (e) { var j = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? i - 1 : null; if (j == null) return; e.preventDefault(); var n = bs[(j + bs.length) % bs.length]; n.focus(); sel(n); });
    });
    sel(bs[0]);
    return sel;
  }
  function tabs(box) {
    var bs = box.querySelectorAll('.tabs button');
    box.querySelector('.tabs').setAttribute('role', 'tablist');
    function sel(b) { bs.forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); x.tabIndex = x === b ? 0 : -1; var p = document.getElementById(x.getAttribute('aria-controls')); if (p) p.hidden = x !== b; }); }
    bs.forEach(function (b, i) { b.setAttribute('role', 'tab'); b.addEventListener('click', function () { sel(b); });
      b.addEventListener('keydown', function (e) { var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null; if (j == null) return; e.preventDefault(); var n = bs[(j + bs.length) % bs.length]; n.focus(); sel(n); }); });
    sel(bs[0]);
  }

  // scene(canvas, draw(ctx,w,h,t)): DPR-aware, paused off-screen / hidden tab, one still frame under reduced motion
  function scene(cv, draw) {
    var c = cv.getContext('2d'), w = 0, h = 0, run = true, vis = true, t0 = performance.now();
    var still = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function size() { var r = cv.getBoundingClientRect(), d = Math.min(root.devicePixelRatio || 1, 2); w = r.width; h = r.height; cv.width = Math.max(1, w * d); cv.height = Math.max(1, h * d); c.setTransform(d, 0, 0, d, 0, 0); if (still) draw(c, w, h, 4); }
    size(); addEventListener('resize', size, { passive: true });
    if ('IntersectionObserver' in root) new IntersectionObserver(function (e) { vis = e[0].isIntersecting; }).observe(cv);
    document.addEventListener('visibilitychange', function () { run = !document.hidden; });
    if (still) return;
    (function loop(n) { if (run && vis) draw(c, w, h, (n - t0) / 1000); requestAnimationFrame(loop); })(t0);
  }

  // live height: collector snapshot, same origin; null when unavailable (pages then say so, never invent)
  var liveP = null;
  function live() {
    if (!liveP) liveP = fetch((root.SOSTU_NAV_FROM_ROOT ? '' : '../') + 'api/control_room.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) { return d && d.bundle ? d : null; }).catch(function () { return null; });
    return liveP;
  }
  function num(n, d) { return Number(n).toLocaleString('en-US', { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: d || 0 }); }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // status vocabulary (owner 30-Nov): Operational / Testnet / Under Development / Disabled / Pending Activation (+ Simulated for DEMO)
  var ST = { operational: ['Operational', 'Operativo'], testnet: ['Testnet', 'Testnet'], dev: ['Under Development', 'En desarrollo'],
             disabled: ['Disabled', 'Desactivado'], pending: ['Pending Activation', 'Pendiente de activación'], sim: ['Simulated', 'Simulado'] };
  function st(k, extra) { var s = ST[k]; return '<span class="st5 ' + k + '"><span lang="en">' + s[0] + (extra ? ' · ' + extra[0] : '') + '</span><span lang="es">' + s[1] + (extra ? ' · ' + extra[1] : '') + '</span></span>'; }

  function boot(nav) {
    langCss(); setLang(getLang()); langSwitch();
    try { if (U.nav && nav !== false) { U.nav.render(document.getElementById('nav'), nav || 'ecosystem'); if (document.getElementById('dir')) U.nav.directory(document.getElementById('dir')); } } catch (e) {}
    document.querySelectorAll('[data-st]').forEach(function (e) { var p = e.dataset.st.split('|'); e.innerHTML = st(p[0], p[1] ? [p[1], p[2] || p[1]] : null); });
    reveal();
    // blocks to V17 (#45,000) wherever [data-v17left] appears
    var els = document.querySelectorAll('[data-v17left]');
    if (els.length) live().then(function (d) { var tgt = (root.SOST_V17 && root.SOST_V17.target) || 45000;
      els.forEach(function (e) { if (!d) { e.innerHTML = '<span lang="en">live height unavailable</span><span lang="es">altura en vivo no disponible</span>'; return; }
        var hgt = d.height || d.bundle.info.blocks, left = Math.max(0, tgt - hgt);
        e.innerHTML = '#' + num(hgt) + ' → #' + num(tgt) + ' · <b>' + num(left) + '</b> <span lang="en">blocks to go</span><span lang="es">bloques restantes</span>'; }); });
  }
  U.v17p = { boot: boot, t: t, setLang: setLang, getLang: getLang, steps: steps, tabs: tabs, scene: scene, live: live, num: num, esc: esc, st: st, ST: ST };
})(window);
