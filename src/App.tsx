  import React, { useCallback, useEffect, useState } from 'react';
  import { AppShell } from './components/layout/AppShell';
  import { AssistantView } from './features/assistant/AssistantView';
  import { LoginPage } from './features/auth/LoginPage';
  import { DashboardView } from './features/dashboard/DashboardView';
  import { GpaAnalyticsView } from './features/gpa/GpaAnalyticsView';
  import { LandingPage } from './features/landing/LandingPage';
  import { MaterialsView } from './features/materials/MaterialsView';
  import { PlannerView } from './features/planner/PlannerView';
  import { ProfileAndDocsView } from './features/profile/ProfileAndDocsView';
  import { ScannerView } from './features/scanner/ScannerView';
  import { useAcademicStore } from './hooks/useAcademicStore';
  import { PolicyPage } from '../docs/policies/PolicyPage';
  import type { AuthUser, NavSection } from './types/academic';

  type RoutePath = '/' | '/login' | '/dashboard' | '/privacy' | '/cookies';

  function parseRouteLocation(): { path: RoutePath; section: NavSection; redirectParam: string | null } {
    const rawPath = window.location.pathname.replace(/\/+$/, '') || '/';
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab') as NavSection | null;
    const redirectParam = params.get('redirect');
    const validSections = new Set<NavSection>([
      'dashboard',
      'assistant',
      'materials',
      'planner',
      'gpa',
      'scanner',
      'profile',
    ]);

    if (rawPath === '/privacy') {
      return { path: '/privacy', section: 'dashboard', redirectParam: null };
    }
    if (rawPath === '/cookies') {
      return { path: '/cookies', section: 'dashboard', redirectParam: null };
    }
    if (rawPath === '/login') {
      return { path: '/login', section: 'dashboard', redirectParam };
    }
    if (rawPath === '/dashboard') {
      const section = tabParam && validSections.has(tabParam) ? tabParam : 'dashboard';
      return { path: '/dashboard', section, redirectParam };
    }
    return { path: '/', section: 'dashboard', redirectParam };
  }

  export default function App() {
    const [authUser, setAuthUser] = useState<AuthUser | null>(null);
    const [authChecking, setAuthChecking] = useState(true);
    const [route, setRoute] = useState<{
      path: RoutePath;
      section: NavSection;
      redirectParam: string | null;
    }>(() => parseRouteLocation());
    const [assistantTargetDocId, setAssistantTargetDocId] = useState<string | null>(null);

    const navigateUrl = useCallback((targetUrl: string, replace: boolean = false) => {
      const method = replace ? 'replaceState' : 'pushState';
      window.history[method]({}, '', targetUrl);
      setRoute(parseRouteLocation());
    }, []);

    useEffect(() => {
      const onPopState = () => setRoute(parseRouteLocation());
      window.addEventListener('popstate', onPopState);
      return () => window.removeEventListener('popstate', onPopState);
    }, []);

    useEffect(() => {
      let active = true;
      fetch('/api/auth/session', { credentials: 'include' })
        .then(async (res) => {
          if (!active) return;
          if (res.ok) {
            const data = await res.json();
            setAuthUser(data.user ?? null);
          } else {
            setAuthUser(null);
          }
        })
        .catch(() => {
          if (active) setAuthUser(null);
        })
        .finally(() => {
          if (active) setAuthChecking(false);
        });
      return () => {
        active = false;
      };
    }, []);

    // Auth route guard redirects
    useEffect(() => {
      if (authChecking) return;
      if (route.path === '/dashboard' && !authUser) {
        const target = `${window.location.pathname}${window.location.search}`;
        navigateUrl(`/login?redirect=${encodeURIComponent(target)}`, true);
      } else if (route.path === '/login' && authUser) {
        const safeRedirect =
          route.redirectParam && route.redirectParam.startsWith('/dashboard')
            ? route.redirectParam
            : '/dashboard';
        navigateUrl(safeRedirect, true);
      }
    }, [authChecking, authUser, route.path, route.redirectParam, navigateUrl]);

    const {
      state,
      loadingWorkspace,
      upsertDocument,
      saveDocumentSummary,
      toggleDocumentOffline,
      deleteDocument,
      updateProfile,
      addCourse,
      deleteCourse,
      addAssignment,
      updateAssignmentStatus,
      deleteAssignment,
      addStudySession,
      toggleStudySession,
      deleteStudySession,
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
    } = useAcademicStore(authUser);

    const navigateSection = useCallback(
      (section: NavSection) => {
        const nextUrl = section === 'dashboard' ? '/dashboard' : `/dashboard?tab=${section}`;
        navigateUrl(nextUrl);
      },
      [navigateUrl]
    );

    const handleAuthenticated = useCallback(
      (user: AuthUser) => {
        setAuthUser(user);
        const safeRedirect =
          route.redirectParam && route.redirectParam.startsWith('/dashboard')
            ? route.redirectParam
            : '/dashboard';
        navigateUrl(safeRedirect, true);
      },
      [route.redirectParam, navigateUrl]
    );

    const handleLogout = useCallback(async () => {
      try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      } catch {
        // Ignore network errors on logout
      }
      setAuthUser(null);
      navigateUrl('/', true);
    }, [navigateUrl]);

    const handleOpenAiWithDoc = (docId: string) => {
      setAssistantTargetDocId(docId);
      const doc = state.documents.find((d) => d.id === docId);
      createConversation(doc ? `Tanya: ${doc.title.slice(0, 32)}` : 'Diskusi Materi', [docId], doc?.courseId);
      navigateSection('assistant');
    };

    const handleAskAiAboutCourse = (courseId: string) => {
      const matchingDocs = state.documents
        .filter((d) => d.courseId === courseId && d.stage === 'Completed')
        .map((d) => d.id);
      const course = state.courses.find((c) => c.id === courseId);
      createConversation(
        course ? `Belajar ${course.name}` : 'Diskusi Mata Kuliah',
        matchingDocs,
        courseId
      );
      navigateSection('assistant');
    };

    const getPrimaryTopAction = (): { label: string; handler: () => void } => {
      switch (route.section) {
        case 'materials':
          return { label: 'Tanya AI', handler: () => navigateSection('assistant') };
        case 'planner':
          return { label: 'Scan Catatan', handler: () => navigateSection('scanner') };
        case 'assistant':
          return { label: 'Unggah Materi', handler: () => navigateSection('materials') };
        case 'gpa':
          return { label: 'Buka Planner', handler: () => navigateSection('planner') };
        case 'scanner':
          return { label: 'Pustaka Materi', handler: () => navigateSection('materials') };
        default:
          return { label: 'Unggah Materi', handler: () => navigateSection('materials') };
      }
    };

    if (route.path === '/privacy') {
      return <PolicyPage slug="privacy" onNavigate={(p: string) => navigateUrl(p)} />;
    }
    if (route.path === '/cookies') {
      return <PolicyPage slug="cookies" onNavigate={(p: string) => navigateUrl(p)} />;
    }

    // Public routes: / and /login
    if (route.path === '/') {
      return <LandingPage authUser={authUser} onNavigate={(p) => navigateUrl(p)} />;
    }

    if (route.path === '/login') {
      if (authChecking) {
        return (
          <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-slate-500">
            Memeriksa sesi autentikasi...
          </div>
        );
      }
      return <LoginPage onAuthenticated={handleAuthenticated} onNavigate={(p) => navigateUrl(p)} />;
    }

    // Protected route: /dashboard
    if (authChecking || !authUser) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-slate-500">
          Memverifikasi akses dashboard...
        </div>
      );
    }

    const primaryAction = getPrimaryTopAction();
    const activeSection = route.section;

    return (
      <AppShell
        activeSection={activeSection}
        onNavigate={navigateSection}
        onGoHome={() => navigateUrl('/')}
        onLogout={handleLogout}
        profile={state.profile}
        primaryActionLabel={primaryAction.label}
        onPrimaryAction={primaryAction.handler}
      >
        {loadingWorkspace ? (
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center text-sm text-slate-500">
            Memuat data akademik Anda...
          </div>
        ) : (
          <>
            {activeSection === 'dashboard' && (
              <DashboardView
                profile={state.profile}
                courses={state.courses}
                assignments={state.assignments}
                studySessions={state.studySessions}
                documents={state.documents}
                semesters={state.semesters}
                onNavigate={navigateSection}
                onToggleAssignment={(id, current) =>
                  updateAssignmentStatus(id, current === 'completed' ? 'todo' : 'completed')
                }
                onAskAiAboutCourse={handleAskAiAboutCourse}
              />
            )}

            {activeSection === 'assistant' && (
              <AssistantView
                conversations={state.conversations}
                documents={state.documents}
                courses={state.courses}
                initialDocumentId={assistantTargetDocId}
                onCreateConversation={createConversation}
                onAppendMessage={appendMessage}
                onUpdateConversationDocs={updateConversationDocuments}
                onDeleteConversation={deleteConversation}
              />
            )}

            {activeSection === 'materials' && (
              <MaterialsView
                documents={state.documents}
                courses={state.courses}
                onUpsertDocument={upsertDocument}
                onSaveSummary={saveDocumentSummary}
                onToggleOffline={toggleDocumentOffline}
                onDeleteDocument={deleteDocument}
                onAskAiWithDoc={handleOpenAiWithDoc}
              />
            )}

            {activeSection === 'planner' && (
              <PlannerView
                courses={state.courses}
                assignments={state.assignments}
                studySessions={state.studySessions}
                onAddAssignment={addAssignment}
                onUpdateAssignmentStatus={updateAssignmentStatus}
                onDeleteAssignment={deleteAssignment}
                onAddCourse={addCourse}
                onDeleteCourse={deleteCourse}
                onAddStudySession={addStudySession}
                onToggleStudySession={toggleStudySession}
                onDeleteStudySession={deleteStudySession}
              />
            )}

            {activeSection === 'gpa' && (
              <GpaAnalyticsView
                semesters={state.semesters}
                assignments={state.assignments}
                targetIpk={state.profile.targetIpk}
                onUpdateTargetIpk={(val) => updateProfile({ targetIpk: val })}
                onAddSemester={addSemester}
                onAddGrade={addGradeToSemester}
                onUpdateGrade={updateGradeInSemester}
                onDeleteGrade={deleteGradeFromSemester}
              />
            )}

            {activeSection === 'scanner' && (
              <ScannerView
                pages={state.scannedPages}
                onAddPage={addScannedPage}
                onUpdatePage={updateScannedPage}
                onDeletePage={deleteScannedPage}
              />
            )}

            {activeSection === 'profile' && (
              <ProfileAndDocsView
                profile={state.profile}
                courses={state.courses}
                assignments={state.assignments}
                documents={state.documents}
                semesters={state.semesters}
                onUpdateProfile={updateProfile}
                onImportLmsData={importLmsData}
                onResetWorkspace={resetDemoWorkspace}
              />
            )}
          </>
        )}
      </AppShell>
    );
  }
