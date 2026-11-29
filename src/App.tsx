import { AudioLines, ExternalLink, LogOut, Moon, Phone, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AboutPage } from './components/AboutPage';
import { AuthGate } from './components/AuthGate';
import { ChatWorkspace } from './components/ChatWorkspace';
import { ConverterHub } from './components/ConverterHub';
import { LanguageSelector } from './components/LanguageSelector';
import { LiveChatModal } from './components/LiveChatModal';
import { getUiCopy } from './data/languages';
import type { UserProfile, WorkspaceTab } from './types';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [languageCode, setLanguageCode] = useState<string>('km');
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [liveChatOpen, setLiveChatOpen] = useState<boolean>(false);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  function handleAuthenticated(newToken: string, profile: UserProfile) {
    setToken(newToken);
    setUser(profile);
    setLanguageCode(profile.preferredLanguage || 'en');
    setActiveTab(profile.age < 20 ? 'research' : 'chat');
  }

  async function handleLanguageChange(newCode: string) {
    setLanguageCode(newCode);
    if (token) {
      try {
        const resp = await fetch('/api/auth/preferences', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ preferredLanguage: newCode }),
        });
        if (resp.ok) {
          const data = await resp.json();
          setUser(data.user);
        }
      } catch {
        // local language state still applies
      }
    }
  }

  function handleSignOut() {
    setLiveChatOpen(false);
    setToken(null);
    setUser(null);
    setActiveTab('chat');
  }

  if (!token || !user) {
    return (
      <AuthGate
        onAuthenticated={handleAuthenticated}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
      />
    );
  }

  const copy = getUiCopy(languageCode);
  const isUnder20 = user.age < 20;

  return (
    <div className="relative min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 overflow-x-hidden">
      {/* Subtle animated multi-color ambient corner accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0 opacity-[0.06] dark:opacity-[0.09]"
      >
        <div className="absolute -top-32 -left-24 w-[460px] h-[460px] rounded-full bg-gradient-to-tr from-blue-600 via-emerald-400 to-amber-300 blur-3xl animate-ambient-drift" />
        <div className="absolute -bottom-36 -right-24 w-[480px] h-[480px] rounded-full bg-gradient-to-tr from-red-500 via-yellow-400 to-blue-600 blur-3xl animate-ambient-drift" />
      </div>

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="relative z-10 w-full border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0F1521]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            PisethAi
          </span>

          {/* Zone 2: Concise single-line navigation tabs */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                ['chat', copy.chat],
                ['research', copy.research],
                ['converter', copy.converterHub],
                ['about', copy.about],
              ] as Array<[WorkspaceTab, string]>
            ).map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`whitespace-nowrap shrink-0 transition-all duration-200 pb-0.5 border-b-2 ${
                  activeTab === tabKey
                    ? 'border-blue-600 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{copy.signOut}</span>
          </button>
        </div>
      </header>

      {/* Workspace Sub-Toolbar (Language, User Age Tier, Mobile Tabs, Theme) */}
      <div className="relative z-10 max-w-7xl w-full mx-auto px-6 pt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-900 dark:text-white">{user.fullName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">Age {user.age}</span>
          <span aria-hidden="true">·</span>
          <span>{isUnder20 ? copy.learningModeLabel : copy.creatorModeLabel}</span>
        </div>

        <div className="flex items-center gap-2.5">
          <LanguageSelector value={languageCode} onChange={handleLanguageChange} compact />
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Toggle theme"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Mobile Tab Strip */}
        <div className="flex md:hidden w-full items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ['chat', copy.chat],
              ['research', copy.research],
              ['converter', copy.converterHub],
              ['about', copy.about],
            ] as Array<[WorkspaceTab, string]>
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                activeTab === tabKey
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <main key={activeTab} className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-6 py-4 animate-fade-up">
        {(activeTab === 'chat' || activeTab === 'research') && (
          <ChatWorkspace
            token={token}
            user={user}
            mode={activeTab}
            languageCode={languageCode}
            onOpenLiveChat={() => setLiveChatOpen(true)}
          />
        )}
        {activeTab === 'converter' && (
          <ConverterHub token={token} languageCode={languageCode} />
        )}
        {activeTab === 'about' && (
          <AboutPage
            onNavigateTab={setActiveTab}
            onOpenLiveChat={() => setLiveChatOpen(true)}
          />
        )}
      </main>

      {/* Mobile-only Floating Gemini-Live-style Bottom-Right CTA for non-chat tabs */}
      {activeTab !== 'chat' && activeTab !== 'research' && !liveChatOpen && (
        <button
          type="button"
          onClick={() => setLiveChatOpen(true)}
          className="md:hidden fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-gradient-to-tr from-red-500 via-emerald-500 to-blue-600 animate-gradient-flow text-white text-xs font-semibold shadow-xl active:scale-95 transition-transform"
          aria-label={copy.liveChat}
        >
          <AudioLines className="w-4 h-4" />
          <span>{copy.liveChat}</span>
        </button>
      )}

      {liveChatOpen && (
        <LiveChatModal
          token={token}
          user={user}
          initialLanguageCode={languageCode}
          onLanguageChange={handleLanguageChange}
          onClose={() => setLiveChatOpen(false)}
        />
      )}

      <footer className="relative z-10 max-w-7xl w-full mx-auto px-6 py-6 border-t border-slate-200 dark:border-slate-800 space-y-4 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="space-y-1">
            <div className="font-semibold text-slate-900 dark:text-white">
              ទំនាក់ទំនងជំនួយ (Customer Support & Contact)
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              ប្រសិនបើមានការរអាក់រអួល ឬត្រូវការជំនួយបច្ចេកទេស សូមទាក់ទងមកកាន់ក្រុមការងារ PisethAi តាមរយៈ៖
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="tel:0882949316"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-blue-500 transition-colors tabular-nums whitespace-nowrap shrink-0"
            >
              <Phone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>088 294 9316</span>
            </a>
            <a
              href="tel:0977377377"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-blue-500 transition-colors tabular-nums whitespace-nowrap shrink-0"
            >
              <Phone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>097 737 7377</span>
            </a>
            <a
              href="https://www.facebook.com/mazerseth6769/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <span>Facebook Channel</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <span>PisethAi · Verified Account Workspace</span>
          <span className="font-medium text-slate-700 dark:text-slate-300">
            MadeBy: TryPiseth.LLC
          </span>
        </div>
      </footer>
    </div>
  );
}
