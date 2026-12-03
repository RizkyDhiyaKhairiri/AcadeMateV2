import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Assignment,
  AssignmentStatus,
  AuthUser,
  ChatConversation,
  ChatMessage,
  Course,
  DocumentSummary,
  GradeEntry,
  MaterialDocument,
  ScannedPage,
  SemesterRecord,
  StudentProfile,
  StudySession,
} from '../types/academic';

export interface AcademicState {
  profile: StudentProfile;
  courses: Course[];
  assignments: Assignment[];
  studySessions: StudySession[];
  documents: MaterialDocument[];
  conversations: ChatConversation[];
  semesters: SemesterRecord[];
  scannedPages: ScannedPage[];
}

function getEmptyState(user?: AuthUser | null): AcademicState {
  return {
    profile: {
      id: user?.id ?? '',
      name: user?.name ?? '',
      email: user?.email ?? '',
      nim: user?.nim ?? '',
      university: user?.university ?? 'Universitas Budi Luhur',
      faculty: user?.faculty ?? 'Fakultas Teknologi Informasi',
      studyProgram: user?.studyProgram ?? 'Teknik Informatika (S1)',
      currentSemester: 1,
      targetIpk: 3.75,
      authProvider: user?.authProvider ?? 'email',
    },
    courses: [],
    assignments: [],
    studySessions: [],
    documents: [],
    conversations: [],
    semesters: [],
    scannedPages: [],
  };
}

export function useAcademicStore(authUser: AuthUser | null) {
  const [state, setState] = useState<AcademicState>(() => getEmptyState(authUser));
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);

  const persistWorkspaceToServer = useCallback(async (nextState: AcademicState) => {
    if (!loadedUserIdRef.current) return;
    try {
      const payload = {
        profile: nextState.profile,
        courses: nextState.courses,
        assignments: nextState.assignments,
        studySessions: nextState.studySessions,
        conversations: nextState.conversations,
        semesters: nextState.semesters,
        scannedPages: nextState.scannedPages,
      };
      await fetch('/api/workspace', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      // Non-fatal transient sync error; next mutation retries
    }
  }, []);

  const scheduleSync = useCallback(
    (nextState: AcademicState) => {
      if (!loadedUserIdRef.current) return;
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
      syncTimerRef.current = window.setTimeout(() => {
        void persistWorkspaceToServer(nextState);
      }, 280);
    },
    [persistWorkspaceToServer]
  );

  const refreshWorkspace = useCallback(async () => {
    if (!authUser) {
      loadedUserIdRef.current = null;
      setState(getEmptyState(null));
      return;
    }
    setLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      const res = await fetch('/api/workspace', { credentials: 'include' });
      const text = await res.text();
      const data = text ? JSON.parse(text) : {};
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memuat ruang kerja akademik.');
      }
      loadedUserIdRef.current = authUser.id;
      setState({
        profile: data.workspace.profile,
        courses: data.workspace.courses ?? [],
        assignments: data.workspace.assignments ?? [],
        studySessions: data.workspace.studySessions ?? [],
        conversations: data.workspace.conversations ?? [],
        semesters: data.workspace.semesters ?? [],
        scannedPages: data.workspace.scannedPages ?? [],
        documents: data.documents ?? [],
      });
    } catch (err: unknown) {
      setWorkspaceError(err instanceof Error ? err.message : 'Gagal memuat data.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, [authUser]);

  useEffect(() => {
    void refreshWorkspace();
    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [refreshWorkspace]);

  const mutateWorkspace = useCallback(
    (updater: (prev: AcademicState) => AcademicState) => {
      setState((prev) => {
        const next = updater(prev);
        scheduleSync(next);
        return next;
      });
    },
    [scheduleSync]
  );

  const updateProfile = useCallback(
    (patch: Partial<StudentProfile>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
    },
    [mutateWorkspace]
  );

  const addCourse = useCallback(
    (course: Omit<Course, 'id'>) => {
      const newCourse: Course = { ...course, id: `crs-${Date.now()}` };
      mutateWorkspace((prev) => ({ ...prev, courses: [...prev.courses, newCourse] }));
    },
    [mutateWorkspace]
  );

  const deleteCourse = useCallback(
    (courseId: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        courses: prev.courses.filter((c) => c.id !== courseId),
      }));
    },
    [mutateWorkspace]
  );

  const addAssignment = useCallback(
    (item: Omit<Assignment, 'id' | 'createdAt'>) => {
      const newItem: Assignment = {
        ...item,
        id: `asg-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      mutateWorkspace((prev) => ({ ...prev, assignments: [newItem, ...prev.assignments] }));
    },
    [mutateWorkspace]
  );

  const updateAssignmentStatus = useCallback(
    (id: string, status: AssignmentStatus) => {
      mutateWorkspace((prev) => ({
        ...prev,
        assignments: prev.assignments.map((a) => (a.id === id ? { ...a, status } : a)),
      }));
    },
    [mutateWorkspace]
  );

  const deleteAssignment = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        assignments: prev.assignments.filter((a) => a.id !== id),
      }));
    },
    [mutateWorkspace]
  );

  const addStudySession = useCallback(
    (session: Omit<StudySession, 'id'>) => {
      const created: StudySession = { ...session, id: `ses-${Date.now()}` };
      mutateWorkspace((prev) => ({ ...prev, studySessions: [...prev.studySessions, created] }));
    },
    [mutateWorkspace]
  );

  const toggleStudySession = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        studySessions: prev.studySessions.map((s) =>
          s.id === id ? { ...s, completed: !s.completed } : s
        ),
      }));
    },
    [mutateWorkspace]
  );

  const deleteStudySession = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        studySessions: prev.studySessions.filter((s) => s.id !== id),
      }));
    },
    [mutateWorkspace]
  );

  const upsertDocument = useCallback((doc: MaterialDocument) => {
    setState((prev) => {
      const exists = prev.documents.some((d) => d.id === doc.id);
      return {
        ...prev,
        documents: exists
          ? prev.documents.map((d) => (d.id === doc.id ? doc : d))
          : [doc, ...prev.documents],
      };
    });
  }, []);

  const saveDocumentSummary = useCallback((docId: string, summary: DocumentSummary) => {
    setState((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d.id === docId
          ? {
              ...d,
              stage: 'Completed',
              summaries: { ...d.summaries, [summary.detailLevel]: summary },
            }
          : d
      ),
    }));
  }, []);

  const toggleDocumentOffline = useCallback((docId: string) => {
    setState((prev) => {
      const target = prev.documents.find((d) => d.id === docId);
      const nextVal = target ? !target.offlineSaved : true;
      void fetch(`/api/documents/${encodeURIComponent(docId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offlineSaved: nextVal }),
      });
      return {
        ...prev,
        documents: prev.documents.map((d) =>
          d.id === docId ? { ...d, offlineSaved: nextVal } : d
        ),
      };
    });
  }, []);

  const deleteDocument = useCallback((docId: string) => {
    setState((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== docId),
    }));
    void fetch(`/api/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
  }, []);

  const createConversation = useCallback(
    (title: string, documentIds: string[], courseId?: string) => {
      const conv: ChatConversation = {
        id: `conv-${Date.now()}`,
        title,
        documentIds,
        courseId,
        updatedAt: new Date().toISOString(),
        messages: [],
      };
      mutateWorkspace((prev) => ({
        ...prev,
        conversations: [conv, ...prev.conversations],
      }));
      return conv.id;
    },
    [mutateWorkspace]
  );

  const appendMessage = useCallback(
    (conversationId: string, message: ChatMessage, newTitle?: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                title: newTitle && c.messages.length === 0 ? newTitle : c.title,
                updatedAt: new Date().toISOString(),
                messages: [...c.messages, message],
              }
            : c
        ),
      }));
    },
    [mutateWorkspace]
  );

  const updateConversationDocuments = useCallback(
    (conversationId: string, documentIds: string[]) => {
      mutateWorkspace((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) =>
          c.id === conversationId ? { ...c, documentIds } : c
        ),
      }));
    },
    [mutateWorkspace]
  );

  const deleteConversation = useCallback(
    (conversationId: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        conversations: prev.conversations.filter((c) => c.id !== conversationId),
      }));
    },
    [mutateWorkspace]
  );

  const addGradeToSemester = useCallback(
    (semesterId: string, entry: Omit<GradeEntry, 'id'>) => {
      const created: GradeEntry = { ...entry, id: `grd-${Date.now()}` };
      mutateWorkspace((prev) => ({
        ...prev,
        semesters: prev.semesters.map((s) =>
          s.id === semesterId ? { ...s, courses: [...s.courses, created] } : s
        ),
      }));
    },
    [mutateWorkspace]
  );

  const updateGradeInSemester = useCallback(
    (semesterId: string, entryId: string, patch: Partial<GradeEntry>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        semesters: prev.semesters.map((s) =>
          s.id === semesterId
            ? {
                ...s,
                courses: s.courses.map((g) => (g.id === entryId ? { ...g, ...patch } : g)),
              }
            : s
        ),
      }));
    },
    [mutateWorkspace]
  );

  const deleteGradeFromSemester = useCallback(
    (semesterId: string, entryId: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        semesters: prev.semesters.map((s) =>
          s.id === semesterId
            ? { ...s, courses: s.courses.filter((g) => g.id !== entryId) }
            : s
        ),
      }));
    },
    [mutateWorkspace]
  );

  const addSemester = useCallback(
    (semesterNumber: number, label: string) => {
      const newSem: SemesterRecord = {
        id: `sem-${Date.now()}`,
        semesterNumber,
        label,
        courses: [],
      };
      mutateWorkspace((prev) => ({
        ...prev,
        semesters: [...prev.semesters, newSem].sort((a, b) => a.semesterNumber - b.semesterNumber),
      }));
      return newSem.id;
    },
    [mutateWorkspace]
  );

  const addScannedPage = useCallback(
    (page: ScannedPage) => {
      mutateWorkspace((prev) => ({ ...prev, scannedPages: [...prev.scannedPages, page] }));
    },
    [mutateWorkspace]
  );

  const updateScannedPage = useCallback(
    (id: string, patch: Partial<ScannedPage>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        scannedPages: prev.scannedPages.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      }));
    },
    [mutateWorkspace]
  );

  const deleteScannedPage = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        scannedPages: prev.scannedPages.filter((p) => p.id !== id),
      }));
    },
    [mutateWorkspace]
  );

  const importLmsData = useCallback(
    (courses: Course[], assignments: Assignment[]) => {
      mutateWorkspace((prev) => ({
        ...prev,
        courses: [...prev.courses, ...courses],
        assignments: [...assignments, ...prev.assignments],
      }));
    },
    [mutateWorkspace]
  );

  const resetDemoWorkspace = useCallback(async () => {
    try {
      const res = await fetch('/api/workspace/reset-demo', {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = await res.json();
      setState({
        ...data.workspace,
        documents: data.documents ?? [],
      });
    } catch {
      // Ignore error
    }
  }, []);

  return {
    state,
    loadingWorkspace,
    workspaceError,
    refreshWorkspace,
    updateProfile,
    addCourse,
    deleteCourse,
    addAssignment,
    updateAssignmentStatus,
    deleteAssignment,
    addStudySession,
    toggleStudySession,
    deleteStudySession,
    upsertDocument,
    saveDocumentSummary,
    toggleDocumentOffline,
    deleteDocument,
    createConversation,
    appendMessage,
    updateConversationDocuments,
    deleteConversation,
    addGradeToSemester,
    updateGradeInSemester,
    deleteGradeFromSemester,
    addSemester,
    addScannedPage,
    updateScannedPage,
    deleteScannedPage,
    importLmsData,
    resetDemoWorkspace,
  };
}
