#!/usr/bin/env python3
"""Host-side collector. It never accepts commands from the web or stores raw logs."""
import json
import os
import re
import subprocess
import tempfile
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

from host_spool import SERVICES, Spool, utc_now

PROJECT = "janvier-v2"
DOCKER = "/usr/bin/docker"
CGROUP = Path("/sys/fs/cgroup")
PROC = Path("/proc")
INSPECT_FORMAT = (
    '{"id":{{json .Id}},"pid":{{.State.Pid}},"exitCode":{{.State.ExitCode}},'
    '"limit":{{.HostConfig.Memory}},"service":{{json (index .Config.Labels "com.docker.compose.service")}},'
    '"project":{{json (index .Config.Labels "com.docker.compose.project")}}}'
)


def read_number(path):
    try:
        value = path.read_text(encoding="ascii").strip()
        return int(value) if value.isdecimal() else None
    except (OSError, ValueError):
        return None


def inspect(container):
    if not re.fullmatch(r"[a-f0-9]{64}", container):
        raise ValueError("full container id required")
    result = subprocess.run(
        [DOCKER, "inspect", "--format", INSPECT_FORMAT, container],
        check=True, capture_output=True, text=True, timeout=5,
    )
    if len(result.stdout) > 2048:
        raise ValueError("inspection exceeds limit")
    data = json.loads(result.stdout)
    if data["id"] != container or data["project"] != PROJECT or data["service"] not in SERVICES:
        raise ValueError("container outside allowlist")
    return data


def cgroup_memory(container, pid, proc_root=PROC, cgroup_root=CGROUP):
    """Read only the current v2 cgroup, bound to the exact inspected container ID."""
    if not isinstance(pid, int) or pid <= 0:
        return None
    try:
        line = (proc_root / str(pid) / "cgroup").read_text(encoding="ascii").strip()
        if not line.startswith("0::/"):
            return None
        relative = line[4:]
        if not any(part in (container, "docker-" + container + ".scope")
                   for part in Path(relative).parts) or ".." in Path(relative).parts:
            return None
        root = cgroup_root.resolve()
        group = (root / relative).resolve()
        if not group.is_relative_to(root):
            return None
        events = {}
        for entry in (group / "memory.events").read_text(encoding="ascii").splitlines():
            key, _, value = entry.partition(" ")
            if key == "oom_kill" and value.isdecimal():
                events[key] = int(value)
        return {
            "memoryCurrent": read_number(group / "memory.current"),
            "memoryPeak": read_number(group / "memory.peak"),
            "swapCurrent": read_number(group / "memory.swap.current"),
            "oomKillCount": events.get("oom_kill"),
        }
    except (OSError, UnicodeError):
        return None


def sample_container(spool, info, previous, timestamp, proc_root=PROC, cgroup_root=CGROUP):
    ident, service = info["id"], info["service"]
    measurement = cgroup_memory(ident, info["pid"], proc_root, cgroup_root)
    if measurement is None:
        return previous
    record = {"kind": "MEMORY", "source": "CGROUP", "service": service,
              "containerId": ident, "observedAt": timestamp}
    record.update({key: value for key, value in measurement.items() if value is not None})
    if isinstance(info["limit"], int) and info["limit"] > 0:
        record["memoryLimit"] = info["limit"]
    spool.put(record)
    count = measurement["oomKillCount"]
    if count is not None and previous is not None and count > previous:
        spool.put({"kind": "OOM", "source": "CGROUP", "service": service,
                   "containerId": ident, "observedAt": timestamp, "oomKillCount": count,
                   "oomKillDelta": count - previous})
    return count


def host_memory(proc_root=PROC):
    allowed = {"MemTotal": "hostMemoryTotal", "MemAvailable": "hostMemoryAvailable",
               "SwapTotal": "hostSwapTotal", "SwapFree": "hostSwapFree"}
    result = {}
    try:
        for line in (proc_root / "meminfo").read_text(encoding="ascii").splitlines():
            key, _, raw = line.partition(":")
            parts = raw.split()
            if key in allowed and len(parts) == 2 and parts[0].isdecimal() and parts[1] == "kB":
                result[allowed[key]] = int(parts[0]) * 1024
    except OSError:
        pass
    try:
        value = (proc_root / "uptime").read_text(encoding="ascii").split()[0].split(".")[0]
        if value.isdecimal():
            result["hostUptimeSeconds"] = int(value)
    except (OSError, IndexError):
        pass
    return result


def record_host_boot(spool, proc_root=PROC):
    boot_id = (proc_root / "sys/kernel/random/boot_id").read_text(encoding="ascii").strip()
    if not re.fullmatch(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}", boot_id):
        raise ValueError("invalid boot id")
    marker = spool.root / "last-boot-id"
    if marker.is_symlink():
        raise ValueError("invalid boot marker")
    previous = marker.read_text(encoding="ascii") if marker.exists() else None
    if previous and previous != boot_id:
        spool.put({"kind": "HOST_REBOOT", "source": "HOST", "service": "host",
                   "observedAt": utc_now(), "bootId": boot_id})
    fd, name = tempfile.mkstemp(prefix=".boot-", dir=spool.root)
    try:
        with os.fdopen(fd, "w", encoding="ascii") as stream:
            os.chmod(name, 0o600)
            stream.write(boot_id)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(name, marker)
    finally:
        if os.path.exists(name):
            os.unlink(name)


def read_container_ids():
    result = subprocess.run(
        [DOCKER, "ps", "--no-trunc", "--filter", "label=com.docker.compose.project=" + PROJECT,
         "--format", "{{.ID}}"], check=True, capture_output=True, text=True, timeout=5,
    )
    if len(result.stdout) > 32768:
        raise ValueError("too many containers")
    return [line for line in result.stdout.splitlines() if re.fullmatch(r"[a-f0-9]{64}", line)]


def event_timestamp(nanoseconds):
    if type(nanoseconds) is not int or nanoseconds <= 0:
        raise ValueError("event timestamp unavailable")
    return datetime.fromtimestamp(nanoseconds / 1_000_000_000, timezone.utc).isoformat(
        timespec="milliseconds"
    ).replace("+00:00", "Z")


def ingest_docker_event(spool, event, inspect_fn=inspect):
    action = event.get("Action")
    kinds = {"start": "CONTAINER_START", "die": "CONTAINER_DIE", "oom": "OOM_HINT"}
    ident = event.get("id")
    if action not in kinds or not isinstance(ident, str) or not re.fullmatch(r"[a-f0-9]{64}", ident):
        return
    info = inspect_fn(ident)
    if info["id"] != ident or info["project"] != PROJECT or info["service"] not in SERVICES:
        return
    record = {"kind": kinds[action], "source": "DOCKER", "service": info["service"],
              "containerId": ident, "observedAt": event_timestamp(event.get("timeNano"))}
    if action == "die":
        exit_value = event.get("Actor", {}).get("Attributes", {}).get("exitCode", "")
        if isinstance(exit_value, str) and exit_value.isdecimal():
            record["exitCode"] = int(exit_value)
    spool.put(record)


def watch_docker_events(spool):
    while True:
        try:
            spool.note_gap()
            with subprocess.Popen(
                [DOCKER, "events", "--filter", "type=container", "--filter",
                 "label=com.docker.compose.project=" + PROJECT, "--format", "{{json .}}"],
                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
            ) as process:
                assert process.stdout is not None
                while line := process.stdout.readline(8193):
                    if len(line) > 8192 or not line.endswith("\n"):
                        continue
                    try:
                        ingest_docker_event(spool, json.loads(line))
                    except (ValueError, KeyError, TypeError, OSError, subprocess.SubprocessError, BufferError):
                        spool.note_gap()
                        print("docker-event-unavailable", flush=True)
        except (OSError, BufferError):
            spool.note_gap()
            print("docker-event-stream-unavailable", flush=True)
        time.sleep(5)


def ingest_kernel_event(spool, journal, inspect_fn=inspect):
    message = journal.get("MESSAGE")
    micros = journal.get("__REALTIME_TIMESTAMP")
    if not isinstance(message, str) or "oom-kill:" not in message or not isinstance(micros, str) or not micros.isdecimal():
        return
    match = re.search(r"(?:docker-|docker/)([a-f0-9]{64})(?:\.scope)?(?:[,/\s]|$)", message)
    pid = re.search(r"(?:^|[,\s])pid=(\d+)(?:[,\s]|$)", message)
    if not match or not pid:
        return
    info = inspect_fn(match.group(1))
    if info["project"] != PROJECT or info["service"] not in SERVICES or info["id"] != match.group(1):
        return
    timestamp = datetime.fromtimestamp(int(micros) / 1_000_000, timezone.utc).isoformat(
        timespec="milliseconds"
    ).replace("+00:00", "Z")
    spool.put({"kind": "OOM", "source": "KERNEL", "service": info["service"],
               "containerId": info["id"], "pid": int(pid.group(1)), "observedAt": timestamp})


def watch_kernel(spool):
    while True:
        try:
            spool.note_gap()
            with subprocess.Popen(
                ["/usr/bin/journalctl", "--dmesg", "--follow", "--no-pager", "--output=json"],
                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
            ) as process:
                assert process.stdout is not None
                while line := process.stdout.readline(16385):
                    if len(line) > 16384 or not line.endswith("\n"):
                        continue
                    try:
                        ingest_kernel_event(spool, json.loads(line))
                    except (ValueError, KeyError, TypeError, OSError, subprocess.SubprocessError, BufferError):
                        spool.note_gap()
                        print("kernel-event-unavailable", flush=True)
        except (OSError, BufferError):
            print("kernel-stream-unavailable", flush=True)
        time.sleep(5)


def run():
    key_file = Path("/etc/janvier-forensics/collector.key")
    if (key_file.is_symlink() or not key_file.is_file() or key_file.stat().st_mode & 0o077
            or not 32 <= key_file.stat().st_size <= 4096):
        raise PermissionError("collector key must be a private regular file")
    key = key_file.read_bytes()
    spool = Spool(os.environ.get("JANVIER_FORENSIC_SPOOL", "/var/lib/janvier-forensics"), key)
    previous = {}
    next_prune = 0.0
    record_host_boot(spool)
    # Initial baseline is not an OOM event. A restart or unavailable source is a coverage gap.
    threading.Thread(target=watch_docker_events, args=(spool,), daemon=True).start()
    threading.Thread(target=watch_kernel, args=(spool,), daemon=True).start()
    while True:
        timestamp = utc_now()
        try:
            if time.monotonic() >= next_prune:
                # PostgreSQL already committed these records; keep a short replay
                # buffer while never deleting unacknowledged files for space.
                spool.prune_acknowledged(time.time() - 600)
                next_prune = time.monotonic() + 60
            spool.flush_gap()
            spool.put({"kind": "HOST", "source": "HOST", "service": "host",
                       "observedAt": timestamp, **host_memory()})
            for ident in read_container_ids():
                try:
                    info = inspect(ident)
                    previous[ident] = sample_container(spool, info, previous.get(ident), timestamp)
                except (OSError, ValueError, subprocess.SubprocessError):
                    continue
        except (OSError, ValueError, subprocess.SubprocessError, BufferError):
            try:
                spool.note_gap()
            except OSError:
                pass
            # Raw exception text can contain sensitive host details. No false success is logged.
            print("collector-cycle-failed", flush=True)
        time.sleep(15)


if __name__ == "__main__":
    run()
