import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigationHistory } from "../context/NavigationHistoryContext";
import api from "../services/api";
import type { SignaturePadHandle } from "../components/ui/SignaturePad";
import { todayWib, nowTimeWib } from "../utils/date";
import type { Siswa } from "../types/auth";
import {
  filterAndSortMasterOptions,
  getPelanggaranBackTarget,
  type CatatPelanggaranSubmitPayload,
  type KategoriCatatanForm,
  type PelanggaranMasterOption,
  type PelanggaranSuccessPayload,
} from "../components/pelanggaran/catatPelanggaranTypes";

export function useCatatPelanggaranForm() {
  const { user, isSiswa, isPiket, isAdmin } = useAuth();
  const { goBack } = useNavigationHistory();

  const backTarget = getPelanggaranBackTarget({ isSiswa, isPiket, isAdmin });

  // State Form Identitas Siswa
  const [namaSiswa, setNamaSiswa] = useState("");
  const [nis, setNis] = useState("");
  const [siswaId, setSiswaId] = useState<number | string | null>(null);
  const [kelas, setKelas] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<Siswa | any | null>(
    null,
  );

  // Inisialisasi otomatis jika siswa mencatat mandiri
  useEffect(() => {
    if (isSiswa && user) {
      setNamaSiswa(user.nama || "");
      setNis(user.nis || "");
      setKelas(user.kelas || "");
      setSiswaId(user.id || null);
      setSelectedStudent(user);
    }
  }, [isSiswa, user]);

  // State Tanggal & Waktu Kejadian (WIB)
  const [tanggal, setTanggal] = useState(todayWib);
  const [waktu, setWaktu] = useState(nowTimeWib);

  // Kategori Form: Pelanggaran vs Prestasi (Restorative Justice) - Siswa dilarang mencatat prestasi mandiri
  const [kategoriForm, setKategoriForm] =
    useState<KategoriCatatanForm>("Pelanggaran");

  useEffect(() => {
    if (isSiswa && kategoriForm !== "Pelanggaran") {
      setKategoriForm("Pelanggaran");
    }
  }, [isSiswa, kategoriForm]);

  // State Pelanggaran & Poin
  const [jenisPelanggaran, setJenisPelanggaran] = useState("");
  const [poin, setPoin] = useState("");
  const [keterangan, setKeterangan] = useState("");

  // State Guru / Tendik Penegur
  const [namaPenanggungJawab, setNamaPenanggungJawab] = useState(() =>
    isPiket && user?.nama ? user.nama : "",
  );

  // Search & Master Pelanggaran Dropdown / Modal
  const [violationSearch, setViolationSearch] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // State Status & Signature Pad
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successData, setSuccessData] =
    useState<PelanggaranSuccessPayload | null>(null);

  const sigPadRef = useRef<SignaturePadHandle | null>(null);
  const [, setSigValid] = useState(false);
  const [useSavedSig, setUseSavedSig] = useState(false);

  // Tanda tangan tersimpan dari profil siswa
  const savedSignature = isSiswa
    ? user?.tanda_tangan
    : selectedStudent?.tanda_tangan;

  useEffect(() => {
    if (isSiswa && user?.tanda_tangan) {
      setUseSavedSig(true);
    }
  }, [isSiswa, user?.tanda_tangan]);

  // Inisialisasi awal nama Guru Piket login
  const hasInitPenegurRef = useRef(false);
  useEffect(() => {
    if (isPiket && user?.nama && !hasInitPenegurRef.current) {
      setNamaPenanggungJawab(user.nama);
      hasInitPenegurRef.current = true;
    }
  }, [isPiket, user]);

  const clearSignature = () => {
    sigPadRef.current?.clear();
    setSigValid(false);
    setUseSavedSig(false);
  };

  // Handle pilih siswa dari StudentPicker
  const handleSelectStudent = (siswa: Siswa | null) => {
    if (!siswa) {
      setSelectedStudent(null);
      setNamaSiswa("");
      setKelas("");
      setNis("");
      setSiswaId(null);
      clearSignature();
      return;
    }
    if (siswa.status === "Alumni") {
      setErrorMsg(`Siswa ${siswa.nama} sudah berstatus Alumni / Lulus.`);
      return;
    }
    setSelectedStudent(siswa);
    setNamaSiswa(siswa.nama || "");
    setKelas(siswa.kelas || "");
    setNis(siswa.nis || "");
    setSiswaId(siswa.id || null);
    clearSignature();
    setUseSavedSig(false);
  };

  // Filter jenis pelanggaran / prestasi berdasarkan kata kunci pencarian & kategori
  const filteredViolations = useMemo(
    () => filterAndSortMasterOptions(kategoriForm, violationSearch),
    [violationSearch, kategoriForm],
  );

  // Saat jenis pelanggaran dipilih, otomatis tentukan poin bakunya
  const handleSelectViolation = (item: PelanggaranMasterOption) => {
    setJenisPelanggaran(item.nama);
    setPoin(String(item.poin_default));
    setIsDropdownOpen(false);
    setViolationSearch("");
  };

  const handleSwitchKategori = (nextKategori: KategoriCatatanForm) => {
    setKategoriForm(nextKategori);
    setJenisPelanggaran("");
    setPoin("");
  };

  // Set Waktu Sekarang
  const handleSetWaktuSekarang = () => {
    setTanggal(todayWib());
    setWaktu(nowTimeWib());
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (isSiswa && user?.status === "Alumni") {
      setErrorMsg(
        "Akun berstatus Alumni / Lulus tidak dapat mencatat pelanggaran.",
      );
      return;
    }

    if (!namaSiswa.trim()) {
      setErrorMsg("Nama Lengkap Siswa wajib diisi.");
      return;
    }
    if (!kelas) {
      setErrorMsg("Kelas siswa wajib dipilih.");
      return;
    }
    if (!jenisPelanggaran) {
      setErrorMsg("Jenis Pelanggaran wajib dipilih.");
      return;
    }
    if (!poin) {
      setErrorMsg("Poin Pelanggaran wajib ditentukan.");
      return;
    }
    if (!namaPenanggungJawab.trim()) {
      setErrorMsg("Nama Lengkap Guru / Tendik penanggung jawab wajib diisi.");
      return;
    }

    const signatureBase64 =
      useSavedSig && savedSignature
        ? savedSignature
        : sigPadRef.current?.toDataURL() || "";

    if (!signatureBase64) {
      setErrorMsg(
        "Tanda tangan digital siswa wajib digoreskan atau gunakan tanda tangan tersimpan akun.",
      );
      return;
    }

    // Bentuk string waktu lengkap (YYYY-MM-DD HH:MM:00)
    const formattedTanggalWaktu = `${tanggal} ${waktu || "00:00"}:00`;

    const payload: CatatPelanggaranSubmitPayload = {
      nama_siswa: namaSiswa.trim(),
      nis: nis.trim() || "-",
      siswa_id: siswaId,
      kelas,
      tanggal_waktu: formattedTanggalWaktu,
      jenis_pelanggaran: jenisPelanggaran,
      poin: Number.parseInt(poin, 10),
      nama_penanggung_jawab: namaPenanggungJawab.trim(),
      tanda_tangan_siswa: signatureBase64,
      keterangan: keterangan.trim(),
      kategori: kategoriForm,
    };

    setSubmitting(true);
    try {
      const res = await api.post("/pelanggaran", payload);
      if (res.data && res.data.success) {
        setSuccessData(res.data.data);
      } else {
        setErrorMsg(
          res.data?.message ||
            (kategoriForm === "Prestasi"
              ? "Gagal menyimpan catatan prestasi."
              : "Gagal menyimpan catatan pelanggaran."),
        );
      }
    } catch (err: any) {
      setErrorMsg(
        err.response?.data?.message || "Terjadi kesalahan pada server.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintSlip = () => {
    window.print();
  };

  const handleFinish = () => {
    goBack(backTarget);
  };

  const resetForm = () => {
    setSuccessData(null);
    if (!isSiswa) {
      setNamaSiswa("");
      setNis("");
      setKelas("");
      setSelectedStudent(null);
      setSiswaId(null);
    }
    setJenisPelanggaran("");
    setPoin("");
    setKeterangan("");
    setTanggal(todayWib());
    setWaktu(nowTimeWib());
    clearSignature();
  };

  return {
    user,
    isSiswa,
    kelas,
    selectedStudent,
    tanggal,
    setTanggal,
    waktu,
    setWaktu,
    kategoriForm,
    jenisPelanggaran,
    poin,
    setPoin,
    keterangan,
    setKeterangan,
    namaPenanggungJawab,
    setNamaPenanggungJawab,
    violationSearch,
    setViolationSearch,
    isDropdownOpen,
    setIsDropdownOpen,
    submitting,
    errorMsg,
    successData,
    sigPadRef,
    setSigValid,
    useSavedSig,
    setUseSavedSig,
    savedSignature,
    filteredViolations,
    handleSelectStudent,
    handleSelectViolation,
    handleSwitchKategori,
    handleSetWaktuSekarang,
    handleSubmit,
    handlePrintSlip,
    handleFinish,
    resetForm,
  };
}
