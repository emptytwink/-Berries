"""Run two isolated browser sessions concurrently and verify their resources."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser", choices=["chromium", "webkit"], default="chromium")
    args = parser.parse_args()
    env = {**os.environ, "PYTHONUTF8": "1"}
    command = [sys.executable, str(ROOT / "tools/run_chapter_e2e.py"),
               "--suite", "integration", "--browser", args.browser]
    processes = [subprocess.Popen(command, cwd=ROOT, env=env, stdout=subprocess.PIPE,
                                  stderr=subprocess.STDOUT, text=True, encoding="utf-8") for _ in range(2)]
    results = [(process, process.communicate()[0]) for process in processes]
    sessions = []
    for process, output in results:
        print(output, end="")
        if process.returncode: return process.returncode
        marker = next((line for line in output.splitlines() if line.startswith("E2E_SESSION=")), None)
        if not marker: raise RuntimeError("Missing session metadata")
        directory = Path(marker.split("=", 1)[1])
        session = json.loads((directory / "session.json").read_text(encoding="utf-8"))
        if not Path(session["database"]).is_file() or not Path(session["artifacts"]).is_dir():
            raise RuntimeError("Session artifacts missing")
        sessions.append(session)
    ports = [s[key] for s in sessions for key in ("backend_port", "frontend_port")]
    if len(set(ports)) != 4 or sessions[0]["database"] == sessions[1]["database"] or sessions[0]["artifacts"] == sessions[1]["artifacts"]:
        raise RuntimeError("Sessions share ports, database or artifacts")
    print("PASS: separate ports, databases and artifact directories")
    return 0


if __name__ == "__main__":
    sys.exit(main())
