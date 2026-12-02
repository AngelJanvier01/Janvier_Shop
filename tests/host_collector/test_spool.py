import json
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
        self.spool = Spool(self.root, max_records=2, max_bytes=4096)
        self.record = {"kind": "OOM", "source": "CGROUP", "service": "web",
                       "containerId": "a" * 64, "observedAt": "2026-12-01T22:09:02Z"}

    def tearDown(self):
        self.directory.cleanup()

    def test_durable_deduplicated_and_minimized(self):
        ident = self.spool.put(self.record)
        self.assertEqual(ident, Spool(self.root).put(self.record))
        data = json.loads((self.spool.events / (ident + ".json")).read_text())
        self.assertEqual(data, self.record)
        self.assertEqual(len(list(self.spool.events.glob("*.json"))), 1)
        with self.assertRaises(ValueError):
            self.spool.put({**self.record, "authorization": "Bearer secret"})

    def test_full_never_deletes_unacknowledged_and_prunes_only_acknowledged(self):
        first = self.spool.put(self.record)
        self.spool.put({**self.record, "observedAt": "2026-12-01T22:09:55Z"})
        with self.assertRaises(BufferError):
            self.spool.put({**self.record, "observedAt": "2026-12-01T22:10:00Z"})
        (self.spool.acks / (first + ".ack")).write_text("")
        self.assertEqual(self.spool.prune_acknowledged(time.time() + 1), 1)
        self.assertEqual(len(list(self.spool.events.glob("*.json"))), 1)

    def test_rejects_unknown_services_and_ambiguous_ids(self):
        for record in ({**self.record, "service": "other"}, {**self.record, "containerId": "abc"}):
            with self.assertRaises(ValueError):
                self.spool.put(record)


if __name__ == "__main__":
    unittest.main()
