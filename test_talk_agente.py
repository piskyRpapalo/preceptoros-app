"""Two signed agent identities through the isolated adapter and real SQLite stores."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from dataclasses import replace
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3
import unittest
from unittest import mock
from uuid import uuid4

import agentes_contrato as contracts
import canales
import conversacion_comun
import cuenta_cangrejo
import grant_journal
from talk_agente import SCHEMA, Talk, VerifiedCaller
import test_agentes_contrato as fixtures


@unittest.skipUnless(shutil.which("ssh-keygen"), "NO_DATA(ssh-keygen_unavailable)")
class TalkAgentTests(unittest.TestCase):
    def setUp(self):
        self.signing = fixtures.AuthorizationContract()
        self.signing.setUp()
        self.addCleanup(self.signing.tearDown)
        self.now = self.signing.now
        self.base = self.signing.root / "stores"
        self.journal = grant_journal.init_journal(grant_journal.journal_path(self.base))
        self.ledger = canales.ruta_canal(self.base)
        with closing(sqlite3.connect(self.ledger)) as connection:
            connection.executescript(canales.ESQUEMA_EVENTOS)
        self.mission = uuid4().hex
        self.keys = {"lantern": self.signing.agent_private}
        accounts = {"lantern": self.signing.account}
        for agent_id in ("beacon", "observer"):
            fingerprint, private = cuenta_cangrejo.generar_par(
                persistente=True, directorio=self.signing.root / agent_id)
            shutil.copyfile(private + ".pub", self.signing.key_dir / (agent_id + ".pub"))
            self.keys[agent_id] = private
            account = cuenta_cangrejo.crear_cuenta(
                "puente", "nodo.1.local-test", ["herramientas"], fingerprint, ahora=self.now)
            accounts[agent_id] = self.signing._activate_account(account)
        agents = {}
        for agent_id, account in accounts.items():
            card = dict(self.signing.card, requests=["talk.read", "talk.write"],
                        agent=dict(self.signing.card["agent"], id=agent_id, kind="external"),
                        key=dict(self.signing.card["key"],
                                 public_hex=contracts._key_material(Path(self.keys[agent_id] + ".pub"))))
            agents[agent_id] = (contracts.canonical_bytes(card), account)
        self.talk = Talk(self.base, self.signing.signers, self.signing.key_dir, "local-test",
                         b"accepted-test-conditions", agents)
        registry = mock.patch.dict("os.environ", PRECEPTOROS_REGISTRO_PY="")
        registry.start()
        self.addCleanup(registry.stop)

    def operation(self, agent, peer, capability, **changes):
        task = dict(schema=SCHEMA, thread="orquesta", agent_id=agent, mission_id=self.mission,
                    operation_id=uuid4().hex, capability=capability)
        if capability == "talk.write":
            task.update(recipient=peer, in_reply_to=None, text="fixture message")
        else:
            task.update(peer=peer, since=0, recover_operation_id=None, recover_task_sha256=None)
        return dict(task, **changes)

    def recovery(self, agent, peer, original):
        return self.operation(agent, peer, "talk.read", recover_operation_id=original["operation_id"],
                              recover_task_sha256=hashlib.sha256(contracts.canonical_bytes(original)).hexdigest())

    def signed(self, task, signing_agent=None, **grant_changes):
        agent_id = task["agent_id"]
        capability = task["capability"]
        card, account = self.talk.agents[agent_id]
        raw = contracts.canonical_bytes(task)
        grant_fields = dict(grant_id=uuid4().hex + uuid4().hex, agent_id=agent_id,
                            card_sha256=hashlib.sha256(card).hexdigest(), key_fingerprint=account["clave_publica"],
                            task_sha256=hashlib.sha256(raw).hexdigest(), capability=capability, scope=[capability])
        grant_fields.update(grant_changes)
        grant = self.signing._grant(**grant_fields)
        return raw, cuenta_cangrejo.firmar(raw, self.keys[signing_agent or agent_id]), contracts.canonical_bytes(grant)

    def execute(self, task, talk=None):
        return (talk or self.talk).execute(task["agent_id"], *self.signed(task), now=self.now)

    def test_both_agents_read_and_write_one_persistent_correlated_history(self):
        canales.di_soberano("orquesta", "owner-only fixture", base=self.base)
        request = self.operation("lantern", "beacon", "talk.write")
        signed = self.signed(request)
        first = self.talk.execute_from_ingress(*signed, verify_caller=self.verifier("lantern"), now=self.now)
        self.assertEqual(first["state"], "ACK", first)
        first_event = first["event"]
        self.assertEqual(first_event["operation_id"], request["operation_id"])
        self.assertEqual(first_event["mission_id"], self.mission)
        self.assertEqual((first_event["from"], first_event["to"]), ("lantern", "beacon"))
        before_reply = self.execute(self.operation("beacon", "lantern", "talk.read"))
        self.assertEqual(before_reply["messages"], [first_event])
        follow_up = self.operation("beacon", "lantern", "talk.write", text="fixture reply",
                                   in_reply_to=first_event["message_id"])
        second = self.execute(follow_up)
        self.assertEqual(second["state"], "ACK", second)
        self.assertEqual(second["event"]["in_reply_to"], first_event["message_id"])
        self.assertEqual((second["event"]["from"], second["event"]["to"]), ("beacon", "lantern"))

        reopened = replace(self.talk)
        read = self.operation("lantern", "beacon", "talk.read", since=first_event["message_id"])
        self.assertEqual(self.execute(read, reopened)["messages"], [second["event"]])
        self.assertEqual(self.execute(self.operation("observer", "beacon", "talk.read"))["messages"], [])
        other_mission = self.operation("beacon", "lantern", "talk.read", mission_id=uuid4().hex)
        self.assertEqual(self.execute(other_mission)["messages"], [])

        history = canales.lee("orquesta", base=self.base)
        projected = conversacion_comun.project(history, self.now)["messages"]
        self.assertEqual(len(projected), 3)
        self.assertNotIn("auth_ref", projected[0])
        claim_db = sqlite3.connect(self.journal)
        try:
            claims = {n: (agent, capability, grant_id, task_hash) for n, agent, capability, grant_id, task_hash in
                      claim_db.execute("select n, agent_id, capability, grant_id, task_sha256 "
                                       "from journal where action = 'consume'")}
        finally:
            claim_db.close()
        for event, row in zip([first_event, second["event"]], projected[1:]):
            self.assertEqual({field: row[field] for field in event}, event)
            self.assertEqual(row["source"], "talk-agent-sshsig")
            self.assertEqual(claims[row["auth_ref"]][:2], (row["from"], "talk.write"))
            self.assertNotIn("request_context", row)
        first_grant = contracts.parse_grant(signed[2])["grant"]
        self.assertEqual(claims[first_event["auth_ref"]][2:],
                         (first_grant["grant_id"], hashlib.sha256(signed[0]).hexdigest()))
        self.assertEqual({f.name for f in (self.base / "registro").glob("*.db")},
                         {"eventos.db", self.journal.name})

    def test_signed_fields_cross_caller_and_grant_permissions(self):
        for capability, wrong_capability in (("talk.read", "talk.write"), ("talk.write", "talk.read")):
            with self.subTest(capability=capability):
                task = self.operation("lantern", "beacon", capability)
                raw, signature, grant = self.signed(task)
                self.assertEqual(self.talk.execute(None, raw, signature, grant)["cause"],
                                 "authenticated_principal_unavailable")
                self.assertEqual(self.talk.execute("beacon", raw, signature, grant)["cause"],
                                 "operation_principal_mismatch")
                self.assertEqual(self.talk.execute("lantern", raw, signature, b"", now=self.now)["state"],
                                 "REJECTED")
                _, foreign_signature, _ = self.signed(task, signing_agent="beacon")
                self.assertEqual(self.talk.execute("lantern", raw, foreign_signature, grant)["cause"],
                                 "agent_message_signature_invalid")
                scope = self.signed(task, capability=wrong_capability, scope=[wrong_capability])
                self.assertEqual(self.talk.execute("lantern", *scope, now=self.now)["cause"],
                                 "grant_capability_not_requested_or_mismatched")
                grant_info = contracts.parse_grant(grant)
                item = grant_info["grant"]
                revoke = grant_journal.revoke_grant(
                    self.journal, item["grant_id"], item["agent_id"], item["device_id"],
                    grant_info["grant_file_sha256"], item["task_sha256"], item["capability"],
                    item["expires_at"], now=self.now)
                self.assertEqual(revoke["state"], "OK")
                self.assertEqual(self.talk.execute("lantern", raw, signature, grant, now=self.now)["cause"],
                                 "grant_revoked")
        task = self.operation("lantern", "beacon", "talk.write")
        _, signature, grant = self.signed(task)
        for field, value in {"recipient": "observer", "mission_id": uuid4().hex,
                             "operation_id": uuid4().hex, "in_reply_to": 1, "text": "changed"}.items():
            with self.subTest(signed_field=field):
                changed = dict(task, **{field: value})
                raw = contracts.canonical_bytes(changed)
                result = self.talk.execute("lantern", raw, signature, grant, now=self.now)
                self.assertEqual(result["cause"], "agent_message_signature_invalid")
                resigned = cuenta_cangrejo.firmar(raw, self.keys["lantern"])
                result = self.talk.execute("lantern", raw, resigned, grant, now=self.now)
                self.assertEqual(result["cause"], "grant_task_mismatch")
        self.assertEqual(canales.lee("orquesta", base=self.base)["mensajes"], [])

    def test_reply_rejects_other_participants_mission_and_own_message(self):
        first = self.execute(self.operation("lantern", "beacon", "talk.write"))["event"]["n"]
        for agent, peer, mission in (("lantern", "beacon", self.mission), ("observer", "lantern", self.mission),
                                     ("beacon", "lantern", uuid4().hex)):
            result = self.execute(self.operation(agent, peer, "talk.write", mission_id=mission, in_reply_to=first))
            self.assertEqual(result["cause"], "reply_not_addressed_to_sender_in_mission")
        self.assertEqual(len(canales.lee("orquesta", base=self.base)["mensajes"]), 1)

    def test_replays_cannot_append_even_with_independent_grant_claims(self):
        task = self.operation("lantern", "beacon", "talk.write")
        signed = self.signed(task)
        fresh = self.signed(task)
        with ThreadPoolExecutor(2) as pool:
            attempts = list(pool.map(lambda request: self.talk.execute("lantern", *request, now=self.now),
                                     (signed, fresh)))
        self.assertCountEqual([a["state"] for a in attempts], ["ACK", "REJECTED"])
        self.assertIn("talk_operation_already_committed", [a["cause"] for a in attempts])
        self.assertEqual(self.talk.execute("lantern", *signed, now=self.now)["cause"], "grant_replayed_or_consumed")
        changed = dict(task, recipient="observer", text="conflicting signed operation")
        self.assertEqual(self.execute(changed)["cause"], "talk_operation_already_committed")
        self.assertEqual(len(canales.lee("orquesta", base=self.base)["mensajes"]), 1)

    def test_unknown_outcome_recovers_only_own_committed_event(self):
        append = canales._anexa_talk_agente

        def lose_ack(*args):
            append(*args)
            raise OSError("fixture disconnect after commit")

        task = self.operation("lantern", "beacon", "talk.write")
        with mock.patch.object(canales, "_anexa_talk_agente", side_effect=lose_ack):
            self.assertEqual(self.execute(task)["state"], "OUTCOME_UNKNOWN")
        for agent, peer, state in (("beacon", "lantern", "OUTCOME_UNKNOWN"), ("lantern", "beacon", "ACK")):
            recover = self.recovery(agent, peer, task)
            result = self.execute(recover, replace(self.talk))
            self.assertEqual(result["state"], state, result)
            if state == "ACK":
                self.assertEqual(result["event"]["operation_id"], task["operation_id"])
        mistaken = self.recovery("lantern", "beacon", dict(task, text="different signed content"))
        self.assertEqual(self.execute(mistaken)["state"], "OUTCOME_UNKNOWN")
        self.assertEqual(self.execute(task)["state"], "REJECTED")

        lost = self.operation("lantern", "beacon", "talk.write")
        with mock.patch.object(canales, "_anexa_talk_agente", side_effect=OSError("fixture crash before append")):
            self.assertEqual(self.execute(lost)["state"], "OUTCOME_UNKNOWN")
        recover = self.recovery("lantern", "beacon", lost)
        self.assertEqual(self.execute(recover)["state"], "OUTCOME_UNKNOWN")
        self.assertEqual(self.execute(lost)["state"], "ACK")  # fresh exact grant, same operation id
        self.assertEqual(self.execute(recover)["state"], "ACK")
        self.assertEqual(len(canales.lee("orquesta", base=self.base)["mensajes"]), 2)

    def test_generic_writer_cannot_claim_verified_provenance(self):
        with self.assertRaisesRegex(canales.CanalRechazado, "talk_agent_source_reserved"):
            canales.di("orquesta", "beacon", "fixture",
                       base=self.base, maquina={"via": canales.TALK_AGENT_SOURCE})
        self.assertEqual(canales.lee("orquesta", base=self.base)["mensajes"], [])

    def test_distinct_card_names_cannot_share_key_material(self):
        raw, account = self.talk.agents["beacon"]
        card = json.loads(raw)
        sender = json.loads(self.talk.agents["lantern"][0])
        card["key"]["public_hex"] = sender["key"]["public_hex"]
        talk = replace(self.talk, agents=dict(self.talk.agents, beacon=(contracts.canonical_bytes(card), account)))
        task = self.operation("lantern", "beacon", "talk.write")
        self.assertEqual(self.execute(task, talk)["cause"], "talk_peers_share_key")
        self.assertEqual(canales.lee("orquesta", base=self.base)["mensajes"], [])

    def verifier(self, agent):
        return lambda: VerifiedCaller(agent, self.talk.agents[agent][1]["clave_publica"])

    def test_ingress_requires_independent_binding_for_both_agents_and_scopes(self):
        for actor, peer in (("lantern", "beacon"), ("beacon", "lantern")):
            for cap in ("talk.read", "talk.write"):
                with self.subTest(actor=actor, capability=cap):
                    request = self.signed(self.operation(actor, peer, cap))
                    self.assertEqual(self.talk.execute_from_ingress(*request)["cause"],
                                     "verified_ingress_binding_unavailable")
                    spoof = {"agent_id": actor, "openai/session": "fixture", "openai/subject": "fixture"}
                    self.assertEqual(self.talk.execute_from_ingress(*request, verify_caller=lambda: spoof)["cause"],
                                     "verified_ingress_binding_unavailable")
                    wrong_key = lambda: VerifiedCaller(actor, self.talk.agents[peer][1]["clave_publica"])
                    self.assertEqual(self.talk.execute_from_ingress(*request, verify_caller=wrong_key)["cause"],
                                     "ingress_binding_does_not_match_enrollment")
                    denied = self.talk.execute_from_ingress(*request, verify_caller=self.verifier(peer), now=self.now)
                    self.assertEqual(denied["cause"], "operation_principal_mismatch")
                    result = self.talk.execute_from_ingress(*request, verify_caller=self.verifier(actor), now=self.now)
                    self.assertEqual(result["state"], "ACK" if cap == "talk.write" else "OK", result)
        self.assertEqual(len(canales.lee("orquesta", base=self.base)["mensajes"]), 2)
        self.assertEqual(len(grant_journal.get_consumed_grant_ids(self.journal)), 4)

    def test_missing_or_uninitialized_ledger_is_not_an_empty_history(self):
        backup = self.ledger.rename(self.ledger.with_suffix(".backup"))
        for capability in ("talk.read", "talk.write"):
            task = self.operation("lantern", "beacon", capability)
            self.assertEqual(self.execute(task)["cause"], "talk_ledger_missing")
        self.assertFalse(self.ledger.exists())
        self.ledger.touch()
        self.assertEqual(self.execute(self.operation("beacon", "lantern", "talk.read"))["cause"],
                         "talk_ledger_unavailable")
        self.assertEqual(self.ledger.stat().st_size, 0)
        self.assertEqual(grant_journal.get_consumed_grant_ids(self.journal), set())
        backup.replace(self.ledger)
        self.assertEqual(self.execute(self.operation("lantern", "beacon", "talk.read"))["messages"], [])

    def test_ledger_removed_after_claim_is_not_recreated(self):
        claim = grant_journal.claim_grant
        backup = self.ledger.with_suffix(".backup")

        def move_after_claim(*args, **kwargs):
            result = claim(*args, **kwargs)
            self.ledger.rename(backup)
            return result

        task = self.operation("lantern", "beacon", "talk.write")
        with mock.patch.object(grant_journal, "claim_grant", side_effect=move_after_claim):
            self.assertEqual(self.execute(task)["state"], "OUTCOME_UNKNOWN")
        self.assertFalse(self.ledger.exists())
        recovery = self.recovery("lantern", "beacon", task)
        self.assertEqual(self.execute(recovery)["cause"], "talk_ledger_missing")
        backup.rename(self.ledger)
        self.assertEqual(self.execute(recovery)["state"], "OUTCOME_UNKNOWN")
        self.assertEqual(self.execute(task)["state"], "ACK")
        self.assertEqual(self.execute(recovery)["state"], "ACK")
        self.assertEqual(self.execute(task)["state"], "REJECTED")
        self.assertEqual(len(canales.lee("orquesta", base=self.base)["mensajes"]), 1)

    def test_append_reuses_configured_registry_and_preserves_auth_ref(self):
        canales.di_soberano("orquesta", "existing event", base=self.base)
        path = Path(__file__).parent / "tests" / "fixtures" / "registry" / "registro.py"
        task = self.operation("lantern", "beacon", "talk.write")
        with mock.patch.dict("os.environ", PRECEPTOROS_REGISTRO_PY=str(path)):
            result = self.execute(task)
            self.assertEqual(result["state"], "ACK", result)
            duplicate = self.execute(task)
            self.assertEqual(duplicate["cause"], "talk_operation_already_committed")
        self.assertEqual(result["event"]["message_id"], 2)
        recovery = self.recovery("lantern", "beacon", task)
        self.assertEqual(self.execute(recovery)["event"], result["event"])

    def test_ingress_outage_and_expiry_leave_grant_and_ledger_untouched(self):
        for actor, peer in (("lantern", "beacon"), ("beacon", "lantern")):
            for capability in ("talk.read", "talk.write"):
                with self.subTest(actor=actor, capability=capability):
                    task = self.operation(actor, peer, capability)
                    request = self.signed(task)
                    before = grant_journal.get_consumed_grant_ids(self.journal)
                    history = canales.lee("orquesta", base=self.base)["mensajes"]
                    for error in (OSError("transport unavailable"), ValueError("invalid binding")):
                        verifier = mock.Mock(side_effect=error)
                        result = self.talk.execute_from_ingress(
                            *request, verify_caller=verifier, now=self.now)
                        verifier.assert_called_once_with()
                        self.assertEqual((result["state"], result["cause"]),
                                         ("NO_DATA", "verified_ingress_binding_unavailable"))
                        self.assertEqual(grant_journal.get_consumed_grant_ids(self.journal), before)
                        self.assertEqual(canales.lee("orquesta", base=self.base)["mensajes"], history)

                    grant = contracts.parse_grant(request[2])["grant"]
                    expires = contracts._parse_time(grant["expires_at"])
                    denied = self.talk.execute_from_ingress(
                        *request, verify_caller=self.verifier(actor), now=expires)
                    self.assertEqual((denied["state"], denied["cause"]), ("REJECTED", "grant_expired"))
                    self.assertEqual(grant_journal.get_consumed_grant_ids(self.journal), before)
                    self.assertEqual(canales.lee("orquesta", base=self.base)["mensajes"], history)

                    # Reuse the same operation with a new, valid exact-task grant.
                    renewed = self.signed(task)
                    renewed_id = contracts.parse_grant(renewed[2])["grant"]["grant_id"]
                    result = self.talk.execute_from_ingress(
                        *renewed, verify_caller=self.verifier(actor), now=self.now)
                    self.assertEqual(result["state"], "ACK" if capability == "talk.write" else "OK", result)
                    self.assertEqual(grant_journal.get_consumed_grant_ids(self.journal), before | {renewed_id})
                    self.assertEqual(len(canales.lee("orquesta", base=self.base)["mensajes"]),
                                     len(history) + (capability == "talk.write"))
