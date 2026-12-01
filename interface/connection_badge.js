/* v24 identity and connection: the header shows only a mark — green circle when the connection is verified
   (CONNECTED, set by connection_guard.js from a real check), red cross when the device is offline (the browser's
   offline event), grey circle when unknown (NO_DATA keeps its cause). Tapping or pressing Enter on the mark shows
   the localized words and cause for three seconds. The words stay in the accessibility tree all the time, so sight,
   hearing and machines read the same state. No network request of its own; it never upgrades a state to CONNECTED. */
(function (root) {
  'use strict';
  var WORDS = {
    en: { CONNECTED: 'Connected', OFFLINE: 'Offline · no network on this device', PAUSED: 'Paused', NO_DATA: 'Connection not verified' },
    es: { CONNECTED: 'Conectado', OFFLINE: 'Sin conexión · este dispositivo no tiene red', PAUSED: 'En pausa', NO_DATA: 'Conexión no verificada' }
  };
  // Pure: lang(tag) → a supported language code (device language first, English otherwise).
  function lang(tag) { var l = String(tag || 'en').slice(0, 2).toLowerCase(); return WORDS[l] ? l : 'en'; }
  // Pure: words(state, cause, l) → what the mark means, with the cause kept for unknown states.
  function words(state, cause, l) {
    var w = WORDS[lang(l)], s = w[state] ? state : 'NO_DATA';
    return s === 'NO_DATA' && cause ? w.NO_DATA + ' · ' + cause : w[s];
  }
  function mount(doc) {
    var el = doc.getElementById('connection-status');
    if (!el || el.dataset.badge) { return null; }
    el.dataset.badge = 'on';
    var l = lang(root.navigator && root.navigator.language), before = null, timer = 0;
    var tip = doc.createElement('span');
    tip.id = 'connection-detail'; tip.className = 'connection-detail'; tip.hidden = true; tip.setAttribute('aria-hidden', 'true');
    el.parentNode.insertBefore(tip, el.nextSibling);
    el.tabIndex = 0;
    function paint() {
      var text = words(el.dataset.state, el.dataset.cause, l);
      el.setAttribute('aria-label', text); el.title = text;
      if (el.textContent !== text) { el.textContent = text; }
    }
    function show() {
      tip.textContent = words(el.dataset.state, el.dataset.cause, l); tip.hidden = false;
      root.clearTimeout(timer); timer = root.setTimeout(function () { tip.hidden = true; }, 3000);
    }
    function offline(on) {
      if (on) { if (el.dataset.state !== 'OFFLINE') { before = { state: el.dataset.state, cause: el.dataset.cause }; } el.dataset.state = 'OFFLINE'; el.dataset.cause = 'device_offline'; }
      else if (el.dataset.state === 'OFFLINE') { el.dataset.state = before ? before.state : 'NO_DATA'; el.dataset.cause = before ? before.cause : 'not_rechecked_after_offline'; }
      paint();
    }
    el.addEventListener('click', show);
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(); } });
    if (root.MutationObserver) { new root.MutationObserver(paint).observe(el, { attributes: true, attributeFilter: ['data-state', 'data-cause'] }); }
    if (root.addEventListener) { root.addEventListener('offline', function () { offline(true); }); root.addEventListener('online', function () { offline(false); }); }
    if (root.navigator && root.navigator.onLine === false) { offline(true); } else { paint(); }
    return { show: show, paint: paint };
  }
  var api = { lang: lang, words: words, mount: mount };
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  root.PreceptorConnectionBadge = api;
  if (root.document && root.document.getElementById && !(typeof module === 'object' && module.exports)) {
    if (root.document.readyState === 'loading') { root.document.addEventListener('DOMContentLoaded', function () { mount(root.document); }); }
    else { mount(root.document); }
  }
})(typeof window !== 'undefined' ? window : globalThis);
