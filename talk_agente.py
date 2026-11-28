"""Isolated agent Talk entry point. The host supplies an authenticated principal."""
from dataclasses import dataclass
import datetime as dt
import json
from pathlib import Path
import sqlite3
import subprocess
from typing import Mapping

import agentes_contrato as contracts
import canales
import grant_journal


SCHEMA = "preceptoros.talk-agent-operation/1"
_COMMON = {"schema", "thread", "capability", "agent_id", "mission_id", "operation_id"}
_FIELDS = {"talk.write": _COMMON | {"recipient", "in_reply_to", "text"},
           "talk.read": _COMMON | {"peer", "since", "recover_operation_id", "recover_task_sha256"}}


def _event_ref(value, minimum):
    return type(value) is int and minimum <= value <= 2**63 - 1


def _opaque_id(value):
    return isinstance(value, str) and canales.TALK_OPERATION_ID.fullmatch(value) is not None


def _parse_operation(raw):
    if not isinstance(raw, bytes) or not 0 < len(raw) < contracts.CARD_LIMIT:
        raise ValueError("invalid_operation_bytes")
    task = json.loads(raw)
    if not isinstance(task, dict) or contracts.canonical_bytes(task) != raw:
        raise ValueError("operation_must_be_canonical")
    capability = task.get("capability")
    if not isinstance(capability, str) or set(task) != _FIELDS.get(capability):
        raise ValueError("invalid_operation_fields")
    if task["schema"] != SCHEMA or task["thread"] != "orquesta":
        raise ValueError("invalid_operation_scope")
    if not (_opaque_id(task["operation_id"]) and _opaque_id(task["mission_id"])):
        raise ValueError("invalid_operation_id")
    if capability == "talk.write":
        reply = task["in_reply_to"]
        if reply is not None and not _event_ref(reply, 1):
            raise ValueError("invalid_reply_reference")
        if not isinstance(task["text"], str) or not task["text"].strip():
            raise ValueError("invalid_message_text")
    else:
        recover = task["recover_operation_id"]
        digest = task["recover_task_sha256"]
        if not _event_ref(task["since"], 0) or (recover is None) != (digest is None):
            raise ValueError("invalid_read_scope")
        if recover is not None and (not _opaque_id(recover) or task["since"] != 0
                                    or not isinstance(digest, str) or not contracts.HEX64.fullmatch(digest)):
            raise ValueError("invalid_recovery_reference")
    return task


def _result(state, cause, **values):
    return {"state": state, "cause": cause, **values}


@dataclass(frozen=True)
class Talk:
    """Host-owned configuration. No server, enrollment, or grant issuer."""

    base: Path
    allowed_signers: Path
    agent_key_dir: Path
    device_id: str
    conditions: bytes
    # Enrollments come from the host, never from the MCP arguments.
    agents: Mapping[str, tuple[bytes, dict]]

    def execute(self, principal, task_raw, signature, grant_raw, *, now=None):
        if not isinstance(self.base, Path) or not self.base.is_absolute():
            return _result("NO_DATA", "talk_store_path_unavailable")
        if not isinstance(principal, str) or principal not in self.agents:
            return _result("NO_DATA", "authenticated_principal_unavailable")
        try:
            task = _parse_operation(task_raw)
        except (ValueError, UnicodeError, RecursionError):
            return _result("REJECTED", "invalid_signed_operation")
        if task["agent_id"] != principal:
            return _result("REJECTED", "operation_principal_mismatch")
        capability = task["capability"]
        peer = task["recipient"] if capability == "talk.write" else task["peer"]
        if (not isinstance(peer, str) or peer == principal or peer not in self.agents
                or canales.es_soberano(principal) or canales.es_soberano(peer)):
            return _result("REJECTED", "invalid_talk_peer")
        card, account = self.agents[principal]
        peer_card, peer_account = self.agents[peer]
        sender = contracts.parse_card(card)
        recipient = contracts.parse_card(peer_card)
        if any(parsed["state"] != "DECLARED" or parsed["card"]["fixture"]
               or parsed["card"]["agent"]["id"] != agent
               for parsed, agent in ((sender, principal), (recipient, peer))):
            return _result("NO_DATA", "talk_enrollment_unavailable")
        if (account.get("clave_publica") == peer_account.get("clave_publica")
                or sender["card"]["key"]["public_hex"] == recipient["card"]["key"]["public_hex"]):
            return _result("REJECTED", "talk_peers_share_key")
        if not isinstance(signature, str) or not 0 < len(signature) <= contracts.GRANT_LIMIT:
            return _result("REJECTED", "invalid_request_signature")
        now = now if now is not None else dt.datetime.now(dt.timezone.utc)
        journal = grant_journal.journal_path(self.base)
        try:
            verdict = contracts.evaluate_authorization(
                card, grant_raw, account=account, message_signature=signature, signed_message=task_raw,
                allowed_signers=self.allowed_signers, agent_key_dir=self.agent_key_dir, task_bytes=task_raw,
                capability=capability, device_id=self.device_id, conditions_bytes=self.conditions, now=now,
                revoked_grant_ids=grant_journal.get_revoked_grant_ids(journal),
                consumed_grant_ids=grant_journal.get_consumed_grant_ids(journal))
        except (OSError, sqlite3.Error, subprocess.SubprocessError):
            return _result("NO_DATA", "talk_trust_state_unavailable")
        if verdict["state"] != "ELIGIBLE_FOR_ATOMIC_CLAIM":
            return _result(verdict["state"], verdict["cause"])
        if verdict["agent_id"] != principal:
            return _result("REJECTED", "card_principal_mismatch")
        try:
            claim = grant_journal.claim_grant(journal, verdict["grant_id"], principal, self.device_id,
                                              verdict["grant_sha256"], verdict["task_sha256"], capability,
                                              verdict["expires_at"], now=now)
        except (OSError, sqlite3.Error, ValueError, grant_journal.JournalError):
            return _result("NO_DATA", "grant_claim_unavailable")
        if claim["state"] != "OK":
            return _result(claim["state"], claim["cause"])
        if capability == "talk.read":
            return self._read(principal, peer, task)
        return self._write(principal, peer, task, verdict["task_sha256"], claim["n"])

    def _read(self, principal, peer, task):
        operation_id = task["recover_operation_id"]
        recover = (operation_id, task["recover_task_sha256"]) if operation_id is not None else None
        cursor = task["since"]
        try:
            rows = canales._lee_talk_agente(self.base, principal, peer, task["mission_id"],
                                            since=cursor, recover=recover, limit=2 if recover else 21)
        except (OSError, sqlite3.Error, ValueError):
            return _result("NO_DATA", "talk_history_unavailable")
        if recover:
            if len(rows) == 1:
                return _result("ACK", "committed_event_recovered", event=rows[0])
            return _result("OUTCOME_UNKNOWN", "unique_committed_event_not_observed")
        messages = rows[:20]
        next_cursor = messages[-1]["n"] if messages else cursor
        return _result("OK", "scoped_history", messages=messages, next_cursor=next_cursor, complete=len(rows) <= 20)

    def _write(self, principal, peer, task, task_sha256, auth_ref):
        reply = task["in_reply_to"]
        if reply is not None:
            try:
                parent = canales._lee_talk_agente(self.base, principal, peer, task["mission_id"],
                                                  since=reply - 1, limit=1)
            except (OSError, sqlite3.Error, ValueError):
                return _result("NO_DATA", "talk_reply_validation_unavailable")
            if not parent or parent[0]["n"] != reply or parent[0]["from"] != peer:
                return _result("REJECTED", "reply_not_addressed_to_sender_in_mission")
        try:
            row = canales._anexa_talk_agente(self.base, principal, task, task_sha256, auth_ref)
        except canales.ConflictoSolicitud:
            return _result("REJECTED", "talk_operation_already_committed")
        except (canales.CanalRechazado, OSError, sqlite3.Error):
            return _result("OUTCOME_UNKNOWN", "grant_consumed_append_unconfirmed")
        event = canales.proyecta_talk_agente(row["n"], row["t"], principal, row["texto"], row["maquina"])
        if event is None:
            return _result("OUTCOME_UNKNOWN", "committed_event_projection_unavailable")
        return _result("ACK", "event_committed", event=event)
