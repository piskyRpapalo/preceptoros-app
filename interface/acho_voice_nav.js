/* Acho voice navigation (v24 voice first): a spoken or typed command such as «abre Settings», «open All», «ve a My node»
   moves through the APP instead of being sent to Talk. It resolves the target only from the existing tabs and the audited
   Acho control catalogue, and it activates only rows whose policy is «local UI» (navigate or disclosure): never a
   signature, an approval gate or an action with effects. Everything else goes to Talk unchanged.
   The transcript already arrives through the existing Talk form (avatar_voice.js), so voice and keyboard share one path.
   The native model does not decide here: the grammar is deterministic and auditable. No network, no storage. */
(function (root) {
  'use strict';
  var VERBS = /^(?:acho[,\s]+)?(?:abre|abrir|abra|open|ve a|ir a|vete a|go to|muestra|mostrar|show|enseña|cierra|close)\s+(?:el |la |los |las |the |mi |my )?/i;
  // Pure: parse(text) → {verb:'open'|'close', target} or null when the text is a message for Talk.
  function parse(text) {
    var t = String(text || '').trim().replace(/[.!?¡¿]+$/g, '');
    if (!t || t.length > 60) { return null; }
    var m = t.match(VERBS);
    if (!m) { return null; }
    var target = t.slice(m[0].length).trim().toLowerCase();
    if (!target) { return null; }
    return { verb: /^(?:acho[,\s]+)?(?:cierra|close)/i.test(t) ? 'close' : 'open', target: target };
  }
  var ALIAS = { 'todo': 'all', 'herramientas': 'all', 'tools': 'all', 'ajustes': 'settings', 'configuración': 'settings', 'configuracion': 'settings',
    'hablar': 'talk', 'chat': 'talk', 'conversación': 'talk', 'conversacion': 'talk', 'mi nodo': 'my node', 'nodo': 'my node', 'laboratorio': 'lab',
    'mundo': 'open world', 'mundo abierto': 'open world', 'datos': 'operations data', 'modelos': 'model', 'modelo': 'model', 'ayuda': 'help' };
  // Pure: canon(target) → the English control word used by the APP surface.
  function canon(target) { var t = String(target || '').toLowerCase().trim(); return ALIAS[t] || t; }
  // Pure: allowed(row) → only local navigation is ever activated by voice.
  function allowed(row) { return !!row && row.policy === 'local UI' && (row.kind === 'navigate' || row.kind === 'disclosure'); }
  function mount(doc) {
    var form = doc.getElementById('form-chat'), field = doc.getElementById('dicho'), estado = doc.getElementById('estado');
    if (!form || !field || form.dataset.achoVoiceNav) { return null; }
    if (!estado) { // the public projection has no #estado: one polite live region of our own, screen-reader only
      estado = doc.createElement('p'); estado.id = 'acho-voice-nav-status'; estado.className = 'sr';
      estado.setAttribute('role', 'status'); estado.setAttribute('aria-live', 'polite'); form.appendChild(estado);
    }
    form.dataset.achoVoiceNav = 'on';
    function say(words) { if (estado) { estado.textContent = words; } }
    function tab(target) {
      var tabs = doc.querySelectorAll('[role="tab"]');
      for (var i = 0; i < tabs.length; i++) {
        var name = (tabs[i].getAttribute('aria-label') || tabs[i].textContent || '').trim().toLowerCase();
        if (name === target) { return tabs[i]; }
      }
      return null;
    }
    function run(cmd) {
      var target = canon(cmd.target), all = doc.getElementById('talk-all'), drawer = doc.getElementById('talk-all-drawer');
      if (target === 'all' && all && drawer) {
        doc.getElementById('tab-conversacion') && doc.getElementById('tab-conversacion').click();
        if (drawer.hidden === (cmd.verb === 'open')) { all.click(); }
        all.focus(); say(cmd.verb === 'open' ? 'All tools open.' : 'All tools closed.'); return true;
      }
      var t = tab(target);
      if (t && cmd.verb === 'open') { t.click(); t.focus(); say(t.getAttribute('aria-label') + ' open.'); return true; }
      var catalog = root.PreceptorAudioAccessibility && root.PreceptorAudioAccessibility.controls;
      var rows = catalog && typeof catalog.find === 'function' ? catalog.find(target) : [];
      var row = null;
      for (var i = 0; i < rows.length; i++) { if (allowed(rows[i])) { row = rows[i]; break; } }
      if (!row) { return false; } // not a local control: the text stays a message for Talk (or the offline MINI)
      var el = doc.getElementById(row.id) || doc.querySelector('[data-acho-control="' + row.id + '"]');
      var owner = doc.getElementById('tab-' + row.panel);
      if (owner) { owner.click(); }
      if (el && doc.getElementById('talk-all-drawer') && doc.getElementById('talk-all-drawer').contains(el) && doc.getElementById('talk-all-drawer').hidden) { doc.getElementById('talk-all').click(); }
      var details = el && el.tagName === 'SUMMARY' ? el.parentNode : null;
      if (details) { details.open = cmd.verb === 'open'; } else if (el && cmd.verb === 'open') { el.click(); }
      if (el) { el.focus(); }
      say(row.name + (cmd.verb === 'open' ? ' open.' : ' closed.'));
      return true;
    }
    // Window capture runs before the Android model bridge (document capture) and the Mini router (form):
    // a navigation command never reaches a model; any other text continues untouched.
    (root.addEventListener ? root : form).addEventListener('submit', function (e) {
      if (e.target !== form) { return; }
      var cmd = parse(field.value);
      if (!cmd || !run(cmd)) { return; }
      e.preventDefault(); e.stopImmediatePropagation();
      field.value = ''; field.dispatchEvent(new root.Event('input', { bubbles: true }));
    }, true);
    return { run: run };
  }
  var api = { parse: parse, canon: canon, allowed: allowed, mount: mount };
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  root.PreceptorAchoVoiceNav = api;
  if (root.document && root.document.getElementById && !(typeof module === 'object' && module.exports)) {
    if (root.document.readyState === 'loading') { root.document.addEventListener('DOMContentLoaded', function () { mount(root.document); }); }
    else { mount(root.document); }
  }
})(typeof window !== 'undefined' ? window : globalThis);
