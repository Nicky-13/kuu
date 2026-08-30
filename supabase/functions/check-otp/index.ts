// NOT CALLED FROM THE APP as of the email-verification switch — sign-up now
// uses Supabase's own email OTP (see apps/mobile/app/(auth)/verify-email.tsx)
// instead of this SMS flow, and profiles.phone_verified was renamed to
// email_verified (schema.sql), so the update below would fail as-is. Left in
// place in case Twilio/SMS verification gets reinstated later — would need
// updating to write email_verified (or a restored phone_verified column)
// before it'd work again.
//
// Verifies an OTP against Twilio, and only if Twilio approves it, marks the
// signed-in user's phone as verified. The service-role client below is what
// actually has permission to write it, and it only does so after a real
// Twilio approval.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { toE164MyanmarPhone, checkVerification } from '../_shared/twilio.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { phone, code } = await req.json();
    if (!phone || !code || typeof phone !== 'string' || typeof code !== 'string') {
      return new Response(JSON.stringify({ error: 'phone and code are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Identify the caller from their own session JWT (forwarded automatically
    // by supabase-js's functions.invoke) — this is whose profile gets updated.
    const authClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Not signed in' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const result = await checkVerification(toE164MyanmarPhone(phone), code);
    const verified = result.status === 'approved';

    if (verified) {
      const adminClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
      const { error: updateError } = await adminClient
        .from('profiles')
        .update({ phone_verified: true })
        .eq('id', user.id);
      if (updateError) throw updateError;
    }

    return new Response(JSON.stringify({ verified }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Failed to check code' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
