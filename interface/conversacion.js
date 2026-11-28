
(function (root) {
  "use strict";
  const doc = root.document;
  const kinds = { person: "person", private: "private", "rack-cli": "rack CLI", sensor: "sensor (not a model)",
    external: "external", door: "door (not a model)", unknown: "unknown voice" };
  let seen=0,routes={},names={},busy=false,timer=null,readGeneration=0,pendingSend=null,sendBusy=false;
  function paintInterlocutor() {
    const container=doc.getElementById("conv-interlocutor");
    const glyph=doc.getElementById("conv-interlocutor-glyph");
    const name = doc.getElementById("conv-interlocutor-name");
    const type = doc.getElementById("conv-interlocutor-type");
    if (!container || !glyph || !name || !type) return;
    glyph.textContent = "●";
    name.textContent = "Conversation";
    type.textContent = "Choose an available model above, or use Mini Orchestrator offline.";
    container.dataset.state = "NO_DATA";
    container.dataset.acho = "NO_DATA";
    container.dataset.cause = "model_reply_not_verified";
  }
  function clearOwnerProjection() {
    ++readGeneration;
    pendingSend = null;
    seen=0;routes={};names={};
    const list = doc.getElementById("hilo");
    if (list) [...list.querySelectorAll('li[data-owner-thread="true"]')].forEach((row) => row.remove());
  }
  function chip(m) {
    const span = doc.createElement("span");
    span.className = "quien quien-" + (kinds[m.kind] ? m.kind : "unknown");
    span.textContent = m.name + " · " + (kinds[m.kind] || kinds.unknown) + (m.to ? " → " + (names[m.to] || m.to) : "");
    return span;
  }
  function provenance(m) {
    if (!m || m.kind === "person") return "";
    if (typeof m.model === "string" && m.model) return "model · " + m.model;
    if (m.kind === "door" || m.kind === "sensor") return "not a model";
    return "model not recorded";
  }
  function row(m) {
    const li = doc.createElement("li");
    li.dataset.n = String(m.n);
    li.dataset.ownerThread = "true";
    li.className = "hilo-msg" + (m.kind === "person" ? " mio" : "");
    li.appendChild(chip(m));
    const words = doc.createElement("span");
    words.className = "hilo-texto";
    words.textContent = m.text + (m.cut ? " …" : "");
    li.appendChild(words);
    const meta = doc.createElement("span");
    meta.className = "hilo-meta";
    meta.textContent = m.t.replace("T", " ").replace("Z", " UTC") + " · ";
      const evidencia = root.PreceptorEvidence ? root.PreceptorEvidence.make(doc, m.seal) : doc.createTextNode(String(m.seal || "NO_DATA"));
    meta.appendChild(evidencia);
    const prov=provenance(m);
    if(prov){const who=doc.createElement("span");who.className="hilo-prov";who.textContent=" · "+prov;meta.appendChild(who);}
    root.PreceptorEvidence?.talkMeta?.(meta,m);
    li.appendChild(meta);
    (Array.isArray(m.sources) ? m.sources : []).forEach((s) => {
      const src = doc.createElement("span");
      src.className = "hilo-fuente";
      src.textContent = "source " + s;
      li.appendChild(src);
    });
    return li;
  }
  function say(el, text) { if (el && el.textContent !== text) el.textContent = text; }
  function paintDestinations(list) {
    const out = doc.getElementById("conv-destinos");
    if (!out || !Array.isArray(list)) return;
    const tags = (f) => list.filter(f).map((d) => "@" + d.id).join(" ");
    say(out, "Answers here: " + tags((d) => d.route === "station") +
      " · Reads the thread: " + tags((d) => d.route === "thread") +
      " · Unavailable: " + tags((d) => !d.addressable));
    out.dataset.state = "MEASURED";
    out.dataset.cause = "source_thread_destinations";
    const detail = doc.getElementById("talk-diagnostics-thread");
    if (detail) detail.textContent = list.some((d) => !d.addressable) ? "NO_DATA(destination_transport_unavailable)" : "MEASURED(thread_destinations_read)";
    out.title = list.map((d) => "@" + d.id + ": " + d.transport).join("\n");
  }
  async function sync(opts) {
    if (root.PreceptorProfile !== "private_rack") {
      clearOwnerProjection();
      const line = doc.getElementById("conv-destinos");
      say(line, "Personal profile: the private rack conversation was not read.");
      if (line) { line.dataset.state = "NO_DATA"; line.dataset.acho = "silent"; line.dataset.cause = "personal_profile_shared_thread_denied"; }
      const detail = doc.getElementById("talk-diagnostics-thread");
      if (detail) detail.textContent = "NO_DATA(personal_profile_shared_thread_denied)";
      return { state: "NO_DATA", cause: "personal_profile_shared_thread_denied" };
    }
    if (busy) return null;
    busy = true;
    const generation = readGeneration;
    const list=doc.getElementById("hilo"),status=doc.getElementById("conv-destinos");
    try {
      const r=await fetch("/api/conversacion?desde="+seen,{ cache: "no-store" });
      const d=await r.json();
      if (generation !== readGeneration || root.PreceptorProfile !== "private_rack") {
        clearOwnerProjection();
        return { state: "NO_DATA", cause: "owner_thread_view_invalidated" };
      }
      if (!r.ok || !d || d.schema !== "preceptoros.multipreceptor/1") throw new Error("shape");
      routes={};names={};
      (d.destinations || []).forEach((x) => { routes[x.id] = x.route; names[x.id] = x.name; });
      paintDestinations(d.destinations);
      paintInterlocutor();
      if (root.PreceptorNotebook && root.PreceptorNotebook.talkStates) root.PreceptorNotebook.talkStates(d.destinations);
      if (d.state !== "MEASURED") {
        say(status, "NO_DATA: " + String(d.cause || "the shared thread could not be read").replace(/_/g, " ") + ".");
        return d;
      }
      const drafts = opts && opts.replaceLocal ? [...list.querySelectorAll('li.local[data-owner-thread="true"]')] : [];
      const draftWords = drafts.map((li) => li.textContent);
      drafts.forEach((li) => li.remove());
      const fresh = (d.messages || []).filter((m, i, rows) => Number.isSafeInteger(m.n) && m.n > seen &&
        rows.findIndex((other) => other.n === m.n) === i && !list.querySelector('li[data-n="' + m.n + '"]'));
      if (fresh.length) {
        list.setAttribute("aria-busy", "true");
        if (seen === 0 && d.hidden > 0) {
          const li = doc.createElement("li");
          li.className = "hilo-meta";
          li.dataset.ownerThread = "true";
          li.textContent = d.hidden + " earlier messages are in the thread and not shown here.";
          list.appendChild(li);
        }
        fresh.forEach((m) => {
          const li = row(m);
          const k = m.text ? draftWords.findIndex((w) => w.includes(m.text)) : -1;
          if (k >= 0) { draftWords.splice(k, 1); li.setAttribute("aria-live", "off"); li.dataset.copyOf = "draft"; }
          list.appendChild(li);
        });
        list.removeAttribute("aria-busy");
        if(!list.contains(doc.activeElement))list.lastElementChild.scrollIntoView({block:"end"});
      }
      seen = Math.max(seen, d.last || 0);
      return d;
    } catch {
      if (generation !== readGeneration || root.PreceptorProfile !== "private_rack") {
        clearOwnerProjection();
        return { state: "NO_DATA", cause: "owner_thread_view_invalidated" };
      }
      say(status, "NO_DATA: the shared thread did not answer; your words stay in this window only.");
      return null;
    } finally {
      busy = false;
    }
  }
  async function send(para, texto) {
    // A personal_mvp
    if (root.PreceptorProfile !== "private_rack") clearOwnerProjection();
    if (root.PreceptorProfile !== "private_rack") {
      return { ok: false, cause: "personal_profile_shared_thread_denied" };
    }
    if (sendBusy) return { ok: false, cause: "owner_request_in_flight", uncertain: true };
    if (pendingSend && (pendingSend.para !== para || pendingSend.texto !== texto))
      return { ok: false, cause: "owner_request_unresolved", uncertain: true };
    if (!pendingSend) {
      try {
        const bytes = root.crypto.getRandomValues(new Uint8Array(16));
        pendingSend = { para, texto, id: "app-" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("") };
      } catch {
        return { ok: false, cause: "secure_random_unavailable" };
      }
    }
    const id=pendingSend.id,generation=readGeneration;
    sendBusy = true;
    try {
      const r = await fetch("/api/conversacion", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ para, texto, request_id: id }) });
      const d = await r.json();
      if (generation !== readGeneration || root.PreceptorProfile !== "private_rack") {
        clearOwnerProjection();
        return { ok: false, cause: "owner_thread_view_invalidated", uncertain: true };
      }
      if (r.ok && d && d.state === "DELIVERED_TO_THREAD" && d.request_id === id && Number.isSafeInteger(d.n)) {
        pendingSend = null;
        return { ok: true, n: d.n };
      }
      const conflict=r.status===409&&d?.cause==="request_id_conflict";
      const denied=r.status===409&&["no_transport","use_station_door"].includes(d?.cause);
      const uncertain=r.ok||r.status>=500||(r.status===409&&!denied);
      if(conflict||denied||!uncertain) pendingSend=null;
      return {ok:false,cause:d?.cause||"receipt_unverified",uncertain,conflict};
    } catch {
      if (generation!==readGeneration || root.PreceptorProfile!=="private_rack") {
        clearOwnerProjection();
        return {ok:false,cause:"owner_thread_view_invalidated",uncertain:true};
      }
      return {ok:false,cause:"conversation_transport_unavailable",uncertain:true};
    } finally {
      sendBusy = false;
    }
  }
  function watch(panel) {
    if (timer) return;
    timer = root.setInterval(() => {
      if (!doc.hidden && panel && !panel.hidden) sync();
    }, 20000);
  }
  if (doc && doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", paintInterlocutor);
  } else if (doc) {
    paintInterlocutor();
  }
  root.PreceptorConversacion = Object.freeze({ sync, send, watch, routes: () => Object.assign({}, routes),
    name: (id) => names[id] || id, provenance, paintInterlocutor });
  if (typeof module === "object" && module.exports) module.exports = { provenance };
})(typeof window !== "undefined" ? window : globalThis);
