"""
Cleanup Script: Menghapus seluruh akun dummy pengujian Fase 2 setelah audit selesai.
"""

import os
import sys

# Pastikan path import terarah ke backend
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app import app
from models import db, User, Siswa, PengajuanIzin


def cleanup_scan_accounts():
    with app.app_context():
        print("==================================================")
        print("[CLEANUP] MENGHAPUS AKUN DUMMY AUDIT FASE 2")
        print("==================================================")

        # Hapus dummy izin siswa scan
        siswa_ids = [s.id for s in Siswa.query.filter(Siswa.nis.in_(['99901', '99902'])).all()]
        if siswa_ids:
            PengajuanIzin.query.filter(PengajuanIzin.siswa_id.in_(siswa_ids)).delete(synchronize_session=False)

        # Hapus siswa dummy
        Siswa.query.filter(Siswa.nis.in_(['99901', '99902'])).delete(synchronize_session=False)

        # Hapus staf dummy
        User.query.filter(User.username.in_(['scan-admin', 'scan-piket'])).delete(synchronize_session=False)

        db.session.commit()
        print("[SUCCESS] Seluruh akun dummy pengujian fase 2 telah dibersihkan.")


if __name__ == '__main__':
    cleanup_scan_accounts()

