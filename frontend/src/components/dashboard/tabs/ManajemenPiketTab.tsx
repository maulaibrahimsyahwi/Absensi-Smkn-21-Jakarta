import React, { useState, useEffect } from "react";
import api from "../../../services/api";
import { SkeletonTable } from "../../common/Skeleton";
import {
  UserPlus,
  KeyRound,
  Trash2,
  Edit,
  AlertCircle,
  Search,
  RotateCcw,
} from "lucide-react";
import { useRealtimeSubscription } from "../../../services/realtimeService";
import Sheet, { SheetHeader, SheetBody, SheetFooter } from "../../ui/Sheet";
import Button from "../../ui/Button";
import SortableTh from "../../ui/SortableTh";
import ToastNotification from "../../common/ToastNotification";
import CustomDropdown from "../../CustomDropdown";
import ConfirmSheet from "../../ui/ConfirmSheet";

export interface StafItem {
  id: number;
  nama: string;
  username: string;
  role: string;
  jenis_kelamin?: "Laki-laki" | "Perempuan" | string;
  has_signature?: boolean;
  active_device_id?: string | null;
  last_active_at?: string | null;
  created_at?: string;
  [key: string]: unknown;
}

export default function ManajemenPiketTab() {
  const [stafList, setStafList] = useState<StafItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Sorting State
  const [sortKey, setSortKey] = useState<string>("nama");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");

  // Modal State: Tambah Guru Piket
  const [showAddModal, setShowAddModal] = useState(false);
  const [addNama, setAddNama] = useState("");
  const [addUsername, setAddUsername] = useState("");
  const [addPassword, setAddPassword] = useState("");
  const [addRole, setAddRole] = useState("piket");
  const [addJenisKelamin, setAddJenisKelamin] = useState<
    "Laki-laki" | "Perempuan"
  >("Laki-laki");
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState("");

  // Modal State: Edit Guru Piket
  const [editingStaf, setEditingStaf] = useState<StafItem | null>(null);
  const [editNama, setEditNama] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editRole, setEditRole] = useState("piket");
  const [editJenisKelamin, setEditJenisKelamin] = useState<
    "Laki-laki" | "Perempuan"
  >("Laki-laki");
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState("");

  // Modal State: Reset Password
  const [resetStaf, setResetStaf] = useState<StafItem | null>(null);
  const [resetNewPass, setResetNewPass] = useState("");
  const [resetLoading, setResetLoading] = useState(false);

  // Modal State: Reset Tanda Tangan
  const [resetSignatureStaf, setResetSignatureStaf] = useState<StafItem | null>(
    null,
  );
  const [resetSigLoading, setResetSigLoading] = useState(false);

  // Modal State: Konfirmasi Hapus
  const [deletingStaf, setDeletingStaf] = useState<StafItem | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // State: Reset Kunci Perangkat Perpustakaan
  const [resetDeviceLoading, setResetDeviceLoading] = useState(false);
  const [resetDeviceStaf, setResetDeviceStaf] = useState<StafItem | null>(null);
  const [showResetPerpusAllConfirm, setShowResetPerpusAllConfirm] = useState(false);

  const handleResetPerpusDevice = async (userId?: number) => {
    setResetDeviceLoading(true);
    try {
      const res = await api.post(
        "/admin/perpus/reset-device",
        userId ? { user_id: userId } : {},
      );
      if (res.data && (res.data.success || res.data.status === "success")) {
        showNotification(
          "success",
          res.data.message || "Kunci perangkat perpustakaan berhasil direset.",
        );
        void fetchStafList();
      } else {
        showNotification(
          "error",
          res.data?.message || "Gagal mereset kunci perangkat.",
        );
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Gagal mereset kunci perangkat perpustakaan.";
      showNotification("error", msg);
    } finally {
      setResetDeviceLoading(false);
    }
  };

  const fetchStafList = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ success: boolean; data?: StafItem[] }>(
        "/staf",
      );
      if (res.data && res.data.success) {
        setStafList(res.data.data || []);
      }
    } catch (err) {
      console.error("Gagal mengambil data staf guru piket:", err);
      showNotification("error", "Gagal memuat daftar akun staf guru piket.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchStafList();
  }, []);

  // Sinkronisasi realtime otomatis saat data staf/piket diperbarui
  useRealtimeSubscription(["piket", "siswa"], () => {
    void fetchStafList();
  });

  const showNotification = (type: "success" | "error", message: string) => {
    setNotification({ type, message });
  };

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }
  };

  // Filter & Sort staf pencarian
  const filteredStaf = stafList.filter((s) => {
    const term = searchTerm.toLowerCase();
    return (
      s.nama.toLowerCase().includes(term) ||
      s.username.toLowerCase().includes(term)
    );
  });

  const sortedStaf = [...filteredStaf].sort((a, b) => {
    let aVal = (a as Record<string, unknown>)[sortKey] ?? "";
    let bVal = (b as Record<string, unknown>)[sortKey] ?? "";

    if (sortKey === "has_signature") {
      aVal = a.has_signature ? 1 : 0;
      bVal = b.has_signature ? 1 : 0;
    } else if (typeof aVal === "string") {
      aVal = aVal.toLowerCase();
      bVal = (bVal as string).toLowerCase();
    }

    if (aVal < bVal) return sortDirection === "asc" ? -1 : 1;
    if (aVal > bVal) return sortDirection === "asc" ? 1 : -1;
    return 0;
  });

  const totalGuruPiket = stafList.filter((s) => s.role === "piket").length;
  const guruDenganTtd = stafList.filter(
    (s) => s.role === "piket" && s.has_signature,
  ).length;

  // Handle Tambah Guru Piket
  const handleCreateStaf = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError("");

    const nipValue = addUsername.trim();
    const finalPassword = addPassword.trim() || nipValue;

    if (!addNama.trim()) {
      setAddError("Nama lengkap guru beserta gelar wajib diisi.");
      return;
    }
    if (!nipValue) {
      setAddError("NIP akun wajib diisi.");
      return;
    }
    if (finalPassword.length < 4) {
      setAddError(
        "Kata sandi awal minimal 4 karakter (NIP minimal 4 karakter).",
      );
      return;
    }

    setAddLoading(true);
    try {
      const res = await api.post<{ success: boolean; message?: string }>(
        "/staf",
        {
          nama: addNama.trim(),
          username: nipValue,
          password: finalPassword,
          role: addRole,
          jenis_kelamin: addJenisKelamin,
        },
      );
      if (res.data && res.data.success) {
        showNotification(
          "success",
          res.data.message || "Akun staf berhasil ditambahkan!",
        );
        setShowAddModal(false);
        setAddNama("");
        setAddUsername("");
        setAddPassword("");
        setAddRole("piket");
        setAddJenisKelamin("Laki-laki");
        void fetchStafList();
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Gagal menambahkan akun staf.";
      setAddError(msg);
    } finally {
      setAddLoading(false);
    }
  };

  // Handle Edit Guru Piket / Staf
  const handleOpenEdit = (staf: StafItem) => {
    setEditingStaf(staf);
    setEditNama(staf.nama);
    setEditUsername(staf.username);
    setEditPassword("");
    setEditRole(staf.role || "piket");
    setEditJenisKelamin(
      staf.jenis_kelamin === "Perempuan" ? "Perempuan" : "Laki-laki",
    );
    setEditError("");
  };

  const handleUpdateStaf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaf) return;
    setEditError("");

    setEditLoading(true);
    try {
      const payload: Record<string, string> = {
        nama: editNama.trim(),
        username: editUsername.trim(),
        role: editRole,
        jenis_kelamin: editJenisKelamin,
      };
      if (editPassword.trim()) {
        payload.password = editPassword.trim();
      }
      const res = await api.put<{ success: boolean; message?: string }>(
        `/staf/${editingStaf.id}`,
        payload,
      );
      if (res.data && res.data.success) {
        showNotification(
          "success",
          `Data akun ${editNama} berhasil diperbarui.`,
        );
        setEditingStaf(null);
        void fetchStafList();
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Gagal memperbarui data akun staf.";
      setEditError(msg);
    } finally {
      setEditLoading(false);
    }
  };

  // Handle Reset Kata Sandi
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetStaf) return;
    setResetLoading(true);
    try {
      const targetPass = resetNewPass.trim() || resetStaf.username;
      const res = await api.post<{ success: boolean; message?: string }>(
        `/staf/${resetStaf.id}/reset_password`,
        {
          new_password: targetPass,
        },
      );
      if (res.data && res.data.success) {
        showNotification(
          "success",
          `Kata sandi ${resetStaf.nama} berhasil direset ke: ${targetPass}`,
        );
        setResetStaf(null);
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Gagal mereset kata sandi.";
      showNotification("error", msg);
    } finally {
      setResetLoading(false);
    }
  };

  // Handle Reset Tanda Tangan
  const handleOpenResetSignature = (staf: StafItem) => {
    setResetSignatureStaf(staf);
  };

  const handleConfirmResetSignature = async () => {
    if (!resetSignatureStaf) return;
    setResetSigLoading(true);
    try {
      const res = await api.post<{ success: boolean; message?: string }>(
        `/staf/${resetSignatureStaf.id}/reset_signature`,
      );
      if (res.data && res.data.success) {
        showNotification(
          "success",
          `Tanda tangan digital ${resetSignatureStaf.nama} berhasil direset. Guru dapat menggambar kembali saat login.`,
        );
        setResetSignatureStaf(null);
        void fetchStafList();
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Gagal mereset tanda tangan.";
      showNotification("error", msg);
    } finally {
      setResetSigLoading(false);
    }
  };

  // Handle Hapus Akun Guru Piket
  const handleDeleteStaf = async () => {
    if (!deletingStaf) return;
    setDeleteLoading(true);
    try {
      const res = await api.delete<{ success: boolean; message?: string }>(
        `/staf/${deletingStaf.id}`,
      );
      if (res.data && res.data.success) {
        showNotification(
          "success",
          res.data.message || "Akun berhasil dihapus.",
        );

        // Broadcast penghapusan akun staf agar tab guru piket yang aktif langsung logout
        try {
          if (typeof BroadcastChannel !== "undefined") {
            const bc = new BroadcastChannel("smkn21_auth_channel");
            bc.postMessage({
              type: "USER_DELETED",
              role: "piket",
              id: deletingStaf.id,
            });
            bc.close();
          }
        } catch {
          // ignore
        }

        setDeletingStaf(null);
        void fetchStafList();
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Gagal menghapus akun.";
      showNotification("error", msg);
    } finally {
      setDeleteLoading(false);
    }
  };

  const ROLE_META: Record<string, { label: string; dot: string }> = {
    admin: { label: "Admin", dot: "bg-violet-500" },
    perpus: { label: "Perpus", dot: "bg-amber-500" },
    piket: { label: "Guru Piket", dot: "bg-emerald-500" },
  };
  const roleMeta = (role: string) => ROLE_META[role] ?? ROLE_META.piket;

  const inputCls =
    "w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden disabled:bg-slate-50 disabled:text-slate-500 transition-all";
  const labelCls = "mb-1.5 block text-xs font-bold text-slate-700";
  const errorCls =
    "flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700";
  const rowBtn =
    "inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 cursor-pointer";
  const iconBtn =
    "grid h-9 w-9 place-items-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer";

  const renderRole = (staf: StafItem) => {
    const meta = roleMeta(staf.role);
    return (
      <span className="inline-flex flex-col items-start gap-1">
        <span className="inline-flex items-center gap-1.5 text-sm text-slate-700">
          <span
            aria-hidden
            className={`h-1.5 w-1.5 rounded-full ${meta.dot}`}
          />
          {meta.label}
        </span>
        {staf.role === "perpus" && (
          <span
            className="text-xs text-slate-500"
            title={
              staf.active_device_id
                ? `Terkunci pada Device ID: ${staf.active_device_id}`
                : undefined
            }
          >
            {staf.active_device_id ? "Terkunci di perangkat" : "Siap terhubung"}
          </span>
        )}
      </span>
    );
  };

  const renderSignature = (staf: StafItem, isPrimaryAdmin: boolean) =>
    staf.has_signature ? (
      <span className="inline-flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm text-slate-700">
          <span
            aria-hidden
            className="h-1.5 w-1.5 rounded-full bg-emerald-500"
          />
          Tersedia
        </span>
        {!isPrimaryAdmin && (
          <button
            type="button"
            onClick={() => handleOpenResetSignature(staf)}
            title="Reset tanda tangan agar guru dapat menandatangani ulang"
            className="text-xs text-slate-400 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-rose-600 hover:decoration-rose-300 cursor-pointer"
          >
            Reset
          </button>
        )}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 text-sm text-slate-700">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Belum dibuat
      </span>
    );

  const confirmResetDevice = (staf: StafItem) => {
    setResetDeviceStaf(staf);
  };

  return (
    <div className="space-y-5">
      {/* Toast Notifikasi Melayang */}
      <ToastNotification
        notification={notification}
        onClose={() => setNotification(null)}
      />

      {/* Judul, aksi, ringkasan */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Manajemen akun guru piket
            </h3>
            <p className="text-sm text-slate-500">SMKN 21 Jakarta</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowResetPerpusAllConfirm(true)}
              disabled={resetDeviceLoading}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw
                className={`h-4 w-4 text-slate-500 ${resetDeviceLoading ? "animate-spin" : ""}`}
              />
              Reset perangkat perpus
            </button>
            <button
              type="button"
              onClick={() => {
                setAddNama("");
                setAddUsername("");
                setAddPassword("");
                setAddError("");
                setShowAddModal(true);
              }}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-2xs transition-colors hover:bg-blue-700 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              Tambah guru piket
            </button>
          </div>
        </div>

        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-xs">
          {[
            {
              l: "Total piket",
              v: `${totalGuruPiket} akun`,
              dot: "bg-slate-400",
            },
            {
              l: "TTD aktif",
              v: `${guruDenganTtd} guru`,
              dot: "bg-emerald-500",
            },
            {
              l: "Belum TTD",
              v: `${totalGuruPiket - guruDenganTtd} guru`,
              dot: "bg-amber-500",
            },
          ].map((m) => (
            <div key={m.l} className="min-w-0 bg-white p-3 sm:p-4">
              <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                <span
                  aria-hidden
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${m.dot}`}
                />
                <span className="truncate">{m.l}</span>
              </dt>
              <dd className="mt-1 truncate text-lg font-semibold tabular-nums text-slate-900 sm:text-xl">
                {m.v}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Pencarian */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Cari nama guru atau username/NIP…"
          className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden transition-all"
        />
      </div>

      {/* Daftar akun */}
      <div className="min-h-[380px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <SkeletonTable rows={4} cols={6} className="min-h-[380px]" />
        ) : filteredStaf.length === 0 ? (
          <div className="flex min-h-[380px] flex-col items-center justify-center p-4 text-center">
            <p className="text-sm font-medium text-slate-700">
              Tidak ada akun guru piket
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {searchTerm
                ? "Tidak ada akun yang sesuai dengan pencarian."
                : "Belum ada akun guru piket yang ditambahkan."}
            </p>
          </div>
        ) : (
          <>
            {/* 1. Daftar (< lg) */}
            <ul className="divide-y divide-slate-100 lg:hidden">
              {sortedStaf.map((staf) => {
                const isPrimaryAdmin =
                  staf.username === "admin" || staf.role === "admin";
                return (
                  <li key={staf.id} className="space-y-3 px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                            isPrimaryAdmin
                              ? "bg-blue-600 text-white"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {staf.nama.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {staf.nama}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            NIP {staf.username} ·{" "}
                            {staf.jenis_kelamin === "Perempuan" ? "P" : "L"}
                          </p>
                        </div>
                      </div>
                      {renderRole(staf)}
                    </div>

                    <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 text-xs">
                      <dt className="text-slate-500">Tanda tangan</dt>
                      <dd className="justify-self-end">
                        {renderSignature(staf, isPrimaryAdmin)}
                      </dd>
                      <dt className="text-slate-500">Terdaftar</dt>
                      <dd className="text-right text-slate-700">
                        {staf.created_at || "Bawaan"}
                      </dd>
                    </dl>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(staf)}
                        className={rowBtn}
                      >
                        <Edit className="h-3.5 w-3.5" />
                        Edit
                      </button>

                      {staf.role === "perpus" && (
                        <button
                          type="button"
                          onClick={() => confirmResetDevice(staf)}
                          className={rowBtn}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reset device
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setResetStaf(staf);
                          setResetNewPass(staf.username);
                        }}
                        className={rowBtn}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Reset sandi
                      </button>

                      {!isPrimaryAdmin && (
                        <button
                          type="button"
                          onClick={() => setDeletingStaf(staf)}
                          className={`${rowBtn} text-rose-600 hover:bg-rose-50`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* 2. Tabel (>= lg) */}
            <div className="hidden w-full min-w-0 max-w-full overflow-x-auto lg:block">
              <table className="w-full min-w-[680px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <SortableTh
                      label="Nama Lengkap & Gelar"
                      field="nama"
                      sortKey={sortKey}
                      sortDir={sortDirection}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="Username / NIP"
                      field="username"
                      sortKey={sortKey}
                      sortDir={sortDirection}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="Peran"
                      field="role"
                      sortKey={sortKey}
                      sortDir={sortDirection}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="Tanda Tangan Digital"
                      field="has_signature"
                      sortKey={sortKey}
                      sortDir={sortDirection}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="Terdaftar Sejak"
                      field="created_at"
                      sortKey={sortKey}
                      sortDir={sortDirection}
                      onSort={handleSort}
                    />
                    <th className="px-4 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {sortedStaf.map((staf) => {
                    const isPrimaryAdmin =
                      staf.username === "admin" || staf.role === "admin";
                    return (
                      <tr
                        key={staf.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div
                              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                                isPrimaryAdmin
                                  ? "bg-blue-600 text-white"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {staf.nama.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900">
                                {staf.nama}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {staf.jenis_kelamin === "Perempuan"
                                  ? "Perempuan"
                                  : "Laki-laki"}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {staf.username}
                        </td>

                        <td className="px-4 py-3">{renderRole(staf)}</td>

                        <td className="px-4 py-3">
                          {renderSignature(staf, isPrimaryAdmin)}
                        </td>

                        <td className="px-4 py-3 text-xs text-slate-500">
                          {staf.created_at || "Bawaan Sistem"}
                        </td>

                        <td className="px-4 py-3 text-center">
                          <div className="inline-flex items-center gap-0.5">
                            {staf.role === "perpus" && (
                              <button
                                type="button"
                                onClick={() => confirmResetDevice(staf)}
                                title="Reset Kunci Perangkat Kiosk Perpustakaan"
                                aria-label={`Reset perangkat ${staf.nama}`}
                                className={iconBtn}
                              >
                                <RotateCcw className="h-4 w-4" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleOpenEdit(staf)}
                              title="Edit nama / username"
                              aria-label={`Edit ${staf.nama}`}
                              className={iconBtn}
                            >
                              <Edit className="h-4 w-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setResetStaf(staf);
                                setResetNewPass(staf.username);
                              }}
                              title="Reset Kata Sandi Akun"
                              aria-label={`Reset kata sandi ${staf.nama}`}
                              className={iconBtn}
                            >
                              <KeyRound className="h-4 w-4" />
                            </button>

                            {!isPrimaryAdmin && (
                              <button
                                type="button"
                                onClick={() => setDeletingStaf(staf)}
                                title="Hapus Akun Guru Piket"
                                aria-label={`Hapus ${staf.nama}`}
                                className={`${iconBtn} text-slate-400 hover:bg-rose-50 hover:text-rose-600`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* ================= TAMBAH GURU PIKET ================= */}
      <Sheet
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        labelledBy="add-guru-piket-title"
        size="md"
      >
        <SheetHeader
          id="add-guru-piket-title"
          title="Tambah Guru Piket Baru"
          subtitle="Pendaftaran akun resmi SMKN 21 Jakarta"
          onClose={() => setShowAddModal(false)}
        />
        <form
          onSubmit={handleCreateStaf}
          className="flex min-h-0 flex-1 flex-col"
        >
          <SheetBody>
            <div className="space-y-4 pt-1">
              {addError && (
                <div className={errorCls}>
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{addError}</span>
                </div>
              )}

              <div>
                <label htmlFor="staf-add-nama" className={labelCls}>
                  Nama lengkap beserta gelar{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  id="staf-add-nama"
                  type="text"
                  value={addNama}
                  onChange={(e) => setAddNama(e.target.value)}
                  placeholder="Contoh: Drs. H. Mulyadi, M.Pd"
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label htmlFor="staf-add-nip" className={labelCls}>
                  NIP guru (Nomor Induk Pegawai){" "}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  id="staf-add-nip"
                  type="text"
                  value={addUsername}
                  onChange={(e) => {
                    setAddUsername(e.target.value);
                    if (!addPassword) setAddPassword(e.target.value);
                  }}
                  placeholder="Contoh: 197805122005011002"
                  className={`${inputCls} font-mono`}
                  required
                />
              </div>

              <div>
                <label htmlFor="staf-add-password" className={labelCls}>
                  Kata sandi awal
                </label>
                <input
                  id="staf-add-password"
                  type="text"
                  value={addPassword}
                  onChange={(e) => setAddPassword(e.target.value)}
                  placeholder={
                    addUsername
                      ? `Otomatis sama: ${addUsername}`
                      : "Otomatis sama dengan NIP"
                  }
                  className={`${inputCls} font-mono`}
                />
                <p className="mt-1 text-xs text-slate-500">
                  Jika dikosongkan, kata sandi awal otomatis sama dengan NIP.
                </p>
              </div>

              <div>
                <p className={labelCls}>
                  Jenis kelamin <span className="text-rose-500">*</span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(["Laki-laki", "Perempuan"] as const).map((jk) => (
                    <button
                      key={jk}
                      type="button"
                      onClick={() => setAddJenisKelamin(jk)}
                      className={`min-h-10 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        addJenisKelamin === jk
                          ? "bg-[#2563EB] text-white shadow-[0_6px_14px_rgba(37,99,235,0.22)]"
                          : "bg-[#EEF5FF] text-[#172554]/80 hover:bg-[#DCEAFE] hover:text-[#2563EB]"
                      }`}
                    >
                      {jk}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className={labelCls}>Peran / wewenang akses</p>
                <CustomDropdown
                  value={addRole}
                  onChange={(val) => setAddRole(String(val))}
                  options={[
                    {
                      value: "piket",
                      label: "Guru Piket (Presensi & Izin Masuk/Keluar)",
                    },
                    {
                      value: "perpus",
                      label: "Petugas Perpustakaan (Kiosk Scan Wajah Perpus)",
                    },
                    {
                      value: "admin",
                      label: "Administrator (Akses Penuh Sistem)",
                    },
                  ]}
                />
              </div>
            </div>
          </SheetBody>
          <SheetFooter>
            <Button variant="outline" onClick={() => setShowAddModal(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={addLoading}>
              Daftarkan
            </Button>
          </SheetFooter>
        </form>
      </Sheet>

      {/* ================= EDIT GURU PIKET ================= */}
      <Sheet
        isOpen={Boolean(editingStaf)}
        onClose={() => setEditingStaf(null)}
        labelledBy="edit-guru-piket-title"
        size="md"
      >
        <SheetHeader
          id="edit-guru-piket-title"
          title="Edit Akun Guru Piket"
          subtitle={editingStaf?.nama}
          onClose={() => setEditingStaf(null)}
        />
        <form
          onSubmit={handleUpdateStaf}
          className="flex min-h-0 flex-1 flex-col"
        >
          <SheetBody>
            <div className="space-y-4 pt-1">
              {editError && (
                <div className={errorCls}>
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div>
                <label htmlFor="staf-edit-nama" className={labelCls}>
                  Nama lengkap beserta gelar
                </label>
                <input
                  id="staf-edit-nama"
                  type="text"
                  value={editNama}
                  onChange={(e) => setEditNama(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label htmlFor="staf-edit-username" className={labelCls}>
                  Username / NIP akun
                </label>
                <input
                  id="staf-edit-username"
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className={`${inputCls} font-mono`}
                  required
                />
              </div>

              <div>
                <label htmlFor="staf-edit-password" className={labelCls}>
                  Kata sandi baru (kosongkan jika tidak diubah)
                </label>
                <input
                  id="staf-edit-password"
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Kosongkan jika tetap"
                  className={inputCls}
                />
              </div>

              <div>
                <p className={labelCls}>Jenis kelamin</p>
                <div className="grid grid-cols-2 gap-2">
                  {(["Laki-laki", "Perempuan"] as const).map((jk) => (
                    <button
                      key={jk}
                      type="button"
                      onClick={() => setEditJenisKelamin(jk)}
                      className={`min-h-10 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        editJenisKelamin === jk
                          ? "bg-[#2563EB] text-white shadow-[0_6px_14px_rgba(37,99,235,0.22)]"
                          : "bg-[#EEF5FF] text-[#172554]/80 hover:bg-[#DCEAFE] hover:text-[#2563EB]"
                      }`}
                    >
                      {jk}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className={labelCls}>Peran / wewenang akses</p>
                <CustomDropdown
                  value={editRole}
                  onChange={(val) => setEditRole(String(val))}
                  disabled={editingStaf?.username === "admin"}
                  options={[
                    {
                      value: "piket",
                      label: "Guru Piket (Presensi & Izin Masuk/Keluar)",
                    },
                    {
                      value: "perpus",
                      label: "Petugas Perpustakaan (Kiosk Scan Wajah Perpus)",
                    },
                    {
                      value: "admin",
                      label: "Administrator (Akses Penuh Sistem)",
                    },
                  ]}
                />
                {editingStaf?.username === "admin" && (
                  <p className="mt-1 text-xs text-slate-500">
                    Peran administrator utama tidak dapat diubah.
                  </p>
                )}
              </div>
            </div>
          </SheetBody>
          <SheetFooter>
            <Button variant="outline" onClick={() => setEditingStaf(null)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={editLoading}>
              Simpan Perubahan
            </Button>
          </SheetFooter>
        </form>
      </Sheet>

      {/* ================= RESET KATA SANDI ================= */}
      <Sheet
        isOpen={Boolean(resetStaf)}
        onClose={() => setResetStaf(null)}
        labelledBy="reset-password-title"
        size="sm"
      >
        <SheetHeader
          id="reset-password-title"
          title="Reset Kata Sandi Akun"
          subtitle={resetStaf?.nama}
          onClose={() => setResetStaf(null)}
        />
        <form
          onSubmit={handleResetPassword}
          className="flex min-h-0 flex-1 flex-col"
        >
          <SheetBody>
            <div className="space-y-4 pt-1">
              <p className="text-sm leading-relaxed text-slate-600">
                Atur ulang kata sandi akun ini agar guru dapat login kembali
                jika lupa kata sandinya.
              </p>

              <div>
                <label htmlFor="staf-reset-new-pass" className={labelCls}>
                  Kata sandi baru
                </label>
                <input
                  id="staf-reset-new-pass"
                  type="text"
                  value={resetNewPass}
                  onChange={(e) => setResetNewPass(e.target.value)}
                  placeholder="Masukkan kata sandi baru"
                  className={`${inputCls} font-mono`}
                  required
                />
              </div>
            </div>
          </SheetBody>
          <SheetFooter>
            <Button variant="outline" onClick={() => setResetStaf(null)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={resetLoading}>
              Reset Kata Sandi
            </Button>
          </SheetFooter>
        </form>
      </Sheet>

      {/* ================= RESET TANDA TANGAN ================= */}
      <Sheet
        isOpen={Boolean(resetSignatureStaf)}
        onClose={() => setResetSignatureStaf(null)}
        labelledBy="reset-signature-title"
        size="sm"
      >
        {resetSignatureStaf && (
          <>
            <SheetHeader
              id="reset-signature-title"
              title="Reset Tanda Tangan Digital?"
              subtitle={resetSignatureStaf.nama}
              onClose={() => setResetSignatureStaf(null)}
            />
            <SheetBody>
              <p className="pt-1 text-sm leading-relaxed text-slate-600">
                Tanda tangan digital untuk{" "}
                <strong className="font-medium text-slate-900">
                  {resetSignatureStaf.nama}
                </strong>{" "}
                (NIP {resetSignatureStaf.username}) akan dihapus dari sistem.
                Guru dapat menggambar tanda tangan baru saat login berikutnya.
              </p>
            </SheetBody>
            <SheetFooter>
              <Button
                variant="outline"
                disabled={resetSigLoading}
                onClick={() => setResetSignatureStaf(null)}
              >
                Batal
              </Button>
              <Button
                variant="primary"
                loading={resetSigLoading}
                onClick={handleConfirmResetSignature}
              >
                Ya, Reset TTD
              </Button>
            </SheetFooter>
          </>
        )}
      </Sheet>

      {/* ================= HAPUS AKUN ================= */}
      <Sheet
        isOpen={Boolean(deletingStaf)}
        onClose={() => setDeletingStaf(null)}
        labelledBy="delete-staf-title"
        size="sm"
      >
        {deletingStaf && (
          <>
            <SheetHeader
              id="delete-staf-title"
              title="Hapus Akun Guru Piket?"
              subtitle={deletingStaf.nama}
              onClose={() => setDeletingStaf(null)}
            />
            <SheetBody>
              <div className="space-y-3 pt-1">
                <p className="text-sm leading-relaxed text-slate-600">
                  Apakah Anda yakin ingin menghapus akun{" "}
                  <strong className="font-medium text-slate-900">
                    {deletingStaf.nama}
                  </strong>{" "}
                  (NIP{" "}
                  <span className="font-mono">{deletingStaf.username}</span>)?
                  Seluruh riwayat operasional piket tetap tercatat, namun guru
                  ini tidak akan dapat login kembali.
                </p>
                <p className="flex items-center gap-2 text-xs text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  Tindakan ini permanen dan tidak dapat dibatalkan.
                </p>
              </div>
            </SheetBody>
            <SheetFooter>
              <Button
                variant="outline"
                disabled={deleteLoading}
                onClick={() => setDeletingStaf(null)}
              >
                Batal
              </Button>
              <Button
                variant="danger"
                loading={deleteLoading}
                onClick={handleDeleteStaf}
              >
                Ya, Hapus Akun
              </Button>
            </SheetFooter>
          </>
        )}
      </Sheet>

      {/* ================= RESET KUNCI PERANGKAT PERPUS (SPESIFIK) ================= */}
      <ConfirmSheet
        isOpen={Boolean(resetDeviceStaf)}
        onClose={() => setResetDeviceStaf(null)}
        onConfirm={async () => {
          if (!resetDeviceStaf) return;
          await handleResetPerpusDevice(resetDeviceStaf.id);
          setResetDeviceStaf(null);
        }}
        loading={resetDeviceLoading}
        title="Reset Kunci Perangkat?"
        subtitle={resetDeviceStaf?.nama}
        confirmLabel="Ya, Reset Kunci"
        danger={false}
      >
        <div className="space-y-2">
          <p>
            Reset kunci perangkat untuk akun perpustakaan{" "}
            <strong className="font-semibold text-slate-900">
              {resetDeviceStaf?.nama}
            </strong>
            ?
          </p>
          <p className="text-xs text-slate-500">
            Komputer perpustakaan yang menggunakan akun ini akan dapat login ulang
            melalui browser atau perangkat baru.
          </p>
        </div>
      </ConfirmSheet>

      {/* ================= RESET KUNCI PERANGKAT PERPUS (SEMUA) ================= */}
      <ConfirmSheet
        isOpen={showResetPerpusAllConfirm}
        onClose={() => setShowResetPerpusAllConfirm(false)}
        onConfirm={async () => {
          await handleResetPerpusDevice();
          setShowResetPerpusAllConfirm(false);
        }}
        loading={resetDeviceLoading}
        title="Reset Kunci Perangkat Perpustakaan?"
        confirmLabel="Ya, Reset Kunci"
        danger={false}
      >
        <div className="space-y-2">
          <p>
            Apakah Anda yakin ingin mereset kunci perangkat perpustakaan?
          </p>
          <p className="text-xs text-slate-500">
            Komputer perpustakaan akan dapat login ulang dengan perangkat atau browser baru.
          </p>
        </div>
      </ConfirmSheet>
    </div>
  );
}
