import React, { useMemo, useState } from 'react';
import { Calculator, Info, Plus, Trash2, TrendingUp } from 'lucide-react';
import {
  UBL_DEFAULT_GRADE_SCALE,
  calculateCumulativeGpa,
  calculateSemesterGpa,
  generateDeterministicStudyRecommendations,
  getGradePoints,
  simulateTargetGpa,
} from '../../lib/gpa';
import type {
  Assignment,
  GradeEntry,
  GradeLetter,
  SemesterRecord,
} from '../../types/academic';

interface GpaAnalyticsViewProps {
  semesters: SemesterRecord[];
  assignments: Assignment[];
  targetIpk: number;
  onUpdateTargetIpk: (val: number) => void;
  onAddSemester: (semesterNumber: number, label: string) => string;
  onAddGrade: (semesterId: string, entry: Omit<GradeEntry, 'id'>) => void;
  onUpdateGrade: (semesterId: string, entryId: string, patch: Partial<GradeEntry>) => void;
  onDeleteGrade: (semesterId: string, entryId: string) => void;
}

export function GpaAnalyticsView({
  semesters,
  assignments,
  targetIpk,
  onUpdateTargetIpk,
  onAddSemester,
  onAddGrade,
  onUpdateGrade,
  onDeleteGrade,
}: GpaAnalyticsViewProps) {
  const [selectedSemId, setSelectedSemId] = useState<string>(
    () => semesters[semesters.length - 1]?.id ?? ''
  );
  const [plannedNextSks, setPlannedNextSks] = useState(20);
  const [simTargetIpk, setSimTargetIpk] = useState(targetIpk);
  const [activeChartIdx, setActiveChartIdx] = useState<number | null>(null);

  // Add grade form state
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [credits, setCredits] = useState(3);
  const [grade, setGrade] = useState<GradeLetter>('A');

  const cumulative = useMemo(() => calculateCumulativeGpa(semesters), [semesters]);
  const activeSemester = useMemo(
    () => semesters.find((s) => s.id === selectedSemId) ?? semesters[0] ?? null,
    [semesters, selectedSemId]
  );
  const activeSemStats = useMemo(
    () => calculateSemesterGpa(activeSemester?.courses ?? []),
    [activeSemester]
  );
  const simulation = useMemo(
    () =>
      simulateTargetGpa({
        currentIpk: cumulative.ipk,
        completedSks: cumulative.totalSks,
        targetIpk: simTargetIpk,
        plannedSks: plannedNextSks,
      }),
    [cumulative.ipk, cumulative.totalSks, simTargetIpk, plannedNextSks]
  );
  const recommendations = useMemo(
    () => generateDeterministicStudyRecommendations(semesters, assignments, simTargetIpk),
    [semesters, assignments, simTargetIpk]
  );

  const handleAddGrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSemester || !courseCode.trim() || !courseName.trim()) return;
    onAddGrade(activeSemester.id, {
      courseCode: courseCode.trim().toUpperCase(),
      courseName: courseName.trim(),
      credits: Math.max(1, Math.min(6, Number(credits) || 3)),
      grade,
    });
    setCourseCode('');
    setCourseName('');
  };

  const handleCreateNextSemester = () => {
    const nextNum =
      semesters.length > 0
        ? Math.max(...semesters.map((s) => s.semesterNumber)) + 1
        : 1;
    const newId = onAddSemester(nextNum, `Semester ${nextNum}`);
    setSelectedSemId(newId);
  };

  // Responsive combined SVG chart points (Y-axis strictly 0.00 - 4.00)
  const chartPoints = cumulative.semesterBreakdown;
  const svgW = 580;
  const svgH = 252;
  const padLeft = 42;
  const padRight = 28;
  const padTop = 24;
  const padBottom = 32;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;

  const getPointX = (idx: number) =>
    chartPoints.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (chartPoints.length - 1)) * plotW;

  const getPointY = (val: number) => {
    const clamped = Math.max(0, Math.min(4.0, val));
    return padTop + plotH - (clamped / 4.0) * plotH;
  };

  const inspectedIdx =
    activeChartIdx !== null && activeChartIdx >= 0 && activeChartIdx < chartPoints.length
      ? activeChartIdx
      : chartPoints.length > 0
        ? chartPoints.length - 1
        : null;
  const inspectedPoint = inspectedIdx !== null ? chartPoints[inspectedIdx] : null;

  return (
    <div className="space-y-6">
      {/* Official Scale Verification Banner */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600">
        <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">
          Seluruh perhitungan IPS, IPK, dan simulasi target dihitung secara deterministik oleh modul matematika teruji (bukan LLM), menggunakan skala bobot 4.00 standar (
          <span className="font-mono text-[#172554]">A=4.00, A-=3.75, B+=3.50, B=3.00, B-=2.75, C+=2.50, C=2.00, D=1.00, E=0.00</span>
          ). Verifikasi kesesuaian dengan KRS/KHS resmi Universitas Budi Luhur.
        </p>
      </div>

      {/* Top KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">IPK Kumulatif</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#172554] tabular-nums">
            {cumulative.ipk.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{cumulative.standingLabel}</p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Total SKS Lulus</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#0F172A] tabular-nums">
            {cumulative.passedSks}
            <span className="text-sm font-normal text-slate-400"> / {cumulative.totalSks}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Akumulasi seluruh semester</p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            IPS {activeSemester ? `Sem ${activeSemester.semesterNumber}` : ''}
          </p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#2563EB] tabular-nums">
            {activeSemStats.ips.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{activeSemStats.totalSks} SKS pada semester ini</p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Proyeksi Maksimal</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#14B8A6] tabular-nums">
            {simulation.maxPossibleIpk.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Jika {plannedNextSks} SKS berikutnya seluruhnya A
          </p>
        </div>
      </section>

      {/* Combined IPS & IPK Trajectory Chart & Target IPK Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Grafik Gabungan IPS & IPK Kumulatif
              </h2>
            </div>
            {/* Explicit Legend for Both Series */}
            <div className="flex flex-wrap items-center gap-4 text-xs" aria-label="Legenda grafik">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#0F172A]">
                <span className="w-3 h-0.5 bg-[#2563EB] inline-block" aria-hidden="true" />
                <span className="w-2 h-2 rounded-full bg-[#2563EB] inline-block" aria-hidden="true" />
                <span>IPS Semester</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#0F172A]">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-[#14B8A6] inline-block" aria-hidden="true" />
                <span className="w-2 h-2 bg-[#14B8A6] rotate-45 inline-block" aria-hidden="true" />
                <span>IPK Kumulatif</span>
              </span>
            </div>
          </div>

          {chartPoints.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">
              Tambahkan semester untuk melihat tren IPS dan IPK kumulatif.
            </p>
          ) : (
            <div className="space-y-3">
              {/* Interactive Tooltip Readout Bar (Works consistently on both Desktop hover & Mobile tap) */}
              {inspectedPoint && (
                <div
                  role="status"
                  aria-live="polite"
                  className="px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-[#0F172A]">
                    {inspectedPoint.label} · {inspectedPoint.sks} SKS semester
                  </span>
                  <div className="flex items-center gap-4 font-mono tabular-nums">
                    <span className="text-[#2563EB] font-semibold">
                      IPS: {inspectedPoint.ips.toFixed(2)}
                    </span>
                    <span className="text-teal-700 font-semibold">
                      IPK: {inspectedPoint.cumulativeIpk.toFixed(2)} ({inspectedPoint.cumulativeSks} SKS)
                    </span>
                  </div>
                </div>
              )}

              <div className="w-full">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="w-full h-auto"
                  role="img"
                  aria-label="Grafik garis gabungan IPS per semester dan IPK kumulatif skala 0 sampai 4"
                >
                  {/* Y-axis 0.00 - 4.00 gridlines */}
                  {[0, 1, 2, 3, 4].map((val) => {
                    const y = getPointY(val);
                    return (
                      <g key={val}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={svgW - padRight}
                          y2={y}
                          stroke={val === 0 ? '#CBD5E1' : '#E2E8F0'}
                          strokeDasharray={val === 0 ? undefined : '3 3'}
                        />
                        <text
                          x={padLeft - 8}
                          y={y + 4}
                          textAnchor="end"
                          fontSize="10"
                          fill="#64748B"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {val.toFixed(1)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Vertical active semester crosshair */}
                  {inspectedIdx !== null && (
                    <line
                      x1={getPointX(inspectedIdx)}
                      y1={padTop}
                      x2={getPointX(inspectedIdx)}
                      y2={padTop + plotH}
                      stroke="#CBD5E1"
                      strokeDasharray="2 2"
                    />
                  )}

                  {/* Series 1: IPS Line */}
                  {chartPoints.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#2563EB"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      points={chartPoints
                        .map((pt, idx) => `${getPointX(idx)},${getPointY(pt.ips)}`)
                        .join(' ')}
                    />
                  )}

                  {/* Series 2: Cumulative IPK Line */}
                  {chartPoints.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#14B8A6"
                      strokeWidth="2.5"
                      strokeDasharray="6 4"
                      strokeLinejoin="round"
                      points={chartPoints
                        .map((pt, idx) => `${getPointX(idx)},${getPointY(pt.cumulativeIpk)}`)
                        .join(' ')}
                    />
                  )}

                  {/* Interactive Data Nodes */}
                  {chartPoints.map((pt, idx) => {
                    const x = getPointX(idx);
                    const yIps = getPointY(pt.ips);
                    const yIpk = getPointY(pt.cumulativeIpk);
                    const isFocused = inspectedIdx === idx;
                    return (
                      <g
                        key={pt.semesterId}
                        className="cursor-pointer outline-none focus:outline-none"
                        tabIndex={0}
                        role="button"
                        aria-label={`Semester ${pt.semesterNumber}: IPS ${pt.ips.toFixed(2)}, IPK ${pt.cumulativeIpk.toFixed(2)}`}
                        onMouseEnter={() => setActiveChartIdx(idx)}
                        onFocus={() => setActiveChartIdx(idx)}
                        onClick={() => setActiveChartIdx(idx)}
                      >
                        {/* Invisible wide hit target for mobile tap */}
                        <rect
                          x={x - 20}
                          y={padTop}
                          width={40}
                          height={plotH + padBottom}
                          fill="transparent"
                        />

                        {isFocused && (
                          <circle
                            cx={x}
                            cy={yIps}
                            r={10}
                            fill="#2563EB"
                            fillOpacity="0.14"
                          />
                        )}

                        {/* IPS circle marker */}
                        <circle
                          cx={x}
                          cy={yIps}
                          r={isFocused ? 6 : 4.5}
                          fill="#2563EB"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />

                        {/* Cumulative IPK diamond marker */}
                        <rect
                          x={x - (isFocused ? 5 : 4)}
                          y={yIpk - (isFocused ? 5 : 4)}
                          width={isFocused ? 10 : 8}
                          height={isFocused ? 10 : 8}
                          transform={`rotate(45 ${x} ${yIpk})`}
                          fill="#14B8A6"
                          stroke="#FFFFFF"
                          strokeWidth="1.5"
                        />

                        {/* X-axis label */}
                        <text
                          x={x}
                          y={svgH - 8}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight={isFocused ? '700' : '500'}
                          fill={isFocused ? '#172554' : '#64748B'}
                        >
                          Sem {pt.semesterNumber}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <p className="text-[11px] text-slate-500">
                Ketuk atau arahkan kursor ke titik semester untuk membandingkan IPS semester dengan IPK kumulatif berbobot SKS.
              </p>
            </div>
          )}
        </section>

        {/* Target IPK Simulator */}
        <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#172554]" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Simulasi Target IPK
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sim-target-ipk" className="block text-xs font-medium text-slate-700 mb-1">
                Target IPK
              </label>
              <input
                id="sim-target-ipk"
                type="number"
                step="0.05"
                min="2.00"
                max="4.00"
                value={simTargetIpk}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSimTargetIpk(val);
                  onUpdateTargetIpk(val);
                }}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="sim-planned-sks" className="block text-xs font-medium text-slate-700 mb-1">
                Rencana SKS Depan
              </label>
              <input
                id="sim-planned-sks"
                type="number"
                min={2}
                max={24}
                value={plannedNextSks}
                onChange={(e) => setPlannedNextSks(Number(e.target.value))}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div
            className={`p-4 rounded-xl border ${
              simulation.feasible
                ? 'bg-[#F8FAFC] border-[#E2E8F0]'
                : 'bg-amber-50 border-amber-200'
            }`}
          >
            <p className="text-xs font-medium text-slate-500">IPS Minimal yang Dibutuhkan</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#172554] tabular-nums">
              {simulation.requiredIps.toFixed(2)}
              <span className="ml-2 text-xs font-sans font-semibold text-slate-600">
                {simulation.feasible ? '(Dapat Dicapai)' : '(Melampaui Batas 4.00)'}
              </span>
            </p>
            <p className="mt-2 text-xs text-slate-700 leading-relaxed">
              {simulation.summaryMessage}
            </p>
          </div>
        </section>
      </div>

      {/* Semester Transcript Editor */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Manajemen Nilai & Transkrip Akademik
            </h2>
            <p className="text-xs text-slate-500">
              Ubah nilai huruf untuk memperbarui IPS dan IPK secara langsung.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Pilih semester"
              value={activeSemester?.id ?? ''}
              onChange={(e) => setSelectedSemId(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs sm:text-sm font-medium"
            >
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleCreateNextSemester}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 text-xs font-medium min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Semester Baru</span>
            </button>
          </div>
        </div>

        {/* Add Course Grade Row */}
        {activeSemester && (
          <form
            onSubmit={handleAddGrade}
            className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
          >
            <div className="sm:col-span-2">
              <label htmlFor="grd-code" className="block text-[11px] font-medium text-slate-600 mb-1">
                Kode MK
              </label>
              <input
                id="grd-code"
                required
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="TI501"
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div className="sm:col-span-5">
              <label htmlFor="grd-name" className="block text-[11px] font-medium text-slate-600 mb-1">
                Nama Mata Kuliah
              </label>
              <input
                id="grd-name"
                required
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="Kecerdasan Buatan"
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="grd-sks" className="block text-[11px] font-medium text-slate-600 mb-1">
                SKS
              </label>
              <input
                id="grd-sks"
                type="number"
                min={1}
                max={6}
                value={credits}
                onChange={(e) => setCredits(Number(e.target.value))}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div className="sm:col-span-1">
              <label htmlFor="grd-letter" className="block text-[11px] font-medium text-slate-600 mb-1">
                Nilai
              </label>
              <select
                id="grd-letter"
                value={grade}
                onChange={(e) => setGrade(e.target.value as GradeLetter)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-2 text-xs font-mono"
              >
                {UBL_DEFAULT_GRADE_SCALE.map((g) => (
                  <option key={g.letter} value={g.letter}>
                    {g.letter}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full py-2 px-3 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] text-white text-xs font-medium min-h-[36px]"
              >
                Tambah Nilai
              </button>
            </div>
          </form>
        )}

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-semibold text-slate-600 bg-white">
                <th className="py-3 px-4">Kode</th>
                <th className="py-3 px-4">Mata Kuliah</th>
                <th className="py-3 px-4 text-right">SKS</th>
                <th className="py-3 px-4">Nilai Huruf</th>
                <th className="py-3 px-4 text-right">Bobot</th>
                <th className="py-3 px-4 text-right">Mutu</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {(activeSemester?.courses ?? []).map((entry) => {
                const pts = getGradePoints(entry.grade);
                return (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs text-[#172554] font-semibold">
                      {entry.courseCode}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#0F172A]">{entry.courseName}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {entry.credits}
                    </td>
                    <td className="py-2.5 px-4">
                      <select
                        aria-label={`Nilai ${entry.courseName}`}
                        value={entry.grade}
                        onChange={(e) =>
                          activeSemester &&
                          onUpdateGrade(activeSemester.id, entry.id, {
                            grade: e.target.value as GradeLetter,
                          })
                        }
                        className="rounded border border-[#E2E8F0] px-2 py-1 text-xs font-mono bg-white"
                      >
                        {UBL_DEFAULT_GRADE_SCALE.map((g) => (
                          <option key={g.letter} value={g.letter}>
                            {g.letter} ({g.points.toFixed(2)})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                      {pts.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs font-semibold">
                      {(entry.credits * pts).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          activeSemester && onDeleteGrade(activeSemester.id, entry.id)
                        }
                        aria-label={`Hapus nilai ${entry.courseName}`}
                        className="p-1.5 text-slate-400 hover:text-[#EF4444]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Grade Cards */}
        <ul className="md:hidden divide-y divide-[#E2E8F0]">
          {(activeSemester?.courses ?? []).map((entry) => {
            const pts = getGradePoints(entry.grade);
            return (
              <li key={entry.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-mono text-[#172554]">
                    {entry.courseCode} · {entry.credits} SKS · Mutu {(entry.credits * pts).toFixed(2)}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[#0F172A] truncate">
                    {entry.courseName}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Nilai ${entry.courseName}`}
                    value={entry.grade}
                    onChange={(e) =>
                      activeSemester &&
                      onUpdateGrade(activeSemester.id, entry.id, {
                        grade: e.target.value as GradeLetter,
                      })
                    }
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs font-mono bg-white min-h-[40px]"
                  >
                    {UBL_DEFAULT_GRADE_SCALE.map((g) => (
                      <option key={g.letter} value={g.letter}>
                        {g.letter}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => activeSemester && onDeleteGrade(activeSemester.id, entry.id)}
                    aria-label={`Hapus ${entry.courseName}`}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-[#EF4444]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Deterministic Recommendations */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-5">
        <h3 className="font-display text-base font-semibold text-[#0F172A] mb-3">
          Rekomendasi Strategi Akademik
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recommendations.map((rec) => (
            <div key={rec.id} className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <p className="text-sm font-semibold text-[#172554]">{rec.title}</p>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">{rec.rationale}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
