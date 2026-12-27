"""Business logic for offline emergency queue synchronization (/api/presensi/sync_offline)."""

from datetime import datetime, time, timedelta, timezone
from flask import request, jsonify

from config import SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE, MAX_RADIUS_SEKOLAH, SEKOLAH_POLYGON
from models import db, Siswa, AbsensiHarian, AbsensiPerpustakaan, PengaturanJadwal, PelanggaranSiswa
from face_utils import verify_face
from utils.helpers import (
    calculate_distance_meters,
    is_point_in_polygon,
    verify_anti_fake_gps,
    check_status_kehadiran,
    is_kelas_pjj,
    get_flattened_known_faces,
    get_holiday_status,
    get_active_schedule,
    get_cached_school_context,
    now_wib,
)
from routes.pelanggaran_routes import catat_pelanggaran_terlambat
from utils.realtime_bus import notify_data_changed

from services.presensi.tickets import (
    _check_definitely_outside_school,
    _twin_pool,
    get_twin_groups,
)


def _parse_offline_timestamp_wib(raw_waktu, fallback_dt, wib_tz):
    """Konversi waktu captured_at (UTC ISO / String) ke naive WIB datetime."""
    if raw_waktu:
        try:
            if isinstance(raw_waktu, str) and (raw_waktu.endswith('Z') or '+' in raw_waktu or 'T' in raw_waktu):
                parsed_utc = datetime.fromisoformat(raw_waktu.replace('Z', '+00:00'))
                if parsed_utc.tzinfo is not None:
                    return parsed_utc.astimezone(wib_tz).replace(tzinfo=None)
                return parsed_utc
            if isinstance(raw_waktu, str):
                return datetime.strptime(raw_waktu, "%Y-%m-%d %H:%M:%S")
        except Exception:
            pass
    return fallback_dt


def _is_in_siswa_emergency_window(record_dt, now_wib_val):
    """AUTH-02 & AUD-08: Pastikan rekaman offline mandiri siswa berada dalam jendela Mode Darurat Jaringan."""
    cfg_j = PengaturanJadwal.query.first()
    darurat_aktif = bool(cfg_j and cfg_j.mode_darurat_jaringan)
    act_at = getattr(cfg_j, 'mode_darurat_activated_at', None) if cfg_j else None
    deact_at = getattr(cfg_j, 'mode_darurat_deactivated_at', None) if cfg_j else None

    if act_at is not None:
        window_end = now_wib_val if darurat_aktif else deact_at
        if window_end is not None and (act_at - timedelta(minutes=2)) <= record_dt <= (window_end + timedelta(minutes=2)):
            return True
        return False

    # Kompatibilitas baris lama sebelum kolom timestamp migrasi terisi: batasi pada hari yang sama
    return bool(darurat_aktif and record_dt.date() == now_wib_val.date())


def handle_sync_offline():
    """
    Endpoint Buffer Darurat Pemadaman Internet & Listrik Total (Offline Emergency Kiosk/Client Sync).
    Menerima batch bukti transaksi presensi lokal yang tersimpan di browser kiosk/klien saat offline.
    Server memverifikasi biometrik wajah, menghitung waktu WIB, memvalidasi geofence & jadwal,
    menentukan status kehadiran, dan mengembalikan hasil per-item.
    """
    data = request.json or {}
    records = data.get('records', [])
    if not isinstance(records, list) or len(records) == 0:
        return jsonify({"success": False, "message": "Tidak ada data antrean presensi offline yang dikirim."}), 400
    if len(records) > 10:
        return jsonify({
            "success": False,
            "message": "Batas antrean offline maksimal 10 rekaman per batch untuk menjaga kestabilan server.",
        }), 400

    current_u = getattr(request, 'current_user', {})
    user_role = str(getattr(request, 'user_role', current_u.get('role', ''))).lower()
    user_id = getattr(request, 'user_id', current_u.get('user_id'))

    now_wib_val = now_wib()
    ctx = get_cached_school_context(now_wib_val)
    j_dict = ctx.get("jadwal_dict") or {}
    curr_ta = j_dict.get("tahun_ajaran") or "2026/2027"
    curr_sem = j_dict.get("semester") or "Ganjil"

    wib_tz = timezone(timedelta(hours=7))
    synced_count = 0
    updated_earlier_count = 0
    duplicate_count = 0
    failed_count = 0
    results = []

    # Cache known faces untuk efisiensi jika ada banyak record kiosk dalam batch
    cached_encodings = None
    cached_siswa_ids = None
    cached_twin_groups = {}

    for item in records:
        item_id = item.get('id')
        try:
            with db.session.begin_nested():
                mode = item.get('mode', 'kiosk')
                tipe = item.get('tipe', 'harian')
                keperluan = item.get('keperluan', 'Kunjungan Perpustakaan')
                image_data = item.get('image')
                expected_siswa_id = item.get('expected_siswa_id') or item.get('siswa_id')
                device_id = item.get('device_id')
                latitude = item.get('latitude')
                longitude = item.get('longitude')
                raw_waktu = item.get('captured_at') or item.get('waktu')

                # Otorisasi peran: Siswa hanya boleh menyinkronkan presensi harian mandiri akun sendiri (bukan perpustakaan)
                if user_role == 'siswa':
                    if tipe == 'perpustakaan':
                        failed_count += 1
                        results.append({
                            "id": item_id,
                            "status": "rejected",
                            "reason": "Akun siswa tidak diizinkan menyinkronkan presensi perpustakaan mandiri.",
                        })
                        continue
                    if mode != 'mandiri' or str(expected_siswa_id) != str(user_id):
                        failed_count += 1
                        results.append({
                            "id": item_id,
                            "status": "rejected",
                            "reason": "Siswa hanya diizinkan menyinkronkan presensi mandiri akun sendiri.",
                        })
                        continue

                record_dt = _parse_offline_timestamp_wib(raw_waktu, now_wib_val, wib_tz)

                # Batas umur rekaman: maksimal 48 jam dan tidak boleh di masa depan (> 5 menit toleransi drift)
                if record_dt > now_wib_val + timedelta(minutes=5):
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": "Waktu rekaman berada di masa depan (indikasi manipulasi jam perangkat).",
                    })
                    continue

                if now_wib_val - record_dt > timedelta(hours=48):
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": "Catatan presensi offline telah kedaluwarsa (> 48 jam). Harap laporkan ke Guru Piket.",
                    })
                    continue

                # AUTH-02 & AUD-08: Cegah pengiriman foto statis di luar jendela Mode Darurat Jaringan yang sah.
                if user_role == 'siswa' and not _is_in_siswa_emergency_window(record_dt, now_wib_val):
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": "Presensi offline mandiri siswa hanya diizinkan pada rentang waktu Mode Darurat Jaringan aktif.",
                    })
                    continue

                # Validasi hari sekolah resmi
                h_status = get_holiday_status(record_dt)
                if not h_status.get("is_school_day", True):
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": f"Hari tersebut bukan hari sekolah resmi ({h_status.get('message', 'Hari Libur')}).",
                    })
                    continue

                # Validasi jam operasional sekolah dibuka
                active_sched = get_active_schedule(record_dt)
                if record_dt.time() < active_sched['jam_buka']:
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": f"Presensi offline tercatat sebelum jam operasional sekolah dibuka ({active_sched['jam_buka'].strftime('%H:%M')} WIB).",
                    })
                    continue

                rec_date = record_dt.date()
                t_start = datetime.combine(rec_date, time.min)
                t_end = datetime.combine(rec_date, time.max)

                siswa = None
                # 1. Verifikasi Biometrik Wajah Server-Side (WAJIB ADA FOTO)
                if not image_data:
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": "Bukti foto biometrik wajah wajib disertakan pada sinkronisasi offline.",
                    })
                    continue

                if mode == 'mandiri' and expected_siswa_id:
                    target = Siswa.query.get(expected_siswa_id)
                    if target and target.face_encoding:
                        try:
                            stored = target.get_encoding()
                            encs = stored if isinstance(stored, list) else []
                            encs, ids = _twin_pool(target.id, encs)
                            match = verify_face(image_data, encs, ids)
                            if match.get('success') and match.get('siswa_id') == target.id:
                                siswa = target
                            elif match.get('ambiguous'):
                                failed_count += 1
                                results.append({
                                    "id": item_id,
                                    "status": "rejected",
                                    "reason": "Wajah mirip saudara kembar terdaftar sehingga identitas tidak dapat dipastikan. Catat manual lewat Guru Piket.",
                                })
                                continue
                        except Exception:
                            pass
                    # Dispensasi medis
                    if not siswa and target and target.medical_exemption_until and target.medical_exemption_until >= rec_date:
                        siswa = target
                else:
                    # Kiosk mode: cari kecocokan wajah terhadap seluruh siswa SMKN 21
                    if cached_encodings is None:
                        cached_encodings, cached_siswa_ids = get_flattened_known_faces()
                        cached_twin_groups = get_twin_groups()
                    if cached_encodings is not None and len(cached_encodings) > 0:
                        match = verify_face(image_data, cached_encodings, cached_siswa_ids, twin_groups=cached_twin_groups)
                        if match.get('success'):
                            siswa = Siswa.query.get(match.get('siswa_id'))
                        elif match.get('ambiguous'):
                            failed_count += 1
                            results.append({
                                "id": item_id,
                                "status": "rejected",
                                "reason": "Wajah mirip saudara kembar terdaftar sehingga identitas tidak dapat dipastikan. Catat manual lewat Guru Piket.",
                            })
                            continue

                    if not siswa and expected_siswa_id:
                        target = Siswa.query.get(expected_siswa_id)
                        if target and target.medical_exemption_until and target.medical_exemption_until >= rec_date:
                            siswa = target

                if not siswa:
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": "Siswa tidak ditemukan atau biometrik wajah tidak cocok.",
                    })
                    continue

                if getattr(siswa, 'status', 'Aktif') != 'Aktif':
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": f"Siswa {siswa.nama} berstatus {siswa.status} dan tidak dapat melakukan presensi.",
                    })
                    continue

                # 2. Validasi Geofencing & Anti-Fake GPS untuk Presensi Mandiri (Bypass jika PJJ / PKL)
                pjj_active, pjj_info = is_kelas_pjj(siswa.kelas, record_dt)
                if mode == 'mandiri' and not pjj_active:
                    if latitude is None or longitude is None:
                        failed_count += 1
                        results.append({
                            "id": item_id,
                            "status": "rejected",
                            "reason": "Koordinat GPS lokasi wajib disertakan untuk presensi mandiri.",
                        })
                        continue

                    far_outside_dist = _check_definitely_outside_school(
                        latitude,
                        longitude,
                        item.get('accuracy'),
                        is_mock=bool(item.get('is_mock', False)),
                    )
                    if far_outside_dist is not None:
                        failed_count += 1
                        results.append({
                            "id": item_id,
                            "status": "rejected",
                            "reason": f"Lokasi presensi berada di luar kawasan sekolah ({int(far_outside_dist)}m dari pusat SMKN 21).",
                        })
                        continue

                    is_valid_gps, gps_msg = verify_anti_fake_gps(
                        siswa_id=siswa.id,
                        latitude=latitude,
                        longitude=longitude,
                        accuracy=item.get('accuracy'),
                        is_mock=bool(item.get('is_mock', False)),
                        gps_samples=item.get('gps_samples'),
                        now_dt=record_dt,
                        is_kiosk=False,
                    )
                    if not is_valid_gps:
                        failed_count += 1
                        results.append({
                            "id": item_id,
                            "status": "rejected",
                            "reason": f"Validasi Anti-Fake GPS gagal: {gps_msg}",
                        })
                        continue

                    in_polygon = is_point_in_polygon(latitude, longitude, SEKOLAH_POLYGON)
                    dist = calculate_distance_meters(latitude, longitude, SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE)
                    is_valid_loc = in_polygon or (dist is not None and dist <= MAX_RADIUS_SEKOLAH)
                    if not is_valid_loc:
                        failed_count += 1
                        results.append({
                            "id": item_id,
                            "status": "rejected",
                            "reason": f"Lokasi presensi berada di luar kawasan sekolah ({int(dist) if dist else '?'}m dari pusat SMKN 21).",
                        })
                        continue

                # 3. Jalur Khusus Sinkronisasi Kunjungan Perpustakaan
                if tipe == 'perpustakaan':
                    window_start = record_dt - timedelta(minutes=5)
                    window_end = record_dt + timedelta(minutes=5)
                    existing_perpus = AbsensiPerpustakaan.query.filter(
                        AbsensiPerpustakaan.siswa_id == siswa.id,
                        AbsensiPerpustakaan.waktu >= window_start,
                        AbsensiPerpustakaan.waktu <= window_end,
                    ).first()

                    if existing_perpus:
                        duplicate_count += 1
                        results.append({
                            "id": item_id,
                            "status": "duplicate",
                            "siswa_id": siswa.id,
                            "nama": siswa.nama,
                            "message": f"Kunjungan perpustakaan {siswa.nama} sudah tercatat pada {existing_perpus.waktu.strftime('%H:%M:%S')} WIB.",
                        })
                        continue

                    kunjungan = AbsensiPerpustakaan(
                        siswa_id=siswa.id,
                        tipe_pengunjung='anggota',
                        kelas=siswa.kelas,
                        waktu=record_dt,
                        keperluan=keperluan,
                    )
                    db.session.add(kunjungan)
                    synced_count += 1
                    results.append({
                        "id": item_id,
                        "status": "synced",
                        "siswa_id": siswa.id,
                        "nama": siswa.nama,
                        "status_kehadiran": "Perpustakaan",
                        "message": f"Kunjungan perpustakaan {siswa.nama} berhasil disinkronkan ({keperluan}).",
                    })
                    continue

                # 4. Hitung status kehadiran resmi (Tepat Waktu / Terlambat) oleh server berbasis waktu kejadian WIB
                base_status = check_status_kehadiran(record_dt)
                if pjj_active and "PKL" in (pjj_info or "").upper():
                    clean_status = f"{base_status} (PKL)"
                elif pjj_active:
                    clean_status = f"{base_status} (PJJ)"
                else:
                    clean_status = base_status

                # 5. Cek Duplikasi Presensi Harian pada Tanggal Kejadian (Resolusi Konflik Earliest-Verified-Timestamp-Wins)
                existing = AbsensiHarian.query.filter(
                    AbsensiHarian.siswa_id == siswa.id,
                    AbsensiHarian.waktu >= t_start,
                    AbsensiHarian.waktu <= t_end,
                ).first()

                if existing:
                    # Resolusi Konflik Timestamp (AUD-08): HANYA bukti resmi Kiosk staf (mode == "kiosk")
                    # yang boleh memperbarui waktu presensi yang sudah tercatat ke waktu lebih awal.
                    # Presensi mandiri siswa tidak boleh menimpa catatan presensi sah dengan jam perangkat klien.
                    if mode == "kiosk" and user_role != 'siswa' and record_dt < existing.waktu and "Alpa" not in (existing.status or ""):
                        was_late = "Terlambat" in (existing.status or "")
                        is_now_ontime = "Tepat Waktu" in clean_status
                        existing.waktu = record_dt
                        existing.status = clean_status
                        existing.sumber = "offline_kiosk"
                        existing.is_flagged_proxy = False
                        existing.proxy_note = "(Sync Offline Kiosk Terverifikasi - Update Lebih Pagi)"

                        # Jika sebelumnya sempat kena penalti Terlambat padahal bukti offline-nya Tepat Waktu, hapus penalti!
                        if was_late and is_now_ontime:
                            PelanggaranSiswa.query.filter(
                                PelanggaranSiswa.siswa_id == siswa.id,
                                PelanggaranSiswa.jenis_pelanggaran.ilike("%Terlambat%"),
                                PelanggaranSiswa.tanggal_waktu >= t_start,
                                PelanggaranSiswa.tanggal_waktu <= t_end,
                            ).delete(synchronize_session=False)

                        synced_count += 1
                        updated_earlier_count += 1
                        results.append({
                            "id": item_id,
                            "status": "synced",
                            "updated_earlier": True,
                            "siswa_id": siswa.id,
                            "nama": siswa.nama,
                            "status_kehadiran": existing.status,
                            "message": f"Waktu presensi {siswa.nama} diperbarui ke rekaman lebih awal ({record_dt.strftime('%H:%M:%S')} WIB).",
                        })
                        continue

                    duplicate_count += 1
                    results.append({
                        "id": item_id,
                        "status": "duplicate",
                        "siswa_id": siswa.id,
                        "nama": siswa.nama,
                        "message": f"{siswa.nama} sudah tercatat presensi lebih awal pada {existing.waktu.strftime('%H:%M:%S')} WIB.",
                    })
                    continue

                sumber_label = "offline_kiosk" if mode == "kiosk" else "offline_mandiri"
                is_student_mandiri = (user_role == 'siswa' or mode != "kiosk")

                if is_student_mandiri:
                    clean_status_final = f"{clean_status} (Perlu Verifikasi Piket)"
                    is_flagged = True
                    proxy_label = "(Sync Offline Mandiri - Menunggu Verifikasi Guru Piket)"
                else:
                    clean_status_final = clean_status
                    is_flagged = False
                    proxy_label = "(Sync Offline Kiosk Terverifikasi)"

                absen = AbsensiHarian(
                    siswa_id=siswa.id,
                    kelas=siswa.kelas,
                    status=clean_status_final,
                    waktu=record_dt,
                    latitude=latitude,
                    longitude=longitude,
                    sumber=sumber_label,
                    device_id=device_id or None,
                    is_flagged_proxy=is_flagged,
                    proxy_note=proxy_label,
                    tahun_ajaran=curr_ta,
                    semester=curr_sem,
                )
                db.session.add(absen)

                if "Terlambat" in clean_status:
                    catat_pelanggaran_terlambat(
                        siswa=siswa,
                        waktu=record_dt,
                        sumber="Sync Offline",
                        petugas=f"Sistem {'Kiosk' if mode == 'kiosk' else 'Mandiri'} Offline SMKN 21",
                        alasan=f"Presensi offline tersinkronisasi ({record_dt.strftime('%H:%M:%S')} WIB)",
                    )

                synced_count += 1
                results.append({
                    "id": item_id,
                    "status": "synced",
                    "siswa_id": siswa.id,
                    "nama": siswa.nama,
                    "status_kehadiran": clean_status,
                })
        except Exception:
            failed_count += 1
            results.append({
                "id": item_id,
                "status": "error",
                "message": "Terjadi kendala saat memproses entri presensi ini.",
            })

    try:
        db.session.commit()
        if synced_count > 0:
            notify_data_changed("presensi")
        return jsonify({
            "success": True,
            "synced": synced_count,
            "updated_earlier": updated_earlier_count,
            "duplicates": duplicate_count,
            "failed": failed_count,
            "results": results,
            "message": f"Sinkronisasi Buffer Selesai: {synced_count} berhasil disimpan ({updated_earlier_count} diperbarui lebih awal), {duplicate_count} sudah ada (duplikat), {failed_count} gagal.",
        })
    except Exception:
        db.session.rollback()
        return jsonify({"success": False, "message": "Gagal menyimpan transaksi sinkronisasi offline ke basis data."}), 500
