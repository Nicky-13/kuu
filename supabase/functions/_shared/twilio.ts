// Shared by send-otp and check-otp — both talk to the same Twilio Verify
// service, just different endpoints of the same API.

const ACCOUNT_SID = Deno.env.get('TWILIO_ACCOUNT_SID');
const AUTH_TOKEN = Deno.env.get('TWILIO_AUTH_TOKEN');
const VERIFY_SERVICE_SID = Deno.env.get('TWILIO_VERIFY_SERVICE_SID');

/**
 * Normalizes the app's accepted phone formats (09xxxxxxxx, 9xxxxxxxx,
 * 959xxxxxxxx, +959xxxxxxxx — see phoneNumberSchema in
 * packages/shared/src/validation/auth.ts) into E.164 for Twilio.
 */
export function toE164MyanmarPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '').replace(/^0/, '');
  const local = digits.startsWith('95') ? digits.slice(2) : digits;
  return `+95${local}`;
}

async function twilioRequest(path: string, params: Record<string, string>): Promise<{ status: string }> {
  if (!ACCOUNT_SID || !AUTH_TOKEN || !VERIFY_SERVICE_SID) {
    throw new Error('Twilio is not configured — set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID');
  }

  const response = await fetch(`https://verify.twilio.com/v2/Services/${VERIFY_SERVICE_SID}/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${ACCOUNT_SID}:${AUTH_TOKEN}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(params),
  });

  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.message ?? `Twilio request failed (${response.status})`);
  }
  return body;
}

export function startVerification(e164Phone: string) {
  return twilioRequest('Verifications', { To: e164Phone, Channel: 'sms' });
}

export function checkVerification(e164Phone: string, code: string) {
  return twilioRequest('VerificationCheck', { To: e164Phone, Code: code });
}
