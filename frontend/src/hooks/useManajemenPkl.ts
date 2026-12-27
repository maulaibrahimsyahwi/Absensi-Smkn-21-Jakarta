import { useCallback, useEffect, useMemo, useState } from "react";
import type { ToastNotificationProps } from "../components/common/ToastNotification";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";
import realtimeService, {
  useRealtimeSubscription,
} from "../services/realtimeService";
import type { Siswa } from "../types/auth";
import {
  DEFAULT_JURUSAN_OPTIONS,
  addDaysToDateStr,
  getTodayWibString,
  type ActiveTab,
  type BelumAbsenItem,
  type FilteredDirektoriItem,
  type LogbookPklItem,
  type LogbookSummary,
  type PenempatanFormState,
  type PenempatanPklItem,
  type PklDeleteTarget,
  type TempatFormState,
  type TempatPklItem,
} from "../components/pkl/manajemenPklTypes";

export function useManajemenPkl() {
  const { isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>("logbook");
  const [notification, setNotification] =
    useState<ToastNotificationProps["notification"]>(null);

  // Shared master data
  const [tempatList, setTempatList] = useState<TempatPklItem[]>([]);
  const [penempatanList, setPenempatanList] = useState<PenempatanPklItem[]>([]);
  const [siswaXiiList, setSiswaXiiList] = useState<Siswa[]>([]);
  const [loadingMaster, setLoadingMaster] = useState<boolean>(true);

  // Tab 1: Logbook Harian state
  const [tanggalFilter, setTanggalFilter] = useState<string>(getTodayWibString);
  const [showAllDates, setShowAllDates] = useState<boolean>(false);
  const [logbookKelasFilter, setLogbookKelasFilter] = useState<string>("ALL");
  const [logbookTempatFilter, setLogbookTempatFilter] = useState<string>("ALL");
  const [logbookSearch, setLogbookSearch] = useState<string>("");
  const [logbookList, setLogbookList] = useState<LogbookPklItem[]>([]);
  const [belumAbsenList, setBelumAbsenList] = useState<BelumAbsenItem[]>([]);
  const [logbookSummary, setLogbookSummary] = useState<LogbookSummary>({
    total_aktif_pkl: 0,
    sudah_isi: 0,
    belum_isi: 0,
    tepat_waktu: 0,
    terlambat: 0,
  });
  const [loadingLogbook, setLoadingLogbook] = useState<boolean>(true);
  const [showBelumList, setShowBelumList] = useState<boolean>(false);

  // Tab 2: Penempatan state
  const [penempatanStatusFilter, setPenempatanStatusFilter] =
    useState<string>("Aktif");
  const [penempatanSearch, setPenempatanSearch] = useState<string>("");
  const [selectedPenempatanIds, setSelectedPenempatanIds] = useState<number[]>(
    [],
  );
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isBulkFinishConfirmOpen, setIsBulkFinishConfirmOpen] = useState(false);
  const [isBulkExtendModalOpen, setIsBulkExtendModalOpen] = useState(false);
  const [bulkExtendDate, setBulkExtendDate] = useState<string>(() =>
    addDaysToDateStr(getTodayWibString(), 30),
  );
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [pendaftaranPklDibuka, setPendaftaranPklDibuka] = useState(false);
  const [togglingPendaftaran, setTogglingPendaftaran] = useState(false);

  // Tab 3: Direktori DUDI state
  const [dirSearch, setDirSearch] = useState<string>("");
  const [dirJurusanFilter, setDirJurusanFilter] = useState<string>("ALL");
  const [dirTahunFilter, setDirTahunFilter] = useState<string>("ALL");
  const [expandedTempatIds, setExpandedTempatIds] = useState<number[]>([]);

  // Modal: Catatan Pembimbing (Admin & Piket)
  const [catatanTarget, setCatatanTarget] = useState<LogbookPklItem | null>(
    null,
  );
  const [catatanDraft, setCatatanDraft] = useState<string>("");
  const [savingCatatan, setSavingCatatan] = useState<boolean>(false);

  // Modal: Lightbox Foto Kegiatan
  const [lightboxLog, setLightboxLog] = useState<LogbookPklItem | null>(null);

  // Modal: Tambah / Edit Mitra DUDI (Admin only)
  const [isTempatModalOpen, setIsTempatModalOpen] = useState<boolean>(false);
  const [editingTempat, setEditingTempat] = useState<TempatPklItem | null>(
    null,
  );
  const [tempatForm, setTempatForm] = useState<TempatFormState>({
    nama_perusahaan: "",
    bidang_usaha: "",
    jurusan_terkait: "",
    alamat: "",
    kota: "",
    kontak_pic: "",
    catatan: "",
    is_active: true,
  });
  const [savingTempat, setSavingTempat] = useState<boolean>(false);

  // Modal: Tambah (Batch) / Edit Penempatan Kelas XII (Admin only)
  const [isPenempatanModalOpen, setIsPenempatanModalOpen] =
    useState<boolean>(false);
  const [editingPenempatan, setEditingPenempatan] =
    useState<PenempatanPklItem | null>(null);
  const [penempatanForm, setPenempatanForm] = useState<PenempatanFormState>({
    tempat_pkl_id: "",
    tahun_ajaran: "2026/2027",
    tanggal_mulai: getTodayWibString(),
    tanggal_selesai: addDaysToDateStr(getTodayWibString(), 90),
    pembimbing_sekolah: "",
    pembimbing_dudi: "",
    status: "Aktif",
    catatan: "",
  });
  const [selectedSiswaIds, setSelectedSiswaIds] = useState<number[]>([]);
  const [pickerSearch, setPickerSearch] = useState<string>("");
  const [pickerKelas, setPickerKelas] = useState<string>("ALL");
  const [savingPenempatan, setSavingPenempatan] = useState<boolean>(false);

  // Modal: Confirm Delete
  const [deleteTarget, setDeleteTarget] = useState<PklDeleteTarget | null>(
    null,
  );
  const [deleting, setDeleting] = useState<boolean>(false);

  // Fetch Master Tempat PKL, Penempatan, & Active Class XII Students
  const fetchMasterData = useCallback(async () => {
    setLoadingMaster(true);
    try {
      const reqs: Promise<any>[] = [
        api.get("/pkl/tempat"),
        api.get("/pkl/penempatan"),
        api.get("/pkl/settings"),
      ];
      if (isAdmin) {
        reqs.push(api.get("/siswa?status=Aktif"));
      }
      const results = await Promise.allSettled(reqs);

      if (results[0].status === "fulfilled" && results[0].value.data?.success) {
        setTempatList(results[0].value.data.data || []);
      }
      if (results[1].status === "fulfilled" && results[1].value.data?.success) {
        setPenempatanList(results[1].value.data.data || []);
      }
      if (results[2].status === "fulfilled" && results[2].value.data?.success) {
        setPendaftaranPklDibuka(
          Boolean(results[2].value.data.pendaftaran_pkl_dibuka),
        );
      }
      if (
        isAdmin &&
        results[3] &&
        results[3].status === "fulfilled" &&
        Array.isArray(results[3].value.data)
      ) {
        const xiiOnly = (results[3].value.data as Siswa[]).filter((s) =>
          String(s.kelas || "")
            .trim()
            .toUpperCase()
            .startsWith("XII"),
        );
        setSiswaXiiList(xiiOnly);
      }
    } catch (err) {
      console.error("Gagal memuat master data PKL:", err);
    } finally {
      setLoadingMaster(false);
    }
  }, [isAdmin]);

  // Fetch Daily Logbooks
  const fetchLogbooks = useCallback(async () => {
    setLoadingLogbook(true);
    try {
      const params: Record<string, string> = {
        tanggal: showAllDates ? "ALL" : tanggalFilter,
      };
      if (logbookKelasFilter !== "ALL") params.kelas = logbookKelasFilter;
      if (logbookTempatFilter !== "ALL")
        params.tempat_pkl_id = logbookTempatFilter;
      if (logbookSearch.trim()) params.search = logbookSearch.trim();

      const res = await api.get("/pkl/logbook", { params });
      if (res.data?.success) {
        setLogbookList(res.data.data || []);
        setBelumAbsenList(res.data.belum_absen || []);
        if (res.data.summary) {
          setLogbookSummary(res.data.summary);
        }
      }
    } catch (err) {
      console.error("Gagal memuat logbook PKL:", err);
    } finally {
      setLoadingLogbook(false);
    }
  }, [
    tanggalFilter,
    showAllDates,
    logbookKelasFilter,
    logbookTempatFilter,
    logbookSearch,
  ]);

  useEffect(() => {
    fetchMasterData();
  }, [fetchMasterData]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLogbooks();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchLogbooks]);

  useRealtimeSubscription(["pkl", "presensi", "siswa"], () => {
    fetchMasterData();
    fetchLogbooks();
  });

  // Dynamic dropdown options
  const kelasXiiOptions = useMemo(() => {
    const set = new Set<string>();
    penempatanList.forEach((p) => p.kelas && set.add(p.kelas));
    logbookList.forEach((l) => l.kelas && set.add(l.kelas));
    siswaXiiList.forEach((s) => s.kelas && set.add(s.kelas));
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, "id", { numeric: true }),
    );
  }, [penempatanList, logbookList, siswaXiiList]);

  const jurusanOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_JURUSAN_OPTIONS);
    tempatList.forEach((t) => {
      (t.jurusan_terkait || "")
        .split(/[,;/]+/)
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean)
        .forEach((j) => set.add(j));
    });
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, "id", { numeric: true }),
    );
  }, [tempatList]);

  const tahunAjaranOptions = useMemo(() => {
    const set = new Set<string>();
    tempatList.forEach((t) =>
      (t.tahun_ajaran_list || []).forEach((ta) => ta && set.add(ta)),
    );
    penempatanList.forEach((p) => p.tahun_ajaran && set.add(p.tahun_ajaran));
    return Array.from(set).sort((a, b) =>
      b.localeCompare(a, "id", { numeric: true }),
    );
  }, [tempatList, penempatanList]);

  // Map of student ID -> active company name (for picker hints)
  const activePlacementBySiswa = useMemo(() => {
    const map = new Map<number, string>();
    penempatanList.forEach((p) => {
      if (p.status === "Aktif") {
        map.set(p.siswa_id, p.nama_perusahaan);
      }
    });
    return map;
  }, [penempatanList]);

  // Filtered Penempatan (Tab 2)
  const filteredPenempatan = useMemo(() => {
    const q = penempatanSearch.trim().toLowerCase();
    return penempatanList.filter((p) => {
      if (
        penempatanStatusFilter !== "ALL" &&
        p.status !== penempatanStatusFilter
      ) {
        return false;
      }
      if (!q) return true;
      const hay =
        `${p.nama_siswa} ${p.nis} ${p.kelas} ${p.nama_perusahaan} ${p.kota_perusahaan} ${p.pembimbing_sekolah}`.toLowerCase();
      return hay.includes(q);
    });
  }, [penempatanList, penempatanStatusFilter, penempatanSearch]);

  // Filtered Direktori DUDI (Tab 3)
  const filteredDirektori = useMemo<FilteredDirektoriItem[]>(() => {
    const q = dirSearch.trim().toLowerCase();
    return tempatList
      .map((t) => {
        const filteredRiwayat =
          dirTahunFilter === "ALL"
            ? t.riwayat_siswa
            : t.riwayat_siswa.filter((r) => r.tahun_ajaran === dirTahunFilter);
        return {
          ...t,
          filteredRiwayat,
        };
      })
      .filter((t) => {
        if (dirJurusanFilter !== "ALL") {
          const jt = (t.jurusan_terkait || "").toUpperCase();
          const hasMatchingStudent = t.riwayat_siswa.some((r) =>
            (r.kelas || "").toUpperCase().includes(dirJurusanFilter),
          );
          if (!jt.includes(dirJurusanFilter) && !hasMatchingStudent) {
            return false;
          }
        }
        if (dirTahunFilter !== "ALL" && t.filteredRiwayat.length === 0) {
          return false;
        }
        if (!q) return true;
        const hay =
          `${t.nama_perusahaan} ${t.bidang_usaha} ${t.jurusan_terkait} ${t.alamat} ${t.kota} ${t.kontak_pic} ${t.riwayat_siswa
            .map((r) => `${r.nama_siswa} ${r.nis}`)
            .join(" ")}`.toLowerCase();
        return hay.includes(q);
      });
  }, [tempatList, dirSearch, dirJurusanFilter, dirTahunFilter]);

  // Filtered Student Picker inside Placement Modal
  const filteredPickerSiswa = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return siswaXiiList.filter((s) => {
      if (pickerKelas !== "ALL" && s.kelas !== pickerKelas) return false;
      if (!q) return true;
      return `${s.nama} ${s.nis} ${s.kelas}`.toLowerCase().includes(q);
    });
  }, [siswaXiiList, pickerSearch, pickerKelas]);

  // Handlers
  const openCatatanModal = (lg: LogbookPklItem) => {
    setCatatanTarget(lg);
    setCatatanDraft(lg.catatan_pembimbing || "");
  };

  const handleSaveCatatan = async () => {
    if (!catatanTarget) return;
    setSavingCatatan(true);
    try {
      const res = await api.patch(`/pkl/logbook/${catatanTarget.id}/catatan`, {
        catatan_pembimbing: catatanDraft.trim(),
      });
      if (res.data?.success) {
        setNotification({
          type: "success",
          message: res.data.message || "Catatan pembimbing berhasil disimpan.",
        });
        setCatatanTarget(null);
        fetchLogbooks();
      } else {
        setNotification({
          type: "error",
          message: res.data?.message || "Gagal menyimpan catatan pembimbing.",
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err.response?.data?.message || "Gagal menyimpan catatan pembimbing.",
      });
    } finally {
      setSavingCatatan(false);
    }
  };

  const openCreateTempat = () => {
    setEditingTempat(null);
    setTempatForm({
      nama_perusahaan: "",
      bidang_usaha: "",
      jurusan_terkait: "",
      alamat: "",
      kota: "Jakarta Utara",
      kontak_pic: "",
      catatan: "",
      is_active: true,
    });
    setIsTempatModalOpen(true);
  };

  const openEditTempat = (t: TempatPklItem) => {
    setEditingTempat(t);
    setTempatForm({
      nama_perusahaan: t.nama_perusahaan || "",
      bidang_usaha: t.bidang_usaha || "",
      jurusan_terkait: t.jurusan_terkait || "",
      alamat: t.alamat || "",
      kota: t.kota || "",
      kontak_pic: t.kontak_pic || "",
      catatan: t.catatan || "",
      is_active: t.is_active,
    });
    setIsTempatModalOpen(true);
  };

  const toggleJurusanChip = (code: string) => {
    const tokens = tempatForm.jurusan_terkait
      .split(/[,;/]+/)
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean);
    const exists = tokens.includes(code);
    const next = exists ? tokens.filter((x) => x !== code) : [...tokens, code];
    setTempatForm((prev) => ({ ...prev, jurusan_terkait: next.join(", ") }));
  };

  const handleSaveTempat = async () => {
    if (!tempatForm.nama_perusahaan.trim()) {
      setNotification({
        type: "error",
        message: "Nama perusahaan / instansi DUDI wajib diisi.",
      });
      return;
    }
    setSavingTempat(true);
    try {
      const res = editingTempat
        ? await api.put(`/pkl/tempat/${editingTempat.id}`, tempatForm)
        : await api.post("/pkl/tempat", tempatForm);
      if (res.data?.success) {
        setNotification({
          type: "success",
          message: res.data.message || "Data mitra DUDI berhasil disimpan.",
        });
        setIsTempatModalOpen(false);
        fetchMasterData();
      } else {
        setNotification({
          type: "error",
          message: res.data?.message || "Gagal menyimpan mitra DUDI.",
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.response?.data?.message || "Gagal menyimpan mitra DUDI.",
      });
    } finally {
      setSavingTempat(false);
    }
  };

  const openCreatePenempatan = (presetTempatId?: number) => {
    const today = getTodayWibString();
    const defaultActiveTempat =
      presetTempatId ??
      tempatList.find((t) => t.is_active)?.id ??
      tempatList[0]?.id;
    setEditingPenempatan(null);
    setPenempatanForm({
      tempat_pkl_id: defaultActiveTempat ? String(defaultActiveTempat) : "",
      tahun_ajaran: tahunAjaranOptions[0] || "2026/2027",
      tanggal_mulai: today,
      tanggal_selesai: addDaysToDateStr(today, 90),
      pembimbing_sekolah: "",
      pembimbing_dudi: "",
      status: "Aktif",
      catatan: "",
    });
    setSelectedSiswaIds([]);
    setPickerSearch("");
    setPickerKelas("ALL");
    setIsPenempatanModalOpen(true);
  };

  const openEditPenempatan = (p: PenempatanPklItem) => {
    setEditingPenempatan(p);
    setPenempatanForm({
      tempat_pkl_id: String(p.tempat_pkl_id),
      tahun_ajaran: p.tahun_ajaran || "2026/2027",
      tanggal_mulai: p.tanggal_mulai || getTodayWibString(),
      tanggal_selesai:
        p.tanggal_selesai || addDaysToDateStr(getTodayWibString(), 90),
      pembimbing_sekolah: p.pembimbing_sekolah || "",
      pembimbing_dudi: p.pembimbing_dudi || "",
      status: p.status || "Aktif",
      catatan: p.catatan || "",
    });
    setIsPenempatanModalOpen(true);
  };

  const handleSavePenempatan = async () => {
    if (!penempatanForm.tempat_pkl_id) {
      setNotification({
        type: "error",
        message: "Pilih tempat PKL / mitra DUDI terlebih dahulu.",
      });
      return;
    }
    if (!editingPenempatan && selectedSiswaIds.length === 0) {
      setNotification({
        type: "error",
        message: "Pilih minimal satu siswa Kelas XII untuk ditempatkan.",
      });
      return;
    }
    setSavingPenempatan(true);
    try {
      const res = editingPenempatan
        ? await api.put(`/pkl/penempatan/${editingPenempatan.id}`, {
            tempat_pkl_id: Number(penempatanForm.tempat_pkl_id),
            tanggal_mulai: penempatanForm.tanggal_mulai,
            tanggal_selesai: penempatanForm.tanggal_selesai,
            pembimbing_sekolah: penempatanForm.pembimbing_sekolah,
            pembimbing_dudi: penempatanForm.pembimbing_dudi,
            status: penempatanForm.status,
            catatan: penempatanForm.catatan,
          })
        : await api.post("/pkl/penempatan", {
            tempat_pkl_id: Number(penempatanForm.tempat_pkl_id),
            siswa_ids: selectedSiswaIds,
            tahun_ajaran: penempatanForm.tahun_ajaran,
            tanggal_mulai: penempatanForm.tanggal_mulai,
            tanggal_selesai: penempatanForm.tanggal_selesai,
            pembimbing_sekolah: penempatanForm.pembimbing_sekolah,
            pembimbing_dudi: penempatanForm.pembimbing_dudi,
            catatan: penempatanForm.catatan,
          });

      if (res.data?.success) {
        setNotification({
          type: "success",
          message: res.data.message || "Penempatan PKL berhasil disimpan.",
        });
        setIsPenempatanModalOpen(false);
        fetchMasterData();
        fetchLogbooks();
      } else {
        setNotification({
          type: "error",
          message: res.data?.message || "Gagal menyimpan penempatan PKL.",
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err.response?.data?.message || "Gagal menyimpan penempatan PKL.",
      });
    } finally {
      setSavingPenempatan(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const url =
        deleteTarget.kind === "tempat"
          ? `/pkl/tempat/${deleteTarget.id}`
          : `/pkl/penempatan/${deleteTarget.id}`;
      const res = await api.delete(url);
      if (res.data?.success) {
        setNotification({
          type: "success",
          message: res.data.message || "Data berhasil dihapus.",
        });
        setDeleteTarget(null);
        fetchMasterData();
        fetchLogbooks();
      } else {
        setNotification({
          type: "error",
          message: res.data?.message || "Gagal menghapus data.",
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.response?.data?.message || "Gagal menghapus data.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const toggleExpandTempat = (id: number) => {
    setExpandedTempatIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectSiswa = (id: number) => {
    setSelectedSiswaIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAllFilteredSiswa = () => {
    const visibleIds = filteredPickerSiswa.map((s) => s.id);
    const allSelected =
      visibleIds.length > 0 &&
      visibleIds.every((id) => selectedSiswaIds.includes(id));
    if (allSelected) {
      setSelectedSiswaIds((prev) =>
        prev.filter((id) => !visibleIds.includes(id)),
      );
    } else {
      setSelectedSiswaIds((prev) =>
        Array.from(new Set([...prev, ...visibleIds])),
      );
    }
  };

  const aktifPenempatanCount = useMemo(
    () => penempatanList.filter((p) => p.status === "Aktif").length,
    [penempatanList],
  );

  const pendingPenempatanList = useMemo(
    () => penempatanList.filter((p) => p.status === "Menunggu"),
    [penempatanList],
  );

  const allFilteredPenempatanSelected =
    filteredPenempatan.length > 0 &&
    filteredPenempatan.every((p) => selectedPenempatanIds.includes(p.id));

  const toggleSelectPenempatan = (id: number) => {
    setSelectedPenempatanIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAllPenempatan = () => {
    const visIds = filteredPenempatan.map((p) => p.id);
    if (allFilteredPenempatanSelected) {
      setSelectedPenempatanIds((prev) =>
        prev.filter((id) => !visIds.includes(id)),
      );
    } else {
      setSelectedPenempatanIds((prev) =>
        Array.from(new Set([...prev, ...visIds])),
      );
    }
  };

  const handleChangePenempatanStatusFilter = (status: string) => {
    setPenempatanStatusFilter(status);
    setSelectedPenempatanIds([]);
  };

  const handleTogglePendaftaranPkl = async () => {
    if (!isAdmin || togglingPendaftaran) return;
    const nextState = !pendaftaranPklDibuka;
    setTogglingPendaftaran(true);
    try {
      const res = await api.patch("/pkl/settings", {
        pendaftaran_pkl_dibuka: nextState,
      });
      if (res.data?.success) {
        setPendaftaranPklDibuka(Boolean(res.data.pendaftaran_pkl_dibuka));
        realtimeService.notifyLocalMutation("pkl");
        setNotification({
          type: "success",
          message:
            res.data.message ||
            (nextState
              ? "Pendaftaran mandiri PKL dibuka."
              : "Pendaftaran mandiri PKL ditutup."),
        });
      } else {
        setNotification({
          type: "error",
          message: res.data?.message || "Gagal mengubah status pendaftaran PKL.",
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err?.response?.data?.message ||
          "Gagal mengubah status pendaftaran PKL.",
      });
    } finally {
      setTogglingPendaftaran(false);
    }
  };

  const handleBulkUpdatePenempatan = async (
    action: "finish" | "extend",
    tanggalSelesai?: string,
  ) => {
    if (selectedPenempatanIds.length === 0 || bulkProcessing) return;
    setBulkProcessing(true);
    try {
      const res = await api.post("/pkl/penempatan/bulk-update", {
        ids: selectedPenempatanIds,
        action,
        tanggal_selesai: tanggalSelesai,
      });
      if (res.data?.success) {
        setNotification({
          type: "success",
          message: res.data.message || "Aksi massal penempatan PKL berhasil.",
        });
        setSelectedPenempatanIds([]);
        setIsBulkFinishConfirmOpen(false);
        setIsBulkExtendModalOpen(false);
        fetchMasterData();
        fetchLogbooks();
      } else {
        setNotification({
          type: "error",
          message: res.data?.message || "Gagal memperbarui penempatan PKL.",
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err?.response?.data?.message || "Gagal memperbarui penempatan PKL.",
      });
    } finally {
      setBulkProcessing(false);
    }
  };

  const selectedJurusanTokens = useMemo(
    () =>
      tempatForm.jurusan_terkait
        .split(/[,;/]+/)
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean),
    [tempatForm.jurusan_terkait],
  );

  return {
    isAdmin,
    activeTab,
    setActiveTab,
    notification,
    setNotification,
    tempatList,
    loadingMaster,
    tanggalFilter,
    setTanggalFilter,
    showAllDates,
    setShowAllDates,
    logbookKelasFilter,
    setLogbookKelasFilter,
    logbookTempatFilter,
    setLogbookTempatFilter,
    logbookSearch,
    setLogbookSearch,
    logbookList,
    belumAbsenList,
    logbookSummary,
    loadingLogbook,
    showBelumList,
    setShowBelumList,
    penempatanStatusFilter,
    handleChangePenempatanStatusFilter,
    penempatanSearch,
    setPenempatanSearch,
    selectedPenempatanIds,
    isImportModalOpen,
    setIsImportModalOpen,
    isBulkFinishConfirmOpen,
    setIsBulkFinishConfirmOpen,
    isBulkExtendModalOpen,
    setIsBulkExtendModalOpen,
    bulkExtendDate,
    setBulkExtendDate,
    bulkProcessing,
    pendaftaranPklDibuka,
    togglingPendaftaran,
    dirSearch,
    setDirSearch,
    dirJurusanFilter,
    setDirJurusanFilter,
    dirTahunFilter,
    setDirTahunFilter,
    expandedTempatIds,
    catatanTarget,
    setCatatanTarget,
    catatanDraft,
    setCatatanDraft,
    savingCatatan,
    lightboxLog,
    setLightboxLog,
    isTempatModalOpen,
    setIsTempatModalOpen,
    editingTempat,
    tempatForm,
    setTempatForm,
    savingTempat,
    isPenempatanModalOpen,
    setIsPenempatanModalOpen,
    editingPenempatan,
    penempatanForm,
    setPenempatanForm,
    selectedSiswaIds,
    pickerSearch,
    setPickerSearch,
    pickerKelas,
    setPickerKelas,
    savingPenempatan,
    deleteTarget,
    setDeleteTarget,
    deleting,
    kelasXiiOptions,
    jurusanOptions,
    tahunAjaranOptions,
    activePlacementBySiswa,
    filteredPenempatan,
    filteredDirektori,
    filteredPickerSiswa,
    aktifPenempatanCount,
    pendingPenempatanList,
    allFilteredPenempatanSelected,
    selectedJurusanTokens,
    fetchMasterData,
    fetchLogbooks,
    openCatatanModal,
    handleSaveCatatan,
    openCreateTempat,
    openEditTempat,
    toggleJurusanChip,
    handleSaveTempat,
    openCreatePenempatan,
    openEditPenempatan,
    handleSavePenempatan,
    handleConfirmDelete,
    toggleExpandTempat,
    toggleSelectSiswa,
    toggleSelectAllFilteredSiswa,
    toggleSelectPenempatan,
    toggleSelectAllPenempatan,
    handleTogglePendaftaranPkl,
    handleBulkUpdatePenempatan,
  };
}
