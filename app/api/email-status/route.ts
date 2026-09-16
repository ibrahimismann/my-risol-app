import { getTransportInfo } from '@/Lib/mailer';

// Diagnostic endpoint: shows which email transport mode is active without
// exposing any credentials. Open https://<your-app>.vercel.app/api/email-status
// after deploying — if "mode" is "none", the SMTP env vars are missing on Vercel.
export async function GET() {
  const info = getTransportInfo();
  return Response.json({
    ok: info.mode !== 'none',
    mode: info.mode,
    smtpHost: info.host,
    from: info.from || '(SMTP_FROM not set)',
    envChecked: {
      BREVO_SMTP_USER: Boolean(process.env.BREVO_SMTP_USER),
      BREVO_SMTP_PASS: Boolean(process.env.BREVO_SMTP_PASS),
      BREVO_API_KEY: Boolean(process.env.BREVO_API_KEY),
      GMAIL_USER: Boolean(process.env.GMAIL_USER),
      GMAIL_APP_PASSWORD: Boolean(process.env.GMAIL_APP_PASSWORD),
      SMTP_FROM: Boolean(process.env.SMTP_FROM),
    },
  });
}
