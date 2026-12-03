import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  FileCode2,
  Link2,
  RotateCcw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { calculateCumulativeGpa } from '../../lib/gpa';
import { activeLmsAdapters, ManualLmsAdapter } from '../../lib/lmsAdapter';
import type {
  Assignment,
  Course,
  MaterialDocument,
  SemesterRecord,
  StudentProfile,
} from '../../types/academic';

interface ProfileAndDocsViewProps {
  profile: StudentProfile;
  courses: Course[];
  assignments: Assignment[];
  documents: MaterialDocument[];
  semesters: SemesterRecord[];
  onUpdateProfile: (patch: Partial<StudentProfile>) => void;
  onImportLmsData: (courses: Course[], assignments: Assignment[]) => void;
  onResetWorkspace: () => void;
}

const DOC_TABS = [
  { slug: 'prd', label: 'PRD' },
  { slug: 'srs', label: 'SRS' },
  { slug: 'sad', label: 'SAD' },
  { slug: 'erd', label: 'ERD & DB' },
  { slug: 'api', label: 'API Spec' },
  { slug: 'design', label: 'UI/UX' },
  { slug: 'status', label: 'Project Status' },
  { slug: 'changelog', label: 'Changelog' },
];

export function ProfileAndDocsView({
  profile,
  courses,
  assignments,
  documents,
  semesters,
  onUpdateProfile,
  onImportLmsData,
  onResetWorkspace,
}: ProfileAndDocsViewProps) {
  const [nameInput, setNameInput] = useState(profile.name);
  const [nimInput, setNimInput] = useState(profile.nim);
  const [programInput, setProgramInput] = useState(profile.studyProgram);
  const [profileSaved, setProfileSaved] = useState(false);

  const [lmsJsonInput, setLmsJsonInput] = useState(
    JSON.stringify(
      {
        courses: [
          {
            id: 'crs-lms-import',
            code: 'TI508',
            name: 'Sistem Terdistribusi',
            credits: 3,
            lecturer: 'Dr. Andi Wijaya, M.Kom',
            room: 'R. 406 · Unit 4',
            dayOfWeek: 'Sabtu',
            startTime: '09:00',
            endTime: '11:30',
            semester: 5,
            colorToken: 'teal',
          },
        ],
        assignments: [],
      },
      null,
      2
    )
  );
  const [lmsMessage, setLmsMessage] = useState<string | null>(null);
  const [lmsError, setLmsError] = useState<string | null>(null);

  const [activeDocSlug, setActiveDocSlug] = useState('prd');
  const [docContent, setDocContent] = useState<string>('Memuat dokumentasi...');
  const [docPath, setDocPath] = useState<string>('');

  useEffect(() => {
    let active = true;
    fetch(`/api/docs/${activeDocSlug}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setDocContent(data.content ?? data.error ?? 'Dokumen kosong.');
        setDocPath(data.path ?? '');
      })
      .catch(() => {
        if (active) setDocContent('Gagal memuat berkas dokumentasi.');
      });
    return () => {
      active = false;
    };
  }, [activeDocSlug]);

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      name: nameInput.trim() || profile.name,
      nim: nimInput.trim() || profile.nim,
      studyProgram: programInput.trim() || profile.studyProgram,
    });
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  const handleManualLmsImport = () => {
    setLmsError(null);
    setLmsMessage(null);
    try {
      const adapter = new ManualLmsAdapter();
      const payload = adapter.parseImportJson(lmsJsonInput);
      onImportLmsData(payload.courses, payload.assignments);
      setLmsMessage(
        `Berhasil mengimpor ${payload.courses.length} mata kuliah dan ${payload.assignments.length} tugas melalui Manual LMS Adapter.`
      );
    } catch (err: unknown) {
      setLmsError(err instanceof Error ? err.message : 'Gagal mengimpor JSON LMS.');
    }
  };

  const handleExportStudyReport = () => {
    const gpa = calculateCumulativeGpa(semesters);
    const completedAssignments = assignments.filter((a) => a.status === 'completed').length;
    const report = [
      `# Laporan Studi AcadeMate — ${profile.name} (${profile.nim})`,
      `Universitas: ${profile.university} · ${profile.faculty} · ${profile.studyProgram}`,
      `Tanggal Ekspor: ${new Date().toISOString().slice(0, 10)}`,
      '',
      `## Ringkasan Akademik`,
      `- IPK Kumulatif: ${gpa.ipk.toFixed(2)} (${gpa.standingLabel})`,
      `- Total SKS Lulus: ${gpa.passedSks} / ${gpa.totalSks} SKS`,
      `- Mata Kuliah Semester Aktif: ${courses.length}`,
      `- Tugas Selesai: ${completedAssignments} / ${assignments.length}`,
      `- Materi Tersimpan Offline: ${documents.filter((d) => d.offlineSaved).length} / ${documents.length}`,
      '',
      `## Daftar Mata Kuliah Aktif`,
      ...courses.map(
        (c) => `- ${c.code} · ${c.name} (${c.credits} SKS) — ${c.dayOfWeek} ${c.startTime}-${c.endTime}`
      ),
    ].join('\n');

    const blob = new Blob([report], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AcadeMate_StudyReport_${profile.nim}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Student Profile & Offline Study Report */}
        <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#172554]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Profil Mahasiswa
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {documents.filter((d) => d.offlineSaved).length} materi offline
            </span>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-3.5">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 mb-1">
                Nama Lengkap
              </label>
              <input
                id="prof-name"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prof-nim" className="block text-xs font-medium text-slate-700 mb-1">
                  NIM
                </label>
                <input
                  id="prof-nim"
                  value={nimInput}
                  onChange={(e) => setNimInput(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="prof-prog" className="block text-xs font-medium text-slate-700 mb-1">
                  Program Studi
                </label>
                <input
                  id="prof-prog"
                  value={programInput}
                  onChange={(e) => setProgramInput(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] text-white text-xs sm:text-sm font-medium min-h-[40px]"
              >
                Simpan Profil
              </button>
              {profileSaved && (
                <span className="text-xs text-teal-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Tersimpan
                </span>
              )}
            </div>
          </form>

          <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleExportStudyReport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 text-xs font-medium text-[#0F172A] min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Export Study Report (.MD)</span>
            </button>

            <a
              href="/api/account/backup"
              download
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 text-xs font-medium text-[#0F172A] min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>Backup Data (.JSON)</span>
            </a>

            {profile.authProvider === 'campus_demo' && (
              <button
                type="button"
                onClick={onResetWorkspace}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 text-xs font-medium text-slate-600 min-h-[40px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Data Demo</span>
              </button>
            )}
          </div>
        </section>

        {/* Campus LMS Adapter Architecture */}
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Arsitektur Integrasi LMS Kampus
            </h2>
          </div>

          <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-start gap-2.5 text-xs text-slate-700">
            <ShieldCheck className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              Kebijakan Privasi: AcadeMate tidak pernah melakukan scraping portal tanpa izin dan tidak pernah meminta atau menyimpan kata sandi LMS mahasiswa.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeLmsAdapters.map((adapter) => {
              const status = adapter.getStatus();
              return (
                <div
                  key={adapter.id}
                  className="p-3.5 rounded-lg border border-[#E2E8F0] space-y-1.5"
                >
                  <p className="text-xs font-semibold text-[#172554]">
                    {adapter.name}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">
                    {status.connected ? 'Status: Aktif (MVP)' : 'Status: Menunggu Akses Resmi Kampus'}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">{status.message}</p>
                </div>
              );
            })}
          </div>

          <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
            <label htmlFor="lms-json-import" className="block text-xs font-medium text-slate-700">
              Impor Data Terstruktur (Manual LMS Adapter JSON)
            </label>
            <textarea
              id="lms-json-import"
              rows={5}
              value={lmsJsonInput}
              onChange={(e) => setLmsJsonInput(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs font-mono text-[#0F172A]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleManualLmsImport}
                className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium min-h-[38px]"
              >
                Impor via Manual Adapter
              </button>
              {lmsMessage && <p className="text-xs text-teal-700">{lmsMessage}</p>}
              {lmsError && <p className="text-xs text-red-700">{lmsError}</p>}
            </div>
          </div>
        </section>
      </div>

      {/* Engineering Documentation Viewer (/docs/*) */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#172554]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Dokumentasi Rekayasa & Arsitektur AcadeMate
              </h2>
              <p className="text-xs text-slate-500 font-mono">{docPath || 'docs/'}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {DOC_TABS.map((tab) => (
              <button
                key={tab.slug}
                type="button"
                onClick={() => setActiveDocSlug(tab.slug)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap min-h-[34px] ${
                  activeDocSlug === tab.slug
                    ? 'bg-[#172554] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 bg-[#F8FAFC] max-h-[420px] overflow-y-auto">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-3">
            <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="font-mono">{docPath}</span>
          </div>
          <pre className="whitespace-pre-wrap font-mono text-xs text-[#0F172A] leading-relaxed">
            {docContent}
          </pre>
        </div>
      </section>
    </div>
  );
}
