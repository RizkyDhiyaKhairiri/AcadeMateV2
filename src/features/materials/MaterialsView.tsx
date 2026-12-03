import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Download,
  FileText,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Course,
  DocumentSummary,
  MaterialDocument,
  ProcessingStage,
  SummaryDetailLevel,
} from '../../types/academic';

interface MaterialsViewProps {
  documents: MaterialDocument[];
  courses: Course[];
  onUpsertDocument: (doc: MaterialDocument) => void;
  onSaveSummary: (docId: string, summary: DocumentSummary) => void;
  onToggleOffline: (docId: string) => void;
  onDeleteDocument: (docId: string) => void;
  onAskAiWithDoc: (docId: string) => void;
}

const DETAIL_LEVELS: Array<{ id: SummaryDetailLevel; label: string }> = [
  { id: 'short', label: 'Pendek' },
  { id: 'medium', label: 'Sedang' },
  { id: 'detailed', label: 'Mendetail' },
];

const ALLOWED_EXTENSIONS = new Set(['pdf', 'docx', 'pptx', 'txt', 'md']);
const MAX_CLIENT_BYTES = 15 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function safeParseJson(text: string): Record<string, unknown> {
  try {
    return text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function MaterialsView({
  documents,
  courses,
  onUpsertDocument,
  onSaveSummary,
  onToggleOffline,
  onDeleteDocument,
  onAskAiWithDoc,
}: MaterialsViewProps) {
  const [selectedDocId, setSelectedDocId] = useState<string>(() => documents[0]?.id ?? '');
  const [selectedCourseId, setSelectedCourseId] = useState<string>(() => courses[0]?.id ?? '');
  const [detailLevel, setDetailLevel] = useState<SummaryDetailLevel>('medium');
  const [isDragging, setIsDragging] = useState(false);

  // Separated Upload Transfer Progress vs Backend Processing Stage
  const [isUploading, setIsUploading] = useState(false);
  const [transferProgress, setTransferProgress] = useState<number>(0);
  const [transferredBytes, setTransferredBytes] = useState<{ loaded: number; total: number } | null>(
    null
  );
  const [activeFileName, setActiveFileName] = useState<string | null>(null);
  const [processingStage, setProcessingStage] = useState<ProcessingStage | null>(null);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lastFailedFile, setLastFailedFile] = useState<File | null>(null);

  // Independent Summarization state
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryStage, setSummaryStage] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeXhrRef = useRef<XMLHttpRequest | null>(null);

  const selectedDoc = useMemo(
    () => documents.find((d) => d.id === selectedDocId) ?? documents[0] ?? null,
    [documents, selectedDocId]
  );

  const activeSummary = selectedDoc?.summaries[detailLevel] ?? null;
  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const cancelUpload = () => {
    if (activeXhrRef.current) {
      activeXhrRef.current.abort();
      activeXhrRef.current = null;
    }
  };

  const handleFileUpload = (file: File) => {
    setUploadError(null);
    setUploadSuccessMsg(null);
    setActiveFileName(file.name);
    setLastFailedFile(null);

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      setProcessingStage('Failed');
      setUploadError(
        `Format berkas ".${ext || 'tidak dikenal'}" tidak didukung. Pilih file PDF, DOCX, PPTX, TXT, atau MD.`
      );
      return;
    }
    if (file.size <= 0) {
      setProcessingStage('Failed');
      setUploadError('Berkas kosong (0 byte) dan tidak dapat diproses.');
      return;
    }
    if (file.size > MAX_CLIENT_BYTES) {
      setProcessingStage('Failed');
      setUploadError(
        `Ukuran berkas (${formatBytes(file.size)}) melebihi batas maksimum 15 MB.`
      );
      return;
    }

    if (activeXhrRef.current) {
      activeXhrRef.current.abort();
    }

    const docId = `doc-${Date.now()}`;
    const courseId = selectedCourseId || courses[0]?.id || 'crs-general';
    const formData = new FormData();
    formData.append('documentId', docId);
    formData.append('courseId', courseId);
    formData.append('file', file);

    setIsUploading(true);
    setTransferProgress(0);
    setTransferredBytes({ loaded: 0, total: file.size });
    setProcessingStage('Uploaded');

    const xhr = new XMLHttpRequest();
    activeXhrRef.current = xhr;
    xhr.open('POST', '/api/documents/extract', true);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
        setTransferProgress(pct);
        setTransferredBytes({ loaded: evt.loaded, total: evt.total });
        if (pct >= 100) {
          setProcessingStage('Validating');
        }
      }
    };

    xhr.upload.onload = () => {
      setTransferProgress(100);
      setProcessingStage('Extracting');
    };

    xhr.onload = () => {
      activeXhrRef.current = null;
      setIsUploading(false);
      const data = safeParseJson(xhr.responseText);

      if (xhr.status >= 200 && xhr.status < 300 && data.document) {
        const newDoc = data.document as MaterialDocument;
        onUpsertDocument(newDoc);
        setSelectedDocId(newDoc.id);
        setProcessingStage('Completed');
        setUploadSuccessMsg(
          `Berhasil mengunggah & mengekstrak "${newDoc.title}" (${newDoc.pageCount} halaman/slide, ${newDoc.chunks.length} segmen RAG).`
        );
        setLastFailedFile(null);
      } else {
        setProcessingStage('Failed');
        setLastFailedFile(file);
        const serverErr =
          typeof data.error === 'string' && data.error
            ? data.error
            : xhr.status === 413
              ? 'Ukuran berkas ditolak server karena melebihi batas 15 MB.'
              : xhr.status === 401
                ? 'Sesi berakhir. Silakan login kembali lalu coba unggah ulang.'
                : `Gagal memproses berkas (HTTP ${xhr.status}).`;
        setUploadError(serverErr);
      }
    };

    xhr.onerror = () => {
      activeXhrRef.current = null;
      setIsUploading(false);
      setProcessingStage('Failed');
      setLastFailedFile(file);
      setUploadError('Koneksi jaringan terputus saat mengunggah berkas. Periksa koneksi lalu coba lagi.');
    };

    xhr.onabort = () => {
      activeXhrRef.current = null;
      setIsUploading(false);
      setProcessingStage(null);
      setTransferProgress(0);
      setTransferredBytes(null);
      setUploadError('Unggahan dibatalkan oleh pengguna.');
      setLastFailedFile(file);
    };

    xhr.send(formData);
  };

  const handleGenerateSummary = async () => {
    if (!selectedDoc || isSummarizing) return;
    if (selectedDoc.stage !== 'Completed' || selectedDoc.chunks.length === 0) {
      setSummaryError('Dokumen belum selesai diekstrak sehingga belum dapat dirangkum.');
      return;
    }

    setSummaryError(null);
    setIsSummarizing(true);
    setSummaryStage('Analyzing with Gemini');

    try {
      const res = await fetch('/api/ai/summarize', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: selectedDoc.id,
          detailLevel,
        }),
      });
      const text = await res.text();
      const data = safeParseJson(text);
      if (!res.ok || !data.summary) {
        throw new Error(
          typeof data.error === 'string' ? data.error : `Gagal membuat rangkuman (HTTP ${res.status}).`
        );
      }
      setSummaryStage('Generating summary');
      onSaveSummary(selectedDoc.id, data.summary as DocumentSummary);
      setSummaryStage('Completed');
    } catch (err: unknown) {
      setSummaryError(err instanceof Error ? err.message : 'Gagal merangkum dokumen.');
      setSummaryStage('Failed');
    } finally {
      setIsSummarizing(false);
    }
  };

  const exportSummaryMarkdown = () => {
    if (!selectedDoc || !activeSummary) return;
    const lines = [
      `# ${selectedDoc.title}`,
      `Mode Rangkuman: ${detailLevel}`,
      '',
      '## Ringkasan Utama',
      activeSummary.overview,
      '',
      '## Rangkuman Per Bagian / Bab',
      ...activeSummary.chapterSummaries.map((c) => `### ${c.chapter}\n${c.summary}\n`),
      '## Konsep Penting',
      ...activeSummary.keyConcepts.map((k) => `- ${k}`),
      '',
      '## Istilah & Definisi',
      ...activeSummary.definitions.map((d) => `- **${d.term}:** ${d.definition}`),
      '',
      ...(activeSummary.formulas.length > 0
        ? [
            '## Rumus Penting',
            ...activeSummary.formulas.map(
              (f) => `- **${f.name}:** \`${f.expression}\` — ${f.explanation}`
            ),
            '',
          ]
        : []),
      '## Kesimpulan',
      activeSummary.conclusion,
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedDoc.title.replace(/\s+/g, '_')}_ringkasan.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Drag & Drop Upload Zone */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Unggah Materi Kuliah (PDF, DOCX, PPTX, TXT, MD)
            </h2>
            <p className="text-xs text-slate-500">
              Ekstraksi teks & chunking dilakukan di server dan disimpan privat per akun (maks. 15 MB).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="upload-course-select" className="text-xs text-slate-600 whitespace-nowrap">
              Mata Kuliah:
            </label>
            <select
              id="upload-course-select"
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] min-h-[38px]"
            >
              {courses.length === 0 ? (
                <option value="crs-general">Umum</option>
              ) : (
                courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.name}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFileUpload(file);
          }}
          className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
            isDragging ? 'border-[#2563EB] bg-[#2563EB]/5' : 'border-slate-300 bg-[#F8FAFC]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.pptx,.txt,.md"
            className="sr-only"
            id="material-file-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileUpload(file);
              e.target.value = '';
            }}
          />
          <Upload className="w-6 h-6 text-[#2563EB] mx-auto" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-[#0F172A]">
            Seret & lepas berkas ke area ini, atau pilih dari perangkat
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Mendukung slide PPTX, dokumen DOCX, modul PDF, serta catatan TXT/Markdown
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] disabled:opacity-50 text-white text-xs sm:text-sm font-medium min-h-[44px]"
            >
              {isUploading ? 'Sedang Mengunggah...' : 'Pilih Berkas Kuliah'}
            </button>

            {isUploading && (
              <button
                type="button"
                onClick={cancelUpload}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs sm:text-sm font-medium min-h-[44px]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Batalkan Upload</span>
              </button>
            )}
          </div>

          {/* Separated Transfer Progress vs Backend Processing Status */}
          {(isUploading || processingStage) && (
            <div className="mt-5 max-w-lg mx-auto text-left bg-white border border-[#E2E8F0] rounded-lg p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#0F172A] truncate">
                  {activeFileName || 'Berkas Kuliah'}
                </span>
                <span className="font-mono text-slate-600 tabular-nums shrink-0">
                  Transfer: {transferProgress}%
                  {transferredBytes ? ` (${formatBytes(transferredBytes.loaded)} / ${formatBytes(transferredBytes.total)})` : ''}
                </span>
              </div>

              <div
                className="w-full h-2 rounded-full bg-slate-200 overflow-hidden"
                role="progressbar"
                aria-valuenow={transferProgress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progress transfer upload berkas"
              >
                <div
                  className={`h-full transition-[width] duration-150 ${
                    processingStage === 'Failed'
                      ? 'bg-[#EF4444]'
                      : processingStage === 'Completed'
                        ? 'bg-[#14B8A6]'
                        : 'bg-[#2563EB]'
                  }`}
                  style={{ width: `${transferProgress}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600">
                <span>
                  Status Pemrosesan Server:{' '}
                  <strong className="text-[#172554]">{processingStage ?? 'Menunggu'}</strong>
                </span>
                <span>
                  {processingStage === 'Uploaded' && 'Mengirim paket data...'}
                  {processingStage === 'Validating' && 'Memverifikasi tipe & magic bytes...'}
                  {processingStage === 'Extracting' && 'Mengekstrak teks & membuat segmen RAG...'}
                  {processingStage === 'Completed' && 'Siap digunakan AI & Summarizer'}
                  {processingStage === 'Failed' && 'Pemrosesan gagal'}
                </span>
              </div>
            </div>
          )}

          {uploadSuccessMsg && (
            <div className="mt-3 inline-flex items-center gap-1.5 text-xs text-teal-800 bg-teal-50 border border-teal-200 px-3 py-2 rounded-lg">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{uploadSuccessMsg}</span>
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              className="mt-3 max-w-lg mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-red-800 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-lg text-left"
            >
              <span className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </span>
              {lastFailedFile && (
                <button
                  type="button"
                  onClick={() => handleFileUpload(lastFailedFile)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-white border border-red-200 text-red-800 font-semibold hover:bg-red-100 whitespace-nowrap shrink-0 min-h-[34px]"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Coba Lagi</span>
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Split Workspace: Library List + AI Document Summarizer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#E2E8F0]">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              Pustaka Materi ({documents.length})
            </h3>
          </div>
          {documents.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">
              Belum ada materi. Unggah PDF, DOCX, atau PPTX di atas.
            </p>
          ) : (
            <ul className="divide-y divide-[#E2E8F0]">
              {documents.map((doc) => {
                const isSelected = selectedDoc?.id === doc.id;
                const course = courseMap.get(doc.courseId);
                return (
                  <li
                    key={doc.id}
                    className={`p-4 transition-colors ${
                      isSelected ? 'bg-[#2563EB]/6' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedDocId(doc.id)}
                      className="w-full text-left"
                    >
                      <p className="text-[11px] font-mono text-slate-500 uppercase">
                        {doc.fileType} · {doc.pageCount} hal/slide · {course?.code ?? 'Umum'} · {doc.stage}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#0F172A]">{doc.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500 truncate">{doc.fileName}</p>
                    </button>
                    <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onToggleOffline(doc.id)}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-[#172554] min-h-[32px]"
                      >
                        {doc.offlineSaved ? (
                          <>
                            <BookmarkCheck className="w-3.5 h-3.5 text-[#14B8A6]" />
                            <span>Tersimpan Offline</span>
                          </>
                        ) : (
                          <>
                            <Bookmark className="w-3.5 h-3.5" />
                            <span>Simpan Offline</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDocument(doc.id)}
                        aria-label={`Hapus dokumen ${doc.title}`}
                        className="p-1.5 text-slate-400 hover:text-[#EF4444] rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Summarizer Inspector */}
        <section className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl p-5 sm:p-6">
          {!selectedDoc ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Pilih dokumen dari pustaka untuk melihat atau menghasilkan rangkuman AI.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {selectedDoc.fileName} · {selectedDoc.chunks.length} segmen RAG · Status: {selectedDoc.stage}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-bold text-[#0F172A]">
                    {selectedDoc.title}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={selectedDoc.stage !== 'Completed'}
                    onClick={() => onAskAiWithDoc(selectedDoc.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 disabled:opacity-45 text-xs font-medium text-[#172554] min-h-[40px]"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Tanya AI tentang Dokumen Ini</span>
                  </button>
                  {activeSummary && (
                    <button
                      type="button"
                      onClick={exportSummaryMarkdown}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 text-xs font-medium text-[#0F172A] min-h-[40px]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export .MD</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Detail Level Segmented Control + Generate CTA */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 self-start">
                  {DETAIL_LEVELS.map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setDetailLevel(lvl.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors min-h-[34px] ${
                        detailLevel === lvl.id
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-slate-600 hover:text-[#0F172A]'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleGenerateSummary}
                  disabled={isSummarizing || selectedDoc.stage !== 'Completed'}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs sm:text-sm font-medium min-h-[42px]"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {isSummarizing
                      ? `${summaryStage || 'Menyusun Rangkuman'}...`
                      : activeSummary
                        ? `Perbarui Rangkuman (${DETAIL_LEVELS.find((d) => d.id === detailLevel)?.label})`
                        : `Buat Rangkuman (${DETAIL_LEVELS.find((d) => d.id === detailLevel)?.label})`}
                  </span>
                </button>
              </div>

              {summaryError && (
                <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{summaryError}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleGenerateSummary}
                    className="px-2.5 py-1 rounded bg-white border border-red-200 font-medium hover:bg-red-100 whitespace-nowrap"
                  >
                    Coba Lagi
                  </button>
                </div>
              )}

              {activeSummary ? (
                <div className="space-y-6">
                  <div>
                    <p className="text-xs font-medium text-teal-700 inline-flex items-center gap-1.5 mb-2">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{activeSummary.groundingNote}</span>
                    </p>
                    <h4 className="font-display text-sm font-semibold text-[#0F172A]">
                      Ringkasan Eksekutif
                    </h4>
                    <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">
                      {activeSummary.overview}
                    </p>
                  </div>

                  {activeSummary.chapterSummaries.length > 0 && (
                    <div className="pt-4 border-t border-[#E2E8F0]">
                      <h4 className="font-display text-sm font-semibold text-[#0F172A] mb-3">
                        Rangkuman Per Bab / Bagian
                      </h4>
                      <div className="space-y-3">
                        {activeSummary.chapterSummaries.map((chap, idx) => (
                          <div key={idx} className="p-3.5 rounded-lg bg-[#F8FAFC]">
                            <p className="text-xs font-semibold text-[#172554]">{chap.chapter}</p>
                            <p className="mt-1 text-sm text-slate-700 leading-relaxed">{chap.summary}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-[#E2E8F0]">
                    <div>
                      <h4 className="font-display text-sm font-semibold text-[#0F172A] mb-2">
                        Konsep Penting
                      </h4>
                      <ul className="space-y-1.5 list-disc list-inside text-sm text-slate-700">
                        {activeSummary.keyConcepts.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-display text-sm font-semibold text-[#0F172A] mb-2">
                        Istilah & Definisi
                      </h4>
                      <dl className="space-y-2.5 text-sm">
                        {activeSummary.definitions.map((d, i) => (
                          <div key={i}>
                            <dt className="font-semibold text-[#172554]">{d.term}</dt>
                            <dd className="text-xs text-slate-600 mt-0.5">{d.definition}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </div>

                  {activeSummary.formulas.length > 0 && (
                    <div className="pt-4 border-t border-[#E2E8F0]">
                      <h4 className="font-display text-sm font-semibold text-[#0F172A] mb-2.5">
                        Rumus & Persamaan Penting
                      </h4>
                      <div className="space-y-2.5">
                        {activeSummary.formulas.map((f, i) => (
                          <div key={i} className="p-3 rounded-lg bg-[#F8FAFC]">
                            <p className="text-xs font-semibold text-[#0F172A]">{f.name}</p>
                            <p className="mt-1 font-mono text-sm text-[#172554]">{f.expression}</p>
                            <p className="mt-1 text-xs text-slate-600">{f.explanation}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-4 border-t border-[#E2E8F0]">
                    <h4 className="font-display text-sm font-semibold text-[#0F172A]">Kesimpulan</h4>
                    <p className="mt-1 text-sm text-slate-700 leading-relaxed">
                      {activeSummary.conclusion}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-center space-y-2">
                  <FileText className="w-6 h-6 text-slate-400 mx-auto" aria-hidden="true" />
                  <p className="text-sm font-medium text-[#0F172A]">
                    Rangkuman mode "{DETAIL_LEVELS.find((d) => d.id === detailLevel)?.label}" belum dibuat
                  </p>
                  <p className="text-xs text-slate-500">
                    Klik tombol "Buat Rangkuman" di atas untuk memproses {selectedDoc.chunks.length} segmen teks dengan Gemini.
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
