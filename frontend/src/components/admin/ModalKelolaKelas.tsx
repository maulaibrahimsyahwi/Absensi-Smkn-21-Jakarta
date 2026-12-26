import React, { useState, useMemo, useEffect } from "react";
import {
  Layers,
  Plus,
  Pencil,
  Trash2,
  Search,
  CheckCircle2,
  AlertCircle,
  Users,
  Check,
  X,
} from "lucide-react";
import api from "../../services/api";
import Sheet, { SheetHeader, SheetBody, SheetFooter } from "../ui/Sheet";
import ConfirmSheet from "../ui/ConfirmSheet";
import Button from "../ui/Button";
import SegmentedControl from "../ui/SegmentedControl";
import Field, { INPUT_CLASS } from "../ui/Field";
import CustomDropdown from "../CustomDropdown";
import {
  useKelasList,
  MasterKelasItem,
  invalidateKelasCache,
} from "../../hooks/useKelasList";

interface ModalKelolaKelasProps {
  isOpen: boolean;
  onClose: () => void;
  onUpdated?: (message?: string) => void;
  embedded?: boolean;
}

const TINGKAT_OPTIONS = ["X", "XI", "XII"] as const;

export default function ModalKelolaKelas({
  isOpen,
  onClose,
  onUpdated,
  embedded = false,
}: ModalKelolaKelasProps): React.JSX.Element | null {
  const { kelasList, jurusanOptions, loading, refreshKelas } = useKelasList();

  // Add mode
  const [addMode, setAddMode] = useState<"single" | "batch">("single");
  const [tingkat, setTingkat] = useState<"X" | "XI" | "XII">("X");
  const [jurusanKode, setJurusanKode] = useState<string>("PPLG");
  const [rombelNo, setRombelNo] = useState<string>("3");
  const [namaJurusan, setNamaJurusan] = useState<string>("");

  // Batch mode
  const [batchTingkat, setBatchTingkat] = useState<string[]>([
    "X",
    "XI",
    "XII",
  ]);
  const [batchJumlah, setBatchJumlah] = useState<number>(2);
  const [submittingAdd, setSubmittingAdd] = useState<boolean>(false);

  // Filter daftar kelas
  const [search, setSearch] = useState<string>("");
  const [filterTingkat, setFilterTingkat] = useState<string>("ALL");

  // Inline Edit
  const [editingItem, setEditingItem] = useState<MasterKelasItem | null>(null);
  const [editNama, setEditNama] = useState<string>("");
  const [editNamaJurusan, setEditNamaJurusan] = useState<string>("");
  const [editSyncSiswa, setEditSyncSiswa] = useState<boolean>(true);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  // Delete & Safe Reassignment
  const [deletingItem, setDeletingItem] = useState<MasterKelasItem | null>(
    null,
  );
  const [pindahKeKelas, setPindahKeKelas] = useState<string>("");
  const [deletingBusy, setDeletingBusy] = useState<boolean>(false);

  // Feedback banner inside modal
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFeedback(null);
      void refreshKelas();
    }
  }, [isOpen, refreshKelas]);

  const cleanJurusan = jurusanKode
    .toUpperCase()
    .replace(/[^A-Z0-9\-/]/g, "")
    .slice(0, 24);
  const cleanRombel = rombelNo
    .toUpperCase()
    .replace(/[^A-Z0-9\-]/g, "")
    .slice(0, 10);

  const previewSingleName = cleanJurusan
    ? `${tingkat} ${cleanJurusan}${cleanRombel ? ` ${cleanRombel}` : ""}`
    : "";

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return kelasList.filter((k) => {
      if (filterTingkat !== "ALL" && k.tingkat !== filterTingkat) return false;
      if (!q) return true;
      return `${k.nama} ${k.jurusan} ${k.nama_jurusan}`
        .toLowerCase()
        .includes(q);
    });
  }, [kelasList, search, filterTingkat]);

  const groupedList = useMemo(() => {
    const map = new Map<
      string,
      { kode: string; nama: string; items: MasterKelasItem[] }
    >();
    filteredList.forEach((k) => {
      const key = k.jurusan || "LAINNYA";
      if (!map.has(key)) {
        const meta = jurusanOptions.find((j) => j.kode === key);
        map.set(key, {
          kode: key,
          nama: k.nama_jurusan || meta?.nama || key,
          items: [],
        });
      }
      map.get(key)!.items.push(k);
    });
    return Array.from(map.values());
  }, [filteredList, jurusanOptions]);

  const availableTargetClasses = useMemo(() => {
    if (!deletingItem) return [];
    return kelasList.filter((k) => k.id !== deletingItem.id);
  }, [kelasList, deletingItem]);

  const handleAddKelas = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!cleanJurusan || cleanJurusan.length < 2) {
      setFeedback({
        type: "error",
        text: "Kode jurusan minimal 2 karakter (contoh: PPLG, AKL, MPLB, BR, DKV).",
      });
      return;
    }

    setSubmittingAdd(true);
    try {
      const payload =
        addMode === "single"
          ? {
              tingkat,
              jurusan: cleanJurusan,
              rombel: cleanRombel,
              nama_jurusan: namaJurusan.trim(),
            }
          : {
              tingkat_list: batchTingkat,
              jurusan: cleanJurusan,
              nama_jurusan: namaJurusan.trim(),
              jumlah_rombel: batchJumlah,
            };

      const res = await api.post("/kelas", payload);
      if (res.data?.success) {
        const msg = res.data.message || "Kelas baru berhasil ditambahkan.";
        setFeedback({ type: "success", text: msg });
        if (addMode === "single" && /^\d+$/.test(cleanRombel)) {
          setRombelNo(String(Number(cleanRombel) + 1));
        }
        invalidateKelasCache();
        onUpdated?.(msg);
      } else {
        setFeedback({
          type: "error",
          text: res.data?.message || "Gagal menambahkan kelas.",
        });
      }
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Gagal menambahkan kelas.",
      });
    } finally {
      setSubmittingAdd(false);
    }
  };

  const startEdit = (item: MasterKelasItem) => {
    setEditingItem(item);
    setEditNama(item.nama);
    setEditNamaJurusan(item.nama_jurusan || "");
    setEditSyncSiswa(true);
    setFeedback(null);
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    setSavingEdit(true);
    setFeedback(null);
    try {
      const res = await api.put(`/kelas/${editingItem.id}`, {
        nama: editNama.trim().toUpperCase(),
        nama_jurusan: editNamaJurusan.trim(),
        sinkronkan_siswa: editSyncSiswa,
      });
      if (res.data?.success) {
        const msg = res.data.message || "Nama kelas berhasil diperbarui.";
        setFeedback({ type: "success", text: msg });
        setEditingItem(null);
        invalidateKelasCache();
        onUpdated?.(msg);
      } else {
        setFeedback({
          type: "error",
          text: res.data?.message || "Gagal mengubah kelas.",
        });
      }
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Gagal mengubah kelas.",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const openDeleteConfirm = (item: MasterKelasItem) => {
    setDeletingItem(item);
    const sameJurAlt = kelasList.find(
      (k) =>
        k.id !== item.id &&
        k.tingkat === item.tingkat &&
        k.jurusan === item.jurusan,
    );
    const anyAlt = kelasList.find((k) => k.id !== item.id);
    setPindahKeKelas(sameJurAlt?.nama || anyAlt?.nama || "");
    setFeedback(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    const needsMove = deletingItem.jumlah_siswa_aktif > 0;
    if (needsMove && !pindahKeKelas) {
      setFeedback({
        type: "error",
        text: "Pilih kelas tujuan pemindahan siswa aktif terlebih dahulu.",
      });
      return;
    }

    setDeletingBusy(true);
    try {
      const res = await api.delete(`/kelas/${deletingItem.id}`, {
        data: needsMove ? { pindah_ke_kelas: pindahKeKelas } : {},
      });
      if (res.data?.success) {
        const msg =
          res.data.message || `Kelas ${deletingItem.nama} berhasil dihapus.`;
        setFeedback({ type: "success", text: msg });
        setDeletingItem(null);
        invalidateKelasCache();
        onUpdated?.(msg);
      } else {
        setFeedback({
          type: "error",
          text: res.data?.message || "Gagal menghapus kelas.",
        });
      }
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Gagal menghapus kelas.",
      });
    } finally {
      setDeletingBusy(false);
    }
  };

  const toggleBatchTingkat = (tk: string) => {
    setBatchTingkat((prev) =>
      prev.includes(tk)
        ? prev.length > 1
          ? prev.filter((x) => x !== tk)
          : prev
        : [...prev, tk],
    );
  };

  if (!isOpen) return null;

  const mainContent = (
    <>
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs sm:text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span className="flex-1">{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-60 hover:opacity-100 cursor-pointer"
            aria-label="Tutup pesan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Form Tambah Kelas / Rombel Baru */}
      <form
        onSubmit={handleAddKelas}
        className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-slate-900">
              Tambah Kelas / Jurusan Baru
            </h4>
            <p className="text-[11px] text-slate-500">
              Kelas yang ditambahkan langsung muncul di semua dropdown aplikasi.
            </p>
          </div>
          <div className="w-full sm:w-auto">
            <SegmentedControl
              ariaLabel="Mode tambah kelas"
              value={addMode}
              onChange={(v) => setAddMode(v as "single" | "batch")}
              options={[
                { value: "single", label: "1 Kelas" },
                { value: "batch", label: "Banyak Rombel" },
              ]}
            />
          </div>
        </div>

        {/* Quick Jurusan Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {jurusanOptions.map((j) => (
            <button
              key={j.kode}
              type="button"
              onClick={() => {
                setJurusanKode(j.kode);
                setNamaJurusan(j.nama);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                cleanJurusan === j.kode
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {j.kode}
            </button>
          ))}
        </div>

        {addMode === "single" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-3">
              <Field label="Tingkat" required>
                <CustomDropdown
                  value={tingkat}
                  onChange={(v) => setTingkat(v as "X" | "XI" | "XII")}
                  options={TINGKAT_OPTIONS.map((tk) => ({
                    value: tk,
                    label: `Kelas ${tk}`,
                  }))}
                  className="w-full"
                  size="md"
                />
              </Field>
            </div>
            <div className="sm:col-span-4">
              <Field label="Kode Jurusan" required>
                <input
                  type="text"
                  value={jurusanKode}
                  onChange={(e) => setJurusanKode(e.target.value.toUpperCase())}
                  placeholder="PPLG / DKV / TJKT"
                  className={`${INPUT_CLASS} uppercase font-mono`}
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Rombel">
                <input
                  type="text"
                  value={rombelNo}
                  onChange={(e) => setRombelNo(e.target.value.toUpperCase())}
                  placeholder="1, 2, 3"
                  className={`${INPUT_CLASS} uppercase font-mono`}
                />
              </Field>
            </div>
            <div className="sm:col-span-3 flex items-end">
              <Button
                type="submit"
                variant="primary"
                loading={submittingAdd}
                icon={<Plus className="h-4 w-4" />}
                className="w-full"
              >
                Tambah
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <Field label="Kode Jurusan" required>
                  <input
                    type="text"
                    value={jurusanKode}
                    onChange={(e) =>
                      setJurusanKode(e.target.value.toUpperCase())
                    }
                    placeholder="Contoh: DKV / AKL"
                    className={`${INPUT_CLASS} uppercase font-mono`}
                  />
                </Field>
              </div>
              <div className="sm:col-span-5">
                <Field label="Nama Panjang Jurusan (Opsional)">
                  <input
                    type="text"
                    value={namaJurusan}
                    onChange={(e) => setNamaJurusan(e.target.value)}
                    placeholder="Desain Komunikasi Visual"
                    className={INPUT_CLASS}
                  />
                </Field>
              </div>
              <div className="sm:col-span-3">
                <Field label="Rombel / Tingkat">
                  <CustomDropdown
                    value={batchJumlah}
                    onChange={(v) => setBatchJumlah(Number(v))}
                    options={[1, 2, 3, 4, 5, 6].map((n) => ({
                      value: n,
                      label: `${n} rombel`,
                    }))}
                    className="w-full"
                    size="md"
                  />
                </Field>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600">
                  Tingkat:
                </span>
                {TINGKAT_OPTIONS.map((tk) => {
                  const on = batchTingkat.includes(tk);
                  return (
                    <button
                      key={tk}
                      type="button"
                      onClick={() => toggleBatchTingkat(tk)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        on
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {on && <Check className="w-3 h-3" />}
                      {tk}
                    </button>
                  );
                })}
              </div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={submittingAdd}
                icon={<Plus className="h-3.5 w-3.5" />}
              >
                Buat {batchTingkat.length * batchJumlah} Kelas
              </Button>
            </div>
          </div>
        )}

        {addMode === "single" && previewSingleName && (
          <p className="text-[11px] text-slate-500">
            Pratinjau nama kelas{" "}
            <strong className="font-mono text-slate-900">
              {previewSingleName}
            </strong>
          </p>
        )}
      </form>

      {/* Filter & Daftar Kelas */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kelas atau jurusan..."
              className={`${INPUT_CLASS} min-h-10 pl-9 text-xs`}
            />
          </div>
          <div className="flex items-center gap-1.5">
            {["ALL", "X", "XI", "XII"].map((tk) => (
              <button
                key={tk}
                type="button"
                onClick={() => setFilterTingkat(tk)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  filterTingkat === tk
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tk === "ALL" ? `Semua (${kelasList.length})` : tk}
              </button>
            ))}
          </div>
        </div>

        {loading && kelasList.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500">
            Memuat daftar kelas...
          </p>
        ) : groupedList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
            Tidak ada kelas yang cocok dengan filter pencarian.
          </div>
        ) : (
          <div className="space-y-3.5">
            {groupedList.map((group) => (
              <section
                key={group.kode}
                className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-extrabold shrink-0">
                      {group.kode}
                    </span>
                    <h5 className="text-xs font-bold text-slate-800 truncate">
                      {group.nama}
                    </h5>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">
                    {group.items.length} kelas
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {group.items.map((item) => {
                    const isEditing = editingItem?.id === item.id;
                    if (isEditing) {
                      return (
                        <div
                          key={item.id}
                          className="p-3.5 bg-blue-50/40 space-y-2.5"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={editNama}
                              onChange={(e) =>
                                setEditNama(e.target.value.toUpperCase())
                              }
                              placeholder="Nama kelas (mis: X PPLG 1)"
                              className={`${INPUT_CLASS} min-h-10 font-mono uppercase text-xs`}
                            />
                            <input
                              type="text"
                              value={editNamaJurusan}
                              onChange={(e) =>
                                setEditNamaJurusan(e.target.value)
                              }
                              placeholder="Nama jurusan (opsional)"
                              className={`${INPUT_CLASS} min-h-10 text-xs`}
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editSyncSiswa}
                                onChange={(e) =>
                                  setEditSyncSiswa(e.target.checked)
                                }
                                className="w-4 h-4 accent-blue-600 rounded"
                              />
                              <span>
                                Ikut perbarui kelas siswa di dalamnya (
                                {item.jumlah_siswa_total} siswa)
                              </span>
                            </label>
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setEditingItem(null)}
                                disabled={savingEdit}
                              >
                                Batal
                              </Button>
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={handleSaveEdit}
                                loading={savingEdit}
                              >
                                Simpan
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={item.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs sm:text-sm font-bold text-slate-900">
                            {item.nama}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold tabular-nums ${
                              item.jumlah_siswa_aktif > 0
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            <Users className="w-3 h-3" />
                            {item.jumlah_siswa_aktif} aktif
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-blue-600 transition-colors cursor-pointer"
                            title={`Ubah nama kelas ${item.nama}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteConfirm(item)}
                            className="p-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                            title={`Hapus kelas ${item.nama}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  );

  return (
    <>
      {embedded ? (
        <section
          aria-label="Kelola Daftar Kelas dan Jurusan"
          className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-5 animate-in fade-in duration-200"
        >
          {mainContent}
        </section>
      ) : (
        <Sheet
          isOpen={isOpen}
          onClose={onClose}
          size="lg"
          tall
          labelledBy="kelola-kelas-title"
        >
          <SheetHeader
            id="kelola-kelas-title"
            title="Kelola Daftar Kelas & Jurusan"
            subtitle="Tambah rombel/jurusan baru, ubah nama kelas, atau hapus kelas yang sudah tidak digunakan."
            icon={
              <span className="grid h-10 w-10 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
                <Layers className="h-5 w-5" />
              </span>
            }
            onClose={onClose}
          />

          <SheetBody className="space-y-5">{mainContent}</SheetBody>

          <SheetFooter>
            <Button
              variant="primary"
              onClick={onClose}
              className="col-span-2 sm:w-auto"
            >
              Selesai
            </Button>
          </SheetFooter>
        </Sheet>
      )}

      {/* Konfirmasi Hapus Kelas (Dengan Pemindahan Siswa Otomatis jika Berisi Siswa Aktif) */}
      <ConfirmSheet
        isOpen={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
        loading={deletingBusy}
        title={`Hapus Kelas ${deletingItem?.nama ?? ""}?`}
        subtitle={
          deletingItem && deletingItem.jumlah_siswa_aktif > 0
            ? `Masih terdapat ${deletingItem.jumlah_siswa_aktif} siswa aktif di kelas ini.`
            : "Kelas kosong akan langsung dihapus dari seluruh daftar pilihan."
        }
        confirmLabel={
          deletingItem && deletingItem.jumlah_siswa_aktif > 0
            ? "Pindahkan Siswa & Hapus"
            : "Ya, Hapus Kelas"
        }
        danger
      >
        {deletingItem && deletingItem.jumlah_siswa_aktif > 0 ? (
          <div className="space-y-3">
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Kelas <strong>{deletingItem.nama}</strong> saat ini masih memiliki{" "}
              <strong>{deletingItem.jumlah_siswa_aktif} siswa aktif</strong>.
              Pilih kelas tujuan agar seluruh siswa aktif dipindahkan otomatis
              sebelum kelas ini dihapus
            </p>
            {availableTargetClasses.length === 0 ? (
              <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                Tidak ada kelas lain yang tersedia sebagai tujuan pemindahan.
                Tambahkan kelas baru terlebih dahulu.
              </p>
            ) : (
              <Field label="Pindahkan siswa aktif ke kelas" required>
                <CustomDropdown
                  value={pindahKeKelas}
                  onChange={(v) => setPindahKeKelas(String(v))}
                  placeholder="Pilih Kelas Tujuan..."
                  options={availableTargetClasses.map((k) => ({
                    value: k.nama,
                    label: k.nama,
                    sublabel: `${k.jumlah_siswa_aktif} siswa aktif`,
                  }))}
                  className="w-full"
                  size="md"
                />
              </Field>
            )}
          </div>
        ) : (
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Kelas <strong>{deletingItem?.nama}</strong> akan dihapus permanen
            dari daftar kelas SMKN 21 Jakarta. Riwayat presensi lama (jika ada)
            tetap aman tersimpan di arsip.
          </p>
        )}
      </ConfirmSheet>
    </>
  );
}
