import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  Sparkles,
} from 'lucide-react';
import { calculateCumulativeGpa, generateDeterministicStudyRecommendations } from '../../lib/gpa';
import { prioritizeAssignments } from '../../lib/planner';
import type {
  Assignment,
  Course,
  MaterialDocument,
  NavSection,
  SemesterRecord,
  StudentProfile,
  StudySession,
} from '../../types/academic';

interface DashboardViewProps {
  profile: StudentProfile;
  courses: Course[];
  assignments: Assignment[];
  studySessions: StudySession[];
  documents: MaterialDocument[];
  semesters: SemesterRecord[];
  onNavigate: (section: NavSection) => void;
  onToggleAssignment: (id: string, currentStatus: Assignment['status']) => void;
  onAskAiAboutCourse: (courseId: string) => void;
}

export function DashboardView({
  profile,
  courses,
  assignments,
  studySessions,
  documents,
  semesters,
  onNavigate,
  onToggleAssignment,
  onAskAiAboutCourse,
}: DashboardViewProps) {
  const gpaSummary = useMemo(() => calculateCumulativeGpa(semesters), [semesters]);
  const prioritized = useMemo(
    () => prioritizeAssignments(assignments, courses),
    [assignments, courses]
  );
  const activeAssignments = prioritized.filter((a) => a.status !== 'completed');
  const completedCount = assignments.length - activeAssignments.length;
  const totalSksSemesterIni = courses.reduce((sum, c) => sum + c.credits, 0);
  const recommendations = useMemo(
    () => generateDeterministicStudyRecommendations(semesters, assignments, profile.targetIpk),
    [semesters, assignments, profile.targetIpk]
  );

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  return (
    <div className="space-y-6">
      {/* Greeting & Academic Context Header */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500">
            {profile.university} · {profile.faculty} · {profile.studyProgram}
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A]">
            Selamat belajar, {profile.name}
          </h2>
          <p className="text-sm text-slate-600 max-w-2xl">
            Semester {profile.currentSemester} aktif dengan {courses.length} mata kuliah ({totalSksSemesterIni} SKS) dan{' '}
            {activeAssignments.length} tugas yang perlu diprioritaskan.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 shrink-0 w-full md:w-auto">
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] text-white text-sm font-medium transition-colors min-h-[44px] whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Tanya AI Assistant</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('materials')}
            className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[#0F172A] text-xs sm:text-sm font-medium transition-colors min-h-[44px] whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
            <span>Ringkas Dokumen</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('scanner')}
            className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[#0F172A] text-xs sm:text-sm font-medium transition-colors min-h-[44px] whitespace-nowrap"
          >
            <Camera className="w-4 h-4 text-[#14B8A6] shrink-0" aria-hidden="true" />
            <span>Scan Catatan</span>
          </button>
        </div>
      </section>

      {/* 4-Column KPI Row (Tabular Numerals, Single-Elevation Flat Cards) */}
      <section aria-label="Ringkasan Metrik Akademik" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">IPK Kumulatif</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#172554] tabular-nums">
            {gpaSummary.ipk.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-slate-500 leading-snug">
            {gpaSummary.standingLabel} · Target {profile.targetIpk.toFixed(2)}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">SKS Lulus & Aktif</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#0F172A] tabular-nums">
            {gpaSummary.totalSks}
            <span className="text-sm font-normal text-slate-400"> +{totalSksSemesterIni}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {semesters.length} semester tercatat · {courses.length} matkul aktif
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Prioritas Tugas</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#0F172A] tabular-nums">
            {activeAssignments.length}
            <span className="text-sm font-normal text-slate-400"> aktif</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {completedCount} selesai ·{' '}
            {activeAssignments.filter((a) => a.deadlineSeverity === 'urgent' || a.deadlineSeverity === 'overdue').length} mendesak
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Materi Terindeks RAG</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#0F172A] tabular-nums">
            {documents.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {documents.reduce((acc, d) => acc + d.chunks.length, 0)} segmen siap tanya jawab
          </p>
        </div>
      </section>

      {/* Main 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Smart Deadline Prioritization */}
        <section className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-xl">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                Prioritas Tugas & Deadline
              </h3>
              <p className="text-xs text-slate-500">
                Diurutkan secara deterministik berdasarkan tenggat, bobot evaluasi, dan SKS
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 min-h-[36px]"
            >
              <span>Kelola Semua</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {prioritized.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600">Belum ada tugas tercatat.</p>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="mt-3 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium"
              >
                Tambah Tugas Pertama
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#E2E8F0]">
              {prioritized.slice(0, 5).map((item) => {
                const course = courseMap.get(item.courseId);
                const isDone = item.status === 'completed';
                const statusColor = isDone
                  ? 'text-teal-700'
                  : item.deadlineSeverity === 'overdue'
                    ? 'text-[#EF4444]'
                    : item.deadlineSeverity === 'urgent'
                      ? 'text-amber-700'
                      : 'text-slate-600';

                return (
                  <li
                    key={item.id}
                    className="px-5 py-4 flex items-start justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleAssignment(item.id, item.status)}
                        aria-label={
                          isDone
                            ? `Tandai "${item.title}" belum selesai`
                            : `Tandai "${item.title}" selesai`
                        }
                        className={`mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          isDone
                            ? 'bg-[#14B8A6] border-[#14B8A6] text-white'
                            : 'border-slate-300 bg-white hover:border-[#2563EB]'
                        }`}
                      >
                        {isDone && <CheckCircle2 className="w-4 h-4" />}
                      </button>

                      <div className="min-w-0">
                        <p
                          className={`text-sm font-semibold ${
                            isDone ? 'line-through text-slate-400' : 'text-[#0F172A]'
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {course ? `${course.code} ${course.name}` : 'Mata Kuliah'} · {item.type} ·{' '}
                          Estimasi {item.estimatedHours} jam
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className={`text-xs font-medium font-mono tabular-nums ${statusColor}`}>
                        {isDone ? 'Selesai' : item.deadlineLabel}
                      </p>
                      {!isDone && (
                        <p className="mt-0.5 text-[11px] text-slate-400 font-mono tabular-nums">
                          Skor urgensi {item.urgencyScore}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right Column: Schedule & Deterministic Recommendations */}
        <div className="xl:col-span-5 space-y-6">
          <section className="bg-white border border-[#E2E8F0] rounded-xl">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                <h3 className="font-display text-base font-semibold text-[#0F172A]">
                  Jadwal Perkuliahan & Sesi Belajar
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
              >
                Lihat Jadwal
              </button>
            </div>

            <ul className="divide-y divide-[#E2E8F0]">
              {courses.slice(0, 4).map((course) => (
                <li
                  key={course.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">
                      {course.code} · {course.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {course.dayOfWeek}, {course.startTime}–{course.endTime} · {course.room}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAskAiAboutCourse(course.id)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#172554] hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[34px]"
                  >
                    Tanya AI
                  </button>
                </li>
              ))}
            </ul>

            {studySessions.length > 0 && (
              <div className="px-5 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] rounded-b-xl flex items-center justify-between text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#8B5CF6]" aria-hidden="true" />
                  Sesi belajar terdekat: {studySessions[0].title}
                </span>
                <span className="font-mono tabular-nums text-slate-500">
                  {studySessions[0].durationMinutes} mnt
                </span>
              </div>
            )}
          </section>

          <section className="bg-white border border-[#E2E8F0] rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#172554]" aria-hidden="true" />
                <h3 className="font-display text-base font-semibold text-[#0F172A]">
                  Rekomendasi Strategi Belajar
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('gpa')}
                className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
              >
                Simulasi IPK
              </button>
            </div>
            <ul className="space-y-3">
              {recommendations.map((rec) => (
                <li key={rec.id} className="pt-3 border-t border-[#E2E8F0] first:pt-0 first:border-t-0">
                  <p className="text-sm font-semibold text-[#0F172A]">{rec.title}</p>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{rec.rationale}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {/* Quick Materials Strip */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Materi Tersimpan & Siap Dirangkum
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('materials')}
            className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
          >
            Buka Pustaka Materi
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.slice(0, 3).map((doc) => (
            <button
              key={doc.id}
              type="button"
              onClick={() => onNavigate('materials')}
              className="text-left p-4 rounded-lg border border-[#E2E8F0] hover:border-[#2563EB]/50 hover:bg-slate-50/50 transition-colors"
            >
              <p className="text-xs text-slate-500 font-mono uppercase">
                {doc.fileType} · {doc.pageCount} halaman/slide · {doc.chunks.length} segmen
              </p>
              <p className="mt-1.5 text-sm font-semibold text-[#0F172A] line-clamp-1">
                {doc.title}
              </p>
              <p className="mt-1 text-xs text-slate-500 truncate">{doc.fileName}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
