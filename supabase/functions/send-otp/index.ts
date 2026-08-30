// Sends a real SMS OTP via Twilio Verify. Requires a valid Supabase auth JWT
// (default deploy behavior — do NOT deploy with --no-verify-jwt) so this
// can't be used as an open SMS-spam relay by unauthenticated callers.
//
// Called right after supabase.auth.signUp() succeeds (see sign-up.tsx) and
// again from verify-otp.tsx's "Resend code" button.
import { toE164MyanmarPhone, startVerification } from '../_shared/twilio.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { phone } = await req.json();
    if (!phone || typeof phone !== 'string') {
      return new Response(JSON.stringify({ error: 'phone is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await startVerification(toE164MyanmarPhone(phone));

    return new Response(JSON.stringify({ sent: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Failed to send code' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
