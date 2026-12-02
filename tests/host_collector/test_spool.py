import json
import base64
import hashlib
import hmac
import os
import tempfile
import time
import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts" / "monitoring"))
from host_spool import Spool


class SpoolTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.root = Path(self.directory.name) / "spool"
        self.spool = Spool(self.root, b"test-key-" * 4, max_records=2, max_bytes=4096)
        self.record = {"kind": "OOM", "source": "CGROUP", "service": "web",
                       "containerId": "a" * 64, "observedAt": "2026-12-01T22:09:02Z"}

    def tearDown(self):
        self.directory.cleanup()

    def test_durable_deduplicated_and_minimized(self):
        ident = self.spool.put(self.record)
        self.assertEqual(ident, Spool(self.root, b"test-key-" * 4).put(self.record))
        envelope = json.loads((self.spool.events / (ident + ".json")).read_text())
        data = json.loads(base64.b64decode(envelope["payload"]))
        self.assertEqual(data, self.record)
        self.assertEqual(len(list(self.spool.events.glob("*.json"))), 1)
        with self.assertRaises(ValueError):
            self.spool.put({**self.record, "authorization": "Bearer secret"})

    def test_full_never_deletes_unacknowledged_and_prunes_only_acknowledged(self):
        first = self.spool.put(self.record)
        self.spool.put({**self.record, "observedAt": "2026-12-01T22:09:55Z"})
        with self.assertRaises(BufferError):
            self.spool.put({**self.record, "observedAt": "2026-12-01T22:10:00Z"})
        signature = hmac.new(b"test-key-" * 4, ("ack:" + first).encode(), hashlib.sha256).hexdigest()
        (self.spool.acks / (first + ".ack")).write_text(signature)
        self.assertEqual(self.spool.prune_acknowledged(time.time() + 1), 1)
        self.assertEqual(len(list(self.spool.events.glob("*.json"))), 1)

    def test_overflow_gap_survives_restart_until_space_is_available(self):
        first = self.spool.put(self.record)
        self.spool.put({**self.record, "observedAt": "2026-12-01T22:09:55Z"})
        self.spool.note_gap()
        with self.assertRaises(BufferError):
            self.spool.flush_gap()
        restored = Spool(self.root, b"test-key-" * 4, max_records=2, max_bytes=4096)
        fake = restored.acks / (first + ".ack")
        fake.write_text("0" * 64)
        self.assertEqual(restored.prune_acknowledged(time.time() + 1), 0)
        fake.write_text(hmac.new(b"test-key-" * 4, ("ack:" + first).encode(), hashlib.sha256).hexdigest())
        self.assertEqual(restored.prune_acknowledged(time.time() + 1), 1)
        restored.flush_gap()
        self.assertFalse((self.root / "coverage-gap.pending").exists())
        records = [json.loads(base64.b64decode(json.loads(path.read_text())["payload"]))
                   for path in restored.events.glob("*.json")]
        self.assertEqual(sum(record["kind"] == "COVERAGE_GAP" for record in records), 1)

    def test_rejects_unknown_services_and_ambiguous_ids(self):
        for record in ({**self.record, "service": "other"}, {**self.record, "containerId": "abc"}):
            with self.assertRaises(ValueError):
                self.spool.put(record)


if __name__ == "__main__":
    unittest.main()
