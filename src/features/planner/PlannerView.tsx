import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { prioritizeAssignments } from '../../lib/planner';
import type {
  Assignment,
  AssignmentStatus,
  Course,
  StudySession,
} from '../../types/academic';

interface PlannerViewProps {
  courses: Course[];
  assignments: Assignment[];
  studySessions: StudySession[];
  onAddAssignment: (item: Omit<Assignment, 'id' | 'createdAt'>) => void;
  onUpdateAssignmentStatus: (id: string, status: AssignmentStatus) => void;
  onDeleteAssignment: (id: string) => void;
  onAddCourse: (course: Omit<Course, 'id'>) => void;
  onDeleteCourse: (courseId: string) => void;
  onAddStudySession: (session: Omit<StudySession, 'id'>) => void;
  onToggleStudySession: (id: string) => void;
  onDeleteStudySession: (id: string) => void;
}

type PlannerTab = 'assignments' | 'schedule' | 'study';

export function PlannerView({
  courses,
  assignments,
  studySessions,
  onAddAssignment,
  onUpdateAssignmentStatus,
  onDeleteAssignment,
  onAddCourse,
  onDeleteCourse,
  onAddStudySession,
  onToggleStudySession,
  onDeleteStudySession,
}: PlannerViewProps) {
  const [activeTab, setActiveTab] = useState<PlannerTab>('assignments');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed'>('all');

  // Add assignment form state
  const [showAssignmentForm, setShowAssignmentForm] = useState(false);
  const [asgTitle, setAsgTitle] = useState('');
  const [asgCourseId, setAsgCourseId] = useState(courses[0]?.id ?? '');
  const [asgDueDate, setAsgDueDate] = useState('2026-12-06T23:59');
  const [asgType, setAsgType] = useState<Assignment['type']>('Tugas');
  const [asgImportance, setAsgImportance] = useState<1 | 2 | 3>(2);
  const [asgHours, setAsgHours] = useState(2);
  const [asgDesc, setAsgDesc] = useState('');

  // Add course form state
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [crsCode, setCrsCode] = useState('');
  const [crsName, setCrsName] = useState('');
  const [crsCredits, setCrsCredits] = useState(3);
  const [crsLecturer, setCrsLecturer] = useState('');
  const [crsRoom, setCrsRoom] = useState('');
  const [crsDay, setCrsDay] = useState<Course['dayOfWeek']>('Senin');
  const [crsStart, setCrsStart] = useState('08:00');
  const [crsEnd, setCrsEnd] = useState('10:30');

  // Add study session form state
  const [sesTitle, setSesTitle] = useState('');
  const [sesCourseId, setSesCourseId] = useState(courses[0]?.id ?? '');
  const [sesDate, setSesDate] = useState('2026-12-03');
  const [sesTime, setSesTime] = useState('19:00');
  const [sesMinutes, setSesMinutes] = useState(60);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const prioritized = useMemo(() => {
    const list = prioritizeAssignments(assignments, courses);
    return list.filter((item) => {
      if (statusFilter === 'active' && item.status === 'completed') return false;
      if (statusFilter === 'completed' && item.status !== 'completed') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const course = courseMap.get(item.courseId);
        return (
          item.title.toLowerCase().includes(q) ||
          (course?.name.toLowerCase().includes(q) ?? false) ||
          (course?.code.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [assignments, courses, statusFilter, searchQuery, courseMap]);

  const handleAssignmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!asgTitle.trim()) return;
    onAddAssignment({
      courseId: asgCourseId || courses[0]?.id || '',
      title: asgTitle.trim(),
      description: asgDesc.trim(),
      dueDate: new Date(asgDueDate).toISOString(),
      estimatedHours: Math.max(1, Number(asgHours) || 1),
      importance: asgImportance,
      type: asgType,
      status: 'todo',
    });
    setAsgTitle('');
    setAsgDesc('');
    setShowAssignmentForm(false);
  };

  const handleCourseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!crsCode.trim() || !crsName.trim()) return;
    onAddCourse({
      code: crsCode.trim().toUpperCase(),
      name: crsName.trim(),
      credits: Math.max(1, Math.min(6, Number(crsCredits) || 3)),
      lecturer: crsLecturer.trim() || 'Dosen Pengampu',
      room: crsRoom.trim() || 'Ruang Kuliah',
      dayOfWeek: crsDay,
      startTime: crsStart,
      endTime: crsEnd,
      semester: 5,
      colorToken: 'blue',
    });
    setCrsCode('');
    setCrsName('');
    setCrsLecturer('');
    setCrsRoom('');
    setShowCourseForm(false);
  };

  const handleStudySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sesTitle.trim()) return;
    onAddStudySession({
      courseId: sesCourseId || courses[0]?.id || '',
      title: sesTitle.trim(),
      scheduledDate: sesDate,
      startTime: sesTime,
      durationMinutes: Math.max(15, Number(sesMinutes) || 45),
      completed: false,
    });
    setSesTitle('');
  };

  return (
    <div className="space-y-6">
      {/* Segmented Navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 self-start" role="tablist">
          {[
            { id: 'assignments' as const, label: 'Tugas & Prioritas' },
            { id: 'schedule' as const, label: 'Jadwal & Mata Kuliah' },
            { id: 'study' as const, label: 'Study Planner' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap min-h-[38px] ${
                activeTab === tab.id
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'assignments' && (
          <button
            type="button"
            onClick={() => setShowAssignmentForm((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] text-white text-xs sm:text-sm font-medium min-h-[42px] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{showAssignmentForm ? 'Tutup Form' : 'Tambah Tugas'}</span>
          </button>
        )}

        {activeTab === 'schedule' && (
          <button
            type="button"
            onClick={() => setShowCourseForm((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] text-white text-xs sm:text-sm font-medium min-h-[42px] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{showCourseForm ? 'Tutup Form' : 'Tambah Mata Kuliah'}</span>
          </button>
        )}
      </div>

      {/* TAB 1: ASSIGNMENTS & SMART DEADLINE PRIORITIZATION */}
      {activeTab === 'assignments' && (
        <div className="space-y-5">
          {showAssignmentForm && (
            <form
              onSubmit={handleAssignmentSubmit}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
            >
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                Tugas atau Ujian Baru
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="asg-title" className="block text-xs font-medium text-slate-700 mb-1">
                    Judul Tugas / Ujian
                  </label>
                  <input
                    id="asg-title"
                    type="text"
                    required
                    value={asgTitle}
                    onChange={(e) => setAsgTitle(e.target.value)}
                    placeholder="Contoh: Laporan Praktikum Tree"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label htmlFor="asg-course" className="block text-xs font-medium text-slate-700 mb-1">
                    Mata Kuliah
                  </label>
                  <select
                    id="asg-course"
                    value={asgCourseId}
                    onChange={(e) => setAsgCourseId(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="asg-due" className="block text-xs font-medium text-slate-700 mb-1">
                    Tenggat Waktu
                  </label>
                  <input
                    id="asg-due"
                    type="datetime-local"
                    required
                    value={asgDueDate}
                    onChange={(e) => setAsgDueDate(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono"
                  />
                </div>

                <div>
                  <label htmlFor="asg-type" className="block text-xs font-medium text-slate-700 mb-1">
                    Kategori
                  </label>
                  <select
                    id="asg-type"
                    value={asgType}
                    onChange={(e) => setAsgType(e.target.value as Assignment['type'])}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
                  >
                    <option value="Tugas">Tugas</option>
                    <option value="Kuis">Kuis</option>
                    <option value="Proyek">Proyek</option>
                    <option value="UTS">UTS</option>
                    <option value="UAS">UAS</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="asg-importance" className="block text-xs font-medium text-slate-700 mb-1">
                    Bobot Kepentingan
                  </label>
                  <select
                    id="asg-importance"
                    value={asgImportance}
                    onChange={(e) => setAsgImportance(Number(e.target.value) as 1 | 2 | 3)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
                  >
                    <option value={1}>Normal (1)</option>
                    <option value={2}>Penting (2)</option>
                    <option value={3}>Kritis / Ujian Besar (3)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="asg-hours" className="block text-xs font-medium text-slate-700 mb-1">
                    Estimasi Jam Kerja
                  </label>
                  <input
                    id="asg-hours"
                    type="number"
                    min={1}
                    max={40}
                    value={asgHours}
                    onChange={(e) => setAsgHours(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="asg-desc" className="block text-xs font-medium text-slate-700 mb-1">
                  Catatan Singkat (Opsional)
                </label>
                <input
                  id="asg-desc"
                  type="text"
                  value={asgDesc}
                  onChange={(e) => setAsgDesc(e.target.value)}
                  placeholder="Instruksi pengumpulan atau bab terkait..."
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAssignmentForm(false)}
                  className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium"
                >
                  Simpan Tugas
                </button>
              </div>
            </form>
          )}

          {/* Filter & Search Bar */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                aria-label="Cari tugas atau mata kuliah"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul tugas atau kode mata kuliah..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
              />
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              {[
                { id: 'all' as const, label: 'Semua' },
                { id: 'active' as const, label: 'Aktif' },
                { id: 'completed' as const, label: 'Selesai' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium min-h-[34px] ${
                    statusFilter === f.id ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Responsive Assignment List (Card-based across mobile & crisp rows on desktop) */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            {prioritized.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-medium text-[#0F172A]">
                  Tidak ada tugas yang sesuai filter
                </p>
                <p className="text-xs text-slate-500">
                  Tambahkan tugas baru atau ubah kata kunci pencarian.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#E2E8F0]">
                {prioritized.map((item) => {
                  const course = courseMap.get(item.courseId);
                  const isDone = item.status === 'completed';
                  return (
                    <li
                      key={item.id}
                      className="p-4 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateAssignmentStatus(item.id, isDone ? 'todo' : 'completed')
                          }
                          aria-label={
                            isDone
                              ? `Buka kembali "${item.title}"`
                              : `Selesaikan "${item.title}"`
                          }
                          className={`mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 min-h-[24px] ${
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
                            {course ? `${course.code} ${course.name}` : 'Umum'} · {item.type} ·{' '}
                            {item.estimatedHours} jam · Prioritas{' '}
                            <span className="font-semibold text-[#172554]">
                              {isDone ? 'Selesai' : item.priorityLevel.toUpperCase()}
                            </span>
                          </p>
                          {item.description && (
                            <p className="mt-1 text-xs text-slate-600">{item.description}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 pl-9 sm:pl-0 shrink-0">
                        <div className="sm:text-right">
                          <p
                            className={`text-xs font-mono font-medium tabular-nums ${
                              isDone
                                ? 'text-teal-700'
                                : item.deadlineSeverity === 'overdue'
                                  ? 'text-[#EF4444]'
                                  : item.deadlineSeverity === 'urgent'
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                            }`}
                          >
                            {isDone ? 'Selesai' : item.deadlineLabel}
                          </p>
                          <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                            Skor {item.urgencyScore}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteAssignment(item.id)}
                          aria-label={`Hapus tugas ${item.title}`}
                          className="p-2 rounded-lg text-slate-400 hover:text-[#EF4444] hover:bg-red-50 min-w-[40px] min-h-[40px] flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: COURSES & WEEKLY SCHEDULE */}
      {activeTab === 'schedule' && (
        <div className="space-y-5">
          {showCourseForm && (
            <form
              onSubmit={handleCourseSubmit}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
            >
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                Tambah Mata Kuliah Semester Aktif
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label htmlFor="crs-code" className="block text-xs font-medium text-slate-700 mb-1">
                    Kode MK
                  </label>
                  <input
                    id="crs-code"
                    required
                    value={crsCode}
                    onChange={(e) => setCrsCode(e.target.value)}
                    placeholder="TI506"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="crs-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Mata Kuliah
                  </label>
                  <input
                    id="crs-name"
                    required
                    value={crsName}
                    onChange={(e) => setCrsName(e.target.value)}
                    placeholder="Pembelajaran Mesin"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="crs-sks" className="block text-xs font-medium text-slate-700 mb-1">
                    SKS
                  </label>
                  <input
                    id="crs-sks"
                    type="number"
                    min={1}
                    max={6}
                    value={crsCredits}
                    onChange={(e) => setCrsCredits(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="crs-day" className="block text-xs font-medium text-slate-700 mb-1">
                    Hari
                  </label>
                  <select
                    id="crs-day"
                    value={crsDay}
                    onChange={(e) => setCrsDay(e.target.value as Course['dayOfWeek'])}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
                  >
                    {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="crs-start" className="block text-xs font-medium text-slate-700 mb-1">
                    Jam Mulai
                  </label>
                  <input
                    id="crs-start"
                    type="time"
                    value={crsStart}
                    onChange={(e) => setCrsStart(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="crs-end" className="block text-xs font-medium text-slate-700 mb-1">
                    Jam Selesai
                  </label>
                  <input
                    id="crs-end"
                    type="time"
                    value={crsEnd}
                    onChange={(e) => setCrsEnd(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="crs-room" className="block text-xs font-medium text-slate-700 mb-1">
                    Ruangan / Lab
                  </label>
                  <input
                    id="crs-room"
                    value={crsRoom}
                    onChange={(e) => setCrsRoom(e.target.value)}
                    placeholder="R. 405 · Unit 4"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCourseForm(false)}
                  className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium"
                >
                  Simpan Mata Kuliah
                </button>
              </div>
            </form>
          )}

          {/* Desktop Table + Mobile Card List */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Kode</th>
                    <th className="py-3 px-4">Mata Kuliah</th>
                    <th className="py-3 px-4 text-right">SKS</th>
                    <th className="py-3 px-4">Jadwal</th>
                    <th className="py-3 px-4">Ruangan</th>
                    <th className="py-3 px-4">Dosen</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {courses.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#172554]">
                        {c.code}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#0F172A]">{c.name}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{c.credits}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 font-mono tabular-nums">
                        {c.dayOfWeek}, {c.startTime}–{c.endTime}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{c.room}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{c.lecturer}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteCourse(c.id)}
                          aria-label={`Hapus mata kuliah ${c.name}`}
                          className="p-1.5 rounded text-slate-400 hover:text-[#EF4444]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <ul className="md:hidden divide-y divide-[#E2E8F0]">
              {courses.map((c) => (
                <li key={c.id} className="p-4 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-[#172554]">
                      {c.code} · {c.credits} SKS
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[#0F172A]">{c.name}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      {c.dayOfWeek}, {c.startTime}–{c.endTime} · {c.room}
                    </p>
                    <p className="text-xs text-slate-500">{c.lecturer}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteCourse(c.id)}
                    aria-label={`Hapus ${c.name}`}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-[#EF4444]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* TAB 3: STUDY PLANNER */}
      {activeTab === 'study' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleStudySubmit}
            className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
          >
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Jadwalkan Blok Belajar Mandiri
            </h3>
            <div>
              <label htmlFor="ses-title" className="block text-xs font-medium text-slate-700 mb-1">
                Fokus Belajar
              </label>
              <input
                id="ses-title"
                required
                value={sesTitle}
                onChange={(e) => setSesTitle(e.target.value)}
                placeholder="Review Bab 3 & Latihan Soal"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ses-course" className="block text-xs font-medium text-slate-700 mb-1">
                Mata Kuliah
              </label>
              <select
                id="ses-course"
                value={sesCourseId}
                onChange={(e) => setSesCourseId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="ses-date" className="block text-xs font-medium text-slate-700 mb-1">
                  Tanggal
                </label>
                <input
                  id="ses-date"
                  type="date"
                  value={sesDate}
                  onChange={(e) => setSesDate(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label htmlFor="ses-time" className="block text-xs font-medium text-slate-700 mb-1">
                  Mulai
                </label>
                <input
                  id="ses-time"
                  type="time"
                  value={sesTime}
                  onChange={(e) => setSesTime(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label htmlFor="ses-dur" className="block text-xs font-medium text-slate-700 mb-1">
                  Durasi (mnt)
                </label>
                <input
                  id="ses-dur"
                  type="number"
                  min={15}
                  max={240}
                  step={15}
                  value={sesMinutes}
                  onChange={(e) => setSesMinutes(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium min-h-[44px]"
            >
              Simpan Sesi Belajar
            </button>
          </form>

          <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                Rencana Belajar Terjadwal ({studySessions.length})
              </h3>
            </div>
            {studySessions.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                Belum ada sesi belajar terjadwal.
              </p>
            ) : (
              <ul className="divide-y divide-[#E2E8F0]">
                {studySessions.map((ses) => {
                  const course = courseMap.get(ses.courseId);
                  return (
                    <li
                      key={ses.id}
                      className="px-5 py-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleStudySession(ses.id)}
                          aria-label={`Tandai sesi ${ses.title}`}
                          className={`mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${
                            ses.completed
                              ? 'bg-[#14B8A6] border-[#14B8A6] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {ses.completed && <CheckCircle2 className="w-4 h-4" />}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-semibold ${
                              ses.completed ? 'line-through text-slate-400' : 'text-[#0F172A]'
                            }`}
                          >
                            {ses.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 flex items-center gap-1.5">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>
                              {course?.code ?? 'Umum'} · {ses.scheduledDate} {ses.startTime} ·{' '}
                              {ses.durationMinutes} menit
                            </span>
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteStudySession(ses.id)}
                        aria-label={`Hapus sesi ${ses.title}`}
                        className="p-2 text-slate-400 hover:text-[#EF4444] min-w-[40px] min-h-[40px] flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
