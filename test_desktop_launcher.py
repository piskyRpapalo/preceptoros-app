"""Checks for the public desktop launcher's occupied-port decision."""
import contextlib
import io
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import threading
import unittest
from unittest import mock

from empaquetado import lanzador


@contextlib.contextmanager
def local_listener(body, *, server_version="preceptoros-pwa", status=200, location=None):
    class Response(BaseHTTPRequestHandler):
        def do_GET(self):
            self.server.paths.append(self.path)
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            if location is not None:
                self.send_header("Location", location)
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_):
            pass

    Response.server_version = server_version
    with ThreadingHTTPServer(("127.0.0.1", 0), Response) as server:
        server.paths = []
        worker = threading.Thread(target=lambda: server.serve_forever(poll_interval=0.01))
        worker.start()
        try:
            yield server.server_port, server.paths
        finally:
            server.shutdown()
            worker.join(timeout=1)


READY = json.dumps({"estado": "ok", "memoria_estado": "READY", "turnos": 0}).encode()
MISSING = json.dumps({"estado": "NO_DATA", "memoria_estado": "MISSING",
                      "causa": "memory_db_unavailable_file_missing", "turnos": None}).encode()


class TestDesktopLauncher(unittest.TestCase):
    def test_existing_app_is_reused_with_or_without_memory(self):
        for body in (READY, MISSING):
            with self.subTest(body=body), local_listener(body) as (port, paths):
                with mock.patch.object(lanzador, "PUERTO", port), \
                     mock.patch.object(lanzador.webbrowser, "open") as abrir, \
                     contextlib.redirect_stdout(io.StringIO()):
                    self.assertEqual(lanzador.main(), 0)
                    abrir.assert_called_once_with(f"http://127.0.0.1:{port}/")
                self.assertEqual(paths, ["/api/estado"])

    def test_unrelated_server_not_opened_or_replaced(self):
        with local_listener(READY, server_version="OtherServer") as (port, paths):
            with mock.patch.object(lanzador, "PUERTO", port), \
                 mock.patch.object(lanzador.webbrowser, "open") as abrir, \
                 mock.patch.object(lanzador, "raiz_empaquetada", return_value="/unused"), \
                 mock.patch.object(lanzador.os, "chdir") as cambiar, \
                 contextlib.redirect_stderr(io.StringIO()) as stderr:
                self.assertEqual(lanzador.main(), 1)
                abrir.assert_not_called()
                cambiar.assert_not_called()
                self.assertIn("No se abrió ni se detuvo", stderr.getvalue())
            self.assertEqual(paths, ["/api/estado"])

    def test_redirect_is_not_followed(self):
        with local_listener(READY, status=302, location="/different") as (port, paths):
            self.assertEqual(lanzador.estado_puerto(port), "unrecognized")
            self.assertEqual(paths, ["/api/estado"])

    def test_rejects_non_product_response_even_with_server_header(self):
        for body in (b"{}", b"not-json", b"[]" + b" " * 16384):
            with self.subTest(body=body[:20]), local_listener(body) as (port, _):
                self.assertEqual(lanzador.estado_puerto(port), "unrecognized")

    def test_connection_refused_is_free_but_timeout_is_not(self):
        for error, expected in ((ConnectionRefusedError(), "free"), (TimeoutError(), "unrecognized")):
            with self.subTest(error=type(error)), mock.patch.object(lanzador.http.client, "HTTPConnection") as gui:
                gui.return_value.connect.side_effect = error
                self.assertEqual(lanzador.estado_puerto(8740), expected)
                gui.return_value.close.assert_called_once()


if __name__ == "__main__":
    unittest.main()
