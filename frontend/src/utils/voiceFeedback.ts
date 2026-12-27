/**
 * Voice Feedback Synthesizer Bahasa Indonesia di Gerbang SMKN 21 Jakarta.
 * Menggunakan Web Speech API (speechSynthesis) dengan lokal 'id-ID'
 * serta pengembalian Promise agar durasi overlay hasil selalu selaras dengan ucapan.
 */

const VOICE_MUTE_KEY = "smkn21_voice_muted";

let activeSpeechId = 0;

export interface SpeakOptions {
  /** Kecepatan bicara SpeechSynthesis (default 1.15 agar ringkas dan selaras overlay) */
  rate?: number;
  /** Batas tunggu maksimal (ms) bila event onend browser tidak terpanggil */
  maxWaitMs?: number;
}

export function isVoiceMuted(): boolean {
  try {
    return localStorage.getItem(VOICE_MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

export function stopVoiceFeedback(): void {
  activeSpeechId += 1;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Abaikan error pembatalan SpeechSynthesis pada browser terbatas
  }
}

export function setVoiceMuted(muted: boolean): void {
  try {
    localStorage.setItem(VOICE_MUTE_KEY, muted ? "true" : "false");
  } catch {
    // Abaikan jika localStorage diblokir
  }
  if (muted) {
    stopVoiceFeedback();
  }
}

export function toggleVoiceMuted(): boolean {
  const current = isVoiceMuted();
  setVoiceMuted(!current);
  return !current;
}

/**
 * Mengucapkan teks dalam Bahasa Indonesia dan menyelesaikan Promise saat ucapan selesai
 * (atau lebih cepat jika dibatalkan / timeout pengaman tercapai).
 */
export function speakIndonesian(
  text: string,
  priority = false,
  options?: SpeakOptions,
): Promise<void> {
  if (isVoiceMuted()) return Promise.resolve();
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    let settled = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      resolve();
    };

    try {
      const rate = options?.rate ?? 1.15;
      const mySpeechId = ++activeSpeechId;

      if (priority) {
        window.speechSynthesis.cancel();
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "id-ID";
      utterance.rate = rate;
      utterance.pitch = 1.0;

      // Cari suara spesifik Bahasa Indonesia jika browser menyediakannya
      const voices = window.speechSynthesis.getVoices();
      const idVoice = voices.find(
        (v) => v.lang === "id-ID" || v.lang.startsWith("id"),
      );
      if (idVoice) {
        utterance.voice = idVoice;
      }

      utterance.onend = () => {
        if (activeSpeechId === mySpeechId || settled === false) {
          finish();
        }
      };
      utterance.onerror = () => {
        finish();
      };

      // Pengaman jika mesin TTS browser (khususnya Chrome/Android tertentu) tidak memicu onend
      const estimatedMs = Math.round((text.length * 75) / Math.max(rate, 0.8)) + 900;
      const capMs = options?.maxWaitMs ?? Math.max(1800, Math.min(5500, estimatedMs));
      fallbackTimer = setTimeout(finish, capMs);

      window.speechSynthesis.speak(utterance);
    } catch (err) {
      console.warn("SpeechSynthesis error:", err);
      finish();
    }
  });
}

/**
 * Konfirmasi Presensi Berhasil Tepat Waktu / Terlambat / Dispensasi Medis
 */
export function speakAttendanceSuccess(
  nama?: string | null,
  status = "Tepat Waktu",
  options?: SpeakOptions,
): Promise<void> {
  const cleanName = nama ? nama.split(" ")[0] : "Siswa";
  if (status.includes("Terlambat")) {
    return speakIndonesian(
      `Presensi terlambat. Selamat pagi, ${cleanName}.`,
      true,
      options,
    );
  }
  if (status.includes("Dispensasi Medis")) {
    return speakIndonesian(
      `Dispensasi medis diterima. Selamat pagi, ${cleanName}.`,
      true,
      options,
    );
  }
  return speakIndonesian(
    `Presensi berhasil. Selamat pagi, ${cleanName}.`,
    true,
    options,
  );
}

/**
 * Konfirmasi Siswa Sudah Tercatat Hadir Hari Ini (HTTP 409)
 */
export function speakAlreadyAttended(
  nama?: string | null,
  options?: SpeakOptions,
): Promise<void> {
  const cleanName = nama ? nama.split(" ")[0] : "Siswa";
  return speakIndonesian(
    `${cleanName} sudah tercatat hadir hari ini.`,
    true,
    options,
  );
}

/**
 * Peringatan Terdeteksi Proxy / 1 HP Bergantian
 */
export function speakProxyWarning(options?: SpeakOptions): Promise<void> {
  return speakIndonesian(
    "Peringatan, perangkat terdeteksi digunakan bergantian.",
    true,
    options,
  );
}

/**
 * Peringatan Wajah Tidak Cocok / Belum Dikenali
 */
export function speakMismatchWarning(
  isPersonalAccount = true,
  options?: SpeakOptions,
): Promise<void> {
  return speakIndonesian(
    isPersonalAccount
      ? "Wajah belum cocok dengan akun. Silakan coba lagi."
      : "Wajah belum dikenali. Hadapkan wajah ke kamera.",
    true,
    options,
  );
}

/**
 * Peringatan Lokasi Di Luar Area Sekolah
 */
export function speakOutsideSchoolWarning(
  options?: SpeakOptions,
): Promise<void> {
  return speakIndonesian(
    "Posisi Anda berada di luar area sekolah.",
    true,
    options,
  );
}

/**
 * Peringatan GPS / Fake GPS / Akses Lokasi Tidak Valid
 */
export function speakLocationWarning(options?: SpeakOptions): Promise<void> {
  return speakIndonesian(
    "Lokasi tidak valid. Gunakan GPS asli perangkat Anda.",
    true,
    options,
  );
}

/**
 * Peringatan Jam Perangkat Tidak Akurat (Anti-NTP)
 */
export function speakTimeTamperedWarning(
  options?: SpeakOptions,
): Promise<void> {
  return speakIndonesian(
    "Jam perangkat tidak akurat. Aktifkan waktu otomatis.",
    true,
    options,
  );
}
