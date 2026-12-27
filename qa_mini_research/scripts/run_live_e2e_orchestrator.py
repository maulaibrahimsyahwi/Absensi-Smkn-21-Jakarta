"""
Live E2E System Testing Orchestrator (Pertemuan 11)
===================================================
1. Starts isolated SQLite Flask backend on http://127.0.0.1:5000
2. Starts React 19 + Vite 8 frontend on https://127.0.0.1:5173
3. Executes Playwright Chromium E2E test suite (captures screenshots + .webm video)
4. Captures visual PNG snapshots of Before-Fix and After-Fix pytest-html reports
5. Cleanly shuts down all child server processes
"""

import os
import sys
import socket
import time
import urllib.request
import subprocess
from playwright.sync_api import sync_playwright

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PROJECT_ROOT = os.path.abspath(os.path.join(ROOT_DIR, ".."))
FRONTEND_DIR = os.path.join(PROJECT_ROOT, "frontend")
EVIDENCE_DIR = os.path.join(ROOT_DIR, "evidence")
SCREENSHOT_DIR = os.path.join(EVIDENCE_DIR, "screenshots")
os.makedirs(SCREENSHOT_DIR, exist_ok=True)

PYTHON_EXE = sys.executable
CHROMIUM_HEADLESS_EXE = os.path.expandvars(
    r"%LOCALAPPDATA%\ms-playwright\chromium_headless_shell-1217\chrome-headless-shell-win64\chrome-headless-shell.exe"
)


def wait_for_url(url, timeout=60):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            req = urllib.request.Request(url, method="GET")
            with urllib.request.urlopen(req, timeout=3) as resp:
                if resp.status < 500:
                    return True
        except Exception:
            time.sleep(0.8)
    return False


def wait_for_tcp_port(host, port, timeout=60):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with socket.create_connection((host, port), timeout=3):
                return True
        except OSError:
            time.sleep(0.8)
    return False


def kill_tree(proc):
    if proc and proc.poll() is None:
        try:
            subprocess.run(
                ["taskkill", "/PID", str(proc.pid), "/T", "/F"],
                capture_output=True,
                timeout=10,
            )
        except Exception:
            try:
                proc.terminate()
            except Exception:
                pass


def snapshot_pytest_html_reports():
    """Render screenshot evidence of Before-Fix & After-Fix pytest-html reports."""
    pairs = [
        ("02_baseline_before_fix_report.html", "09_pytest_baseline_before_fix.png"),
        ("03_regression_after_fix_report.html", "10_pytest_regression_after_fix.png"),
    ]
    with sync_playwright() as p:
        kwargs = {"headless": True}
        if os.path.exists(CHROMIUM_HEADLESS_EXE):
            kwargs["executable_path"] = CHROMIUM_HEADLESS_EXE
        browser = p.chromium.launch(**kwargs)
        page = browser.new_page(viewport={"width": 1280, "height": 860})
        for html_name, png_name in pairs:
            html_path = os.path.join(EVIDENCE_DIR, html_name)
            if os.path.exists(html_path):
                url = "file:///" + html_path.replace("\\", "/")
                page.goto(url, wait_until="load")
                page.wait_for_timeout(400)
                page.screenshot(path=os.path.join(SCREENSHOT_DIR, png_name), full_page=False)
                print(f"[ORCHESTRATOR] Captured {png_name}", flush=True)
        browser.close()


def main():
    backend_proc = None
    frontend_proc = None
    exit_code = 1

    try:
        print("[ORCHESTRATOR] Starting isolated E2E Flask backend (port 5000)...", flush=True)
        backend_log = open(os.path.join(EVIDENCE_DIR, "e2e_backend.log"), "w", encoding="utf-8")
        backend_proc = subprocess.Popen(
            [PYTHON_EXE, os.path.join(ROOT_DIR, "scripts", "run_e2e_backend.py")],
            cwd=PROJECT_ROOT,
            stdout=backend_log,
            stderr=subprocess.STDOUT,
        )
        if not wait_for_url("http://127.0.0.1:5000/api/health", timeout=45):
            print("[ORCHESTRATOR] ERROR: Backend failed to start within 45s!", flush=True)
            return 1
        print("[ORCHESTRATOR] Backend healthy at http://127.0.0.1:5000/api/health", flush=True)

        print("[ORCHESTRATOR] Starting React/Vite frontend dev server (port 5173)...", flush=True)
        frontend_log = open(os.path.join(EVIDENCE_DIR, "e2e_frontend.log"), "w", encoding="utf-8")
        npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
        frontend_proc = subprocess.Popen(
            [npm_cmd, "run", "dev", "--", "--port", "5173", "--host", "127.0.0.1"],
            cwd=FRONTEND_DIR,
            stdout=frontend_log,
            stderr=subprocess.STDOUT,
        )
        if not wait_for_tcp_port("127.0.0.1", 5173, timeout=45):
            print("[ORCHESTRATOR] ERROR: Frontend Vite server failed to start within 45s!", flush=True)
            return 1
        print("[ORCHESTRATOR] Frontend ready at https://127.0.0.1:5173/", flush=True)

        print("[ORCHESTRATOR] Executing Playwright E2E System Test Suite...", flush=True)
        e2e_res = subprocess.run(
            [PYTHON_EXE, os.path.join(ROOT_DIR, "scripts", "run_e2e_playwright.py")],
            cwd=PROJECT_ROOT,
            timeout=180,
        )
        exit_code = e2e_res.returncode

        print("[ORCHESTRATOR] Capturing pytest-html visual snapshots...", flush=True)
        snapshot_pytest_html_reports()

    finally:
        print("[ORCHESTRATOR] Shutting down temporary E2E servers...", flush=True)
        kill_tree(frontend_proc)
        kill_tree(backend_proc)

    return exit_code


if __name__ == "__main__":
    sys.exit(main())
