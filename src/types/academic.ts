export type NavSection =
  | 'dashboard'
  | 'assistant'
  | 'materials'
  | 'planner'
  | 'gpa'
  | 'scanner'
  | 'profile';

export type GradeLetter = 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+' | 'C' | 'D' | 'E';

export interface GradeScaleEntry {
  letter: GradeLetter;
  points: number;
  minScore: number;
  label: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  nim: string;
  university: string;
  faculty: string;
  studyProgram: string;
  authProvider: 'google' | 'campus_demo' | 'email';
}

export interface StudentProfile {
  id: string;
  name: string;
  email: string;
  nim: string;
  university: string;
  faculty: string;
  studyProgram: string;
  currentSemester: number;
  targetIpk: number;
  authProvider: 'google' | 'campus_demo' | 'email';
}

export interface Course {
  id: string;
  code: string;
  name: string;
  credits: number; // SKS
  lecturer: string;
  room: string;
  dayOfWeek: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  semester: number;
  colorToken: 'blue' | 'violet' | 'teal' | 'amber' | 'navy';
}

export type AssignmentPriorityLevel = 'critical' | 'high' | 'medium' | 'low';
export type AssignmentStatus = 'todo' | 'in_progress' | 'completed';

export interface Assignment {
  id: string;
  courseId: string;
  title: string;
  description: string;
  dueDate: string; // ISO date-time
  estimatedHours: number;
  importance: 1 | 2 | 3; // 1 normal, 2 important, 3 exam/major project
  type: 'Tugas' | 'Kuis' | 'UTS' | 'UAS' | 'Proyek';
  status: AssignmentStatus;
  createdAt: string;
}

export interface PrioritizedAssignment extends Assignment {
  urgencyScore: number;
  priorityLevel: AssignmentPriorityLevel;
  hoursRemaining: number;
  deadlineLabel: string;
  deadlineSeverity: 'overdue' | 'urgent' | 'upcoming' | 'nominal';
}

export interface StudySession {
  id: string;
  courseId: string;
  title: string;
  scheduledDate: string; // YYYY-MM-DD
  startTime: string;
  durationMinutes: number;
  completed: boolean;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  pageOrSection: string;
  chunkIndex: number;
  content: string;
}

export type ProcessingStage =
  | 'Uploaded'
  | 'Validating'
  | 'Extracting'
  | 'Analyzing with Gemini'
  | 'Generating summary'
  | 'Completed'
  | 'Failed';

export type SummaryDetailLevel = 'short' | 'medium' | 'detailed';

export interface DocumentSummary {
  detailLevel: SummaryDetailLevel;
  generatedAt: string;
  overview: string;
  chapterSummaries: Array<{ chapter: string; summary: string }>;
  keyConcepts: string[];
  definitions: Array<{ term: string; definition: string }>;
  formulas: Array<{ name: string; expression: string; explanation: string }>;
  conclusion: string;
  groundingNote: string;
}

export interface MaterialDocument {
  id: string;
  courseId: string;
  title: string;
  fileName: string;
  fileType: 'pdf' | 'docx' | 'pptx' | 'txt' | 'md';
  fileSizeBytes: number;
  uploadedAt: string;
  stage: ProcessingStage;
  errorMessage?: string;
  pageCount: number;
  chunks: DocumentChunk[];
  summaries: Partial<Record<SummaryDetailLevel, DocumentSummary>>;
  offlineSaved: boolean;
}

export type AssistantLearningMode =
  | 'qa'
  | 'simple'
  | 'step_by_step'
  | 'quiz'
  | 'flashcards'
  | 'citation';

export interface SourceCitation {
  documentId: string;
  documentTitle: string;
  pageOrSection: string;
  excerpt: string;
}

export interface FlashcardItem {
  front: string;
  back: string;
}

export interface QuizQuestionItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode: AssistantLearningMode;
  createdAt: string;
  citations?: SourceCitation[];
  groundingType?: 'grounded' | 'mixed' | 'general';
  flashcards?: FlashcardItem[];
  quiz?: QuizQuestionItem[];
  error?: boolean;
}

export interface ChatConversation {
  id: string;
  title: string;
  courseId?: string;
  documentIds: string[];
  updatedAt: string;
  messages: ChatMessage[];
}

export interface GradeEntry {
  id: string;
  courseCode: string;
  courseName: string;
  credits: number;
  grade: GradeLetter;
}

export interface SemesterRecord {
  id: string;
  semesterNumber: number;
  label: string;
  courses: GradeEntry[];
}

export type ScanFilterMode = 'original' | 'enhanced' | 'grayscale' | 'bw';

export interface ScannedPage {
  id: string;
  title: string;
  originalDataUrl: string;
  processedDataUrl: string;
  filterMode: ScanFilterMode;
  brightness: number; // -40 to 40
  contrast: number;   // -40 to 60
  cropInsetPercent: number; // 0 to 15
  ocrText?: string;
  ocrConfidenceNote?: string;
  createdAt: string;
}
