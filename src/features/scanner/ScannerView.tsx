import React, { useEffect, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Download,
  FileText,
  ImagePlus,
  RefreshCw,
  ScanText,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type { ScanFilterMode, ScannedPage } from '../../types/academic';

interface ScannerViewProps {
  pages: ScannedPage[];
  onAddPage: (page: ScannedPage) => void;
  onUpdatePage: (id: string, patch: Partial<ScannedPage>) => void;
  onDeletePage: (id: string) => void;
}

function applyCanvasEnhancements(
  sourceDataUrl: string,
  filterMode: ScanFilterMode,
  brightness: number,
  contrast: number,
  cropInsetPercent: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const insetX = Math.round((img.width * cropInsetPercent) / 100);
      const insetY = Math.round((img.height * cropInsetPercent) / 100);
      const cropW = Math.max(40, img.width - insetX * 2);
      const cropH = Math.max(40, img.height - insetY * 2);

      const canvas = document.createElement('canvas');
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(cropW, cropH));
      canvas.width = Math.round(cropW * scale);
      canvas.height = Math.round(cropH * scale);

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }

      ctx.drawImage(img, insetX, insetY, cropW, cropH, 0, 0, canvas.width, canvas.height);

      if (filterMode !== 'original' || brightness !== 0 || contrast !== 0) {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;
        const effectiveContrast =
          filterMode === 'enhanced' ? contrast + 25 : filterMode === 'bw' ? contrast + 45 : contrast;
        const factor = (259 * (effectiveContrast + 255)) / (255 * (259 - effectiveContrast));

        for (let i = 0; i < data.length; i += 4) {
          let r = data[i] + brightness;
          let g = data[i + 1] + brightness;
          let b = data[i + 2] + brightness;

          r = factor * (r - 128) + 128;
          g = factor * (g - 128) + 128;
          b = factor * (b - 128) + 128;

          if (filterMode === 'grayscale' || filterMode === 'bw') {
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (filterMode === 'bw') {
              const bw = lum > 138 ? 255 : 22;
              r = g = b = bw;
            } else {
              r = g = b = lum;
            }
          }

          data[i] = Math.max(0, Math.min(255, r));
          data[i + 1] = Math.max(0, Math.min(255, g));
          data[i + 2] = Math.max(0, Math.min(255, b));
        }
        ctx.putImageData(imgData, 0, 0);
      }

      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => reject(new Error('Gagal memuat gambar scan'));
    img.src = sourceDataUrl;
  });
}

function createSampleLectureNoteDataUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1150;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Paper sheet with slight margin (simulates page boundary detection)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(55, 60, 790, 1030);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.strokeRect(55, 60, 790, 1030);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('Catatan Kuliah — Kecerdasan Buatan (TI501)', 95, 135);

  ctx.fillStyle = '#334155';
  ctx.font = '20px sans-serif';
  const lines = [
    'Topik: Perbandingan Algoritma Pencarian Heuristik',
    '',
    '1. Fungsi Evaluasi A*: f(n) = g(n) + h(n)',
    '   - g(n): biaya lintasan aktual dari titik awal ke simpul n',
    '   - h(n): estimasi biaya heuristik dari n menuju tujuan',
    '',
    '2. Syarat Optimalitas:',
    '   - Admissible: h(n) <= h*(n) untuk semua simpul',
    '   - Consistent: h(n) <= c(n, n\') + h(n\')',
    '',
    '3. Catatan Praktikum Universitas Budi Luhur:',
    '   Gunakan jarak Manhattan untuk grid 4-arah dan Euclidean',
    '   untuk pergerakan diagonal bebas.',
  ];
  lines.forEach((line, idx) => {
    ctx.fillText(line, 95, 200 + idx * 42);
  });

  return canvas.toDataURL('image/jpeg', 0.92);
}

export function ScannerView({
  pages,
  onAddPage,
  onUpdatePage,
  onDeletePage,
}: ScannerViewProps) {
  const [selectedId, setSelectedId] = useState<string>(() => pages[0]?.id ?? '');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [ocrLoadingId, setOcrLoadingId] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [useOriginalForOcr, setUseOriginalForOcr] = useState(false);
  const [ocrCopied, setOcrCopied] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const selectedPage = pages.find((p) => p.id === selectedId) ?? pages[0] ?? null;

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Peramban tidak mendukung akses kamera langsung. Gunakan unggah gambar dari galeri.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setCameraError('Izin kamera ditolak atau kamera tidak tersedia di perangkat ini.');
    }
  };

  const addNewPageFromDataUrl = async (dataUrl: string, titlePrefix: string) => {
    const id = `scan-${Date.now()}`;
    const processed = await applyCanvasEnhancements(dataUrl, 'enhanced', 5, 10, 4);
    const page: ScannedPage = {
      id,
      title: `${titlePrefix} #${pages.length + 1}`,
      originalDataUrl: dataUrl,
      processedDataUrl: processed,
      filterMode: 'enhanced',
      brightness: 5,
      contrast: 10,
      cropInsetPercent: 4,
      createdAt: new Date().toISOString(),
    };
    onAddPage(page);
    setSelectedId(id);
  };

  const captureCameraFrame = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const raw = canvas.toDataURL('image/jpeg', 0.92);
    stopCamera();
    await addNewPageFromDataUrl(raw, 'Scan Kamera');
  };

  const handleGalleryFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setCameraError('Silakan pilih berkas gambar (JPG, PNG, WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await addNewPageFromDataUrl(reader.result, 'Halaman Scan');
      }
    };
    reader.readAsDataURL(file);
  };

  const reprocessSelectedPage = async (
    patch: Partial<Pick<ScannedPage, 'filterMode' | 'brightness' | 'contrast' | 'cropInsetPercent'>>
  ) => {
    if (!selectedPage) return;
    const nextFilter = patch.filterMode ?? selectedPage.filterMode;
    const nextBrightness = patch.brightness ?? selectedPage.brightness;
    const nextContrast = patch.contrast ?? selectedPage.contrast;
    const nextCrop = patch.cropInsetPercent ?? selectedPage.cropInsetPercent;
    const processed = await applyCanvasEnhancements(
      selectedPage.originalDataUrl,
      nextFilter,
      nextBrightness,
      nextContrast,
      nextCrop
    );
    onUpdatePage(selectedPage.id, {
      ...patch,
      processedDataUrl: processed,
    });
  };

  const handleExportPdf = () => {
    if (pages.length === 0) return;
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    pages.forEach((p, idx) => {
      if (idx > 0) pdf.addPage();
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      pdf.addImage(p.processedDataUrl, 'JPEG', 10, 10, pageW - 20, pageH - 20, undefined, 'FAST');
    });
    pdf.save(`AcadeMate_Scan_${pages.length}hal.pdf`);
  };

  const handleRunOcr = async () => {
    if (!selectedPage || ocrLoadingId) return;
    setOcrError(null);
    setOcrLoadingId(selectedPage.id);
    try {
      const targetImage = useOriginalForOcr
        ? selectedPage.originalDataUrl
        : selectedPage.processedDataUrl;
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 26000);
      let res: Response;
      try {
        res = await fetch('/api/ai/ocr', {
          method: 'POST',
          credentials: 'include',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageDataUrl: targetImage }),
        });
      } finally {
        window.clearTimeout(timeoutId);
      }
      const rawText = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      } catch {
        data = {};
      }
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string'
            ? data.error
            : `Gagal menjalankan OCR (HTTP ${res.status}).`
        );
      }
      onUpdatePage(selectedPage.id, {
        ocrText: typeof data.text === 'string' ? data.text : '',
        ocrConfidenceNote:
          typeof data.confidenceNote === 'string' ? data.confidenceNote : undefined,
      });
    } catch (err: unknown) {
      const isTimeout = err instanceof DOMException && err.name === 'AbortError';
      setOcrError(
        isTimeout
          ? 'Permintaan OCR melebihi batas waktu. Silakan coba lagi.'
          : err instanceof Error
            ? err.message
            : 'OCR gagal diproses.'
      );
    } finally {
      setOcrLoadingId(null);
    }
  };

  const handleCopyOcrText = async () => {
    if (!selectedPage?.ocrText) return;
    try {
      await navigator.clipboard.writeText(selectedPage.ocrText);
      setOcrCopied(true);
      setTimeout(() => setOcrCopied(false), 2000);
    } catch {
      setOcrError('Gagal menyalin teks ke clipboard. Anda dapat menyalin manual dari editor di bawah.');
    }
  };

  const handleExportOcrText = (format: 'txt' | 'md') => {
    if (!selectedPage?.ocrText) return;
    const content =
      format === 'md'
        ? `# ${selectedPage.title}\n\n> ${selectedPage.ocrConfidenceNote ?? 'Hasil OCR AcadeMate (periksa kembali akurasi teks).'}\n\n${selectedPage.ocrText}\n`
        : selectedPage.ocrText;
    const blob = new Blob([content], {
      type: format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedPage.title.replace(/\s+/g, '_')}_ocr.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Camera-First Capture Controls */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Smart Document Scanner
            </h2>
            <p className="text-xs text-slate-500">
              Pindai catatan kuliah atau papan tulis multi-halaman, sesuaikan tepi dan kontras, lalu ekspor ke PDF atau jalankan OCR opsional.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] text-white text-xs sm:text-sm font-medium min-h-[44px]"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>Buka Kamera</span>
            </button>

            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleGalleryFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[#0F172A] text-xs sm:text-sm font-medium min-h-[44px]"
            >
              <ImagePlus className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
              <span>Pilih dari Galeri</span>
            </button>

            <button
              type="button"
              onClick={() => addNewPageFromDataUrl(createSampleLectureNoteDataUrl(), 'Contoh Catatan')}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 text-xs font-medium min-h-[44px]"
            >
              <FileText className="w-4 h-4" aria-hidden="true" />
              <span>Muat Halaman Contoh</span>
            </button>

            {pages.length > 0 && (
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-medium min-h-[44px]"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Export PDF ({pages.length} hal)</span>
              </button>
            )}
          </div>
        </div>

        {cameraError && (
          <p className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
            {cameraError}
          </p>
        )}

        {cameraOpen && (
          <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#0F172A] p-4 space-y-3">
            <div className="flex items-center justify-between text-white text-xs">
              <span>Arahkan kamera ke halaman dokumen</span>
              <button
                type="button"
                onClick={stopCamera}
                aria-label="Tutup kamera"
                className="p-1.5 rounded bg-white/10 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full max-h-96 rounded-lg bg-black object-contain mx-auto"
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={captureCameraFrame}
                className="px-6 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium min-h-[44px]"
              >
                Ambil Foto Halaman
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Multi-Page Workspace */}
      {pages.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-12 text-center space-y-2">
          <Camera className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            Belum ada halaman yang dipindai
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Buka kamera smartphone, pilih foto catatan dari galeri, atau klik "Muat Halaman Contoh" untuk mencoba koreksi batas halaman, ekspor PDF, dan OCR.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Page Queue */}
          <aside className="lg:col-span-3 bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              Halaman ({pages.length})
            </h3>
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
              {pages.map((p, idx) => (
                <div
                  key={p.id}
                  className={`rounded-lg border p-2 transition-colors ${
                    selectedPage?.id === p.id
                      ? 'border-[#2563EB] bg-[#2563EB]/5'
                      : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className="w-full text-left"
                  >
                    <img
                      src={p.processedDataUrl}
                      alt={p.title}
                      className="w-full h-28 object-cover rounded border border-[#E2E8F0] bg-slate-100"
                    />
                    <p className="mt-2 text-xs font-semibold text-[#0F172A] truncate">
                      Hal {idx + 1} · {p.title}
                    </p>
                  </button>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{p.ocrText ? 'Ada Teks OCR' : 'Gambar Scan'}</span>
                    <button
                      type="button"
                      onClick={() => onDeletePage(p.id)}
                      aria-label={`Hapus ${p.title}`}
                      className="p-1 text-slate-400 hover:text-[#EF4444]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </aside>

          {/* Active Page Preview + Enhancement + Separate Image vs Editable OCR */}
          {selectedPage && (
            <section className="lg:col-span-9 space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                    <h3 className="font-display text-sm sm:text-base font-semibold text-[#0F172A]">
                      Mode 1 · Hasil Scan Gambar (Koreksi Tepi & Peningkatan Kualitas)
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useOriginalForOcr}
                        onChange={(e) => setUseOriginalForOcr(e.target.checked)}
                        className="rounded border-slate-300 text-[#2563EB]"
                      />
                      <span>Gunakan gambar asli untuk OCR</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleRunOcr}
                      disabled={ocrLoadingId === selectedPage.id}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] disabled:opacity-50 text-white text-xs font-medium min-h-[40px]"
                    >
                      <ScanText className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {ocrLoadingId === selectedPage.id
                          ? 'Menjalankan OCR...'
                          : 'Jalankan OCR Opsional'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Filter & Crop Controls */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-3.5 rounded-lg bg-[#F8FAFC]">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Mode Kualitas
                    </label>
                    <select
                      aria-label="Mode kualitas scan"
                      value={selectedPage.filterMode}
                      onChange={(e) =>
                        reprocessSelectedPage({ filterMode: e.target.value as ScanFilterMode })
                      }
                      className="w-full rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="original">Asli</option>
                      <option value="enhanced">Kontras Dokumen</option>
                      <option value="grayscale">Grayscale</option>
                      <option value="bw">Hitam Putih Tajam</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="scan-crop" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Deteksi Tepi / Crop ({selectedPage.cropInsetPercent}%)
                    </label>
                    <input
                      id="scan-crop"
                      type="range"
                      min={0}
                      max={15}
                      value={selectedPage.cropInsetPercent}
                      onChange={(e) =>
                        reprocessSelectedPage({ cropInsetPercent: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label htmlFor="scan-bright" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Kecerahan ({selectedPage.brightness})
                    </label>
                    <input
                      id="scan-bright"
                      type="range"
                      min={-40}
                      max={40}
                      value={selectedPage.brightness}
                      onChange={(e) =>
                        reprocessSelectedPage({ brightness: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label htmlFor="scan-contrast" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Ketajaman Kontras ({selectedPage.contrast})
                    </label>
                    <input
                      id="scan-contrast"
                      type="range"
                      min={-30}
                      max={60}
                      value={selectedPage.contrast}
                      onChange={(e) =>
                        reprocessSelectedPage({ contrast: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-[#E2E8F0] bg-slate-100 p-3 flex justify-center">
                  <img
                    src={selectedPage.processedDataUrl}
                    alt={`Pratinjau hasil scan ${selectedPage.title}`}
                    className="max-h-[420px] object-contain rounded shadow-xs"
                  />
                </div>
              </div>

              {ocrError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <span>{ocrError}</span>
                  <button
                    type="button"
                    onClick={handleRunOcr}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-white border border-red-200 font-medium hover:bg-red-100 whitespace-nowrap self-start sm:self-auto"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Coba Lagi OCR</span>
                  </button>
                </div>
              )}

              {/* Explicitly Separated Editable OCR Result */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm sm:text-base font-semibold text-[#0F172A]">
                      Mode 2 · Dokumen Teks Hasil OCR (Dapat Diedit)
                    </h3>
                    <span className="text-xs text-slate-500">
                      Terpisah dari berkas gambar asli
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!selectedPage.ocrText}
                      onClick={handleCopyOcrText}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 disabled:opacity-45 text-xs font-medium text-[#0F172A] min-h-[36px]"
                    >
                      {ocrCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#14B8A6]" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Teks</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={!selectedPage.ocrText}
                      onClick={() => handleExportOcrText('txt')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 disabled:opacity-45 text-xs font-medium text-[#0F172A] min-h-[36px]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export .TXT</span>
                    </button>
                    <button
                      type="button"
                      disabled={!selectedPage.ocrText}
                      onClick={() => handleExportOcrText('md')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 disabled:opacity-45 text-xs font-medium text-[#0F172A] min-h-[36px]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export .MD</span>
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <p>
                    {selectedPage.ocrConfidenceNote ??
                      'Perhatian: Teks hasil OCR dapat memiliki kekeliruan pada tulisan tangan, tabel kompleks, atau simbol matematika. Selalu tinjau dan sunting teks di bawah sebelum menyalinnya.'}
                  </p>
                </div>

                <label htmlFor="ocr-editable-area" className="sr-only">
                  Editor teks hasil OCR
                </label>
                <textarea
                  id="ocr-editable-area"
                  rows={8}
                  value={selectedPage.ocrText ?? ''}
                  onChange={(e) =>
                    onUpdatePage(selectedPage.id, { ocrText: e.target.value })
                  }
                  placeholder="Klik 'Jalankan OCR Opsional' di atas untuk mengubah gambar scan menjadi teks yang dapat disunting di sini..."
                  className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-sm font-mono text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                />
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
