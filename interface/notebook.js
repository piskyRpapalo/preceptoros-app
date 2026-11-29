/* Read-only receipt projection shared by Operations Data (documents/reviews)
 * and Lab (loop measurements). One source per fact, no duplicate storage.
 * Existing agents in Harness are prompt styles, not processes; never call them live.
 * No arbitrary remote fetch, eval, signer, scheduler or local-store duplicate.
 */
(function (root) {
  "use strict";
  const translations = {
    es: {
      title: "Datos operativos", subtitle: "Documentos, planes y recibos con su fuente. Los bucles se consultan en Lab.",
      loading: "Leyendo los recibos locales…", refresh: "Actualizar lecturas",
      agents: "Agentes observados", loops: "Bucles del nodo", reports: "Revisiones",
      emptyAgents: "NO_DATA: censo de agentes ausente", emptyLoops: "NO_DATA: sensor de bucles sin lectura",
      error: "NO_DATA: servicio de Notebook no disponible", source: "Recibo", last: "Última observación",
      profile: "Observación declarada", lastLoop: "Última pasada", nextLoop: "Próxima pasada",
      timer: "Timer", wbr: "WBR · Semana", mbr: "MBR · Mes",
      declared: "Declarado; aún sin verificación independiente", unavailable: "NO_DATA",
      stale: "Dato antiguo", observed: "Observado; no se ha verificado el proceso",
      updated: "Lectura terminada. El estado pertenece a las fuentes, no a esta pantalla.",
      receipts: "Recibos de órdenes", receiptsNote: "Un recibo dice que una orden corrió y cómo terminó; no que su salida fuera correcta."
    },
    en: {
      title: "Operations Data", subtitle: "Documents, plans and operation receipts. Loop measurements live in Lab.",
      loading: "Reading local receipts…", refresh: "Refresh",
      agents: "Observed agents", loops: "Node loops", reports: "Reviews",
      emptyAgents: "NO_DATA: agent census missing", emptyLoops: "NO_DATA: loop sensor unavailable",
      error: "NO_DATA: Notebook service unavailable", source: "Receipt", last: "Last observation",
      profile: "Declared observation", lastLoop: "Last run", nextLoop: "Next run",
      timer: "Timer", wbr: "WBR · Week", mbr: "MBR · Month",
      declared: "Declared; independent verification pending", unavailable: "NO_DATA",
      stale: "Stale reading", observed: "Observed; running process unverified",
      updated: "Read complete. State belongs to sources, not this screen.",
      receipts: "Command receipts", receiptsNote: "A receipt says a command ran and how it ended; not that its output was right."
    }
  };
  function lang() {
    return /^es(?:-|$)/.test(typeof document !== "undefined" ? document.documentElement.lang : "es") ? translations.es : translations.en;
  }
  function clean(v, limit) { return typeof v === "string" && v.length <= limit ? v : ""; }
  function projectSuperbot(raw) {
    const unavailable = cause => ({ state: "NO_DATA", cause, runs: [],
      sentence: "Superbot: NO_DATA (" + cause + ").", acho: "empty" });
    const absent = ["run_ledger_missing", "run_ledger_not_private", "run_ledger_budget_exceeded",
      "run_ledger_entry_invalid", "run_projection_invalid", "run_projection_incomplete",
      "run_receipt_reference_invalid", "run_receipt_reference_missing",
      "run_ledger_unreadable", "no_recorded_runs", "symlink_forbidden"];
    if (!raw || raw.source !== "superbot_run_ledger" || !Array.isArray(raw.runs))
      return unavailable("superbot_projection_missing");
    if (raw.state === "NO_DATA" && raw.runs.length === 0)
      return unavailable(absent.includes(raw.cause) ? raw.cause : "run_projection_invalid");
    if (raw.state !== "DECLARADO" || raw.cause !== "local_run_ledger_not_live" ||
        !raw.runs.length || raw.runs.length > 20) return unavailable("run_projection_invalid");
    const seen = new Set(), runs = [];
    for (const row of raw.runs) {
      const id = row && row.run_id, recorded = row && row.recorded_state;
      if (typeof id !== "string" || !/^sb-[a-z0-9][a-z0-9-]{2,60}$/.test(id) ||
          seen.has(id) || !["AUTHORIZED", "DISPATCHED", "RUNNING", "RESULT", "FAILED",
            "REJECTED", "OUTCOME_UNKNOWN"].includes(recorded) ||
          row.state !== "DECLARADO" || row.cause !== "execution_not_independently_verified")
        return unavailable("run_projection_invalid");
      seen.add(id);
      const sentence = "Superbot run " + id + ": recorded " + recorded + "; task success not verified.";
      if (row.sentence !== sentence) return unavailable("run_projection_invalid");
      const r = row.receipt_ref;
      let receipt = null;
      if (r !== null) {
        if (!r || r.source !== "cli_relevo" || r.op_id !== id ||
            !Number.isSafeInteger(r.seq) || r.seq <= 0 || typeof r.sha256 !== "string" ||
            !/^[0-9a-f]{64}$/.test(r.sha256) ||
            !(r.ts === null ? recorded === "OUTCOME_UNKNOWN" :
              typeof r.ts === "string" && r.ts.length <= 40 &&
              /(?:Z|[+-]\d{2}:\d{2})$/.test(r.ts) && Number.isFinite(Date.parse(r.ts))))
          return unavailable("run_receipt_reference_invalid");
        receipt = { source: r.source, op_id: id, seq: r.seq, sha256: r.sha256, ts: r.ts };
      }
      if (recorded === "RESULT" && !receipt) return unavailable("run_receipt_reference_missing");
      runs.push({ id, recorded, state: "DECLARADO", cause: row.cause, sentence, receipt,
        acho: recorded === "OUTCOME_UNKNOWN" ? "uncertain" : "proposed" });
    }
    const unknown = runs.filter(row => row.recorded === "OUTCOME_UNKNOWN").length;
    return { state: "DECLARADO", cause: raw.cause, runs,
      sentence: "Superbot: " + runs.length + " recorded runs; " + unknown +
        " with OUTCOME_UNKNOWN; live execution not verified.",
      acho: unknown ? "uncertain" : "proposed" };
  }
  function projectNotebook(raw) {
    if (!raw || raw.schema !== "preceptoros.notebook-readonly/0" ||
        !Array.isArray(raw.agents) || !Array.isArray(raw.reports)) return null;
    return {
      status: clean(raw.agents_status, 20),
      cause: clean(raw.agents_cause, 72),
      agents: raw.agents.filter(a => a && typeof a === "object").slice(0, 12).map(a => ({
        id: clean(a.id, 40), name: clean(a.name, 48), role: clean(a.role, 64),
        status: ["OBSERVADO", "STALE", "NO_DATA"].includes(a.status) ? a.status : "NO_DATA",
        cause: clean(a.cause, 72), last: clean(a.last_seen, 40), receipt: clean(a.receipt_sha256, 64)
      })),
      reports: raw.reports.filter(r => r && typeof r === "object" && ["WBR", "MBR"].includes(r.kind)).slice(0, 2).map(r => ({
        kind: r.kind === "WBR" ? "WBR" : "MBR",
        status: r.status === "DECLARADO" ? "DECLARADO" : "NO_DATA",
        cause: clean(r.cause, 100), period: clean(r.period, 16),
        summary: clean(r.summary, 420), stamp: clean(r.measured_at, 40),
        receipt: clean(r.receipt_sha256, 64)
      })),
      superbot: projectSuperbot(raw.superbot),
      receiptsCause: clean(raw.receipts_cause, 72),
      receipts: (Array.isArray(raw.receipts) ? raw.receipts : []).filter(r => r && typeof r === "object").slice(-20).map(r => ({
        tool: clean(r.tool, 24), result: ["ok", "refused"].includes(r.result) ? r.result : "failed",
        voice: clean(r.voice, 24),
        status: ["DECLARED", "STALE"].includes(r.status) ? r.status : "NO_DATA", cause: clean(r.cause, 72),
        ms: Number.isSafeInteger(r.ms) ? r.ms : null, bytes: Number.isSafeInteger(r.out_bytes) ? r.out_bytes : null,
        stamp: clean(r.measured_at, 40), receipt: clean(r.receipt_sha256, 64)
      }))
    };
  }
  /* One rack source, many screens: same-origin APP reads its existing LAB
   * Notebook and Harness projections. Nothing is saved in browser Documents,
   * and timers/agent references are NEVER upgraded to running processes.
   * The native offline APK needs an authenticated owner bridge for remote reads. */
  function projectSharedRack(notebook, harness, now) {
    const valid = notebook && notebook.schema === "preceptoros.notebook-readonly/0" &&
      Array.isArray(notebook.bench) && Array.isArray(notebook.receipts) &&
      Array.isArray(notebook.agents);
    const loops = projectHarness(harness, now);
    if (!valid) return { state: "NO_DATA", cause: "notebook_source_unavailable",
      benchmarks: 0, receipts: 0, timers: 0, enabledTimers: 0,
      harnessCause: loops.cause, agentsState: "NO_DATA",
      processState: "NO_DATA", processCause: "live_process_binding_missing",
      observedAt: "", sourceRef: null };
    const available = notebook.bench.filter(r => r && typeof r === "object");
    const rows = loops.rows;
    return {
      state: "DECLARED", cause: "receipts_not_process_liveness",
      benchmarks: available.length, receipts: notebook.receipts.length,
      timers: rows.length, enabledTimers: rows.filter(x => x.active === true).length,
      harnessCause: loops.cause, agentsState: notebook.agents_status === "DECLARADO"
        ? "DECLARED" : "NO_DATA",
      processState: "NO_DATA", processCause: "live_process_binding_missing",
      observedAt: clean(notebook.observed_at, 40),
      sourceRef: typeof notebook.shared_source_ref === "string" && /^[0-9a-f]{64}$/.test(notebook.shared_source_ref)
        ? notebook.shared_source_ref : null
    };
  }

  function projectHarness(raw, now) {
    if (!raw || !Array.isArray(raw.bucles)) return { rows: [], cause: "sensor_invalid" };
    const measured = typeof raw.medido === "string" ? Date.parse(raw.medido) : NaN;
    if (raw.estado === "NO_DATA" || !Number.isFinite(measured) || measured > now ||
        now - measured > 300000) return { rows: [], cause: clean(raw.causa, 72) || "sensor_stale_or_missing" };
    return { rows: raw.bucles.slice(0, 24).filter(b => b && typeof b === "object").map(b => ({
      name: clean(b.unidad, 88) || "NO_DATA", last: clean(b.ultima, 80),
      next: clean(b.proxima, 80), cause: clean(b.causa, 72),
      result: clean(b.resultado, 60), active: b.activo === true ? true : b.activo === false ? false : null
    })), cause: null };
  }

  function elem(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function field(box, label, value) {
    box.append(elem("p", "notebook-fact", label + ": " + (value || "NO_DATA")));
  }
  function card(title, badge, description) {
    const article = elem("article", "notebook-card");
    const top = elem("div", "notebook-top");
    top.append(elem("h4", "", title));
    const status = elem("span", "notebook-status", badge);
    status.dataset.status = badge;
    top.append(status); article.append(top);
    if (description) article.append(elem("p", "notebook-fact", description));
    return article;
  }
  // The shared participant state (evidence_chip.js PreceptorEstado) joins the card's top line next to its own badge;
  // it reads only the typed row the card already shows, so the card and the state cannot disagree.
  function estado(c, rows, name) {
    const E = typeof window !== "undefined" && window.PreceptorEstado;
    if (!E || !c) return c;
    const top = c.querySelector(".notebook-top") || c;
    top.append(E.make(document, E.fromEvidence(rows), name));
    return c;
  }
  async function request(path) {
    const r = await fetch(path, { cache: "no-store", credentials: "same-origin" });
    if (!r.ok) throw new Error("http_" + r.status);
    return r.json();
  }
  async function load() {
    const panel = document.getElementById("panel-cuaderno");
    if (!panel) return;
    const t = lang();
    [
      ["notebook-title", t.title], ["notebook-subtitle", t.subtitle],
      ["notebook-refresh", t.refresh], ["notebook-agents-title", t.agents],
      ["notebook-reports-title", t.reports]
    ].forEach(([id, value]) => { const target = document.getElementById(id); if (target) target.textContent = value; });
    const button = document.getElementById("notebook-refresh");
    const status = document.getElementById("notebook-status");
    // Busy, never disabled: a disabled button drops the keyboard focus to the page (panel flow).
    if (button.getAttribute("aria-disabled") === "true") return;
    button.setAttribute("aria-disabled", "true");
    status.classList.remove("sr");
    status.textContent = t.loading;
    // Operations Data does not read or render Lab loops.
    let notes = null, rawNotes = null;
    try { rawNotes = await request("/api/notebook"); notes = projectNotebook(rawNotes); } catch { notes = null; }
    const aList = document.getElementById("notebook-agents");
    const rList = document.getElementById("notebook-reports");
    aList.replaceChildren(); rList.replaceChildren();
    if (notes && notes.agents.length) {
      notes.agents.forEach(a => {
        const label = a.status === "OBSERVADO" ? t.observed : a.status === "STALE" ? t.stale : t.unavailable;
        const c = estado(card(a.name, a.status, a.role + " · " + label), [{ source: "heartbeat", status: a.status, receipt: a.receipt, cause: a.cause }], a.name);
        field(c, t.last, a.last);
        field(c, t.source, a.receipt && a.receipt.slice(0, 16) + "…");
        if (a.cause) field(c, "Causa", a.cause);
        aList.append(c);
      });
    } else aList.append(card(t.emptyAgents, "NO_DATA", notes ? notes.cause : "notebook_endpoint_unavailable"));
    const reports = notes ? notes.reports : [
      { kind: "WBR", status: "NO_DATA", cause: "notebook_endpoint_unavailable" },
      { kind: "MBR", status: "NO_DATA", cause: "notebook_endpoint_unavailable" }
    ];
    reports.forEach(r => {
      const c = card(r.kind === "WBR" ? t.wbr : t.mbr, r.status, r.summary || r.cause);
      if (r.status === "DECLARADO") {
        field(c, "Periodo", r.period);
        field(c, t.last, r.stamp);
        field(c, t.source, r.receipt && r.receipt.slice(0, 16) + "…");
        field(c, "Verificación", t.declared);
      }
      rList.append(c);
    });
    const sb = notes ? notes.superbot : projectSuperbot(null);
    const xList = document.getElementById("notebook-receipts");
    if (xList) {
      xList.replaceChildren();
      const rows = notes ? notes.receipts : [];
      if (rows.length) {
        const last = rows[rows.length - 1];
        const c = estado(card(t.receipts + " · " + rows.length, last.status, t.receiptsNote),
          [{ source: "receipt", result: last.result, status: last.status, receipt: last.receipt }], (last.voice || "last") + " · " + last.tool);
        rows.slice(-6).reverse().forEach(r => c.append(elem("p", "notebook-fact",
          [r.stamp.replace("T", " ").replace("Z", " UTC"), (r.voice ? r.voice + " · " : "") + r.tool,
            r.result === "refused" ? "refused by the fence" : r.result, r.ms === null ? "NO_DATA" : r.ms + " ms",
            r.bytes === null ? "NO_DATA" : r.bytes + " B", r.status, r.receipt.slice(0, 12)].join(" · "))));
        xList.append(c);
      } else xList.append(card(t.receipts, "NO_DATA", notes ? notes.receiptsCause || "no_valid_receipt" : "notebook_endpoint_unavailable"));
      const summary = card("Superbot", sb.state, sb.sentence);
      summary.dataset.state = sb.state; summary.dataset.cause = sb.cause; summary.dataset.acho = sb.acho;
      xList.append(summary);
      sb.runs.forEach(row => {
        const c = card(row.id, row.state, row.sentence);
        c.dataset.state = row.state; c.dataset.recordedState = row.recorded;
        c.dataset.cause = row.cause; c.dataset.acho = row.acho;
        const more = elem("details", "notebook-more");
        more.append(elem("summary", "", "Receipt and references"));
        field(more, "Cause", row.cause);
        if (row.receipt) {
          field(more, "Receipt", row.receipt.sha256);
          field(more, "Sequence", String(row.receipt.seq));
          field(more, "Time", row.receipt.ts || "NO_DATA(receipt_timestamp_missing)");
        } else field(more, "Receipt", "NO_DATA(receipt_missing)");
        c.append(more); xList.append(c);
      });
    }
    await loadSharedRack(rawNotes);
    await loadTurns("notebook-turns", "notebook-turns-status", 12);
    await loadTasks("notebook-tasks", "notebook-tasks-status");
    // Existing panel flow speaks this same summary once on opening or refresh.
    status.textContent = (notes ? t.updated : t.error) + " " + sb.sentence;
    status.dataset.state = sb.state;
    status.dataset.cause = sb.cause;
    status.dataset.acho = sb.acho;
    status.classList.toggle("sr", Boolean(notes));
    button.removeAttribute("aria-disabled");
  }
  async function loadSharedRack(rawNotes) {
    const status = document.getElementById("notebook-rack-status");
    const processes = document.getElementById("notebook-rack-processes");
    const benchList = document.getElementById("notebook-rack-results");
    if (!status || !processes || !benchList) return null;
    let harness = null;
    try { harness = await request("/api/harness"); } catch { harness = null; }
    const p = projectSharedRack(rawNotes, harness, Date.now());
    status.dataset.state = p.state;
    status.dataset.cause = p.cause;
    status.dataset.acho = p.state === "NO_DATA" ? "silent" : "proposed";
    status.textContent = p.state === "NO_DATA"
      ? "NO_DATA: canonical rack LAB receipts unavailable (" + p.cause + ")."
      : "Rack LAB (read-only, same source): " + p.benchmarks + " recorded benchmark runs; " +
        p.receipts + " command receipts; " + p.timers + " timer entries (" + p.enabledTimers +
        " declared enabled). Timers are not running processes. " +
        "Harness: " + (p.harnessCause || "recent sensor") + ". " +
        "Receipt revision: " + (p.sourceRef ? p.sourceRef.slice(0, 16) + "…" : "NO_DATA(source_revision_missing)") +
        " (byte identity only; not an owner grant).";
    processes.dataset.state = "NO_DATA";
    processes.dataset.cause = p.processCause;
    processes.dataset.acho = "silent";
    processes.textContent = "NO_DATA: process activity and current goals have no independent PID-to-task witness. " +
      "Observed agents: " + p.agentsState + ". Refresh reads rack evidence; no documents are copied to this device.";
    await loadBench("notebook-rack-results", "notebook-rack-results-status", rawNotes);
    return p;
  }

  /* What happened to each request (meta-harness 01). One projection from /api/hexelion/turnos feeds the screen, the
   * screen reader and the machine: the card's words are the turn's `sentence` and `next`, its data-state is the
   * machine state, and the status line speaks only when the summary changed (no announcement on every refresh). */
  // Acho classes (autonomy parity): how a turn sounds, decided by turnos_hexelion with its sentence. Unknown -> empty.
  const achoClasses = ["ok", "needs_you", "unanswered", "fence", "exec_fail", "empty", "bridge_down", "uncertain", "proposed"];
  function acho(x) { const c = x && x.acho && x.acho.class; return achoClasses.includes(c) ? c : "empty"; }
  const turnStates = ["ANSWERED", "ANSWERED_UNVERIFIED", "LOCAL_SENSOR", "ACTED", "ACTION_REFUSED", "ACTION_UNVERIFIED", "NO_ANSWER", "REPLIED", "NO_REPLY_RECORDED"];
  function projectTurns(raw) {
    if (!raw || raw.schema !== "preceptoros.hexelion-turns/1" || !Array.isArray(raw.turns)) return null;
    return {
      state: raw.state === "MEASURED" ? "MEASURED" : "NO_DATA", cause: clean(raw.cause, 80),
      turns: raw.turns.filter(x => x && typeof x === "object" && Number.isSafeInteger(x.n)).slice(0, 12).map(x => ({
        n: x.n, state: turnStates.includes(x.state) ? x.state : "NO_DATA", asked: clean(x.asked_at, 24),
        by: clean(x.asked_by_name, 24), to: clean(x.to_name, 24), question: clean(x.question, 160),
        sentence: clean(x.sentence, 200), next: clean(x.next, 160), who: clean(x.answered_by_name, 24),
        evidence: clean(x.evidence, 60), cause: clean(x.cause, 80), answer: Number.isSafeInteger(x.answer_n) ? x.answer_n : null,
        acho: turnStates.includes(x.state) ? acho(x) : "empty"
      }))
    };
  }
  /* Talk says what this card says (autonomy parity): the chat reply carries the turn turnos_hexelion projected from the
   * thread, and this one function turns it into Talk's status line. Same state, same sentence, same cause as the card.
   * Missing, malformed or unknown: NO_DATA with its cause. Talk never words a result of its own. */
  function turnLine(raw) {
    const x = raw && typeof raw === "object" ? raw : null;
    if (!x || !Number.isSafeInteger(x.n)) {
      const cause = clean(x && x.cause, 80) || "turn_missing";
      return { state: "NO_DATA", n: null, cause, sentence: "", next: "", acho: "empty",
        line: "NO_DATA: this request has no projected turn (" + cause.replace(/_/g, " ") + "); the Notebook keeps the thread." };
    }
    const state = turnStates.includes(x.state) ? x.state : "NO_DATA";
    if (x.cut === "envelope" && state !== "NO_DATA") {
      return { state, n: x.n, cause: clean(x.cause, 80), sentence: "", next: "", acho: "empty",
        line: state + ": the full sentence did not fit this reply; the Notebook shows it for request " + x.n + "." };
    }
    const sentence = clean(x.sentence, 200), next = clean(x.next, 160);
    if (state === "NO_DATA" || !sentence) {
      return { state: "NO_DATA", n: x.n, cause: "turn_unreadable", sentence: "", next: "", acho: "empty",
        line: "NO_DATA: the turn for this request could not be read; the Notebook keeps the thread." };
    }
    return { state, n: x.n, cause: clean(x.cause, 80), sentence, next, acho: acho(x), line: next ? sentence + " " + next : sentence };
  }
  /* Delegated tasks (autonomy parity, task slice): the delegation journal's receipts told by tareas_hexelion. The Notebook only paints
   * them; it never claims, retries or authorises. Unknown states are NO_DATA; unknown Acho classes are empty. */
  const taskStates = ["DONE_CHECKED", "DONE_UNCHECKED", "NEEDS_YOUR_AUTHORIZATION", "FAILED", "CANCELLED", "OUTCOME_UNKNOWN", "NO_RESULT_RECORDED", "NO_DATA"];
  function projectTasks(raw) {
    if (!raw || raw.schema !== "preceptoros.hexelion-tasks/1" || !Array.isArray(raw.tasks)) return null;
    const tasks = raw.tasks.slice(0, 12).filter(x => x && typeof x === "object").map(x => {
      const state = taskStates.includes(x.state) ? x.state : "NO_DATA";
      const sentence = clean(x.sentence, 240), next = clean(x.next, 160);
      return { run: clean(x.run_id, 32) || "unnamed", state: sentence ? state : "NO_DATA", cause: clean(x.cause, 80),
        sentence: sentence || "NO_DATA: this task could not be read.", next, acho: state === x.state ? acho(x) : "empty",
        uncertainty: sentence && (state === "OUTCOME_UNKNOWN" || state === "NO_RESULT_RECORDED") ? uncertainty(x.uncertainty) : null,
        evidence: evidence(x.evidence) };
    });
    const needs = tasks.filter(x => x.state === "NEEDS_YOUR_AUTHORIZATION").length;
    const blocks = tasks.filter(x => x.state === "NO_RESULT_RECORDED" || x.state === "OUTCOME_UNKNOWN").length;
    // The fixed terms come once with the projection; without them no uncertainty details are shown.
    const terms = raw.uncertainty_terms || {};
    if (!(terms.ttl_seconds === 0 && terms.no_retry === true && terms.promotion === "NOT_AUTHORIZED")) tasks.forEach(x => { x.uncertainty = null; });
    // A zero is said only over a reading the host attested complete and every row of which was read here too
    // (the counters contract in tareas_hexelion). Otherwise the counts are "at least", and the cause is said with them.
    const c = raw.counters && typeof raw.counters === "object" ? raw.counters : null;
    const whole = raw.tasks.length <= 12 && tasks.length === raw.tasks.length && !tasks.some(x => x.state === "NO_DATA");
    const counted = raw.state === "MEASURED" && !!c && c.state === "MEASURED" && hex64(c.complete_ref) && whole;
    const countersCause = counted ? null : (c && c.state === "MEASURED" && raw.state !== "MEASURED" && (clean(raw.cause, 80) || "source_not_measured")) ||
      (c && c.state !== "MEASURED" && clean(c.cause, 80)) ||
      (c ? "rows_unreadable" : "counters_not_stated");
    return { state: raw.state === "MEASURED" ? "MEASURED" : "NO_DATA", cause: clean(raw.cause, 80), tasks, needs, blocks,
      counted, countersCause };
  }
  /* An uncertain task's host projection (LAB uncertainty-projection): shown, never acted on. Only exact refs and the
   * fixed terms are accepted; anything else hides the details (the sentence still says the outcome is unknown). */
  const hex64 = v => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
  // What a row's words rest on, in the receipt contract's words: MEASURED, SIMULATED or NO_DATA, and its full ref.
  const origins = ["MEASURED", "SIMULATED", "NO_DATA"];
  function evidence(e) {
    if (!e || typeof e !== "object" || !origins.includes(e.origin)) return "NO_DATA: no evidence named.";
    return e.origin + (hex64(e.ref) ? " · receipt " + e.ref : e.origin === "NO_DATA" ? "" : " · NO_DATA: receipt ref missing");
  }
  // A failed reading names who failed: an answer that is not a reading is not a silent server (accessibility proof).
  function failed(what, e) {
    const m = e && /^http_(\d{3})$/.exec(String(e.message || ""));
    return "NO_DATA: " + what + " could not be read (the app server " + (m ? "answered http " + m[1] : "did not answer") + ").";
  }
  const acknowledgements = ["HITL_REQUIRED", "HUMAN_ACKNOWLEDGED", "AUTHORITY_NOT_VERIFIED"];
  function uncertainty(u) {
    if (!u || typeof u !== "object" || !hex64(u.projection_ref) || !hex64(u.task_ref) ||
        !acknowledgements.includes(u.acknowledgement) || !u.reservation || typeof u.reservation !== "object") return null;
    const r = u.reservation;
    const reservation = r.state === "RETAINED" && Number.isInteger(r.tokens) ? "Retained: " + r.tokens + " tokens."
      : r.state === "NO_DATA" && clean(r.cause, 80) ? "NO_DATA: " + r.cause.replace(/_/g, " ") + "." : "";
    if (!reservation) return null;
    return { projection: u.projection_ref, task: u.task_ref, acknowledgement: u.acknowledgement, reservation,
      observed: clean(u.observed_at, 40) };
  }
  const words = (code) => String(code || "no cause given").replace(/_/g, " ");
  function taskSummary(p, why) {
    if (!p) return why || failed("the tasks", null);
    const unknown = "whether any other task needs you or blocks new work is unknown (" + words(p.countersCause) + ").";
    if (!p.tasks.length) {
      if (p.counted) return "Measured: no task needs you or blocks new work.";
      const said = p.cause && p.cause !== p.countersCause ? words(p.cause) + ", and " : "";
      return "NO_DATA: " + said + words(p.countersCause) + ". Whether any task needs you or blocks new work is unknown.";
    }
    const head = p.needs ? p.needs + (p.needs === 1 ? " task needs" : " tasks need") + " your authorization. " : "";
    const wait = p.blocks ? "New tasks wait: " + p.blocks + (p.blocks === 1 ? " claim has" : " claims have") +
      " no known result, and only the host can resolve " + (p.blocks === 1 ? "it" : "them") + ". " : "";
    const d = p.tasks.find(x => x.uncertainty);
    // An acknowledgement the host cannot verify leaves the decision with you, as the machine counts it.
    const yours = d && ["HITL_REQUIRED", "AUTHORITY_NOT_VERIFIED"].includes(d.uncertainty.acknowledgement);
    const decide = !d ? "" : (yours ? "Decision for you, task " : "Uncertain task ") +
      d.run + ": " + d.sentence + " " + d.next + " ";
    const clear = p.counted && !p.blocks && !p.needs ? "Measured: no task needs you or blocks new work. " : "";
    return wait + decide + head + clear + "Last task: " + p.tasks[0].sentence + (p.counted ? "" : " NO_DATA: " + unknown);
  }
  // A reading that started earlier never repaints over one that started later: the old is never shown as current.
  const asked = {};
  async function loadTasks(listId, statusId) {
    const list = document.getElementById(listId), status = document.getElementById(statusId);
    if (!list) return null;
    const mine = asked[listId] = (asked[listId] || 0) + 1;
    let p = null, why = null;
    try { p = projectTasks(await request("/api/hexelion/tareas")); } catch (e) { p = null; why = failed("the tasks", e); }
    if (asked[listId] !== mine) return null;
    list.replaceChildren();
    (p ? p.tasks : []).forEach(x => {
      const c = estado(card("Task " + x.run, x.state, x.sentence), [{ source: "task", state: x.state }], "Task " + x.run);
      c.dataset.state = x.state; c.dataset.acho = x.acho;
      if (x.next) field(c, "Next", x.next);
      // Compact first; the evidence and full references live one disclosure away, never cut.
      const more = elem("details", "notebook-more");
      more.append(elem("summary", "", "Receipt and references"));
      field(more, "Evidence", x.evidence);
      c.append(more);
      if (x.uncertainty) {
        field(more, "Projection", x.uncertainty.projection); field(more, "Task", x.uncertainty.task);
        field(more, "Acknowledgement (host)", x.uncertainty.acknowledgement);
        field(more, "Reservation", x.uncertainty.reservation); field(more, "Retry", "None: it will not run again.");
        field(more, "Memory promotion", "Not authorized."); field(more, "Read at", x.uncertainty.observed + " · valid for this reading only");
      }
      list.append(c);
    });
    const summary = taskSummary(p, why);
    // Empty: the status line already says so (no NO_DATA card repeating it).
    if (status && spoken[statusId] !== summary) { status.textContent = summary; spoken[statusId] = summary; }
    return p;
  }
  // Talk says the same summary as the Notebook. Its silence means one thing only: a measured reading in which nothing
  // waits on you or on the host. A failed or uncounted reading is said, never left as a quiet "all is well".
  async function talkTasks(statusId) {
    const status = document.getElementById(statusId);
    if (!status) return null;
    const mine = asked[statusId] = (asked[statusId] || 0) + 1;
    let p = null, why = null;
    try { p = projectTasks(await request("/api/hexelion/tareas")); } catch (e) { p = null; why = failed("the tasks", e); }
    if (asked[statusId] !== mine) return null;
    const text = p && p.counted && !p.blocks && !p.needs ? "" : taskSummary(p, why);
    if (spoken[statusId] !== text) { status.textContent = text; spoken[statusId] = text; }
    status.hidden = !text;
    const indicator = document.getElementById("talk-pending-indicator");
    if (indicator) {
      const label = p && p.needs > 0 ? "Needs you" : p && p.blocks > 0 ? "Blocked" : "";
      indicator.textContent = label;
      indicator.hidden = !label;
      indicator.dataset.state = label ? "OBSERVED" : "NO_INDICATOR";
    }
    return p;
  }
  function turnCard(x) {
    const when = x.asked.replace("T", " ").replace("Z", " UTC");
    const c = estado(card(x.by + " asked " + x.to + " · " + when, x.state, x.sentence), [{ source: "turn", state: x.state }], x.to);
    c.dataset.n = String(x.n); c.dataset.state = x.state; c.dataset.acho = x.acho;
    c.append(elem("p", "notebook-fact", "«" + x.question + "»"));
    field(c, "Answered by", x.who || "nobody recorded");
    field(c, "Evidence", x.evidence || "none");
    if (x.cause) field(c, "Cause", x.cause);
    field(c, "Thread", "message " + x.n + (x.answer ? " → " + x.answer : ""));
    c.append(elem("p", "notebook-fact notebook-next", x.next));
    return c;
  }
  const spoken = {};
  /* Lab benchmark runs (LAB bench-repro-01-v1, via lab_bench.py). Each card is one execution: the runner's
   * sentence, then the checks the app re-did and the fields nobody measured, each with its cause. */
  function benchCard(r) {
    const c = card((clean(r.model, 40) || "NO_DATA") + " · " + clean(r.date, 25).replace("T", " ").slice(0, 16) + " UTC",
      clean(r.state, 12) || "NO_DATA", clean(r.sentence, 420));
    c.dataset.receipt = clean(r.receipt, 16);
    estado(c, [{ source: "bench", attempted: r.attempted, failed: r.failed }], clean(r.model, 40) || "run");
    field(c, "Receipt fingerprint", clean(r.fingerprint, 12) + " · " + clean(r.receipt, 16));
    field(c, "Comparison key (controls only)", clean(r.comparison_key, 12));
    field(c, "Source", "commit " + (clean(r.commit, 12) || "NO_DATA") + " · runner " + (clean(r.runner, 12) || "NO_DATA"));
    field(c, "Model", (clean(r.model_digest, 12) || "NO_DATA") + (r.model_stable === true ? " · stable across samples" : " · stability NO_DATA"));
    (Array.isArray(r.samples) ? r.samples : []).slice(0, 4).forEach((x) => field(c, "Sample " + (x.attempt || "?"),
      (x.tokens_per_s == null ? "NO_DATA" : Number(x.tokens_per_s).toFixed(1) + " tokens/s") + " · wall " +
      (x.wall_ms == null ? "NO_DATA" : x.wall_ms + " ms") + " · load " + (x.load_ms == null ? "NO_DATA" : x.load_ms + " ms")));
    const missing = (Array.isArray(r.not_measured) ? r.not_measured : []).map((m) => clean(m.field, 24) + " (" + clean(m.cause, 60) + ")");
    if (missing.length) field(c, "Not measured", missing.join(", "));
    return c;
  }
  async function loadBench(listId, statusId, raw) {
    const list = document.getElementById(listId), status = document.getElementById(statusId);
    if (!list) return null;
    let d = raw;
    let why = null;
    if (!d) { try { d = await request("/api/notebook"); } catch (e) { d = null; why = failed("the benchmark reading", e); } }
    const runs = d && Array.isArray(d.bench) ? d.bench.filter((r) => r && typeof r === "object") : [];
    list.replaceChildren();
    let summary;
    if (!d) summary = why || failed("the benchmark reading", null);
    else if (!runs.length) summary = "NO_DATA: " + (clean(d.bench_cause, 72) || "no benchmark receipt read yet");
    else {
      runs.slice().reverse().forEach((r) => list.append(benchCard(r)));
      summary = runs.length + " run" + (runs.length === 1 ? "" : "s") + " from the Lab, fingerprints re-checked here. Read " +
        clean(d.bench_observed_at, 24).replace("T", " ").replace("Z", " UTC") + ". Each card says what was not measured.";
    }
    // Empty: the status line already says so; a card repeating it would be the same sentence twice.
    if (status && spoken[statusId] !== summary) { status.textContent = summary; spoken[statusId] = summary; }
    return runs;
  }
  async function loadLabLoops() {
    const target = document.getElementById("lab-loops");
    const status = document.getElementById("lab-loops-status");
    if (!target || !status) return;
    const t = lang();
    let reading;
    try {
      reading = projectHarness(await request("/api/harness"), Date.now());
    } catch {
      reading = { rows: [], cause: "harness_sensor_unreachable" };
    }
    target.replaceChildren();
    status.dataset.state = reading.rows.length ? "MEASURED" : "NO_DATA";
    status.dataset.cause = reading.cause || "recent_harness_sensor";
    status.dataset.acho = reading.rows.length ? "ok" : "silent";
    if (reading.rows.length) {
      reading.rows.forEach((loop) => {
        const c = estado(card(loop.name, t.timer, loop.result || t.profile),
          [{ source: "loop", fresh: true, result: loop.result }], loop.name);
        field(c, t.lastLoop, loop.last);
        field(c, t.nextLoop, loop.next);
        if (loop.cause) field(c, "Cause", loop.cause);
        target.append(c);
      });
      status.textContent = reading.rows.length + " recent loop" +
        (reading.rows.length === 1 ? "" : "s") + " observed. Check each receipt.";
    } else {
      status.textContent = "Loop readings unavailable. See cause in technical evidence.";
      target.append(card(t.emptyLoops, "NO_DATA", reading.cause));
    }
  }

  async function loadTurns(listId, statusId, limit, thread) {
    const list = document.getElementById(listId), status = document.getElementById(statusId);
    if (!list) return null;
    let p = null, why = null;
    try { p = projectTurns(await request("/api/hexelion/turnos" + (thread === "cli" ? "?thread=cli" : ""))); } catch (e) { p = null; why = failed("the requests", e); }
    list.replaceChildren();
    let summary;
    if (!p) summary = why || failed("the requests", null);
    else if (!p.turns.length) summary = "NO_DATA: " + (p.cause || (thread === "cli" ? "no agent has asked Hexelion yet" : "no request in the shared thread yet"));
    else {
      p.turns.slice(0, limit).forEach(x => list.append(turnCard(x)));
      const last = p.turns[0];
      summary = "Last request: " + last.by + " asked " + last.to + ". " + last.sentence;
    }
    // Empty: the status line already says so (no NO_DATA card repeating it).
    if (status && spoken[statusId] !== summary) { status.textContent = summary; spoken[statusId] = summary; }
    return p;
  }
  /* Talk · who is here. Talk reads only its thread; the Notebook, which already reads these sources, paints
   * each preceptor's state next to its name with the shared grammar (the same way talkTasks fills Talk). */
  // evidenceFor(id, notebook) -> the typed rows that may say what this preceptor is doing. Only a declared heartbeat
  // with the same id and the newest receipt written in its voice count. Speaking in this thread is NOT evidence of
  // work, so `last_spoke` never enters (Sovereign's rule: no state from an open conversation, no timers).
  function evidenceFor(id, nb) {
    if (!nb || nb.schema !== "preceptoros.notebook-readonly/0") return [{ source: "absent", cause: "notebook_unreadable" }];
    const rows = [];
    (Array.isArray(nb.agents) ? nb.agents : []).filter((a) => a && a.id === id).forEach((a) =>
      rows.push({ source: "heartbeat", status: a.status, receipt: a.receipt_sha256, cause: a.cause }));
    const mine = (Array.isArray(nb.receipts) ? nb.receipts : []).filter((r) => r && r.voice === id);
    const last = mine[mine.length - 1];
    if (last) rows.push({ source: "receipt", result: last.result, status: last.status, receipt: last.receipt_sha256 });
    return rows.length ? rows : [{ source: "absent", cause: "no heartbeat or receipt in this voice" }];
  }
  // talkStates(destinations) -> each preceptor's name with its state, from the Notebook projection (read-only).
  let statesAsked = 0;
  async function talkStates(list) {
    const out = document.getElementById("conv-estados"), E = root.PreceptorEstado;
    if (!out || !E || !Array.isArray(list)) return;
    const mine = ++statesAsked, people = list.filter((d) => d.addressable);
    if (!out.children.length) out.replaceChildren(...people.map((d) => item(d, E.fromEvidence([{ source: "loading" }]))));
    let nb = null;
    try { const r = await fetch("/api/notebook", { cache: "no-store" }); nb = r.ok ? await r.json() : null; } catch { nb = null; }
    if (mine !== statesAsked) return;
    out.replaceChildren(...people.map((d) => item(d, E.fromEvidence(evidenceFor(d.id, nb)))));
    function item(d, x) {
      const li = document.createElement("li");
      li.dataset.id = d.id;
      const n = document.createElement("span"); n.className = "conv-estado-nombre"; n.textContent = d.name;
      li.append(n, E.make(document, x, d.name));
      return li;
    }
  }

  function mount() {
    const refresh = document.getElementById("notebook-refresh");
    // Through the panel flow when the app shell is present, so a refresh speaks once like an opening.
    if (refresh) refresh.addEventListener("click", () => root.PreceptorPanelFlow ? root.PreceptorPanelFlow.load("cuaderno") : load().catch(() => {}));
  }
  const api = Object.freeze({ load, loadLabLoops, projectNotebook, projectHarness, projectTurns, turnLine, achoClasses, projectTasks, taskSummary, loadTasks, talkTasks, loadTurns, loadBench, projectSharedRack, loadSharedRack, evidenceFor, talkStates });
  root.PreceptorNotebook = api;
  if (typeof module === "object" && module.exports) module.exports = api;
  if (typeof document !== "undefined") mount();
})(typeof window === "object" ? window : globalThis);
