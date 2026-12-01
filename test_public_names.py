"""Closed allowlist gate for APP routes and visible names."""
import os
import subprocess
import sys
import unittest

import bin.audit_public_names as auditor


class TestPublicInventory(unittest.TestCase):
    def test_catalog_covers_current_surface(self):
        import json
        expected = json.loads(auditor.CATALOG.read_text(encoding="utf-8"))
        self.assertTrue(auditor.matches(expected, auditor.observed()))

    def test_visible_name_order_is_stable_across_hash_seeds(self):
        code = (
            "import hashlib, json; import bin.audit_public_names as a; "
            "print(hashlib.sha256(json.dumps(a.served_names(), "
            "ensure_ascii=False, sort_keys=True).encode()).hexdigest())"
        )
        digests = []
        for seed in ("1", "2"):
            env = os.environ.copy()
            env["PYTHONHASHSEED"] = seed
            result = subprocess.run(
                [sys.executable, "-c", code],
                cwd=auditor.ROOT,
                env=env,
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            digests.append(result.stdout.strip())
        self.assertEqual(digests[0], digests[1], "visible name order depends on PYTHONHASHSEED")

    def test_unreviewed_name_is_detected(self):
        import json
        expected = json.loads(auditor.CATALOG.read_text(encoding="utf-8"))
        names = {route: list(rows) for route, rows in expected["names_by_source"].items()}
        names.setdefault("interface/app.html", []).append("Unreviewed label")
        altered = dict(expected, names_by_source=names)
        self.assertFalse(auditor.matches(expected, altered))

    def test_unreviewed_route_is_detected(self):
        import json
        expected = json.loads(auditor.CATALOG.read_text(encoding="utf-8"))
        routes = dict(expected["routes"])
        routes["/new"] = "new.html"
        altered = dict(expected, routes=routes)
        self.assertFalse(auditor.matches(expected, altered))


if __name__ == "__main__":
    if "--sabotaje" in sys.argv:
        import json
        original = json.loads(auditor.CATALOG.read_text(encoding="utf-8"))
        names = {path: list(rows) for path, rows in original["names_by_source"].items()}
        names.setdefault("interface/app.html", []).append("Injected label")
        altered_name = dict(original, names_by_source=names)
        routes = dict(original["routes"])
        routes["/injected"] = "injected.html"
        altered_route = dict(original, routes=routes)
        detected = sum(not auditor.matches(original, sample) for sample in (altered_name, altered_route))
        print(f"RESULTADO SABOTAJE: {detected}/2 detectadas")
        raise SystemExit(0 if detected == 2 else 1)
    unittest.main()
