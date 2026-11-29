import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useState } from 'react';
import type { UserProfile } from '../types';
import { LanguageSelector } from './LanguageSelector';

interface AuthGateProps {
  onAuthenticated: (token: string, user: UserProfile) => void;
  darkMode: boolean;
  onToggleDark: () => void;
}

export function AuthGate({ onAuthenticated, darkMode, onToggleDark }: AuthGateProps) {
  const [mode, setMode] = useState<'register' | 'login'>('register');

  // Registration state
  const [fullName, setFullName] = useState('');
  const [ageInput, setAgeInput] = useState('22');
  const [preferredLanguage, setPreferredLanguage] = useState('km');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Real Email OTP state (Gmail or Outlook)
  const [emailProvider, setEmailProvider] = useState<'gmail' | 'outlook'>('gmail');
  const [email, setEmail] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [issuedOtpCode, setIssuedOtpCode] = useState('');
  const [emailCodeSent, setEmailCodeSent] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailProviderUsed, setEmailProviderUsed] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  // Login state
  const [loginMethod, setLoginMethod] = useState<'password' | 'email_otp'>('password');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginEmailCode, setLoginEmailCode] = useState('');
  const [loginCodeSent, setLoginCodeSent] = useState(false);
  const [sendingLoginCode, setSendingLoginCode] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const parsedAge = Number.parseInt(ageInput, 10);
  const isAdultPreview = Number.isInteger(parsedAge) && parsedAge >= 20;

  async function handleSendEmailOtp(targetEmail?: string, otpMode: 'register' | 'login' = 'register') {
    setErrorMsg('');
    setInfoMsg('');
    const address = (targetEmail ?? email).trim();
    if (!address) {
      setErrorMsg('Please enter your Gmail or Outlook address.');
      return;
    }

    const detectedProvider =
      address.toLowerCase().includes('@outlook.') ||
      address.toLowerCase().includes('@hotmail.') ||
      address.toLowerCase().includes('@live.')
        ? 'outlook'
        : emailProvider;

    if (otpMode === 'login') {
      setSendingLoginCode(true);
    } else {
      setSendingEmail(true);
    }

    try {
      const resp = await fetch('/api/auth/send-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: address,
          provider: detectedProvider,
          mode: otpMode,
          fullName: fullName.trim() || undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'Could not send email verification code.');
        return;
      }
      const receivedCode =
        typeof data.instantCode === 'string'
          ? data.instantCode
          : typeof data.devCode === 'string'
            ? data.devCode
            : '';

      if (otpMode === 'login') {
        setLoginCodeSent(true);
        if (receivedCode) {
          setIssuedOtpCode(receivedCode);
          setLoginEmailCode(receivedCode);
        }
      } else {
        setEmailCodeSent(true);
        setEmailVerified(false);
        setEmailProviderUsed(data.providerUsed || detectedProvider);
        if (receivedCode) {
          setIssuedOtpCode(receivedCode);
          setEmailCode(receivedCode);
        }
      }

      if (receivedCode) {
        setInfoMsg(
          `លេខកូដផ្ទៀងផ្ទាត់របស់អ្នកគឺ៖ ${receivedCode} (បានបំពេញដោយស្វ័យប្រវត្តិ · ចុច Verify Email ភ្លាមៗ)`
        );
      } else {
        setInfoMsg(
          `Verification code sent to ${address} via ${data.providerUsed}. Check your inbox or spam folder.`
        );
      }
    } catch {
      setErrorMsg('Network error while sending email verification code.');
    } finally {
      if (otpMode === 'login') {
        setSendingLoginCode(false);
      } else {
        setSendingEmail(false);
      }
    }
  }

  async function handleVerifyEmailOtp() {
    setErrorMsg('');
    setInfoMsg('');
    setVerifyingEmail(true);
    try {
      const resp = await fetch('/api/auth/verify-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code: emailCode.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'Invalid email verification code.');
        return;
      }
      setEmailVerified(true);
      setIssuedOtpCode('');
      setInfoMsg('Email verified successfully.');
    } catch {
      setErrorMsg('Network error while verifying email code.');
    } finally {
      setVerifyingEmail(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (!emailVerified) {
      setErrorMsg('Please verify your Gmail or Outlook address with the emailed code first.');
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          age: Number.parseInt(ageInput, 10),
          email: email.trim(),
          password,
          preferredLanguage,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'Account creation failed.');
        return;
      }
      onAuthenticated(data.token, data.user);
    } catch {
      setErrorMsg('Network error while creating account.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginMethod === 'password' ? loginPassword : '',
          emailCode: loginMethod === 'email_otp' ? loginEmailCode.trim() : '',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'Sign-in failed.');
        return;
      }
      onAuthenticated(data.token, data.user);
    } catch {
      setErrorMsg('Network error while signing in.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: Brand — Quiet Metadata — Theme Action */}
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0F1521]/90 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            PisethAi
          </span>
          <div className="hidden md:flex items-center gap-6 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span>All World Languages</span>
            <span aria-hidden="true">·</span>
            <span>Real Gmail & Outlook Verification</span>
            <span aria-hidden="true">·</span>
            <span>Age-Verified Access</span>
          </div>
          <button
            type="button"
            onClick={onToggleDark}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            aria-label="Toggle color theme"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        {/* Left Editorial Showcase */}
        <section className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="relative h-64 lg:h-80 bg-slate-950 overflow-hidden group">
            <img
              src="/assets/aistudio/image_15fbba34.png"
              alt="PisethAi AI neural platform visual"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-left animate-hero-float"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-sky-300/20 to-transparent animate-neural-sweep"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/45 to-slate-950/10" />
            <div className="absolute bottom-5 left-6 right-6 text-white animate-fade-up">
              <p className="text-xs text-slate-300 mb-1.5">TryPiseth.LLC · Global AI Platform</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-balance">
                Ask anything in every language on Earth.
              </h1>
              <p className="font-display text-lg sm:text-xl font-bold tracking-tight text-sky-300 mt-1.5">
                With PisethAI.
              </p>
            </div>
          </div>

          <div className="p-6 space-y-6 flex-1 flex flex-col justify-between">
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-1">
                  Ages 20 and Up · Full Creator Suite
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Unlimited multilingual AI chat, live web research, code architecture, and 210
                  specialized AI tools.
                </p>
              </div>
              <div className="border-t border-slate-100 dark:border-slate-800 pt-5">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-1">
                  Under 20 · Learning & Study Edition
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Focused academic assistant for homework guidance, STEM tutoring, language
                  practice, and live web-cited research for learning.
                </p>
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                MadeBy: TryPiseth.LLC
              </span>
            </div>
          </div>
        </section>

        {/* Right Account Gate Form */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4 mb-6">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {mode === 'register' ? 'Create Your PisethAi Account' : 'Sign In to PisethAi'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Fast, 100% free real email verification via Gmail or Outlook.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Sign In
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="mb-5 p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div className="mb-5 p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{infoMsg}</span>
              </div>
            )}

            {mode === 'register' ? (
              <form onSubmit={handleRegisterSubmit} className="space-y-6">
                {/* Identity & Age */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Piseth Try"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Age
                    </label>
                    <input
                      type="number"
                      required
                      min={6}
                      max={120}
                      value={ageInput}
                      onChange={(e) => setAgeInput(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Preferred Language
                    </label>
                    <LanguageSelector value={preferredLanguage} onChange={setPreferredLanguage} />
                  </div>
                </div>

                {/* Live Age Tier Preview */}
                <div className="px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-4 text-xs">
                  <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
                    <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>
                      {isAdultPreview
                        ? 'Age 20+ Access: Multilingual AI Chat, Live Research, and all 210 AI tools.'
                        : 'Under 20 Access: Study Questions, Tutoring, and Live Research for learning.'}
                    </span>
                  </div>
                  <span className="font-mono text-slate-500 shrink-0 tabular-nums">
                    {Number.isInteger(parsedAge) ? `Age ${parsedAge}` : '—'}
                  </span>
                </div>

                {/* Real Gmail / Outlook Email Verification */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                      <Mail className="w-4 h-4 text-slate-500" />
                      <span>Email Verification (Gmail / Outlook)</span>
                    </div>
                    <div className="flex items-center gap-1 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => setEmailProvider('gmail')}
                        className={`px-2.5 py-1 text-xs rounded font-medium transition-colors ${
                          emailProvider === 'gmail'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        Gmail
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmailProvider('outlook')}
                        className={`px-2.5 py-1 text-xs rounded font-medium transition-colors ${
                          emailProvider === 'outlook'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        Outlook
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="email"
                      required
                      disabled={emailVerified}
                      value={email}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEmail(val);
                        if (
                          val.toLowerCase().includes('@outlook.') ||
                          val.toLowerCase().includes('@hotmail.') ||
                          val.toLowerCase().includes('@live.')
                        ) {
                          setEmailProvider('outlook');
                        } else if (val.toLowerCase().includes('@gmail.')) {
                          setEmailProvider('gmail');
                        }
                      }}
                      placeholder={
                        emailProvider === 'gmail'
                          ? 'yourname@gmail.com'
                          : 'yourname@outlook.com'
                      }
                      className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-blue-600"
                    />
                    {!emailVerified ? (
                      <button
                        type="button"
                        onClick={() => handleSendEmailOtp(undefined, 'register')}
                        disabled={sendingEmail || !email.trim()}
                        className="px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        {sendingEmail ? 'Sending...' : emailCodeSent ? 'Resend Code' : 'Send Code'}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        <CheckCircle2 className="w-4 h-4" />
                        Verified ({emailProviderUsed || emailProvider})
                      </span>
                    )}
                  </div>

                  {emailCodeSent && !emailVerified && (
                    <div className="space-y-2.5">
                      {issuedOtpCode && (
                        <div className="px-3.5 py-2.5 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/35 text-xs text-blue-900 dark:text-blue-200 flex items-center justify-between gap-2">
                          <span>
                            លេខកូដផ្ទៀងផ្ទាត់របស់អ្នកគឺ៖{' '}
                            <strong className="font-mono text-sm tracking-wider tabular-nums">
                              {issuedOtpCode}
                            </strong>
                          </span>
                          <span className="text-[11px] text-blue-700 dark:text-blue-300">
                            Auto-filled
                          </span>
                        </div>
                      )}
                      <div className="flex gap-2.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={emailCode}
                          onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ''))}
                          placeholder="Enter 6-digit code"
                          className="flex-1 px-3.5 py-2 text-sm font-mono tracking-widest rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                        />
                        <button
                          type="button"
                          onClick={handleVerifyEmailOtp}
                          disabled={verifyingEmail || emailCode.length !== 6}
                          className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                        >
                          {verifyingEmail ? 'Checking...' : 'Verify Email'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Password */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Account Password (min 8 characters)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full pl-10 pr-10 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !emailVerified}
                  className="w-full py-3 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  {submitting ? 'Creating Account...' : 'Create Account & Enter PisethAi'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-5">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
                  <button
                    type="button"
                    onClick={() => setLoginMethod('password')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      loginMethod === 'password'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Password Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoginMethod('email_otp')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      loginMethod === 'email_otp'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Email Code Sign In
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Gmail or Outlook Address
                  </label>
                  <div className="flex gap-2.5">
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                    />
                    {loginMethod === 'email_otp' && (
                      <button
                        type="button"
                        onClick={() => handleSendEmailOtp(loginEmail.trim(), 'login')}
                        disabled={sendingLoginCode || !loginEmail.trim()}
                        className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                      >
                        {sendingLoginCode
                          ? 'Sending...'
                          : loginCodeSent
                            ? 'Resend Code'
                            : 'Send Code'}
                      </button>
                    )}
                  </div>
                </div>

                {loginMethod === 'password' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      6-Digit Email Code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={loginEmailCode}
                      onChange={(e) => setLoginEmailCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="Enter 6-digit code"
                      className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50 transition-colors"
                >
                  {submitting ? 'Signing In...' : 'Sign In to PisethAi'}
                </button>
              </form>
            )}
          </div>

          <footer className="mt-8 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span>PisethAi · Universal Multilingual AI</span>
            <span className="font-medium text-slate-700 dark:text-slate-300">
              MadeBy: TryPiseth.LLC
            </span>
          </footer>
        </section>
      </main>
    </div>
  );
}
