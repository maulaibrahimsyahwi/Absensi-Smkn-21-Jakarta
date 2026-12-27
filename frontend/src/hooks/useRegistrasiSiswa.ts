import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useDeferredValue,
  useMemo,
} from "react";
import { useNavigationHistory } from "../context/NavigationHistoryContext";
import api from "../services/api";
import { useKelasList } from "./useKelasList";
import type { ToastNotificationProps } from "../components/common/ToastNotification";
import { useRealtimeSubscription } from "../services/realtimeService";
import type { Siswa } from "../types/auth";
import {
  broadcastSiswaDeleted,
  computeRegistrasiStats,
  filterRegistrasiSiswa,
  validateEditSiswaForm,
  validateNewSiswaForm,
  type LuluskanModalState,
  type RegistrasiViewMode,
  type TwinPromptState,
} from "../components/registrasi/registrasiSiswaTypes";

export function useRegistrasiSiswa() {
  const { goBack } = useNavigationHistory();
  const webcamRef = useRef<any>(null);

  const [siswaList, setSiswaList] = useState<Siswa[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [showCancelReRecordModal, setShowCancelReRecordModal] =
    useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const deferredSearch = useDeferredValue(searchTerm);
  const [jurusanFilter] = useState<string>("ALL");
  const [kelasFilter, setKelasFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL"); // "ALL" | "Aktif" | "Alumni"
  const [view, setView] = useState<RegistrasiViewMode>("daftar");

  // Multi-select & Bulk Action state: otomatis bersih saat filter berubah (tanpa cascading effect)
  const selectionFilterKey = `${statusFilter}|${kelasFilter}|${searchTerm}`;
  const [selectionState, setSelectionState] = useState<{
    key: string;
    ids: (number | string)[];
  }>({ key: selectionFilterKey, ids: [] });

  const selectedIds = useMemo(
    () =>
      selectionState.key === selectionFilterKey ? selectionState.ids : [],
    [selectionState, selectionFilterKey],
  );

  const setSelectedIds = useCallback(
    (
      updater:
        | (number | string)[]
        | ((prev: (number | string)[]) => (number | string)[]),
    ) => {
      setSelectionState((prev) => {
        const base = prev.key === selectionFilterKey ? prev.ids : [];
        const nextIds =
          typeof updater === "function" ? updater(base) : updater;
        return { key: selectionFilterKey, ids: nextIds };
      });
    },
    [selectionFilterKey],
  );

  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [luluskanModalData, setLuluskanModalData] =
    useState<LuluskanModalState>({
      isOpen: false,
      type: "tingkat_xii",
      targetSiswa: null,
    });
  const [bulkDeleting, setBulkDeleting] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  // Form state
  const [nis, setNis] = useState<string>("");
  const [nama, setNama] = useState<string>("");
  const [kelas, setKelas] = useState<string>("");
  const [jenisKelamin, setJenisKelamin] = useState<string>("Laki-laki");
  const [samples, setSamples] = useState<string[]>([]); // Array of base64 images (1 to 3)
  const [currentSlot, setCurrentSlot] = useState<number>(0); // 0, 1, or 2
  const [notification, setNotification] =
    useState<ToastNotificationProps["notification"]>(null);
  // Wajah mirip siswa lain: admin dapat menegaskan keduanya saudara kembar
  const [twinPrompt, setTwinPrompt] = useState<TwinPromptState | null>(null);

  // Edit / Delete / Reset Modals State
  const [editingSiswa, setEditingSiswa] = useState<Siswa | null>(null);
  const [deletingSiswa, setDeletingSiswa] = useState<Siswa | null>(null);
  const [reRecordingSiswa, setReRecordingSiswa] = useState<Siswa | null>(null);
  const [resettingPasswordSiswa, setResettingPasswordSiswa] =
    useState<Siswa | null>(null);
  const [resettingFaceSiswa, setResettingFaceSiswa] = useState<Siswa | null>(
    null,
  );
  const [resettingSignatureSiswa, setResettingSignatureSiswa] =
    useState<Siswa | null>(null);
  const [resetting2faSiswa, setResetting2faSiswa] = useState<Siswa | null>(
    null,
  );
  const [resettingLoading, setResettingLoading] = useState<boolean>(false);

  // Kenaikan Kelas Massal, Kelola Kelas & Medical Exemption Modals State
  const [isKenaikanModalOpen, setIsKenaikanModalOpen] =
    useState<boolean>(false);
  const [isKelolaKelasOpen, setIsKelolaKelasOpen] = useState<boolean>(false);
  const [medicalExemptionSiswa, setMedicalExemptionSiswa] =
    useState<Siswa | null>(null);
  const { daftarKelas, kelasGroupsDropdown } = useKelasList();

  const fetchSiswa = useCallback(async (isManual = false) => {
    setLoadingList(true);
    try {
      const delayPromise = isManual
        ? new Promise((resolve) => setTimeout(resolve, 450))
        : Promise.resolve();
      const [res] = await Promise.all([api.get("/siswa"), delayPromise]);
      const data = res.data || [];
      setSiswaList(data);
      if (isManual) {
        setNotification({
          type: "success",
          message: `Data siswa berhasil diperbarui (${data.length} siswa terdaftar).`,
        });
      }
    } catch (err) {
      console.error("Gagal mengambil data siswa:", err);
      if (isManual) {
        setNotification({
          type: "error",
          message: "Gagal memperbarui data siswa. Periksa koneksi backend.",
        });
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchSiswa();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchSiswa]);

  // Sinkronisasi realtime otomatis data registrasi siswa
  useRealtimeSubscription(["siswa"], () => {
    void fetchSiswa(false);
  });

  // Auto-dismiss floating toast notification setelah 5 detik
  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => {
      setNotification(null);
    }, 5000);
    return () => clearTimeout(timer);
  }, [notification]);

  // Cegah keluar tidak sengaja lewat tombol Kembali di Navbar saat sedang merekam ulang wajah
  useEffect(() => {
    if (!reRecordingSiswa) return;
    const onNavbarBack = (e: Event) => {
      e.preventDefault();
      setShowCancelReRecordModal(true);
    };
    window.addEventListener("smkn21:navbar-back", onNavbarBack);
    return () =>
      window.removeEventListener("smkn21:navbar-back", onNavbarBack);
  }, [reRecordingSiswa]);

  // Ambil foto untuk slot yang aktif
  const takeSamplePhoto = useCallback(() => {
    if (!webcamRef.current) return;
    const screenshot = webcamRef.current.getScreenshot();
    if (screenshot) {
      const newSamples = [...samples];
      newSamples[currentSlot] = screenshot;
      setSamples(newSamples);

      if (currentSlot < 2) {
        setCurrentSlot(currentSlot + 1);
      }
      setNotification({
        type: "info",
        message: `Foto sampel ke-${currentSlot + 1} berhasil diambil!`,
      });
    }
  }, [currentSlot, samples]);

  const removeSample = useCallback(
    (index: number) => {
      const newSamples = samples.filter((_, idx) => idx !== index);
      setSamples(newSamples);
      setCurrentSlot(newSamples.length);
    },
    [samples],
  );

  const resetFormAfterRegister = useCallback(() => {
    setNis("");
    setNama("");
    setJenisKelamin("Laki-laki");
    setSamples([]);
    setCurrentSlot(0);
    setReRecordingSiswa(null);
    void fetchSiswa();
  }, [fetchSiswa]);

  // Simpan data siswa & sampel wajah
  const handleRegister = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      const validation = validateNewSiswaForm({
        nis,
        nama,
        kelas,
        samplesCount: samples.length,
      });
      if (!validation.ok) {
        setNotification({ type: "error", message: validation.message });
        return;
      }

      const { cleanNis, cleanNama, cleanKelas } = validation;
      setSubmitting(true);
      setNotification(null);

      let targetId: number | string | null = reRecordingSiswa
        ? reRecordingSiswa.id
        : null;
      try {
        if (!targetId) {
          // Cek apakah siswa sudah ada di database (misal: baru diimport dari Dapodik)
          const existingStudent = siswaList.find(
            (s) => String(s.nis).trim() === cleanNis,
          );
          if (existingStudent) {
            targetId = existingStudent.id;
            await api.put(`/siswa/${targetId}`, {
              nis: cleanNis,
              nama: cleanNama,
              kelas: cleanKelas,
              jenis_kelamin: jenisKelamin || "Laki-laki",
            });
          } else {
            const createRes = await api.post("/siswa", {
              nis: cleanNis,
              nama: cleanNama,
              kelas: cleanKelas,
              jenis_kelamin: jenisKelamin || "Laki-laki",
              privacy_consent: true,
            });
            targetId = createRes.data.id;
          }
        }

        const faceRes = await api.post("/register_face", {
          siswa_id: targetId,
          images: samples,
        });

        const genderLabel = jenisKelamin === "Perempuan" ? "Siswi" : "Siswa";
        const warn: string[] = Array.isArray(faceRes.data?.warnings)
          ? faceRes.data.warnings
          : [];
        setNotification({
          type: "success",
          message:
            (faceRes.data.message ||
              `Berhasil mendaftarkan ${genderLabel} ${cleanNama} (${cleanKelas}) dengan ${samples.length} sampel wajah!`) +
            (warn.length ? ` ${warn.join(" ")}` : ""),
        });

        resetFormAfterRegister();
      } catch (err: any) {
        const d = err.response?.data;
        if (d?.can_declare_twin && d?.conflict && targetId) {
          setTwinPrompt({ targetId, conflict: d.conflict });
          setNotification(null);
        } else {
          setNotification({
            type: "error",
            message:
              d?.message ||
              "Gagal mendaftarkan siswa atau biometrik wajah. Pastikan wajah terlihat jelas.",
          });
        }
      } finally {
        setSubmitting(false);
      }
    },
    [
      nis,
      nama,
      kelas,
      samples,
      reRecordingSiswa,
      siswaList,
      jenisKelamin,
      resetFormAfterRegister,
    ],
  );

  // Admin menegaskan dua siswa adalah saudara kembar lalu mengulang pendaftaran wajah dengan penanda tersebut
  const confirmTwinRegistration = useCallback(async () => {
    if (!twinPrompt) return;
    const { targetId, conflict } = twinPrompt;
    setSubmitting(true);
    try {
      const faceRes = await api.post("/register_face", {
        siswa_id: targetId,
        images: samples,
        twin_of_siswa_id: conflict.siswa_id,
      });
      const warn: string[] = Array.isArray(faceRes.data?.warnings)
        ? faceRes.data.warnings
        : [];
      setNotification({
        type: "success",
        message:
          (faceRes.data?.message || "Wajah berhasil didaftarkan.") +
          ` Ditandai sebagai saudara kembar ${conflict.nama}.` +
          (warn.length ? ` ${warn.join(" ")}` : ""),
      });
      resetFormAfterRegister();
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err.response?.data?.message ||
          "Gagal mendaftarkan wajah sebagai saudara kembar.",
      });
    } finally {
      setTwinPrompt(null);
      setSubmitting(false);
    }
  }, [twinPrompt, samples, resetFormAfterRegister]);

  // Luluskan & Status Actions
  const handleLuluskanTingkatXII = useCallback(() => {
    setLuluskanModalData({
      isOpen: true,
      type: "tingkat_xii",
      targetSiswa: null,
    });
  }, []);

  const handleLuluskanSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    setLuluskanModalData({
      isOpen: true,
      type: "selected",
      targetSiswa: null,
    });
  }, [selectedIds.length]);

  const handleLuluskanSingle = useCallback((siswa: Siswa) => {
    setLuluskanModalData({
      isOpen: true,
      type: "single",
      targetSiswa: siswa,
    });
  }, []);

  const closeLuluskanModal = useCallback(() => {
    setLuluskanModalData({
      isOpen: false,
      type: "tingkat_xii",
      targetSiswa: null,
    });
  }, []);

  const confirmLuluskanModal = useCallback(async () => {
    setActionLoading(true);
    try {
      if (luluskanModalData.type === "tingkat_xii") {
        const res = await api.post("/siswa/luluskan_tingkat", {
          tingkat: "XII",
        });
        setNotification({
          type: "success",
          message:
            res.data.message ||
            "Seluruh siswa kelas XII berhasil diluluskan menjadi Alumni.",
        });
      } else if (luluskanModalData.type === "selected") {
        const res = await api.post("/siswa/bulk_status", {
          siswa_ids: selectedIds,
          status: "Alumni",
        });
        setNotification({
          type: "success",
          message:
            res.data.message ||
            `${selectedIds.length} siswa berhasil diluluskan menjadi Alumni.`,
        });
        setSelectedIds([]);
      } else if (
        luluskanModalData.type === "single" &&
        luluskanModalData.targetSiswa
      ) {
        const res = await api.patch(
          `/siswa/${luluskanModalData.targetSiswa.id}/status`,
          { status: "Alumni" },
        );
        setNotification({
          type: "success",
          message:
            res.data.message ||
            `Siswa ${luluskanModalData.targetSiswa.nama} berhasil diubah menjadi Alumni.`,
        });
      }
      closeLuluskanModal();
      void fetchSiswa();
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err.response?.data?.message || "Gagal memproses kelulusan siswa.",
      });
    } finally {
      setActionLoading(false);
    }
  }, [
    luluskanModalData,
    selectedIds,
    setSelectedIds,
    closeLuluskanModal,
    fetchSiswa,
  ]);

  const handleAktifkanSingle = useCallback(
    async (siswa: Siswa) => {
      try {
        const res = await api.patch(`/siswa/${siswa.id}/status`, {
          status: "Aktif",
        });
        setNotification({
          type: "success",
          message:
            res.data.message ||
            `Siswa ${siswa.nama} berhasil diaktifkan kembali.`,
        });
        void fetchSiswa();
      } catch (err: any) {
        setNotification({
          type: "error",
          message: err.response?.data?.message || "Gagal mengaktifkan siswa.",
        });
      }
    },
    [fetchSiswa],
  );

  const confirmBulkDelete = useCallback(async () => {
    if (selectedIds.length === 0) return;
    setActionLoading(true);
    try {
      const res = await api.post("/siswa/bulk_delete", {
        siswa_ids: selectedIds,
      });
      setNotification({
        type: "success",
        message:
          res.data.message ||
          `${selectedIds.length} data siswa berhasil dihapus dari database.`,
      });

      broadcastSiswaDeleted(selectedIds, true);
      setSelectedIds([]);
      setBulkDeleting(false);
      void fetchSiswa();
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err.response?.data?.message ||
          "Gagal menghapus data siswa secara massal.",
      });
    } finally {
      setActionLoading(false);
    }
  }, [selectedIds, setSelectedIds, fetchSiswa]);

  const confirmDeleteSiswa = useCallback(async () => {
    if (!deletingSiswa) return;
    try {
      await api.delete(`/siswa/${deletingSiswa.id}`);
      setNotification({
        type: "success",
        message: `Siswa ${deletingSiswa.nama} berhasil dihapus dari database.`,
      });

      broadcastSiswaDeleted([deletingSiswa.id], false);
      const deletedId = deletingSiswa.id;
      setDeletingSiswa(null);
      setSelectedIds((prev) => prev.filter((id) => id !== deletedId));
      void fetchSiswa();
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.response?.data?.message || "Gagal menghapus siswa.",
      });
    }
  }, [deletingSiswa, setSelectedIds, fetchSiswa]);

  const handleToggleKetuaKelas = useCallback(
    async (s: Siswa) => {
      const nextVal = !s.is_ketua_kelas;
      try {
        const res = await api.patch(`/siswa/${s.id}/ketua_kelas`, {
          is_ketua_kelas: nextVal,
        });
        if (res.data?.success) {
          setNotification({
            type: "success",
            message:
              res.data.message ||
              (nextVal
                ? `${s.nama} ditetapkan sebagai Ketua / Wakil Kelas.`
                : `Status Ketua / Wakil Kelas pada ${s.nama} dilepas.`),
          });
          void fetchSiswa();
        } else {
          setNotification({
            type: "error",
            message:
              res.data?.message || "Gagal memperbarui status Ketua Kelas.",
          });
        }
      } catch (err: any) {
        setNotification({
          type: "error",
          message:
            err.response?.data?.message ||
            "Gagal memperbarui status Ketua / Wakil Kelas.",
        });
      }
    },
    [fetchSiswa],
  );

  const handleUpdateSiswa = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!editingSiswa) return;

      const validation = validateEditSiswaForm({
        nis: editingSiswa.nis,
        nama: editingSiswa.nama,
        kelas: editingSiswa.kelas,
      });
      if (!validation.ok) {
        setNotification({ type: "error", message: validation.message });
        return;
      }

      const { cleanNis, cleanNama, cleanKelas } = validation;
      try {
        await api.put(`/siswa/${editingSiswa.id}`, {
          nis: cleanNis,
          nama: cleanNama,
          kelas: cleanKelas,
          status: editingSiswa.status || "Aktif",
          jenis_kelamin: editingSiswa.jenis_kelamin || "Laki-laki",
        });
        setNotification({
          type: "success",
          message: `Data ${cleanNama} (${cleanKelas}) berhasil diperbarui.`,
        });
        setEditingSiswa(null);
        void fetchSiswa();
      } catch (err: any) {
        setNotification({
          type: "error",
          message:
            err.response?.data?.message || "Gagal memperbarui data siswa.",
        });
      }
    },
    [editingSiswa, fetchSiswa],
  );

  const handleResetPasswordConfirm = useCallback(async () => {
    if (!resettingPasswordSiswa) return;
    setResettingLoading(true);
    try {
      const res = await api.post(
        `/siswa/${resettingPasswordSiswa.id}/reset_password`,
      );
      setNotification({
        type: "success",
        message:
          res.data?.message ||
          `Kata sandi ${resettingPasswordSiswa.nama} berhasil direset ke default (NIS ${resettingPasswordSiswa.nis})`,
      });
      setResettingPasswordSiswa(null);
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err.response?.data?.message || "Gagal mereset kata sandi siswa.",
      });
    } finally {
      setResettingLoading(false);
    }
  }, [resettingPasswordSiswa]);

  const handleStartReRecord = useCallback((s: Siswa) => {
    setReRecordingSiswa(s);
    setNis(s.nis);
    setNama(s.nama);
    setKelas(s.kelas);
    setJenisKelamin(s.jenis_kelamin || "Laki-laki");
    setSamples([]);
    setCurrentSlot(0);
    setView("tambah");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleCancelReRecord = useCallback(() => {
    setReRecordingSiswa(null);
    setNis("");
    setNama("");
    setJenisKelamin("Laki-laki");
    setSamples([]);
    setView("daftar");
  }, []);

  const confirmCancelReRecordAndLeave = useCallback(() => {
    setShowCancelReRecordModal(false);
    handleCancelReRecord();
    goBack("/portal-admin");
  }, [handleCancelReRecord, goBack]);

  const handleResetFaceConfirm = useCallback(
    async (thenReRecord = false) => {
      if (!resettingFaceSiswa) return;
      const target = resettingFaceSiswa;
      setResettingLoading(true);
      try {
        const res = await api.post(`/siswa/${target.id}/reset_face`);
        setNotification({
          type: "success",
          message:
            res.data?.message ||
            `Biometrik wajah ${target.nama} berhasil direset.${
              thenReRecord ? " Silakan ambil foto sampel wajah terbaru." : ""
            }`,
        });
        setResettingFaceSiswa(null);
        await fetchSiswa();

        if (thenReRecord) {
          handleStartReRecord({ ...target, terdaftar: false });
        }
      } catch (err: any) {
        setNotification({
          type: "error",
          message:
            err.response?.data?.message ||
            "Gagal mereset biometrik wajah siswa.",
        });
      } finally {
        setResettingLoading(false);
      }
    },
    [resettingFaceSiswa, fetchSiswa, handleStartReRecord],
  );

  const handleResetSignatureConfirm = useCallback(async () => {
    if (!resettingSignatureSiswa) return;
    setResettingLoading(true);
    try {
      const res = await api.post(
        `/siswa/${resettingSignatureSiswa.id}/reset_signature`,
      );
      setNotification({
        type: "success",
        message:
          res.data?.message ||
          `Tanda tangan digital ${resettingSignatureSiswa.nama} berhasil direset.`,
      });
      setResettingSignatureSiswa(null);
      void fetchSiswa();
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err.response?.data?.message ||
          "Gagal mereset tanda tangan digital siswa.",
      });
    } finally {
      setResettingLoading(false);
    }
  }, [resettingSignatureSiswa, fetchSiswa]);

  const handleReset2faConfirm = useCallback(async () => {
    if (!resetting2faSiswa) return;
    setResettingLoading(true);
    try {
      const res = await api.post(`/siswa/${resetting2faSiswa.id}/reset_2fa`);
      setNotification({
        type: "success",
        message:
          res.data?.message ||
          `Autentikasi 2FA ${resetting2faSiswa.nama} berhasil dinonaktifkan.`,
      });
      setResetting2faSiswa(null);
      void fetchSiswa();
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.response?.data?.message || "Gagal mereset 2FA siswa.",
      });
    } finally {
      setResettingLoading(false);
    }
  }, [resetting2faSiswa, fetchSiswa]);

  // Perhitungan Data & Filter
  const { totalAktif, totalAlumni, totalKelasXIIAktif } = useMemo(
    () => computeRegistrasiStats(siswaList),
    [siswaList],
  );

  const filteredSiswa = useMemo(
    () =>
      filterRegistrasiSiswa(siswaList, {
        deferredSearch,
        jurusanFilter,
        kelasFilter,
        statusFilter,
      }),
    [siswaList, deferredSearch, jurusanFilter, kelasFilter, statusFilter],
  );

  const uniqueKelas = useMemo(
    () =>
      Array.from(
        new Set([...daftarKelas, ...siswaList.map((s) => s.kelas)]),
      ).filter(Boolean) as string[],
    [daftarKelas, siswaList],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allFilteredIds = useMemo(
    () => filteredSiswa.map((s) => s.id),
    [filteredSiswa],
  );
  const isAllSelected =
    filteredSiswa.length > 0 &&
    allFilteredIds.every((id) => selectedSet.has(id));
  const isSomeSelected =
    filteredSiswa.some((s) => selectedSet.has(s.id)) && !isAllSelected;

  const toggleSelectAll = useCallback(() => {
    if (isAllSelected) {
      const filterSet = new Set<number | string>(allFilteredIds);
      setSelectedIds((prev) => prev.filter((id) => !filterSet.has(id)));
    } else {
      setSelectedIds((prev) =>
        Array.from(new Set([...prev, ...allFilteredIds])),
      );
    }
  }, [isAllSelected, allFilteredIds, setSelectedIds]);

  const toggleSelectSiswa = useCallback(
    (id: number | string) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) {
          next.delete(id);
        } else {
          next.add(id);
        }
        return Array.from(next);
      });
    },
    [setSelectedIds],
  );

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
  }, [setSelectedIds]);

  const handleImportSuccess = useCallback(() => {
    void fetchSiswa(true);
  }, [fetchSiswa]);

  const handleKenaikanSuccess = useCallback(
    (msg: string) => {
      void fetchSiswa(true);
      setNotification({ type: "success", message: msg });
    },
    [fetchSiswa],
  );

  const handleMedicalExemptionSuccess = useCallback(
    (msg: string) => {
      void fetchSiswa(true);
      setNotification({ type: "success", message: msg });
    },
    [fetchSiswa],
  );

  const handleKelasUpdated = useCallback(
    (msg?: string) => {
      void fetchSiswa(false);
      if (msg) setNotification({ type: "success", message: msg });
    },
    [fetchSiswa],
  );

  return {
    webcamRef,
    siswaList,
    loadingList,
    submitting,
    searchTerm,
    setSearchTerm,
    kelasFilter,
    setKelasFilter,
    statusFilter,
    setStatusFilter,
    view,
    setView,
    selectedIds,
    isAllSelected,
    isSomeSelected,
    toggleSelectAll,
    toggleSelectSiswa,
    clearSelection,
    nis,
    setNis,
    nama,
    setNama,
    kelas,
    setKelas,
    jenisKelamin,
    setJenisKelamin,
    samples,
    currentSlot,
    setCurrentSlot,
    takeSamplePhoto,
    removeSample,
    handleRegister,
    notification,
    setNotification,
    twinPrompt,
    setTwinPrompt,
    confirmTwinRegistration,
    editingSiswa,
    setEditingSiswa,
    deletingSiswa,
    setDeletingSiswa,
    reRecordingSiswa,
    showCancelReRecordModal,
    setShowCancelReRecordModal,
    handleCancelReRecord,
    confirmCancelReRecordAndLeave,
    resettingPasswordSiswa,
    setResettingPasswordSiswa,
    resettingFaceSiswa,
    setResettingFaceSiswa,
    resettingSignatureSiswa,
    setResettingSignatureSiswa,
    resetting2faSiswa,
    setResetting2faSiswa,
    resettingLoading,
    isImportModalOpen,
    setIsImportModalOpen,
    luluskanModalData,
    closeLuluskanModal,
    bulkDeleting,
    setBulkDeleting,
    actionLoading,
    isKenaikanModalOpen,
    setIsKenaikanModalOpen,
    isKelolaKelasOpen,
    setIsKelolaKelasOpen,
    medicalExemptionSiswa,
    setMedicalExemptionSiswa,
    kelasGroupsDropdown,
    totalAktif,
    totalAlumni,
    totalKelasXIIAktif,
    filteredSiswa,
    uniqueKelas,
    handleLuluskanTingkatXII,
    handleLuluskanSelected,
    handleLuluskanSingle,
    confirmLuluskanModal,
    handleAktifkanSingle,
    confirmBulkDelete,
    confirmDeleteSiswa,
    handleToggleKetuaKelas,
    handleUpdateSiswa,
    handleResetPasswordConfirm,
    handleStartReRecord,
    handleResetFaceConfirm,
    handleResetSignatureConfirm,
    handleReset2faConfirm,
    handleImportSuccess,
    handleKenaikanSuccess,
    handleMedicalExemptionSuccess,
    handleKelasUpdated,
  };
}
