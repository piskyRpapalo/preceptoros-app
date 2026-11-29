"""Notebook operational projection · read-only fixed files, no scheduler, no signing.

The CLI builders publish sanitized observations to <casa>/notebook/ only after their
own permissions and evidence checks. This reader never scans worktrees or executes
jobs. State is OBSERVED (a declared recent heartbeat), STALE, or NO_DATA,
never 'running process verified'. Proposed schemas are not Babel contracts.
"""
from __future__ import annotations

import datetime as dt
import json
import re
from pathlib import Path

MAX_AGENTS = 12
_LIMIT = {"agents": 8192, "wbr": 4096, "mbr": 4096, "receipts": 8320, "bench": 8448}
_ID = re.compile(r"^[a-z0-9][a-z0-9._-]{0,39}$")
_SHA = re.compile(r"^[0-9a-f]{64}$")
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$")


def _utc(value):
    if not isinstance(value, str) or not _DATE.fullmatch(value):
        return None
    try:
        stamp = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
        return stamp
    except ValueError:
        return None


def _symlink_in_path(path):
    """Reject a symbolic link in any existing path component, including ancestors.

    This closes ordinary ancestor-alias bypasses. A hostile concurrent path
    replacement remains outside this check's guarantee: it is not an openat gate.
    """
    path = Path(path).absolute()
    return any(part.is_symlink() for part in (path, *path.parents))


def _load(directory, name):
    """Fixed basename only; no symlinks, duplicated keys or oversized records."""
    path = directory / (name + ".json")
    try:
        if _symlink_in_path(path):
            return None, "symlink_forbidden"
        if not path.is_file():
            return None, "file_missing"
        if path.stat().st_size > _LIMIT[name]:
            return None, "file_oversized"
        raw = path.read_bytes()
        if len(raw) > _LIMIT[name]:
            return None, "file_oversized"
        def unique(items):
            value = {}
            for key, val in items:
                if key in value:
                    raise ValueError("duplicate_key")
                value[key] = val
            return value
        obj = json.loads(raw.decode("utf-8"), object_pairs_hook=unique)
        return (obj, None) if isinstance(obj, dict) else (None, "invalid_object")
    except (OSError, UnicodeError, ValueError, RecursionError):
        return None, "invalid_json"


def _short(value, max_len):
    if not isinstance(value, str) or not 1 <= len(value) <= max_len:
        return None
    if any(ord(char) < 32 or ord(char) == 127 for char in value):
        return None
    return value


def _agents(obj, now):
    if not isinstance(obj, dict) or obj.get("schema") != "preceptoros.notebook-agents/0":
        return [], "schema_invalid"
    rows = obj.get("agents")
    if not isinstance(rows, list) or len(rows) > MAX_AGENTS:
        return [], "agent_list_invalid"
    result, seen = [], set()
    for row in rows:
        if not isinstance(row, dict):
            return [], "agent_invalid"
        agent_id = row.get("id")
        name = _short(row.get("name"), 48)
        role = _short(row.get("role"), 64)
        if not isinstance(agent_id, str) or not _ID.fullmatch(agent_id) or agent_id in seen or not name or not role:
            return [], "agent_invalid"
        seen.add(agent_id)
        seen_at = _utc(row.get("last_seen"))
        receipt = row.get("receipt_sha256")
        if not isinstance(receipt, str) or not _SHA.fullmatch(receipt):
            return [], "receipt_invalid"
        if seen_at is None:
            status, cause = "NO_DATA", "invalid_last_seen"
        else:
            age = (now - seen_at).total_seconds()
            status, cause = ("NO_DATA", "future_timestamp") if age < 0 else (
                ("OBSERVADO", "recent_declared_heartbeat") if age <= 600 else
                ("STALE", "declared_heartbeat_expired"))
        result.append({"id": agent_id, "name": name, "role": role,
                       "last_seen": row.get("last_seen"), "status": status,
                       "cause": cause, "receipt_sha256": receipt})
    return sorted(result, key=lambda x: x["id"]), None


def _report(obj, name, now):
    report = {"kind": name.upper(), "status": "NO_DATA", "cause": "file_missing"}
    if obj is None:
        return report
    if obj.get("schema") != "preceptoros." + name + "/1":
        report["cause"] = "schema_invalid"
        return report
    period = _short(obj.get("period"), 16)
    summary = _short(obj.get("summary"), 420)
    stamp = _utc(obj.get("measured_at"))
    sha = obj.get("receipt_sha256")
    if not period or not summary or stamp is None or not isinstance(sha, str) or not _SHA.fullmatch(sha):
        report["cause"] = "fields_invalid"
        return report
    if (now - stamp).total_seconds() < 0:
        report["cause"] = "future_timestamp"
        return report
    return {"kind": name.upper(), "status": "DECLARADO",
            "cause": "origin_receipt_not_independently_verified",
            "period": period, "summary": summary,
            "measured_at": obj["measured_at"], "receipt_sha256": sha}


def _receipts(obj, now):
    """Command receipts (producer: notebook_receipts.py). Every row is re-checked here: fields, its own fingerprint,
    and its state from `now` (the file's state was true when written, not now). A receipt says a command ran and how
    it ended; it never says the output was right."""
    import notebook_receipts as P
    if not isinstance(obj, dict) or obj.get("schema") != P.SCHEMA or not isinstance(obj.get("receipts"), list):
        return [], "schema_invalid"
    rows = []
    for raw in obj["receipts"][-P.MAX_RECEIPTS:]:
        if not isinstance(raw, dict):
            return [], "receipt_invalid"
        record = {"measured_at": raw.get("measured_at"), "tool": raw.get("tool"), "cmd_sha": raw.get("cmd_sha")}
        if (P._utc(record["measured_at"]) is None or not isinstance(record["tool"], str)
                or not P._TOOL.fullmatch(record["tool"]) or not isinstance(record["cmd_sha"], str)
                or not P._CMD_SHA.fullmatch(record["cmd_sha"])):
            return [], "receipt_invalid"
        for name, (low, high) in P._INTS.items():
            value = raw.get(name)
            if type(value) is not int or not low <= value <= high:
                return [], "receipt_invalid"
            record[name] = value
        record.update(P.optional({"voice": raw.get("voice"), "denied": raw.get("denied")}))
        record["result"] = P.result(record)
        if raw.get("result") != record["result"] or raw.get("receipt_sha256") != P._digest(record):
            return [], "receipt_fingerprint_mismatch"
        record["receipt_sha256"] = raw["receipt_sha256"]
        record["status"], record["cause"] = P._state(record, now, frozenset())
        rows.append(record)
    return rows, None if rows else "no_valid_receipt"


def _bench(obj):
    """Lab benchmark runs (producer: lab_bench.py). The projection's own fingerprint is recomputed; the runs keep
    the producer's checks (receipt fingerprint and comparison key, each RECHECKED or MISMATCH)."""
    import lab_bench as B
    if not isinstance(obj, dict) or obj.get("schema") != B.SCHEMA or not isinstance(obj.get("runs"), list):
        return [], "schema_invalid", None
    if obj.get("projection_sha256") != B.projection_fingerprint(obj["runs"]):
        return [], "projection_fingerprint_mismatch", None
    runs = [r for r in obj["runs"] if isinstance(r, dict) and isinstance(r.get("sentence"), str)][-B.MAX_RUNS:]
    return runs, None if runs else "no_valid_bench_receipt", obj.get("observed_at")


def _shared_source_ref(agents, reports, receipts, bench, agent_cause, receipts_cause, bench_cause, superbot):
    """Stable identity of the projected source RECEIPTS, not an auth signature.

    Ignore read-time clocks and transient STALE labels. Two owner clients can
    compare this digest to see whether they read the same receipt revision;
    it never proves that both read from the same authorized host or LIVE work.
    """
    import hashlib
    body = {
        "agents": [a.get("receipt_sha256") for a in agents],
        "reports": [(r.get("kind"), r.get("receipt_sha256"), r.get("cause")
                     if r.get("receipt_sha256") is None else None) for r in reports],
        "commands": [r.get("receipt_sha256") for r in receipts],
        "benchmarks": [(r.get("fingerprint"), r.get("receipt")) for r in bench],
        "absence": [agent_cause, receipts_cause, bench_cause],
        "superbot": {"state": superbot["state"], "cause": superbot["cause"],
                     "runs": [(r["run_id"], r["recorded_state"], r["receipt_ref"])
                              for r in superbot["runs"]]},
    }
    raw = json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _superbot_runs(root):
    """Project the existing local run ledger, not relay liveness or task success."""
    import os
    import stat
    import superbot_relevo as S

    def unavailable(cause):
        return {"state": "NO_DATA", "cause": cause, "runs": [],
                "source": "superbot_run_ledger"}

    directory = Path(root) / "superbot" / "runs"
    try:
        if _symlink_in_path(directory):
            return unavailable("symlink_forbidden")
        for folder in (directory.parent, directory):
            mode = folder.lstat()
            if (not stat.S_ISDIR(mode.st_mode) or mode.st_uid != os.geteuid()
                    or mode.st_mode & 0o077):
                return unavailable("run_ledger_not_private")
        # Bound the existing reader before calling it; never read a linked,
        # nonprivate or oversized run. This is not a concurrent openat fence.
        expected = []
        with os.scandir(directory) as entries:
            for n, entry in enumerate(entries, 1):
                if n > 128:
                    return unavailable("run_ledger_budget_exceeded")
                if not entry.name.startswith("sb-") or not entry.name.endswith(".json"):
                    continue
                run_id = entry.name[:-5]
                if not S.RUN_ID.fullmatch(run_id):
                    return unavailable("run_ledger_entry_invalid")
                expected.append(run_id)
                info = entry.stat(follow_symlinks=False)
                if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.geteuid()
                        or info.st_mode & 0o077 or info.st_nlink != 1
                        or not 0 < info.st_size <= 65536):
                    return unavailable("run_ledger_entry_invalid")
        raw = S.notebook(Path(root))
        if (raw.get("schema") != "preceptoros.superbot-runs/1"
                or not isinstance(raw.get("runs"), list) or len(raw["runs"]) > 20):
            return unavailable("run_projection_invalid")
        # The existing reader may omit malformed JSON; a partial ledger must
        # not be reported as a complete recent projection.
        if [r.get("run_id") for r in raw["runs"]] != sorted(expected)[-20:]:
            return unavailable("run_projection_incomplete")
        rows = []
        seen = set()
        for row in raw["runs"]:
            run_id, state = row.get("run_id"), row.get("state")
            if (not isinstance(run_id, str) or not S.RUN_ID.fullmatch(run_id)
                    or run_id in seen or state not in {"AUTHORIZED", "DISPATCHED", "RUNNING",
                        "RESULT", "FAILED", "REJECTED", "OUTCOME_UNKNOWN"}):
                return unavailable("run_projection_invalid")
            seen.add(run_id)
            receipt = row.get("receipt")
            ref = None
            if receipt is not None:
                if (not isinstance(receipt, dict) or receipt.get("source") != "cli_relevo"
                        or receipt.get("op_id") != run_id or type(receipt.get("seq")) is not int
                        or receipt["seq"] <= 0
                        or (_utc(receipt.get("ts")) is None and not
                            (state == "OUTCOME_UNKNOWN" and "ts" not in receipt))
                        or not isinstance(receipt.get("sha256"), str)
                        or not _SHA.fullmatch(receipt["sha256"])):
                    return unavailable("run_receipt_reference_invalid")
                ref = {k: receipt[k] for k in ("source", "op_id", "seq", "sha256")}
                ref["ts"] = receipt.get("ts")
            if state == "RESULT" and ref is None:
                return unavailable("run_receipt_reference_missing")
            rows.append({"run_id": run_id, "recorded_state": state, "receipt_ref": ref,
                         "state": "DECLARADO", "cause": "execution_not_independently_verified",
                         "sentence": "Superbot run %s: recorded %s; task success not verified." % (run_id, state)})
    except FileNotFoundError:
        return unavailable("run_ledger_missing")
    except (OSError, ValueError, TypeError, KeyError, AttributeError, RecursionError):
        return unavailable("run_ledger_unreadable")
    if not rows:
        return unavailable("no_recorded_runs")
    return {"state": "DECLARADO", "cause": "local_run_ledger_not_live",
            "runs": rows, "source": "superbot_run_ledger"}


def read(root, now=None):
    """Sanitized projection for the APP. No process-live or signing claims."""
    now = now or dt.datetime.now(dt.timezone.utc)
    directory = Path(root) / "notebook"
    agents_obj, agents_error = _load(directory, "agents")
    agents, agent_cause = _agents(agents_obj, now) if agents_obj is not None else ([], agents_error)
    reports = []
    for name in ("wbr", "mbr"):
        obj, error = _load(directory, name)
        report = _report(obj, name, now)
        if obj is None:
            report["cause"] = error
        reports.append(report)
    receipts_obj, receipts_error = _load(directory, "receipts")
    receipts, receipts_cause = _receipts(receipts_obj, now) if receipts_obj is not None else ([], receipts_error)
    bench_obj, bench_error = _load(directory, "bench")
    bench, bench_cause, bench_at = _bench(bench_obj) if bench_obj is not None else ([], bench_error, None)
    superbot = _superbot_runs(root)
    return {"schema": "preceptoros.notebook-readonly/0",
            "observed_at": now.isoformat().replace("+00:00", "Z"),
            "agents": agents, "agents_status": "DECLARADO" if agents_obj is not None and agent_cause is None else "NO_DATA",
            "agents_cause": agent_cause, "reports": reports,
            "receipts": receipts, "receipts_cause": receipts_cause,
            "superbot": superbot,
            "bench": bench, "bench_cause": bench_cause, "bench_observed_at": bench_at,
            "shared_source_ref": _shared_source_ref(agents, reports, receipts, bench,
                                                    agent_cause, receipts_cause, bench_cause, superbot)}
