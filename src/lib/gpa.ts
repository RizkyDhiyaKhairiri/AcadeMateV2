import type {
  Assignment,
  GradeEntry,
  GradeLetter,
  GradeScaleEntry,
  SemesterRecord,
} from '../types/academic';

/**
 * Skala nilai 4.00 standar perguruan tinggi Indonesia (mengacu pada pedoman umum
 * yang dapat disesuaikan dengan buku pedoman akademik resmi Universitas Budi Luhur).
 */
export const UBL_DEFAULT_GRADE_SCALE: readonly GradeScaleEntry[] = [
  { letter: 'A', points: 4.0, minScore: 85, label: 'Sangat Baik' },
  { letter: 'A-', points: 3.75, minScore: 80, label: 'Baik Sekali' },
  { letter: 'B+', points: 3.5, minScore: 75, label: 'Lebih dari Baik' },
  { letter: 'B', points: 3.0, minScore: 70, label: 'Baik' },
  { letter: 'B-', points: 2.75, minScore: 65, label: 'Cukup Baik' },
  { letter: 'C+', points: 2.5, minScore: 60, label: 'Lebih dari Cukup' },
  { letter: 'C', points: 2.0, minScore: 55, label: 'Cukup' },
  { letter: 'D', points: 1.0, minScore: 40, label: 'Kurang' },
  { letter: 'E', points: 0.0, minScore: 0, label: 'Gagal' },
] as const;

const GRADE_POINT_MAP: Record<GradeLetter, number> = {
  A: 4.0,
  'A-': 3.75,
  'B+': 3.5,
  B: 3.0,
  'B-': 2.75,
  'C+': 2.5,
  C: 2.0,
  D: 1.0,
  E: 0.0,
};

export function getGradePoints(letter: GradeLetter): number {
  return GRADE_POINT_MAP[letter] ?? 0;
}

export function roundGpa(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface SemesterGpaResult {
  ips: number;
  totalSks: number;
  passedSks: number;
  totalWeightedPoints: number;
}

export function calculateSemesterGpa(courses: GradeEntry[]): SemesterGpaResult {
  let totalSks = 0;
  let passedSks = 0;
  let totalWeightedPoints = 0;

  for (const course of courses) {
    const credits = Math.max(0, Number(course.credits) || 0);
    if (credits === 0) continue;
    const pts = getGradePoints(course.grade);
    totalSks += credits;
    if (pts >= 2.0) {
      passedSks += credits;
    }
    totalWeightedPoints += credits * pts;
  }

  const ips = totalSks > 0 ? roundGpa(totalWeightedPoints / totalSks) : 0;

  return {
    ips,
    totalSks,
    passedSks,
    totalWeightedPoints: roundGpa(totalWeightedPoints),
  };
}

export interface CumulativeGpaResult {
  ipk: number;
  totalSks: number;
  passedSks: number;
  totalWeightedPoints: number;
  standingLabel: string;
  semesterBreakdown: Array<{
    semesterId: string;
    semesterNumber: number;
    label: string;
    ips: number;
    sks: number;
    cumulativeIpk: number;
    cumulativeSks: number;
  }>;
}

export function getAcademicStandingLabel(ipk: number, totalSks: number): string {
  if (totalSks === 0) return 'Belum Ada Data Nilai';
  if (ipk >= 3.51) return 'Dengan Pujian (Cum Laude)';
  if (ipk >= 3.01) return 'Sangat Memuaskan';
  if (ipk >= 2.76) return 'Memuaskan';
  if (ipk >= 2.0) return 'Cukup';
  return 'Perlu Pembinaan Akademik';
}

export function calculateCumulativeGpa(semesters: SemesterRecord[]): CumulativeGpaResult {
  const sorted = [...semesters].sort((a, b) => a.semesterNumber - b.semesterNumber);
  let totalSks = 0;
  let passedSks = 0;
  let totalWeightedPoints = 0;

  const semesterBreakdown = sorted.map((sem) => {
    const res = calculateSemesterGpa(sem.courses);
    totalSks += res.totalSks;
    passedSks += res.passedSks;
    totalWeightedPoints += res.totalWeightedPoints;
    const runningIpk = totalSks > 0 ? roundGpa(totalWeightedPoints / totalSks) : 0;
    return {
      semesterId: sem.id,
      semesterNumber: sem.semesterNumber,
      label: sem.label,
      ips: res.ips,
      sks: res.totalSks,
      cumulativeIpk: runningIpk,
      cumulativeSks: totalSks,
    };
  });

  const ipk = totalSks > 0 ? roundGpa(totalWeightedPoints / totalSks) : 0;

  return {
    ipk,
    totalSks,
    passedSks,
    totalWeightedPoints: roundGpa(totalWeightedPoints),
    standingLabel: getAcademicStandingLabel(ipk, totalSks),
    semesterBreakdown,
  };
}

export interface TargetGpaSimulationInput {
  currentIpk: number;
  completedSks: number;
  targetIpk: number;
  plannedSks: number;
}

export interface TargetGpaSimulationResult {
  requiredIps: number;
  feasible: boolean;
  maxPossibleIpk: number;
  minPossibleIpk: number;
  projectedIpkIfStraightA: number;
  summaryMessage: string;
}

export function simulateTargetGpa(input: TargetGpaSimulationInput): TargetGpaSimulationResult {
  const completedSks = Math.max(0, input.completedSks);
  const plannedSks = Math.max(1, input.plannedSks);
  const currentIpk = Math.min(4.0, Math.max(0, input.currentIpk));
  const targetIpk = Math.min(4.0, Math.max(0, input.targetIpk));

  const currentPoints = currentIpk * completedSks;
  const totalFutureSks = completedSks + plannedSks;
  const targetTotalPoints = targetIpk * totalFutureSks;

  const rawRequiredIps = (targetTotalPoints - currentPoints) / plannedSks;
  const requiredIps = roundGpa(rawRequiredIps);
  const maxPossibleIpk = roundGpa((currentPoints + 4.0 * plannedSks) / totalFutureSks);
  const minPossibleIpk = roundGpa(currentPoints / totalFutureSks);

  const feasible = rawRequiredIps <= 4.0;

  let summaryMessage = '';
  if (rawRequiredIps <= 0) {
    summaryMessage = `Target IPK ${targetIpk.toFixed(2)} sudah aman terlampaui berdasarkan akumulasi SKS saat ini.`;
  } else if (feasible) {
    summaryMessage = `Untuk mencapai IPK ${targetIpk.toFixed(2)} dengan ${plannedSks} SKS semester depan, Anda memerlukan IPS minimal ${Math.max(0, requiredIps).toFixed(2)}.`;
  } else {
    summaryMessage = `Target IPK ${targetIpk.toFixed(2)} dalam satu semester (${plannedSks} SKS) melampaui batas maksimal 4.00 (maksimal yang bisa dicapai adalah ${maxPossibleIpk.toFixed(2)}).`;
  }

  return {
    requiredIps: Math.max(0, requiredIps),
    feasible,
    maxPossibleIpk,
    minPossibleIpk,
    projectedIpkIfStraightA: maxPossibleIpk,
    summaryMessage,
  };
}

export interface StudyRecommendation {
  id: string;
  title: string;
  rationale: string;
  category: 'gpa' | 'workload' | 'consistency';
}

export function generateDeterministicStudyRecommendations(
  semesters: SemesterRecord[],
  assignments: Assignment[],
  targetIpk: number
): StudyRecommendation[] {
  const cumulative = calculateCumulativeGpa(semesters);
  const recs: StudyRecommendation[] = [];

  if (cumulative.semesterBreakdown.length >= 2) {
    const last = cumulative.semesterBreakdown[cumulative.semesterBreakdown.length - 1];
    const prev = cumulative.semesterBreakdown[cumulative.semesterBreakdown.length - 2];
    const delta = roundGpa(last.ips - prev.ips);
    if (delta < 0) {
      recs.push({
        id: 'rec-trend-dip',
        title: `Pulihkan tren IPS (${delta.toFixed(2)} poin pada ${last.label})`,
        rationale: `IPS turun dari ${prev.ips.toFixed(2)} menjadi ${last.ips.toFixed(2)}. Prioritaskan mata kuliah berbobot 3–4 SKS dengan porsi latihan soal terstruktur lebih awal.`,
        category: 'gpa',
      });
    } else if (delta > 0) {
      recs.push({
        id: 'rec-trend-up',
        title: `Pertahankan momentum kenaikan IPS (+${delta.toFixed(2)})`,
        rationale: `Performa Anda meningkat di ${last.label}. Pertahankan ritme review mingguan terutama sebelum UTS dan UAS.`,
        category: 'consistency',
      });
    }
  }

  const pendingExams = assignments.filter(
    (a) => a.status !== 'completed' && (a.type === 'UTS' || a.type === 'UAS' || a.importance === 3)
  );
  if (pendingExams.length > 0) {
    recs.push({
      id: 'rec-major-assessments',
      title: `Fokus pada ${pendingExams.length} evaluasi berbobot tinggi`,
      rationale: `Terdapat ujian/proyek besar yang aktif (${pendingExams[0].title}). Alokasikan blok belajar 60–90 menit di Study Planner dan gunakan mode Flashcards di AI Assistant.`,
      category: 'workload',
    });
  }

  if (cumulative.ipk > 0 && cumulative.ipk < targetIpk) {
    const sim = simulateTargetGpa({
      currentIpk: cumulative.ipk,
      completedSks: cumulative.totalSks,
      targetIpk,
      plannedSks: 20,
    });
    recs.push({
      id: 'rec-target-gap',
      title: `Strategi menuju target IPK ${targetIpk.toFixed(2)}`,
      rationale: sim.summaryMessage,
      category: 'gpa',
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'rec-baseline',
      title: 'Jaga konsistensi SKS dan review materi mingguan',
      rationale: 'Unggah slide atau modul setiap selesai kuliah ke tab Materials agar rangkuman dan tanya jawab siap sebelum minggu ujian.',
      category: 'consistency',
    });
  }

  return recs;
}
