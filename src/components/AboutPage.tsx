import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Code2,
  ExternalLink,
  Files,
  Headphones,
  Mail,
  MessageSquare,
  Monitor,
  Phone,
  Smartphone,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { WorkspaceTab } from '../types';

interface AboutPageProps {
  onNavigateTab: (tab: WorkspaceTab) => void;
  onOpenLiveChat: () => void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const CORE_FEATURES: Array<{
  num: string;
  titleKm: string;
  titleEn: string;
  descriptionKm: string;
  descriptionEn: string;
  icon: typeof MessageSquare;
  target: WorkspaceTab | 'live';
  actionLabel: string;
}> = [
  {
    num: '01',
    titleKm: 'ជជែក AI ឆ្លាតវៃ',
    titleEn: 'AI Chat · Vision & Deep Reasoning',
    descriptionKm:
      'សន្ទនាជាមួយ AI យ៉ាងរហ័សទាន់ចិត្ត ព្រមទាំងអាច Upload រូបភាព PDF ឬឯកសារអត្ថបទដើម្បីវិភាគ និងបើក Deep Reasoning សម្រាប់សំណួរស្មុគស្មាញ។',
    descriptionEn:
      'Real-time streaming AI chat with Image/PDF/Text upload analysis and Deep Reasoning support.',
    icon: MessageSquare,
    target: 'chat',
    actionLabel: 'បើក AI Chat',
  },
  {
    num: '02',
    titleKm: 'សិក្សា និងស្រាវជ្រាវ',
    titleEn: 'Study & Research Assistant',
    descriptionKm:
      'ជំនួយការសិក្សាគ្រប់មុខវិជ្ជា រៀបចំគម្រោងសិក្សា បកស្រាយមេរៀន និងស្វែងរកប្រភពព័ត៌មានយោងជាក់លាក់សម្រាប់សិស្ស និស្សិត និងអ្នកស្រាវជ្រាវ។',
    descriptionEn:
      'Academic research and study assistant across subjects with cited references.',
    icon: BookOpen,
    target: 'research',
    actionLabel: 'បើក Study & Research',
  },
  {
    num: '03',
    titleKm: 'មជ្ឈមណ្ឌលបំប្លែងឯកសារ',
    titleEn: 'Smart Converter Hub 6-in-1',
    descriptionKm:
      'ឧបករណ៍បំប្លែងឯកសារ ៦ ក្នុង ១៖ រូបភាពទៅ PDF, បំប្លែង & បង្រួមរូបភាព, អត្ថបទទៅ Word/PDF, អានអត្ថបទជាសំឡេងខ្មែរ MP3, បង្កើត QR Code និង OCR។',
    descriptionEn:
      '6-in-1 toolkit: Images to PDF, Image Converter, Text to Word/PDF, Khmer Voice MP3, QR Code, and OCR.',
    icon: Files,
    target: 'converter',
    actionLabel: 'បើក Converter Hub',
  },
  {
    num: '04',
    titleKm: 'AI Live Chat',
    titleEn: 'Live Voice & Mobile Camera',
    descriptionKm:
      'និយាយឆ្លើយឆ្លងផ្ទាល់ជាភាសាខ្មែរ និងភាសាដទៃជាមួយសំឡេងប្រុសច្បាស់ធម្មជាតិ ព្រមទាំងអាចបើកកាមេរ៉ាទូរស័ព្ទដៃឱ្យ AI មើលឃើញផ្ទាល់ភ្លាមៗ។',
    descriptionEn:
      'Real-time voice conversation with clear Khmer audio and live mobile camera vision.',
    icon: AudioLines,
    target: 'live',
    actionLabel: 'បើក AI Live Chat',
  },
];

export function AboutPage({ onNavigateTab, onOpenLiveChat }: AboutPageProps) {
  const [installPromptEvent, setInstallPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallGuide, setShowInstallGuide] = useState(true);
  const [installStatusText, setInstallStatusText] = useState('');

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  async function handleInstallButtonClick() {
    setShowInstallGuide(true);
    if (installPromptEvent) {
      try {
        await installPromptEvent.prompt();
        const choice = await installPromptEvent.userChoice;
        if (choice.outcome === 'accepted') {
          setInstallStatusText('PisethAi ត្រូវបានដំឡើងលើឧបករណ៍របស់អ្នករួចរាល់ហើយ។');
        }
        setInstallPromptEvent(null);
      } catch {
        // Guide panel remains open for manual Chrome/Safari steps
      }
    }
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* 1. Mission & Vision */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
        <div className="space-y-2 max-w-4xl">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            អំពីកម្មវិធី · About PisethAi
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
            ជំនួយការឆ្លាតវៃរបស់ខ្មែរសម្រាប់ការសិក្សា ការងារ និងការបំប្លែងឯកសារ ១០០% ឥតគិតថ្លៃ
          </h1>
          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
            PisethAi គឺជាជំនួយការឆ្លាតវៃរបស់ខ្មែរដែលបង្កើតឡើងក្នុងបេសកកម្មជួយសម្រួលដល់សិស្ស និស្សិត គ្រូបង្រៀន និងអ្នកធ្វើការងារទូទៅ ក្នុងការសិក្សាស្រាវជ្រាវ បង្កើនផលិតភាពការងារប្រចាំថ្ងៃ និងការបំប្លែងឯកសារគ្រប់ទម្រង់ដោយឥតគិតថ្លៃ ១០០%។
          </p>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Built in Cambodia for seamless bilingual productivity — PisethAi brings together fast AI conversation, academic research, Khmer speech & document tools, and real-time voice vision in one free platform.
          </p>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="text-slate-500 dark:text-slate-400">ទស្សនវិស័យ (Vision)</div>
            <div className="font-semibold text-slate-900 dark:text-white mt-1">
              បច្ចេកវិទ្យា AI ងាយស្រួលប្រើសម្រាប់ប្រជាជនខ្មែរគ្រប់រូប
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">គោលការណ៍ប្រើប្រាស់ (Access)</div>
            <div className="font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
              ឥតគិតថ្លៃ ១០០% (100% Free Forever)
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">ភាសាគាំទ្រ (Languages)</div>
            <div className="font-semibold text-slate-900 dark:text-white mt-1">
              ភាសាខ្មែរជាចម្បង · ៩+ ភាសាអន្តរជាតិ
            </div>
          </div>
        </div>
      </section>

      {/* 2. Core Features Summary (4 Core Features) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              សមត្ថភាពសំខាន់ៗទាំង ៤ (Core Features Summary)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              មុខងារស្នូលទាំង ៤ ដែលដំណើរការពេញលេញជាមួយប្រព័ន្ធ AI និងភាសាខ្មែរ
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CORE_FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.num}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-lg bg-blue-600 text-white shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                          {feat.num}. {feat.titleKm}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {feat.titleEn}
                        </p>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {feat.descriptionKm}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {feat.descriptionEn}
                  </p>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => {
                      if (feat.target === 'live') {
                        onOpenLiveChat();
                      } else {
                        onNavigateTab(feat.target);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors whitespace-nowrap"
                  >
                    <span>{feat.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Creator & Developer Card + 4. Install App Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Creator & Developer Card */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 shrink-0">
                <Code2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  អ្នកបង្កើតកម្មវិធី (Creator & Developer)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Built with care in Cambodia
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800 text-sm">
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-xs text-slate-500 dark:text-slate-400">Developer</span>
                <span className="font-semibold text-slate-900 dark:text-white text-right">
                  Piseth (Cambodia Developer)
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-xs text-slate-500 dark:text-slate-400">Version</span>
                <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-white text-right">
                  v1.0.0 (2026 Edition)
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-xs text-slate-500 dark:text-slate-400">Email</span>
                <a
                  href="mailto:pisethtre09@gmail.com"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline break-all"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>pisethtre09@gmail.com</span>
                </a>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400">
            MadeBy: <span className="font-semibold text-slate-700 dark:text-slate-200">TryPiseth.LLC</span>
          </div>
        </section>

        {/* Install App Guide */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  ដំឡើងជា App លើឧបករណ៍ (Install App Guide)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  បន្ថែម PisethAi ទៅលើអេក្រង់ដើម ដើម្បីប្រើប្រាស់ដូចកម្មវិធីទូរស័ព្ទ និងកុំព្យូទ័រពិតប្រាកដ
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void handleInstallButtonClick();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Smartphone className="w-4 h-4" />
                <span>ដំឡើងជា App លើឧបករណ៍</span>
              </button>
            </div>

            {installStatusText && (
              <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                {installStatusText}
              </div>
            )}

            {showInstallGuide && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>ទូរស័ព្ទដៃ (Android / iPhone)</span>
                  </div>
                  <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed list-decimal list-inside">
                    <li>បើក PisethAi ក្នុង Chrome (Android) ឬ Safari (iPhone)។</li>
                    <li>ចុចប៊ូតុង Menu (⋮) ឬ Share (□↑)។</li>
                    <li>
                      ជ្រើសរើស <span className="font-semibold text-slate-900 dark:text-white">"Add to Home Screen"</span> រួចចុច Add។
                    </li>
                  </ol>
                </div>

                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Monitor className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>កុំព្យូទ័រ (Chrome / Microsoft Edge)</span>
                  </div>
                  <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed list-decimal list-inside">
                    <li>បើក PisethAi ក្នុង Google Chrome ឬ Microsoft Edge។</li>
                    <li>ចុចរូបសញ្ញា Install នៅជ្រុងខាងស្តាំនៃ Address Bar ឬ Menu (⋮)។</li>
                    <li>
                      ចុច <span className="font-semibold text-slate-900 dark:text-white">"Install App"</span> ដើម្បីបើកប្រើពេញអេក្រង់។
                    </li>
                  </ol>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 5. Customer Support & Contact */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-blue-600 text-white shrink-0">
            <Headphones className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              ទំនាក់ទំនងជំនួយ (Customer Support & Contact)
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              ប្រសិនបើមានការរអាក់រអួល ឬត្រូវការជំនួយបច្ចេកទេស សូមទាក់ទងមកកាន់ក្រុមការងារ PisethAi តាមរយៈ៖
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <a
            href="tel:0882949316"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white hover:border-blue-500 transition-colors tabular-nums whitespace-nowrap shrink-0"
          >
            <Phone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>088 294 9316</span>
          </a>

          <a
            href="tel:0977377377"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white hover:border-blue-500 transition-colors tabular-nums whitespace-nowrap shrink-0"
          >
            <Phone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>097 737 7377</span>
          </a>

          <a
            href="https://www.facebook.com/mazerseth6769/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <span>Facebook Channel</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </section>
    </div>
  );
}
