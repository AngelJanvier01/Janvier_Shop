import tempfile
import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts" / "monitoring"))
from host_collector import ingest_docker_event, sample_container
from host_spool import Spool


class CollectorTests(unittest.TestCase):
    def test_docker_exit_137_is_a_lifecycle_event_not_a_confirmed_oom(self):
        with tempfile.TemporaryDirectory() as temp:
            spool = Spool(Path(temp) / "spool")
            ident = "a" * 64
            info = {"id": ident, "service": "web", "project": "janvier-v2", "exitCode": 137}
            ingest_docker_event(spool, {"id": ident, "Action": "die",
                                      "timeNano": 1796162943000000000}, lambda _: info)
            import json
            record = json.loads(next(spool.events.glob("*.json")).read_text())
            self.assertEqual(record["kind"], "CONTAINER_DIE")
            self.assertEqual(record["exitCode"], 137)
    def test_cgroup_counter_increase_records_correlated_oom(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            ident = "a" * 64
            group = root / "cgroup" / "docker" / ident
            group.mkdir(parents=True)
            proc = root / "proc" / "123"
            proc.mkdir(parents=True)
            (proc / "cgroup").write_text("0::/docker/" + ident)
            for name, value in (("memory.current", "90"), ("memory.peak", "95"),
                                ("memory.swap.current", "5"), ("memory.events", "oom_kill 2\n")):
                (group / name).write_text(value)
            spool = Spool(root / "spool")
            info = {"id": ident, "service": "web", "pid": 123, "limit": 100}
            count = sample_container(spool, info, 1, "2026-12-01T22:09:02Z",
                                     root / "proc", root / "cgroup")
            self.assertEqual(count, 2)
            self.assertEqual(len(list(spool.events.glob("*.json"))), 2)

    def test_wrong_cgroup_identity_does_not_attribute_oom(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            proc = root / "proc" / "123"
            proc.mkdir(parents=True)
            (proc / "cgroup").write_text("0::/docker/" + "b" * 64)
            spool = Spool(root / "spool")
            info = {"id": "a" * 64, "service": "web", "pid": 123, "limit": 100}
            sample_container(spool, info, 1, "2026-12-01T22:09:02Z",
                             root / "proc", root / "cgroup")
            self.assertEqual(len(list(spool.events.glob("*.json"))), 0)


if __name__ == "__main__":
    unittest.main()
