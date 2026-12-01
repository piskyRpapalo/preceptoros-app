'use strict';
const assert = require('node:assert/strict');
const C = require('../interface/connection_badge.js');
const T = require('../interface/talk_copy.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(C.lang('es-ES') === 'es' && C.lang('en-GB') === 'en' && C.lang('fr') === 'en' && C.lang(undefined) === 'en', 'device language, English fallback');
ok(C.words('CONNECTED', '', 'es') === 'Conectado' && C.words('CONNECTED', '', 'en') === 'Connected', 'verified connection words');
ok(/^Sin conexión/.test(C.words('OFFLINE', 'device_offline', 'es')), 'offline words');
ok(C.words('NO_DATA', 'service_not_checked', 'en') === 'Connection not verified · service_not_checked', 'unknown keeps its cause');
ok(C.words('WEIRD', '', 'en') === 'Connection not verified', 'an unknown state is never shown as connected');
function li(parts) {
  const node = (tag, cls, kids) => ({ nodeType: 1, tagName: tag, className: cls || '', firstChild: null, nextSibling: null, _k: kids });
  const txt = v => ({ nodeType: 3, nodeValue: v, nextSibling: null });
  const link = (p, kids) => { for (let i = 0; i < kids.length; i++) { kids[i].nextSibling = kids[i + 1] || null; if (kids[i]._k) link(kids[i], kids[i]._k); } p.firstChild = kids[0] || null; return p; };
  return link(node('LI'), parts.map(([t, c, v]) => t === '#' ? txt(v) : node(t, c, [txt(v)])));
}
ok(T.text(li([['STRONG', 'quien', 'You · '], ['SPAN', '', 'abre  Settings']])) === 'abre Settings', 'copy drops the speaker label');
ok(T.text(li([['P', '', 'Hello there.'], ['BUTTON', 'talk-copy', 'Copy']])) === 'Hello there.', 'copy drops its own button');
ok(T.text(li([['#', '', ' streamed '], ['P', '', 'answer ']])) === 'streamed answer', 'copy reads the whole streamed text');
console.log('talk_clean ' + n + '/' + n + ' PASS');
