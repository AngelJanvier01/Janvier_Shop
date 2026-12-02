import tempfile
import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts" / "monitoring"))
from host_collector import ingest_docker_event, ingest_kernel_event, record_host_boot, sample_container
from host_spool import Spool


class CollectorTests(unittest.TestCase):
    def test_boot_change_is_observed_without_guessing_cause(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            boot = root / "proc" / "sys" / "kernel" / "random"
            boot.mkdir(parents=True)
            spool = Spool(root / "spool", b"test-key-" * 4)
            (boot / "boot_id").write_text("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa")
            record_host_boot(spool, root / "proc")
            self.assertEqual(len(list(spool.events.glob("*.json"))), 0)
            (boot / "boot_id").write_text("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb")
            record_host_boot(spool, root / "proc")
            self.assertEqual(len(list(spool.events.glob("*.json"))), 1)
    def test_kernel_requires_same_record_cgroup_id_and_pid(self):
        with tempfile.TemporaryDirectory() as temp:
            spool = Spool(Path(temp) / "spool", b"test-key-" * 4)
            ident = "a" * 64
            info = {"id": ident, "service": "web", "project": "janvier-v2"}
            journal = {"MESSAGE": "oom-kill:constraint=CONSTRAINT_MEMCG,task_memcg=/system.slice/docker-" +
                       ident + ".scope,pid=2907,task=next-server",
                       "__REALTIME_TIMESTAMP": "1796162942000000"}
            ingest_kernel_event(spool, journal, lambda _: info)
            self.assertEqual(len(list(spool.events.glob("*.json"))), 1)
            ingest_kernel_event(spool, {**journal, "MESSAGE": "Killed process 2907 next-server"}, lambda _: info)
            self.assertEqual(len(list(spool.events.glob("*.json"))), 1)
    def test_docker_exit_137_is_a_lifecycle_event_not_a_confirmed_oom(self):
        with tempfile.TemporaryDirectory() as temp:
            spool = Spool(Path(temp) / "spool", b"test-key-" * 4)
            ident = "a" * 64
            info = {"id": ident, "service": "web", "project": "janvier-v2", "exitCode": 137}
            ingest_docker_event(spool, {"id": ident, "Action": "die",
                                      "timeNano": 1796162943000000000,
                                      "Actor": {"Attributes": {"exitCode": "137"}}}, lambda _: info)
            import json
            import base64
            envelope = json.loads(next(spool.events.glob("*.json")).read_text())
            record = json.loads(base64.b64decode(envelope["payload"]))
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
            spool = Spool(root / "spool", b"test-key-" * 4)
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
            spool = Spool(root / "spool", b"test-key-" * 4)
            info = {"id": "a" * 64, "service": "web", "pid": 123, "limit": 100}
            sample_container(spool, info, 1, "2026-12-01T22:09:02Z",
                             root / "proc", root / "cgroup")
            self.assertEqual(len(list(spool.events.glob("*.json"))), 0)


if __name__ == "__main__":
    unittest.main()
