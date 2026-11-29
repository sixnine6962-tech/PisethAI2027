import {
  AlertCircle,
  Camera,
  CameraOff,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  SwitchCamera,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { findLanguageByCode, getSpeechLocale } from '../data/languages';
import type { UserProfile } from '../types';
import { LanguageSelector } from './LanguageSelector';

interface LiveChatModalProps {
  token: string;
  user: UserProfile;
  initialLanguageCode: string;
  onLanguageChange: (code: string) => void;
  onClose: () => void;
}

type LivePhase = 'listening' | 'thinking' | 'speaking' | 'muted' | 'paused';
type VoiceGender = 'female' | 'male';
type VoiceEngine = 'hd' | 'browser';
type CaptureEngine = 'speech_api' | 'mic_recorder';
type CameraFacing = 'environment' | 'user';

interface SpeechRecognitionResultAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

const MALE_VOICE_HINTS = [
  'male',
  'david',
  'mark',
  'guy',
  'andrew',
  'christopher',
  'google uk english male',
  'piseth',
  'daniel',
  'alex',
  'ryan',
  'dara',
  'sok',
  'charon',
  'eric',
  'steffan',
  'tony',
  'brian',
  'jacob',
  'liam',
  'george',
  'man',
];

const FEMALE_VOICE_HINTS = [
  'female',
  'woman',
  'samantha',
  'karen',
  'victoria',
  'zira',
  'aria',
  'jenny',
  'sreymom',
  'sokha',
  'kore',
  'susan',
  'hazel',
  'libby',
  'sonia',
];

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function isLikelyMaleVoice(voice: SpeechSynthesisVoice): boolean {
  const lower = voice.name.toLowerCase();
  if (FEMALE_VOICE_HINTS.some((hint) => lower.includes(hint))) {
    return false;
  }
  return MALE_VOICE_HINTS.some((hint) => lower.includes(hint));
}

function rankMaleVoices(voices: SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice[] {
  const langPrefix = locale.split('-')[0].toLowerCase();
  const maleMatches = voices.filter(isLikelyMaleVoice);
  const sourcePool =
    maleMatches.length > 0
      ? maleMatches
      : voices.filter((v) => !FEMALE_VOICE_HINTS.some((h) => v.name.toLowerCase().includes(h)));

  return [...sourcePool].sort((a, b) => {
    const score = (v: SpeechSynthesisVoice) => {
      let pts = 0;
      const vLang = v.lang.toLowerCase();
      const vName = v.name.toLowerCase();
      if (vLang === locale.toLowerCase()) pts += 50;
      else if (vLang.startsWith(langPrefix)) pts += 35;
      else if (vLang.startsWith('km')) pts += 25;
      else if (vLang.startsWith('en')) pts += 15;

      if (vName.includes('piseth')) pts += 20;
      if (vName.includes('google uk english male')) pts += 18;
      if (
        ['david', 'mark', 'guy', 'andrew', 'christopher'].some((n) => vName.includes(n))
      ) {
        pts += 12;
      }
      if (vName.includes('male')) pts += 10;
      return pts;
    };
    return score(b) - score(a);
  });
}

function pickBrowserVoice(
  voices: SpeechSynthesisVoice[],
  locale: string,
  gender: VoiceGender,
  preferredVoiceURI: string
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  if (preferredVoiceURI) {
    const explicit = voices.find((v) => v.voiceURI === preferredVoiceURI);
    if (explicit) return explicit;
  }

  if (gender === 'male') {
    const rankedMales = rankMaleVoices(voices, locale);
    if (rankedMales.length > 0) return rankedMales[0];
  }

  const langPrefix = locale.split('-')[0].toLowerCase();
  const exactMatches = voices.filter((v) => v.lang.toLowerCase() === locale.toLowerCase());
  const prefixMatches = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const pool =
    exactMatches.length > 0 ? exactMatches : prefixMatches.length > 0 ? prefixMatches : voices;

  const hints = gender === 'female' ? FEMALE_VOICE_HINTS : MALE_VOICE_HINTS;
  const gendered = pool.find((v) => hints.some((h) => v.name.toLowerCase().includes(h)));
  return gendered || pool[0];
}

function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1] || '';
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio clip.'));
    reader.readAsDataURL(blob);
  });
}

export function LiveChatModal({
  token,
  user,
  initialLanguageCode,
  onLanguageChange,
  onClose,
}: LiveChatModalProps) {
  const [liveLanguage, setLiveLanguage] = useState(initialLanguageCode || 'km');
  const [voiceGender, setVoiceGender] = useState<VoiceGender>('male');
  const [voiceEngine, setVoiceEngine] = useState<VoiceEngine>('hd');
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('');
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);

  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [captureEngine, setCaptureEngine] = useState<CaptureEngine>(() =>
    getSpeechRecognitionCtor() ? 'speech_api' : 'mic_recorder'
  );
  const [micLevel, setMicLevel] = useState<number>(0);
  const [recorderSpeaking, setRecorderSpeaking] = useState(false);

  const [phase, setPhase] = useState<LivePhase>('listening');
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);

  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<CameraFacing>('environment');

  const [interimText, setInterimText] = useState('');
  const [lastUserText, setLastUserText] = useState('');
  const [lastAiText, setLastAiText] = useState('');
  const [manualText, setManualText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const discardRecordingRef = useRef(false);

  const activeRef = useRef(true);
  const micMutedRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const cameraEnabledRef = useRef(false);
  const phaseRef = useRef<LivePhase>('listening');
  const liveLanguageRef = useRef(liveLanguage);
  const voiceGenderRef = useRef(voiceGender);
  const voiceEngineRef = useRef(voiceEngine);
  const selectedVoiceURIRef = useRef(selectedVoiceURI);
  const selectedMicIdRef = useRef(selectedMicId);
  const captureEngineRef = useRef<CaptureEngine>(captureEngine);
  const historyRef = useRef<Array<{ role: 'user' | 'model'; text: string }>>([]);

  const micStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const ttsAnalyserRef = useRef<AnalyserNode | null>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const currentAudioUrlRef = useRef<string | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const availableVoicesRef = useRef<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
  }, [speakerMuted]);

  useEffect(() => {
    cameraEnabledRef.current = cameraEnabled;
  }, [cameraEnabled]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    liveLanguageRef.current = liveLanguage;
  }, [liveLanguage]);

  useEffect(() => {
    voiceGenderRef.current = voiceGender;
  }, [voiceGender]);

  useEffect(() => {
    voiceEngineRef.current = voiceEngine;
  }, [voiceEngine]);

  useEffect(() => {
    selectedVoiceURIRef.current = selectedVoiceURI;
  }, [selectedVoiceURI]);

  useEffect(() => {
    selectedMicIdRef.current = selectedMicId;
  }, [selectedMicId]);

  useEffect(() => {
    captureEngineRef.current = captureEngine;
  }, [captureEngine]);

  // Preload browser SpeechSynthesis voices (Male voice selector dropdown)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      const list = window.speechSynthesis.getVoices();
      availableVoicesRef.current = list;
      setBrowserVoices(list);
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, []);

  const refreshMicDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices.filter((d) => d.kind === 'audioinput');
      setMicDevices(audioInputs);
    } catch {
      // Ignore enumerate failure
    }
  }, []);

  useEffect(() => {
    void refreshMicDevices();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    const onChange = () => {
      void refreshMicDevices();
    };
    md.addEventListener('devicechange', onChange);
    return () => {
      md.removeEventListener('devicechange', onChange);
    };
  }, [refreshMicDevices]);

  const currentLocale = getSpeechLocale(liveLanguage);
  const maleVoiceOptions = useMemo(
    () => rankMaleVoices(browserVoices, currentLocale),
    [browserVoices, currentLocale]
  );

  const ensureMicStream = useCallback(
    async (forceReconnect = false): Promise<boolean> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        return false;
      }

      const existingTrack = micStreamRef.current?.getAudioTracks()[0];
      const existingAlive = existingTrack && existingTrack.readyState === 'live';

      if (existingAlive && !forceReconnect) {
        if (audioCtxRef.current?.state === 'suspended') {
          await audioCtxRef.current.resume().catch(() => {});
        }
        return true;
      }

      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      micAnalyserRef.current = null;

      const deviceId = selectedMicIdRef.current;
      const tryGetStream = async (withExactDevice: boolean) => {
        const audioConstraints: MediaTrackConstraints | boolean =
          withExactDevice && deviceId
            ? {
                deviceId: { exact: deviceId },
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              }
            : {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              };
        return navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      };

      let stream: MediaStream | null = null;
      try {
        stream = await tryGetStream(Boolean(deviceId));
      } catch (firstErr) {
        // Retry with generic default mic if a specific deviceId failed (e.g., virtual mic disconnected/changed ID)
        if (deviceId) {
          try {
            stream = await tryGetStream(false);
            setSelectedMicId('');
            selectedMicIdRef.current = '';
          } catch (fallbackErr) {
            const name = fallbackErr instanceof DOMException ? fallbackErr.name : '';
            if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
              setErrorMsg(
                'Browser blocked microphone access. Allow Mic in browser site settings (lock icon) and click Unmute Mic.'
              );
            } else {
              setErrorMsg(
                'Could not connect to WO Mic / microphone device. Check that WO Mic Client is Connected and click Unmute Mic.'
              );
            }
            return false;
          }
        } else {
          const name = firstErr instanceof DOMException ? firstErr.name : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            setErrorMsg(
              'Browser blocked microphone access. Allow Mic in browser site settings (lock icon) and click Unmute Mic.'
            );
          } else {
            setErrorMsg(
              'Could not connect to microphone (WO Mic / PC Mic). Ensure your mic is connected and click Unmute Mic.'
            );
          }
          return false;
        }
      }

      if (!activeRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }

      micStreamRef.current = stream;
      await refreshMicDevices();

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
            audioCtxRef.current = new AudioCtx();
          }
          if (audioCtxRef.current.state === 'suspended') {
            await audioCtxRef.current.resume().catch(() => {});
          }
          const source = audioCtxRef.current.createMediaStreamSource(stream);
          const analyser = audioCtxRef.current.createAnalyser();
          analyser.fftSize = 128;
          source.connect(analyser);
          micAnalyserRef.current = analyser;
        }
      } catch {
        // Analyser optional
      }

      return true;
    },
    [refreshMicDevices]
  );

  // Stop & release live camera stream cleanly
  const stopCameraStream = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCameraStream = useCallback(
    async (facing: CameraFacing) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg('Camera access is not supported on this browser.');
        setCameraEnabled(false);
        cameraEnabledRef.current = false;
        return;
      }

      stopCameraStream();
      setErrorMsg('');

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (!activeRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        cameraStreamRef.current = stream;
        setCameraEnabled(true);
        cameraEnabledRef.current = true;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      } catch {
        setCameraEnabled(false);
        cameraEnabledRef.current = false;
        setErrorMsg(
          'Unable to open camera. Allow camera permission in browser settings and try again.'
        );
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    if (cameraEnabled && videoRef.current && cameraStreamRef.current) {
      videoRef.current.srcObject = cameraStreamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [cameraEnabled]);

  const captureCameraFrameBase64 = useCallback((): {
    base64: string;
    mimeType: string;
  } | null => {
    const video = videoRef.current;
    if (!cameraEnabledRef.current || !video) return null;
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(160, Math.round(video.videoWidth * scale));
    const height = Math.max(120, Math.round(video.videoHeight * scale));

    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = offscreen.toDataURL('image/jpeg', 0.78);
    const base64 = dataUrl.split(',')[1];
    if (!base64) return null;

    return {
      base64,
      mimeType: 'image/jpeg',
    };
  }, []);

  const stopPlayback = useCallback(() => {
    if (currentAudioRef.current) {
      currentAudioRef.current.onended = null;
      currentAudioRef.current.onerror = null;
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }
    if (currentAudioUrlRef.current) {
      URL.revokeObjectURL(currentAudioUrlRef.current);
      currentAudioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const stopRecorder = useCallback((discard = true) => {
    discardRecordingRef.current = discard;
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    setRecorderSpeaking(false);
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore stop failure
      }
    }
    mediaRecorderRef.current = null;
  }, []);

  const stopRecognition = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      recognitionRef.current.onresult = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.onend = null;
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore abort errors
      }
      recognitionRef.current = null;
    }
    stopRecorder(true);
  }, [stopRecorder]);

  const speakWithBrowserSynthesis = useCallback((text: string): Promise<void> => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const locale = getSpeechLocale(liveLanguageRef.current);
      utterance.lang = locale;

      const latestVoices =
        availableVoicesRef.current.length > 0
          ? availableVoicesRef.current
          : window.speechSynthesis.getVoices();

      const chosenVoice = pickBrowserVoice(
        latestVoices,
        locale,
        voiceGenderRef.current,
        selectedVoiceURIRef.current
      );
      if (chosenVoice) {
        utterance.voice = chosenVoice;
      }

      utterance.rate = 0.98;
      // Male pitch 0.92 (inside 0.9 - 0.95 range for natural clear male voice)
      utterance.pitch = voiceGenderRef.current === 'male' ? 0.92 : 1.08;

      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    });
  }, []);

  const playAudioBlobWithVisuals = useCallback(async (blob: Blob): Promise<void> => {
    const audioUrl = URL.createObjectURL(blob);
    currentAudioUrlRef.current = audioUrl;

    await new Promise<void>((resolve) => {
      const audio = new Audio(audioUrl);
      currentAudioRef.current = audio;

      try {
        const ctx = audioCtxRef.current;
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume();
        }
        if (ctx) {
          const source = ctx.createMediaElementSource(audio);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          source.connect(analyser);
          analyser.connect(ctx.destination);
          ttsAnalyserRef.current = analyser;
        }
      } catch {
        // Play audio normally even if MediaElementSource fails
      }

      audio.onended = () => {
        ttsAnalyserRef.current = null;
        resolve();
      };
      audio.onerror = () => {
        ttsAnalyserRef.current = null;
        resolve();
      };
      void audio.play().catch(() => {
        ttsAnalyserRef.current = null;
        resolve();
      });
    });

    if (currentAudioUrlRef.current === audioUrl) {
      URL.revokeObjectURL(audioUrl);
      currentAudioUrlRef.current = null;
    }
    currentAudioRef.current = null;
  }, []);

  const speakWithGoogleTts = useCallback(
    async (text: string, langCode: string): Promise<boolean> => {
      try {
        const cleanText = text
          .replace(/[*_`#>]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 2000);
        if (!cleanText) return false;

        let resp: Response;
        if (cleanText.length <= 1400) {
          const qs = new URLSearchParams({ text: cleanText, lang: langCode });
          resp = await fetch(`/api/tts?${qs.toString()}`);
        } else {
          resp = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: cleanText, lang: langCode }),
          });
        }

        if (!activeRef.current || speakerMutedRef.current) return true;
        if (!resp.ok) return false;

        const mp3Blob = await resp.blob();
        if (mp3Blob.size === 0) return false;

        await playAudioBlobWithVisuals(mp3Blob);
        return true;
      } catch {
        return false;
      }
    },
    [playAudioBlobWithVisuals]
  );

  const speakReply = useCallback(
    async (replyText: string) => {
      if (!activeRef.current || speakerMutedRef.current || !replyText) {
        return;
      }

      setPhase('speaking');
      phaseRef.current = 'speaking';

      const isKhmerReply =
        liveLanguageRef.current === 'km' || /[\u1780-\u17FF]/.test(replyText);

      // Khmer voices are absent on most OS browser engines (e.g. Windows Microsoft Zira),
      // so always speak Khmer clearly via backend Google TTS MP3 first.
      if (isKhmerReply) {
        const ok = await speakWithGoogleTts(replyText, 'km');
        if (ok) return;
      }

      const useBrowserDirectly =
        voiceEngineRef.current === 'browser' || Boolean(selectedVoiceURIRef.current);

      if (!useBrowserDirectly) {
        try {
          const resp = await fetch('/api/ai/live-tts', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              text: replyText.slice(0, 1400),
              gender: voiceGenderRef.current,
              language: liveLanguageRef.current,
            }),
          });

          if (!activeRef.current || speakerMutedRef.current) return;

          if (resp.ok) {
            const data = (await resp.json()) as { audioBase64?: string; mimeType?: string };
            if (data.audioBase64) {
              const binary = atob(data.audioBase64);
              const bytes = new Uint8Array(binary.length);
              for (let i = 0; i < binary.length; i++) {
                bytes[i] = binary.charCodeAt(i);
              }
              const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
              await playAudioBlobWithVisuals(blob);
              return;
            }
          }
        } catch {
          // Fallback to Google TTS / Browser SpeechSynthesis below
        }

        const ttsLang = getSpeechLocale(liveLanguageRef.current).split('-')[0] || 'en';
        const googleOk = await speakWithGoogleTts(replyText, ttsLang);
        if (googleOk) return;
      }

      if (activeRef.current && !speakerMutedRef.current) {
        await speakWithBrowserSynthesis(replyText);
      }
    },
    [playAudioBlobWithVisuals, speakWithBrowserSynthesis, speakWithGoogleTts, token]
  );

  // Forward-declared ref so startListening and submitTurn can call each other cleanly
  const startListeningRef = useRef<() => void>(() => {});

  const submitVoiceOrTextTurn = useCallback(
    async (payload: { spokenText?: string; audioBlob?: Blob }) => {
      if (!activeRef.current) return;

      const cleanedText = payload.spokenText?.trim() || '';
      if (!cleanedText && !payload.audioBlob) return;

      setErrorMsg('');
      setInterimText('');
      if (cleanedText) {
        setLastUserText(cleanedText);
      }
      setPhase('thinking');
      phaseRef.current = 'thinking';

      const capturedFrame = captureCameraFrameBase64();

      try {
        let audioInput: { base64: string; mimeType: string } | undefined;
        if (!cleanedText && payload.audioBlob) {
          const base64 = await blobToBase64(payload.audioBlob);
          if (!base64) {
            if (!micMutedRef.current) startListeningRef.current();
            return;
          }
          audioInput = {
            base64,
            mimeType: payload.audioBlob.type || 'audio/webm',
          };
        }

        const resp = await fetch('/api/ai/live-chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            transcript: cleanedText || undefined,
            audioInput,
            language: liveLanguageRef.current,
            history: historyRef.current.slice(-10),
            imageFrame: capturedFrame || undefined,
          }),
        });

        const data = (await resp.json()) as {
          reply?: string;
          transcript?: string;
          error?: string;
        };
        if (!activeRef.current) return;

        if (!resp.ok) {
          if (resp.status === 400 && data.error?.includes('No speech')) {
            // Silent turn on recorder fallback; resume listening quietly
            if (!micMutedRef.current) startListeningRef.current();
            return;
          }
          setErrorMsg(data.error || 'Could not get response from gemini-3.8-flash.');
          if (!micMutedRef.current) startListeningRef.current();
          return;
        }

        const effectiveTranscript = (cleanedText || data.transcript || '').trim();
        if (effectiveTranscript) {
          setLastUserText(effectiveTranscript);
        }

        const reply = (data.reply || '').trim();
        if (reply) {
          setLastAiText(reply);
          historyRef.current = [
            ...historyRef.current.slice(-8),
            { role: 'user', text: effectiveTranscript || '[voice message]' },
            { role: 'model', text: reply },
          ];
          await speakReply(reply);
        }
      } catch {
        if (activeRef.current) {
          setErrorMsg('Network error reaching PisethAi Live.');
        }
      } finally {
        if (activeRef.current) {
          if (!micMutedRef.current) {
            startListeningRef.current();
          } else {
            setPhase('muted');
            phaseRef.current = 'muted';
          }
        }
      }
    },
    [captureCameraFrameBase64, speakReply, token]
  );

  // Direct Mic Recorder + Auto VAD (for WO Mic, non-default mics, & iframe SpeechRecognition limits)
  const startMicRecorderListening = useCallback(async () => {
    if (!activeRef.current || micMutedRef.current) {
      setPhase('muted');
      return;
    }

    const ok = await ensureMicStream(false);
    if (!activeRef.current || micMutedRef.current) return;

    if (!ok || !micStreamRef.current) {
      setMicMuted(true);
      micMutedRef.current = true;
      setPhase('muted');
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      setPhase('paused');
      setErrorMsg('Voice recording is not supported on this browser. Please type below.');
      return;
    }

    stopRecognition();
    setPhase('listening');
    phaseRef.current = 'listening';

    const mimeType = pickSupportedAudioMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(micStreamRef.current, { mimeType })
        : new MediaRecorder(micStreamRef.current);
    } catch {
      setPhase('paused');
      setErrorMsg('Unable to start microphone recorder. Try selecting another Mic above.');
      return;
    }

    const chunks: BlobPart[] = [];
    const startedAt = performance.now();
    let speechDetected = false;
    let lastSpeechAt = 0;
    discardRecordingRef.current = false;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    recorder.onstop = () => {
      if (vadTimerRef.current !== null) {
        window.clearInterval(vadTimerRef.current);
        vadTimerRef.current = null;
      }
      setRecorderSpeaking(false);

      if (!activeRef.current || micMutedRef.current || discardRecordingRef.current) {
        return;
      }

      const blob = new Blob(chunks, { type: mimeType || recorder.mimeType || 'audio/webm' });
      if (blob.size < 1200 || !speechDetected) {
        if (activeRef.current && !micMutedRef.current && phaseRef.current === 'listening') {
          void startMicRecorderListening();
        }
        return;
      }

      void submitVoiceOrTextTurn({ audioBlob: blob });
    };

    mediaRecorderRef.current = recorder;
    recorder.start(250);

    const freqData = new Uint8Array(64);
    vadTimerRef.current = window.setInterval(() => {
      if (!activeRef.current || micMutedRef.current || phaseRef.current !== 'listening') {
        return;
      }
      const now = performance.now();
      const analyser = micAnalyserRef.current;

      if (analyser) {
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < freqData.length; i++) sum += freqData[i];
        const normalized = Math.min(1, sum / (freqData.length * 90));
        setMicLevel(normalized);

        if (normalized > 0.055) {
          speechDetected = true;
          lastSpeechAt = now;
          setRecorderSpeaking(true);
        } else if (speechDetected && now - lastSpeechAt >= 1350 && now - startedAt >= 650) {
          discardRecordingRef.current = false;
          recorder.stop();
          return;
        }
      }

      // Recycle silent buffer every 14 seconds so it stays responsive
      if (!speechDetected && now - startedAt > 14000) {
        discardRecordingRef.current = true;
        recorder.stop();
        window.setTimeout(() => {
          if (activeRef.current && !micMutedRef.current && phaseRef.current === 'listening') {
            void startMicRecorderListening();
          }
        }, 120);
      }
    }, 120);
  }, [ensureMicStream, stopRecognition, submitVoiceOrTextTurn]);

  const startListening = useCallback(() => {
    if (!activeRef.current || micMutedRef.current) {
      setPhase('muted');
      return;
    }

    const forceRecorder =
      captureEngineRef.current === 'mic_recorder' || Boolean(selectedMicIdRef.current);

    if (forceRecorder) {
      void startMicRecorderListening();
      return;
    }

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (!RecognitionCtor) {
      setCaptureEngine('mic_recorder');
      captureEngineRef.current = 'mic_recorder';
      void startMicRecorderListening();
      return;
    }

    stopRecognition();
    setPhase('listening');
    phaseRef.current = 'listening';

    const recognition = new RecognitionCtor();
    recognition.lang = getSpeechLocale(liveLanguageRef.current);
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finalBuffer = '';

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const segment = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalBuffer += `${segment} `;
        } else {
          interim += segment;
        }
      }
      setInterimText((finalBuffer + interim).trim());

      const cleanedFinal = finalBuffer.trim();
      if (cleanedFinal) {
        finalBuffer = '';
        stopRecognition();
        void submitVoiceOrTextTurn({ spokenText: cleanedFinal });
      }
    };

    recognition.onerror = (event) => {
      if (!activeRef.current || micMutedRef.current) return;

      // Crucial fix for WO Mic / embedded iframe: fall back to direct getUserMedia + MediaRecorder instead of failing!
      if (
        event.error === 'not-allowed' ||
        event.error === 'service-not-allowed' ||
        event.error === 'audio-capture' ||
        event.error === 'network'
      ) {
        stopRecognition();
        void (async () => {
          const ok = await ensureMicStream(true);
          if (!activeRef.current || micMutedRef.current) return;
          if (ok) {
            setErrorMsg('');
            setCaptureEngine('mic_recorder');
            captureEngineRef.current = 'mic_recorder';
            void startMicRecorderListening();
          } else {
            setMicMuted(true);
            micMutedRef.current = true;
            setPhase('muted');
          }
        })();
        return;
      }

      if (event.error === 'no-speech' || event.error === 'aborted') {
        return;
      }
    };

    recognition.onend = () => {
      if (!activeRef.current || micMutedRef.current) return;
      if (phaseRef.current === 'listening' && captureEngineRef.current === 'speech_api') {
        restartTimerRef.current = window.setTimeout(() => {
          if (
            activeRef.current &&
            !micMutedRef.current &&
            phaseRef.current === 'listening' &&
            captureEngineRef.current === 'speech_api'
          ) {
            startListening();
          }
        }, 180);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      restartTimerRef.current = window.setTimeout(() => {
        if (activeRef.current && !micMutedRef.current && phaseRef.current === 'listening') {
          startListening();
        }
      }, 350);
    }
  }, [ensureMicStream, startMicRecorderListening, stopRecognition, submitVoiceOrTextTurn]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // Monitor Mic Audio Level for sleek level indicator bar when listening
  useEffect(() => {
    if (phase !== 'listening' || micMuted) {
      setMicLevel(0);
      return;
    }
    const data = new Uint8Array(64);
    const id = window.setInterval(() => {
      const analyser = micAnalyserRef.current;
      if (!analyser) return;
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      setMicLevel(Math.min(1, sum / (data.length * 90)));
    }, 90);
    return () => window.clearInterval(id);
  }, [phase, micMuted]);

  // Initialize Mic Audio & Start Listening on Mount
  useEffect(() => {
    activeRef.current = true;
    let cancelled = false;

    async function initAudio() {
      const ok = await ensureMicStream(false);
      if (cancelled) return;

      if (!ok) {
        // Still try SpeechRecognition once if Web Speech handles mic independently, otherwise pause cleanly
        if (getSpeechRecognitionCtor()) {
          startListening();
        } else {
          setMicMuted(true);
          micMutedRef.current = true;
          setPhase('muted');
        }
        return;
      }

      startListening();
    }

    void initAudio();

    return () => {
      cancelled = true;
      activeRef.current = false;
      stopRecognition();
      stopPlayback();
      stopCameraStream();
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [ensureMicStream, startListening, stopCameraStream, stopPlayback, stopRecognition]);

  // Subtle 10% Opacity Animated Red-Yellow-Green-Blue Gradient Background Canvas
  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const blobs: Array<{ color: string; xPhase: number; yPhase: number; speed: number }> = [
      { color: 'rgba(239, 68, 68, 0.95)', xPhase: 0.0, yPhase: 0.4, speed: 0.00035 }, // Red
      { color: 'rgba(250, 204, 21, 0.95)', xPhase: 1.7, yPhase: 2.1, speed: 0.00028 }, // Yellow
      { color: 'rgba(34, 197, 94, 0.95)', xPhase: 3.3, yPhase: 4.0, speed: 0.00032 }, // Green
      { color: 'rgba(59, 130, 246, 0.95)', xPhase: 4.9, yPhase: 1.2, speed: 0.00038 }, // Blue
    ];

    const renderBg = (nowMs: number) => {
      const w = Math.max(320, Math.floor(canvas.clientWidth / 2));
      const h = Math.max(240, Math.floor(canvas.clientHeight / 2));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.clearRect(0, 0, w, h);

      const t = prefersReduced ? 0 : nowMs;
      const radius = Math.max(w, h) * 0.56;

      for (const blob of blobs) {
        const bx = w * (0.5 + 0.34 * Math.cos(t * blob.speed + blob.xPhase));
        const by = h * (0.5 + 0.32 * Math.sin(t * blob.speed * 1.15 + blob.yPhase));
        const grad = ctx.createRadialGradient(bx, by, 0, bx, by, radius);
        grad.addColorStop(0, blob.color);
        grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      rafId = window.requestAnimationFrame(renderBg);
    };

    rafId = window.requestAnimationFrame(renderBg);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  async function handleToggleMic() {
    if (micMuted) {
      setErrorMsg('');
      setMicMuted(false);
      micMutedRef.current = false;

      // Fresh user gesture: unlock AudioContext and re-acquire Mic / WO Mic stream immediately
      const ok = await ensureMicStream(true);
      if (!activeRef.current) return;

      if (!ok) {
        setMicMuted(true);
        micMutedRef.current = true;
        setPhase('muted');
        return;
      }

      if (phaseRef.current !== 'speaking' && phaseRef.current !== 'thinking') {
        startListening();
      }
    } else {
      setMicMuted(true);
      micMutedRef.current = true;
      stopRecognition();
      if (phaseRef.current === 'listening') {
        setPhase('muted');
        phaseRef.current = 'muted';
      }
    }
  }

  async function handleMicDeviceChange(newDeviceId: string) {
    setSelectedMicId(newDeviceId);
    selectedMicIdRef.current = newDeviceId;
    setErrorMsg('');

    // Specific device selection (such as WO Mic) uses direct getUserMedia recorder engine
    if (newDeviceId) {
      setCaptureEngine('mic_recorder');
      captureEngineRef.current = 'mic_recorder';
    } else if (getSpeechRecognitionCtor()) {
      setCaptureEngine('speech_api');
      captureEngineRef.current = 'speech_api';
    }

    if (!micMutedRef.current) {
      stopRecognition();
      const ok = await ensureMicStream(true);
      if (ok && phaseRef.current !== 'speaking' && phaseRef.current !== 'thinking') {
        startListening();
      }
    }
  }

  function handleSendRecordedNow() {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'recording') {
      discardRecordingRef.current = false;
      // Trigger data capture immediately
      rec.stop();
    }
  }

  function handleToggleSpeaker() {
    if (speakerMuted) {
      setSpeakerMuted(false);
      speakerMutedRef.current = false;
    } else {
      setSpeakerMuted(true);
      speakerMutedRef.current = true;
      stopPlayback();
      if (phaseRef.current === 'speaking') {
        if (!micMutedRef.current) {
          startListening();
        } else {
          setPhase('muted');
          phaseRef.current = 'muted';
        }
      }
    }
  }

  function handleToggleCamera() {
    if (cameraEnabled) {
      setCameraEnabled(false);
      cameraEnabledRef.current = false;
      stopCameraStream();
    } else {
      void startCameraStream(cameraFacing);
    }
  }

  function handleSwitchCamera() {
    const nextFacing: CameraFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    setCameraFacing(nextFacing);
    if (cameraEnabled) {
      void startCameraStream(nextFacing);
    }
  }

  function handleInterruptAndListen() {
    if (phaseRef.current === 'speaking') {
      stopPlayback();
      if (!micMutedRef.current) {
        startListening();
      } else {
        setPhase('muted');
      }
    }
  }

  function handleLanguageSwitch(newCode: string) {
    setLiveLanguage(newCode);
    liveLanguageRef.current = newCode;
    onLanguageChange(newCode);
    if (phaseRef.current === 'listening' && !micMutedRef.current) {
      startListening();
    }
  }

  function handleVoiceDropdownChange(value: string) {
    if (value === '__hd_male__') {
      setVoiceGender('male');
      voiceGenderRef.current = 'male';
      setVoiceEngine('hd');
      voiceEngineRef.current = 'hd';
      setSelectedVoiceURI('');
      selectedVoiceURIRef.current = '';
    } else if (value === '__hd_female__') {
      setVoiceGender('female');
      voiceGenderRef.current = 'female';
      setVoiceEngine('hd');
      voiceEngineRef.current = 'hd';
      setSelectedVoiceURI('');
      selectedVoiceURIRef.current = '';
    } else {
      setVoiceGender('male');
      voiceGenderRef.current = 'male';
      setVoiceEngine('browser');
      voiceEngineRef.current = 'browser';
      setSelectedVoiceURI(value);
      selectedVoiceURIRef.current = value;
    }
  }

  function handleEndCall() {
    activeRef.current = false;
    stopRecognition();
    stopPlayback();
    stopCameraStream();
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    onClose();
  }

  const currentLang = findLanguageByCode(liveLanguage);

  const voiceSelectValue = selectedVoiceURI
    ? selectedVoiceURI
    : voiceEngine === 'hd'
      ? voiceGender === 'male'
        ? '__hd_male__'
        : '__hd_female__'
      : maleVoiceOptions[0]?.voiceURI || '__hd_male__';

  const statusText =
    phase === 'listening'
      ? cameraEnabled
        ? `កំពុងស្តាប់ និងមើលកាមេរ៉ា (${currentLocale}) · Listening & Seeing`
        : recorderSpeaking
          ? `កំពុងចាប់សំឡេងនិយាយ (${currentLocale})...`
          : `កំពុងស្តាប់ (${currentLocale}) · Listening`
      : phase === 'thinking'
        ? 'PisethAi កំពុងគិត... · Thinking'
        : phase === 'speaking'
          ? 'PisethAi កំពុងនិយាយ... (ចុចលើអត្ថបទដើម្បីនិយាយកាត់)'
          : phase === 'muted'
            ? 'បានបិទមីក្រូហ្វូន · Microphone Muted'
            : 'ប្រើប្រអប់វាយអត្ថបទខាងក្រោម';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="PisethAi Live Voice and Vision Chat"
    >
      {/* 10% Opacity Animated Red-Yellow-Green-Blue Gradient Background */}
      <canvas
        ref={bgCanvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none opacity-10"
        aria-hidden="true"
      />

      {/* Top Bar Controls */}
      <header className="relative z-10 w-full border-b border-slate-800/80 px-5 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3 bg-slate-950/60 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <span className="font-display text-base sm:text-lg font-bold tracking-tight whitespace-nowrap">
            PisethAi Live
          </span>
          <span className="hidden lg:inline text-xs text-slate-400">
            · {user.fullName} · {currentLang.nativeName}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick km / en + all world languages selector */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => handleLanguageSwitch('km')}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors whitespace-nowrap ${
                liveLanguage === 'km'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              ខ្មែរ (km-KH)
            </button>
            <button
              type="button"
              onClick={() => handleLanguageSwitch('en')}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors whitespace-nowrap ${
                liveLanguage === 'en'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              English (en-US)
            </button>
          </div>

          <LanguageSelector value={liveLanguage} onChange={handleLanguageSwitch} compact />

          {/* Microphone Device Selector (supports WO Mic & external mics) */}
          {micDevices.length > 0 && (
            <select
              value={selectedMicId}
              onChange={(e) => {
                void handleMicDeviceChange(e.target.value);
              }}
              aria-label="Select Microphone Input Device"
              title="ជ្រើសរើស Mic (ដូចជា WO Mic Device)"
              className="max-w-[200px] px-2.5 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="">Mic: System Default</option>
              {micDevices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Microphone ${idx + 1}`}
                </option>
              ))}
            </select>
          )}

          {/* Male Voice Selector Dropdown */}
          <select
            value={voiceSelectValue}
            onChange={(e) => handleVoiceDropdownChange(e.target.value)}
            aria-label="Voice Selector Dropdown"
            title="ជ្រើសរើសសំឡេងប្រុស (Male Voice Selector)"
            className="max-w-[220px] px-2.5 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="__hd_male__">សំឡេងប្រុស HD (ខ្មែរ / Global)</option>
            {maleVoiceOptions.length > 0 && (
              <optgroup label="សំឡេងប្រុសក្នុងម៉ាស៊ីន (Browser Male)">
                {maleVoiceOptions.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </optgroup>
            )}
            <option value="__hd_female__">សំឡេងស្រី HD (Female)</option>
          </select>

          {/* Engine Mode Quick Switch */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setVoiceEngine('hd');
                setSelectedVoiceURI('');
              }}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors whitespace-nowrap ${
                voiceEngine === 'hd' && !selectedVoiceURI
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="HD Khmer & multilingual male voice with SpeechSynthesis fallback"
            >
              HD Voice
            </button>
            <button
              type="button"
              onClick={() => {
                setVoiceEngine('browser');
                setVoiceGender('male');
                if (!selectedVoiceURI && maleVoiceOptions[0]) {
                  setSelectedVoiceURI(maleVoiceOptions[0].voiceURI);
                }
              }}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors whitespace-nowrap ${
                voiceEngine === 'browser' || Boolean(selectedVoiceURI)
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Browser Web SpeechSynthesis Male Voice (pitch 0.92)"
            >
              Web TTS
            </button>
          </div>
        </div>
      </header>

      {/* Clean Center Workspace (No Round Orb, Optional Live Camera Preview + Transcript) */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-6 overflow-y-auto">
        {cameraEnabled && (
          <div className="relative w-full max-w-[420px] aspect-[4/3] rounded-2xl overflow-hidden border border-slate-700/80 bg-slate-900 shadow-2xl mb-6 shrink-0">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${
                cameraFacing === 'user' ? '-scale-x-100' : ''
              }`}
            />
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
              <span className="px-2.5 py-1 rounded-md bg-slate-950/75 border border-slate-700/80 text-[11px] font-medium text-white backdrop-blur-sm">
                Live Camera · {cameraFacing === 'environment' ? 'Back' : 'Front'}
              </span>
              <button
                type="button"
                onClick={handleSwitchCamera}
                className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-950/75 hover:bg-slate-900 border border-slate-700/80 text-[11px] font-medium text-white backdrop-blur-sm transition-colors"
                aria-label="Switch front or back camera"
              >
                <SwitchCamera className="w-3.5 h-3.5" />
                <span>Flip</span>
              </button>
            </div>
          </div>
        )}

        {/* Slim Live Voice Activity Indicator (Replaces Circular Orb) */}
        <div className="flex flex-col items-center gap-3 max-w-xl w-full text-center">
          <div className="flex items-end justify-center gap-1.5 h-8" aria-hidden="true">
            {[0.35, 0.7, 1.0, 0.7, 0.35].map((weight, i) => {
              const active = phase === 'listening' && !micMuted;
              const levelBoost = active ? Math.min(1, micLevel * 2.2) * weight : 0;
              const heightClass =
                phase === 'speaking'
                  ? 'h-6'
                  : phase === 'thinking'
                    ? 'h-4'
                    : levelBoost > 0.55
                      ? 'h-7'
                      : levelBoost > 0.25
                        ? 'h-5'
                        : levelBoost > 0.08
                          ? 'h-3'
                          : 'h-2';
              const barColor =
                i === 0
                  ? 'bg-red-500'
                  : i === 1
                    ? 'bg-yellow-400'
                    : i === 2
                      ? 'bg-emerald-500'
                      : i === 3
                        ? 'bg-blue-500'
                        : 'bg-sky-400';
              return (
                <span
                  key={i}
                  className={`w-1.5 rounded-full transition-all duration-150 ${heightClass} ${
                    phase === 'muted' ? 'bg-slate-700' : barColor
                  }`}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleInterruptAndListen}
            className="text-sm font-medium text-slate-200 hover:text-white transition-colors"
          >
            {statusText}
          </button>

          {/* Direct Recorder Manual Send Button when SpeechRecognition fallback is active */}
          {captureEngine === 'mic_recorder' && phase === 'listening' && !micMuted && (
            <button
              type="button"
              onClick={handleSendRecordedNow}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 transition-colors"
            >
              {recorderSpeaking
                ? 'ចុចផ្ញើសំឡេងឥឡូវ · Send Voice Now'
                : 'និយាយចូល Mic (WO Mic Active) · Send Now'}
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="mt-4 max-w-lg w-full p-3 rounded-lg border border-red-800/70 bg-red-950/60 text-red-200 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Live Transcripts */}
        <div
          onClick={handleInterruptAndListen}
          className="mt-6 w-full max-w-2xl space-y-3 text-center cursor-pointer"
        >
          {(interimText || lastUserText) && (
            <p className="text-sm text-slate-300 leading-relaxed">
              <span className="text-slate-500 mr-2">អ្នក:</span>
              <span>{interimText || lastUserText}</span>
            </p>
          )}
          {lastAiText && (
            <p className="text-base sm:text-lg font-medium text-white leading-relaxed">
              {lastAiText}
            </p>
          )}
        </div>
      </main>

      {/* Bottom Dock: Quick Input + Camera / Switch / Mic / Speaker / End */}
      <footer className="relative z-10 w-full border-t border-slate-800/80 px-5 sm:px-6 py-4 space-y-3.5 bg-slate-950/60 backdrop-blur-sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!manualText.trim() || phase === 'thinking') return;
            const toSend = manualText.trim();
            setManualText('');
            stopRecognition();
            stopPlayback();
            void submitVoiceOrTextTurn({ spokenText: toSend });
          }}
          className="max-w-lg mx-auto flex items-center gap-2"
        >
          <input
            type="text"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder={
              cameraEnabled
                ? `Ask about what the camera sees in ${currentLang.nativeName}...`
                : `Type a quick message in ${currentLang.nativeName}...`
            }
            className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-slate-800 bg-slate-900 text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={!manualText.trim() || phase === 'thinking'}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 transition-colors"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          {/* Live Camera On / Off */}
          <button
            type="button"
            onClick={handleToggleCamera}
            className={`inline-flex items-center gap-2 px-4 sm:px-5 py-3 rounded-full border text-xs font-semibold transition-colors whitespace-nowrap ${
              cameraEnabled
                ? 'border-emerald-500/70 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/60'
                : 'border-slate-700 bg-slate-900 text-white hover:bg-slate-800'
            }`}
            aria-label={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
          >
            {cameraEnabled ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
            <span>{cameraEnabled ? 'Camera On' : 'Camera Off'}</span>
          </button>

          {/* Switch Front / Back Camera */}
          <button
            type="button"
            onClick={handleSwitchCamera}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-full border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
            aria-label="Switch front and back camera"
            title="Switch Front / Back Camera"
          >
            <SwitchCamera className="w-4 h-4" />
            <span>{cameraFacing === 'environment' ? 'Back Cam' : 'Front Cam'}</span>
          </button>

          {/* Mute / Unmute Mic (Re-acquires WO Mic / Default Mic cleanly on click) */}
          <button
            type="button"
            onClick={() => {
              void handleToggleMic();
            }}
            className={`inline-flex items-center gap-2 px-4 sm:px-5 py-3 rounded-full border text-xs font-semibold transition-colors whitespace-nowrap ${
              micMuted
                ? 'border-amber-600/60 bg-amber-950/60 text-amber-200 hover:bg-amber-900/60'
                : 'border-slate-700 bg-slate-900 text-white hover:bg-slate-800'
            }`}
            aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
          >
            {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{micMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
          </button>

          {/* Speaker On / Off */}
          <button
            type="button"
            onClick={handleToggleSpeaker}
            className={`inline-flex items-center gap-2 px-4 sm:px-5 py-3 rounded-full border text-xs font-semibold transition-colors whitespace-nowrap ${
              speakerMuted
                ? 'border-slate-700 bg-slate-900/60 text-slate-400 hover:bg-slate-800'
                : 'border-slate-700 bg-slate-900 text-white hover:bg-slate-800'
            }`}
            aria-label={speakerMuted ? 'Turn speaker on' : 'Turn speaker off'}
          >
            {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{speakerMuted ? 'Speaker Off' : 'Speaker On'}</span>
          </button>

          {/* Red End Live Chat Button */}
          <button
            type="button"
            onClick={handleEndCall}
            className="inline-flex items-center gap-2 px-5 sm:px-6 py-3 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-lg transition-colors whitespace-nowrap"
            aria-label="End Live Chat"
          >
            <PhoneOff className="w-4 h-4" />
            <span>End Live Chat</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
