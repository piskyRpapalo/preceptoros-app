"use strict";
const assert = require("node:assert/strict");
const N = require("../interface/notebook.js");

const receipt = "a".repeat(64);
const fixture = {
  schema: "preceptoros.notebook-readonly/0",
  agents_status: "DECLARADO",
  shared_source_ref: receipt,
  agents_cause: null,
  agents: [{ id: "claude-1", name: "Claude", role: "Builder",
             status: "OBSERVADO", cause: "recent_declared_heartbeat",
             last_seen: "2026-11-11T10:00:00Z", receipt_sha256: receipt }],
  reports: [{ kind: "WBR", status: "DECLARADO",
              summary: "1 tested PR", period: "2026-W46",
              measured_at: "2026-11-11T10:00:00Z", receipt_sha256: receipt,
              cause: "origin_receipt_not_independently_verified" }]
};
const state = N.projectNotebook(fixture);
assert.equal(state.agents[0].status, "OBSERVADO");
assert.equal(state.reports[0].status, "DECLARADO");
assert.equal(state.reports[0].summary, "1 tested PR");
assert.equal(N.projectNotebook({ agents: [], reports: [] }), null);
assert.equal(N.projectNotebook({ ...fixture, agents: [{ ...fixture.agents[0], status: "LIVE" }] }).agents[0].status, "NO_DATA");

const now = Date.parse("2026-11-11T10:00:00Z");
const fresh = N.projectHarness({
  estado: "MEDIDO", medido: "2026-11-11T09:59:50Z",
  bucles: [{ unidad: "weekly", ultima: "yesterday", proxima: "tomorrow" }]
}, now);
assert.equal(fresh.rows.length, 1);
const stale = N.projectHarness({
  estado: "MEDIDO", medido: "2026-11-11T08:30:00Z", bucles: [{ unidad: "weekly" }]
}, now);
assert.equal(stale.rows.length, 0);
assert.equal(stale.cause, "sensor_stale_or_missing");
assert.equal(N.projectHarness(null, now).cause, "sensor_invalid");

const shared = N.projectSharedRack({
  ...fixture,
  observed_at: "2026-11-11T10:00:00Z",
  agents_status: "DECLARADO",
  bench: [{ state: "RECHECKED", sentence: "Fixture only" }],
  receipts: [{ status: "DECLARED", tool: "read" }]
}, {
  estado: "ok", medido: "2026-11-11T09:59:50Z",
  bucles: [
    { unidad: "daily", activo: true, resultado: "DECLARED" },
    { unidad: "weekly", activo: false, resultado: "NO_DATA" }
  ]
}, now);
assert.equal(shared.state, "DECLARED");
assert.equal(shared.sourceRef, receipt);
assert.equal(N.projectSharedRack({ ...fixture, shared_source_ref: "forged", bench: [], receipts: [] }, null, now).sourceRef, null);
assert.equal(shared.benchmarks, 1);
assert.equal(shared.receipts, 1);
assert.equal(shared.timers, 2);
assert.equal(shared.enabledTimers, 1);
assert.equal(shared.processState, "NO_DATA");
assert.equal(shared.processCause, "live_process_binding_missing");
assert.equal(shared.agentsState, "DECLARED");
assert.equal(N.projectSharedRack(null, null, now).state, "NO_DATA");
assert.equal(N.projectSharedRack({ ...fixture, bench: [] }, null, now).state, "NO_DATA");
const staleShared = N.projectSharedRack({
  ...fixture, bench: [], receipts: [], observed_at: "2026-11-11T10:00:00Z"
}, {
  estado: "ok", medido: "2026-11-11T08:30:00Z",
  bucles: [{ unidad: "expired", activo: true }]
}, now);
assert.equal(staleShared.timers, 0);
assert.equal(staleShared.harnessCause, "sensor_stale_or_missing");
assert.equal(staleShared.processState, "NO_DATA");

const run = { run_id: "sb-fixture", recorded_state: "OUTCOME_UNKNOWN", state: "DECLARADO",
  cause: "execution_not_independently_verified",
  sentence: "Superbot run sb-fixture: recorded OUTCOME_UNKNOWN; task success not verified.",
  receipt_ref: { source: "cli_relevo", op_id: "sb-fixture", seq: 18, sha256: receipt, ts: null, text: "private-console" },
  instruction: "private-task" };
const ledger = { source: "superbot_run_ledger", state: "DECLARADO", cause: "local_run_ledger_not_live", runs: [run] };
const sb = value => N.projectNotebook({ ...fixture, superbot: value }).superbot;
assert.equal(sb(undefined).state, "NO_DATA");
assert.equal(sb({ ...ledger, state: "NO_DATA", cause: "run_ledger_missing", runs: [] }).cause, "run_ledger_missing");
const actual = sb(ledger);
assert.equal(actual.runs[0].recorded, "OUTCOME_UNKNOWN");
assert.equal(actual.sentence, "Superbot: 1 recorded runs; 1 with OUTCOME_UNKNOWN; live execution not verified.");
assert.equal(actual.acho, "uncertain");
assert.equal(sb(undefined).sentence, "Superbot: NO_DATA (superbot_projection_missing).");
assert.equal(actual.runs[0].sentence, run.sentence);
assert.equal(actual.runs[0].acho, "uncertain");
assert.equal(actual.runs[0].receipt.ts, null);
assert.equal(actual.runs[0].receipt.seq, 18);
assert(!JSON.stringify(actual).includes("private-"));
assert.equal(sb({ ...ledger, runs: [run, run] }).state, "NO_DATA");
assert.equal(sb({ ...ledger, runs: [{ ...run, sentence: "Success!" }] }).state, "NO_DATA");
assert.equal(sb({ ...ledger, runs: [{ ...run, receipt_ref: { ...run.receipt_ref, op_id: "sb-other" } }] }).state, "NO_DATA");
const result = { ...run, recorded_state: "RESULT", sentence: "Superbot run sb-fixture: recorded RESULT; task success not verified." };
assert.equal(sb({ ...ledger, runs: [result] }).state, "NO_DATA");
assert.equal(sb({ ...ledger, runs: [{ ...result, receipt_ref: null }] }).state, "NO_DATA");
assert.equal(sb({ ...ledger, runs: [{ ...result, receipt_ref: { ...run.receipt_ref, ts: "2026-11-29T19:14:10Z" } }] }).runs[0].recorded, "RESULT");
assert.equal(sb({ ...ledger, runs: [{ ...run, state: "LIVE" }] }).state, "NO_DATA");
const known = sb({ ...ledger, runs: [{ ...result, receipt_ref: { ...run.receipt_ref, ts: "2026-11-29T19:14:10Z" } }] });
assert.equal(known.sentence, "Superbot: 1 recorded runs; 0 with OUTCOME_UNKNOWN; live execution not verified.");
assert.equal(known.acho, "proposed");

// A complete counter is not evidence of completeness when the source itself is NO_DATA.
const taskEnvelope = { schema: "preceptoros.hexelion-tasks/1", state: "NO_DATA",
  cause: "p2_mirror_not_built", tasks: [] };
const emptyTasks = N.projectTasks(taskEnvelope);
assert.equal(emptyTasks.counted, false);
assert(N.taskSummary(emptyTasks).includes("p2 mirror not built"));
const completeCounter = { state: "MEASURED", complete_ref: receipt };
const inconsistent = N.projectTasks({ ...taskEnvelope, counters: completeCounter });
assert.equal(inconsistent.counted, false);
assert.equal(inconsistent.countersCause, "p2_mirror_not_built");
assert(!N.taskSummary(inconsistent).includes("Measured: no task"));
const completeTasks = N.projectTasks({ ...taskEnvelope, state: "MEASURED", cause: null, counters: completeCounter });
assert.equal(completeTasks.counted, true);
assert.equal(N.taskSummary(completeTasks), "Measured: no task needs you or blocks new work.");
const badCounter = N.projectTasks({ ...taskEnvelope, state: "MEASURED", counters: { ...completeCounter, complete_ref: "forged" } });
assert.equal(badCounter.counted, false);
assert(N.taskSummary(badCounter).includes("NO_DATA"));

console.log("notebook_cases: OK (schema, status, loop freshness, fail-closed)");
