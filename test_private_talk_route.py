"""ONLINE3 · Talk private route selector contract (pure, CI-safe).

The real Chromium proof is tests/app_private_talk_route.browser.cjs (bridges are test doubles).
Interface contract: odd/tasks/online3-private-talk.md (Codex). This suite pins what the page may
and may not do; it does not measure the APK, Tailscale or a Hexelion inference.
"""
from __future__ import annotations
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent
GATE = (ROOT / "interface/browser_mini_gate.js").read_text(encoding="utf8")
PRIVATE = GATE[GATE.index("Online3 · private Talk route selector"):]


class PrivateTalkRoute(unittest.TestCase):
    def test_only_with_the_owner_bridge_and_no_network_or_storage_of_its_own(self):
        self.assertIn("root.PreceptorPrivateTalkNative", PRIVATE)
        self.assertIn("typeof native.postMessage !== 'function'", PRIVATE)
        for banned in ("fetch(", "XMLHttpRequest", "localStorage", "sessionStorage", "indexedDB",
                       "sendBeacon", "WebSocket", ".ts.net", "100.", "http://", "https://"):
            self.assertNotIn(banned, PRIVATE, banned)

    def test_messages_follow_the_contract(self):
        self.assertIn("{ op: 'status' }", PRIVATE)
        self.assertIn("{ op: 'configure' }", PRIVATE)
        self.assertIn("{ op: 'send', texto: text }", PRIVATE)
        self.assertIn("padStart(2, '0')", PRIVATE)
        self.assertIn("new Uint8Array(16)", PRIVATE)  # 32 hex ids
        timeout = int(re.search(r"replyWaitMs = (\d+)", PRIVATE).group(1))
        self.assertGreaterEqual(timeout, 145000)
        self.assertIn("connection|authentication|model|context|request", PRIVATE)

    def test_measured_needs_model_time_sources_and_text(self):
        for need in ("r.estado === 'MEASURED'", "answer.estado === 'MEASURED'", "Number(machine.ms) > 0",
                     "answer.fuentes.length", "clean(answer.texto, 4000)"):
            self.assertIn(need, PRIVATE)
        self.assertIn("Colony · Hexelion · ", PRIVATE)
        self.assertIn("root.PreceptorAndroidModelChoice?.isRack()", PRIVATE)

    def test_local_stays_default_and_private_is_explicit(self):
        self.assertIn("let privateOn = false;", PRIVATE)
        self.assertIn("if (event.target !== form || !privateOn) return;", PRIVATE)
        self.assertIn("doc.addEventListener('submit'", PRIVATE)  # before offline Mini's form listener
        self.assertIn("input.value = text; // keep the words", PRIVATE)

    def test_one_state_for_eye_reader_and_machine(self):
        self.assertIn("setAttribute('role', 'status')", PRIVATE)
        self.assertIn("setAttribute('aria-live', 'polite')", PRIVATE)
        for key in ("dataset.state", "dataset.acho", "dataset.cause", "dataset.stage", "'acho:event'"):
            self.assertIn(key, PRIVATE)
        self.assertIn("aria-pressed", PRIVATE)
        self.assertEqual(PRIVATE.count("minHeight = '44px'"), 1)
        self.assertIn("minWidth = '44px'", PRIVATE)

    def test_native_pending_policy_exact_java(self):
        import hashlib
        import shutil
        import subprocess
        import tempfile

        javac, java = shutil.which("javac"), shutil.which("java")
        if not javac or not java:
            self.skipTest("NO_DATA(java_toolchain_unavailable)")
        bridge = (ROOT / "mvp-android/app/src/main/java/org/preceptoros/mvp/PrivateTalkBridge.java").read_text()
        methods = bridge[bridge.index("    private static boolean validRequestId("):
                         bridge.index("    private boolean clearPending(")]
        digest = hashlib.sha256(b"https://one.example.ts.net\nfixture").hexdigest()
        program = """import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.nio.charset.StandardCharsets;
class PendingProbe {
""" + methods + """
    static void check(boolean condition) { if (!condition) throw new AssertionError(); }
    public static void main(String[] args) {
        String origin = "https://one.example.ts.net", text = "fixture";
        String other = "https://two.example.ts.net";
        String id = "app-" + "a".repeat(32), id2 = "app-" + "b".repeat(32);
        String hash = requestHash(origin, text);
        check(hash.equals(args[0]));
        check(!hash.equals(requestHash(other, text)));
        check(!hash.equals(requestHash(origin, "changed")));
        check(validRequestId(id) && !validRequestId(null) && !validRequestId("app-A")
                && !validRequestId(id + "0") && !validRequestId(id.toUpperCase()));
        check(pendingMatches("", "", "", origin, hash, id));
        check(pendingMatches(id, origin, hash, origin, hash, id));
        check(pendingMatches(id, origin, hash, origin, hash, null));
        check(!pendingMatches(id, origin, hash, origin, hash, id2));
        check(!pendingMatches(id, origin, hash, other, hash, id));
        check(!pendingMatches(id, origin, hash, origin, requestHash(origin, "changed"), id));
        check(!pendingMatches("corrupt", origin, hash, origin, hash, null));
        System.out.println("pending policy PASS");
    }
}
"""
        with tempfile.TemporaryDirectory(prefix="private-talk-java-") as directory:
            source = Path(directory) / "PendingProbe.java"
            source.write_text(program, encoding="utf8")
            subprocess.run([javac, str(source)], check=True, capture_output=True, timeout=30)
            result = subprocess.run([java, "-cp", directory, "PendingProbe", digest],
                                    check=True, capture_output=True, text=True, timeout=15)
        self.assertEqual(result.stdout.strip(), "pending policy PASS")

    def test_native_bridge_keeps_existing_owner_route_and_bounds(self):
        bridge = (ROOT / "mvp-android/app/src/main/java/org/preceptoros/mvp/PrivateTalkBridge.java").read_text()
        self.assertIn("OwnerFrameAccess.accepts(", bridge)
        self.assertIn('new URL(origin + "/api/conversacion?desde=" + since)', bridge)
        self.assertIn('new URL(origin + "/api/hexelion/chat")', bridge)
        self.assertEqual(bridge.count("setInstanceFollowRedirects(false)"), 2)
        self.assertIn('put("request_id", requestId)', bridge)
        self.assertIn(".putString(PREF_PENDING_HASH, fingerprint)", bridge)
        self.assertLess(bridge.index(".putString(PREF_PENDING_HASH, fingerprint)"),
                        bridge.index("result = request(origin, body, requestId)"))
        self.assertIn("putBoolean(PREF_PENDING_ACK, requiresAck)", bridge)
        self.assertIn("settings.getBoolean(PREF_PENDING_TERMINAL, false)", bridge)
        self.assertIn('code == 202 && "PENDING".equals', bridge)
        self.assertIn("HISTORY_MAX_BYTES = 256 * 1024", bridge)
        self.assertIn('rows.length() > 40 || last < since', bridge)
        self.assertNotIn('"hexelion:latest".equals(measurement', bridge)
        self.assertNotIn("setRequestProperty(\"Authorization\"", bridge)
        self.assertNotIn("setRequestProperty(\"Tailscale-User-Login\"", bridge)

    def test_served_version_is_aligned(self):
        html = (ROOT / "interface/app.html").read_text(encoding="utf8")
        sw = (ROOT / "interface/sw.js").read_text(encoding="utf8")
        self.assertIn('src="/browser_mini_gate.js?v=5"', html)
        self.assertIn('"/browser_mini_gate.js?v=5"', sw)
        self.assertIn('const Cache = "preceptoros-armazon-v279"', sw)


if __name__ == "__main__":
    unittest.main()
