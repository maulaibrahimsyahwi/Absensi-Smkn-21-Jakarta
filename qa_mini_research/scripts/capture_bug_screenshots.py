"""
Capture Dedicated Per-Bug Evidence Screenshots (BUG-01..BUG-06: Critical & High)
================================================================================
Membuka bukti HTML baseline nyata (evidence/02_baseline_before_fix_report.html)
dan menangkap elemen failure traceback spesifik per bug ke folder
evidence/screenshots/bugs/.
"""

import os
from playwright.sync_api import sync_playwright

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
EVIDENCE_DIR = os.path.join(ROOT_DIR, "evidence")
BUG_SHOT_DIR = os.path.join(EVIDENCE_DIR, "screenshots", "bugs")
os.makedirs(BUG_SHOT_DIR, exist_ok=True)

CHROMIUM_HEADLESS_EXE = os.path.expandvars(
    r"%LOCALAPPDATA%\ms-playwright\chromium_headless_shell-1217\chrome-headless-shell-win64\chrome-headless-shell.exe"
)

BUG_TARGETS = [
    ("BUG-01", "bug_01_izin_nameerror_500.png", ["test_tc01_bug01_"]),
    ("BUG-02", "bug_02_push_test_jwt_key.png", ["test_tc12_bug02_"]),
    ("BUG-03", "bug_03_push_idor_unauth.png", ["test_tc13_bug03_", "test_tc14_bug03_"]),
    ("BUG-04", "bug_04_perpus_device_bypass.png", ["test_tc04_bug04_"]),
    ("BUG-05", "bug_05_esignature_bypass.png", ["test_tc15_bug05_", "test_tc16_bug05_"]),
    ("BUG-06", "bug_06_gps_nan_bypass.png", ["test_tc08_bug06_"]),
    ("BUG-07", "bug_07_pelanggaran_poin_state.png", ["test_tc21_bug07_", "test_tc22_bug07_"]),
    ("BUG-08", "bug_08_staf_cache_stale.png", ["test_tc18_bug08_", "test_tc19_bug08_"]),
    ("BUG-09", "bug_09_pjj_idor_bool.png", ["test_tc24_bug09_", "test_tc25_bug09_"]),
    ("BUG-10", "bug_10_vapid_hardcoded_prod.png", ["test_tc27_bug10_"]),
]


def main():
    html_path = os.path.join(EVIDENCE_DIR, "02_baseline_before_fix_report.html")
    url = "file:///" + html_path.replace("\\", "/")

    with sync_playwright() as p:
        kwargs = {"headless": True}
        if os.path.exists(CHROMIUM_HEADLESS_EXE):
            kwargs["executable_path"] = CHROMIUM_HEADLESS_EXE
        browser = p.chromium.launch(**kwargs)
        page = browser.new_page(viewport={"width": 1240, "height": 900})
        page.goto(url, wait_until="load")
        page.wait_for_timeout(400)

        for bug_id, filename, test_prefixes in BUG_TARGETS:
            # Filter DOM so only the matching failure tbody rows remain visible inside #results-table
            matched = page.evaluate(
                """(prefixes) => {
                    const tbodies = Array.from(document.querySelectorAll('#results-table tbody.results-table-row'));
                    let count = 0;
                    for (const tb of tbodies) {
                        const txt = tb.innerText || '';
                        const hit = prefixes.some(p => txt.includes(p));
                        tb.style.display = hit ? '' : 'none';
                        if (hit) {
                            count++;
                            const extras = tb.querySelectorAll('.extra, .extras-row');
                            for (const ex of extras) {
                                ex.classList.remove('collapsed');
                                ex.style.display = '';
                            }
                            const log = tb.querySelector('.log');
                            if (log) {
                                log.style.maxHeight = 'none';
                                log.style.overflow = 'visible';
                            }
                        }
                    }
                    return count;
                }""",
                test_prefixes,
            )
            assert matched > 0, f"No rows matched for {bug_id} ({test_prefixes})"
            out_path = os.path.join(BUG_SHOT_DIR, filename)
            table_loc = page.locator("#results-table")
            table_loc.screenshot(path=out_path)
            print(f"[BUG SHOT] Captured {bug_id} ({matched} rows) -> {out_path}", flush=True)

        browser.close()


if __name__ == "__main__":
    main()
