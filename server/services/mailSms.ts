export class GatewayConfigError extends Error {
  statusCode: number;
  missingSecrets: string[];

  constructor(message: string, missingSecrets: string[]) {
    super(message);
    this.name = 'GatewayConfigError';
    this.statusCode = 503;
    this.missingSecrets = missingSecrets;
  }
}

export type EmailProviderType = 'gmail' | 'outlook' | 'custom';

const DEFAULT_MAILJET_SENDER = 'pisethtre09@gmail.com';

export function detectEmailProvider(email: string): EmailProviderType {
  const lower = email.trim().toLowerCase();
  const domain = lower.split('@')[1] ?? '';
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    return 'gmail';
  }
  if (
    domain === 'outlook.com' ||
    domain === 'hotmail.com' ||
    domain === 'live.com' ||
    domain === 'msn.com' ||
    domain === 'office365.com'
  ) {
    return 'outlook';
  }
  return 'custom';
}

export function getVerificationGatewayStatus() {
  const mailjetConfigured = Boolean(
    process.env.MAILJET_API_KEY?.trim() && process.env.MAILJET_SECRET_KEY?.trim()
  );
  const senderEmail = process.env.MAILJET_SENDER_EMAIL?.trim() || DEFAULT_MAILJET_SENDER;

  return {
    mailjetConfigured,
    senderEmail,
  };
}

export async function sendRealEmailOtp(params: {
  toEmail: string;
  code: string;
  provider: EmailProviderType;
  recipientName?: string;
}): Promise<{ providerUsed: string; messageId: string }> {
  const { toEmail, code, recipientName } = params;
  const apiKey = process.env.MAILJET_API_KEY?.trim();
  const secretKey = process.env.MAILJET_SECRET_KEY?.trim();

  if (!apiKey || !secretKey) {
    throw new GatewayConfigError(
      'Mailjet HTTP API is not configured on the server yet. Add MAILJET_API_KEY and MAILJET_SECRET_KEY in Settings > Secrets to send real verification codes.',
      ['MAILJET_API_KEY', 'MAILJET_SECRET_KEY']
    );
  }

  const senderEmail = process.env.MAILJET_SENDER_EMAIL?.trim() || DEFAULT_MAILJET_SENDER;
  const safeName = (recipientName || 'Creator').replace(/[<>&"]/g, '');

  const htmlPart = `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; color: #0f172a;">
      <div style="font-size: 18px; font-weight: 700; letter-spacing: -0.02em; margin-bottom: 16px;">PisethAi</div>
      <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 20px;">Hello ${safeName}, use this verification code to confirm your email address:</p>
      <div style="font-family: 'JetBrains Mono', monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.22em; text-align: center; padding: 18px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; color: #0f172a; margin-bottom: 20px;">
        ${code}
      </div>
      <p style="font-size: 12px; color: #64748b; margin: 0 0 12px;">Expires in 5 minutes. Sent via Mailjet HTTP API.</p>
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
      <p style="font-size: 12px; color: #64748b; margin: 0;">MadeBy: TryPiseth.LLC</p>
    </div>
  `;

  const textPart = `Hello ${safeName},\n\nYour PisethAi verification code is: ${code}\n\nThis code expires in 5 minutes. Do not share this code with anyone.\n\nMadeBy: TryPiseth.LLC`;

  const authHeader = Buffer.from(`${apiKey}:${secretKey}`).toString('base64');

  const response = await fetch('https://api.mailjet.com/v3.1/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${authHeader}`,
    },
    body: JSON.stringify({
      Messages: [
        {
          From: {
            Email: senderEmail,
            Name: 'PisethAi',
          },
          To: [
            {
              Email: toEmail,
              Name: safeName,
            },
          ],
          Subject: `${code} is your PisethAi verification code`,
          TextPart: textPart,
          HTMLPart: htmlPart,
        },
      ],
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    ErrorMessage?: string;
    Messages?: Array<{
      Status?: string;
      To?: Array<{ MessageID?: number | string; MessageUUID?: string }>;
      Errors?: Array<{ ErrorMessage?: string }>;
    }>;
  };

  const firstMsg = payload.Messages?.[0];
  if (!response.ok || (firstMsg && firstMsg.Status && firstMsg.Status !== 'success')) {
    const detail =
      firstMsg?.Errors?.[0]?.ErrorMessage ||
      payload.ErrorMessage ||
      `Mailjet HTTP API error (${response.status})`;
    throw new Error(detail);
  }

  const msgId = firstMsg?.To?.[0]?.MessageUUID || String(firstMsg?.To?.[0]?.MessageID || `mj-${Date.now()}`);

  return {
    providerUsed: `Mailjet HTTP API (${senderEmail})`,
    messageId: msgId,
  };
}
