import React, { useState } from "react";
import {
  BookOpen,
  CalendarCheck,
  Camera,
  FileText,
  GraduationCap,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from 'motion/react';
import type { NavSection, StudentProfile } from "../../types/academic";

interface AppShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onGoHome: () => void;
  onLogout: () => void;
  profile: StudentProfile;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  children: React.ReactNode;
}

const DESKTOP_NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "assistant", label: "AI Assistant", icon: Sparkles },
  { id: "materials", label: "Materials & Summarizer", icon: FileText },
  { id: "planner", label: "Academic Planner", icon: CalendarCheck },
  { id: "gpa", label: "GPA & Analytics", icon: GraduationCap },
  { id: "scanner", label: "Smart Scanner", icon: Camera },
  { id: "profile", label: "Profile & Blueprint", icon: BookOpen },
];

const MOBILE_BOTTOM_NAV: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "dashboard", label: "Home", icon: Home },
  { id: "assistant", label: "AI", icon: MessageSquare },
  { id: "planner", label: "Planner", icon: CalendarCheck },
  { id: "materials", label: "Files", icon: FileText },
  { id: "profile", label: "Profile", icon: User },
];

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: "Academic Overview",
  assistant: "AI Learning Assistant",
  materials: "Materials & Summarizer",
  planner: "Academic Management",
  gpa: "GPA & Academic Analytics",
  scanner: "Smart Document Scanner",
  profile: "Profile, LMS & Blueprint",
};

export function AppShell({
  activeSection,
  onNavigate,
  onGoHome,
  onLogout,
  profile,
  primaryActionLabel,
  onPrimaryAction,
  children,
}: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Desktop Persistent Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-white border-r border-[#E2E8F0] transition-[width] duration-200 sticky top-0 h-screen ${
          sidebarCollapsed ? "w-[76px]" : "w-[256px]"
        }`}
        aria-label="Navigasi Utama"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 -right-6 h-full w-6 bg-gradient-to-r from-white/70 to-transparent"
        />
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => onNavigate("dashboard")}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-[#2563EB] rounded-lg min-h-[40px]"
            aria-label="AcadeMate Beranda"
          >
            <span className="w-8 h-8 rounded-lg bg-[#172554] text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
            </span>
            {!sidebarCollapsed && (
              <span className="font-display font-bold text-lg tracking-tight text-[#172554] whitespace-nowrap">
                AcadeMate
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={
              sidebarCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"
            }
            className="p-2 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav
          className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
          aria-label="Menu Modul"
        >
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                aria-current={isActive ? "page" : undefined}
                className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-200 min-h-[42px] focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                  isActive
                    ? "text-white"
                    : "text-slate-600 hover:text-[#0F172A] hover:bg-slate-100"
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="sidebar-active-pill"
                    className="absolute inset-0 rounded-lg bg-[#172554]"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
                <Icon
                  className="relative w-4 h-4 shrink-0"
                  aria-hidden="true"
                />
                {!sidebarCollapsed && (
                  <span className="relative truncate whitespace-nowrap">
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E2E8F0] space-y-1.5">
          <button
            type="button"
            onClick={() => onNavigate("profile")}
            className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-slate-100 transition-colors text-left focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            aria-label={`Profil ${profile.name}`}
          >
            <span className="w-9 h-9 rounded-lg bg-[#2563EB]/10 text-[#172554] font-display font-bold text-sm flex items-center justify-center shrink-0">
              {profile.name
                .split(" ")
                .slice(0, 2)
                .map((n) => n[0])
                .join("")}
            </span>
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#0F172A] truncate">
                  {profile.name}
                </p>
                <p className="text-xs text-slate-500 font-mono truncate">
                  {profile.nim} · Sem {profile.currentSemester}
                </p>
              </div>
            )}
          </button>
          <div
            className={`flex items-center gap-1.5 ${sidebarCollapsed ? "flex-col" : ""}`}
          >
            <button
              type="button"
              onClick={onGoHome}
              title="Halaman Beranda"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-[#0F172A] min-h-[36px]"
            >
              <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && <span>Beranda</span>}
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Keluar"
              aria-label="Keluar dari akun"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-[#EF4444] min-h-[36px]"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && <span>Keluar</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Tablet Slide-Over Drawer (640px - 1023px or mobile quick access to GPA/Scanner) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className="relative w-72 max-w-[82vw] bg-white h-full border-r border-[#E2E8F0] flex flex-col z-10"
              aria-label="Menu Lengkap"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 -right-6 h-full w-6 bg-gradient-to-r from-white/70 to-transparent"
              />
              <div className="h-14 px-4 flex items-center justify-between border-b border-[#E2E8F0]">
                <span className="font-display font-bold text-lg text-[#172554]">AcadeMate</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {DESKTOP_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigate(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`relative w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] transition-colors duration-200 ${
                        isActive ? 'text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="mobile-sidebar-active-pill"
                          className="absolute inset-0 rounded-lg bg-[#172554]"
                          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                        />
                      )}
                      <Icon className="relative w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="relative whitespace-nowrap">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="p-3 border-t border-[#E2E8F0] grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onGoHome();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#E2E8F0] text-xs font-medium text-slate-700 min-h-[44px]"
                >
                  <Home className="w-4 h-4" />
                  <span>Beranda</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 min-h-[44px]"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Keluar</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Compact sticky height (48px mobile, 64px desktop) */}
        <header className="sticky top-0 z-30 h-12 lg:h-16 bg-white/95 backdrop-blur border-b border-[#E2E8F0] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka semua modul"
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0 text-sm">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap">
                AcadeMate
              </span>
              <span
                className="hidden sm:inline text-slate-300"
                aria-hidden="true"
              >
                /
              </span>
              <h1 className="font-display font-semibold text-sm sm:text-base lg:text-lg text-[#0F172A] truncate">
                {SECTION_TITLES[activeSection]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {primaryActionLabel && onPrimaryAction && (
              <button
                type="button"
                onClick={onPrimaryAction}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] lg:min-h-[40px] focus-visible:outline-2 focus-visible:outline-[#172554]"
              >
                <Plus
                  className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{primaryActionLabel}</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 lg:py-7 pb-20 lg:pb-10 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (5 items, >=44x44px touch targets, <=15% sticky height budget) */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E2E8F0] safe-pb"
        aria-label="Navigasi Bawah Mobile"
      >
        <div className="grid grid-cols-5 h-14">
          {MOBILE_BOTTOM_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? "page" : undefined}
                aria-label={item.label}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] min-w-[44px] text-[11px] font-medium transition-colors ${
                  isActive
                    ? "text-[#2563EB]"
                    : "text-slate-500 hover:text-[#0F172A]"
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
