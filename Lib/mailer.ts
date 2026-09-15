import { createTransport, type Transporter } from 'nodemailer';

// Shared SMTP transporter for all email features.
//
// Primary setup: Brevo SMTP relay (free 300 emails/day) sending from a
// custom verified domain (SPF/DKIM) — this is what makes notifications land
// in every recipient's inbox instead of spam.
//
// Fallback: if Brevo credentials are not set, it falls back to the old
// Gmail SMTP setup (GMAIL_USER + GMAIL_APP_PASSWORD), which only reliably
// reaches the Gmail account owner's own inbox.
const SMTP_HOST = process.env.SMTP_HOST || 'smtp-relay.brevo.com';
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);

const brevoUser = process.env.BREVO_SMTP_USER || '';
const brevoPass = process.env.BREVO_SMTP_PASS || '';

const gmailUser = process.env.GMAIL_USER || '';
const gmailPass = process.env.GMAIL_APP_PASSWORD || '';

// Sender identity. SMTP_FROM should be an address on the verified domain,
// e.g. noreply@risolpro.com. Falls back to SMTP user, then Gmail user.
export const mailFrom =
  process.env.SMTP_FROM || brevoUser || gmailUser;

let transporter: Transporter | null = null;

// Diagnostic helper: which transport mode is active right now. Exposed via
// /api/email-status so we can verify SMTP config on Vercel without secrets.
export function getTransportInfo(): {
  mode: 'brevo' | 'gmail' | 'none';
  host: string;
  from: string;
} {
  if (brevoUser && brevoPass) {
    return { mode: 'brevo', host: SMTP_HOST, from: mailFrom };
  }
  if (gmailUser && gmailPass) {
    return { mode: 'gmail', host: 'smtp.gmail.com', from: mailFrom };
  }
  return { mode: 'none', host: '-', from: mailFrom };
}

function getTransporter(): Transporter {
  if (!transporter) {
    if (brevoUser && brevoPass) {
      transporter = createTransport({
        host: SMTP_HOST,
        port: SMTP_PORT,
        secure: SMTP_PORT === 465,
        auth: { user: brevoUser, pass: brevoPass },
      });
    } else if (gmailUser && gmailPass) {
      transporter = createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user: gmailUser, pass: gmailPass },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      });
    } else {
      throw new Error(
        'SMTP is not configured. Set BREVO_SMTP_USER and BREVO_SMTP_PASS in .env.local ' +
        '(or legacy GMAIL_USER + GMAIL_APP_PASSWORD).'
      );
    }
  }
  return transporter;
}

// Naive HTML -> plain text fallback so every email always carries a text
// part (missing text/plain raises spam scores in Gmail and Outlook).
function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&rarr;/g, '->')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function sendGmail(options: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<{ messageId: string; accepted?: string[] }> {
  const tx = getTransporter();
  const info = await tx.sendMail({
    from: `"RisolPro Store" <${mailFrom}>`,
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text || htmlToText(options.html),
    headers: {
      // Reduce spam-score: identifies this app as the sender
      'X-Entity-Ref-ID': `risolpro-${Date.now()}`,
    },
  });
  return { messageId: info.messageId, accepted: info.accepted as string[] };
}

// Wraps a route handler's email logic with shared error handling.
export function emailErrorResponse(err: unknown) {
  const message = err instanceof Error ? err.message : 'Failed to send email';
  console.error('SMTP error:', err);
  return Response.json({ error: message }, { status: 500 });
}
