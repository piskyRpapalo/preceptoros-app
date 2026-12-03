#!/usr/bin/env python3
"""Check one built Ubuntu binary in a clean home. No release or node admission."""
from __future__ import annotations

import argparse
from contextlib import contextmanager
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import subprocess
import tempfile
import threading
import time


def require(ok, cause):
    if not ok:
        raise RuntimeError(cause)


def request(port, path):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=1)
    try:
        conn.request("GET", path)
        response = conn.getresponse()
        return response.status, response.read(2_000_001)
    finally:
        conn.close()


def typed_json(port, path, expected_status=200):
    status, data = request(port, path)
    require(status == expected_status and len(data) < 2_000_001, "unexpected response: " + path)
    value = json.loads(data)
    require(isinstance(value, dict), "not an object: " + path)
    return value


class ForeignListener(BaseHTTPRequestHandler):
    server_version = "foreign-review-fixture"

    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b'{"estado":"ok","memoria_estado":"READY","turnos":0}')

    def log_message(self, *_):
        pass


@contextmanager
def foreign_listener():
    with ThreadingHTTPServer(("127.0.0.1", 0), ForeignListener) as server:
        worker = threading.Thread(target=lambda: server.serve_forever(poll_interval=0.05))
        worker.start()
        try:
            yield server.server_port
        finally:
            server.shutdown()
            worker.join(timeout=2)


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def probe(binary, chrome):
    with tempfile.TemporaryDirectory(prefix="preceptoros-ubuntu-review-") as tmp:
        work = Path(tmp)
        home = work / "home"
        home.mkdir(mode=0o700)
        browser = work / "record-browser"
        mark = work / "browser-route"
        browser.write_text('#!/bin/sh\nprintf "%s\\n" "$1" > "$BROWSER_ROUTE"\n', encoding="utf-8")
        browser.chmod(0o700)
        env = {"HOME": str(home), "PATH": os.defpath, "LANG": "C.UTF-8",
               "BROWSER": str(browser), "BROWSER_ROUTE": str(mark),
               "PRECEPTOROS_PWA_BIND": "127.0.0.1"}
        with foreign_listener() as occupied:
            refused = subprocess.run([binary], cwd=work, input="", text=True, capture_output=True,
                                     timeout=45, env=dict(env, PRECEPTOROS_PWA_PUERTO=str(occupied)))
            require(refused.returncode == 1 and "no reconoce el servicio" in refused.stderr,
                    "foreign listener not refused")
            require(not mark.exists() and request(occupied, "/api/estado")[0] == 200,
                    "foreign listener was opened or stopped")
        port = free_port()
        base = f"http://127.0.0.1:{port}/"
        with (work / "app.log").open("w+", encoding="utf-8") as log:
            app = subprocess.Popen([binary], cwd=work, stdin=subprocess.DEVNULL,
                                   stdout=log, stderr=subprocess.STDOUT, start_new_session=True,
                                   env=dict(env, PRECEPTOROS_PWA_PUERTO=str(port)))
            try:
                for _ in range(160):
                    if app.poll() is not None:
                        log.seek(0)
                        raise RuntimeError("binary exited: " + log.read()[-2500:].replace(tmp, "<isolated>"))
                    if mark.exists() and mark.read_text(encoding="utf-8").strip() == base:
                        break
                    time.sleep(0.25)
                else:
                    log.seek(0)
                    raise RuntimeError("launcher timeout: " + log.read()[-2500:].replace(tmp, "<isolated>"))
                estado = typed_json(port, "/api/estado")
                require(estado.get("estado") == "NO_DATA" and estado.get("memoria_estado") == "MISSING",
                        "fresh home is not reported as missing")
                identidad = typed_json(port, "/api/nodo/identity", expected_status=404)
                require("NO_DATA" in (identidad.get("state"), identidad.get("estado")) and
                        "identidad_no_provisionada" in (identidad.get("cause"), identidad.get("causa")),
                        "fresh node must not be provisioned")
                modelo = typed_json(port, "/api/cerebro")
                require(modelo.get("talk_mode") == "local_gguf", "unexpected private Talk mode")
                checked = subprocess.run([chrome, "--headless", "--disable-background-networking",
                                          "--disable-gpu", "--no-first-run",
                                          f"--user-data-dir={work / 'chrome'}", "--dump-dom", base],
                                         capture_output=True, timeout=50, env={"HOME": str(home),
                                                                              "PATH": os.defpath})
                require(checked.returncode == 0 and b'id="form-chat"' in checked.stdout and
                        b'id="node-identity-form"' in checked.stdout, "desktop browser entry did not render")
            finally:
                if app.poll() is None:
                    os.killpg(app.pid, signal.SIGTERM)
                    try:
                        app.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        os.killpg(app.pid, signal.SIGKILL)
                        app.wait(timeout=5)
        print(json.dumps({"state": "PASS", "foreign_listener": "refused_without_effect",
                          "launcher": "loopback", "browser": "talk_and_node_forms",
                          "memory": "missing", "node": "unprovisioned", "private_talk": False}))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path)
    parser.add_argument("--chrome", default=shutil.which("google-chrome") or shutil.which("chromium"))
    args = parser.parse_args()
    require(bool(args.chrome), "Chromium executable unavailable")
    binary = args.binary.resolve(strict=True)
    require(binary.is_file() and os.access(binary, os.X_OK), "candidate is not executable")
    probe(binary, args.chrome)


if __name__ == "__main__":
    main()
