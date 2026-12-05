/* Talk first (v24, Sovereign 2026-11-30): one thin «All» row under Talk. All holds the existing tools — model
   selection, Refresh, Help, agents and orchestrator, history — and stays closed by default; it closes when the
   writing field gets focus and keeps every selection (the same nodes are moved, never cloned or re-created).
   The four voice controls (Speak, Read, Interrupt, Mute) stay visible and compact beside All.
   Presentation only: no network, no storage, no new authority. */
(function (root) {
  'use strict';
  // Pure: stays(el) → whether a child of the Talk row stays in the thin row (All itself and the voice controls).
  function stays(id) { return id === 'talk-all' || id === 'talk-preceptor-selector' || id === 'hex-avatar-voice'; }
  // Pure: label(open) → the toggle's visible word and its accessible name (word first, WCAG 2.5.3).
  function label(open) { return { text: 'All', aria: open ? 'All tools, open. Close tools' : 'All tools: models, agents, Refresh and Help' }; }
  function mount(doc) {
    var row = doc.getElementById('talk-actions'), all = doc.getElementById('talk-all');
    if (!row || !all || doc.getElementById('talk-all-drawer')) { return null; }
    var drawer = doc.createElement('div');
    drawer.id = 'talk-all-drawer'; drawer.className = 'talk-all-drawer'; drawer.hidden = true;
    drawer.setAttribute('role', 'group'); drawer.setAttribute('aria-label', 'All tools');
    row.parentNode.insertBefore(drawer, row.nextSibling);
    all.setAttribute('aria-controls', 'talk-all-drawer'); all.setAttribute('aria-expanded', 'false');
    all.dataset.achoControl = all.dataset.achoControl || 'control-talk-all';
    function paint() { var l = label(!drawer.hidden); all.setAttribute('aria-expanded', String(!drawer.hidden)); all.setAttribute('aria-label', l.aria); all.title = l.aria; }
    function gather() {
      Array.prototype.slice.call(row.children).forEach(function (el) { if (!stays(el.id)) { drawer.appendChild(el); } });
    }
    function set(open, back) {
      drawer.hidden = !open; row.dataset.allOpen = String(open); paint();
      if (!open && back) { all.focus(); }
    }
    gather(); paint();
    if (root.MutationObserver) { new root.MutationObserver(gather).observe(row, { childList: true }); } // voice panel and late tools
    all.addEventListener('click', function (e) { e.stopImmediatePropagation(); set(drawer.hidden, false); }, true);
    drawer.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); set(false, true); } });
    // A tool activated while All is closed (by Acho, voice or script) reveals its place, so focus can return to it.
    drawer.addEventListener('click', function () { if (drawer.hidden) { set(true, false); } });
    var field = doc.getElementById('dicho');
    if (field) { field.addEventListener('focus', function () { if (!drawer.hidden) { set(false, false); } }); }
    return { row: row, drawer: drawer, set: set };
  }
  var api = { stays: stays, label: label, mount: mount };
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  root.PreceptorTalkAll = api;
  if (root.document && root.document.getElementById && !(typeof module === 'object' && module.exports)) {
    if (root.document.readyState === 'loading') { root.document.addEventListener('DOMContentLoaded', function () { mount(root.document); }); }
    else { mount(root.document); }
  }
})(typeof window !== 'undefined' ? window : globalThis);
