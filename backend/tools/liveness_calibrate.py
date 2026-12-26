#!/usr/bin/env python3
"""
Kalibrasi ambang liveness & aturan cahaya dengan data NYATA sekolah (jalankan dari folder backend).

Mode 1 - distribusi metrik liveness dari foto/frame siswa ASLI (mata terbuka, kondisi nyata pagi hari):
    python liveness_calibrate.py metrics  <folder_gambar> [--width 480]
  -> persentil glare_ratio, face_sharpness, face_sharpness_crop, openness_score, lalu saran ambang:
     LIVENESS_GLARE_MAX  >= p99.5 glare   (agar <0,5% siswa asli terblokir)
     LIVENESS_SHARP_MIN  <= p1 sharpness  (lantai absolut; gerbang utama adalah patokan relatif)

Mode 2 - A/B aturan cahaya (FACE_LUMA_GATE) pada pasangan enrolment vs probe:
    python liveness_calibrate.py illum <folder_siswa> [--enroll 1]
  struktur: <folder_siswa>/<id_siswa>/*.jpg  (urut nama; --enroll gambar pertama = enrolment, sisanya probe)
  -> membandingkan skor cosine genuine (siswa sama) dan impostor tertinggi antar siswa untuk mode "frame" vs
     "face_or_frame". Aktifkan "face_or_frame" HANYA bila genuine naik tanpa impostor mendekati 0,363.
Tidak ada gambar yang diunggah/disimpan; hanya angka yang dicetak.
"""
import argparse, glob, os, sys
import numpy as np, cv2

sys.path.insert(0, os.getcwd())
import face_utils as fu


def b64(im, w=None, q=80):
    import base64
    if w and im.shape[1] != w:
        im = cv2.resize(im, (w, int(im.shape[0] * w / im.shape[1])), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, q])
    return "data:image/jpeg;base64," + base64.b64encode(buf).decode()


def pct(a, qs=(1, 5, 50, 95, 99, 99.5)):
    return "  ".join(f"p{q}={np.percentile(a, q):.3g}" for q in qs) if len(a) else "(kosong)"


def mode_metrics(folder, width):
    rows = {"glare_ratio": [], "face_sharpness": [], "face_sharpness_crop": [], "openness_score": []}
    miss = 0
    files = sorted(sum((glob.glob(os.path.join(folder, "**", e), recursive=True) for e in ("*.jpg", "*.jpeg", "*.png")), []))
    for f in files:
        im = cv2.imread(f)
        if im is None:
            continue
        r = fu.analyze_liveness(b64(im, width))
        if not r.get("face_detected"):
            miss += 1
            continue
        for k in rows:
            if k in r:
                rows[k].append(float(r[k]))
    n = len(rows["openness_score"])
    print(f"gambar: {len(files)}  wajah terdeteksi: {n}  tidak terdeteksi: {miss}")
    for k, v in rows.items():
        print(f"{k:22s} {pct(v)}")
    if n >= 30:
        print("\nSaran awal (verifikasi manual):")
        print(f"  LIVENESS_GLARE_MAX={max(0.18, np.percentile(rows['glare_ratio'], 99.5) * 1.2):.2f}")
        print(f"  LIVENESS_SHARP_MIN={max(1.0, np.percentile(rows['face_sharpness'], 1) * 0.6):.1f}")
    else:
        print("\nKurang dari 30 sampel: terlalu sedikit untuk menyimpulkan ambang.")


def embed(path, mode):
    fu.FACE_LUMA_GATE = mode
    im = cv2.imread(path)
    e = fu.get_face_encoding(b64(im, 640)) if im is not None else None
    return None if e is None else np.asarray(e, dtype=np.float32) / (np.linalg.norm(e) or 1.0)


def mode_illum(folder, n_enroll):
    ids = sorted(d for d in os.listdir(folder) if os.path.isdir(os.path.join(folder, d)))
    data = {}
    for sid in ids:
        files = sorted(sum((glob.glob(os.path.join(folder, sid, e)) for e in ("*.jpg", "*.jpeg", "*.png")), []))
        if len(files) > n_enroll:
            data[sid] = (files[:n_enroll], files[n_enroll:])
    for mode in ("frame", "face_or_frame"):
        enrol = {s: [e for e in (embed(f, "frame") for f in fs[0]) if e is not None] for s, fs in data.items()}  # enrolment lama = aturan lama
        gen, imp, fail = [], [], 0
        for s, (_, probes) in data.items():
            for p in probes:
                q = embed(p, mode)
                if q is None or not enrol[s]:
                    fail += 1
                    continue
                gen.append(max(float(e @ q) for e in enrol[s]))
                imp += [max(float(e @ q) for e in enrol[o]) for o in data if o != s and enrol[o]]
        ok = sum(g >= 0.363 for g in gen)
        print(f"[{mode:13s}] probe={len(gen)} gagal_deteksi={fail}  genuine>=0.363: {ok}/{len(gen)}  genuine: {pct(gen,(5,50))}  impostor_max={max(imp) if imp else float('nan'):.3f}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["metrics", "illum"])
    ap.add_argument("folder")
    ap.add_argument("--width", type=int, default=480)
    ap.add_argument("--enroll", type=int, default=1)
    a = ap.parse_args()
    mode_metrics(a.folder, a.width) if a.mode == "metrics" else mode_illum(a.folder, a.enroll)
