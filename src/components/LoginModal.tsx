import React, { useState, useEffect, useRef } from 'react';
import {
  LogIn,
  X,
  Flame,
  Mail,
  Lock,
  Loader2,
  AlertCircle,
  ShieldCheck,
  Smartphone,
  KeyRound,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import { AppUser } from '../types';
import {
  firebaseEmailPasswordLogin,
  completeTotpMfaSignIn,
  completePhoneMfaSignIn,
  sendPhoneMfaVerificationCode,
  isTotpMfaHint,
  isPhoneMfaHint,
  MfaChallengeError,
  MultiFactorResolver,
  MultiFactorInfo,
  PhoneMultiFactorInfo,
  RecaptchaVerifier,
  OFFICIAL_APP_DOMAIN,
  normalizeOfficerEmail,
} from '../services/firebase';

interface LoginModalProps {
  isOpen: boolean;
  initialAdminMode?: boolean;
  onClose: () => void;
  onLogin: (user: AppUser) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  initialAdminMode = false,
  onClose,
  onLogin,
}) => {
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [rolePreference, setRolePreference] = useState<'admin' | 'user'>(initialAdminMode ? 'admin' : 'user');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // MFA Challenge State
  const [mfaResolver, setMfaResolver] = useState<MultiFactorResolver | null>(null);
  const [mfaEmail, setMfaEmail] = useState<string>('');
  const [selectedHintIndex, setSelectedHintIndex] = useState<number>(0);
  const [mfaOtpCode, setMfaOtpCode] = useState('');
  const [smsVerificationId, setSmsVerificationId] = useState<string | null>(null);
  const [isSendingSms, setIsSendingSms] = useState(false);
  const [smsCooldown, setSmsCooldown] = useState(0);

  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  const clearRecaptcha = () => {
    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      recaptchaVerifierRef.current = null;
    }
  };

  const resetMfaState = () => {
    clearRecaptcha();
    setMfaResolver(null);
    setMfaEmail('');
    setSelectedHintIndex(0);
    setMfaOtpCode('');
    setSmsVerificationId(null);
    setIsSendingSms(false);
    setSmsCooldown(0);
  };

  useEffect(() => {
    if (isOpen) {
      setRolePreference(initialAdminMode ? 'admin' : 'user');
      setErrorMessage(null);
      resetMfaState();
    } else {
      resetMfaState();
    }
    return () => {
      clearRecaptcha();
    };
  }, [isOpen, initialAdminMode]);

  useEffect(() => {
    if (smsCooldown <= 0) return;
    const timer = setTimeout(() => setSmsCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [smsCooldown]);

  const activeHint: MultiFactorInfo | null =
    mfaResolver && mfaResolver.hints.length > 0
      ? mfaResolver.hints[selectedHintIndex] || mfaResolver.hints[0]
      : null;

  const triggerSmsVerification = async (
    resolver: MultiFactorResolver,
    hint: PhoneMultiFactorInfo
  ) => {
    if (!recaptchaContainerRef.current) {
      setErrorMessage('Kontainer reCAPTCHA belum siap. Silakan coba klik Kirim Kode SMS.');
      return;
    }
    clearRecaptcha();
    setIsSendingSms(true);
    setErrorMessage(null);
    try {
      const { verificationId, recaptchaVerifier } = await sendPhoneMfaVerificationCode(
        resolver,
        hint,
        recaptchaContainerRef.current
      );
      recaptchaVerifierRef.current = recaptchaVerifier;
      setSmsVerificationId(verificationId);
      setSmsCooldown(60);
    } catch (err: any) {
      console.error('Firebase MFA SMS send error:', err);
      setErrorMessage(err?.message || 'Gagal mengirim kode OTP SMS.');
    } finally {
      setIsSendingSms(false);
    }
  };

  // Auto-trigger SMS send if user enters MFA screen with a phone factor selected
  useEffect(() => {
    if (!isOpen || !mfaResolver || !activeHint) return;
    if (isPhoneMfaHint(activeHint) && !smsVerificationId && !isSendingSms) {
      const timer = setTimeout(() => {
        if (recaptchaContainerRef.current) {
          triggerSmsVerification(mfaResolver, activeHint);
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isOpen, mfaResolver, selectedHintIndex]);

  if (!isOpen) return null;

  // Step 1: Firebase Email/Password Login
  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput || !passwordInput) {
      setErrorMessage('Harap isi alamat email dan kata sandi');
      return;
    }
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const { appUser } = await firebaseEmailPasswordLogin(emailInput, passwordInput, rolePreference);
      onLogin(appUser);
      onClose();
    } catch (err: any) {
      if (err instanceof MfaChallengeError || err?.code === 'auth/multi-factor-auth-required') {
        const challenge = err as MfaChallengeError;
        const resolver = challenge.resolver;
        // Prefer TOTP factor first if enrolled alongside SMS
        const totpIdx = resolver.hints.findIndex((h) => isTotpMfaHint(h));
        setMfaResolver(resolver);
        setMfaEmail(challenge.email || normalizeOfficerEmail(emailInput));
        setSelectedHintIndex(totpIdx >= 0 ? totpIdx : 0);
        setMfaOtpCode('');
        setSmsVerificationId(null);
        setErrorMessage(null);
      } else {
        console.error('Firebase Email Login Error:', err);
        setErrorMessage(err?.message || 'Gagal autentikasi Firebase Email/Password');
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: MFA Challenge Verification (TOTP or SMS)
  const handleMfaVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaResolver || !activeHint) return;

    const cleanCode = mfaOtpCode.replace(/\s+/g, '').trim();
    if (cleanCode.length < 6) {
      setErrorMessage('Masukkan 6 digit kode verifikasi OTP.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      let result: { appUser: AppUser };
      if (isTotpMfaHint(activeHint)) {
        result = await completeTotpMfaSignIn(
          mfaResolver,
          activeHint.uid,
          cleanCode,
          mfaEmail,
          rolePreference
        );
      } else if (isPhoneMfaHint(activeHint)) {
        if (!smsVerificationId) {
          setErrorMessage('Klik "Kirim Kode SMS" terlebih dahulu sebelum memverifikasi kode.');
          setIsLoading(false);
          return;
        }
        result = await completePhoneMfaSignIn(
          mfaResolver,
          smsVerificationId,
          cleanCode,
          mfaEmail,
          rolePreference
        );
      } else {
        throw new Error('Metode MFA tidak dikenali.');
      }

      clearRecaptcha();
      onLogin(result.appUser);
      onClose();
    } catch (err: any) {
      console.error('Firebase MFA Verify Error:', err);
      setErrorMessage(err?.message || 'Kode verifikasi MFA tidak sesuai.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectFactor = (index: number) => {
    clearRecaptcha();
    setSelectedHintIndex(index);
    setMfaOtpCode('');
    setSmsVerificationId(null);
    setSmsCooldown(0);
    setErrorMessage(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl relative max-h-[90vh] overflow-y-auto">

        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${
              mfaResolver
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                : 'bg-gradient-to-tr from-amber-500/20 to-orange-500/20 border-amber-500/30 text-amber-400'
            }`}>
              {mfaResolver ? <ShieldCheck className="w-5 h-5" /> : <Flame className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">
                  {mfaResolver
                    ? 'Verifikasi MFA (2FA)'
                    : initialAdminMode
                    ? 'Akses Administrator'
                    : 'Login Sistem'}
                </h3>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                  mfaResolver
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : initialAdminMode
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                }`}>
                  {mfaResolver ? '2FA Aktif' : initialAdminMode ? 'Admin' : 'Online'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Bapenda HSU &bull; {OFFICIAL_APP_DOMAIN}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              resetMfaState();
              onClose();
            }}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Firebase Live Indicator */}
        <div className="mt-4 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-2 text-slate-300 truncate pr-2">
            <Flame className="w-4 h-4 text-orange-400 shrink-0" />
            <span className="truncate">
              {mfaResolver ? `Akun: ${mfaEmail}` : `Domain: https://${OFFICIAL_APP_DOMAIN}/`}
            </span>
          </div>
          <span className="text-emerald-400 font-bold flex items-center gap-1 shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            {mfaResolver ? 'MFA Siap' : 'Terhubung'}
          </span>
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <div className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* STEP 1: Email & Password Form */}
        {!mfaResolver ? (
          <form onSubmit={handleEmailPasswordSubmit} className="py-4 space-y-3.5">
            {initialAdminMode && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Pilih Peran Akun
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRolePreference('admin')}
                    className={`py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                      rolePreference === 'admin'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    Admin Bapenda
                  </button>
                  <button
                    type="button"
                    onClick={() => setRolePreference('user')}
                    className={`py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                      rolePreference === 'user'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    User / Petugas
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Email / Username Petugas (@{OFFICIAL_APP_DOMAIN})
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="text"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder={rolePreference === 'admin' ? `admin@${OFFICIAL_APP_DOMAIN}` : `petugas@${OFFICIAL_APP_DOMAIN}`}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>
              {emailInput.trim() && !emailInput.includes('@') && (
                <p className="text-[10px] text-emerald-400 mt-1 font-mono">
                  Login sebagai: {normalizeOfficerEmail(emailInput)}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>Masuk dengan Email / Sandi</span>
            </button>
          </form>
        ) : (
          /* STEP 2: Firebase MFA Challenge Form (TOTP Authenticator or Phone SMS) */
          <form onSubmit={handleMfaVerifySubmit} className="py-4 space-y-4">
            {/* Multiple Enrolled Factors Selector */}
            {mfaResolver.hints.length > 1 && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Pilih Metode Verifikasi MFA
                </label>
                <div className="space-y-1.5">
                  {mfaResolver.hints.map((hint, idx) => {
                    const isTotp = isTotpMfaHint(hint);
                    const isPhone = isPhoneMfaHint(hint);
                    const selected = idx === selectedHintIndex;
                    return (
                      <button
                        key={hint.uid}
                        type="button"
                        onClick={() => handleSelectFactor(idx)}
                        className={`w-full p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                          selected
                            ? 'bg-emerald-500/15 border-emerald-500/45 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        {isPhone ? (
                          <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <KeyRound className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">
                            {hint.displayName || (isTotp ? 'Aplikasi Authenticator (TOTP)' : 'SMS OTP')}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {isPhone ? `SMS ke ${hint.phoneNumber}` : 'Kode 6 digit dari Google / Microsoft Authenticator'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Active Factor Instructions */}
            {activeHint && isTotpMfaHint(activeHint) && (
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-1">
                <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4" />
                  <span>{activeHint.displayName || 'Aplikasi Authenticator (TOTP)'}</span>
                </p>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Buka aplikasi Authenticator (Google Authenticator / Authy / Microsoft Authenticator) di perangkat Anda, lalu masukkan 6 digit kode OTP yang tampil.
                </p>
              </div>
            )}

            {activeHint && isPhoneMfaHint(activeHint) && (
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4" />
                    <span>Verifikasi SMS ({activeHint.phoneNumber})</span>
                  </p>
                  <button
                    type="button"
                    disabled={isSendingSms || smsCooldown > 0}
                    onClick={() => triggerSmsVerification(mfaResolver, activeHint)}
                    className="text-[11px] font-bold text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${isSendingSms ? 'animate-spin' : ''}`} />
                    <span>
                      {isSendingSms
                        ? 'Mengirim...'
                        : smsCooldown > 0
                        ? `Kirim Ulang (${smsCooldown}d)`
                        : smsVerificationId
                        ? 'Kirim Ulang SMS'
                        : 'Kirim Kode SMS'}
                    </span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {smsVerificationId
                    ? `Kode OTP 6 digit telah dikirim via SMS ke nomor ${activeHint.phoneNumber}.`
                    : 'Mempersiapkan pengiriman kode OTP SMS ke nomor terdaftar Anda...'}
                </p>
              </div>
            )}

            {/* Invisible reCAPTCHA container required by Firebase Phone MFA */}
            <div ref={recaptchaContainerRef} />

            {/* 6-Digit OTP Input */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Kode Verifikasi OTP (6 Digit)
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                value={mfaOtpCode}
                onChange={(e) => setMfaOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-2xl px-4 py-3 text-center text-xl font-mono font-extrabold tracking-[0.45em] text-white placeholder-slate-700 focus:outline-none"
                required
              />
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="submit"
                disabled={isLoading || mfaOtpCode.trim().length < 6}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                <span>Verifikasi MFA &amp; Masuk</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  resetMfaState();
                  setErrorMessage(null);
                }}
                className="w-full py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali ke Email / Sandi</span>
              </button>
            </div>
          </form>
        )}

        {/* Footer */}
        <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
          <span className="text-[10px] text-slate-500 font-mono">
            Database: ai-studio-sipotensibp2rdpo
          </span>
          <button
            type="button"
            onClick={() => {
              resetMfaState();
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>

      </div>
    </div>
  );
};
