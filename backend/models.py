import json
from datetime import datetime, date
from flask_sqlalchemy import SQLAlchemy
from config import now_wib, today_wib

db = SQLAlchemy()

# Masa tenggang akses akun Alumni sebelum dihapus otomatis (3 bulan / 90 hari)
ALUMNI_RETENTION_DAYS = 90

class User(db.Model):
    """
    Model pengguna untuk Staf Admin dan Guru Piket SMKN 21 Jakarta.
    """
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False, index=True)
    password = db.Column(db.String(255), nullable=False)
    nama = db.Column(db.String(100), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="piket")  # "admin", "piket", atau "perpus"
    jenis_kelamin = db.Column(db.String(20), default="Laki-laki", nullable=False)  # "Laki-laki" atau "Perempuan"
    tanda_tangan = db.Column(db.Text, nullable=True)  # Base64 PNG signature
    foto_profil = db.Column(db.Text, nullable=True)   # Base64 JPEG/PNG avatar foto profil
    two_factor_secret = db.Column(db.Text, nullable=True)
    two_factor_enabled = db.Column(db.Boolean, default=False, nullable=False)
    last_totp_step = db.Column(db.BigInteger, nullable=True)  # Anti-Replay protection counter
    active_session_token = db.Column(db.String(128), nullable=True)  # Single Active Session Token
    last_login_device = db.Column(db.String(64), nullable=True)  # ID unik perangkat / Device ID login
    active_device_id = db.Column(db.String(128), nullable=True)  # Penguncian 1 perangkat perpus (Device Binding)
    last_active_at = db.Column(db.DateTime, nullable=True)  # Waktu terakhir perangkat aktif
    must_change_password = db.Column(db.Boolean, default=False, nullable=False)  # Force change password
    created_at = db.Column(db.DateTime, default=now_wib)

    def get_two_factor_secret(self):
        if not self.two_factor_secret:
            return None
        from utils.crypto_utils import decrypt_field
        return decrypt_field(self.two_factor_secret)

    def set_two_factor_secret(self, secret):
        if not secret:
            self.two_factor_secret = None
        else:
            from utils.crypto_utils import encrypt_field
            self.two_factor_secret = encrypt_field(secret)

    def to_dict(self, include_signature=False):
        sig = None
        if include_signature and self.tanda_tangan:
            from utils.crypto_utils import decrypt_field
            sig = decrypt_field(self.tanda_tangan)

        from utils.file_storage import generate_signed_file_url

        return {
            "id": self.id,
            "username": self.username,
            "nama": self.nama,
            "role": self.role,
            "jenis_kelamin": getattr(self, 'jenis_kelamin', 'Laki-laki') or 'Laki-laki',
            "last_login_device": getattr(self, 'last_login_device', None),
            "active_device_id": getattr(self, 'active_device_id', None),
            "last_active_at": self.last_active_at.strftime("%Y-%m-%d %H:%M:%S") if getattr(self, 'last_active_at', None) else None,
            "tanda_tangan": sig,
            "has_signature": bool(self.tanda_tangan),
            "foto_profil": generate_signed_file_url(self.foto_profil) if self.foto_profil else None,
            "two_factor_enabled": bool(self.two_factor_enabled),
            "must_change_password": bool(getattr(self, 'must_change_password', False)),
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S") if self.created_at else None
        }


class Siswa(db.Model):
    """
    Model data siswa SMKN 21 Jakarta.
    """
    __tablename__ = 'siswa'
    id = db.Column(db.Integer, primary_key=True)
    nis = db.Column(db.String(20), unique=True, nullable=False, index=True)
    nama = db.Column(db.String(100), nullable=False)
    kelas = db.Column(db.String(50), nullable=False)
    jenis_kelamin = db.Column(db.String(20), default="Laki-laki", nullable=False)  # "Laki-laki" (Siswa) atau "Perempuan" (Siswi)
    status = db.Column(db.String(20), default="Aktif", nullable=False, index=True)  # "Aktif" atau "Alumni"
    tanggal_lulus = db.Column(db.DateTime, nullable=True)  # Waktu siswa diluluskan menjadi Alumni
    password = db.Column(db.String(255), nullable=True)  # Password login siswa (default: NIS)
    tanda_tangan = db.Column(db.Text, nullable=True)  # Base64 PNG digital signature siswa
    foto_profil = db.Column(db.Text, nullable=True)   # Base64 JPEG/PNG avatar foto profil siswa
    face_encoding = db.Column(db.Text, nullable=True)  # Stored as JSON string (single encoding or list of encodings)
    two_factor_secret = db.Column(db.Text, nullable=True)
    two_factor_enabled = db.Column(db.Boolean, default=False, nullable=False)
    last_totp_step = db.Column(db.BigInteger, nullable=True)  # Anti-Replay protection counter
    active_session_token = db.Column(db.String(128), nullable=True)  # Single Active Session Token
    must_change_password = db.Column(db.Boolean, default=False, nullable=False)  # Force password change
    nisn = db.Column(db.String(20), nullable=True, index=True)  # Nomor Induk Siswa Nasional (Dapodik)
    is_deleted = db.Column(db.Boolean, default=False, nullable=False, index=True)  # Soft Delete untuk integritas arsip
    medical_exemption_until = db.Column(db.Date, nullable=True)  # Tanggal dispensasi khusus medis biometrik
    medical_exemption_alasan = db.Column(db.String(255), nullable=True)  # Alasan medis (misal: perban wajah, luka bakar, pasca operasi)
    privacy_consent_at = db.Column(db.DateTime, nullable=True)  # Bukti persetujuan pemrosesan biometrik (UU PDP Pasal 22 & 25)
    twin_group_id = db.Column(db.String(50), nullable=True, index=True)  # Pengelompokan siswa kembar identik
    is_twin = db.Column(db.Boolean, default=False, nullable=False)  # Penanda siswa kembar (perlu PIN verifikasi di Kiosk)
    is_ketua_kelas = db.Column(db.Boolean, default=False, nullable=False, index=True)  # Penanda Ketua / Wakil Ketua Kelas (maks 2 per kelas, read-only kehadiran kelas)
    
    def get_encoding(self):
        if self.face_encoding:
            from utils.crypto_utils import decrypt_field
            raw = decrypt_field(self.face_encoding)
            try:
                return json.loads(raw)
            except Exception:
                return None
        return None

    def set_encoding(self, encodings):
        if encodings is None:
            self.face_encoding = None
        else:
            from utils.crypto_utils import encrypt_field
            self.face_encoding = encrypt_field(json.dumps(encodings))

    def get_two_factor_secret(self):
        if not self.two_factor_secret:
            return None
        from utils.crypto_utils import decrypt_field
        return decrypt_field(self.two_factor_secret)

    def set_two_factor_secret(self, secret):
        if not secret:
            self.two_factor_secret = None
        else:
            from utils.crypto_utils import encrypt_field
            self.two_factor_secret = encrypt_field(secret)

    def is_alumni_expired(self):
        """
        Mengecek apakah masa tenggang akun alumni telah berakhir (>= 3 bulan / 90 hari sejak kelulusan).
        """
        if getattr(self, 'status', 'Aktif') != 'Alumni':
            return False
        if not self.tanggal_lulus:
            return False
        delta = now_wib() - self.tanggal_lulus
        return delta.days >= ALUMNI_RETENTION_DAYS

    def to_dict(self, include_signature=False):
        sample_count = 0
        if self.face_encoding:
            try:
                from utils.crypto_utils import decrypt_field
                raw = decrypt_field(self.face_encoding)
                data = json.loads(raw)
                if isinstance(data, list) and len(data) > 0 and isinstance(data[0], list):
                    sample_count = len(data)
                elif isinstance(data, list):
                    sample_count = 1
            except Exception:
                sample_count = 1

        sig = None
        if include_signature and self.tanda_tangan:
            from utils.crypto_utils import decrypt_field
            sig = decrypt_field(self.tanda_tangan)

        from utils.file_storage import generate_signed_file_url

        return {
            "id": self.id,
            "nis": self.nis,
            "nisn": self.nisn or "-",
            "nama": self.nama,
            "kelas": self.kelas,
            "jenis_kelamin": getattr(self, 'jenis_kelamin', 'Laki-laki') or "Laki-laki",
            "status": self.status or "Aktif",
            "tanggal_lulus": self.tanggal_lulus.strftime("%Y-%m-%d %H:%M:%S") if self.tanggal_lulus else None,
            "is_alumni_expired": self.is_alumni_expired(),
            "tanda_tangan": sig,
            "has_signature": bool(self.tanda_tangan),
            "foto_profil": generate_signed_file_url(self.foto_profil) if self.foto_profil else None,
            "terdaftar": bool(self.face_encoding),
            "sample_count": sample_count,
            "two_factor_enabled": bool(self.two_factor_enabled),
            "must_change_password": bool(self.must_change_password) or (not self.password),
            "is_deleted": bool(self.is_deleted),
            "medical_exemption_until": self.medical_exemption_until.strftime("%Y-%m-%d") if self.medical_exemption_until else None,
            "medical_exemption_alasan": self.medical_exemption_alasan,
            "is_medical_exempt": bool(self.medical_exemption_until and self.medical_exemption_until >= today_wib()),
            "privacy_consent_at": self.privacy_consent_at.strftime("%Y-%m-%d %H:%M:%S") if self.privacy_consent_at else None,
            "has_privacy_consent": bool(self.privacy_consent_at),
            "twin_group_id": self.twin_group_id,
            "is_twin": bool(self.is_twin),
            "is_ketua_kelas": bool(getattr(self, 'is_ketua_kelas', False))
        }


class AbsensiHarian(db.Model):
    """
    Rekaman riwayat presensi harian siswa.
    """
    __tablename__ = 'absensi_harian'
    id = db.Column(db.Integer, primary_key=True)
    siswa_id = db.Column(db.Integer, db.ForeignKey('siswa.id'), nullable=False, index=True)
    kelas = db.Column(db.String(50), nullable=True, index=True)  # Snapshot kelas historis saat presensi
    waktu = db.Column(db.DateTime, default=now_wib, index=True)
    status = db.Column(db.String(60), nullable=False)  # "Tepat Waktu", "Terlambat", "Tepat Waktu (PKL)", "Sakit", "Izin", dll
    device_id = db.Column(db.String(64), nullable=True, index=True)  # Fingerprint ID perangkat
    is_flagged_proxy = db.Column(db.Boolean, default=False, nullable=False, index=True)  # Flag indikasi titip absen 1 HP bergantian
    proxy_note = db.Column(db.String(255), nullable=True)  # Rincian peringatan proxy/titip absen
    tahun_ajaran = db.Column(db.String(20), nullable=True, index=True)  # e.g., "2026/2027"
    semester = db.Column(db.String(10), nullable=True, index=True)  # "Ganjil" atau "Genap"
    latitude = db.Column(db.Float, nullable=True)
    longitude = db.Column(db.Float, nullable=True)
    sumber = db.Column(db.String(20), default="online", nullable=True)  # "online", "kiosk", "offline_sync"
    
    siswa = db.relationship('Siswa', backref=db.backref('absensi_harian', lazy=True))

    @property
    def nis(self):
        return self.siswa.nis if self.siswa else "-"

    @property
    def nama(self):
        return self.siswa.nama if self.siswa else "Siswa Dihapus"

    def to_dict(self):
        return {
            "id": self.id,
            "siswa_id": self.siswa_id,
            "nis": self.nis,
            "nama": self.nama,
            "kelas": self.kelas or (self.siswa.kelas if self.siswa else "-"),
            "waktu": self.waktu.strftime("%Y-%m-%d %H:%M:%S"),
            "status": self.status,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "sumber": self.sumber or "online",
            "device_id": self.device_id,
            "is_flagged_proxy": bool(self.is_flagged_proxy),
            "proxy_note": self.proxy_note,
            "tahun_ajaran": self.tahun_ajaran or "2026/2027",
            "semester": self.semester or "Ganjil"
        }


class AbsensiPerpustakaan(db.Model):
    """
    Rekaman kunjungan perpustakaan SMKN 21 (Anggota Sekolah maupun Tamu Sekolah).
    """
    __tablename__ = 'absensi_perpustakaan'
    id = db.Column(db.Integer, primary_key=True)
    siswa_id = db.Column(db.Integer, db.ForeignKey('siswa.id'), nullable=True, index=True)
    tipe_pengunjung = db.Column(db.String(20), nullable=False, default='anggota', index=True)  # 'anggota' | 'tamu'
    kelas = db.Column(db.String(50), nullable=True, index=True)  # Snapshot kelas historis saat kunjungan anggota
    nama_tamu = db.Column(db.String(120), nullable=True)  # Nama lengkap tamu sekolah
    status_instansi = db.Column(db.String(150), nullable=True)  # Status / asal instansi tamu sekolah
    kontak_tamu = db.Column(db.String(60), nullable=True)  # Kontak opsional tamu sekolah (No. HP / WhatsApp)
    tanda_tangan_tamu = db.Column(db.Text, nullable=True)  # Base64 PNG tanda tangan digital tamu (terenkripsi)
    waktu = db.Column(db.DateTime, default=now_wib, index=True)
    keperluan = db.Column(db.String(200), nullable=False)  # Tujuan kunjungan perpustakaan
    
    siswa = db.relationship('Siswa', backref=db.backref('absensi_perpus', lazy=True))

    @property
    def is_tamu(self):
        return (self.tipe_pengunjung or 'anggota') == 'tamu' or self.siswa_id is None

    @property
    def nis(self):
        if self.is_tamu:
            return "-"
        return self.siswa.nis if self.siswa else "-"

    @property
    def nama(self):
        if self.is_tamu:
            return self.nama_tamu or "Tamu Sekolah"
        return self.siswa.nama if self.siswa else "Siswa Dihapus"

    def to_dict(self, include_signature=False):
        is_guest = self.is_tamu
        raw_sig = self.tanda_tangan_tamu
        if not raw_sig and not is_guest and self.siswa and self.siswa.tanda_tangan:
            raw_sig = self.siswa.tanda_tangan

        sig = None
        if include_signature and raw_sig:
            from utils.crypto_utils import decrypt_field
            from utils.file_storage import generate_signed_file_url
            decrypted = decrypt_field(raw_sig)
            if decrypted and str(decrypted).startswith('/static/uploads/'):
                sig = generate_signed_file_url(decrypted)
            else:
                sig = decrypted

        kelas_display = (
            (self.status_instansi or self.kelas or "Tamu Sekolah")
            if is_guest
            else (self.kelas or (self.siswa.kelas if self.siswa else "-"))
        )

        return {
            "id": self.id,
            "siswa_id": self.siswa_id,
            "tipe_pengunjung": "tamu" if is_guest else "anggota",
            "nis": self.nis,
            "nama": self.nama,
            "kelas": kelas_display,
            "status_instansi": self.status_instansi if is_guest else None,
            "kontak_tamu": self.kontak_tamu if is_guest else None,
            "has_signature": bool(raw_sig),
            "tanda_tangan_tamu": sig,
            "waktu": self.waktu.strftime("%Y-%m-%d %H:%M:%S") if self.waktu else None,
            "keperluan": self.keperluan
        }


class PengajuanIzin(db.Model):
    """
    Rekaman pengajuan izin / sakit mandiri oleh siswa dengan bukti surat dan GPS.
    """
    __tablename__ = 'pengajuan_izin'
    id = db.Column(db.Integer, primary_key=True)
    siswa_id = db.Column(db.Integer, db.ForeignKey('siswa.id'), nullable=False, index=True)
    kelas = db.Column(db.String(50), nullable=True, index=True)  # Snapshot kelas historis saat mengajukan izin
    jenis = db.Column(db.String(20), nullable=False)  # "Sakit" atau "Izin"
    tanggal_mulai = db.Column(db.Date, nullable=False)
    tanggal_selesai = db.Column(db.Date, nullable=False)
    alasan = db.Column(db.Text, nullable=False)
    surat_bukti = db.Column(db.Text, nullable=True)  # Data URI base64 foto surat
    status_pengajuan = db.Column(db.String(20), default="Menunggu", index=True)  # "Menunggu", "Disetujui", "Ditolak"
    catatan_guru = db.Column(db.Text, nullable=True)
    tanda_tangan_siswa = db.Column(db.Text, nullable=True)  # Base64 digital signature
    latitude = db.Column(db.Float, nullable=True)
    longitude = db.Column(db.Float, nullable=True)
    lokasi_teks = db.Column(db.String(255), nullable=True)
    created_at = db.Column(db.DateTime, default=now_wib, index=True)

    siswa = db.relationship('Siswa', backref=db.backref('pengajuan_izin', lazy=True))

    @property
    def nis(self):
        return self.siswa.nis if self.siswa else "-"

    @property
    def nama(self):
        return self.siswa.nama if self.siswa else "Siswa Dihapus"

    def to_dict(self, include_signature=False):
        maps_url = None
        if self.latitude is not None and self.longitude is not None:
            maps_url = f"https://www.google.com/maps?q={self.latitude},{self.longitude}"

        sig = None
        if include_signature and self.tanda_tangan_siswa:
            from utils.crypto_utils import decrypt_field
            sig = decrypt_field(self.tanda_tangan_siswa)

        from utils.file_storage import generate_signed_file_url

        return {
            "id": self.id,
            "siswa_id": self.siswa_id,
            "nis": self.siswa.nis if self.siswa else "-",
            "nama": self.siswa.nama if self.siswa else "Siswa Dihapus",
            "kelas": self.kelas or (self.siswa.kelas if self.siswa else "-"),
            "jenis": self.jenis,
            "tanggal_mulai": self.tanggal_mulai.strftime("%Y-%m-%d"),
            "tanggal_selesai": self.tanggal_selesai.strftime("%Y-%m-%d"),
            "alasan": self.alasan,
            "surat_bukti": generate_signed_file_url(self.surat_bukti) if self.surat_bukti else None,
            "has_surat_bukti": bool(self.surat_bukti),
            "tanda_tangan_siswa": sig,
            "has_signature": bool(self.tanda_tangan_siswa),
            "status_pengajuan": self.status_pengajuan,
            "catatan_guru": self.catatan_guru,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "lokasi_teks": self.lokasi_teks,
            "maps_url": maps_url,
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S") if self.created_at else None
        }


class IzinPiket(db.Model):
    """
    Rekaman Surat Izin Masuk / Meninggalkan Kelas yang diterbitkan di Meja Guru Piket (E-Slip).
    """
    __tablename__ = 'izin_piket'
    id = db.Column(db.Integer, primary_key=True)
    siswa_id = db.Column(db.Integer, db.ForeignKey('siswa.id'), nullable=False, index=True)
    kelas = db.Column(db.String(50), nullable=True, index=True)  # Snapshot kelas historis saat izin diterbitkan
    hari = db.Column(db.String(20), nullable=False)  # "Senin", "Selasa", dll
    tanggal = db.Column(db.Date, nullable=False, index=True)
    tipe = db.Column(db.String(50), nullable=False)  # "Izin Masuk" atau "Izin Meninggalkan Kelas"
    jam_ke = db.Column(db.String(50), nullable=False)  # "3", "Jam ke-3", dll
    alasan = db.Column(db.Text, nullable=False)
    petugas_piket = db.Column(db.String(100), nullable=False)
    tanda_tangan_petugas = db.Column(db.Text, nullable=True)  # Base64 digital signature guru piket
    tanda_tangan_siswa = db.Column(db.Text, nullable=True)  # Base64 digital signature siswa
    created_at = db.Column(db.DateTime, default=now_wib, index=True)

    siswa = db.relationship('Siswa', backref=db.backref('izin_piket', lazy=True))

    @property
    def nis(self):
        return self.siswa.nis if self.siswa else "-"

    @property
    def nama(self):
        return self.siswa.nama if self.siswa else "Siswa Dihapus"

    def to_dict(self, include_signature=False):
        sig_petugas = None
        sig_siswa = None
        if include_signature:
            from utils.crypto_utils import decrypt_field
            if self.tanda_tangan_petugas:
                sig_petugas = decrypt_field(self.tanda_tangan_petugas)
            if self.tanda_tangan_siswa:
                sig_siswa = decrypt_field(self.tanda_tangan_siswa)

        return {
            "id": self.id,
            "siswa_id": self.siswa_id,
            "nis": self.nis,
            "nama": self.nama,
            "kelas": self.kelas or (self.siswa.kelas if self.siswa else "-"),
            "hari": self.hari,
            "tanggal": self.tanggal.strftime("%Y-%m-%d"),
            "tanggal_formatted": self.tanggal.strftime("%d/%m/%Y"),
            "tipe": self.tipe,
            "jam_ke": self.jam_ke,
            "alasan": self.alasan,
            "petugas_piket": self.petugas_piket,
            "tanda_tangan_petugas": sig_petugas,
            "has_tanda_tangan_petugas": bool(self.tanda_tangan_petugas),
            "tanda_tangan_siswa": sig_siswa,
            "has_tanda_tangan_siswa": bool(self.tanda_tangan_siswa),
            "has_signature": bool(self.tanda_tangan_petugas or self.tanda_tangan_siswa),
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S") if self.created_at else None
        }


class PelanggaranSiswa(db.Model):
    """
    Rekaman Buku Catatan Pelanggaran Siswa/i SMKN 21 Jakarta (Diisi oleh siswa yang bersangkutan).
    Mencatat pengakuan pelanggaran disiplin beserta bobot poin dan e-signature siswa.
    """
    __tablename__ = 'pelanggaran_siswa'
    id = db.Column(db.Integer, primary_key=True)
    siswa_id = db.Column(db.Integer, db.ForeignKey('siswa.id'), nullable=True, index=True)
    nis = db.Column(db.String(30), nullable=False, index=True)
    nama_siswa = db.Column(db.String(150), nullable=False, index=True)
    kelas = db.Column(db.String(50), nullable=False, index=True)
    tanggal_waktu = db.Column(db.DateTime, nullable=False, default=now_wib, index=True)
    jenis_pelanggaran = db.Column(db.String(255), nullable=False, index=True)
    poin = db.Column(db.Integer, nullable=False, default=5)
    kategori = db.Column(db.String(20), default="Pelanggaran", nullable=False, index=True)  # "Pelanggaran" atau "Prestasi"
    tahun_ajaran = db.Column(db.String(20), nullable=True, index=True)  # e.g., "2026/2027"
    semester = db.Column(db.String(10), nullable=True, index=True)  # "Ganjil" atau "Genap"
    nama_penanggung_jawab = db.Column(db.String(150), nullable=False)
    tanda_tangan_siswa = db.Column(db.Text, nullable=True)  # Base64 digital signature kanvas
    status_verifikasi = db.Column(db.String(30), default="Disetujui", nullable=False, index=True)  # "Disetujui" (petugas) atau "Menunggu Konfirmasi" (lapor mandiri)
    keterangan = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, default=now_wib, index=True)

    siswa = db.relationship('Siswa', backref=db.backref('catatan_pelanggaran', lazy=True))

    def to_dict(self, include_signature=False):
        # Integritas Hukum: Tanda tangan pengakuan pelanggaran HANYA berasal dari kanvas saat pencatatan
        ttd = self.tanda_tangan_siswa if include_signature else None
        if not ttd or 'TERCATAT TERLAMBAT' in str(ttd):
            ttd = None
        else:
            from utils.crypto_utils import decrypt_field
            from utils.file_storage import generate_signed_file_url
            ttd = decrypt_field(ttd)
            if ttd and str(ttd).startswith('/static/uploads/'):
                ttd = generate_signed_file_url(ttd)

        has_sig = bool(self.tanda_tangan_siswa and 'TERCATAT TERLAMBAT' not in str(self.tanda_tangan_siswa))

        return {
            "id": self.id,
            "siswa_id": self.siswa_id,
            "nis": self.nis,
            "nama_siswa": self.nama_siswa,
            "kelas": self.kelas,
            "tanggal_waktu": self.tanggal_waktu.strftime("%Y-%m-%d %H:%M:%S"),
            "tanggal_waktu_formatted": self.tanggal_waktu.strftime("%d-%b-%Y %H.%M"),
            "jenis_pelanggaran": self.jenis_pelanggaran,
            "poin": self.poin,
            "kategori": self.kategori or "Pelanggaran",
            "tahun_ajaran": self.tahun_ajaran or "2026/2027",
            "semester": self.semester or "Ganjil",
            "nama_penanggung_jawab": self.nama_penanggung_jawab,
            "tanda_tangan_siswa": ttd,
            "has_signature": has_sig,
            "status_verifikasi": self.status_verifikasi or "Disetujui",
            "keterangan": self.keterangan,
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S")
        }


class PengaturanPJJ(db.Model):
    """
    Konfigurasi Mode PJJ (Pembelajaran Jarak Jauh / Belajar Dari Rumah / PKL).
    Menentukan tingkatan/kelas mana yang diizinkan presensi dari rumah (bypass geofence radius 100m).
    """
    __tablename__ = 'pengaturan_pjj'
    id = db.Column(db.Integer, primary_key=True)
    is_active = db.Column(db.Boolean, default=False, nullable=False)  # Master toggle PJJ
    tipe_lingkup = db.Column(db.String(20), default="tingkat", nullable=False)  # "semua", "tingkat", "kelas"
    tingkat_aktif = db.Column(db.Text, default="[]", nullable=False)  # JSON array string misal '["X", "XI"]'
    kelas_aktif = db.Column(db.Text, default="[]", nullable=False)  # JSON array string misal '["XII PPLG 1"]'
    tanggal_mulai = db.Column(db.Date, nullable=True)  # None = hanya berlaku hari ini / manual
    tanggal_selesai = db.Column(db.Date, nullable=True)
    keterangan = db.Column(db.String(255), nullable=True)  # misal "Asesmen Nasional", "PKL / Magang"
    updated_by = db.Column(db.String(100), nullable=True)
    updated_at = db.Column(db.DateTime, default=now_wib, onupdate=now_wib)

    def to_dict(self):
        try:
            tingkat_list = json.loads(self.tingkat_aktif or "[]")
        except Exception:
            tingkat_list = []
        try:
            kelas_list = json.loads(self.kelas_aktif or "[]")
        except Exception:
            kelas_list = []

        return {
            "id": self.id,
            "is_active": bool(self.is_active),
            "tipe_lingkup": self.tipe_lingkup,
            "tingkat_aktif": tingkat_list,
            "kelas_aktif": kelas_list,
            "tanggal_mulai": self.tanggal_mulai.strftime("%Y-%m-%d") if self.tanggal_mulai else None,
            "tanggal_selesai": self.tanggal_selesai.strftime("%Y-%m-%d") if self.tanggal_selesai else None,
            "keterangan": self.keterangan or "",
            "updated_by": self.updated_by or "-",
            "updated_at": self.updated_at.strftime("%Y-%m-%d %H:%M:%S") if self.updated_at else None
        }


class AuditLog(db.Model):
    """
    Model pencatatan log audit rekam jejak aktivitas operasional staf/admin.
    Mencatat siapa yang mengubah data penting (misal verifikasi izin, hapus pelanggaran, presensi manual).
    """
    __tablename__ = 'audit_logs'
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, nullable=True)
    role = db.Column(db.String(30), nullable=False)
    user_name = db.Column(db.String(100), nullable=False)
    action = db.Column(db.String(50), nullable=False, index=True)  # e.g., 'VERIFIKASI_IZIN', 'HAPUS_PELANGGARAN', 'UBAH_PRESENSI'
    target_type = db.Column(db.String(50), nullable=True)          # e.g., 'PengajuanIzin', 'PelanggaranSiswa', 'AbsensiHarian'
    target_id = db.Column(db.String(50), nullable=True)
    keterangan = db.Column(db.Text, nullable=True)
    ip_address = db.Column(db.String(50), nullable=True)
    latitude = db.Column(db.Float, nullable=True)
    longitude = db.Column(db.Float, nullable=True)
    lokasi = db.Column(db.String(180), nullable=True)
    created_at = db.Column(db.DateTime, default=now_wib, index=True)

    def to_dict(self):
        has_coords = self.latitude is not None and self.longitude is not None
        return {
            "id": self.id,
            "user_id": self.user_id,
            "role": self.role,
            "user_name": self.user_name,
            "action": self.action,
            "target_type": self.target_type,
            "target_id": self.target_id,
            "keterangan": self.keterangan,
            "ip_address": self.ip_address,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "lokasi": self.lokasi,
            "maps_url": f"https://www.google.com/maps?q={self.latitude:.6f},{self.longitude:.6f}" if has_coords else None,
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S") if self.created_at else None,
            "created_at_formatted": self.created_at.strftime("%d-%b-%Y %H:%M") if self.created_at else None,
        }


class HariLibur(db.Model):
    """
    Model Kalender Akademik & Hari Libur Sekolah SMKN 21 Jakarta.
    Mengelola:
    - Libur Semester / Kenaikan Kelas (rentang tanggal)
    - Hari Libur Nasional & Cuti Bersama
    - Hari Masuk Khusus (Upacara 17 Agustus, Hardiknas yang jatuh di tanggal merah/weekend)
    - Override Harian Cepat (Libur mendadak / Masuk mendadak)
    """
    __tablename__ = 'hari_libur'
    id = db.Column(db.Integer, primary_key=True)
    nama = db.Column(db.String(150), nullable=False)
    kategori = db.Column(db.String(50), default="libur_semester", nullable=False)  # "libur_semester", "libur_nasional", "cuti_bersama", "khusus"
    tanggal_mulai = db.Column(db.Date, nullable=False, index=True)
    tanggal_selesai = db.Column(db.Date, nullable=False, index=True)
    tipe_hari = db.Column(db.String(20), default="libur", nullable=False)  # "libur" atau "masuk_khusus"
    keterangan = db.Column(db.String(255), nullable=True)
    lampiran_surat = db.Column(db.Text, nullable=True)
    nama_file_surat = db.Column(db.String(255), nullable=True)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_by = db.Column(db.String(100), nullable=True)
    created_at = db.Column(db.DateTime, default=now_wib)
    updated_at = db.Column(db.DateTime, default=now_wib, onupdate=now_wib)

    def to_dict(self):
        total_pages = 1
        if self.lampiran_surat and self.lampiran_surat.lower().endswith('.pdf'):
            try:
                import os, re
                from config import BASE_DIR
                fname = os.path.basename(self.lampiran_surat)
                fpath = os.path.join(BASE_DIR, 'static', 'uploads', 'surat_edaran', fname)
                if os.path.exists(fpath):
                    with open(fpath, 'rb') as f:
                        data = f.read()
                    m = re.findall(rb'/Type\s*/Page(?!s)', data)
                    if m:
                        total_pages = len(m)
                    else:
                        c = re.findall(rb'/Count\s+(\d+)', data)
                        if c:
                            total_pages = max(int(x) for x in c)
            except Exception:
                total_pages = 1

        return {
            "id": self.id,
            "nama": self.nama,
            "kategori": self.kategori,
            "tanggal_mulai": self.tanggal_mulai.strftime("%Y-%m-%d") if self.tanggal_mulai else None,
            "tanggal_selesai": self.tanggal_selesai.strftime("%Y-%m-%d") if self.tanggal_selesai else None,
            "tipe_hari": self.tipe_hari,
            "keterangan": self.keterangan or "",
            "lampiran_surat": self.lampiran_surat,
            "nama_file_surat": self.nama_file_surat,
            "total_pages": total_pages,
            "is_active": bool(self.is_active),
            "created_by": self.created_by or "-",
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S") if self.created_at else None,
            "updated_at": self.updated_at.strftime("%Y-%m-%d %H:%M:%S") if self.updated_at else None
        }


class PengaturanJadwal(db.Model):
    """
    Model Pengaturan Jam Operasional Presensi SMKN 21 (Dinamis: Normal, Puasa, Ujian, Hari Jumat).
    Mendukung Mode Darurat Jaringan di Gerbang Sekolah.
    """
    __tablename__ = 'pengaturan_jadwal'
    id = db.Column(db.Integer, primary_key=True)
    jam_mulai_masuk = db.Column(db.String(10), default="05:00:00", nullable=False)
    jam_batas_masuk = db.Column(db.String(10), default="06:30:00", nullable=False)
    jam_batas_jumat = db.Column(db.String(10), default="06:30:00", nullable=False)
    mode_darurat_jaringan = db.Column(db.Boolean, default=False, nullable=False)
    mode_darurat_activated_at = db.Column(db.DateTime, nullable=True)
    mode_darurat_deactivated_at = db.Column(db.DateTime, nullable=True)
    toleransi_darurat_menit = db.Column(db.Integer, default=15, nullable=False)
    keterangan = db.Column(db.String(150), default="Jadwal Normal SMKN 21", nullable=True)
    tahun_ajaran = db.Column(db.String(20), default="2026/2027", nullable=False)  # e.g., "2026/2027"
    semester = db.Column(db.String(10), default="Ganjil", nullable=False)  # "Ganjil" atau "Genap"
    pendaftaran_pkl_dibuka = db.Column(db.Boolean, default=False, nullable=False)  # Sakelar Admin: buka/tutup pendaftaran mandiri PKL Kelas XII
    updated_by = db.Column(db.String(100), nullable=True)
    updated_at = db.Column(db.DateTime, default=now_wib, onupdate=now_wib)

    def to_dict(self):
        return {
            "id": self.id,
            "jam_mulai_masuk": self.jam_mulai_masuk,
            "jam_batas_masuk": self.jam_batas_masuk,
            "jam_batas_jumat": self.jam_batas_jumat,
            "mode_darurat_jaringan": bool(self.mode_darurat_jaringan),
            "mode_darurat_activated_at": self.mode_darurat_activated_at.strftime("%Y-%m-%d %H:%M:%S") if getattr(self, 'mode_darurat_activated_at', None) else None,
            "mode_darurat_deactivated_at": self.mode_darurat_deactivated_at.strftime("%Y-%m-%d %H:%M:%S") if getattr(self, 'mode_darurat_deactivated_at', None) else None,
            "toleransi_darurat_menit": self.toleransi_darurat_menit,
            "keterangan": self.keterangan or "Jadwal Normal SMKN 21",
            "tahun_ajaran": self.tahun_ajaran or "2026/2027",
            "semester": self.semester or "Ganjil",
            "pendaftaran_pkl_dibuka": bool(getattr(self, 'pendaftaran_pkl_dibuka', False)),
            "updated_by": self.updated_by or "-",
            "updated_at": self.updated_at.strftime("%Y-%m-%d %H:%M:%S") if self.updated_at else None
        }

class PushSubscription(db.Model):
    """
    Model untuk menyimpan Web Push Subscription (PWA Push Notification).
    Mendukung notifikasi ke Siswa, Guru, atau Admin (misal reminder presensi, dispensasi, status hadir).
    """
    __tablename__ = 'push_subscriptions'
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, nullable=True, index=True)  # Siswa.id atau Admin.id
    role = db.Column(db.String(20), default='siswa', nullable=False)  # 'siswa', 'admin', 'guru'
    endpoint = db.Column(db.Text, nullable=False, unique=True)
    p256dh = db.Column(db.String(255), nullable=False)
    auth = db.Column(db.String(255), nullable=False)
    user_agent = db.Column(db.String(255), nullable=True)
    created_at = db.Column(db.DateTime, default=now_wib, nullable=False)
    updated_at = db.Column(db.DateTime, default=now_wib, onupdate=now_wib)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "role": self.role,
            "endpoint": self.endpoint,
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S") if self.created_at else None
        }


class TempatPKL(db.Model):
    """
    Master Mitra Dunia Usaha / Dunia Industri (DUDI) tempat magang/PKL siswa Kelas XII SMKN 21 Jakarta.
    Disimpan sebagai direktori permanen agar menjadi referensi penempatan angkatan berikutnya.
    """
    __tablename__ = 'tempat_pkl'
    id = db.Column(db.Integer, primary_key=True)
    nama_perusahaan = db.Column(db.String(150), nullable=False, index=True)
    bidang_usaha = db.Column(db.String(120), nullable=True)
    jurusan_terkait = db.Column(db.String(100), nullable=True, index=True)  # misal: "PPLG", "AKL, MPLB"
    alamat = db.Column(db.Text, nullable=True)
    kota = db.Column(db.String(80), nullable=True)
    kontak_pic = db.Column(db.String(120), nullable=True)
    catatan = db.Column(db.Text, nullable=True)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_by = db.Column(db.String(100), nullable=True)
    created_at = db.Column(db.DateTime, default=now_wib)
    updated_at = db.Column(db.DateTime, default=now_wib, onupdate=now_wib)

    def to_dict(self):
        return {
            "id": self.id,
            "nama_perusahaan": self.nama_perusahaan,
            "bidang_usaha": self.bidang_usaha or "",
            "jurusan_terkait": self.jurusan_terkait or "",
            "alamat": self.alamat or "",
            "kota": self.kota or "",
            "kontak_pic": self.kontak_pic or "",
            "catatan": self.catatan or "",
            "is_active": bool(self.is_active),
            "created_by": self.created_by or "-",
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S") if self.created_at else None,
            "updated_at": self.updated_at.strftime("%Y-%m-%d %H:%M:%S") if self.updated_at else None,
        }


class PenempatanPKL(db.Model):
    """
    Riwayat penempatan PKL per siswa Kelas XII (tetap tersimpan lintas angkatan / alumni sebagai referensi).
    """
    __tablename__ = 'penempatan_pkl'
    id = db.Column(db.Integer, primary_key=True)
    siswa_id = db.Column(db.Integer, db.ForeignKey('siswa.id'), nullable=False, index=True)
    tempat_pkl_id = db.Column(db.Integer, db.ForeignKey('tempat_pkl.id'), nullable=False, index=True)
    tahun_ajaran = db.Column(db.String(20), nullable=False, default="2026/2027", index=True)
    kelas_saat_pkl = db.Column(db.String(50), nullable=True, index=True)
    tanggal_mulai = db.Column(db.Date, nullable=False)
    tanggal_selesai = db.Column(db.Date, nullable=False)
    pembimbing_sekolah = db.Column(db.String(120), nullable=True)
    pembimbing_dudi = db.Column(db.String(120), nullable=True)
    status = db.Column(db.String(20), default="Aktif", nullable=False, index=True)  # "Aktif", "Menunggu", "Ditolak", "Selesai", "Pindah", "Dibatalkan"
    catatan = db.Column(db.Text, nullable=True)
    surat_penerimaan = db.Column(db.Text, nullable=True)  # Lampiran opsional foto/PDF surat penerimaan PKL
    alasan_penolakan = db.Column(db.Text, nullable=True)  # Catatan alasan jika pengajuan ditolak Admin/Piket
    disetujui_oleh = db.Column(db.String(100), nullable=True)  # Nama Admin/Guru Piket yang menyetujui/menolak
    created_by = db.Column(db.String(100), nullable=True)
    created_at = db.Column(db.DateTime, default=now_wib)
    updated_at = db.Column(db.DateTime, default=now_wib, onupdate=now_wib)

    siswa = db.relationship('Siswa', backref=db.backref('penempatan_pkl', lazy=True))
    tempat = db.relationship('TempatPKL', backref=db.backref('penempatan_list', lazy=True))

    def to_dict(self):
        from utils.file_storage import generate_signed_file_url
        return {
            "id": self.id,
            "siswa_id": self.siswa_id,
            "nis": self.siswa.nis if self.siswa else "-",
            "nama_siswa": self.siswa.nama if self.siswa else "Siswa Dihapus",
            "kelas": self.kelas_saat_pkl or (self.siswa.kelas if self.siswa else "-"),
            "status_siswa": (self.siswa.status if self.siswa else "Aktif"),
            "tempat_pkl_id": self.tempat_pkl_id,
            "nama_perusahaan": self.tempat.nama_perusahaan if self.tempat else "-",
            "bidang_usaha": self.tempat.bidang_usaha if self.tempat else "",
            "jurusan_terkait": self.tempat.jurusan_terkait if self.tempat else "",
            "alamat_perusahaan": self.tempat.alamat if self.tempat else "",
            "kota_perusahaan": self.tempat.kota if self.tempat else "",
            "tahun_ajaran": self.tahun_ajaran,
            "tanggal_mulai": self.tanggal_mulai.strftime("%Y-%m-%d") if self.tanggal_mulai else None,
            "tanggal_selesai": self.tanggal_selesai.strftime("%Y-%m-%d") if self.tanggal_selesai else None,
            "pembimbing_sekolah": self.pembimbing_sekolah or "",
            "pembimbing_dudi": self.pembimbing_dudi or "",
            "status": self.status or "Aktif",
            "catatan": self.catatan or "",
            "surat_penerimaan": generate_signed_file_url(self.surat_penerimaan) if self.surat_penerimaan else None,
            "has_surat_penerimaan": bool(self.surat_penerimaan),
            "alasan_penolakan": self.alasan_penolakan or "",
            "disetujui_oleh": self.disetujui_oleh or "",
            "created_by": self.created_by or "-",
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S") if self.created_at else None,
        }


class LogbookPKL(db.Model):
    """
    Rekaman presensi wajah + geolocation (bebas lokasi luar sekolah, batas aman s/d 15:00 WIB)
    dan logbook kegiatan harian siswa PKL Kelas XII (wajib diisi langsung setelah scan wajah).
    """
    __tablename__ = 'logbook_pkl'
    id = db.Column(db.Integer, primary_key=True)
    penempatan_id = db.Column(db.Integer, db.ForeignKey('penempatan_pkl.id'), nullable=False, index=True)
    siswa_id = db.Column(db.Integer, db.ForeignKey('siswa.id'), nullable=False, index=True)
    tanggal = db.Column(db.Date, nullable=False, index=True)
    waktu_absen = db.Column(db.DateTime, nullable=False, default=now_wib, index=True)
    status_kehadiran = db.Column(db.String(40), nullable=False, default="Tepat Waktu (PKL)")
    latitude = db.Column(db.Float, nullable=True)
    longitude = db.Column(db.Float, nullable=True)
    accuracy = db.Column(db.Float, nullable=True)
    kegiatan = db.Column(db.Text, nullable=False)
    kendala = db.Column(db.Text, nullable=True)
    foto_kegiatan = db.Column(db.Text, nullable=True)  # Path file aman pada static/uploads/pkl_logbook/
    catatan_pembimbing = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, default=now_wib)
    updated_at = db.Column(db.DateTime, default=now_wib, onupdate=now_wib)

    siswa = db.relationship('Siswa', backref=db.backref('logbook_pkl', lazy=True))
    penempatan = db.relationship('PenempatanPKL', backref=db.backref('logbook_list', lazy=True))

    def to_dict(self):
        from utils.file_storage import generate_signed_file_url
        maps_url = None
        if self.latitude is not None and self.longitude is not None:
            maps_url = f"https://www.google.com/maps?q={self.latitude},{self.longitude}"
        tempat = self.penempatan.tempat if self.penempatan else None
        return {
            "id": self.id,
            "penempatan_id": self.penempatan_id,
            "siswa_id": self.siswa_id,
            "nis": self.siswa.nis if self.siswa else "-",
            "nama_siswa": self.siswa.nama if self.siswa else "Siswa Dihapus",
            "kelas": (self.penempatan.kelas_saat_pkl if self.penempatan else None) or (self.siswa.kelas if self.siswa else "-"),
            "nama_perusahaan": tempat.nama_perusahaan if tempat else "-",
            "kota_perusahaan": tempat.kota if tempat else "",
            "tanggal": self.tanggal.strftime("%Y-%m-%d") if self.tanggal else None,
            "waktu_absen": self.waktu_absen.strftime("%Y-%m-%d %H:%M:%S") if self.waktu_absen else None,
            "jam_absen": self.waktu_absen.strftime("%H:%M:%S") if self.waktu_absen else "-",
            "status_kehadiran": self.status_kehadiran,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "accuracy": self.accuracy,
            "maps_url": maps_url,
            "kegiatan": self.kegiatan,
            "kendala": self.kendala or "",
            "foto_kegiatan": generate_signed_file_url(self.foto_kegiatan) if self.foto_kegiatan else None,
            "has_foto": bool(self.foto_kegiatan),
            "catatan_pembimbing": self.catatan_pembimbing or "",
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S") if self.created_at else None,
        }


class MasterKelas(db.Model):
    """
    Master Daftar Kelas & Jurusan SMKN 21 Jakarta (dinamis: dapat ditambah, diubah, dan dihapus Admin).
    """
    __tablename__ = 'master_kelas'
    id = db.Column(db.Integer, primary_key=True)
    nama = db.Column(db.String(50), unique=True, nullable=False, index=True)  # contoh: "X PPLG 1"
    tingkat = db.Column(db.String(10), nullable=False, index=True)            # "X", "XI", "XII"
    jurusan = db.Column(db.String(30), nullable=False, index=True)            # contoh: "PPLG", "AKL", "MPLB", "BR"
    nama_jurusan = db.Column(db.String(120), nullable=True)
    urutan = db.Column(db.Integer, default=0, nullable=False)
    created_at = db.Column(db.DateTime, default=now_wib)

    def to_dict(self, jumlah_siswa_aktif=0, jumlah_siswa_total=0):
        return {
            "id": self.id,
            "nama": self.nama,
            "tingkat": self.tingkat,
            "jurusan": self.jurusan,
            "nama_jurusan": self.nama_jurusan or "",
            "urutan": self.urutan,
            "jumlah_siswa_aktif": int(jumlah_siswa_aktif),
            "jumlah_siswa_total": int(jumlah_siswa_total),
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S") if self.created_at else None,
        }


