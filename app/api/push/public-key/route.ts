import { getVapidPublicKey, isPushConfigured } from '@/Lib/web-push';

// Endpoint diagnosa + sumber kunci publik VAPID untuk client.
export async function GET() {
  const configured = isPushConfigured();
  return Response.json({
    configured,
    publicKey: configured ? getVapidPublicKey() : null,
  });
}
