import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  FileText,
  Layers,
  MessageSquarePlus,
  Quote,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FormattedText } from '../../components/shared/FormattedText';
import type {
  AssistantLearningMode,
  ChatConversation,
  ChatMessage,
  Course,
  MaterialDocument,
} from '../../types/academic';

interface AssistantViewProps {
  conversations: ChatConversation[];
  documents: MaterialDocument[];
  courses: Course[];
  initialDocumentId?: string | null;
  onCreateConversation: (title: string, documentIds: string[], courseId?: string) => string;
  onAppendMessage: (conversationId: string, msg: ChatMessage, newTitle?: string) => void;
  onUpdateConversationDocs: (conversationId: string, docIds: string[]) => void;
  onDeleteConversation: (conversationId: string) => void;
}

const LEARNING_MODES: Array<{ id: AssistantLearningMode; label: string; promptHint: string }> = [
  { id: 'qa', label: 'Tanya Materi', promptHint: 'Tanyakan konsep atau isi dokumen...' },
  { id: 'simple', label: 'Bahasa Sederhana', promptHint: 'Minta analogi sederhana untuk topik...' },
  { id: 'step_by_step', label: 'Langkah Bertahap', promptHint: 'Minta penjelasan langkah demi langkah...' },
  { id: 'quiz', label: 'Latihan Soal', promptHint: 'Buat soal latihan pilihan ganda tentang...' },
  { id: 'flashcards', label: 'Flashcards', promptHint: 'Buat kartu belajar (flashcards) dari materi...' },
  { id: 'citation', label: 'Sitasi Akademik', promptHint: 'Susun sitasi APA/IEEE atau parafrase dari...' },
];

const QUICK_PROMPTS: Array<{ label: string; mode: AssistantLearningMode; prompt: string }> = [
  {
    label: 'Jelaskan konsep inti dengan analogi sederhana',
    mode: 'simple',
    prompt: 'Jelaskan konsep utama dari dokumen yang saya pilih menggunakan bahasa sederhana dan contoh nyata.',
  },
  {
    label: 'Buat 3 soal latihan & pembahasan',
    mode: 'quiz',
    prompt: 'Buatkan 3 soal latihan pilihan ganda beserta pembahasan singkat dari materi yang terpilih.',
  },
  {
    label: 'Buat 4 flashcards persiapan kuis',
    mode: 'flashcards',
    prompt: 'Buatkan 4 flashcards istilah dan definisi kunci dari materi yang terpilih.',
  },
  {
    label: 'Langkah penyelesaian bertahap',
    mode: 'step_by_step',
    prompt: 'Uraikan langkah demi langkah cara kerja algoritma atau metode utama dalam materi ini.',
  },
];

export function AssistantView({
  conversations,
  documents,
  courses,
  initialDocumentId,
  onCreateConversation,
  onAppendMessage,
  onUpdateConversationDocs,
  onDeleteConversation,
}: AssistantViewProps) {
  const [activeConvId, setActiveConvId] = useState<string>(
    () => conversations[0]?.id ?? ''
  );
  const [mode, setMode] = useState<AssistantLearningMode>('qa');
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [flippedCardKey, setFlippedCardKey] = useState<Record<string, boolean>>({});
  const [quizSelection, setQuizSelection] = useState<Record<string, number>>({});

  const activeConversation = useMemo(() => {
    return conversations.find((c) => c.id === activeConvId) ?? conversations[0] ?? null;
  }, [conversations, activeConvId]);

  const completedDocuments = useMemo(
    () => documents.filter((d) => d.stage === 'Completed' && d.chunks.length > 0),
    [documents]
  );

  const selectedDocIds = useMemo(() => {
    const validIds = new Set(completedDocuments.map((d) => d.id));
    if (activeConversation) {
      return activeConversation.documentIds.filter((id) => validIds.has(id));
    }
    if (initialDocumentId && validIds.has(initialDocumentId)) return [initialDocumentId];
    return completedDocuments.slice(0, 1).map((d) => d.id);
  }, [activeConversation, initialDocumentId, completedDocuments]);

  const toggleDocSelection = (docId: string) => {
    const targetDoc = documents.find((d) => d.id === docId);
    if (!targetDoc || targetDoc.stage !== 'Completed') return;

    const next = selectedDocIds.includes(docId)
      ? selectedDocIds.filter((id) => id !== docId)
      : [...selectedDocIds, docId];

    if (activeConversation) {
      onUpdateConversationDocs(activeConversation.id, next);
    }
  };

  const handleNewChat = () => {
    const validIds = new Set(completedDocuments.map((d) => d.id));
    const defaultDocs =
      initialDocumentId && validIds.has(initialDocumentId)
        ? [initialDocumentId]
        : completedDocuments.slice(0, 1).map((d) => d.id);
    const id = onCreateConversation('Percakapan Belajar Baru', defaultDocs);
    setActiveConvId(id);
    setErrorBanner(null);
    setShowMobileHistory(false);
  };

  const sendMessage = async (rawPrompt: string, overrideMode?: AssistantLearningMode) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || isLoading) return;

    const effectiveMode = overrideMode ?? mode;
    setErrorBanner(null);
    setLastFailedPrompt(null);

    let convId = activeConversation?.id;
    if (!convId) {
      convId = onCreateConversation(trimmed.slice(0, 48), selectedDocIds);
      setActiveConvId(convId);
    }

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: trimmed,
      mode: effectiveMode,
      createdAt: new Date().toISOString(),
    };

    onAppendMessage(convId, userMsg, trimmed.slice(0, 48));
    setInput('');
    setIsLoading(true);

    try {
      const activeCourse = activeConversation?.courseId
        ? courses.find((c) => c.id === activeConversation.courseId)?.name
        : undefined;

      const historyPayload = (activeConversation?.messages ?? [])
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 35000);
      let response: Response;
      try {
        response = await fetch('/api/ai/chat', {
          method: 'POST',
          credentials: 'include',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: trimmed,
            mode: effectiveMode,
            history: historyPayload,
            documentIds: selectedDocIds,
            courseName: activeCourse,
          }),
        });
      } finally {
        window.clearTimeout(timeoutId);
      }

      const rawText = await response.text();
      let data: Record<string, unknown> = {};
      try {
        data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      } catch {
        data = {};
      }
      if (!response.ok) {
        throw new Error(
          typeof data.error === 'string'
            ? data.error
            : `Gagal menghubungi layanan AI (HTTP ${response.status}).`
        );
      }

      const citations = Array.isArray(data.citations)
        ? (data.citations as ChatMessage['citations'])
        : undefined;

      const aiMsg: ChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        content: String(data.answer ?? ''),
        mode: effectiveMode,
        createdAt: new Date().toISOString(),
        citations: citations && citations.length > 0 ? citations : undefined,
        groundingType: data.groundingType as ChatMessage['groundingType'],
        flashcards: data.flashcards as ChatMessage['flashcards'],
        quiz: data.quiz as ChatMessage['quiz'],
      };

      onAppendMessage(convId, aiMsg);
    } catch (err: unknown) {
      const isTimeout = err instanceof DOMException && err.name === 'AbortError';
      const message = isTimeout
        ? 'Permintaan AI melebihi batas waktu. Silakan coba lagi.'
        : err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat memproses jawaban AI.';
      setErrorBanner(message);
      setLastFailedPrompt(trimmed);
      onAppendMessage(convId, {
        id: `msg-${Date.now()}-err`,
        role: 'assistant',
        content: message,
        mode: effectiveMode,
        createdAt: new Date().toISOString(),
        error: true,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const activeModeObj = LEARNING_MODES.find((m) => m.id === mode) ?? LEARNING_MODES[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[calc(100vh-11rem)]">
      {/* Conversation History Panel (Desktop Left Column / Mobile Toggleable Drawer) */}
      <aside
        className={`${
          showMobileHistory ? 'block' : 'hidden'
        } lg:block lg:col-span-4 xl:col-span-3 bg-white border border-[#E2E8F0] rounded-xl flex flex-col overflow-hidden`}
      >
        <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[#0F172A]">
            Riwayat Percakapan
          </h2>
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] text-white text-xs font-medium min-h-[36px] whitespace-nowrap"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sesi Baru</span>
          </button>
        </div>

        <div className="p-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <p className="text-xs font-medium text-slate-600 mb-2">
            Konteks Dokumen RAG ({selectedDocIds.length} dipilih)
          </p>
          {documents.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada dokumen terunggah.</p>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {documents.map((doc) => {
                const isReady = doc.stage === 'Completed' && doc.chunks.length > 0;
                const checked = isReady && selectedDocIds.includes(doc.id);
                return (
                  <label
                    key={doc.id}
                    className={`flex items-start gap-2 p-2 rounded-lg bg-white border border-[#E2E8F0] text-xs ${
                      isReady ? 'cursor-pointer hover:border-[#2563EB]/50' : 'opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!isReady}
                      checked={checked}
                      onChange={() => toggleDocSelection(doc.id)}
                      className="mt-0.5 rounded border-slate-300 text-[#2563EB]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-[#0F172A] truncate">{doc.title}</span>
                      <span className="block text-[11px] text-slate-500 font-mono">
                        {isReady ? `${doc.pageCount} hal · ${doc.chunks.length} segmen` : `Status: ${doc.stage}`}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <ul className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
          {conversations.map((conv) => {
            const isSelected = activeConversation?.id === conv.id;
            return (
              <li key={conv.id} className="flex items-center gap-1 pr-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveConvId(conv.id);
                    setShowMobileHistory(false);
                  }}
                  className={`flex-1 text-left px-4 py-3 text-xs transition-colors min-w-0 ${
                    isSelected ? 'bg-[#2563EB]/8 text-[#172554] font-semibold' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <p className="truncate text-sm">{conv.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500 font-mono">
                    {conv.messages.length} pesan · {conv.documentIds.length} dok
                  </p>
                </button>
                {conversations.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteConversation(conv.id)}
                    aria-label={`Hapus percakapan ${conv.title}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-[#EF4444] hover:bg-red-50 min-w-[36px] min-h-[36px] flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </aside>

      {/* Main Chat Workspace */}
      <section className="lg:col-span-8 xl:col-span-9 bg-white border border-[#E2E8F0] rounded-xl flex flex-col min-h-[540px] lg:h-[calc(100vh-11rem)]">
        {/* Top Mode Bar */}
        <div className="p-3 sm:p-4 border-b border-[#E2E8F0] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-sm sm:text-base font-semibold text-[#0F172A] truncate">
                {activeConversation?.title ?? 'AI Learning Assistant'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowMobileHistory((v) => !v)}
              className="lg:hidden px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-medium text-slate-700 min-h-[36px] whitespace-nowrap"
            >
              {showMobileHistory ? 'Tutup Riwayat' : 'Riwayat & Dokumen'}
            </button>
          </div>

          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
            role="tablist"
            aria-label="Mode Pembelajaran AI"
          >
            {LEARNING_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={mode === m.id}
                onClick={() => setMode(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                  mode === m.id
                    ? 'bg-[#172554] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {(!activeConversation || activeConversation.messages.length === 0) && (
            <div className="py-6 space-y-5 max-w-2xl">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                  Belajar lebih cepat bersama konteks materi Anda
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Jawaban mengacu pada potongan dokumen terpilih ({selectedDocIds.length} dokumen aktif) serta memisahkan fakta dari pengetahuan umum.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    onClick={() => sendMessage(qp.prompt, qp.mode)}
                    className="text-left p-3.5 rounded-xl border border-[#E2E8F0] hover:border-[#2563EB] hover:bg-slate-50 transition-colors text-xs sm:text-sm text-[#0F172A] font-medium"
                  >
                    {qp.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeConversation?.messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] sm:max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#172554] text-white'
                    : msg.error
                      ? 'bg-red-50 border border-red-200 text-red-800'
                      : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A]'
                }`}
              >
                {msg.role === 'assistant' && !msg.error && (
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span className="font-semibold text-[#172554]">AcadeMate AI</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {msg.groundingType === 'grounded'
                        ? 'Berbasis Dokumen Terpilih'
                        : msg.groundingType === 'mixed'
                          ? 'Dokumen + Pengetahuan Umum'
                          : 'Pengetahuan Umum'}
                    </span>
                  </div>
                )}

                {msg.error && (
                  <div className="flex items-center gap-2 font-semibold mb-1">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Kendala Layanan AI</span>
                  </div>
                )}

                {msg.role === 'assistant' && !msg.error ? (
                  <FormattedText content={msg.content} />
                ) : (
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                )}

                {/* Interactive Flashcards Renderer */}
                {msg.flashcards && msg.flashcards.length > 0 && (
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {msg.flashcards.map((card, idx) => {
                      const key = `${msg.id}-fc-${idx}`;
                      const flipped = Boolean(flippedCardKey[key]);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            setFlippedCardKey((prev) => ({ ...prev, [key]: !prev[key] }))
                          }
                          className="text-left p-3.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#2563EB] transition-colors"
                        >
                          <p className="text-[11px] font-medium text-[#2563EB] flex items-center gap-1">
                            <Layers className="w-3 h-3" aria-hidden="true" />
                            <span>{flipped ? 'Jawaban (Klik balik)' : `Kartu ${idx + 1} · Pertanyaan`}</span>
                          </p>
                          <p className="mt-1.5 text-xs sm:text-sm font-medium text-[#0F172A]">
                            {flipped ? card.back : card.front}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Interactive Practice Quiz Renderer */}
                {msg.quiz && msg.quiz.length > 0 && (
                  <div className="mt-4 space-y-3">
                    {msg.quiz.map((q, qIdx) => {
                      const key = `${msg.id}-qz-${qIdx}`;
                      const picked = quizSelection[key];
                      const answered = picked !== undefined;
                      return (
                        <div key={key} className="p-3.5 rounded-lg bg-white border border-[#E2E8F0] space-y-2">
                          <p className="text-xs sm:text-sm font-semibold text-[#0F172A]">
                            {qIdx + 1}. {q.question}
                          </p>
                          <div className="space-y-1.5">
                            {q.options.map((opt, optIdx) => {
                              const isPicked = picked === optIdx;
                              const isRight = optIdx === q.correctIndex;
                              let btnStyle = 'border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50';
                              if (answered) {
                                if (isRight) btnStyle = 'border-teal-500 bg-teal-50 text-teal-900 font-medium';
                                else if (isPicked) btnStyle = 'border-red-400 bg-red-50 text-red-900';
                              }
                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  onClick={() =>
                                    setQuizSelection((prev) => ({ ...prev, [key]: optIdx }))
                                  }
                                  className={`w-full text-left px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${btnStyle}`}
                                >
                                  <span>{opt}</span>
                                  {answered && isRight && <Check className="w-3.5 h-3.5 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                          {answered && (
                            <p className="text-xs text-slate-600 pt-1">
                              <span className="font-semibold text-[#172554]">Pembahasan:</span> {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Source Citations */}
                {msg.citations && msg.citations.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-[#E2E8F0] space-y-2">
                    <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                      <Quote className="w-3 h-3" aria-hidden="true" />
                      <span>Referensi Sumber Terambil</span>
                    </p>
                    {msg.citations.slice(0, 3).map((cit, i) => (
                      <div key={i} className="text-xs text-slate-600 bg-white rounded-lg px-3 py-2">
                        <p className="font-medium text-[#172554]">
                          <FileText className="w-3 h-3 inline mr-1" aria-hidden="true" />
                          {cit.documentTitle} · <span className="font-mono">{cit.pageOrSection}</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">{cit.excerpt}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex items-start">
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4 py-3 text-sm text-slate-600 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                <span>Menganalisis konteks dokumen dengan Gemini...</span>
              </div>
            </div>
          )}
        </div>

        {/* Error Retry Strip */}
        {errorBanner && lastFailedPrompt && (
          <div className="mx-4 mb-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-2 text-xs text-red-800">
            <span className="truncate">{errorBanner}</span>
            <button
              type="button"
              onClick={() => sendMessage(lastFailedPrompt)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-red-200 font-medium hover:bg-red-100 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Coba Lagi</span>
            </button>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-3 sm:p-4 border-t border-[#E2E8F0] bg-white rounded-b-xl"
        >
          <div className="flex items-end gap-2">
            <label htmlFor="ai-chat-input" className="sr-only">
              Tulis pertanyaan akademik
            </label>
            <textarea
              id="ai-chat-input"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage(input);
                }
              }}
              placeholder={activeModeObj.promptHint}
              className="flex-1 resize-none rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:bg-white"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Kirim pertanyaan ke AI Assistant"
              className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Kirim</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
