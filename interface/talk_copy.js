/* v24 Talk: a Copy button on every message, human or AI. It copies the message text as it is when pressed
   (a streamed answer is copied whole), never the speaker label or the button itself. Clipboard only on a tap;
   «Copied» is announced and shown for three seconds. No network, no storage. */
(function (root) {
  'use strict';
  // Pure: text(li) → the message words without the speaker label («You · », «Hexelion») or control text.
  function text(li) {
    var out = [];
    (function walk(n) {
      for (var c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) { out.push(c.nodeValue); continue; }
        if (c.nodeType !== 1) { continue; }
        var tag = c.tagName, cls = ' ' + (c.className || '') + ' ';
        if (tag === 'BUTTON' || cls.indexOf(' quien ') >= 0 || cls.indexOf(' talk-copy ') >= 0) { continue; }
        walk(c);
      }
    })(li);
    return out.join('').replace(/\s+/g, ' ').trim();
  }
  function mount(doc) {
    var thread = doc.getElementById('hilo');
    if (!thread || thread.dataset.copy) { return null; }
    thread.dataset.copy = 'on';
    function copy(value) {
      var nav = root.navigator;
      if (nav && nav.clipboard && nav.clipboard.writeText) { return nav.clipboard.writeText(value); }
      var area = doc.createElement('textarea'); area.value = value; area.setAttribute('readonly', '');
      area.style.position = 'fixed'; area.style.opacity = '0'; doc.body.appendChild(area); area.select();
      var ok = false; try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
      area.remove();
      return ok ? Promise.resolve() : Promise.reject(new Error('copy_unavailable'));
    }
    function add(li) {
      if (!li || li.tagName !== 'LI' || li.querySelector(':scope > .talk-copy')) { return; }
      var b = doc.createElement('button');
      b.type = 'button'; b.className = 'talk-copy'; b.textContent = 'Copy';
      b.setAttribute('aria-label', 'Copy message');
      b.addEventListener('click', function () {
        var value = text(li);
        if (!value) { return; }
        copy(value).then(function () { b.textContent = 'Copied'; b.setAttribute('aria-label', 'Copied'); },
          function () { b.textContent = 'Copy unavailable'; b.setAttribute('aria-label', 'Copy unavailable on this device'); })
          .then(function () { root.setTimeout(function () { b.textContent = 'Copy'; b.setAttribute('aria-label', 'Copy message'); }, 3000); });
      });
      li.appendChild(b);
    }
    Array.prototype.forEach.call(thread.children, add);
    if (root.MutationObserver) {
      new root.MutationObserver(function (list) {
        list.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.parentNode === thread) { add(n); } }); });
      }).observe(thread, { childList: true });
    }
    return { add: add };
  }
  var api = { text: text, mount: mount };
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  root.PreceptorTalkCopy = api;
  if (root.document && root.document.getElementById && !(typeof module === 'object' && module.exports)) {
    if (root.document.readyState === 'loading') { root.document.addEventListener('DOMContentLoaded', function () { mount(root.document); }); }
    else { mount(root.document); }
  }
})(typeof window !== 'undefined' ? window : globalThis);
