"""Public desktop APP local identity acceptance, with no external network."""
import concurrent.futures
import json
import http.client
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from node_building import IDENTITY_SCHEMA

ROOT = Path(__file__).resolve().parents[1]
NODE = "desktop-fixture"


class DesktopIdentity(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        home = directory.name
        self.home = Path(home)
        self.env = dict(os.environ, HOME=home, USERPROFILE=home,
                        PRECEPTOROS_PWA_BIND="127.0.0.1",
                        PYTHONDONTWRITEBYTECODE="1")
        self.env.pop("PRECEPTOROS_HEARTBEAT_CREDENTIAL_FILE", None)

    def start(self):
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        self.base = f"http://127.0.0.1:{port}"
        self.env["PRECEPTOROS_PWA_PUERTO"] = str(port)
        with tempfile.NamedTemporaryFile(dir=self.home, prefix="smoke-stderr-",
                                         suffix=".log", delete=False) as stderr:
            self.stderr_path = Path(stderr.name)
            server = subprocess.Popen(
                [sys.executable, str(ROOT / "bin" / "preceptoros-pwa")],
                cwd=ROOT, env=self.env, stdout=subprocess.DEVNULL,
                stderr=stderr)
        self.addCleanup(self.stop, server)
        for _ in range(80):
            if server.poll() is not None:
                self.fail(f"local APP exited before smoke: {server.returncode}; {self.diagnostic()}")
            try:
                self.request()
            except (OSError, URLError):
                time.sleep(0.1)
            else:
                return server
        self.fail(f"local APP not ready; {self.diagnostic()}")

    def diagnostic(self):
        # The child may log private paths, headers, or other content. Never
        # print stderr itself; surface only a bounded, allowlisted diagnosis.
        try:
            with self.stderr_path.open("rb") as stream:
                stream.seek(max(0, self.stderr_path.stat().st_size - 8192))
                tail = stream.read(8192).decode("utf-8", errors="replace")
        except OSError:
            return "APP stderr unavailable"
        known = "AttributeError: module 'os' has no attribute 'fchmod'"
        if known in tail:
            return known
        types = re.findall(r"^([A-Za-z_][A-Za-z_0-9]{0,62}(?:Error|Exception)):", tail, re.M)
        return "APP stderr exception type: " + types[-1] if types else "APP stderr has no recognized exception"

    @staticmethod
    def stop(server):
        if server.poll() is None:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait(timeout=5)

    def request(self, node=None, *, origin=None):
        data = (json.dumps({"esquema": IDENTITY_SCHEMA, "node_id": node}).encode("ascii")
                if node is not None else None)
        req = Request(self.base + "/api/nodo/identity", data=data, headers={
            "Origin": self.base if origin is None else origin,
            "Content-Type": "application/json"})
        try:
            result = urlopen(req, timeout=3)
        except HTTPError as exc:
            result = exc
        except http.client.RemoteDisconnected:
            self.fail(f"APP disconnected before HTTP response; {self.diagnostic()}")
        with result:
            return result.code, json.load(result)

    def test_diagnostic_reports_platform_cause_without_raw_stderr(self):
        self.stderr_path = self.home / "diagnostic-fixture"
        self.stderr_path.write_text(
            "private-path synthetic-secret\n" + "x" * 8192
            + "\nAttributeError: module 'os' has no attribute 'fchmod'\n",
            encoding="utf-8")
        self.assertEqual(self.diagnostic(), "AttributeError: module 'os' has no attribute 'fchmod'")
        self.stderr_path.write_text("PermissionError: synthetic-secret\n", encoding="utf-8")
        self.assertEqual(self.diagnostic(), "APP stderr exception type: PermissionError")

    @unittest.skipUnless(os.name == "nt", "Windows ACL boundary only")
    def test_windows_unverified_storage_is_reported_without_opening_or_writing_identity(self):
        self.start()
        expected = {"estado": "NO_DATA", "causa": "identidad_acl_windows_no_verificada"}
        self.assertEqual(self.request(), (404, expected))
        self.assertEqual(self.request(NODE, origin="http://wrong.invalid")[0], 403)
        self.assertEqual(self.request(NODE), (409, expected))
        self.assertFalse((self.home / ".preceptoros" / "node-identity.json").exists())
        self.assertEqual(self.request(), (404, expected))

    def test_create_read_retry_reject_overwrite_and_survive_restart(self):
        server = self.start()
        self.assertEqual(self.request()[1]["causa"], "identidad_no_provisionada")
        self.assertEqual(self.request(NODE, origin="http://wrong.invalid")[0], 403)
        self.assertEqual(self.request(NODE), (200, {"estado": "provisionada", "node_id": NODE}))
        ident = self.home / ".preceptoros" / "node-identity.json"
        original = ident.read_bytes()
        self.assertIs(self.request(NODE)[1]["repetida"], True)
        self.assertEqual(self.request("different-node")[1]["causa"],
                         "identidad_ya_provisionada")
        self.assertEqual(ident.read_bytes(), original)
        self.stop(server)
        self.start()
        self.assertEqual(self.request(), (200, {"estado": "configurada", "node_id": NODE}))

    def test_concurrent_distinct_claims_have_exactly_one_winner(self):
        self.start()
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(self.request, ("fixture-first", "fixture-second")))
        self.assertEqual(sorted(status for status, _ in responses), [200, 409])
        winner = next(body["node_id"] for status, body in responses if status == 200)
        self.assertEqual(self.request()[1], {"estado": "configurada", "node_id": winner})


if __name__ == "__main__":
    unittest.main()
