"""Run chapter browser tests against a private database and private ports."""
import argparse
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import time
import urllib.request
import uuid

ROOT = Path(__file__).resolve().parents[1]


def free_port(requested):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", requested or 0))
        return sock.getsockname()[1]


def wait_for(url, process):
    for _ in range(150):
        if process.poll() is not None:
            raise RuntimeError(f"Процесс завершился до запуска {url}")
        try:
            with urllib.request.urlopen(url, timeout=1):
                return
        except OSError:
            time.sleep(.2)
    raise RuntimeError(f"Сервер не ответил: {url}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--suite", choices=["game", "villa", "mobile", "chapter", "integration", "audit", "minigames", "all"], default="game")
    parser.add_argument("--chapter", help="Two-digit chapter number for the chapter suite")
    parser.add_argument("--browser", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--grep", help="Run only matching Playwright test titles")
    parser.add_argument("--backend-port", type=int)
    parser.add_argument("--frontend-port", type=int)
    args = parser.parse_args()
    if args.suite == "chapter":
        if not args.chapter or args.chapter not in [f"{n:02}" for n in range(3,10)]:
            parser.error("Для chapter укажи --chapter от 03 до 09")
        chapter_tests = ROOT / "frontend" / "tests" / "chapters" / ("ch" + args.chapter)
        if not chapter_tests.is_dir():
            parser.error(f"Каталог тестов не найден: {chapter_tests}")
    elif args.chapter:
        parser.error("--chapter используется вместе с --suite chapter")
    if args.suite == "all":
        jobs = [["--suite", s] for s in ("game", "villa", "mobile", "integration", "audit")]
        jobs += [["--suite", "chapter", "--chapter", f"{n:02}"] for n in range(3, 10)]
        return max(subprocess.call([sys.executable, __file__, *job, "--browser", args.browser])
                   for job in jobs)
    backend = free_port(args.backend_port)
    frontend = free_port(args.frontend_port)
    if backend == frontend:
        raise ValueError("Порты должны различаться")
    run = ROOT / ".test-runs" / uuid.uuid4().hex
    run.mkdir(parents=True)
    api = f"http://127.0.0.1:{backend}"
    web = f"http://127.0.0.1:{frontend}"
    env = os.environ.copy()
    env.pop("TEST_DATABASE_URL", None)
    env.pop("VILLA_WAIT_SECONDS", None)
    for key in ("E2E_FIXTURE_CHAPTERS", "E2E_FIXTURE_TARGET", "E2E_FIXTURE_INTEGRATION", "E2E_FIXTURE_PUBLISH_ALL"):
        env.pop(key, None)
    if args.suite == "integration":
        env.update(E2E_FIXTURE_CHAPTERS="03,04", E2E_FIXTURE_INTEGRATION="1")
    elif args.suite == "chapter":
        target = int(args.chapter)
        env.update(E2E_FIXTURE_CHAPTERS=",".join(f"{n:02}" for n in range(3,target)),
                   E2E_FIXTURE_TARGET=str(target))
    elif args.suite == "minigames":
        env.update(E2E_FIXTURE_TARGET="9", E2E_FIXTURE_PUBLISH_ALL="1")
    env.update({
        "DATABASE_URL": "sqlite:///" + (run / "lavberries-e2e-session.db").as_posix(),
        "UPLOAD_DIR": str(run / "uploads"), "E2E_ISOLATED": "1",
        "E2E_CLOCK_TOKEN": secrets.token_urlsafe(32),
        "E2E_ADMIN_EMAIL": "admin@test.local", "E2E_ADMIN_PASSWORD": secrets.token_urlsafe(24),
        "E2E_URL": web, "E2E_API_URL": api, "API_PROXY_TARGET": api, "PUBLIC_ORIGIN": web,
        "E2E_ARTIFACT_DIR": str(run / "playwright"), "E2E_BROWSER": args.browser,
        "VITE_CACHE_DIR": str(run / "vite-cache"),
        "GAME_SCREENSHOT_DIR": str(run / "game-shots"),
        "VILLA_SCREENSHOT_DIR": str(run / "villa-shots"), "VILLA_E2E": "1",
    })
    (run / "session.json").write_text(json.dumps({
        "backend_port": backend, "frontend_port": frontend,
        "database": str(run / "lavberries-e2e-session.db"),
        "artifacts": str(run / "playwright"),
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    local_browsers = ROOT / "frontend" / ".playwright-browsers"
    if args.browser == "webkit" and local_browsers.is_dir():
        env["PLAYWRIGHT_BROWSERS_PATH"] = str(local_browsers)
    processes = []
    with (run / "servers.log").open("w", encoding="utf-8") as log:
        try:
            server = subprocess.Popen([sys.executable, "-m", "uvicorn", "e2e_server:app",
                "--app-dir", "tests", "--host", "127.0.0.1", "--port", str(backend)],
                cwd=ROOT / "backend", env=env, stdout=log, stderr=subprocess.STDOUT)
            processes.append(server)
            wait_for(api + "/health", server)
            dist = str(run / "dist")
            config = ["--config", "vite.e2e.config.ts"] if args.suite in ("chapter", "integration", "minigames") else []
            subprocess.run(["node", "node_modules/vite/bin/vite.js", "build",
                *config, "--outDir", dist], cwd=ROOT / "frontend", env=env, stdout=log, stderr=subprocess.STDOUT, check=True)
            vite = subprocess.Popen(["node", "node_modules/vite/bin/vite.js", "preview",
                *config, "--outDir", dist,
                "--host", "127.0.0.1", "--port", str(frontend), "--strictPort"],
                cwd=ROOT / "frontend", env=env, stdout=log, stderr=subprocess.STDOUT)
            processes.append(vite)
            wait_for(web, vite)
            base = ["node", "node_modules/@playwright/test/cli.js", "test"]
            suites = {
                "villa": ["--config=playwright.villa.config.ts"],
                "game": ["game.spec.ts", "chapter-one-coordinates.spec.ts", "game-atlas.spec.ts"],
                "mobile": ["adventure-mobile.spec.ts"],
                "chapter": [rf"chapters[\\/]ch{args.chapter}"] if args.chapter else [],
                "integration": ["chapter-integration.spec.ts"],
                "audit": ["full-game-mobile.spec.ts"],
                "minigames": [r"chapters[\\/]ch03", r"chapters[\\/]ch05",
                              r"chapters[\\/]ch06", r"chapters[\\/]ch08"],
            }
            selected = ["game", "villa", "mobile"] if args.suite == "all" else [args.suite]
            if args.suite == "all" and (ROOT / "frontend" / "tests" / "chapters").is_dir():
                selected.append("chapter")
            print(f"E2E_SESSION={run}", flush=True)
            result = 0
            for suite in selected:
                options = ["chapters"] if suite == "chapter" and not args.chapter else suites[suite]
                filters = ["--grep", args.grep] if args.grep else []
                result = max(result, subprocess.call(base + options + filters, cwd=ROOT / "frontend", env=env))
            return result
        finally:
            for process in reversed(processes):
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


if __name__ == "__main__":
    sys.exit(main())
