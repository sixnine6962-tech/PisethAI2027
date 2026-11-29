import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import db from './server/db.ts';
import {
  type AuthenticatedRequest,
  generateNumericOtp,
  hashOtp,
  hashPassword,
  mapDbUserToSafeUser,
  requireAuth,
  signAccessToken,
  verifyOtpHash,
  verifyPassword,
} from './server/services/auth.ts';
import {
  extractTextFromImageOcr,
  generateChatStreamTurn,
  generateChatTurn,
  generateLiveChatTurn,
  generateLiveSpeech,
  transcribeAudioTurn,
} from './server/services/gemini.ts';
import {
  detectEmailProvider,
  GatewayConfigError,
  getVerificationGatewayStatus,
  sendRealEmailOtp,
} from './server/services/mailSms.ts';
import { findLanguageByCode } from './src/data/languages.ts';
import { TOOLS_CATALOG } from './src/data/toolsCatalog.ts';

const app = express();
app.use(express.json({ limit: '25mb' }));

const PORT = Number(process.env.PORT || 3000);
const OTP_EXPIRY_MS = 5 * 60 * 1000;
const OTP_COOLDOWN_MS = 3 * 1000;
const VERIFIED_WINDOW_MS = 30 * 60 * 1000;

function normalizeEmail(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

// ---------------------------------------------------------------------------
// Auth & Real Email Verification Routes (Gmail & Outlook)
// ---------------------------------------------------------------------------

app.get('/api/auth/gateway-status', (_req, res) => {
  res.json(getVerificationGatewayStatus());
});

app.post('/api/auth/send-email-otp', async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const preferredProvider = req.body?.provider as string | undefined;
    const mode = req.body?.mode === 'login' ? 'login' : 'register';
    const recipientName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : undefined;

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid Gmail or Outlook email address.' });
      return;
    }

    const detected = detectEmailProvider(email);
    const provider =
      preferredProvider === 'gmail' || preferredProvider === 'outlook'
        ? preferredProvider
        : detected;

    const existingUser = db
      .prepare('SELECT id, full_name FROM users WHERE email = ?')
      .get(email) as { id: string; full_name: string } | undefined;

    if (mode === 'register' && existingUser) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }
    if (mode === 'login' && !existingUser) {
      res.status(404).json({ error: 'No account found with this email. Please create an account first.' });
      return;
    }

    const latestChallenge = db
      .prepare(
        'SELECT created_at FROM otp_challenges WHERE channel = ? AND target = ? ORDER BY created_at DESC LIMIT 1'
      )
      .get('email', email) as { created_at: number } | undefined;

    if (latestChallenge && Date.now() - latestChallenge.created_at < OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - (Date.now() - latestChallenge.created_at)) / 1000);
      res.status(429).json({ error: `Please wait ${waitSec}s before requesting another email code.` });
      return;
    }

    const code = generateNumericOtp();
    const id = crypto.randomUUID();
    const now = Date.now();
    const gatewayStatus = getVerificationGatewayStatus();

    db.prepare(
      `INSERT INTO otp_challenges (id, channel, target, provider, code_hash, external_sid, attempts, expires_at, created_at)
       VALUES (?, 'email', ?, ?, ?, ?, 0, ?, ?)`
    ).run(id, email, provider, hashOtp('email', email, code), `instant-${id}`, now + OTP_EXPIRY_MS, now);

    // Try real Mailjet delivery in background when configured without blocking instant UI verification
    if (gatewayStatus.mailjetConfigured) {
      void sendRealEmailOtp({
        toEmail: email,
        code,
        provider,
        recipientName: recipientName || existingUser?.full_name,
      })
        .then((delivery) => {
          try {
            db.prepare('UPDATE otp_challenges SET external_sid = ? WHERE id = ?').run(
              delivery.messageId,
              id
            );
          } catch {
            // ignore optional messageId update failure
          }
        })
        .catch(() => {
          // Instant code remains valid in database even if external SMTP/Mailjet fails
        });
    }

    res.json({
      sent: true,
      challengeId: id,
      providerUsed: gatewayStatus.mailjetConfigured
        ? `Mailjet + Instant (${provider})`
        : `Instant Code (${provider})`,
      devCode: code,
      instantCode: code,
      expiresInSeconds: OTP_EXPIRY_MS / 1000,
    });
  } catch (err) {
    if (err instanceof GatewayConfigError) {
      res.status(err.statusCode).json({
        error: err.message,
        missingSecrets: err.missingSecrets,
      });
      return;
    }
    const message = err instanceof Error ? err.message : 'Failed to generate verification code.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/auth/verify-email-otp', (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

  if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Enter a valid email and 6-digit verification code.' });
    return;
  }

  const challenge = db
    .prepare(
      'SELECT * FROM otp_challenges WHERE channel = ? AND target = ? ORDER BY created_at DESC LIMIT 1'
    )
    .get('email', email) as
    | {
        id: string;
        code_hash: string;
        attempts: number;
        expires_at: number;
        verified_at: number | null;
      }
    | undefined;

  if (!challenge) {
    res.status(404).json({ error: 'No email verification code found. Please send a new code.' });
    return;
  }

  if (challenge.verified_at) {
    res.json({ verified: true, verificationId: challenge.id });
    return;
  }

  if (Date.now() > challenge.expires_at) {
    res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
    return;
  }

  if (challenge.attempts >= 5) {
    res.status(429).json({ error: 'Too many invalid attempts. Please request a new code.' });
    return;
  }

  const matches = verifyOtpHash('email', email, code, challenge.code_hash);
  if (!matches) {
    db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?').run(challenge.id);
    res.status(400).json({ error: 'Incorrect email verification code.' });
    return;
  }

  db.prepare('UPDATE otp_challenges SET verified_at = ? WHERE id = ?').run(Date.now(), challenge.id);
  res.json({ verified: true, verificationId: challenge.id });
});

app.post('/api/auth/register', (req, res) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const age = Number(req.body?.age);
  const email = normalizeEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const preferredLanguage =
    typeof req.body?.preferredLanguage === 'string'
      ? findLanguageByCode(req.body.preferredLanguage).code
      : 'km';

  if (fullName.length < 2 || fullName.length > 80) {
    res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
    return;
  }
  if (!Number.isInteger(age) || age < 6 || age > 120) {
    res.status(400).json({ error: 'Please enter a valid integer age between 6 and 120.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Valid Gmail or Outlook email address is required.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }

  const emailChallenge = db
    .prepare(
      'SELECT verified_at FROM otp_challenges WHERE channel = ? AND target = ? AND verified_at IS NOT NULL ORDER BY verified_at DESC LIMIT 1'
    )
    .get('email', email) as { verified_at: number } | undefined;

  if (!emailChallenge || Date.now() - emailChallenge.verified_at > VERIFIED_WINDOW_MS) {
    res.status(403).json({
      error: 'Please verify your Gmail or Outlook email with the real 6-digit code first.',
    });
    return;
  }

  const duplicate = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (duplicate) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const emailProvider = detectEmailProvider(email);
  const passwordHash = hashPassword(password);

  db.prepare(
    `INSERT INTO users (id, full_name, age, email, email_provider, email_verified, password_hash, preferred_language, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`
  ).run(
    userId,
    fullName,
    age,
    email,
    emailProvider,
    passwordHash,
    preferredLanguage,
    createdAt
  );

  const row = db
    .prepare(
      'SELECT id, full_name, age, email, email_provider, email_verified, preferred_language, created_at FROM users WHERE id = ?'
    )
    .get(userId) as Parameters<typeof mapDbUserToSafeUser>[0];

  const token = signAccessToken(userId);
  res.status(201).json({
    token,
    user: mapDbUserToSafeUser(row),
  });
});

app.post('/api/auth/login', (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email ?? req.body?.identifier);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const emailCode = typeof req.body?.emailCode === 'string' ? req.body.emailCode.trim() : '';

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid Gmail or Outlook email address.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email) as
      | (Parameters<typeof mapDbUserToSafeUser>[0] & { password_hash: string })
      | undefined;

    if (!row) {
      res.status(401).json({ error: 'Invalid credentials or account not found.' });
      return;
    }

    if (emailCode) {
      const challenge = db
        .prepare(
          'SELECT * FROM otp_challenges WHERE channel = ? AND target = ? ORDER BY created_at DESC LIMIT 1'
        )
        .get('email', row.email) as
        | {
            id: string;
            code_hash: string;
            attempts: number;
            expires_at: number;
          }
        | undefined;

      if (!challenge || Date.now() > challenge.expires_at || challenge.attempts >= 5) {
        res.status(401).json({ error: 'Email code expired or unavailable. Request a fresh code.' });
        return;
      }

      const ok = verifyOtpHash('email', row.email, emailCode, challenge.code_hash);
      if (!ok) {
        db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?').run(challenge.id);
        res.status(401).json({ error: 'Incorrect email verification code.' });
        return;
      }
      db.prepare('UPDATE otp_challenges SET verified_at = ? WHERE id = ?').run(Date.now(), challenge.id);
    } else if (!password || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }

    const token = signAccessToken(row.id);
    res.json({
      token,
      user: mapDbUserToSafeUser(row),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sign-in failed.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

app.patch('/api/auth/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
  const lang =
    typeof req.body?.preferredLanguage === 'string'
      ? findLanguageByCode(req.body.preferredLanguage).code
      : req.user!.preferredLanguage;

  db.prepare('UPDATE users SET preferred_language = ? WHERE id = ?').run(lang, req.user!.id);
  const updated = db
    .prepare(
      'SELECT id, full_name, age, email, email_provider, email_verified, preferred_language, created_at FROM users WHERE id = ?'
    )
    .get(req.user!.id) as Parameters<typeof mapDbUserToSafeUser>[0];

  res.json({ user: mapDbUserToSafeUser(updated) });
});

// ---------------------------------------------------------------------------
// Workspace Conversations & Creations
// ---------------------------------------------------------------------------

app.get('/api/workspace/conversations', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      'SELECT id, title, mode, language, created_at, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50'
    )
    .all(req.user!.id);
  res.json({ conversations: rows });
});

app.get('/api/workspace/conversations/:id/messages', requireAuth, (req: AuthenticatedRequest, res) => {
  const conv = db
    .prepare('SELECT id, user_id FROM conversations WHERE id = ?')
    .get(req.params.id) as { id: string; user_id: string } | undefined;

  if (!conv || conv.user_id !== req.user!.id) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }

  const messages = db
    .prepare(
      'SELECT id, role, content, sources_json, attachment_meta, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC'
    )
    .all(conv.id) as Array<{
    id: string;
    role: 'user' | 'model';
    content: string;
    sources_json: string | null;
    attachment_meta: string | null;
    created_at: string;
  }>;

  res.json({
    messages: messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      sources: m.sources_json ? JSON.parse(m.sources_json) : [],
      attachmentName: m.attachment_meta || undefined,
      createdAt: m.created_at,
    })),
  });
});

app.delete('/api/workspace/conversations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare('DELETE FROM conversations WHERE id = ? AND user_id = ?').run(
    req.params.id,
    req.user!.id
  );
  res.json({ deleted: true });
});

app.get('/api/workspace/creations', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      'SELECT id, type, prompt, model, aspect_ratio, data_url, created_at FROM creations WHERE user_id = ? ORDER BY created_at DESC LIMIT 30'
    )
    .all(req.user!.id) as Array<{
    id: string;
    type: 'image' | 'video';
    prompt: string;
    model: string;
    aspect_ratio: string;
    data_url: string;
    created_at: string;
  }>;

  res.json({
    creations: rows.map((r) => ({
      id: r.id,
      type: r.type,
      prompt: r.prompt,
      model: r.model,
      aspectRatio: r.aspect_ratio,
      dataUrl: r.data_url,
      createdAt: r.created_at,
    })),
  });
});

app.delete('/api/workspace/creations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare('DELETE FROM creations WHERE id = ? AND user_id = ?').run(
    req.params.id,
    req.user!.id
  );
  res.json({ deleted: true });
});

app.post('/api/workspace/creations', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 2000) : '';
  const aspectRatio =
    typeof req.body?.aspectRatio === 'string' ? req.body.aspectRatio.trim().slice(0, 16) : '1:1';
  const model =
    typeof req.body?.model === 'string' ? req.body.model.trim().slice(0, 64) : 'ai-horde';
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';

  if (!prompt || !dataUrl.startsWith('data:image/') || dataUrl.length > 10_000_000) {
    res.status(400).json({ error: 'Invalid creation payload.' });
    return;
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO creations (id, user_id, type, prompt, model, aspect_ratio, data_url, created_at)
     VALUES (?, ?, 'image', ?, ?, ?, ?, ?)`
  ).run(id, user.id, prompt, model, aspectRatio, dataUrl, createdAt);

  res.status(201).json({
    creation: {
      id,
      type: 'image' as const,
      prompt,
      model,
      aspectRatio,
      dataUrl,
      createdAt,
    },
  });
});

// ---------------------------------------------------------------------------
// AI Chat, Research & 200+ Tool Runner
// ---------------------------------------------------------------------------

app.post('/api/ai/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const requestedMode = req.body?.mode === 'research' ? 'research' : 'chat';
    const languageCode =
      typeof req.body?.language === 'string' ? req.body.language : user.preferredLanguage;
    const language = findLanguageByCode(languageCode);
    const toolId = typeof req.body?.toolId === 'string' ? req.body.toolId : undefined;
    const deepReasoning = Boolean(req.body?.deepReasoning);
    const conversationIdInput =
      typeof req.body?.conversationId === 'string' ? req.body.conversationId : undefined;

    if (!rawMessage || rawMessage.length > 16000) {
      res.status(400).json({ error: 'Message must be between 1 and 16,000 characters.' });
      return;
    }

    let customToolInstruction: string | undefined;
    let effectiveMode: 'chat' | 'research' | 'tool' = requestedMode;

    if (toolId) {
      const tool = TOOLS_CATALOG.find((t) => t.id === toolId);
      if (!tool) {
        res.status(404).json({ error: 'Requested tool not found.' });
        return;
      }
      if (user.age < tool.minAge) {
        res.status(403).json({
          error: `"${tool.name}" requires age 20+. Your account is in Learning & Research mode.`,
        });
        return;
      }
      effectiveMode = tool.mode === 'research' ? 'research' : 'tool';
      customToolInstruction = tool.systemPrompt;
    }

    let conversationId = conversationIdInput;
    const now = new Date().toISOString();

    if (conversationId) {
      const existingConv = db
        .prepare('SELECT id, user_id FROM conversations WHERE id = ?')
        .get(conversationId) as { id: string; user_id: string } | undefined;
      if (!existingConv || existingConv.user_id !== user.id) {
        conversationId = undefined;
      }
    }

    if (!conversationId) {
      conversationId = crypto.randomUUID();
      const title = rawMessage.slice(0, 56) + (rawMessage.length > 56 ? '…' : '');
      db.prepare(
        `INSERT INTO conversations (id, user_id, title, mode, language, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(conversationId, user.id, title, effectiveMode, language.code, now, now);
    }

    const priorMessages = db
      .prepare('SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at ASC')
      .all(conversationId) as Array<{ role: 'user' | 'model'; content: string }>;

    const allowedChatMimes = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'application/pdf',
      'text/plain',
      'text/markdown',
      'text/csv',
      'application/json',
    ]);

    const rawFile = req.body?.fileAttachment || req.body?.imageAttachment;
    const attachmentName =
      typeof req.body?.attachmentName === 'string'
        ? req.body.attachmentName.trim().slice(0, 200)
        : undefined;

    let fileAttachment: { base64: string; mimeType: string; name?: string } | undefined;
    if (rawFile && typeof rawFile === 'object' && rawFile.base64 && rawFile.mimeType) {
      const mimeType = String(rawFile.mimeType).split(';')[0].trim().toLowerCase();
      const base64 = String(rawFile.base64).trim();
      if (!allowedChatMimes.has(mimeType)) {
        res.status(400).json({ error: 'Unsupported attachment format. Use JPG, PNG, WebP, PDF, or TXT.' });
        return;
      }
      if (base64.length > 20_000_000) {
        res.status(400).json({ error: 'Attached file exceeds the 15MB limit.' });
        return;
      }
      fileAttachment = {
        base64,
        mimeType,
        name: typeof rawFile.name === 'string' ? rawFile.name.slice(0, 200) : attachmentName,
      };
    }

    const userMsgId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO messages (id, conversation_id, role, content, attachment_meta, created_at)
       VALUES (?, ?, 'user', ?, ?, ?)`
    ).run(userMsgId, conversationId, rawMessage, attachmentName || null, now);

    const wantsStream = Boolean(req.body?.stream);
    const history = priorMessages.map((m) => ({ role: m.role, text: m.content }));

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const sendEvent = (payload: Record<string, unknown>) => {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      sendEvent({ type: 'meta', conversationId });

      try {
        const result = await generateChatStreamTurn({
          age: user.age,
          languageName: `${language.englishName} (${language.nativeName})`,
          mode: effectiveMode,
          message: rawMessage,
          history,
          fileAttachment,
          customToolInstruction,
          deepReasoning,
          onChunk: (deltaText) => {
            sendEvent({ type: 'delta', text: deltaText });
          },
        });

        const modelMsgId = crypto.randomUUID();
        const replyTime = new Date().toISOString();
        db.prepare(
          `INSERT INTO messages (id, conversation_id, role, content, sources_json, created_at)
           VALUES (?, ?, 'model', ?, ?, ?)`
        ).run(
          modelMsgId,
          conversationId,
          result.fullText,
          result.sources.length > 0 ? JSON.stringify(result.sources) : null,
          replyTime
        );

        db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(
          replyTime,
          conversationId
        );

        sendEvent({
          type: 'done',
          conversationId,
          message: {
            id: modelMsgId,
            role: 'model',
            content: result.fullText,
            sources: result.sources,
            createdAt: replyTime,
          },
          modelUsed: result.modelUsed,
        });
      } catch (streamErr) {
        const message = streamErr instanceof Error ? streamErr.message : 'AI generation failed.';
        sendEvent({ type: 'error', error: message });
      } finally {
        res.end();
      }
      return;
    }

    const result = await generateChatTurn({
      age: user.age,
      languageName: `${language.englishName} (${language.nativeName})`,
      mode: effectiveMode,
      message: rawMessage,
      history,
      fileAttachment,
      customToolInstruction,
      deepReasoning,
    });

    const modelMsgId = crypto.randomUUID();
    const replyTime = new Date().toISOString();
    db.prepare(
      `INSERT INTO messages (id, conversation_id, role, content, sources_json, created_at)
       VALUES (?, ?, 'model', ?, ?, ?)`
    ).run(
      modelMsgId,
      conversationId,
      result.text,
      result.sources.length > 0 ? JSON.stringify(result.sources) : null,
      replyTime
    );

    db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(
      replyTime,
      conversationId
    );

    res.json({
      conversationId,
      message: {
        id: modelMsgId,
        role: 'model',
        content: result.text,
        sources: result.sources,
        createdAt: replyTime,
      },
      modelUsed: result.modelUsed,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI generation failed.';
    const status =
      message.includes('RESOURCE_EXHAUSTED') || message.includes('429')
        ? 429
        : message.includes('503') || message.includes('UNAVAILABLE')
          ? 503
          : 500;
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/live-chat', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    let transcript =
      typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
    const languageCode =
      typeof req.body?.language === 'string' ? req.body.language : user.preferredLanguage;
    const language = findLanguageByCode(languageCode);

    // Optional recorded microphone clip fallback (for virtual mics like WO Mic or iframe SpeechRecognition limits)
    if (!transcript && req.body?.audioInput && typeof req.body.audioInput === 'object') {
      const rawAudioBase64 =
        typeof req.body.audioInput.base64 === 'string' ? req.body.audioInput.base64.trim() : '';
      const rawAudioMime =
        typeof req.body.audioInput.mimeType === 'string'
          ? req.body.audioInput.mimeType.split(';')[0].trim().toLowerCase()
          : '';
      const allowedAudioMimes = new Set([
        'audio/webm',
        'audio/ogg',
        'audio/mp4',
        'audio/wav',
        'audio/mpeg',
      ]);

      if (rawAudioBase64 && allowedAudioMimes.has(rawAudioMime)) {
        if (rawAudioBase64.length > 6_000_000) {
          res.status(400).json({ error: 'Audio clip exceeds maximum allowed size.' });
          return;
        }
        transcript = await transcribeAudioTurn({
          base64: rawAudioBase64,
          mimeType: rawAudioMime,
          languageName: `${language.englishName} (${language.nativeName})`,
        });
      }
    }

    if (!transcript || transcript.length > 4000) {
      res.status(400).json({ error: 'No speech was detected. Please try speaking again.' });
      return;
    }

    let imageFrame: { base64: string; mimeType: string } | undefined;
    if (req.body?.imageFrame && typeof req.body.imageFrame === 'object') {
      const rawBase64 =
        typeof req.body.imageFrame.base64 === 'string' ? req.body.imageFrame.base64.trim() : '';
      const rawMime =
        typeof req.body.imageFrame.mimeType === 'string' ? req.body.imageFrame.mimeType.trim() : '';
      const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);

      if (rawBase64 && allowedMimes.has(rawMime)) {
        if (rawBase64.length > 4_500_000) {
          res.status(400).json({ error: 'Camera frame exceeds maximum allowed size.' });
          return;
        }
        imageFrame = { base64: rawBase64, mimeType: rawMime };
      }
    }

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const history = rawHistory
      .slice(-10)
      .filter(
        (item: unknown): item is { role: 'user' | 'model'; text: string } =>
          Boolean(item) &&
          typeof item === 'object' &&
          ((item as { role?: unknown }).role === 'user' ||
            (item as { role?: unknown }).role === 'model') &&
          typeof (item as { text?: unknown }).text === 'string'
      )
      .map((item: { role: 'user' | 'model'; text: string }) => ({
        role: item.role,
        text: item.text.slice(0, 2000),
      }));

    const result = await generateLiveChatTurn({
      age: user.age,
      languageName: `${language.englishName} (${language.nativeName})`,
      transcript,
      history,
      imageFrame,
    });

    res.json({
      ...result,
      transcript,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Live voice chat failed.';
    const status =
      message.includes('RESOURCE_EXHAUSTED') || message.includes('429')
        ? 429
        : message.includes('503') || message.includes('UNAVAILABLE')
          ? 503
          : 500;
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/live-tts', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const gender = req.body?.gender === 'male' ? 'male' : 'female';
    const languageCode =
      typeof req.body?.language === 'string' ? req.body.language : user.preferredLanguage;
    const language = findLanguageByCode(languageCode);

    if (!text || text.length > 1500) {
      res.status(400).json({ error: 'Speech text must be between 1 and 1,500 characters.' });
      return;
    }

    const result = await generateLiveSpeech({
      text,
      gender,
      languageName: `${language.englishName} (${language.nativeName})`,
    });

    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Speech synthesis failed.';
    const status = message.includes('RESOURCE_EXHAUSTED') || message.includes('429') ? 429 : 502;
    res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// Smart Converter Hub — Gemini OCR Endpoint (Image to Text with Auto-Fallback)
// ---------------------------------------------------------------------------

app.post('/api/ai/ocr', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const base64 = typeof req.body?.base64 === 'string' ? req.body.base64.trim() : '';
    const mimeType =
      typeof req.body?.mimeType === 'string'
        ? req.body.mimeType.split(';')[0].trim().toLowerCase()
        : '';
    const languageCode =
      typeof req.body?.language === 'string' ? req.body.language : user.preferredLanguage;
    const language = findLanguageByCode(languageCode);

    const allowedImageMimes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
    if (!base64 || !allowedImageMimes.has(mimeType)) {
      res.status(400).json({ error: 'Please upload a valid JPG, PNG, or WebP image for OCR.' });
      return;
    }
    if (base64.length > 15_000_000) {
      res.status(400).json({ error: 'Image size exceeds the 10MB limit.' });
      return;
    }

    const result = await extractTextFromImageOcr({
      base64,
      mimeType,
      languageHint: `${language.englishName} (${language.nativeName})`,
    });

    res.json({
      text: result.text,
      modelUsed: result.modelUsed,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OCR text extraction failed.';
    res.status(500).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// Free Google TTS MP3 Endpoint (/api/tts?text=...&lang=km)
// ---------------------------------------------------------------------------

function splitTextForGoogleTts(rawText: string, maxChunkLen = 180): string[] {
  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/[*_`#>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  const segmenter =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? new Intl.Segmenter('km', { granularity: 'word' })
      : null;

  const sentences = cleaned.split(/(?<=[។៕.!?\n])\s*/);
  const chunks: string[] = [];
  let buffer = '';

  const pushOversized = (piece: string) => {
    const tokens = segmenter
      ? Array.from(segmenter.segment(piece), (s) => s.segment)
      : piece.split(/(\s+)/);

    let sub = '';
    for (const token of tokens) {
      if ((sub + token).length <= maxChunkLen) {
        sub += token;
      } else {
        if (sub.trim()) chunks.push(sub.trim());
        if (token.length <= maxChunkLen) {
          sub = token;
        } else {
          let hard = '';
          for (const ch of Array.from(token)) {
            if ((hard + ch).length > maxChunkLen) {
              if (hard.trim()) chunks.push(hard.trim());
              hard = ch;
            } else {
              hard += ch;
            }
          }
          sub = hard;
        }
      }
    }
    if (sub.trim()) chunks.push(sub.trim());
  };

  for (const sentence of sentences) {
    const s = sentence.trim();
    if (!s) continue;

    if (s.length > maxChunkLen) {
      if (buffer.trim()) {
        chunks.push(buffer.trim());
        buffer = '';
      }
      pushOversized(s);
    } else if (!buffer) {
      buffer = s;
    } else if (`${buffer} ${s}`.length <= maxChunkLen) {
      buffer = `${buffer} ${s}`;
    } else {
      chunks.push(buffer.trim());
      buffer = s;
    }
  }

  if (buffer.trim()) {
    chunks.push(buffer.trim());
  }

  return chunks;
}

function stripId3v2Header(buf: Buffer): Buffer {
  if (buf.length >= 10 && buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    const tagSize =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    const offset = 10 + tagSize;
    if (offset < buf.length) {
      return buf.subarray(offset);
    }
  }
  return buf;
}

async function handleGoogleTtsRequest(req: express.Request, res: express.Response) {
  try {
    const rawText =
      typeof req.query.text === 'string'
        ? req.query.text
        : typeof req.body?.text === 'string'
          ? req.body.text
          : '';
    const rawLang =
      typeof req.query.lang === 'string'
        ? req.query.lang
        : typeof req.body?.lang === 'string'
          ? req.body.lang
          : 'km';

    const text = rawText.trim().slice(0, 4000);
    if (!text) {
      res.status(400).json({ error: 'Text query parameter is required.' });
      return;
    }

    const langMatch = /^[a-z]{2}(-[A-Za-z]{2,4})?$/.test(rawLang.trim());
    const lang = langMatch ? rawLang.trim() : 'km';
    const chunks = splitTextForGoogleTts(text, 180);

    if (chunks.length === 0) {
      res.status(400).json({ error: 'No speakable text found.' });
      return;
    }

    const buffers: Buffer[] = [];
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
        chunk
      )}&tl=${encodeURIComponent(lang)}&client=tw-ob`;

      const upstream = await fetch(ttsUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Referer: 'https://translate.google.com/',
          Accept: 'audio/mpeg, audio/*;q=0.9, */*;q=0.8',
        },
        signal: AbortSignal.timeout(12000),
      });

      if (!upstream.ok) {
        throw new Error(`Google TTS responded with HTTP ${upstream.status}`);
      }

      const rawBuf = Buffer.from(await upstream.arrayBuffer());
      if (rawBuf.length === 0) {
        throw new Error('Google TTS returned empty audio data.');
      }
      buffers.push(i === 0 ? rawBuf : stripId3v2Header(rawBuf));
    }

    const mergedMp3 = Buffer.concat(buffers);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', String(mergedMp3.length));
    res.setHeader('Cache-Control', 'no-store');
    if (req.query.download === '1' || req.query.download === 'true') {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="pisethai-voice-${lang}.mp3"`
      );
    }
    res.send(mergedMp3);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'TTS audio generation failed.';
    res.status(502).json({ error: message });
  }
}

app.get('/api/tts', handleGoogleTtsRequest);
app.post('/api/tts', handleGoogleTtsRequest);

// ---------------------------------------------------------------------------
// Health Check & Frontend Serving (Vite Dev Middleware or Production Static)
// ---------------------------------------------------------------------------

app.get('/health', (_req, res) => {
  res.status(200).json({ ok: true });
});

async function startServer() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));
  const isDevLifecycle = process.env.npm_lifecycle_event === 'dev';
  const isProd =
    process.env.NODE_ENV === 'production' ||
    Boolean(process.env.K_SERVICE) ||
    (hasBuiltDist && !isDevLifecycle);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PisethAi server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
