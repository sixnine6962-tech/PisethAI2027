import {
  AlertCircle,
  AudioLines,
  BookOpen,
  ExternalLink,
  FileText,
  ImagePlus,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { findLanguageByCode, getUiCopy } from '../data/languages';
import type { ChatMessage, ConversationSummary, UserProfile } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatWorkspaceProps {
  token: string;
  user: UserProfile;
  mode: 'chat' | 'research';
  languageCode: string;
  initialPrompt?: string;
  onClearInitialPrompt?: () => void;
  onOpenLiveChat?: () => void;
}

const STARTER_PROMPTS_STUDY = [
  'Explain calculus derivatives step by step with two practice problems.',
  'Create a 10-card active recall flashcard deck on World War II causes.',
  'Research the latest discoveries about exoplanet atmospheres with sources.',
  'Help me write an essay outline on renewable energy transitions.',
];

const STARTER_PROMPTS_CREATOR = [
  'Architect a full-stack TypeScript REST API with rate limiting and SQLite.',
  'Translate and culturally adapt a product launch announcement into Khmer and French.',
  'Research current 2026 web performance standards with cited sources.',
  'Write a 30-second commercial video script and visual shot list.',
];

export function ChatWorkspace({
  token,
  user,
  mode,
  languageCode,
  initialPrompt,
  onClearInitialPrompt,
  onOpenLiveChat,
}: ChatWorkspaceProps) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [deepReasoning, setDeepReasoning] = useState(false);
  const [attachment, setAttachment] = useState<{
    name: string;
    base64: string;
    mimeType: string;
    sizeBytes: number;
    previewUrl?: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const bottomRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const copy = getUiCopy(languageCode);
  const selectedLang = findLanguageByCode(languageCode);

  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  async function loadConversations() {
    try {
      const resp = await fetch('/api/workspace/conversations', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const data = await resp.json();
        setConversations(data.conversations || []);
      }
    } catch {
      // ignore initial fetch failure
    }
  }

  useEffect(() => {
    loadConversations();
  }, [token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  async function selectConversation(id: string) {
    setErrorMsg('');
    setActiveConversationId(id);
    try {
      const resp = await fetch(`/api/workspace/conversations/${id}/messages`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const data = await resp.json();
        setMessages(data.messages || []);
      }
    } catch {
      setErrorMsg('Failed to load conversation history.');
    }
  }

  async function deleteConversation(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    await fetch(`/api/workspace/conversations/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (activeConversationId === id) {
      setActiveConversationId(null);
      setMessages([]);
    }
    loadConversations();
  }

  function normalizeDocMime(file: File): string {
    if (file.type) return file.type;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.pdf')) return 'application/pdf';
    if (lower.endsWith('.md')) return 'text/markdown';
    if (lower.endsWith('.csv')) return 'text/csv';
    if (lower.endsWith('.json')) return 'application/json';
    return 'text/plain';
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>, kind: 'image' | 'document') {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 14 * 1024 * 1024) {
      setErrorMsg('File exceeds 14MB limit. Please choose a smaller image or document.');
      return;
    }

    const mimeType = normalizeDocMime(file);
    const isImage = mimeType.startsWith('image/');
    const isDoc =
      mimeType === 'application/pdf' ||
      mimeType === 'text/plain' ||
      mimeType === 'text/markdown' ||
      mimeType === 'text/csv' ||
      mimeType === 'application/json';

    if (kind === 'image' && !isImage) {
      setErrorMsg('Please select an image file (JPG, PNG, or WebP).');
      return;
    }
    if (!isImage && !isDoc) {
      setErrorMsg('Unsupported file type. Please attach JPG, PNG, WebP, PDF, or TXT.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      setAttachment({
        name: file.name,
        base64,
        mimeType,
        sizeBytes: file.size,
        previewUrl: isImage ? dataUrl : undefined,
      });
      setErrorMsg('');
    };
    reader.readAsDataURL(file);
  }

  function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  async function sendMessage(overrideText?: string) {
    const currentAttachment = attachment;
    const rawTyped = (overrideText ?? input).trim();
    const defaultAttachmentPrompt = currentAttachment
      ? currentAttachment.mimeType === 'application/pdf'
        ? 'Please read, summarize, and explain the key points of this attached PDF document.'
        : currentAttachment.mimeType.startsWith('image/')
          ? 'Please analyze this image carefully and explain or answer any visible text/questions.'
          : 'Please read and summarize this attached text file.'
      : '';
    const textToSend = rawTyped || defaultAttachmentPrompt;
    if (!textToSend || loading) return;

    setErrorMsg('');
    setInput('');

    const optimisticUser: ChatMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: textToSend,
      attachmentName: currentAttachment?.name,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    setAttachment(null);
    setLoading(true);

    const streamMsgId = `stream-${Date.now()}`;
    let hasInsertedStreamMsg = false;

    try {
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          conversationId: activeConversationId || undefined,
          message: textToSend,
          mode,
          language: languageCode,
          deepReasoning: user.age >= 20 ? deepReasoning : false,
          stream: true,
          attachmentName: currentAttachment?.name,
          fileAttachment: currentAttachment
            ? {
                base64: currentAttachment.base64,
                mimeType: currentAttachment.mimeType,
                name: currentAttachment.name,
              }
            : undefined,
        }),
      });

      if (!resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error || 'Failed to generate AI response.');
        return;
      }

      if (!resp.body) {
        const data = await resp.json();
        if (!activeConversationId && data.conversationId) {
          setActiveConversationId(data.conversationId);
          loadConversations();
        }
        setMessages((prev) => [...prev, data.message]);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const rawEvent of events) {
          const lines = rawEvent.split('\n');
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const jsonStr = line.slice(6).trim();
            if (!jsonStr) continue;

            let evt: {
              type?: string;
              conversationId?: string;
              text?: string;
              message?: ChatMessage;
              error?: string;
            };
            try {
              evt = JSON.parse(jsonStr);
            } catch {
              continue;
            }

            if (evt.type === 'meta' && evt.conversationId && !activeConversationId) {
              setActiveConversationId(evt.conversationId);
              loadConversations();
            } else if (evt.type === 'delta' && evt.text) {
              const delta = evt.text;
              if (!hasInsertedStreamMsg) {
                hasInsertedStreamMsg = true;
                setLoading(false);
                setMessages((prev) => [
                  ...prev,
                  {
                    id: streamMsgId,
                    role: 'model',
                    content: delta,
                    createdAt: new Date().toISOString(),
                  },
                ]);
              } else {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === streamMsgId ? { ...m, content: m.content + delta } : m
                  )
                );
              }
            } else if (evt.type === 'done' && evt.message) {
              const savedMsg = evt.message;
              if (hasInsertedStreamMsg) {
                setMessages((prev) =>
                  prev.map((m) => (m.id === streamMsgId ? savedMsg : m))
                );
              } else {
                setMessages((prev) => [...prev, savedMsg]);
              }
            } else if (evt.type === 'error') {
              setErrorMsg(evt.error || 'Failed to generate AI response.');
            }
          }
        }
      }
    } catch {
      setErrorMsg('Network error reaching PisethAi server.');
    } finally {
      setLoading(false);
    }
  }

  const starters = user.age < 20 ? STARTER_PROMPTS_STUDY : STARTER_PROMPTS_CREATOR;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-11.5rem)] min-h-[560px] animate-fade-up">
      {/* Left History Sidebar */}
      <aside className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Recent Threads
          </span>
          <button
            type="button"
            onClick={() => {
              setActiveConversationId(null);
              setMessages([]);
              setErrorMsg('');
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{copy.newChat}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-slate-400">
              No saved threads yet. Start asking in {selectedLang.nativeName}.
            </div>
          ) : (
            conversations.map((c) => {
              const active = c.id === activeConversationId;
              return (
                <div
                  key={c.id}
                  onClick={() => selectConversation(c.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') selectConversation(c.id);
                  }}
                  className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs cursor-pointer transition-colors ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {c.mode === 'research' ? (
                      <Search className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    ) : (
                      <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    )}
                    <span className="truncate">{c.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => deleteConversation(c.id, e)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-500 transition-opacity"
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="p-3.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          {user.age < 20 ? (
            <div className="flex items-start gap-2">
              <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span>
                Study & Learning Mode active for age {user.age}. Ask questions and research topics.
              </span>
            </div>
          ) : (
            <span>
              Full Creator Access · {selectedLang.nativeName} ({selectedLang.code})
            </span>
          )}
        </div>
      </aside>

      {/* Main Conversation Canvas */}
      <section className="lg:col-span-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-white text-sm">
              {mode === 'research' ? copy.research : copy.chat}
            </span>
            <span aria-hidden="true">·</span>
            <span>{selectedLang.nativeName}</span>
            {mode === 'research' && (
              <>
                <span aria-hidden="true">·</span>
                <span>Live Web Grounding</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {user.age >= 20 && mode === 'chat' && (
              <button
                type="button"
                onClick={() => setDeepReasoning((prev) => !prev)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  deepReasoning
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {deepReasoning ? 'Deep Reasoning: On' : 'Deep Reasoning: Off'}
              </button>
            )}
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-5 py-6 space-y-6">
          {messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-8 space-y-6 animate-fade-up">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white text-balance">
                  {mode === 'research'
                    ? 'Research & Learning with Live Citations'
                    : `Welcome, ${user.fullName}`}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  {user.age < 20
                    ? `Your account (age ${user.age}) is tuned for learning, STEM problem-solving, and academic research across all world languages.`
                    : `Ask anything, write and debug code, analyze images, or research live topics in ${selectedLang.nativeName} or any language worldwide.`}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {starters.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="p-4 text-left rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-600/50 dark:hover:border-blue-500/50 bg-slate-50/60 dark:bg-slate-950/40 text-xs text-slate-700 dark:text-slate-300 leading-relaxed card-interactive"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col animate-fade-up ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-3xl rounded-xl px-4 py-3.5 ${
                    msg.role === 'user'
                      ? 'bg-slate-900 dark:bg-blue-600 text-white'
                      : 'border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 w-full'
                  }`}
                >
                  {msg.attachmentName && (
                    <div className="text-[11px] opacity-80 mb-1.5 font-mono">
                      Attached: {msg.attachmentName}
                    </div>
                  )}
                  {msg.role === 'user' ? (
                    <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                  ) : (
                    <>
                      <MarkdownRenderer content={msg.content} />
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                          <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                            Sources
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                            {msg.sources.map((src, i) => (
                              <a
                                key={`${src.uri}-${i}`}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
                              >
                                <span className="truncate max-w-[240px]">{src.title}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-2.5 animate-pulse">
              <div className="h-3.5 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
        >
          {attachment && (
            <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                {attachment.previewUrl ? (
                  <img
                    src={attachment.previewUrl}
                    alt="Attachment preview"
                    className="w-10 h-10 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-900 dark:text-white">
                    {attachment.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {attachment.mimeType === 'application/pdf'
                      ? 'PDF'
                      : attachment.mimeType.startsWith('image/')
                        ? 'Image'
                        : 'Document'}{' '}
                    · {formatBytes(attachment.sizeBytes)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors shrink-0"
                aria-label="Remove attachment"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={docInputRef}
              type="file"
              accept=".pdf,.txt,.md,.csv,.json,application/pdf,text/plain,image/*"
              onChange={(e) => handleFileChange(e, 'document')}
              className="hidden"
            />
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleFileChange(e, 'image')}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => docInputRef.current?.click()}
              className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0"
              title="Attach PDF, TXT, or File"
              aria-label="Attach PDF or document"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0"
              title="Upload image (JPG, PNG, WebP)"
              aria-label="Upload image"
            >
              <ImagePlus className="w-4 h-4" />
            </button>

            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={
                mode === 'research' ? copy.researchPlaceholder : copy.askPlaceholder
              }
              className="flex-1 resize-none px-4 py-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600 max-h-36"
            />

            <button
              type="submit"
              disabled={loading || (!input.trim() && !attachment)}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{copy.send}</span>
            </button>

            {/* Mobile-only prominent Gemini Live waveform button beside composer (hidden on Desktop >= 768px) */}
            {onOpenLiveChat && (
              <button
                type="button"
                onClick={onOpenLiveChat}
                className="md:hidden inline-flex items-center justify-center p-3 rounded-full bg-gradient-to-tr from-red-500 via-emerald-500 to-blue-600 animate-gradient-flow text-white shadow-md hover:opacity-95 active:scale-95 transition-all shrink-0"
                aria-label={copy.liveChat}
                title={copy.liveChat}
              >
                <AudioLines className="w-5 h-5" />
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
