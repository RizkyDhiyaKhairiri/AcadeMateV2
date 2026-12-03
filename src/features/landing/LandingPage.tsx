import React from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Camera,
  CheckCircle2,
  FileText,
  GraduationCap,
  Lock,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { AuthUser } from '../../types/academic';

interface LandingPageProps {
  authUser: AuthUser | null;
  onNavigate: (path: string) => void;
}

const MODULES = [
  {
    icon: Sparkles,
    title: 'AI Learning Assistant (RAG)',
    description:
      'Tanya jawab materi kuliah, analogi sederhana, penjelasan bertahap, kuis latihan, dan flashcards yang terikat langsung pada modul dengan sitasi halaman.',
  },
  {
    icon: FileText,
    title: 'Document Summarizer',
    description:
      'Ekstrak PDF, DOCX, dan PPTX secara terstruktur menjadi rangkuman pendek, sedang, atau mendetail beserta konsep kunci, definisi, dan rumus.',
  },
  {
    icon: CalendarCheck,
    title: 'Academic Planner & Deadlines',
    description:
      'Kelola mata kuliah, jadwal mingguan, dan blok belajar dengan skor urgensi deterministik berdasarkan tenggat, bobot evaluasi, dan SKS.',
  },
  {
    icon: TrendingUp,
    title: 'GPA & IPK Analytics',
    description:
      'Pantau grafik gabungan IPS per semester dan IPK kumulatif skala 4.00 beserta simulasi target IPK semester berikutnya secara akurat.',
  },
  {
    icon: Camera,
    title: 'Smart Document Scanner',
    description:
      'Pindai catatan kuliah atau papan tulis multi-halaman, perbaiki kontras dan tepi halaman, ekspor ke PDF, dan jalankan OCR opsional.',
  },
  {
    icon: Lock,
    title: 'Privasi & Isolasi Data',
    description:
      'Setiap dokumen tersimpan privat per akun mahasiswa. AcadeMate tidak pernah meminta atau menyimpan kata sandi portal LMS kampus.',
  },
];

export function LandingPage({ authUser, onNavigate }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left min-h-[44px]"
          >
            <span className="w-8 h-8 rounded-lg bg-[#172554] text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-display font-bold text-lg tracking-tight text-[#172554]">
              AcadeMate
            </span>
          </button>

          <nav aria-label="Navigasi Landing" className="flex items-center gap-3">
            <a
              href="#fitur"
              className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-slate-600 hover:text-[#0F172A] min-h-[40px]"
            >
              Fitur Utama
            </a>
            <a
              href="#keamanan"
              className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-slate-600 hover:text-[#0F172A] min-h-[40px]"
            >
              Keamanan Data
            </a>
            {authUser ? (
              <button
                type="button"
                onClick={() => onNavigate('/dashboard')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] text-white text-sm font-medium min-h-[44px] whitespace-nowrap"
              >
                <span>Buka Dashboard</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium min-h-[44px] whitespace-nowrap"
              >
                <span>Masuk</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-14 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs font-mono uppercase tracking-wider text-[#2563EB]">
                AcadeMate · Universitas Budi Luhur & Perguruan Tinggi Indonesia
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-[#172554] leading-[1.15]">
                Your Academic Journey, Powered by AI.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Satu ruang kerja akademik untuk memahami modul perkuliahan berbasis dokumen, merangkum materi secara otomatis, mengatur prioritas tugas, serta memantau perkembangan IPS dan IPK Anda.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate(authUser ? '/dashboard' : '/login')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] text-white text-sm font-semibold min-h-[46px]"
                >
                  <span>{authUser ? 'Lanjut ke Dashboard' : 'Mulai Sekarang'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <a
                  href="#fitur"
                  className="inline-flex items-center justify-center px-5 py-3 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[#0F172A] text-sm font-medium min-h-[46px]"
                >
                  Pelajari Modul Platform
                </a>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                  Kalkulasi IPS/IPK Deterministik
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                  Sitasi Halaman Dokumen Asli
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                  Responsif Desktop & Mobile
                </span>
              </div>
            </div>

            {/* Structured Product Snapshot Card */}
            <div className="lg:col-span-6">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
                  <div>
                    <p className="text-xs font-mono text-slate-500">PRATINJAU RUANG KERJA</p>
                    <p className="font-display text-base font-semibold text-[#0F172A]">
                      Ringkasan Semester Aktif · Teknik Informatika
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[#2563EB] font-semibold">Skala 4.00</span>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-[11px] text-slate-500">IPK Kumulatif</p>
                    <p className="mt-1 font-mono text-xl font-bold text-[#172554] tabular-nums">
                      3.64
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-[11px] text-slate-500">Materi Terindeks</p>
                    <p className="mt-1 font-mono text-xl font-bold text-[#0F172A] tabular-nums">
                      PDF · DOCX
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-[11px] text-slate-500">Prioritas Tugas</p>
                    <p className="mt-1 font-mono text-xl font-bold text-[#2563EB] tabular-nums">
                      Otomatis
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                  <p className="text-xs font-semibold text-[#172554]">
                    Contoh Jawaban AI Terikat Dokumen
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    “Berdasarkan <span className="font-semibold text-[#0F172A]">Modul 03 · Halaman 3</span>, sebuah fungsi heuristik disebut <span className="font-mono text-[#172554]">admissible</span> jika tidak pernah melebihi biaya aktual menuju tujuan.”
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Modules Section */}
        <section id="fitur" className="border-t border-[#E2E8F0] bg-white py-14 lg:py-18">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-[#2563EB]">
                Ekosistem Terintegrasi
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
                Dirancang khusus untuk ritme belajar mahasiswa
              </h2>
              <p className="text-sm sm:text-base text-slate-600">
                Setiap fitur memisahkan pemrosesan AI generatif di server dari perhitungan akademik deterministik agar hasil tetap akurat dan dapat dipertanggungjawabkan.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {MODULES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <div
                    key={mod.title}
                    className="p-5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5"
                  >
                    <div className="w-9 h-9 rounded-lg bg-white border border-[#E2E8F0] text-[#172554] flex items-center justify-center">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <h3 className="font-display text-base font-semibold text-[#0F172A]">
                      {mod.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{mod.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Security & Academic Integrity Section */}
        <section id="keamanan" className="border-t border-[#E2E8F0] bg-[#F8FAFC] py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#172554]">
                Siap mulai semester ini dengan lebih terstruktur?
              </h2>
              <p className="text-sm text-slate-600">
                Masuk dengan akun mahasiswa Anda atau jelajahi ruang kerja demo Universitas Budi Luhur yang telah terisi data contoh mata kuliah dan materi.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate(authUser ? '/dashboard' : '/login')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold min-h-[44px]"
              >
                <span>{authUser ? 'Buka Dashboard' : 'Masuk / Daftar Akun'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p className="font-medium text-[#172554]">
            AcadeMate · Your Academic Journey, Powered by AI.
          </p>
          <p>Fokus awal mahasiswa Universitas Budi Luhur · Pemrosesan AI berbasis server</p>
        </div>
      </footer>
    </div>
  );
}
