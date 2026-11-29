export interface WorldLanguage {
  code: string;
  englishName: string;
  nativeName: string;
  rtl?: boolean;
}

const ISO_639_1_CODES = [
  'km', 'en', 'zh', 'es', 'fr', 'ar', 'hi', 'bn', 'pt', 'ru', 'ja', 'ko', 'de', 'vi', 'th', 'lo', 'my',
  'id', 'ms', 'tl', 'it', 'tr', 'pl', 'uk', 'nl', 'sv', 'no', 'da', 'fi', 'el', 'he', 'fa', 'ur', 'pa',
  'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'si', 'ne', 'sw', 'am', 'ha', 'yo', 'ig', 'zu', 'xh', 'af', 'sq',
  'hy', 'az', 'eu', 'be', 'bs', 'bg', 'ca', 'hr', 'cs', 'et', 'ka', 'hu', 'is', 'ga', 'kk', 'ky', 'lv',
  'lt', 'lb', 'mk', 'mg', 'mt', 'mn', 'ro', 'sr', 'sk', 'sl', 'so', 'tg', 'tk', 'uz', 'cy', 'yi', 'aa',
  'ab', 'ae', 'ak', 'an', 'as', 'av', 'ay', 'ba', 'bh', 'bi', 'bm', 'bo', 'br', 'ce', 'ch', 'co', 'cr',
  'cu', 'cv', 'dv', 'dz', 'ee', 'eo', 'ff', 'fj', 'fo', 'fy', 'gd', 'gl', 'gn', 'gv', 'ho', 'ht', 'hz',
  'ia', 'ie', 'ii', 'ik', 'io', 'iu', 'jv', 'kg', 'ki', 'kj', 'kl', 'kr', 'ks', 'ku', 'kv', 'kw', 'la',
  'lg', 'li', 'ln', 'lu', 'mh', 'mi', 'na', 'nb', 'nd', 'ng', 'nn', 'nr', 'nv', 'ny', 'oc', 'oj', 'om',
  'or', 'os', 'pi', 'ps', 'qu', 'rm', 'rn', 'rw', 'sa', 'sc', 'sd', 'se', 'sg', 'sm', 'sn', 'ss', 'st',
  'su', 'ti', 'tn', 'to', 'ts', 'tt', 'tw', 'ty', 'ug', 've', 'vo', 'wa', 'wo', 'za'
];

const CURATED_NATIVE_OVERRIDES: Record<string, { englishName: string; nativeName: string; rtl?: boolean }> = {
  km: { englishName: 'Khmer', nativeName: 'ភាសាខ្មែរ' },
  en: { englishName: 'English', nativeName: 'English' },
  zh: { englishName: 'Chinese', nativeName: '中文' },
  es: { englishName: 'Spanish', nativeName: 'Español' },
  fr: { englishName: 'French', nativeName: 'Français' },
  ar: { englishName: 'Arabic', nativeName: 'العربية', rtl: true },
  hi: { englishName: 'Hindi', nativeName: 'हिन्दी' },
  bn: { englishName: 'Bengali', nativeName: 'বাংলা' },
  pt: { englishName: 'Portuguese', nativeName: 'Português' },
  ru: { englishName: 'Russian', nativeName: 'Русский' },
  ja: { englishName: 'Japanese', nativeName: '日本語' },
  ko: { englishName: 'Korean', nativeName: '한국어' },
  de: { englishName: 'German', nativeName: 'Deutsch' },
  vi: { englishName: 'Vietnamese', nativeName: 'Tiếng Việt' },
  th: { englishName: 'Thai', nativeName: 'ภาษาไทย' },
  lo: { englishName: 'Lao', nativeName: 'ພາສາລາວ' },
  my: { englishName: 'Burmese', nativeName: 'မြန်မာဘာသာ' },
  id: { englishName: 'Indonesian', nativeName: 'Bahasa Indonesia' },
  ms: { englishName: 'Malay', nativeName: 'Bahasa Melayu' },
  tl: { englishName: 'Tagalog', nativeName: 'Tagalog' },
  he: { englishName: 'Hebrew', nativeName: 'עברית', rtl: true },
  fa: { englishName: 'Persian', nativeName: 'فارسی', rtl: true },
  ur: { englishName: 'Urdu', nativeName: 'اردو', rtl: true },
  ps: { englishName: 'Pashto', nativeName: 'پښتو', rtl: true },
  ug: { englishName: 'Uyghur', nativeName: 'ئۇيغۇرچە', rtl: true },
  yi: { englishName: 'Yiddish', nativeName: 'ייִדיש', rtl: true },
  dv: { englishName: 'Divehi', nativeName: 'ދިވެހި', rtl: true },
};

function buildWorldLanguages(): WorldLanguage[] {
  let enNames: Intl.DisplayNames | null = null;
  try {
    enNames = new Intl.DisplayNames(['en'], { type: 'language' });
  } catch {
    enNames = null;
  }

  const seen = new Set<string>();
  const list: WorldLanguage[] = [];

  for (const code of ISO_639_1_CODES) {
    if (seen.has(code)) continue;
    seen.add(code);

    const override = CURATED_NATIVE_OVERRIDES[code];
    let englishName = override?.englishName || enNames?.of(code) || code.toUpperCase();
    let nativeName = override?.nativeName || englishName;

    if (!override) {
      try {
        const nativeDisplay = new Intl.DisplayNames([code], { type: 'language' });
        const resolved = nativeDisplay.of(code);
        if (resolved && resolved !== code) {
          nativeName = resolved.charAt(0).toUpperCase() + resolved.slice(1);
        }
      } catch {
        nativeName = englishName;
      }
    }

    if (englishName && englishName !== code) {
      list.push({
        code,
        englishName,
        nativeName,
        rtl: override?.rtl,
      });
    }
  }

  return list;
}

export const WORLD_LANGUAGES: WorldLanguage[] = buildWorldLanguages();

export function findLanguageByCode(code: string): WorldLanguage {
  return (
    WORLD_LANGUAGES.find((l) => l.code === code) || {
      code: 'en',
      englishName: 'English',
      nativeName: 'English',
    }
  );
}

export interface UiCopy {
  chat: string;
  research: string;
  converterHub: string;
  liveChat: string;
  about: string;
  tools: string;
  newChat: string;
  askPlaceholder: string;
  researchPlaceholder: string;
  send: string;
  signOut: string;
  learningModeLabel: string;
  creatorModeLabel: string;
  languageLabel: string;
}

const UI_COPY_MAP: Record<string, UiCopy> = {
  en: {
    chat: 'AI Chat',
    research: 'Study & Research',
    converterHub: 'Converter Hub',
    liveChat: 'AI Live Chat',
    about: 'About',
    tools: 'Tools 200+',
    newChat: 'New Thread',
    askPlaceholder: 'Ask PisethAi anything or attach images, PDF, or text...',
    researchPlaceholder: 'Search & research any topic with cited web sources...',
    send: 'Send',
    signOut: 'Sign Out',
    learningModeLabel: 'Learning Edition (Under 20)',
    creatorModeLabel: 'Creator Edition (20+)',
    languageLabel: 'Language',
  },
  km: {
    chat: 'ជជែក AI',
    research: 'សិក្សា និងស្រាវជ្រាវ',
    converterHub: 'បំប្លែងឯកសារ',
    liveChat: 'AI Live Chat',
    about: 'អំពីកម្មវិធី (About)',
    tools: 'ឧបករណ៍ 200+',
    newChat: 'សន្ទនាថ្មី',
    askPlaceholder: 'សួរ PisethAi អ្វីក៏បាន ឬភ្ជាប់រូបភាព / PDF / អត្ថបទ...',
    researchPlaceholder: 'ស្រាវជ្រាវមេរៀន និងព័ត៌មានជាមួយប្រភពយោង...',
    send: 'ផ្ញើ',
    signOut: 'ចាកចេញ',
    learningModeLabel: 'គណនីសិក្សា (ក្រោម ២០ឆ្នាំ)',
    creatorModeLabel: 'គណនីពេញលេញ (២០ឆ្នាំឡើង)',
    languageLabel: 'ភាសា',
  },
  fr: {
    chat: 'Discussion IA',
    research: 'Étude & Recherche',
    converterHub: 'Convertisseur',
    liveChat: 'AI Live Chat',
    about: 'À propos',
    tools: 'Outils 200+',
    newChat: 'Nouvelle discussion',
    askPlaceholder: 'Demandez à PisethAi ou joignez une image, un PDF ou du texte...',
    researchPlaceholder: 'Recherchez avec des sources web vérifiées...',
    send: 'Envoyer',
    signOut: 'Déconnexion',
    learningModeLabel: 'Édition Étude (-20 ans)',
    creatorModeLabel: 'Édition Créateur (20+)',
    languageLabel: 'Langue',
  },
  es: {
    chat: 'Chat IA',
    research: 'Estudio e Investigación',
    converterHub: 'Conversor',
    liveChat: 'AI Live Chat',
    about: 'Acerca de',
    tools: 'Herramientas 200+',
    newChat: 'Nuevo hilo',
    askPlaceholder: 'Pregunta a PisethAi o adjunta imágenes, PDF o texto...',
    researchPlaceholder: 'Investiga temas académicos con fuentes citadas...',
    send: 'Enviar',
    signOut: 'Cerrar sesión',
    learningModeLabel: 'Edición Estudio (<20)',
    creatorModeLabel: 'Edición Creador (20+)',
    languageLabel: 'Idioma',
  },
  zh: {
    chat: 'AI 对话',
    research: '学习与研究',
    converterHub: '文件转换',
    liveChat: 'AI Live Chat',
    about: '关于应用',
    tools: '200+ 工具',
    newChat: '新对话',
    askPlaceholder: '向 PisethAi 提问或上传图片、PDF 和文档...',
    researchPlaceholder: '检索学术资料与实时网络来源...',
    send: '发送',
    signOut: '退出登录',
    learningModeLabel: '学习版（20岁以下）',
    creatorModeLabel: '创作版（20岁及以上）',
    languageLabel: '语言',
  },
  ja: {
    chat: 'AIチャット',
    research: '学習・リサーチ',
    converterHub: '変換ハブ',
    liveChat: 'AI Live Chat',
    about: 'アプリについて',
    tools: '200+ ツール',
    newChat: '新規スレッド',
    askPlaceholder: 'PisethAi に質問、または画像・PDFを添付...',
    researchPlaceholder: '出典付きで学習トピックを調査...',
    send: '送信',
    signOut: 'ログアウト',
    learningModeLabel: '学習モード（20歳未満）',
    creatorModeLabel: 'クリエイター版（20歳以上）',
    languageLabel: '言語',
  },
  ko: {
    chat: 'AI 채팅',
    research: '학습 및 리서치',
    converterHub: '스마트 변환',
    liveChat: 'AI Live Chat',
    about: '앱 정보',
    tools: '200+ 도구',
    newChat: '새 대화',
    askPlaceholder: 'PisethAi에게 질문하거나 이미지/PDF를 첨부하세요...',
    researchPlaceholder: '출처가 포함된 학습 자료 검색...',
    send: '보내기',
    signOut: '로그아웃',
    learningModeLabel: '학습 모드 (20세 미만)',
    creatorModeLabel: '크리에이터 (20세 이상)',
    languageLabel: '언어',
  },
  th: {
    chat: 'แชท AI',
    research: 'การเรียนและวิจัย',
    converterHub: 'แปลงไฟล์',
    liveChat: 'AI Live Chat',
    about: 'เกี่ยวกับแอป',
    tools: 'เครื่องมือ 200+',
    newChat: 'แชทใหม่',
    askPlaceholder: 'ถาม PisethAi หรือแนบรูปภาพ / PDF / เอกสาร...',
    researchPlaceholder: 'ค้นคว้าบทเรียนพร้อมแหล่งอ้างอิง...',
    send: 'ส่ง',
    signOut: 'ออกจากระบบ',
    learningModeLabel: 'โหมดการเรียน (ต่ำกว่า 20)',
    creatorModeLabel: 'โหมดสร้างสรรค์ (20+)',
    languageLabel: 'ภาษา',
  },
  vi: {
    chat: 'Trò chuyện AI',
    research: 'Học tập & Nghiên cứu',
    converterHub: 'Chuyển đổi tệp',
    liveChat: 'AI Live Chat',
    about: 'Giới thiệu',
    tools: '200+ Công cụ',
    newChat: 'Cuộc trò chuyện mới',
    askPlaceholder: 'Hỏi PisethAi hoặc đính kèm ảnh, PDF, văn bản...',
    researchPlaceholder: 'Nghiên cứu tài liệu học tập kèm nguồn trích dẫn...',
    send: 'Gửi',
    signOut: 'Đăng xuất',
    learningModeLabel: 'Phiên bản Học tập (<20)',
    creatorModeLabel: 'Phiên bản Sáng tạo (20+)',
    languageLabel: 'Ngôn ngữ',
  },
};

export function getUiCopy(code: string): UiCopy {
  return UI_COPY_MAP[code] || UI_COPY_MAP.en;
}

const SPEECH_LOCALE_MAP: Record<string, string> = {
  km: 'km-KH',
  en: 'en-US',
  zh: 'zh-CN',
  es: 'es-ES',
  fr: 'fr-FR',
  ar: 'ar-SA',
  hi: 'hi-IN',
  bn: 'bn-BD',
  pt: 'pt-PT',
  ru: 'ru-RU',
  ja: 'ja-JP',
  ko: 'ko-KR',
  de: 'de-DE',
  vi: 'vi-VN',
  th: 'th-TH',
  lo: 'lo-LA',
  my: 'my-MM',
  id: 'id-ID',
  ms: 'ms-MY',
  tl: 'fil-PH',
  it: 'it-IT',
  tr: 'tr-TR',
  pl: 'pl-PL',
  uk: 'uk-UA',
  nl: 'nl-NL',
  sv: 'sv-SE',
  no: 'nb-NO',
  da: 'da-DK',
  fi: 'fi-FI',
  el: 'el-GR',
  he: 'he-IL',
  fa: 'fa-IR',
  ur: 'ur-PK',
};

export function getSpeechLocale(code: string): string {
  return SPEECH_LOCALE_MAP[code] || code || 'en-US';
}
