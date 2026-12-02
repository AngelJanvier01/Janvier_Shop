"""Private bounded spool. Records contain only schema-validated operational fields."""
import hashlib
import hmac
import json
import base64
import os
import stat
import tempfile
import threading
from datetime import datetime, timezone
from pathlib import Path

SERVICES = frozenset(("web", "database", "operations-monitor", "email-worker"))
KINDS = frozenset(("OOM", "OOM_HINT", "CONTAINER_DIE", "CONTAINER_START", "MEMORY", "HOST", "HOST_REBOOT", "COVERAGE_GAP"))
SOURCES = frozenset(("CGROUP", "KERNEL", "DOCKER", "HOST", "COLLECTOR"))
KEYS = frozenset(("kind", "source", "service", "containerId", "observedAt", "pid",
                  "exitCode", "memoryCurrent", "memoryPeak", "memoryLimit", "swapCurrent",
                  "oomKillCount", "oomKillDelta", "hostMemoryTotal", "hostMemoryAvailable", "hostSwapTotal",
                  "hostSwapFree", "hostUptimeSeconds", "coverageStart", "coverageEnd", "bootId"))
NUMERIC = KEYS - frozenset(("kind", "source", "service", "containerId", "observedAt",
                            "coverageStart", "coverageEnd", "bootId"))


def validate(record):
    if not isinstance(record, dict) or set(record) - KEYS:
        raise ValueError("unknown field")
    if record.get("kind") not in KINDS or record.get("source") not in SOURCES:
        raise ValueError("unknown kind or source")
    if record.get("service") not in SERVICES and record.get("service") != "host":
        raise ValueError("service not allowed")
    for key in ("observedAt", "coverageStart", "coverageEnd"):
        if key in record:
            value = record[key]
            if not isinstance(value, str) or not value.endswith("Z"):
                raise ValueError("UTC timestamp required")
            datetime.fromisoformat(value.replace("Z", "+00:00"))
    if "observedAt" not in record:
        raise ValueError("timestamp required")
    container = record.get("containerId")
    if container is not None and (not isinstance(container, str) or len(container) != 64
                                   or any(c not in "0123456789abcdef" for c in container)):
        raise ValueError("full container id required")
    if "bootId" in record:
        import uuid
        if str(uuid.UUID(record["bootId"])) != record["bootId"]:
            raise ValueError("invalid boot id")
    for key in NUMERIC:
        if key in record and (type(record[key]) is not int or record[key] < 0):
            raise ValueError("invalid numeric value")
    return record


def canonical(record):
    return json.dumps(validate(record), sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode()


def atomic_file(directory, destination, content):
    fd, name = tempfile.mkstemp(prefix=".tmp-", dir=directory)
    try:
        with os.fdopen(fd, "wb") as stream:
            os.chmod(name, 0o600)
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        try:
            os.link(name, destination)
        except FileExistsError:
            pass
        if os.name != "nt":
            descriptor = os.open(directory, os.O_RDONLY | getattr(os, "O_DIRECTORY", 0))
            try:
                os.fsync(descriptor)
            finally:
                os.close(descriptor)
    finally:
        os.unlink(name)


class Spool:
    def __init__(self, root, key, max_records=4096, max_bytes=16 * 1024 * 1024):
        if not isinstance(key, bytes) or len(key) < 32:
            raise ValueError("a collector key of at least 32 bytes is required")
        self.key = key
        self.root = Path(root)
        if not self.root.is_absolute() or self.root.is_symlink():
            raise ValueError("spool must be an absolute, non-symlink path")
        candidate = self.root.resolve()
        for ancestor in Path(__file__).resolve().parents:
            if (ancestor / ".git").exists() and candidate.is_relative_to(ancestor):
                raise ValueError("spool must be outside the source checkout")
        if os.name != "nt" and any(candidate.is_relative_to(Path(p)) for p in ("/app", "/var/www")):
            raise ValueError("spool must be outside application and public directories")
        self.root.mkdir(mode=0o700, parents=True, exist_ok=True)
        if os.name != "nt" and (stat.S_IMODE(self.root.stat().st_mode) & 0o077):
            raise PermissionError("spool must be private")
        self.events = self.root / "events"
        self.acks = self.root / "acks"
        for path in (self.events, self.acks):
            if path.is_symlink():
                raise ValueError("symlink forbidden")
            path.mkdir(mode=0o700, exist_ok=True)
        self.max_records = max_records
        self.max_bytes = max_bytes
        self.lock = threading.Lock()
        self.gap_lock = threading.Lock()

    def note_gap(self):
        with self.gap_lock:
            path = self.root / "coverage-gap.pending"
            if path.is_symlink():
                raise ValueError("invalid gap marker")
            if not path.exists():
                atomic_file(self.root, path, utc_now().encode("ascii"))

    def flush_gap(self):
        with self.gap_lock:
            path = self.root / "coverage-gap.pending"
            if not path.exists():
                return
            if path.is_symlink() or path.stat().st_size > 40:
                raise ValueError("invalid gap marker")
            start = path.read_text(encoding="ascii")
            end = utc_now()
            self.put({"kind": "COVERAGE_GAP", "source": "COLLECTOR", "service": "host",
                      "observedAt": end, "coverageStart": start, "coverageEnd": end})
            path.unlink()

    def put(self, record):
        with self.lock:
            return self._put(record)

    def _put(self, record):
        payload = canonical(record)
        if len(payload) > 1024:
            raise ValueError("evidence record exceeds size limit")
        identifier = hashlib.sha256(payload).hexdigest()
        signature = hmac.new(self.key, payload, hashlib.sha256).hexdigest()
        envelope = json.dumps({"id": identifier, "payload": base64.b64encode(payload).decode("ascii"),
                               "signature": signature}, separators=(",", ":")).encode()
        target = self.events / (identifier + ".json")
        if target.is_file():
            return identifier
        files = list(self.events.glob("*.json"))
        if len(files) >= self.max_records or sum(p.stat().st_size for p in files) + len(envelope) > self.max_bytes:
            raise BufferError("spool full; unacknowledged evidence retained")
        atomic_file(self.events, target, envelope)
        return identifier

    def prune_acknowledged(self, before_timestamp):
        removed = 0
        for ack in self.acks.glob("*.ack"):
            ident = ack.stem
            if len(ident) != 64 or any(c not in "0123456789abcdef" for c in ident):
                continue
            event = self.events / (ident + ".json")
            if ack.is_symlink() or not ack.is_file() or ack.stat().st_mtime >= before_timestamp:
                continue
            expected = hmac.new(self.key, ("ack:" + ident).encode(), hashlib.sha256).hexdigest()
            try:
                if not hmac.compare_digest(ack.read_text(encoding="ascii"), expected):
                    continue
            except (OSError, UnicodeError):
                continue
            if event.is_file() and not event.is_symlink():
                event.unlink()
            ack.unlink()
            removed += 1
        return removed


def utc_now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
