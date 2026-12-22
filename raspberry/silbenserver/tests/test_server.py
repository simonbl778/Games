import base64
from concurrent.futures import ThreadPoolExecutor
import copy
import hashlib
import http.client
from http.server import ThreadingHTTPServer
import importlib.util
import json
from pathlib import Path
import socket
import ssl
import tempfile
import threading
import unittest
from unittest import mock
import uuid

MODULE = Path(__file__).resolve().parents[1] / "server.py"
SPEC = importlib.util.spec_from_file_location("silbenserver", MODULE)
server = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(server)


def session(reader="luis"):
    return {"version": 1, "id": str(uuid.uuid4()), "reader": reader,
            "startedAt": "2026-03-01T22:59:00.000Z", "finishedAt": "2026-03-01T23:01:00.000Z",
            "day": "2026-03-02", "levelId": "a04", "practiceMode": "words",
            "tasks": [{"syllables": ["ma", "ma"], "elapsedMs": 1200, "timed": True, "source": "manual"}]}


class StoreTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.store = server.SessionStore(Path(self.temporary.name) / "sessions.sqlite3", str(uuid.uuid4()))

    def sync(self, values):
        return json.loads(self.store.sync({"sessions": values}))

    def test_exact_schema_both_readers_and_stable_local_day(self):
        one, two = session(), session("viola")
        two["practiceMode"] = "mixed"
        two["tasks"] = [{"syllables": ["ä", "ö", "ü", "ß"], "elapsedMs": 0, "timed": False, "source": "auto"}]
        response = self.sync([one, two])
        self.assertEqual(response["serverId"], self.store.server_id)
        self.assertEqual(set(response), {"serverId", "sessions", "accepted"})
        self.assertEqual(response["accepted"], [one["id"], two["id"]])
        self.assertTrue(all(item["day"] == "2026-03-02" for item in response["sessions"]))
        self.assertEqual(len(self.sync([])["sessions"]), 2)

    def test_retry_and_json_key_order_are_idempotent(self):
        one = session()
        self.sync([one])
        reordered = dict(reversed(list(one.items())))
        response = self.sync([reordered, one])
        self.assertEqual(response["accepted"], [one["id"], one["id"]])
        self.assertEqual(response["sessions"], [one])

    def test_conflict_rolls_back_the_whole_transaction(self):
        original, new = session(), session("viola")
        self.sync([original])
        conflict = copy.deepcopy(original)
        conflict["day"] = "2026-03-01"
        with self.assertRaises(server.ApiError) as caught:
            self.sync([new, conflict])
        self.assertEqual((caught.exception.status, caught.exception.code), (409, "session-conflict"))
        self.assertEqual(self.sync([])["sessions"], [original])
        with self.assertRaises(server.ApiError):
            self.sync([new, {**new, "reader": "luis"}])
        self.assertEqual(self.sync([])["sessions"], [original])

    def test_all_sessions_are_validated_before_writing(self):
        valid = session()
        invalid = session("other")
        with self.assertRaises(server.ApiError) as caught:
            self.sync([valid, invalid])
        self.assertEqual(caught.exception.status, 422)
        self.assertEqual(self.sync([])["sessions"], [])

    def test_invalid_schema_types_dates_bounds_and_private_content_are_rejected(self):
        mutations = [
            ("version", True), ("version", 2), ("id", str(uuid.uuid1())), ("id", "not-a-uuid"),
            ("id", "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA"),
            ("reader", "Luis"), ("reader", []), ("practiceMode", "chains"),
            ("startedAt", "2026-03-02T00:00:00Z"), ("finishedAt", "2026-02-30T12:00:00Z"),
            ("finishedAt", "2026-03-01T23:01:00+00:00"), ("finishedAt", "yesterday"),
            ("day", "2026-02-30"), ("day", "2026-3-2"), ("levelId", ""),
            ("levelId", "x" * 65), ("levelId", "\ud800"), ("tasks", []),
            ("tasks", [session()["tasks"][0]] * 2001), ("audio", "excluded"),
            ("transcript", "excluded"),
        ]
        for field, value in mutations:
            with self.subTest(field=field):
                candidate = session()
                candidate[field] = value
                with self.assertRaises(server.ApiError) as caught:
                    self.sync([candidate])
                self.assertEqual(caught.exception.status, 422)
        for field, value in [
            ("syllables", []), ("syllables", ["ma"] * 6), ("syllables", ["Ma"]),
            ("syllables", ["a" * 25]), ("syllables", ["ma ma"]), ("syllables", ["a\u0308"]),
            ("elapsedMs", True), ("elapsedMs", 1.5), ("elapsedMs", -1),
            ("elapsedMs", 86400001), ("elapsedMs", 199), ("elapsedMs", 10001),
            ("timed", 1), ("source", "speech-recording"), ("transcript", "excluded"),
        ]:
            with self.subTest(task_field=field):
                candidate = session()
                candidate["tasks"][0][field] = value
                with self.assertRaises(server.ApiError):
                    self.sync([candidate])
        self.assertEqual(self.sync([])["sessions"], [])

    def test_response_capacity_is_explicit_and_never_partially_commits(self):
        self.store.max_response = 100
        with self.assertRaises(server.ApiError) as caught:
            self.sync([session()])
        self.assertEqual((caught.exception.status, caught.exception.code), (507, "capacity-exceeded"))
        self.assertEqual(self.sync([])["sessions"], [])
        self.store.max_response = server.MAX_RESPONSE
        self.store.max_sessions = 1
        original = session()
        self.sync([original])
        with self.assertRaises(server.ApiError):
            self.sync([session("viola")])
        self.assertEqual(self.sync([])["sessions"], [original])

    def test_concurrent_retries_keep_one_immutable_row(self):
        original = session()
        with ThreadPoolExecutor(max_workers=8) as executor:
            responses = list(executor.map(lambda _: self.sync([original]), range(16)))
        self.assertTrue(all(response["accepted"] == [original["id"]] for response in responses))
        self.assertEqual(self.sync([])["sessions"], [original])


class HttpsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tls_temporary = tempfile.TemporaryDirectory()
        cls.state = Path(cls.tls_temporary.name) / "private-state"
        cls.config = server.initialize_state(cls.state, endpoint="https://127.0.0.1:8765")

    @classmethod
    def tearDownClass(cls):
        cls.tls_temporary.cleanup()

    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.store = server.SessionStore(Path(self.temporary.name) / "sessions.sqlite3", str(uuid.uuid4()))
        self.httpd = server.SyncServer(("127.0.0.1", 0), self.store,
                                       "test-only-bearer-token", server.tls_context(self.state))
        self.thread = threading.Thread(target=self.httpd.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
        self.thread.start()
        self.addCleanup(self.stop_server)
        self.context = ssl.create_default_context(cafile=str(self.state / "certificate.pem"))

    def stop_server(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join(timeout=3)

    def request(self, values=None, method="POST", path="/api/v1/sync", headers=None, raw=None):
        connection = http.client.HTTPSConnection("127.0.0.1", self.httpd.server_port, context=self.context, timeout=5)
        actual_headers = {"Authorization": "Bearer test-only-bearer-token", "Content-Type": "application/json"}
        actual_headers.update(headers or {})
        body = server.encoded({"sessions": values or []}) if raw is None else raw
        try:
            connection.request(method, path, body=body, headers=actual_headers)
            response = connection.getresponse()
            data = response.read()
            return response.status, json.loads(data) if data else None, dict(response.getheaders())
        finally:
            connection.close()

    def test_https_upload_retry_history_and_no_cache_or_cors(self):
        original = session()
        original["tasks"][0]["syllables"] = ["mäu", "se"]
        status, response, headers = self.request([original])
        self.assertEqual(status, 200)
        self.assertEqual(response["sessions"], [original])
        self.assertEqual(headers["Connection"], "close")
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertIn("Content-Length", headers)
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        self.assertEqual(self.request([original])[1]["accepted"], [original["id"]])
        self.assertEqual(self.request()[1]["sessions"], [original])

    def test_auth_exact_route_method_and_body_limits(self):
        status, response, _headers = self.request(headers={"Authorization": "Bearer wrong"})
        self.assertEqual((status, response), (401, {"error": "unauthorized"}))
        self.assertEqual(self.request(path="/api/v1/sync?token=wrong")[0], 404)
        self.assertEqual(self.request(path="/api/v1/sync/")[0], 404)
        self.assertEqual(self.request(method="GET")[0], 405)
        self.assertEqual(self.request(method="OPTIONS")[0], 405)
        self.assertEqual(self.request(headers={"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.request(raw=b"", headers={"Content-Length": str(server.MAX_BODY + 1)})[0], 413)
        self.assertEqual(self.request(raw=b'{"sessions":[],"sessions":[]}')[0], 400)
        self.assertEqual(self.request(raw=b'{"sessions":[NaN]}')[0], 400)
        self.assertEqual(self.request([session("someone")])[0], 422)
        self.assertEqual(self.request()[1]["sessions"], [])

    def test_capacity_error_does_not_acknowledge_or_commit_new_sessions(self):
        self.store.max_response = 100
        status, response, _headers = self.request([session()])
        self.assertEqual((status, response), (507, {"error": "capacity-exceeded"}))
        self.assertEqual(self.request()[1]["sessions"], [])

    def test_concurrent_phones_and_conflict_atomicity_over_https(self):
        original = session()
        with ThreadPoolExecutor(max_workers=6) as executor:
            responses = list(executor.map(lambda _: self.request([original]), range(6)))
        self.assertTrue(all(result[0] == 200 for result in responses))
        changed = {**original, "reader": "viola"}
        self.assertEqual(self.request([session("viola"), changed])[0], 409)
        self.assertEqual(self.request()[1]["sessions"], [original])

    def test_rate_limit_has_explicit_response(self):
        self.httpd.limiter = server.RateLimiter(clock=lambda: 0)
        for _ in range(20):
            self.assertEqual(self.request()[0], 200)
        status, response, _headers = self.request()
        self.assertEqual((status, response), (429, {"error": "rate-limited"}))

    def test_no_plain_http_listener_and_minimum_tls12(self):
        self.assertEqual(self.httpd.tls_context.minimum_version, ssl.TLSVersion.TLSv1_2)
        with socket.create_connection(("127.0.0.1", self.httpd.server_port), timeout=3) as connection:
            connection.sendall(b"GET /api/v1/sync HTTP/1.1\r\nHost: localhost\r\n\r\n")
            try:
                response = connection.recv(1024)
            except ConnectionResetError:
                response = b""
            self.assertFalse(response.startswith(b"HTTP/"))

    def test_public_source_is_closed_before_tls(self):
        fake = mock.Mock()
        with mock.patch.object(ThreadingHTTPServer, "get_request", return_value=(fake, ("8.8.8.8", 1234))):
            with self.assertRaises(ConnectionAbortedError):
                self.httpd.get_request()
        fake.close.assert_called_once()

    def test_setup_preserves_identity_tls_database_and_connection_code(self):
        names = ["config.json", "certificate.pem", "private-key.pem", "connection-code.txt", "sessions.sqlite3"]
        before = {name: (self.state / name).read_bytes() for name in names}
        server.initialize_state(self.state)
        self.assertTrue(all((self.state / name).read_bytes() == before[name] for name in names))
        self.assertEqual(self.state.stat().st_mode & 0o777, 0o700)
        self.assertTrue(all((self.state / name).stat().st_mode & 0o777 == 0o600 for name in names))
        text = (self.state / "connection-code.txt").read_text().strip().removeprefix("SILBEN1:")
        pairing = json.loads(base64.urlsafe_b64decode(text + "=" * (-len(text) % 4)))
        self.assertEqual(set(pairing), {"version", "endpoint", "serverId", "certificateSha256", "token"})
        certificate = ssl.PEM_cert_to_DER_cert((self.state / "certificate.pem").read_text())
        self.assertEqual(pairing["certificateSha256"], hashlib.sha256(certificate).hexdigest())
        self.assertTrue(pairing["serverId"] == self.config["serverId"] and pairing["token"] == self.config["token"])
        with self.assertRaises(ValueError):
            server.initialize_state(self.state, endpoint="https://different.local:8765")
        self.assertTrue(all((self.state / name).read_bytes() == before[name] for name in names))

    def test_partial_state_is_never_overwritten_and_public_endpoint_is_rejected(self):
        partial = Path(self.temporary.name) / "partial"
        partial.mkdir()
        (partial / "certificate.pem").write_text("existing")
        with self.assertRaises(ValueError):
            server.initialize_state(partial)
        self.assertEqual((partial / "certificate.pem").read_text(), "existing")
        linked = Path(self.temporary.name) / "linked"
        linked.mkdir()
        outside = Path(self.temporary.name) / "outside"
        outside.write_text("untouched")
        (linked / ".setup.lock").symlink_to(outside)
        with self.assertRaises(OSError):
            server.initialize_state(linked)
        self.assertEqual(outside.read_text(), "untouched")
        for endpoint in ["http://raspberrypi.local:8765", "https://8.8.8.8:8765", "https://example.com:8765",
                         "https://raspberrypi.local:8765/api", "https://user:pass@raspberrypi.local:8765"]:
            with self.assertRaises(ValueError):
                server.endpoint_url(endpoint, 8765)
        for address in ["8.8.8.8", "100.64.0.1", "169.254.1.1", "203.0.113.1", "::1"]:
            self.assertFalse(server.private_ipv4(address))


if __name__ == "__main__":
    unittest.main()
