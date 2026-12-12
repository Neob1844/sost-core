/* D12 — Universal Assets freeze protection configurator (LAB, not active on mainnet).
 * Mirrors the policy v2 rules of the V17 lab branch lab/ua-freeze-ttl 14a2a563 (include/sost/ua_rwa.h parse_policy and
 * ua_rwa_state.h). Pure client-side calculator: no keys, no network, nothing is signed or sent.
 * English by default; Spanish only after an explicit click. */
(function () {
  'use strict';
  var root = document.getElementById('uaFreezeCfg'); if (!root) return;

  var BPD = 144;                                   // blocks per day at 600 s
  var C = { MAX_CONTROLLERS: 5, MAX_RECOVERY: 3, MAX_V2_KEYS: 10, MAX_FREEZE_TTL: 5 * 52560, MAX_POWER_DELAY: 52560, MIN_POWER_DELAY: 1, DEFAULT: 4320 };
  var PRESETS = [['none', 0], ['24h', 144], ['7d', 1008], ['30d', 4320], ['90d', 12960], ['365d', 52560], ['custom', -1], ['indef', -2]];

  var T = {
    en: {
      period: 'Protection period of a freeze', none: 'No freeze power', h24: '24 hours', d7: '7 days', d30: '30 days (default)', d90: '90 days',
      d365: '365 days', custom: 'Custom (days)', indef: 'Indefinite', renew: 'Renewable before it lapses',
      ctrl: 'Control keys (n)', ctrlm: 'needed (m)', rec: 'Independent recovery keys (r)', recm: 'needed', att: 'Attesters',
      pdelay: 'Delay before a freeze takes effect (hours)', udelay: 'Delay before an early unfreeze takes effect (hours)',
      valid: 'Valid policy — every node would accept it', invalid: 'Rejected by every node:',
      who: 'Who can do what', act: 'Action', by: 'Signed by', wait: 'Takes effect after',
      freeze: 'Freeze', renewA: 'Renew a running freeze', unfreeze: 'Early unfreeze', recover: 'Recover to a new owner key',
      ctrlSet: 'control keys', recSet: 'recovery keys', either: 'control OR recovery keys', notAllowed: 'not allowed',
      lapse: 'A freeze ends by itself after', never: 'never (indefinite)', noFreeze: 'This asset cannot be frozen.',
      scen: 'Scenarios', s1: 'Control keys stolen', s2: 'Recovery keys lost', s3: 'Malicious freeze by a key holder', s4: 'Everything lost',
      hours: 'h', days: 'days', blocks: 'blocks',
      lab: 'LAB · not active on mainnet · no key is created, nothing is signed or sent',
      e_keys: 'more than 10 keys in total (attesters + control + recovery)', e_ctrl: 'more than 5 control keys', e_rec: 'more than 3 recovery keys',
      e_cm: 'the control threshold must be between 1 and n', e_rm: 'the recovery threshold must be between 1 and r', e_rnoc: 'recovery keys need control keys',
      e_ttl: 'the period must be between 1 block and 5 years, or indefinite', e_ud: 'the unfreeze delay must be at least the freeze delay, at least 1 block and at most 1 year',
      e_ir: 'an indefinite freeze cannot be renewable', e_pd: 'the freeze delay must be at most 1 year', e_nc: 'a freeze power needs control keys'
    },
    es: {
      period: 'Periodo de protección de una congelación', none: 'Sin poder de congelar', h24: '24 horas', d7: '7 días', d30: '30 días (por defecto)', d90: '90 días',
      d365: '365 días', custom: 'Personalizado (días)', indef: 'Indefinido', renew: 'Renovable antes de que caduque',
      ctrl: 'Claves de control (n)', ctrlm: 'necesarias (m)', rec: 'Claves de recuperación independientes (r)', recm: 'necesarias', att: 'Certificadores',
      pdelay: 'Retraso antes de que una congelación surta efecto (horas)', udelay: 'Retraso antes de que una descongelación anticipada surta efecto (horas)',
      valid: 'Política válida — todos los nodos la aceptarían', invalid: 'Rechazada por todos los nodos:',
      who: 'Quién puede hacer qué', act: 'Acción', by: 'Firmada por', wait: 'Surte efecto tras',
      freeze: 'Congelar', renewA: 'Renovar una congelación en curso', unfreeze: 'Descongelación anticipada', recover: 'Recuperar a una nueva clave del propietario',
      ctrlSet: 'claves de control', recSet: 'claves de recuperación', either: 'claves de control O de recuperación', notAllowed: 'no permitido',
      lapse: 'Una congelación termina sola tras', never: 'nunca (indefinida)', noFreeze: 'Este activo no se puede congelar.',
      scen: 'Escenarios', s1: 'Robo de las claves de control', s2: 'Pérdida de las claves de recuperación', s3: 'Congelación maliciosa por un titular de claves', s4: 'Pérdida de todo',
      hours: 'h', days: 'días', blocks: 'bloques',
      lab: 'LAB · no activo en mainnet · no se crea ninguna clave, no se firma ni se envía nada',
      e_keys: 'más de 10 claves en total (certificadores + control + recuperación)', e_ctrl: 'más de 5 claves de control', e_rec: 'más de 3 claves de recuperación',
      e_cm: 'el umbral de control debe estar entre 1 y n', e_rm: 'el umbral de recuperación debe estar entre 1 y r', e_rnoc: 'las claves de recuperación necesitan claves de control',
      e_ttl: 'el periodo debe estar entre 1 bloque y 5 años, o ser indefinido', e_ud: 'el retraso de descongelación debe ser al menos el de congelación, al menos 1 bloque y como mucho 1 año',
      e_ir: 'una congelación indefinida no puede ser renovable', e_pd: 'el retraso de congelación debe ser como mucho 1 año', e_nc: 'el poder de congelar necesita claves de control'
    }
  };
  var SC = {
    en: {
      s1: function (c) { return c.r ? 'The thief can freeze (it protects the asset and lapses by itself) but cannot unfreeze, renew or recover: those need the independent recovery keys, which can move the asset to a new key after ' + c.pd + '.' :
                                      'Without recovery keys, whoever holds ' + c.cm + ' control keys has every declared power, including unfreeze and recover. Add independent recovery keys.'; },
      s2: function (c) { return c.r ? 'The asset keeps working. Early unfreeze and recovery become impossible for good; ' + (c.indef ? 'an indefinite freeze would then never end. ' : 'a freeze still ends by itself (' + c.lapse + '). ') + (c.r > c.rm ? 'Losing up to ' + (c.r - c.rm) + ' recovery key(s) is tolerated.' : 'No recovery key may be lost (threshold = r).') :
                                      'No recovery keys are declared: control keys do everything.'; },
      s3: function (c) { return c.indef ? 'An indefinite freeze only ends by an early unfreeze. Choose a finite period if a key holder must never be able to lock the asset for good.' :
                                         'It lapses by itself after ' + c.lapse + '. ' + (c.renew ? (c.r ? 'Only the recovery keys can renew it.' : 'The same control keys can renew it — add recovery keys to prevent endless renewal.') : 'It cannot be renewed.'); },
      s4: function () { return 'If both key sets are lost nobody can unfreeze or recover early — by design there is no master key. A finite period still releases a freeze by itself; an indefinite one does not.'; }
    },
    es: {
      s1: function (c) { return c.r ? 'El ladrón puede congelar (eso protege el activo y caduca solo) pero no descongelar, renovar ni recuperar: eso exige las claves de recuperación independientes, que pueden mover el activo a una clave nueva tras ' + c.pd + '.' :
                                      'Sin claves de recuperación, quien tenga ' + c.cm + ' claves de control tiene todos los poderes declarados, incluidos descongelar y recuperar. Añade claves de recuperación independientes.'; },
      s2: function (c) { return c.r ? 'El activo sigue funcionando. La descongelación anticipada y la recuperación pasan a ser imposibles para siempre; ' + (c.indef ? 'una congelación indefinida ya no terminaría nunca. ' : 'una congelación termina sola (' + c.lapse + '). ') + (c.r > c.rm ? 'Se toleran hasta ' + (c.r - c.rm) + ' clave(s) de recuperación perdidas.' : 'No se puede perder ninguna clave de recuperación (umbral = r).') :
                                      'No hay claves de recuperación: las claves de control lo hacen todo.'; },
      s3: function (c) { return c.indef ? 'Una congelación indefinida solo termina con una descongelación anticipada. Elige un periodo finito si ningún titular de claves debe poder bloquear el activo para siempre.' :
                                         'Caduca sola tras ' + c.lapse + '. ' + (c.renew ? (c.r ? 'Solo las claves de recuperación pueden renovarla.' : 'Las mismas claves de control pueden renovarla: añade claves de recuperación para impedir renovaciones sin fin.') : 'No se puede renovar.'); },
      s4: function () { return 'Si se pierden ambos conjuntos nadie puede descongelar ni recuperar antes de tiempo: por diseño no hay clave maestra. Un periodo finito libera la congelación por sí solo; uno indefinido, no.'; }
    }
  };

  var lang = 'en';
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function dur(b, t) { if (b >= BPD && b % BPD === 0) return (b / BPD) + ' ' + t.days; var h = b / 6; return (Math.round(h * 10) / 10) + ' ' + t.hours + ' (' + b + ' ' + t.blocks + ')'; }

  function build() {
    var t = T[lang];
    document.querySelectorAll('.uafc-i18n').forEach(function (d) { d.hidden = d.getAttribute('data-l') !== lang; });
    var opts = PRESETS.map(function (p) { var k = { none: 'none', '24h': 'h24', '7d': 'd7', '30d': 'd30', '90d': 'd90', '365d': 'd365', custom: 'custom', indef: 'indef' }[p[0]];
      return '<label class="uafc-opt"><input type="radio" name="uafcP" value="' + p[0] + '"' + (p[0] === '30d' ? ' checked' : '') + '> ' + esc(t[k]) + '</label>'; }).join('');
    root.innerHTML =
      '<div class="uafc-top"><span class="uafc-lab">' + esc(t.lab) + '</span><span class="uafc-lang"><button type="button" data-l="en" aria-pressed="' + (lang === 'en') + '">EN</button><button type="button" data-l="es" aria-pressed="' + (lang === 'es') + '">ES</button></span></div>' +
      '<fieldset class="uafc-f"><legend>' + esc(t.period) + '</legend><div class="uafc-opts">' + opts + '</div>' +
      '<label class="uafc-in" id="uafcCustomW" hidden>' + esc(t.custom) + ' <input type="number" id="uafcCustom" min="1" max="1825" value="60"></label>' +
      '<label class="uafc-chk"><input type="checkbox" id="uafcRenew" checked> ' + esc(t.renew) + '</label></fieldset>' +
      '<div class="uafc-grid">' +
      '<label class="uafc-in">' + esc(t.ctrl) + ' <input type="number" id="uafcN" min="0" max="9" value="3"></label>' +
      '<label class="uafc-in">' + esc(t.ctrlm) + ' <input type="number" id="uafcM" min="0" max="9" value="2"></label>' +
      '<label class="uafc-in">' + esc(t.rec) + ' <input type="number" id="uafcR" min="0" max="9" value="3"></label>' +
      '<label class="uafc-in">' + esc(t.recm) + ' <input type="number" id="uafcRM" min="0" max="9" value="2"></label>' +
      '<label class="uafc-in">' + esc(t.att) + ' <input type="number" id="uafcA" min="0" max="9" value="1"></label>' +
      '<label class="uafc-in">' + esc(t.pdelay) + ' <input type="number" id="uafcPD" min="0" step="1" value="1"></label>' +
      '<label class="uafc-in">' + esc(t.udelay) + ' <input type="number" id="uafcUD" min="0" step="1" value="72"></label>' +
      '</div><div id="uafcOut" aria-live="polite"></div>';
    root.querySelectorAll('input').forEach(function (i) { i.addEventListener('input', calc); i.addEventListener('change', calc); });
    root.querySelectorAll('.uafc-lang button').forEach(function (b) { b.addEventListener('click', function () { lang = b.getAttribute('data-l'); build(); }); });
    calc();
  }

  function num(id) { var v = parseInt(root.querySelector('#' + id).value, 10); return isNaN(v) ? 0 : v; }

  function calc() {
    var t = T[lang], sel = root.querySelector('input[name=uafcP]:checked').value;
    root.querySelector('#uafcCustomW').hidden = sel !== 'custom';
    var renewBox = root.querySelector('#uafcRenew'); renewBox.disabled = sel === 'indef' || sel === 'none'; if (renewBox.disabled) renewBox.checked = false;
    var fz = sel !== 'none', indef = sel === 'indef';
    var ttl = indef ? -2 : sel === 'custom' ? num('uafcCustom') * BPD : (PRESETS.filter(function (p) { return p[0] === sel; })[0] || [0, 0])[1];
    var n = num('uafcN'), m = num('uafcM'), r = num('uafcR'), rm = num('uafcRM'), a = num('uafcA');
    var pd = num('uafcPD') * 6, ud = num('uafcUD') * 6, renew = renewBox.checked;
    var e = [];                                                           // same order and meaning as parse_policy v2
    if (n > C.MAX_CONTROLLERS) e.push(t.e_ctrl);
    if (r > C.MAX_RECOVERY) e.push(t.e_rec);
    if (a + n + r > C.MAX_V2_KEYS) e.push(t.e_keys);
    if (r && (rm < 1 || rm > r)) e.push(t.e_rm);
    if (r && !n) e.push(t.e_rnoc);
    if (fz && !n) e.push(t.e_nc);
    if (n && (m < 1 || m > n)) e.push(t.e_cm);
    if (fz && !indef && (ttl < 1 || ttl > C.MAX_FREEZE_TTL)) e.push(t.e_ttl);
    if (fz && (ud < pd || ud < C.MIN_POWER_DELAY || ud > C.MAX_POWER_DELAY)) e.push(t.e_ud);
    if (pd > C.MAX_POWER_DELAY) e.push(t.e_pd);
    if (indef && renew) e.push(t.e_ir);
    var out = root.querySelector('#uafcOut');
    if (e.length) { out.innerHTML = '<div class="uafc-bad"><b>' + esc(t.invalid) + '</b><ul>' + e.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'; return; }
    if (!fz) { out.innerHTML = '<div class="uafc-ok">' + esc(t.valid) + '</div><p class="uafc-p">' + esc(t.noFreeze) + '</p>'; return; }
    var lapse = indef ? t.never : dur(ttl, t), udS = dur(Math.max(ud, 1), t), pdS = dur(Math.max(pd, 1), t);
    var hasR = r > 0;
    var rows = [[t.freeze, hasR ? t.either : t.ctrlSet, pdS], [t.renewA, renew ? (hasR ? t.recSet : t.ctrlSet) : t.notAllowed, renew ? pdS : '—'],
                [t.unfreeze, hasR ? t.recSet : t.ctrlSet, udS], [t.recover, hasR ? t.recSet : t.ctrlSet, pdS]];
    var c = { r: r, rm: rm, cm: m, ud: udS, pd: pdS, lapse: lapse, renew: renew, indef: indef }, s = SC[lang];
    out.innerHTML = '<div class="uafc-ok">' + esc(t.valid) + '</div>' +
      '<p class="uafc-p"><b>' + esc(t.lapse) + '</b> ' + esc(lapse) + '</p>' +
      '<h4 class="uafc-h">' + esc(t.who) + '</h4><table class="uafc-t"><thead><tr><th>' + esc(t.act) + '</th><th>' + esc(t.by) + '</th><th>' + esc(t.wait) + '</th></tr></thead><tbody>' +
      rows.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td><td>' + esc(x[2]) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<h4 class="uafc-h">' + esc(t.scen) + '</h4><dl class="uafc-s">' +
      [['s1', t.s1], ['s2', t.s2], ['s3', t.s3], ['s4', t.s4]].map(function (x) { return '<dt>' + esc(x[1]) + '</dt><dd>' + esc(s[x[0]](c)) + '</dd>'; }).join('') + '</dl>';
  }

  window.SOST_UA_FREEZE_CFG = { rules: C, presets: PRESETS };            // exposed for tests
  build();
})();
