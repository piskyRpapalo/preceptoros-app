'use strict';
// v24 Talk first: the thin «All» row. Pure rules plus a minimal DOM: nodes are moved, never cloned.
const assert = require('node:assert/strict');
const T = require('../interface/talk_all.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(T.stays('talk-all') && T.stays('hex-avatar-voice'), 'All and the voice controls stay in the row');
ok(!T.stays('superbot-agent-disclosure') && !T.stays(''), 'every other tool goes under All');
ok(/^All\b/.test(T.label(false).aria) && /^All\b/.test(T.label(true).aria), 'accessible name begins with the visible word');
// Minimal DOM
function el(id) {
  const e = { id, children: [], parentNode: null, dataset: {}, attrs: {}, hidden: false, listeners: {},
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; },
    appendChild(c) { if (c.parentNode) { c.parentNode.children.splice(c.parentNode.children.indexOf(c), 1); } c.parentNode = this; this.children.push(c); return c; },
    insertBefore(c, ref) { c.parentNode = this; const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) { this.children.push(c); } else { this.children.splice(i, 0, c); } return c; },
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }, focus() { doc.focused = this; } };
  Object.defineProperty(e, 'nextSibling', { get() { const p = this.parentNode; return p ? p.children[p.children.indexOf(this) + 1] || null : null; } });
  return e;
}
const panel = el('panel-conversacion'), row = el('talk-actions'), all = el('talk-all'), voice = el('hex-avatar-voice'), model = el('talk-model-picker'), agents = el('superbot-agent-disclosure'), field = el('dicho');
panel.appendChild(row); [all, model, voice, agents].forEach(c => row.appendChild(c));
const ids = { 'talk-actions': row, 'talk-all': all, dicho: field };
const doc = { getElementById: id => ids[id] || null, createElement() { const d = el(''); setTimeout(() => {}, 0); return d; } };
const m = T.mount(doc); ids['talk-all-drawer'] = m.drawer;
ok(m && m.drawer.hidden === true, 'All is closed by default');
ok(row.children.map(c => c.id).join() === 'talk-all,hex-avatar-voice', 'thin row holds only All and voice');
ok(m.drawer.children[0] === model && m.drawer.children[1] === agents, 'the same tool nodes moved under All, order kept');
ok(all.attrs['aria-controls'] === 'talk-all-drawer' && all.attrs['aria-expanded'] === 'false', 'All announces what it controls and its state');
ok(T.mount(doc) === null, 'mount is idempotent: no second drawer');
all.listeners.click[0]({ stopImmediatePropagation() {} });
ok(m.drawer.hidden === false && all.attrs['aria-expanded'] === 'true', 'All opens the tools');
field.listeners.focus[0]();
ok(m.drawer.hidden === true && all.attrs['aria-expanded'] === 'false', 'writing closes All');
ok(m.drawer.children.includes(model), 'selections survive closing: the nodes stay in place');
all.listeners.click[0]({ stopImmediatePropagation() {} });
m.drawer.listeners.keydown[0]({ key: 'Escape', preventDefault() {} });
ok(m.drawer.hidden === true && doc.focused === all, 'Escape closes and returns focus to All');
m.drawer.listeners.click[0]();
ok(m.drawer.hidden === false && all.attrs['aria-expanded'] === 'true', 'a tool activated while closed opens All, so focus can return');
console.log('talk_all ' + n + '/' + n + ' PASS');
