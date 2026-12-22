#!/usr/bin/env python3
"""Private WLAN session sync. Python standard library only; TLS uses OpenSSL."""

import argparse
import base64
from collections import OrderedDict
from datetime import date, datetime
import fcntl
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import socket
import sqlite3
import ssl
import subprocess
import sys
import tempfile
import threading
import time
from urllib.parse import urlsplit
import uuid

MAX_BODY = 2 * 1024 * 1024
MAX_RESPONSE = 8 * 1024 * 1024
MAX_SESSIONS = 20000
SESSION_FIELDS = {"version", "id", "reader", "startedAt", "finishedAt", "day",
                  "levelId", "practiceMode", "tasks"}
TASK_FIELDS = {"syllables", "elapsedMs", "timed", "source"}
PRIVATE_NETWORKS = tuple(ipaddress.ip_network(value) for value in
                         ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "127.0.0.0/8"))
GERMAN = re.compile(r"[a-zäöüß]{1,24}\Z")
UTC_TIME = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z\Z")


class ApiError(Exception):
    def __init__(self, status, code):
        self.status, self.code = status, code
        super().__init__(code)


def encoded(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True,
                      separators=(",", ":"), allow_nan=False).encode("utf-8")


def strict_json(data):
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ValueError("duplicate key")
            result[key] = value
        return result

    def invalid_constant(_value):
        raise ValueError("nonfinite number")

    return json.loads(data.decode("utf-8"), object_pairs_hook=pairs,
                      parse_constant=invalid_constant)


def private_ipv4(value):
    try:
        address = ipaddress.ip_address(value)
        return address.version == 4 and any(address in network for network in PRIVATE_NETWORKS)
    except ValueError:
        return False


def uuid4_string(value):
    try:
        parsed = uuid.UUID(value) if isinstance(value, str) else None
        return parsed is not None and parsed.version == 4 and str(parsed) == value
    except (ValueError, AttributeError):
        return False


def utc_time(value):
    if not isinstance(value, str) or not UTC_TIME.fullmatch(value):
        raise ValueError("invalid time")
    return datetime.fromisoformat(value[:-1] + "+00:00")


def validate_session(session):
    try:
        if not isinstance(session, dict) or set(session) != SESSION_FIELDS:
            raise ValueError()
        if type(session["version"]) is not int or session["version"] != 1:
            raise ValueError()
        if not uuid4_string(session["id"]) or session["reader"] not in ("luis", "viola"):
            raise ValueError()
        if utc_time(session["finishedAt"]) < utc_time(session["startedAt"]):
            raise ValueError()
        day = session["day"]
        if not isinstance(day, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
            raise ValueError()
        date.fromisoformat(day)  # Keep the device's local day; do not recompute in Pi time.
        level = session["levelId"]
        if not isinstance(level, str) or not level.strip() or len(level) > 64 or any(ord(c) < 32 for c in level):
            raise ValueError()
        level.encode("utf-8")
        if session["practiceMode"] not in ("auto", "words", "mixed"):
            raise ValueError()
        tasks = session["tasks"]
        if not isinstance(tasks, list) or not 1 <= len(tasks) <= 2000:
            raise ValueError()
        for task in tasks:
            if not isinstance(task, dict) or set(task) != TASK_FIELDS:
                raise ValueError()
            syllables = task["syllables"]
            if not isinstance(syllables, list) or not 1 <= len(syllables) <= 5:
                raise ValueError()
            if any(not isinstance(part, str) or not GERMAN.fullmatch(part) for part in syllables):
                raise ValueError()
            elapsed = task["elapsedMs"]
            if type(elapsed) is not int or not 0 <= elapsed <= 86400000:
                raise ValueError()
            if type(task["timed"]) is not bool or (task["timed"] and not 200 <= elapsed <= 10000):
                raise ValueError()
            if task["source"] not in ("manual", "auto"):
                raise ValueError()
    except (ValueError, TypeError, KeyError, OverflowError):
        raise ApiError(422, "invalid-session") from None


def validate_payload(payload):
    if not isinstance(payload, dict) or set(payload) != {"sessions"}:
        raise ApiError(422, "invalid-session")
    sessions = payload["sessions"]
    if not isinstance(sessions, list) or len(sessions) > 200:
        raise ApiError(422, "invalid-session")
    incoming = OrderedDict()
    accepted = []
    for session in sessions:
        validate_session(session)
        document = encoded(session).decode("utf-8")
        identifier = session["id"]
        if identifier in incoming and incoming[identifier] != document:
            raise ApiError(409, "session-conflict")
        incoming[identifier] = document
        accepted.append(identifier)
    return incoming, accepted


class SessionStore:
    def __init__(self, path, server_id, max_response=MAX_RESPONSE, max_sessions=MAX_SESSIONS):
        self.path, self.server_id = Path(path), server_id
        self.max_response, self.max_sessions = max_response, max_sessions
        if self.path.is_symlink():
            raise ValueError("state files must not be symlinks")
        connection = self.connect()
        try:
            connection.execute("PRAGMA journal_mode=WAL")
            connection.execute("CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, document TEXT NOT NULL)")
        finally:
            connection.close()
        self.path.chmod(0o600)

    def connect(self):
        connection = sqlite3.connect(self.path, timeout=10, isolation_level=None)
        connection.execute("PRAGMA busy_timeout=10000")
        return connection

    def sync(self, payload):
        # Validate the complete batch before opening a write transaction.
        incoming, accepted = validate_payload(payload)
        connection = self.connect()
        try:
            connection.execute("BEGIN IMMEDIATE")
            for identifier, document in incoming.items():
                row = connection.execute("SELECT document FROM sessions WHERE id=?", (identifier,)).fetchone()
                if row is not None and row[0] != document:
                    raise ApiError(409, "session-conflict")
                if row is None:
                    connection.execute("INSERT INTO sessions(id,document) VALUES (?,?)", (identifier, document))
            count = connection.execute("SELECT count(*) FROM sessions").fetchone()[0]
            if count > self.max_sessions:
                raise ApiError(507, "capacity-exceeded")
            sessions = [json.loads(row[0]) for row in connection.execute("SELECT document FROM sessions ORDER BY id")]
            response = encoded({"serverId": self.server_id, "sessions": sessions, "accepted": accepted})
            if len(response) > self.max_response:
                raise ApiError(507, "capacity-exceeded")
            connection.commit()
            return response
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()


class RateLimiter:
    """Per-source token bucket; no session, token or payload data are retained."""
    def __init__(self, clock=time.monotonic):
        self.clock, self.lock, self.clients = clock, threading.Lock(), OrderedDict()

    def allow(self, address):
        now = self.clock()
        with self.lock:
            previous, tokens = self.clients.pop(address, (now, 20.0))
            tokens = min(20.0, tokens + max(0, now - previous))  # 60/minute, burst 20.
            allowed = tokens >= 1
            self.clients[address] = (now, tokens - 1 if allowed else tokens)
            while len(self.clients) > 1024:
                self.clients.popitem(last=False)
            return allowed


class SyncHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "Silbenserver"
    sys_version = ""

    def log_message(self, _format, *args):
        pass  # No URL, headers, authentication, transcript or session request logs.

    def reply(self, status, value):
        body = value if isinstance(value, bytes) else encoded(value)
        self.close_connection = True
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Connection", "close")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def send_error(self, code, message=None, explain=None):
        status = 405 if code == 501 else code
        self.reply(status, {"error": "method-not-allowed" if status == 405 else "invalid-request"})

    def handle_expect_100(self):
        self.reply(417, {"error": "invalid-request"})
        return False

    def do_POST(self):
        try:
            if self.path != "/api/v1/sync":
                raise ApiError(404, "not-found")
            if sum(len(key) + len(value) for key, value in self.headers.items()) > 16384:
                raise ApiError(431, "invalid-request")
            if not self.server.limiter.allow(self.client_address[0]):
                raise ApiError(429, "rate-limited")
            auth = self.headers.get_all("Authorization", [])
            expected = ("Bearer " + self.server.token).encode("ascii")
            if len(auth) != 1 or len(auth[0]) > 256 or not hmac.compare_digest(auth[0].encode("utf-8"), expected):
                raise ApiError(401, "unauthorized")
            if self.headers.get("Transfer-Encoding") is not None:
                raise ApiError(400, "invalid-request")
            lengths = self.headers.get_all("Content-Length", [])
            if len(lengths) != 1 or not re.fullmatch(r"[0-9]{1,10}", lengths[0]):
                raise ApiError(400, "invalid-request")
            length = int(lengths[0])
            if length > MAX_BODY:
                raise ApiError(413, "request-too-large")
            media_type = self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
            if media_type != "application/json":
                raise ApiError(415, "unsupported-media-type")
            data = self.rfile.read(length)
            if len(data) != length:
                raise ApiError(400, "invalid-request")
            try:
                payload = strict_json(data)
            except (ValueError, UnicodeError, RecursionError):
                raise ApiError(400, "invalid-json") from None
            self.reply(200, self.server.store.sync(payload))
        except ApiError as error:
            self.reply(error.status, {"error": error.code})
        except (sqlite3.Error, OSError):
            self.reply(503, {"error": "storage-unavailable"})

    def unsupported_method(self):
        self.reply(405 if self.path == "/api/v1/sync" else 404,
                   {"error": "method-not-allowed" if self.path == "/api/v1/sync" else "not-found"})

    do_GET = do_HEAD = do_PUT = do_DELETE = do_PATCH = do_OPTIONS = do_TRACE = do_CONNECT = unsupported_method


class SyncServer(ThreadingHTTPServer):
    address_family = socket.AF_INET
    daemon_threads = True
    block_on_close = False
    allow_reuse_address = True

    def __init__(self, address, store, token, tls_context):
        if tls_context is None:
            raise ValueError("HTTPS is required")
        self.store, self.token, self.tls_context = store, token, tls_context
        self.limiter, self.slots = RateLimiter(), threading.BoundedSemaphore(24)
        super().__init__(address, SyncHandler)

    def get_request(self):
        connection, address = super().get_request()
        if not private_ipv4(address[0]):
            connection.close()
            raise ConnectionAbortedError("LAN only")
        connection.settimeout(10)
        try:
            # The handshake runs on first read in a bounded worker, not in the
            # accepting thread, so one stalled peer cannot block every phone.
            return self.tls_context.wrap_socket(connection, server_side=True,
                                                do_handshake_on_connect=False), address
        except Exception:
            connection.close()
            raise

    def process_request(self, request, client_address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self.slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()

    def handle_error(self, request, client_address):
        pass  # Never print an exception containing request details.


def endpoint_url(value, port):
    try:
        parsed = urlsplit(value)
        host = parsed.hostname
        if parsed.scheme != "https" or parsed.username or parsed.password or parsed.path not in ("", "/") or parsed.query or parsed.fragment:
            raise ValueError()
        if not host or parsed.port != port:
            raise ValueError()
        try:
            valid_host = private_ipv4(host)
            ipaddress.ip_address(host)
        except ValueError:
            valid_host = bool(re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?", host)) and ("." not in host or host.endswith(".local"))
        if not valid_host:
            raise ValueError()
        return f"https://{host}:{port}"
    except (ValueError, TypeError, AttributeError):
        raise ValueError("endpoint must be a local HTTPS host with the configured port") from None


def tls_context(state):
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    context.load_cert_chain(state / "certificate.pem", state / "private-key.pem")
    return context


def private_write(path, data):
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, "wb") as handle:
        handle.write(data)
        handle.flush()
        os.fsync(handle.fileno())


def read_config(state):
    for name in ("config.json", "certificate.pem", "private-key.pem", "sessions.sqlite3", "connection-code.txt"):
        if (state / name).is_symlink():
            raise ValueError("state files must not be symlinks")
    config = strict_json((state / "config.json").read_bytes())
    if not isinstance(config, dict) or set(config) != {"version", "serverId", "token", "endpoint", "bind", "port"}:
        raise ValueError("invalid server configuration")
    if type(config["version"]) is not int or config["version"] != 1 or not uuid4_string(config["serverId"]):
        raise ValueError("invalid server configuration")
    if not isinstance(config["token"], str) or not re.fullmatch(r"[A-Za-z0-9_-]{43,128}", config["token"]):
        raise ValueError("invalid server configuration")
    if type(config["port"]) is not int or not 1024 <= config["port"] <= 65535:
        raise ValueError("invalid port")
    if config["bind"] != "0.0.0.0" and not private_ipv4(config["bind"]):
        raise ValueError("invalid bind address")
    endpoint_url(config["endpoint"], config["port"])
    return config


def initialize_state(state, endpoint=None, bind=None, port=None):
    state = Path(state).expanduser()
    code = Path(__file__).resolve().parent
    repository = next((parent for parent in code.parents if (parent / ".git").exists()), code)
    if state.is_symlink() or state.resolve().is_relative_to(repository):
        raise ValueError("private state must live outside the code/repository directory")
    state.mkdir(mode=0o700, parents=True, exist_ok=True)
    state.chmod(0o700)
    descriptor = os.open(state / ".setup.lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(descriptor, "a+b") as lock:
        os.fchmod(lock.fileno(), 0o600)
        fcntl.flock(lock, fcntl.LOCK_EX)
        if (state / "config.json").exists():
            config = read_config(state)
            if ((endpoint is not None and endpoint_url(endpoint, config["port"]) != config["endpoint"]) or
                    (port is not None and port != config["port"]) or
                    (bind is not None and bind != config["bind"])):
                raise ValueError("existing state is unchanged; requested configuration differs")
        else:
            if any((state / name).exists() for name in ("certificate.pem", "private-key.pem", "sessions.sqlite3", "connection-code.txt")):
                raise ValueError("incomplete existing state; no identity or database will be replaced")
            port = 8765 if port is None else port
            bind = "0.0.0.0" if bind is None else bind
            if type(port) is not int or not 1024 <= port <= 65535 or (bind != "0.0.0.0" and not private_ipv4(bind)):
                raise ValueError("invalid port or bind address")
            endpoint = endpoint_url(endpoint or f"https://raspberrypi.local:{port}", port)
            config = {"version": 1, "serverId": str(uuid.uuid4()), "token": secrets.token_urlsafe(32),
                      "endpoint": endpoint, "bind": bind, "port": port}
            host = urlsplit(endpoint).hostname
            san = ("IP:" if re.fullmatch(r"[0-9.]+", host) else "DNS:") + host
            with tempfile.TemporaryDirectory(prefix=".certificate-", dir=state) as temporary:
                temporary = Path(temporary)
                subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:3072", "-sha256", "-nodes",
                                "-days", "3650", "-subj", "/CN=Silbengenerator WLAN", "-addext",
                                "subjectAltName=" + san, "-keyout", str(temporary / "key.pem"),
                                "-out", str(temporary / "cert.pem")], check=True, timeout=60,
                               stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
                private_write(state / "private-key.pem", (temporary / "key.pem").read_bytes())
                private_write(state / "certificate.pem", (temporary / "cert.pem").read_bytes())
            private_write(state / "config.json", encoded(config) + b"\n")
        tls_context(state)  # Refuse missing/mismatched existing TLS state; never regenerate it.
        SessionStore(state / "sessions.sqlite3", config["serverId"])
        if not (state / "connection-code.txt").exists():
            certificate = ssl.PEM_cert_to_DER_cert((state / "certificate.pem").read_text("ascii"))
            pairing = {"version": 1, "endpoint": config["endpoint"], "serverId": config["serverId"],
                       "certificateSha256": hashlib.sha256(certificate).hexdigest(), "token": config["token"]}
            code = "SILBEN1:" + base64.urlsafe_b64encode(encoded(pairing)).decode("ascii").rstrip("=") + "\n"
            private_write(state / "connection-code.txt", code.encode("ascii"))
        for item in state.iterdir():
            if item.is_file() and not item.is_symlink():
                item.chmod(0o600)
        return config


def main(argv=None):
    parser = argparse.ArgumentParser(description="Lokaler HTTPS-Silbenserver ohne Cloud")
    parser.add_argument("--state-dir", type=Path, default=Path("/var/lib/silbenserver"))
    commands = parser.add_subparsers(dest="command", required=True)
    setup = commands.add_parser("setup", help="Privaten Zustand einmalig anlegen; Vorhandenes erhalten")
    setup.add_argument("--endpoint")
    setup.add_argument("--bind")
    setup.add_argument("--port", type=int)
    commands.add_parser("serve", help="Nur den bestehenden HTTPS-Dienst starten")
    args = parser.parse_args(argv)
    os.umask(0o077)
    try:
        if args.command == "setup":
            initialize_state(args.state_dir, args.endpoint, args.bind, args.port)
            print("Vorbereitet. Der Verbindungscode liegt ausschließlich im privaten Zustandsordner.")
            return 0
        state = args.state_dir.expanduser()
        if state.is_symlink() or state.stat().st_mode & 0o077:
            raise ValueError("state directory must have mode 0700")
        config = read_config(state)
        server = SyncServer((config["bind"], config["port"]),
                            SessionStore(state / "sessions.sqlite3", config["serverId"]),
                            config["token"], tls_context(state))
        print("Silbenserver bereit: ausschließlich lokales HTTPS.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.server_close()
        return 0
    except (OSError, ValueError, RecursionError, sqlite3.Error, subprocess.SubprocessError):
        print("Silbenserver nicht gestartet. Privaten Zustand, Berechtigungen und lokale Konfiguration prüfen.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
