import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, GraduationCap, Lock, LogIn, UserPlus } from 'lucide-react';
import type { AuthUser } from '../../types/academic';

interface LoginPageProps {
  onAuthenticated: (user: AuthUser) => void;
  onNavigate: (path: string) => void;
}

export function LoginPage({ onAuthenticated, onNavigate }: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [nim, setNim] = useState('');
  const [studyProgram, setStudyProgram] = useState('Teknik Informatika (S1)');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { email: email.trim(), password }
          : {
              email: email.trim(),
              password,
              name: name.trim(),
              nim: nim.trim(),
              studyProgram: studyProgram.trim(),
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const text = await res.text();
      const data = text ? JSON.parse(text) : {};
      if (!res.ok) {
        throw new Error(data.error || 'Autentikasi gagal. Periksa kembali data Anda.');
      }
      onAuthenticated(data.user);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menghubungi server autentikasi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/demo', {
        method: 'POST',
        credentials: 'include',
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : {};
      if (!res.ok) {
        throw new Error(data.error || 'Gagal masuk ke mode demo.');
      }
      onAuthenticated(data.user);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal memuat sesi demo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0F172A] min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </button>
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#172554] text-white flex items-center justify-center">
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-display font-bold text-base text-[#172554]">AcadeMate</span>
          </div>
        </div>

        <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7 space-y-5">
          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold text-[#0F172A]">
              {mode === 'login' ? 'Masuk ke Ruang Belajar Anda' : 'Buat Akun Mahasiswa AcadeMate'}
            </h1>
            <p className="text-xs text-slate-500">
              Dokumen, rangkuman, riwayat AI, dan transkrip IPK terisolasi privat per akun.
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-lg bg-slate-100">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMessage(null);
              }}
              className={`py-2 rounded-md text-xs font-semibold min-h-[38px] ${
                mode === 'login' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMessage(null);
              }}
              className={`py-2 rounded-md text-xs font-semibold min-h-[38px] ${
                mode === 'register' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600'
              }`}
            >
              Daftar Akun
            </button>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleFormSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Siti Aulia"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="auth-nim" className="block text-xs font-medium text-slate-700 mb-1">
                      NIM
                    </label>
                    <input
                      id="auth-nim"
                      type="text"
                      value={nim}
                      onChange={(e) => setNim(e.target.value)}
                      placeholder="2511500123"
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-prodi" className="block text-xs font-medium text-slate-700 mb-1">
                      Program Studi
                    </label>
                    <input
                      id="auth-prodi"
                      type="text"
                      value={studyProgram}
                      onChange={(e) => setStudyProgram(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 mb-1">
                Email Mahasiswa
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@student.budiluhur.ac.id"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 mb-1">
                Kata Sandi
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] disabled:opacity-50 text-white text-sm font-semibold min-h-[44px]"
            >
              {mode === 'login' ? (
                <>
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>{isSubmitting ? 'Memverifikasi...' : 'Masuk ke Dashboard'}</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>{isSubmitting ? 'Mendaftarkan...' : 'Daftar & Masuk'}</span>
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
            <p className="text-[11px] font-medium text-slate-500 text-center">
              Atau coba ruang kerja contoh mahasiswa Universitas Budi Luhur
            </p>
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-[#172554] text-xs sm:text-sm font-semibold min-h-[44px]"
            >
              <Lock className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
              <span>Masuk dengan Akun Demo UBL</span>
            </button>
          </div>

          <p className="text-[10px] text-slate-400 text-center pt-1">
            Dengan melanjutkan, Anda menyetujui{' '}
            <button type="button" onClick={() => onNavigate('/privacy')} className="underline hover:text-slate-600">
              Kebijakan Privasi
            </button>{' '}
            dan{' '}
            <button type="button" onClick={() => onNavigate('/cookies')} className="underline hover:text-slate-600">
              Kebijakan Cookie
            </button>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
