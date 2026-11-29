import { jsPDF } from 'jspdf';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  Files,
  Image as ImageIcon,
  Pause,
  Play,
  QrCode,
  ScanText,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getSpeechLocale } from '../data/languages';

interface ConverterHubProps {
  token: string;
  languageCode: string;
}

type ConverterToolId =
  | 'images-pdf'
  | 'image-compress'
  | 'text-doc-pdf'
  | 'text-voice'
  | 'qr-code'
  | 'image-ocr';

interface QueuedPdfImage {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

const TOOL_TABS: Array<{
  id: ConverterToolId;
  titleKm: string;
  titleEn: string;
  subtitle: string;
  icon: typeof Files;
}> = [
  {
    id: 'images-pdf',
    titleKm: 'រូបភាព → PDF',
    titleEn: 'Images to PDF',
    subtitle: 'បញ្ចូលរូបភាពច្រើនសន្លឹកជា PDF តែមួយ',
    icon: Files,
  },
  {
    id: 'image-compress',
    titleKm: 'បំប្លែង & បង្រួមរូបភាព',
    titleEn: 'PNG ⇄ JPG ⇄ WebP',
    subtitle: 'ប្តូរទម្រង់ និងបន្ថយទំហំ File',
    icon: FileImage,
  },
  {
    id: 'text-doc-pdf',
    titleKm: 'អត្ថបទ → Word / PDF',
    titleEn: 'Text to Doc/PDF',
    subtitle: 'គាំទ្រភាសាខ្មែរ និងអង់គ្លេស ១០០%',
    icon: FileSpreadsheet,
  },
  {
    id: 'text-voice',
    titleKm: 'អត្ថបទ → សំឡេង',
    titleEn: 'Text to Voice',
    subtitle: 'សំឡេងប្រុស/ស្រី កំណត់ល្បឿន & Pitch',
    icon: Volume2,
  },
  {
    id: 'qr-code',
    titleKm: 'បង្កើត QR Code',
    titleEn: 'QR Generator',
    subtitle: 'ប្តូរពណ៌ និង Download PNG',
    icon: QrCode,
  },
  {
    id: 'image-ocr',
    titleKm: 'ដកស្រង់អក្សរពីរូបភាព',
    titleEn: 'Image to Text OCR',
    subtitle: 'AI អានអក្សរខ្មែរ និងអង់គ្លេស',
    icon: ScanText,
  },
];

const QR_SWATCHES: Array<{ hex: string; bgClass: string }> = [
  { hex: '#0F172A', bgClass: 'bg-slate-900' },
  { hex: '#1D4ED8', bgClass: 'bg-blue-700' },
  { hex: '#047857', bgClass: 'bg-emerald-700' },
  { hex: '#B91C1C', bgClass: 'bg-red-700' },
  { hex: '#7C3AED', bgClass: 'bg-violet-600' },
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageMeta(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image.'));
    img.src = src;
  });
}

function wrapMultilingualText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');

  const segmenter =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? new Intl.Segmenter('km', { granularity: 'word' })
      : null;

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }

    const tokens: string[] = segmenter
      ? Array.from(segmenter.segment(para), (s) => s.segment)
      : para.split(/(\s+)/);

    let current = '';
    for (const token of tokens) {
      const candidate = current + token;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else if (current) {
        lines.push(current.trimEnd());
        current = token.trimStart();
      } else {
        // Long single token fallback character split
        let sub = '';
        for (const ch of Array.from(token)) {
          if (ctx.measureText(sub + ch).width > maxWidth && sub) {
            lines.push(sub);
            sub = ch;
          } else {
            sub += ch;
          }
        }
        current = sub;
      }
    }
    if (current) {
      lines.push(current.trimEnd());
    }
  }

  return lines.length > 0 ? lines : [''];
}

export function ConverterHub({ token, languageCode }: ConverterHubProps) {
  const [activeTool, setActiveTool] = useState<ConverterToolId>('images-pdf');

  // 1. Images to PDF state
  const [pdfImages, setPdfImages] = useState<QueuedPdfImage[]>([]);
  const [pdfPageMode, setPdfPageMode] = useState<'a4-portrait' | 'a4-landscape' | 'fit'>('a4-portrait');
  const [pdfBuilding, setPdfBuilding] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const pdfInputRef = useRef<HTMLInputElement>(null);

  // 2. Image Converter & Compressor state
  const [compSource, setCompSource] = useState<{
    name: string;
    dataUrl: string;
    width: number;
    height: number;
    sizeBytes: number;
  } | null>(null);
  const [compFormat, setCompFormat] = useState<'image/webp' | 'image/jpeg' | 'image/png'>('image/webp');
  const [compQuality, setCompQuality] = useState<number>(82);
  const [compMaxWidth, setCompMaxWidth] = useState<number>(0);
  const [compOutput, setCompOutput] = useState<{
    url: string;
    sizeBytes: number;
    width: number;
    height: number;
  } | null>(null);
  const [compBusy, setCompBusy] = useState(false);
  const compInputRef = useRef<HTMLInputElement>(null);

  // 3. Text to Word / PDF state
  const [docTitle, setDocTitle] = useState('PisethAi Document');
  const [docBody, setDocBody] = useState(
    'សួស្តី! នេះជាឯកសារគំរូរបស់ PisethAi។\nអ្នកអាចវាយ ឬ Paste អត្ថបទភាសាខ្មែរ និងភាសាអង់គ្លេសនៅទីនេះ រួចទាញយកជា Word (.doc) ឬ PDF ភ្លាមៗ។'
  );
  const [docFontSize, setDocFontSize] = useState<14 | 16 | 18>(16);
  const [docExporting, setDocExporting] = useState(false);

  // 4. Text to Voice state
  const [ttsText, setTtsText] = useState(
    'សួស្តី! ស្វាគមន៍មកកាន់មុខងារអានអត្ថបទជាសំឡេងរបស់ PisethAi។'
  );
  const [ttsVoiceMode, setTtsVoiceMode] = useState<'auto' | 'km' | 'en'>('auto');
  const [ttsVoices, setTtsVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [ttsSelectedVoiceUri, setTtsSelectedVoiceUri] = useState<string>('');
  const [ttsGender, setTtsGender] = useState<'female' | 'male'>('female');
  const [ttsRate, setTtsRate] = useState<number>(1.0);
  const [ttsPitch, setTtsPitch] = useState<number>(1.0);
  const [ttsStatus, setTtsStatus] = useState<'idle' | 'speaking' | 'paused'>('idle');
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsDownloading, setTtsDownloading] = useState(false);
  const [ttsError, setTtsError] = useState('');
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAudioUrlRef = useRef<string | null>(null);

  // 5. QR Code Generator state
  const [qrInput, setQrInput] = useState('https://pisethai.app');
  const [qrDarkColor, setQrDarkColor] = useState('#0F172A');
  const [qrBgColor, setQrBgColor] = useState('#FFFFFF');
  const [qrSize, setQrSize] = useState<256 | 512 | 1024>(512);
  const [qrError, setQrError] = useState('');
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  // 6. Image to Text OCR state
  const [ocrImage, setOcrImage] = useState<{
    name: string;
    base64: string;
    mimeType: string;
    previewUrl: string;
  } | null>(null);
  const [ocrText, setOcrText] = useState('');
  const [ocrModelUsed, setOcrModelUsed] = useState('');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState('');
  const [ocrCopied, setOcrCopied] = useState(false);
  const ocrInputRef = useRef<HTMLInputElement>(null);

  function cleanupTtsAudio() {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.onplay = null;
      ttsAudioRef.current.onended = null;
      ttsAudioRef.current.onerror = null;
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
    if (ttsAudioUrlRef.current) {
      URL.revokeObjectURL(ttsAudioUrlRef.current);
      ttsAudioUrlRef.current = null;
    }
  }

  // Load browser voices for Web Speech API and clean up audio on unmount
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const syncVoices = () => {
        const list = window.speechSynthesis.getVoices();
        setTtsVoices(list);
      };
      syncVoices();
      window.speechSynthesis.addEventListener('voiceschanged', syncVoices);
      return () => {
        window.speechSynthesis.removeEventListener('voiceschanged', syncVoices);
        window.speechSynthesis.cancel();
        cleanupTtsAudio();
      };
    }
    return () => {
      cleanupTtsAudio();
    };
  }, []);

  // Update HTMLAudioElement playbackRate dynamically when speed slider moves
  useEffect(() => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.playbackRate = ttsRate;
    }
  }, [ttsRate]);

  // Re-run image conversion automatically whenever source or settings change
  useEffect(() => {
    let cancelled = false;
    let objectUrlToRevoke: string | null = null;

    async function convertImage() {
      if (!compSource) {
        setCompOutput(null);
        return;
      }
      setCompBusy(true);
      try {
        const img = await loadImageMeta(compSource.dataUrl);
        let outW = img.naturalWidth || compSource.width;
        let outH = img.naturalHeight || compSource.height;
        if (compMaxWidth > 0 && outW > compMaxWidth) {
          const ratio = compMaxWidth / outW;
          outW = compMaxWidth;
          outH = Math.max(1, Math.round(outH * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        if (compFormat === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, outW, outH);
        }
        ctx.drawImage(img, 0, 0, outW, outH);

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, compFormat, compFormat === 'image/png' ? undefined : compQuality / 100)
        );
        if (!blob || cancelled) return;

        objectUrlToRevoke = URL.createObjectURL(blob);
        setCompOutput({
          url: objectUrlToRevoke,
          sizeBytes: blob.size,
          width: outW,
          height: outH,
        });
      } finally {
        if (!cancelled) setCompBusy(false);
      }
    }

    void convertImage();
    return () => {
      cancelled = true;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [compSource, compFormat, compQuality, compMaxWidth]);

  // Render QR Code onto canvas when active
  useEffect(() => {
    if (activeTool !== 'qr-code') return;
    const canvas = qrCanvasRef.current;
    if (!canvas) return;
    const text = qrInput.trim() || 'https://pisethai.app';
    setQrError('');
    QRCode.toCanvas(
      canvas,
      text,
      {
        width: 280,
        margin: 2,
        color: {
          dark: qrDarkColor,
          light: qrBgColor,
        },
        errorCorrectionLevel: 'M',
      },
      (err) => {
        if (err) {
          setQrError('Unable to generate QR code for this input.');
        }
      }
    );
  }, [activeTool, qrInput, qrDarkColor, qrBgColor]);

  // Filter / rank SpeechSynthesis voices neatly
  const preferredVoice = useMemo(() => {
    if (ttsVoices.length === 0) return null;
    if (ttsSelectedVoiceUri) {
      const exact = ttsVoices.find((v) => v.voiceURI === ttsSelectedVoiceUri);
      if (exact) return exact;
    }
    const targetPrefix = getSpeechLocale(languageCode).split('-')[0].toLowerCase();
    const langMatches = ttsVoices.filter((v) =>
      v.lang.toLowerCase().startsWith(targetPrefix)
    );
    const pool = langMatches.length > 0 ? langMatches : ttsVoices;
    const genderKeywords =
      ttsGender === 'male'
        ? ['male', 'david', 'mark', 'guy', 'george', 'daniel', 'ryan', 'andrew', 'piseth', 'charon']
        : ['female', 'zira', 'samantha', 'victoria', 'jenny', 'aria', 'sara', 'karen', 'kore'];
    const genderMatch = pool.find((v) =>
      genderKeywords.some((kw) => v.name.toLowerCase().includes(kw))
    );
    return genderMatch || pool[0] || null;
  }, [ttsVoices, ttsSelectedVoiceUri, languageCode, ttsGender]);

  // ---------------------------------------------------------------------------
  // Handlers: 1. Images to PDF
  // ---------------------------------------------------------------------------
  async function handlePdfImagesUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setPdfError('');

    const added: QueuedPdfImage[] = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const img = await loadImageMeta(dataUrl);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          dataUrl,
          width: img.naturalWidth || 800,
          height: img.naturalHeight || 600,
          sizeBytes: file.size,
        });
      } catch {
        // skip unreadable image
      }
    }
    setPdfImages((prev) => [...prev, ...added]);
  }

  function movePdfImage(index: number, dir: -1 | 1) {
    setPdfImages((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  }

  async function handleExportImagesToPdf() {
    if (pdfImages.length === 0 || pdfBuilding) return;
    setPdfBuilding(true);
    setPdfError('');

    try {
      let doc: jsPDF | null = null;
      const marginMm = 10;

      for (let i = 0; i < pdfImages.length; i++) {
        const item = pdfImages[i];
        // Normalize PNG/WebP via canvas to crisp JPEG/PNG compatible with jsPDF
        const img = await loadImageMeta(item.dataUrl);
        const canvas = document.createElement('canvas');
        canvas.width = item.width;
        canvas.height = item.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable.');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        const jpegUrl = canvas.toDataURL('image/jpeg', 0.92);

        if (pdfPageMode === 'fit') {
          const pxToMm = 0.264583;
          const pageW = Math.max(60, item.width * pxToMm);
          const pageH = Math.max(60, item.height * pxToMm);
          const orient = pageW > pageH ? 'landscape' : 'portrait';
          if (!doc) {
            doc = new jsPDF({ orientation: orient, unit: 'mm', format: [pageW, pageH] });
          } else {
            doc.addPage([pageW, pageH], orient);
          }
          doc.addImage(jpegUrl, 'JPEG', 0, 0, pageW, pageH);
        } else {
          const orient = pdfPageMode === 'a4-landscape' ? 'landscape' : 'portrait';
          if (!doc) {
            doc = new jsPDF({ orientation: orient, unit: 'mm', format: 'a4' });
          } else {
            doc.addPage('a4', orient);
          }
          const pageW = doc.internal.pageSize.getWidth();
          const pageH = doc.internal.pageSize.getHeight();
          const availW = pageW - marginMm * 2;
          const availH = pageH - marginMm * 2;
          const scale = Math.min(availW / item.width, availH / item.height);
          const drawW = item.width * scale;
          const drawH = item.height * scale;
          const dx = (pageW - drawW) / 2;
          const dy = (pageH - drawH) / 2;
          doc.addImage(jpegUrl, 'JPEG', dx, dy, drawW, drawH);
        }
      }

      doc?.save(`pisethai-images-${Date.now()}.pdf`);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Failed to build PDF.');
    } finally {
      setPdfBuilding(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Handlers: 2. Image Converter & Compressor
  // ---------------------------------------------------------------------------
  async function handleCompressUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const dataUrl = await readFileAsDataUrl(file);
    const img = await loadImageMeta(dataUrl);
    setCompSource({
      name: file.name,
      dataUrl,
      width: img.naturalWidth,
      height: img.naturalHeight,
      sizeBytes: file.size,
    });
  }

  function handleDownloadCompressed() {
    if (!compOutput || !compSource) return;
    const ext = compFormat === 'image/png' ? 'png' : compFormat === 'image/jpeg' ? 'jpg' : 'webp';
    const baseName = compSource.name.replace(/\.[^.]+$/, '') || 'converted-image';
    const a = document.createElement('a');
    a.href = compOutput.url;
    a.download = `${baseName}-pisethai.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // ---------------------------------------------------------------------------
  // Handlers: 3. Text to Word (.doc) / Khmer-Safe PDF (.pdf)
  // ---------------------------------------------------------------------------
  function handleExportWord() {
    const title = docTitle.trim() || 'PisethAi Document';
    const escapedTitle = title.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const escapedBody = docBody
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .split('\n')
      .map((line) => `<p style="margin:0 0 10px 0;">${line || '&nbsp;'}</p>`)
      .join('');

    const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="km">
<head>
<meta charset="utf-8" />
<title>${escapedTitle}</title>
<style>
  body { font-family: "Noto Sans Khmer", "Battambang", "Plus Jakarta Sans", Arial, sans-serif; font-size: ${docFontSize}pt; line-height: 1.75; color: #111827; padding: 36px; }
  h1 { font-size: ${docFontSize + 6}pt; font-weight: bold; margin-bottom: 16px; border-bottom: 1px solid #E5E7EB; padding-bottom: 8px; }
</style>
</head>
<body>
  <h1>${escapedTitle}</h1>
  ${escapedBody}
</body>
</html>`;

    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9\u1780-\u17FF]+/gi, '-') || 'document'}.doc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleExportTextPdf() {
    if (docExporting) return;
    setDocExporting(true);
    try {
      // Render Khmer + English via native browser text shaping on high-DPI A4 canvas pages, then package into PDF
      const pageWidthPx = 1240;
      const pageHeightPx = 1754;
      const padX = 110;
      const padTop = 120;
      const padBottom = 110;
      const contentWidth = pageWidthPx - padX * 2;
      const scale = docFontSize / 16;
      const titleFontPx = Math.round(40 * scale);
      const bodyFontPx = Math.round(27 * scale);
      const lineHeight = Math.round(bodyFontPx * 1.75);

      const measureCanvas = document.createElement('canvas');
      const mCtx = measureCanvas.getContext('2d');
      if (!mCtx) throw new Error('Canvas unavailable.');

      mCtx.font = `700 ${titleFontPx}px "Noto Sans Khmer", "Battambang", "Plus Jakarta Sans", sans-serif`;
      const titleLines = wrapMultilingualText(mCtx, docTitle.trim() || 'PisethAi Document', contentWidth);

      mCtx.font = `400 ${bodyFontPx}px "Noto Sans Khmer", "Battambang", "Plus Jakarta Sans", sans-serif`;
      const bodyLines = wrapMultilingualText(mCtx, docBody || ' ', contentWidth);

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      let lineIdx = 0;
      let pageNum = 0;

      while (lineIdx < bodyLines.length || pageNum === 0) {
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = pageWidthPx;
        pageCanvas.height = pageHeightPx;
        const ctx = pageCanvas.getContext('2d');
        if (!ctx) break;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, pageWidthPx, pageHeightPx);

        let y = padTop;

        if (pageNum === 0) {
          ctx.fillStyle = '#0F172A';
          ctx.font = `700 ${titleFontPx}px "Noto Sans Khmer", "Battambang", "Plus Jakarta Sans", sans-serif`;
          for (const tLine of titleLines) {
            ctx.fillText(tLine, padX, y);
            y += Math.round(titleFontPx * 1.38);
          }
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(padX, y - 6);
          ctx.lineTo(pageWidthPx - padX, y - 6);
          ctx.stroke();
          y += 38;
        }

        ctx.fillStyle = '#1E293B';
        ctx.font = `400 ${bodyFontPx}px "Noto Sans Khmer", "Battambang", "Plus Jakarta Sans", sans-serif`;

        while (lineIdx < bodyLines.length && y + lineHeight <= pageHeightPx - padBottom) {
          const textLine = bodyLines[lineIdx];
          if (textLine) {
            ctx.fillText(textLine, padX, y);
          }
          y += lineHeight;
          lineIdx++;
        }

        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`PisethAi · Page ${pageNum + 1}`, padX, pageHeightPx - 48);

        const imgData = pageCanvas.toDataURL('image/jpeg', 0.94);
        if (pageNum > 0) doc.addPage('a4', 'portrait');
        doc.addImage(imgData, 'JPEG', 0, 0, 210, 297);
        pageNum++;
      }

      const safeName = (docTitle.trim() || 'pisethai-document')
        .toLowerCase()
        .replace(/[^a-z0-9\u1780-\u17FF]+/gi, '-');
      doc.save(`${safeName || 'pisethai-document'}.pdf`);
    } finally {
      setDocExporting(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Handlers: 4. Text to Voice (Khmer Google TTS MP3 + Browser SpeechSynthesis)
  // ---------------------------------------------------------------------------
  const hasKhmerTtsText = /[\u1780-\u17FF]/.test(ttsText);
  const useServerKhmerTts =
    ttsVoiceMode === 'km' || (ttsVoiceMode === 'auto' && hasKhmerTtsText);

  async function fetchTtsMp3Blob(text: string, lang: string, download = false): Promise<Blob> {
    const cleanText = text.trim().slice(0, 4000);
    let resp: Response;
    if (cleanText.length <= 1400) {
      const qs = new URLSearchParams({
        text: cleanText,
        lang,
        ...(download ? { download: '1' } : {}),
      });
      resp = await fetch(`/api/tts?${qs.toString()}`);
    } else {
      resp = await fetch(`/api/tts${download ? '?download=1' : ''}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText, lang }),
      });
    }

    if (!resp.ok) {
      let errMsg = `TTS service error (HTTP ${resp.status})`;
      try {
        const errData = (await resp.json()) as { error?: string };
        if (errData.error) errMsg = errData.error;
      } catch {
        // Ignore parse error
      }
      throw new Error(errMsg);
    }

    return resp.blob();
  }

  async function handlePlaySpeech() {
    setTtsError('');

    if (ttsStatus === 'paused') {
      if (ttsAudioRef.current) {
        try {
          ttsAudioRef.current.playbackRate = ttsRate;
          await ttsAudioRef.current.play();
          setTtsStatus('speaking');
        } catch {
          setTtsError('Unable to resume MP3 audio.');
        }
        return;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.resume();
        setTtsStatus('speaking');
        return;
      }
    }

    const text = ttsText.trim();
    if (!text) return;

    cleanupTtsAudio();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    if (useServerKhmerTts) {
      setTtsLoading(true);
      try {
        const blob = await fetchTtsMp3Blob(text, 'km');
        const audioUrl = URL.createObjectURL(blob);
        ttsAudioUrlRef.current = audioUrl;

        const audio = new Audio(audioUrl);
        audio.playbackRate = ttsRate;
        ttsAudioRef.current = audio;

        audio.onplay = () => setTtsStatus('speaking');
        audio.onended = () => {
          cleanupTtsAudio();
          setTtsStatus('idle');
        };
        audio.onerror = () => {
          cleanupTtsAudio();
          setTtsStatus('idle');
          setTtsError('Unable to play generated Khmer MP3 audio.');
        };

        await audio.play();
      } catch (err) {
        cleanupTtsAudio();
        setTtsStatus('idle');
        setTtsError(err instanceof Error ? err.message : 'Failed to generate Khmer voice.');
      } finally {
        setTtsLoading(false);
      }
      return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setTtsError('Web Speech Synthesis is not supported in this browser.');
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = getSpeechLocale(languageCode);
    if (preferredVoice) {
      utterance.voice = preferredVoice;
      utterance.lang = preferredVoice.lang || utterance.lang;
    }
    utterance.rate = ttsRate;
    const genderShift =
      ttsPitch === 1.0 ? (ttsGender === 'male' ? 0.85 : 1.06) : ttsPitch;
    utterance.pitch = Math.max(0.5, Math.min(2.0, genderShift));

    utterance.onstart = () => setTtsStatus('speaking');
    utterance.onend = () => setTtsStatus('idle');
    utterance.onerror = () => {
      setTtsStatus('idle');
      setTtsError('Unable to play speech for this voice on your device.');
    };

    window.speechSynthesis.speak(utterance);
  }

  function handlePauseSpeech() {
    if (ttsAudioRef.current && !ttsAudioRef.current.paused) {
      ttsAudioRef.current.pause();
      setTtsStatus('paused');
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
        setTtsStatus('paused');
      }
    }
  }

  function handleStopSpeech() {
    cleanupTtsAudio();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setTtsStatus('idle');
  }

  async function handleDownloadTtsMp3() {
    const text = ttsText.trim();
    if (!text || ttsDownloading) return;
    setTtsDownloading(true);
    setTtsError('');
    try {
      const targetLang = useServerKhmerTts
        ? 'km'
        : ttsVoiceMode === 'en'
          ? 'en'
          : getSpeechLocale(languageCode).split('-')[0] || 'en';
      const blob = await fetchTtsMp3Blob(text, targetLang, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pisethai-voice-${targetLang}-${Date.now()}.mp3`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : 'Failed to download MP3.');
    } finally {
      setTtsDownloading(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Handlers: 5. QR Code PNG Download
  // ---------------------------------------------------------------------------
  async function handleDownloadQr() {
    try {
      const dataUrl = await QRCode.toDataURL(qrInput.trim() || 'https://pisethai.app', {
        width: qrSize,
        margin: 2,
        color: {
          dark: qrDarkColor,
          light: qrBgColor,
        },
        errorCorrectionLevel: 'M',
      });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `pisethai-qr-${qrSize}px.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      setQrError('Failed to export QR image.');
    }
  }

  // ---------------------------------------------------------------------------
  // Handlers: 6. Image to Text OCR (Gemini Auto-Fallback)
  // ---------------------------------------------------------------------------
  async function handleOcrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) {
      setOcrError('Please upload a JPG, PNG, or WebP image.');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    const base64 = dataUrl.split(',')[1] || '';
    setOcrImage({
      name: file.name,
      base64,
      mimeType: file.type,
      previewUrl: dataUrl,
    });
    setOcrError('');
  }

  async function handleExtractOcr() {
    if (!ocrImage || ocrLoading) return;
    setOcrLoading(true);
    setOcrError('');
    setOcrCopied(false);

    try {
      const resp = await fetch('/api/ai/ocr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          base64: ocrImage.base64,
          mimeType: ocrImage.mimeType,
          language: languageCode,
        }),
      });
      const data = (await resp.json()) as { text?: string; modelUsed?: string; error?: string };
      if (!resp.ok) {
        setOcrError(data.error || 'Could not extract text from this image.');
        return;
      }
      setOcrText(data.text || '');
      setOcrModelUsed(data.modelUsed || '');
    } catch {
      setOcrError('Network error connecting to OCR service.');
    } finally {
      setOcrLoading(false);
    }
  }

  async function handleCopyOcr() {
    if (!ocrText.trim()) return;
    try {
      await navigator.clipboard.writeText(ocrText);
      setOcrCopied(true);
      window.setTimeout(() => setOcrCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  }

  function handleDownloadOcrTxt() {
    if (!ocrText.trim()) return;
    const blob = new Blob([ocrText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pisethai-ocr-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header & 6-Tool Selector Grid */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white text-balance">
              បំប្លែងឯកសារ Smart Converter Hub
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              6-in-1 Client-Side & Gemini OCR Utilities · Khmer & English Ready
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TOOL_TABS.map((tool, index) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActiveTool(tool.id)}
                className={`p-4 rounded-xl border text-left transition-colors flex items-start gap-3.5 ${
                  active
                    ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/35 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div
                  className={`p-2.5 rounded-lg shrink-0 ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    0{index + 1}. {tool.titleKm}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {tool.titleEn} · {tool.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Tool Workspace */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        {/* 1. IMAGES TO PDF */}
        {activeTool === 'images-pdf' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  01. រូបភាពទៅជា PDF (Images to PDF)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Upload multiple photos, adjust order, and export one PDF file directly in your browser.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={pdfPageMode}
                  onChange={(e) =>
                    setPdfPageMode(e.target.value as 'a4-portrait' | 'a4-landscape' | 'fit')
                  }
                  className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  aria-label="PDF page size"
                >
                  <option value="a4-portrait">A4 Portrait</option>
                  <option value="a4-landscape">A4 Landscape</option>
                  <option value="fit">Auto-Fit Each Image</option>
                </select>
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePdfImagesUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>បន្ថែមរូបភាព</span>
                </button>
                <button
                  type="button"
                  disabled={pdfImages.length === 0 || pdfBuilding}
                  onClick={handleExportImagesToPdf}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{pdfBuilding ? 'កំពុងបង្កើត PDF...' : 'Download PDF'}</span>
                </button>
              </div>
            </div>

            {pdfError && (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{pdfError}</span>
              </div>
            )}

            {pdfImages.length === 0 ? (
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="w-full py-16 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400 hover:border-blue-500 transition-colors"
              >
                <Files className="w-8 h-8 opacity-75" />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  ចុចដើម្បីជ្រើសរើសរូបភាពច្រើនសន្លឹក (JPG, PNG, WebP)
                </span>
                <span className="text-xs">All processing stays private on your device</span>
              </button>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {pdfImages.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden flex flex-col"
                  >
                    <img
                      src={item.dataUrl}
                      alt={item.name}
                      className="w-full aspect-[4/3] object-cover bg-slate-100 dark:bg-slate-900"
                    />
                    <div className="p-2.5 space-y-2">
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                        {idx + 1}. {item.name}
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span>{formatFileSize(item.sizeBytes)}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => movePdfImage(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                            aria-label="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePdfImage(idx, 1)}
                            disabled={idx === pdfImages.length - 1}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                            aria-label="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPdfImages((prev) => prev.filter((x) => x.id !== item.id))
                            }
                            className="p-1 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                            aria-label="Remove image"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 2. IMAGE CONVERTER & COMPRESSOR */}
        {activeTool === 'image-compress' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  02. បំប្លែង និងបង្រួមរូបភាព (PNG ⇄ JPG ⇄ WebP)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Convert formats, resize dimensions, and compress file size instantly in-browser.
                </p>
              </div>
              <input
                ref={compInputRef}
                type="file"
                accept="image/*"
                onChange={handleCompressUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => compInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>ជ្រើសរើសរូបភាព</span>
              </button>
            </div>

            {!compSource ? (
              <button
                type="button"
                onClick={() => compInputRef.current?.click()}
                className="w-full py-16 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400 hover:border-blue-500 transition-colors"
              >
                <ImageIcon className="w-8 h-8 opacity-75" />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  ចុចដើម្បី Upload រូបភាព (PNG, JPG, WebP)
                </span>
              </button>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      ទម្រង់លទ្ធផល (Output Format)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ['image/webp', 'WebP'],
                          ['image/jpeg', 'JPG'],
                          ['image/png', 'PNG'],
                        ] as const
                      ).map(([fmt, label]) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setCompFormat(fmt)}
                          className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                            compFormat === fmt
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {compFormat !== 'image/png' && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          កម្រិតគុណភាព (Quality)
                        </span>
                        <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
                          {compQuality}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={compQuality}
                        onChange={(e) => setCompQuality(Number(e.target.value))}
                        className="w-full accent-blue-600"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      ទំហំទទឹងអតិបរមា (Max Width)
                    </label>
                    <select
                      value={compMaxWidth}
                      onChange={(e) => setCompMaxWidth(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      <option value={0}>ទំហំដើម ({compSource.width}px)</option>
                      <option value={1920}>1920px (Full HD)</option>
                      <option value={1280}>1280px (HD Web)</option>
                      <option value={800}>800px (Compact)</option>
                    </select>
                  </div>

                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs font-mono tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Original:</span>
                      <span>
                        {compSource.width}×{compSource.height} · {formatFileSize(compSource.sizeBytes)}
                      </span>
                    </div>
                    {compOutput && (
                      <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                        <span>Converted:</span>
                        <span>
                          {compOutput.width}×{compOutput.height} · {formatFileSize(compOutput.sizeBytes)}
                          {compSource.sizeBytes > compOutput.sizeBytes
                            ? ` (-${Math.round(
                                ((compSource.sizeBytes - compOutput.sizeBytes) /
                                  compSource.sizeBytes) *
                                  100
                              )}%)`
                            : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!compOutput || compBusy}
                    onClick={handleDownloadCompressed}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-45"
                  >
                    <Download className="w-4 h-4" />
                    <span>{compBusy ? 'Converting...' : 'Download Converted Image'}</span>
                  </button>
                </div>

                <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-3 flex items-center justify-center min-h-[300px]">
                  <img
                    src={compOutput?.url || compSource.dataUrl}
                    alt="Converted preview"
                    className="max-h-[420px] w-auto object-contain rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. TEXT TO WORD / PDF */}
        {activeTool === 'text-doc-pdf' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  03. អត្ថបទទៅជា Word / PDF (Text to Doc/PDF)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Paste Khmer or English text and export immediately as Word (.doc) or crisp Khmer-safe PDF (.pdf).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={docFontSize}
                  onChange={(e) => setDocFontSize(Number(e.target.value) as 14 | 16 | 18)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  aria-label="Document font size"
                >
                  <option value={14}>Size 14pt</option>
                  <option value={16}>Size 16pt</option>
                  <option value={18}>Size 18pt</option>
                </select>
                <button
                  type="button"
                  disabled={!docBody.trim()}
                  onClick={handleExportWord}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Download Word (.doc)</span>
                </button>
                <button
                  type="button"
                  disabled={!docBody.trim() || docExporting}
                  onClick={handleExportTextPdf}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{docExporting ? 'Generating PDF...' : 'Download PDF (.pdf)'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Document title..."
                className="w-full px-4 py-2.5 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
              />
              <textarea
                rows={12}
                value={docBody}
                onChange={(e) => setDocBody(e.target.value)}
                placeholder="វាយ ឬ Paste អត្ថបទភាសាខ្មែរ / English នៅទីនេះ..."
                className="w-full px-4 py-3 text-sm leading-relaxed rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
              />
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {docBody.length} characters · {docBody.trim() ? docBody.trim().split(/\s+/).length : 0} words
              </div>
            </div>
          </div>
        )}

        {/* 4. TEXT TO VOICE */}
        {activeTool === 'text-voice' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  04. អត្ថបទទៅជាសំឡេង (Text to Voice)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Khmer Google TTS MP3 (ច្បាស់ 100%) + Browser System Voice · Speed 0.5x–2.0x & MP3 Download.
                </p>
              </div>
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Status:{' '}
                <span className="font-semibold text-blue-600 dark:text-blue-400">
                  {ttsLoading
                    ? 'Generating Khmer MP3...'
                    : ttsStatus === 'speaking'
                      ? useServerKhmerTts
                        ? 'Playing Khmer MP3...'
                        : 'Playing...'
                      : ttsStatus === 'paused'
                        ? 'Paused'
                        : 'Ready'}
                </span>
              </div>
            </div>

            {ttsError && (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{ttsError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-3">
                <textarea
                  rows={8}
                  value={ttsText}
                  onChange={(e) => setTtsText(e.target.value)}
                  placeholder="វាយអត្ថបទភាសាខ្មែរ ឬ English ដើម្បីអានជាសំឡេង..."
                  className="w-full px-4 py-3 text-sm leading-relaxed rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                />
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!ttsText.trim() || ttsStatus === 'speaking' || ttsLoading}
                    onClick={() => {
                      void handlePlaySpeech();
                    }}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <Play className="w-4 h-4" />
                    <span>
                      {ttsLoading
                        ? 'កំពុងបង្កើតសំឡេង...'
                        : ttsStatus === 'paused'
                          ? 'បន្តស្តាប់ (Resume)'
                          : 'ចុចស្តាប់ (Play)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={ttsStatus !== 'speaking'}
                    onClick={handlePauseSpeech}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <Pause className="w-4 h-4" />
                    <span>Pause</span>
                  </button>
                  <button
                    type="button"
                    disabled={ttsStatus === 'idle' && !ttsLoading}
                    onClick={handleStopSpeech}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <Square className="w-4 h-4" />
                    <span>Stop</span>
                  </button>
                  <button
                    type="button"
                    disabled={!ttsText.trim() || ttsDownloading}
                    onClick={() => {
                      void handleDownloadTtsMp3();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-emerald-600/30 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/35 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>{ttsDownloading ? 'កំពុងទាញយក...' : 'Download MP3'}</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    ប្រភពសំឡេង (Voice Engine)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['auto', 'Auto (ខ្មែរ/EN)'],
                        ['km', 'ខ្មែរ (MP3)'],
                        ['en', 'EN System'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          handleStopSpeech();
                          setTtsVoiceMode(mode);
                        }}
                        className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-colors ${
                          ttsVoiceMode === mode
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {useServerKhmerTts ? (
                  <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 text-xs text-blue-800 dark:text-blue-200 leading-relaxed">
                    សំឡេងភាសាខ្មែរច្បាស់ធម្មជាតិ 100% តាម Google TTS MP3 (កាត់អត្ថបទវែងៗជាកំណាត់ ≤180 តួអក្សរដោយស្វ័យប្រវត្តិ)។
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        សំឡេង (Voice Gender)
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['female', 'male'] as const).map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => {
                              setTtsGender(g);
                              setTtsSelectedVoiceUri('');
                            }}
                            className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                              ttsGender === g
                                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {g === 'female' ? 'សំឡេងស្រី (Female)' : 'សំឡេងប្រុស (Male)'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {ttsVoices.length > 0 && (
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          System Voice ({ttsVoices.length} available)
                        </label>
                        <select
                          value={ttsSelectedVoiceUri || preferredVoice?.voiceURI || ''}
                          onChange={(e) => setTtsSelectedVoiceUri(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        >
                          {ttsVoices.map((v) => (
                            <option key={v.voiceURI} value={v.voiceURI}>
                              {v.name} ({v.lang})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </>
                )}

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      ល្បឿននិយាយ (Speed)
                    </span>
                    <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
                      {ttsRate.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.1}
                    value={ttsRate}
                    onChange={(e) => setTtsRate(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>

                {!useServerKhmerTts && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        សំឡេងធ្ងន់ / ស្រាល (Pitch)
                      </span>
                      <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
                        {ttsPitch.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={1.8}
                      step={0.05}
                      value={ttsPitch}
                      onChange={(e) => setTtsPitch(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 5. QR CODE GENERATOR */}
        {activeTool === 'qr-code' && (
          <div className="space-y-5">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                05. បង្កើត QR Code (QR Code Generator)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Enter any URL, Wi-Fi text, or Khmer/English message, pick colors, and download high-res PNG.
              </p>
            </div>

            {qrError && (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{qrError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Link ឬ អត្ថបទ (URL / Text Content)
                  </label>
                  <textarea
                    rows={4}
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    placeholder="https://example.com or any text..."
                    className="w-full px-4 py-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      ពណ៌ QR Code (Foreground)
                    </label>
                    <div className="flex items-center gap-2">
                      {QR_SWATCHES.map((swatch) => (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => setQrDarkColor(swatch.hex)}
                          className={`w-7 h-7 rounded-md border transition-transform ${swatch.bgClass} ${
                            qrDarkColor.toLowerCase() === swatch.hex.toLowerCase()
                              ? 'scale-110 ring-2 ring-blue-500 border-white'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                          aria-label={`Select color ${swatch.hex}`}
                        />
                      ))}
                      <input
                        type="color"
                        value={qrDarkColor}
                        onChange={(e) => setQrDarkColor(e.target.value)}
                        className="w-8 h-8 rounded cursor-pointer border border-slate-300 dark:border-slate-700 bg-transparent"
                        aria-label="Custom foreground color"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      ផ្ទៃខាងក្រោយ & ទំហំ PNG
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={qrBgColor}
                        onChange={(e) => setQrBgColor(e.target.value)}
                        className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        <option value="#FFFFFF">White Background</option>
                        <option value="#F8FAFC">Soft Slate Background</option>
                        <option value="#FEFCE8">Warm Cream Background</option>
                      </select>
                      <select
                        value={qrSize}
                        onChange={(e) => setQrSize(Number(e.target.value) as 256 | 512 | 1024)}
                        className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                      >
                        <option value={256}>256px</option>
                        <option value={512}>512px</option>
                        <option value={1024}>1024px</option>
                      </select>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadQr}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <Download className="w-4 h-4" />
                  <span>Download QR Code (PNG)</span>
                </button>
              </div>

              <div className="lg:col-span-5 flex flex-col items-center justify-center p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <canvas
                  ref={qrCanvasRef}
                  className="rounded-lg shadow-sm border border-slate-200 dark:border-slate-800"
                />
                <span className="text-xs text-slate-500 dark:text-slate-400 mt-3 font-mono tabular-nums">
                  {qrSize}×{qrSize} PNG Ready
                </span>
              </div>
            </div>
          </div>
        )}

        {/* 6. IMAGE TO TEXT OCR */}
        {activeTool === 'image-ocr' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  06. ដកស្រង់អក្សរពីរូបភាព (Image to Text OCR)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Upload photos of Khmer/English books, notes, or documents to extract editable text via Gemini AI.
                </p>
              </div>
              <input
                ref={ocrInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleOcrUpload}
                className="hidden"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => ocrInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload រូបភាព</span>
                </button>
                <button
                  type="button"
                  disabled={!ocrImage || ocrLoading}
                  onClick={handleExtractOcr}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <ScanText className="w-3.5 h-3.5" />
                  <span>{ocrLoading ? 'កំពុងអានអក្សរ...' : 'ដកស្រង់អក្សរ (Extract)'}</span>
                </button>
              </div>
            </div>

            {ocrError && (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{ocrError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5">
                {!ocrImage ? (
                  <button
                    type="button"
                    onClick={() => ocrInputRef.current?.click()}
                    className="w-full py-16 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400 hover:border-blue-500 transition-colors"
                  >
                    <ScanText className="w-8 h-8 opacity-75" />
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      ជ្រើសរើសរូបថតសៀវភៅ ឬឯកសារ
                    </span>
                    <span className="text-xs">Khmer & English OCR · Free Gemini Auto-Fallback</span>
                  </button>
                ) : (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
                    <img
                      src={ocrImage.previewUrl}
                      alt={ocrImage.name}
                      className="w-full max-h-[360px] object-contain rounded-lg"
                    />
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {ocrImage.name}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    អក្សរដែលដកស្រង់បាន (Extracted Text)
                    {ocrModelUsed ? ` · ${ocrModelUsed}` : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!ocrText.trim()}
                      onClick={handleCopyOcr}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                    >
                      {ocrCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={!ocrText.trim()}
                      onClick={handleDownloadOcrTxt}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.txt</span>
                    </button>
                  </div>
                </div>

                <textarea
                  rows={12}
                  value={ocrText}
                  onChange={(e) => setOcrText(e.target.value)}
                  placeholder="លទ្ធផលអក្សរខ្មែរ និងអង់គ្លេសនឹងបង្ហាញនៅទីនេះបន្ទាប់ពីចុច Extract..."
                  className="w-full px-4 py-3 text-sm leading-relaxed rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
