import type { Siswa } from "../../types/auth";

export type RegistrasiViewMode = "daftar" | "tambah";

export type LuluskanModalType = "tingkat_xii" | "selected" | "single";

export interface LuluskanModalState {
  isOpen: boolean;
  type: LuluskanModalType;
  targetSiswa: Siswa | null;
}

export interface TwinConflictInfo {
  siswa_id: number;
  nama: string;
  nis: string;
  kelas: string;
  similarity: number;
}

export interface TwinPromptState {
  targetId: number | string;
  conflict: TwinConflictInfo;
}

export type ValidationResult =
  | { ok: true; cleanNis: string; cleanNama: string; cleanKelas: string }
  | { ok: false; message: string };

export function validateNewSiswaForm(params: {
  nis: string;
  nama: string;
  kelas: string;
  samplesCount: number;
}): ValidationResult {
  const cleanNis = params.nis.trim();
  if (!cleanNis || !/^\d{4,18}$/.test(cleanNis)) {
    return {
      ok: false,
      message: "NIS harus berupa angka antara 4 sampai 18 digit!",
    };
  }

  const cleanNama = params.nama.trim();
  if (cleanNama.length < 3) {
    return { ok: false, message: "Nama lengkap siswa minimal 3 huruf!" };
  }
  if (!/^[\p{L}\s.'’‘,-]+$/u.test(cleanNama)) {
    return {
      ok: false,
      message:
        "Nama siswa hanya boleh berupa huruf, spasi, titik, atau tanda petik!",
    };
  }

  const cleanKelas = params.kelas.trim().toUpperCase();
  if (!cleanKelas || cleanKelas.length < 3) {
    return {
      ok: false,
      message:
        "Kelas & jurusan wajib diisi! Format: Tingkat (X/XI/XII) diikuti nama jurusan/rombel (Contoh: X PPLG atau X PPLG 1).",
    };
  }

  if (params.samplesCount < 2) {
    return {
      ok: false,
      message:
        "Harap ambil minimal 2 foto sampel wajah siswa (disarankan 3, dengan pencahayaan berbeda)!",
    };
  }

  return { ok: true, cleanNis, cleanNama, cleanKelas };
}

export function validateEditSiswaForm(params: {
  nis?: string | number | null;
  nama?: string | null;
  kelas?: string | null;
}): ValidationResult {
  const cleanNis = String(params.nis || "").trim();
  if (!cleanNis || !/^\d{4,18}$/.test(cleanNis)) {
    return {
      ok: false,
      message: "NIS harus berupa angka antara 4 sampai 18 digit!",
    };
  }

  const cleanNama = String(params.nama || "").trim();
  if (cleanNama.length < 3 || !/^[a-zA-Z\s.',-]+$/.test(cleanNama)) {
    return {
      ok: false,
      message:
        "Nama siswa minimal 3 huruf dan tidak boleh mengandung angka/simbol aneh!",
    };
  }

  const cleanKelas = String(params.kelas || "")
    .trim()
    .toUpperCase();
  if (!cleanKelas || cleanKelas.length < 3) {
    return {
      ok: false,
      message:
        "Kelas & jurusan wajib diisi! Format: Tingkat (X/XI/XII) diikuti nama jurusan/rombel (Contoh: X PPLG atau X PPLG 1).",
    };
  }

  return { ok: true, cleanNis, cleanNama, cleanKelas };
}

/** Broadcast penghapusan akun siswa ke tab lain yang aktif agar langsung logout */
export function broadcastSiswaDeleted(
  ids: Array<number | string>,
  isBulk: boolean,
): void {
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel("smkn21_auth_channel");
      if (isBulk) {
        bc.postMessage({
          type: "BULK_USERS_DELETED",
          role: "siswa",
          ids,
        });
      } else if (ids.length > 0) {
        bc.postMessage({
          type: "USER_DELETED",
          role: "siswa",
          id: ids[0],
        });
      }
      bc.close();
    }
  } catch {
    // Abaikan jika BroadcastChannel tidak tersedia
  }
}

export function filterRegistrasiSiswa(
  siswaList: Siswa[],
  params: {
    deferredSearch: string;
    jurusanFilter: string;
    kelasFilter: string;
    statusFilter: string;
  },
): Siswa[] {
  const q = params.deferredSearch.toLowerCase().trim();
  return siswaList.filter((s) => {
    const matchSearch =
      !q ||
      s.nama?.toLowerCase().includes(q) ||
      s.nis?.toLowerCase().includes(q) ||
      s.kelas?.toLowerCase().includes(q);
    const matchJurusan =
      params.jurusanFilter === "ALL" ||
      (s.kelas && s.kelas.toUpperCase().includes(params.jurusanFilter));
    const matchKelas =
      params.kelasFilter === "ALL" || s.kelas === params.kelasFilter;
    const sStatus = s.status || "Aktif";
    const matchStatus =
      params.statusFilter === "ALL" || sStatus === params.statusFilter;
    return matchSearch && matchJurusan && matchKelas && matchStatus;
  });
}

export function computeRegistrasiStats(siswaList: Siswa[]) {
  const totalAktif = siswaList.filter(
    (s) => (s.status || "Aktif") === "Aktif",
  ).length;
  const totalAlumni = siswaList.filter((s) => s.status === "Alumni").length;
  const totalKelasXIIAktif = siswaList.filter(
    (s) => s.kelas?.startsWith("XII") && (s.status || "Aktif") === "Aktif",
  ).length;
  return { totalAktif, totalAlumni, totalKelasXIIAktif };
}
