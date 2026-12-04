"""Public-safe deterministic MINI is derived from the approved six-panel APP.
Tests use only local files and synthetic browser data. No network.
"""
import hashlib
import importlib.util
import json
import pathlib
import re
import shutil
import subprocess
import tempfile
import unittest
from unittest import mock
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("public_mini_builder", ROOT / "bin/package_public_mini.py")
module = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(module)

class PublicMiniPackage(unittest.TestCase):
    def test_first_time_project_guide_behaviour(self):
        p = subprocess.run(["node", "--test", "tests/public_mini_project_cases.cjs"],
                           cwd=ROOT, capture_output=True, text=True, timeout=20)
        self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
        self.assertIn("pass 12", p.stdout)
        self.assertIn("fail 0", p.stdout)

    def test_six_main_panels_and_owner_safe_components_derive_from_existing_app(self):
        original = (ROOT / "interface/app.html").read_text(encoding="utf-8")
        projected = module.shell(original)
        keys = ("conversacion", "cuaderno", "lab", "ajustes", "modelos", "settings")
        self.assertEqual(projected.count('role="tab"'), len(keys))
        for name in keys:
            self.assertEqual(projected.count('id="tab-' + name + '"'), 1)
            self.assertEqual(projected.count('id="panel-' + name + '"'), 1)
        self.assertNotIn('role="tab" aria-controls="panel-documentos"', projected)
        # Source-derived, not maintained in a second document/owner template.
        for tag, element_id in (("section","mvp-first-run"),
                                ("button","mvp-first-run-talk-help"),
                                ("section","node-public-template"),
                                ("details","superbot-agent-disclosure"),
                                ("form","node-identity-form"),
                                ("div","talk-processing")):
            self.assertIn(module.extract(original,tag,element_id),projected)
        docs = module.extract(original,"section","notebook-document-editor")
        self.assertIn('id="documentos-guardar"',docs)
        self.assertIn('id="documentos-guardar"',projected)
        for js in ("offline_mini.js","mvp_first_run.js","talk_crab_canvas.js"):
            self.assertIn('src="./'+js+'"',projected)
        self.assertNotIn('src="./app.js"', projected)
        self.assertNotIn('src="./hitl.js"', projected)
        self.assertNotIn("preceptoros-private-mesa", projected)
        self.assertNotIn('href="/api/', projected)

    def test_bundle_is_offline_reproducible_and_source_hashed(self):
        with tempfile.TemporaryDirectory(prefix="preceptoros-public-mini-") as d:
            root = pathlib.Path(d)
            out = root / "build"
            first = module.build(out)
            archive = pathlib.Path(first["zip"])
            binary = archive.read_bytes()
            self.assertEqual(hashlib.sha256(binary).hexdigest(), first["sha256"])
            with zipfile.ZipFile(archive) as z:
                names = z.namelist()
                self.assertEqual(len(names), len(set(names)))
                self.assertIn("app/index.html", names)
                manifest = json.loads(z.read("app/package-manifest.json"))
                self.assertEqual(manifest["schema"],"preceptoros.public-mini-package/2")
                self.assertEqual(manifest["mode"],"SIX_ZONE_PUBLIC_SAFE_DETERMINISTIC_ONLY")
                self.assertEqual(manifest["source_panels"],
                                 ["conversacion","cuaderno","lab","ajustes","modelos","settings"])
                self.assertTrue(manifest["projection_not_android_apk"])
                self.assertEqual(manifest["approved_app_sw"],"preceptoros-armazon-v236")
                self.assertTrue(manifest["no_model_download"])
                self.assertTrue(manifest["no_rack_connection"])
                self.assertEqual(manifest["public_entry"], "/app/")
                for filename, expected in manifest["files"].items():
                    self.assertEqual(hashlib.sha256(z.read("app/" + filename)).hexdigest(), expected)
                self.assertEqual(z.read("app/offline_mini.js"),
                                 (ROOT / "mvp-android/offline_mini.js").read_bytes())
                for asset in ("mvp_first_run.js","talk_crab_canvas.js",
                              "face/bubble/openworld_crab_body.js"):
                    self.assertEqual(z.read("app/"+asset),(ROOT/"interface"/asset).read_bytes())
                self.assertNotIn("app/app.js", names)
                self.assertNotIn("app/hitl.js", names)
            second = module.build(out)
            self.assertEqual(second["sha256"], first["sha256"])
            self.assertEqual(archive.read_bytes(), binary)

    def test_worker_migrates_only_mini_shell_caches_without_replaying_old_bytes(self):
        def cache_name(worker):
            match = re.search(r"^const CACHE='(preceptoros-public-mini-[0-9a-f]{12})';$",
                              worker.read_text(), re.MULTILINE)
            self.assertIsNotNone(match, "the release revision must be in the actual CACHE key")
            return match.group(1)

        with tempfile.TemporaryDirectory(prefix="preceptoros-public-mini-worker-") as d:
            out = pathlib.Path(d) / "build"
            sw = out / "app/sw.js"
            module.build(out)
            initial = cache_name(sw)
            run = subprocess.run(["node", "tests/public_mini_worker_cases.cjs", str(sw), initial],
                                 cwd=ROOT, capture_output=True, text=True, timeout=20)
            self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
            # A change in assets or worker behavior must rotate the cache independently.
            with mock.patch.object(module, "CSS", module.CSS + "\n/* fixture */"):
                module.build(out)
                asset_revision = cache_name(sw)
            with mock.patch.object(module, "SW", module.SW + "\n/* fixture */"):
                module.build(out)
                worker_revision = cache_name(sw)
            self.assertEqual(len({initial, asset_revision, worker_revision}), 3)


    def test_android_basic_reuses_only_public_controls_and_leaves_web_unchanged(self):
        source = (ROOT / "interface/app.html").read_text(encoding="utf-8")
        web = module.shell(source)
        android = module.android_basic_shell(web)
        self.assertIn("public-mini-android-basic", android)
        self.assertNotIn("public-mini-android-basic", web)
        self.assertEqual(len(re.findall(r'id="tab-(?:conversacion|cuaderno|lab|ajustes|modelos|settings)"', android)), 6)
        picker = module.extract(android, "div", "modelos-menu")
        self.assertEqual(picker.count('role="tab"'), 3)
        for key in ("colony", "device", "agents"):
            self.assertIn(f'aria-controls="mini-talk-view-{key}"', picker)
        self.assertIn('data-cause="public_roles_only"', picker)
        self.assertNotIn("href=", picker)
        self.assertNotIn("chatgpt.com", picker)
        self.assertNotIn('mini-talk-tab-agents', web)
        for bar_id, label, action in (
                ("notebook-actions", "Operations Data actions", "documentos-importar-btn"),
                ("lab-actions", "Lab actions", "mini-project-refresh"),
                ("mynode-actions", "My node actions", "mvp-first-run-reopen"),
                ("settings-actions", "Settings actions", "mini-contrast-toggle")):
            bar = module.extract(android, "div", bar_id)
            self.assertIn(f'<details><summary aria-label="{label}: all tools">All</summary>', bar)
            self.assertNotIn("<details open", bar)
            self.assertIn(f'id="{action}"', bar)
            self.assertEqual(android.count(f'id="{action}"'), 1)
            self.assertNotIn(f'id="{bar_id}"', web)
        talk = module.extract(android, "div", "talk-actions")
        self.assertIn('aria-expanded="false"', talk)
        settings = module.extract(android, "div", "settings-actions")
        self.assertIn('</details><button id="mini-speech-stop"', settings)
        self.assertIn('id="openworld-visit"', android)
        for forbidden in ('src="./app.js"', 'src="./hitl.js"', 'href="/api/', "preceptoros-private-mesa"):
            self.assertNotIn(forbidden, android)
        gradle = (ROOT / "mvp-android/app/build.gradle").read_text(encoding="utf-8")
        self.assertIn("onlyIf { !isOwnerProfile }", gradle)
        self.assertIn("script.toString(), '--android-basic', '--out'", gradle)
        with tempfile.TemporaryDirectory(prefix="preceptoros-android-basic-") as directory:
            out = pathlib.Path(directory) / "build"
            module.build(out, android_basic=True)
            self.assertEqual((out / "app/index.html").read_text(), android)
            self.assertIn(".public-mini-android-basic", (out / "app/public-mini.css").read_text())
            self.assertIn("mini-talk-destinations", (out / "app/public-boot.js").read_text())
            module.build(out)
            self.assertEqual((out / "app/index.html").read_text(), web)
            self.assertNotIn(".public-mini-android-basic", (out / "app/public-mini.css").read_text())
            self.assertNotIn("mini-talk-destinations", (out / "app/public-boot.js").read_text())

    def test_package_no_implicit_external_dependencies(self):
        with tempfile.TemporaryDirectory(prefix="preceptoros-public-mini-gate-") as d:
            result = module.build(pathlib.Path(d) / "out")
            app = pathlib.Path(d) / "out/app"
            scripts = [(p.name, p.read_text()) for p in app.glob("*.js")]
            names = [name for name, _ in scripts]
            for forbidden in ("app.js", "conversacion.js", "hitl.js", "energy_ui.js",
                              "mcp.js", "gateway.js", "node_runtime.js"):
                self.assertNotIn(forbidden, names)
            sw = (app / "sw.js").read_text()
            self.assertIn("event.request", sw)
            self.assertIn("url.origin!==self.location.origin", sw)
            self.assertIn("'/api/'", sw)
            manifest = json.loads((app / "manifest.webmanifest").read_text())
            self.assertEqual(manifest["id"], "/app/")
            self.assertEqual(manifest["scope"], "/app/")
            self.assertNotIn("127.0.0.1:21434", str(scripts))
            self.assertNotIn("/api/charla", (app / "index.html").read_text())
            self.assertFalse(any(p.suffix in {".gguf", ".onnx", ".bin"} for p in app.rglob("*")))
            self.assertGreater(result["size"], 10000)
            self.assertLess(result["size"], 800000)

    @unittest.skipUnless(shutil.which("google-chrome"), "headless Chrome absent in runner")
    def test_real_mobile_browser_360_and_420_offline(self):
        # The real browser uses a disposable Chrome profile and loopback-only
        # server. It never touches the installed S110 application.
        for android_basic, widths in ((False, (360, 420)), (True, (390, 420))):
            module.build(ROOT / "dist/public-mini-app", android_basic=android_basic)
            for width in widths:
                run = subprocess.run(
                    ["node", "tests/public_mini_browser.mjs", str(width)]
                    + (["--android-basic"] if android_basic else []),
                    cwd=ROOT, capture_output=True, text=True, timeout=75,
                )
                # CI prints only FAIL/ERROR header lines. Include bounded synthetic evidence.
                browser_failure = ((run.stderr + run.stdout).strip()[-380:]
                                   if run.returncode else "none")
                with self.subTest(width=width, android_basic=android_basic, browser_failure=browser_failure):
                    self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
                    self.assertIn('"status":"PASS"', run.stdout)
                    self.assertIn('"apiRequests":0', run.stdout)

    def test_bad_or_duplicate_source_identity_fails_closed(self):
        original = (ROOT / "interface/app.html").read_text()
        self.assertRaises(ValueError, module.shell, original.replace('id="tab-lab"', 'id="tab-extra"'))
        self.assertRaises(ValueError, module.shell, original.replace('id="tab-settings"', 'id="tab-extra"'))
        self.assertRaises(ValueError, module.shell, original.replace('id="tab-modelos"', 'id="tab-ajustes"'))
        self.assertRaises(ValueError, module.shell, original.replace('id="node-public-template"', 'id="other-template"'))
        self.assertRaises(ValueError, module.shell, original.replace('id="mvp-first-run"', 'id="legacy-intro"'))
        self.assertRaises(ValueError, module.shell, original.replace('id="mvp-first-run-talk-help"', 'id="missing-intro-help"'))
        self.assertRaises(ValueError, module.extract, original, "form", "missing-form")
        self.assertRaises(ValueError, module.shell, original.replace('Sign deployment', 'Unsigned cédula POST'))

if __name__ == "__main__":
    unittest.main()
