"""Offline projection prototype for the existing PreceptorOS ENERGY snapshot."""

from contextlib import closing
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
import math
from pathlib import Path
import sqlite3
from textwrap import wrap


METRICS = {
    "battery_percentage": ("%", 0, 100),
    "solar_power_in": ("W", 0, None),
    "ac_power_in": ("W", 0, None),
    "ac_power_out": ("W", 0, None),
    "temperature": ("°C", None, None),
    "time_remaining": ("h", 0, None),
}


def project(snapshot, sample, *, now, max_age, missing_cause="ble_sample_missing"):
    """Add a BLE observation to a copy of an ENERGY snapshot for local review."""
    if not isinstance(now, datetime) or now.tzinfo is None or max_age <= timedelta(0):
        raise ValueError("now must be timezone-aware and max_age must be positive")

    stamp = None
    readings = None
    cause = missing_cause
    if sample is not None:
        cause = "ble_timestamp_invalid"
        try:
            instant = datetime.fromisoformat(sample["observed_at"])
            if instant.tzinfo is not None and instant <= now:
                stamp = instant.astimezone(timezone.utc).isoformat()
                if now - instant > max_age:
                    cause = "ble_sample_stale"
                elif isinstance(sample.get("readings"), dict):
                    readings = sample["readings"]
                else:
                    cause = "ble_readings_invalid"
        except (KeyError, TypeError, ValueError):
            pass

    metrics = {}
    for name, (unit, minimum, maximum) in METRICS.items():
        raw = readings.get(name) if readings is not None else None
        if not isinstance(raw, dict) or "value" not in raw:
            field_cause = cause if readings is None else "ble_field_missing"
        else:
            value = raw["value"]
            valid = (type(value) in (int, float) and abs(value) <= 1_000_000 and math.isfinite(value)
                     and raw.get("unit") == unit
                     and (minimum is None or value >= minimum)
                     and (maximum is None or value <= maximum))
            if valid:
                metrics[name] = {"estado": "MEDIDO", "valor": value, "unidad": unit}
                continue
            field_cause = "ble_field_invalid"
        metrics[name] = {"estado": "NO_DATA", "valor": None,
                         "unidad": unit, "causa": field_cause}

    measured = sum(m["estado"] == "MEDIDO" for m in metrics.values())
    anker = {
        "fuente": "anker_solix_ble",
        "observado_utc": stamp,
        "estado": ("MEDIDO" if measured == len(metrics) else
                   "PARCIAL" if measured else "NO_DATA"),
        "metricas": metrics,
    }
    if metrics["time_remaining"]["estado"] == "MEDIDO":
        anker["destino_tiempo_restante"] = "NO_DATA(charge_discharge_direction_unverified)"

    result = dict(snapshot)
    result["anker"] = anker
    result["bateria"] = {**metrics["battery_percentage"], "fuente": anker["fuente"]}
    result["solar"] = {**metrics["solar_power_in"], "fuente": anker["fuente"]}
    if measured and result["estado"] == "NO_DATA":
        result["estado"] = "PARCIAL"
    # The deployed voice renderer has fixed battery/solar copy. Regenerate
    # this field in the existing renderer when the provider is integrated.
    result.pop("texto", None)
    return result


def energy_structure(anker, wall):
    missing = {"estado": "NO_DATA", "causa": "wall_sample_missing"}
    return {
        "procedencia_topologia": {
            "pared_nous_anker_rack": "operator_confirmed",
            "solar": "NO_DATA(solar_physical_connection_unverified)",
            "bateria": "anker_internal",
        },
        "trayectos": [
            ["pared", "nous", "anker", "rack"],
            ["solar", "anker"],
            ["bateria_anker", "anker"],
        ],
        "nous": wall if wall is not None else missing,
        "bateria": {
            "observado_utc": anker["observado_utc"],
            "carga": anker["metricas"]["battery_percentage"],
            "temperatura_unidad": anker["metricas"]["temperature"],
            "origen_carga": {"estado": "NO_DATA", "causa": "battery_charge_origin_unverified"},
        },
        "entrada_ac": anker["metricas"]["ac_power_in"],
        "entrada_solar": anker["metricas"]["solar_power_in"],
        "salida_ac": anker["metricas"]["ac_power_out"],
        "observado_utc_anker": anker["observado_utc"],
    }


def from_store(base, database, *, now=None):
    """Reuse the local energy snapshot and read the latest HELIOS interval."""
    now = now or datetime.now(timezone.utc)
    try:
        uri = Path(database).resolve().as_uri() + "?mode=ro"
        with closing(sqlite3.connect(uri, uri=True, timeout=0.5)) as db:
            db.execute("BEGIN")
            state = db.execute(
                "SELECT status, cause, retry_s FROM collector_state WHERE singleton=1"
            ).fetchone()
            row = db.execute(
                "SELECT observed_utc, readings_json, interval_s, interval_wh_json, "
                "provenance_json FROM samples ORDER BY observed_utc DESC LIMIT 1"
            ).fetchone()
            has_wall = db.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='wall_samples'"
            ).fetchone()
            wall_row = (db.execute(
                "SELECT observed_utc, report_json FROM wall_samples "
                "ORDER BY observed_utc DESC LIMIT 1"
            ).fetchone() if has_wall else None)
            db.execute("COMMIT")
        sample = None
        cause = "ble_sample_missing"
        if state and state[0] == "MEASURED" and row:
            sample = {"observed_at": row[0], "readings": json.loads(row[1])}
        elif state:
            cause = state[1] or "ble_collector_waiting"
        result = project(base, sample, now=now, max_age=timedelta(seconds=120),
                         missing_cause=cause)
        anker = result["anker"]
        if row and anker["estado"] in {"MEDIDO", "PARCIAL"}:
            anker["intervalo_s"] = row[2]
            anker["intervalo_Wh_estimados"] = json.loads(row[3])
            anker["procedencia"] = json.loads(row[4])
        if state:
            anker["espera_s"] = state[2]
        wall = None
        if wall_row:
            stamp = datetime.fromisoformat(wall_row[0])
            if timedelta(0) <= now - stamp <= timedelta(seconds=120):
                wall = json.loads(wall_row[1])
            else:
                wall = {"estado": "NO_DATA", "causa": "meter_sample_stale",
                        "observado_utc": wall_row[0]}
            result["consumo"] = {"estado": "NO_DATA", "valor": None, "unidad": "W",
                                 "causa": wall["causa"], "fuente": "nous_status8"}
            result["estado"] = "NO_DATA" if anker["estado"] == "NO_DATA" else "PARCIAL"
        result["estructura_energetica"] = energy_structure(anker, wall)
        return result
    except (sqlite3.Error, ValueError, OSError, TypeError):
        return project(base, None, now=now, max_age=timedelta(seconds=120),
                       missing_cause="helios_store_unavailable")


def sentence(anker):
    """Share one sentence across the existing Device and Talk surfaces."""
    if anker["estado"] == "NO_DATA":
        cause = anker["metricas"]["battery_percentage"]["causa"]
        return f"Anker energy: NO_DATA ({cause})."
    fields = (("battery_percentage", "battery"), ("solar_power_in", "solar input"),
              ("ac_power_in", "AC input"), ("ac_power_out", "AC output"),
              ("temperature", "temperature"))
    readings = []
    for field, label in fields:
        metric = anker["metricas"][field]
        if metric["estado"] == "MEDIDO":
            readings.append(f"{label} {metric['valor']} {metric['unidad']}")
    if not readings:
        return "Anker energy: partial telemetry."
    return "Anker energy: " + ", ".join(readings) + "."


def acho_frame(anker, text):
    measured = anker["estado"] in {"MEDIDO", "PARCIAL"}
    frame = {
        "v": "preceptoros.acho/1", "id": "helios-energy", "t": 0,
        "cv": [320, 96], "seal": "LIVE" if measured else "NO_DATA",
        "atoms": [{"k": "helios-energy", "r": text, "i": [
            {"o": "text", "x": 12, "y": 24 + index * 18, "tx": line,
             "sz": 12, "f": "paper", "s": "ink"}
            for index, line in enumerate(wrap(text, width=40))
        ]}],
        "bands": ["paper", "ink"], "change": [],
        "motion": "NO_DATA", "sound": "NO_DATA",
        "soundCause": "no measured playback",
    }
    wire = json.dumps(frame, ensure_ascii=False, separators=(",", ":")).encode()
    if len(wire) >= 1024:
        return {"estado": "NO_DATA", "causa": "acho_frame_exceeds_limit"}
    canonical = json.dumps(frame, sort_keys=True, separators=(",", ":")).encode("ascii")
    return {"estado": anker["estado"], "observed_at": anker["observado_utc"],
            "frame": frame, "frame_bytes": len(wire),
            "frame_sha256": sha256(canonical).hexdigest()}


def history(database, limit):
    """Return a bounded local window of station measurements."""
    if type(limit) is not int or not 1 <= limit <= 60:
        raise ValueError("history limit must be an integer from 1 to 60")
    if not database:
        return {"estado": "NO_DATA", "causa": "helios_store_not_configured", "muestras": []}
    try:
        uri = Path(database).resolve().as_uri() + "?mode=ro"
        with closing(sqlite3.connect(uri, uri=True, timeout=0.5)) as db:
            rows = db.execute(
                "SELECT observed_utc, readings_json, interval_s, interval_wh_json, "
                "provenance_json FROM samples ORDER BY observed_utc DESC LIMIT ?", (limit,)
            ).fetchall()
        samples = [
            {"observado_utc": row[0], "lecturas": json.loads(row[1]), "intervalo_s": row[2],
             "intervalo_Wh_estimados": json.loads(row[3]), "procedencia": json.loads(row[4])}
            for row in rows
        ]
    except (OSError, ValueError, sqlite3.Error):
        return {"estado": "NO_DATA", "causa": "helios_store_unavailable", "muestras": []}
    if not samples:
        return {"estado": "NO_DATA", "causa": "ble_sample_missing", "muestras": []}
    return {"estado": "MEDIDO", "muestras": samples}
