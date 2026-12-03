import { chunkDocumentText } from '../lib/rag.ts';
import type {
  Assignment,
  ChatConversation,
  Course,
  MaterialDocument,
  SemesterRecord,
  StudentProfile,
  StudySession,
} from '../types/academic.ts';

export const SEED_PROFILE: StudentProfile = {
  id: 'stu-ubl-2511502094',
  name: 'Raka Pratama',
  email: '2511502094@student.budiluhur.ac.id',
  nim: '2511502094',
  university: 'Universitas Budi Luhur',
  faculty: 'Fakultas Teknologi Informasi',
  studyProgram: 'Teknik Informatika (S1)',
  currentSemester: 5,
  targetIpk: 3.75,
  authProvider: 'campus_demo',
};

export const SEED_COURSES: Course[] = [
  {
    id: 'crs-ai',
    code: 'TI501',
    name: 'Kecerdasan Buatan',
    credits: 3,
    lecturer: 'Dr. Hendra Wijaya, M.Kom',
    room: 'Lab AI · Unit 5 Lt. 3',
    dayOfWeek: 'Senin',
    startTime: '08:00',
    endTime: '10:30',
    semester: 5,
    colorToken: 'blue',
  },
  {
    id: 'crs-db',
    code: 'TI502',
    name: 'Basis Data Lanjut',
    credits: 3,
    lecturer: 'Siti Rahmawati, M.T.I',
    room: 'R. 304 · Unit 3',
    dayOfWeek: 'Selasa',
    startTime: '10:30',
    endTime: '13:00',
    semester: 5,
    colorToken: 'teal',
  },
  {
    id: 'crs-rpl',
    code: 'TI503',
    name: 'Rekayasa Perangkat Lunak',
    credits: 4,
    lecturer: 'Ir. Bagus Santoso, M.Kom',
    room: 'R. 402 · Unit 4',
    dayOfWeek: 'Rabu',
    startTime: '08:00',
    endTime: '11:20',
    semester: 5,
    colorToken: 'navy',
  },
  {
    id: 'crs-web',
    code: 'TI504',
    name: 'Pemrograman Web Lanjut',
    credits: 3,
    lecturer: 'Dimas Kusuma, M.Kom',
    room: 'Lab Kom · Unit 6',
    dayOfWeek: 'Kamis',
    startTime: '13:00',
    endTime: '15:30',
    semester: 5,
    colorToken: 'violet',
  },
  {
    id: 'crs-stat',
    code: 'TI505',
    name: 'Statistika & Probabilitas',
    credits: 3,
    lecturer: 'Dra. Nurhayati, M.Si',
    room: 'R. 208 · Unit 2',
    dayOfWeek: 'Jumat',
    startTime: '09:00',
    endTime: '11:30',
    semester: 5,
    colorToken: 'amber',
  },
];

export const SEED_ASSIGNMENTS: Assignment[] = [
  {
    id: 'asg-1',
    courseId: 'crs-ai',
    title: 'Implementasi Algoritma A* Pathfinding',
    description: 'Bandingkan efisiensi heuristik Manhattan dan Euclidean pada grid 20×20 beserta analisis kompleksitas waktu.',
    dueDate: '2026-12-03T16:59:00Z',
    estimatedHours: 4,
    importance: 3,
    type: 'Proyek',
    status: 'in_progress',
    createdAt: '2026-11-25T08:00:00Z',
  },
  {
    id: 'asg-2',
    courseId: 'crs-db',
    title: 'Kuis Optimasi Indeks B-Tree & Hash',
    description: 'Pelajari modul bab 4 tentang query execution plan dan cara kerja indeks komposit pada PostgreSQL.',
    dueDate: '2026-12-04T09:00:00Z',
    estimatedHours: 2,
    importance: 2,
    type: 'Kuis',
    status: 'todo',
    createdAt: '2026-11-28T10:00:00Z',
  },
  {
    id: 'asg-3',
    courseId: 'crs-rpl',
    title: 'Dokumen SRS & Use Case Diagram Sprint 2',
    description: 'Lengkapi spesifikasi kebutuhan fungsional dan diagram relasi aktor menggunakan standar IEEE 830.',
    dueDate: '2026-12-07T16:59:00Z',
    estimatedHours: 5,
    importance: 2,
    type: 'Tugas',
    status: 'todo',
    createdAt: '2026-11-29T07:00:00Z',
  },
  {
    id: 'asg-4',
    courseId: 'crs-stat',
    title: 'Latihan Uji Hipotesis & Distribusi Normal',
    description: 'Selesaikan 8 soal studi kasus z-test dan t-test berpasangan untuk evaluasi mingguan.',
    dueDate: '2026-12-10T12:00:00Z',
    estimatedHours: 2,
    importance: 1,
    type: 'Tugas',
    status: 'completed',
    createdAt: '2026-11-22T09:00:00Z',
  },
];

export const SEED_STUDY_SESSIONS: StudySession[] = [
  {
    id: 'ses-1',
    courseId: 'crs-ai',
    title: 'Review Heuristik A* & Admissibility',
    scheduledDate: '2026-12-02',
    startTime: '19:00',
    durationMinutes: 60,
    completed: false,
  },
  {
    id: 'ses-2',
    courseId: 'crs-db',
    title: 'Latihan EXPLAIN ANALYZE PostgreSQL',
    scheduledDate: '2026-12-03',
    startTime: '15:30',
    durationMinutes: 45,
    completed: false,
  },
  {
    id: 'ses-3',
    courseId: 'crs-rpl',
    title: 'Drafting SRS & Sequence Diagram',
    scheduledDate: '2026-12-04',
    startTime: '14:00',
    durationMinutes: 90,
    completed: false,
  },
];

const AI_DOC_TEXT = `[Halaman 1]
Bab 1: Pengantar Pencarian Heuristik dalam Kecerdasan Buatan
Dalam Kecerdasan Buatan, masalah pencarian jalur (pathfinding) sering diselesaikan dengan membandingkan pencarian tak terinformasi (uninformed search) seperti Breadth-First Search (BFS) dan pencarian terinformasi (informed search) yang memanfaatkan fungsi heuristik.

[Halaman 2]
Algoritma A* (A-Star) adalah algoritma pencarian jalur terbaik-pertama (best-first search) yang menggabungkan biaya aktual dari titik awal hingga simpul saat ini, yaitu g(n), dengan estimasi biaya dari simpul saat ini menuju tujuan, yaitu h(n).
Rumus utama fungsi evaluasi A*: f(n) = g(n) + h(n).
Di mana g(n) adalah biaya lintasan sebenarnya dari simpul awal ke simpul n, dan h(n) adalah nilai heuristik menuju simpul tujuan.

[Halaman 3]
Syarat Optimalitas: Admissible dan Consistent Heuristic
Sebuah fungsi heuristik h(n) disebut admissible jika tidak pernah melebihi biaya sebenarnya (h(n) <= h*(n)) untuk mencapai tujuan. Jika heuristik bersifat admissible pada tree search dan consistent (memenuhi pertidaksamaan segitiga h(n) <= c(n, n') + h(n')) pada graph search, maka algoritma A* dijamin menemukan solusi optimal dengan biaya minimum.
Untuk ruang grid empat arah, digunakan Jarak Manhattan: h(n) = |x1 - x2| + |y1 - y2|. Sedangkan untuk gerakan bebas segala arah, digunakan Jarak Euclidean: h(n) = sqrt((x1 - x2)^2 + (y1 - y2)^2).`;

const DB_DOC_TEXT = `[Slide 1]
Optimasi Kueri dan Arsitektur Indeks pada PostgreSQL
Indeks adalah struktur data tambahan yang mempercepat operasi pembacaan (SELECT) pada tabel berukuran besar dengan mengorbankan sedikit ruang penyimpanan serta overhead saat operasi tulis (INSERT, UPDATE, DELETE).

[Slide 2]
Struktur B-Tree Index
B-Tree (Balanced Tree) adalah indeks bawaan (default) pada PostgreSQL yang sangat efektif untuk perbandingan kesamaan (=) maupun rentang nilai (<, <=, >, >=, BETWEEN). Tinggi pohon B-Tree yang seimbang memastikan kompleksitas pencarian O(log n).

[Slide 3]
Indeks Komposit dan EXPLAIN ANALYZE
Indeks komposit dibuat pada lebih dari satu kolom, misalnya CREATE INDEX idx_tugas_user_due ON assignments (user_id, due_date). Urutan kolom sangat menentukan karena PostgreSQL memanfaatkan aturan leftmost prefix. Gunakan perintah EXPLAIN ANALYZE untuk memverifikasi apakah perencana kueri memilih Index Scan atau Sequential Scan.`;

export const SEED_DOCUMENTS: MaterialDocument[] = [
  {
    id: 'doc-ai-heuristik',
    courseId: 'crs-ai',
    title: 'Modul 03 — Pencarian Heuristik & Algoritma A*',
    fileName: 'TI501_Modul03_Algoritma_AStar.pdf',
    fileType: 'pdf',
    fileSizeBytes: 1482900,
    uploadedAt: '2026-11-26T09:15:00Z',
    stage: 'Completed',
    pageCount: 3,
    offlineSaved: true,
    chunks: chunkDocumentText(
      'doc-ai-heuristik',
      'Modul 03 — Pencarian Heuristik & Algoritma A*',
      AI_DOC_TEXT,
      900
    ),
    summaries: {
      medium: {
        detailLevel: 'medium',
        generatedAt: '2026-11-26T09:16:00Z',
        overview:
          'Modul ini membahas perbedaan pencarian tak terinformasi dengan pencarian terinformasi serta membedah cara kerja Algoritma A* dalam menemukan rute optimal menggunakan kombinasi biaya aktual dan estimasi heuristik.',
        chapterSummaries: [
          {
            chapter: 'Bab 1 · Pencarian Terinformasi vs Tak Terinformasi',
            summary:
              'Pencarian tak terinformasi seperti BFS tidak mengetahui arah tujuan, sedangkan pencarian terinformasi memanfaatkan fungsi heuristik untuk memprioritaskan simpul yang paling menjanjikan.',
          },
          {
            chapter: 'Bab 2 · Fungsi Evaluasi A* dan Admissibility',
            summary:
              'A* mengevaluasi simpul dengan f(n) = g(n) + h(n) dan dijamin optimal bila heuristik bersifat admissible serta consistent.',
          },
        ],
        keyConcepts: [
          'Informed Search vs Uninformed Search',
          'Fungsi Evaluasi A* f(n) = g(n) + h(n)',
          'Admissible & Consistent Heuristic',
          'Perbandingan Heuristik Manhattan dan Euclidean',
        ],
        definitions: [
          {
            term: 'Admissible Heuristic',
            definition:
              'Fungsi estimasi h(n) yang nilainya tidak pernah melebihi biaya aktual minimum menuju simpul tujuan.',
          },
          {
            term: 'Consistent Heuristic',
            definition:
              'Heuristik yang memenuhi pertidaksamaan segitiga h(n) <= c(n, n\') + h(n\') untuk setiap simpul bertetangga.',
          },
        ],
        formulas: [
          {
            name: 'Fungsi Evaluasi A*',
            expression: 'f(n) = g(n) + h(n)',
            explanation: 'g(n) adalah biaya aktual dari awal ke n, h(n) estimasi heuristik dari n ke tujuan.',
          },
          {
            name: 'Jarak Manhattan',
            expression: 'h(n) = |x1 - x2| + |y1 - y2|',
            explanation: 'Digunakan pada grid dengan pergerakan 4 arah (atas, bawah, kiri, kanan).',
          },
        ],
        conclusion:
          'Pemilihan fungsi heuristik yang admissible dan sesuai geometri ruang masalah membuat A* jauh lebih efisien daripada BFS tanpa mengorbankan optimalitas solusi.',
        groundingNote: 'Dirangkum dari 3 halaman dokumen TI501_Modul03_Algoritma_AStar.pdf.',
      },
    },
  },
  {
    id: 'doc-db-index',
    courseId: 'crs-db',
    title: 'Slide 04 — Optimasi Indeks B-Tree PostgreSQL',
    fileName: 'TI502_Slide04_Indeks_PostgreSQL.pptx',
    fileType: 'pptx',
    fileSizeBytes: 940200,
    uploadedAt: '2026-11-29T13:40:00Z',
    stage: 'Completed',
    pageCount: 3,
    offlineSaved: true,
    chunks: chunkDocumentText(
      'doc-db-index',
      'Slide 04 — Optimasi Indeks B-Tree PostgreSQL',
      DB_DOC_TEXT,
      900
    ),
    summaries: {},
  },
];

export const SEED_CONVERSATIONS: ChatConversation[] = [
  {
    id: 'conv-1',
    title: 'Memahami Syarat Optimal Algoritma A*',
    courseId: 'crs-ai',
    documentIds: ['doc-ai-heuristik'],
    updatedAt: '2026-12-01T14:20:00Z',
    messages: [
      {
        id: 'msg-1',
        role: 'user',
        content: 'Apa bedanya admissible dan consistent pada algoritma A* dengan bahasa sederhana?',
        mode: 'simple',
        createdAt: '2026-12-01T14:19:00Z',
      },
      {
        id: 'msg-2',
        role: 'assistant',
        mode: 'simple',
        groundingType: 'grounded',
        createdAt: '2026-12-01T14:20:00Z',
        content:
          'Berdasarkan materi **Modul 03 — Pencarian Heuristik & Algoritma A* (Halaman 3)**:\n\n• **Admissible (Tidak Pernah Melebih-lebihkan):** Bayangkan Anda memperkirakan jarak jalan kaki ke kampus. Estimasi disebut *admissible* jika tebakan Anda tidak pernah lebih besar daripada jarak aslinya (`h(n) <= h*(n)`). Jadi tebakan boleh pas atau sedikit lebih kecil, tapi tidak boleh terlalu tinggi.\n\n• **Consistent (Konsisten Antar Langkah):** Setiap kali Anda melangkah satu blok mendekati tujuan, penurunan perkiraan jarak Anda tidak boleh melompat lebih besar daripada biaya langkah yang baru saja ditempuh (`h(n) <= c(n, n\') + h(n\')`).\n\n**Intinya:** Jika heuristik Anda *consistent*, maka ia otomatis *admissible*, sehingga A* tidak perlu mengevaluasi ulang simpul yang sudah dikunjungi pada pencarian graf.',
        citations: [
          {
            documentId: 'doc-ai-heuristik',
            documentTitle: 'Modul 03 — Pencarian Heuristik & Algoritma A*',
            pageOrSection: 'Halaman 3',
            excerpt:
              'Sebuah fungsi heuristik h(n) disebut admissible jika tidak pernah melebihi biaya sebenarnya (h(n) <= h*(n)) untuk mencapai tujuan.',
          },
        ],
      },
    ],
  },
];

export const SEED_SEMESTERS: SemesterRecord[] = [
  {
    id: 'sem-1',
    semesterNumber: 1,
    label: 'Semester 1 (2024/2025 Ganjil)',
    courses: [
      { id: 'g-11', courseCode: 'TI101', courseName: 'Algoritma & Pemrograman', credits: 4, grade: 'A' },
      { id: 'g-12', courseCode: 'TI102', courseName: 'Pengantar Teknologi Informasi', credits: 3, grade: 'A-' },
      { id: 'g-13', courseCode: 'TI103', courseName: 'Matematika Diskrit', credits: 3, grade: 'B+' },
      { id: 'g-14', courseCode: 'UM101', courseName: 'Pendidikan Pancasila & Budi Luhur', credits: 2, grade: 'A' },
      { id: 'g-15', courseCode: 'TI104', courseName: 'Sistem Digital', credits: 3, grade: 'B' },
    ],
  },
  {
    id: 'sem-2',
    semesterNumber: 2,
    label: 'Semester 2 (2024/2025 Genap)',
    courses: [
      { id: 'g-21', courseCode: 'TI201', courseName: 'Struktur Data', credits: 4, grade: 'A-' },
      { id: 'g-22', courseCode: 'TI202', courseName: 'Basis Data Dasar', credits: 3, grade: 'A' },
      { id: 'g-23', courseCode: 'TI203', courseName: 'Arsitektur Komputer', credits: 3, grade: 'B+' },
      { id: 'g-24', courseCode: 'TI204', courseName: 'Aljabar Linear', credits: 3, grade: 'B+' },
      { id: 'g-25', courseCode: 'UM102', courseName: 'Bahasa Inggris Akademik', credits: 2, grade: 'A' },
    ],
  },
  {
    id: 'sem-3',
    semesterNumber: 3,
    label: 'Semester 3 (2025/2026 Ganjil)',
    courses: [
      { id: 'g-31', courseCode: 'TI301', courseName: 'Pemrograman Berorientasi Objek', credits: 4, grade: 'A' },
      { id: 'g-32', courseCode: 'TI302', courseName: 'Sistem Operasi', credits: 3, grade: 'A-' },
      { id: 'g-33', courseCode: 'TI303', courseName: 'Jaringan Komputer', credits: 3, grade: 'B+' },
      { id: 'g-34', courseCode: 'TI304', courseName: 'Interaksi Manusia & Komputer', credits: 3, grade: 'A' },
      { id: 'g-35', courseCode: 'TI305', courseName: 'Teori Bahasa & Otomata', credits: 3, grade: 'B' },
    ],
  },
  {
    id: 'sem-4',
    semesterNumber: 4,
    label: 'Semester 4 (2025/2026 Genap)',
    courses: [
      { id: 'g-41', courseCode: 'TI401', courseName: 'Desain & Analisis Algoritma', credits: 4, grade: 'A' },
      { id: 'g-42', courseCode: 'TI402', courseName: 'Pemrograman Mobile', credits: 3, grade: 'A-' },
      { id: 'g-43', courseCode: 'TI403', courseName: 'Keamanan Informasi', credits: 3, grade: 'A-' },
      { id: 'g-44', courseCode: 'TI404', courseName: 'Metodologi Penelitian TI', credits: 3, grade: 'A' },
      { id: 'g-45', courseCode: 'TI405', courseName: 'Komputasi Awan', credits: 3, grade: 'B+' },
    ],
  },
];
