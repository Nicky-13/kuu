// Called only by Postgres (via pg_net, see notify_push in schema.sql section
// 35), never directly by the app. The caller proves itself with a dedicated
// shared secret in the x-push-secret header — NOT with a Supabase API key —
// so no privileged project key has to be stored in the database, and this
// keeps working whichever key system (legacy JWT or sb_secret_) the project
// uses. Deploy with `--no-verify-jwt`: the secret check below is the gate.
//
// Function secrets (set with `supabase secrets set`):
//   PUSH_SHARED_SECRET  same random value as app_settings.push_shared_secret
//   SB_SECRET_KEY       the project's secret API key (sb_secret_...), used to
//                       read push_tokens; falls back to the legacy
//                       SUPABASE_SERVICE_ROLE_KEY while that still exists
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  try {
    const sharedSecret = Deno.env.get('PUSH_SHARED_SECRET');
    const provided = req.headers.get('x-push-secret') ?? '';
    if (!sharedSecret || provided !== sharedSecret) {
      return new Response(JSON.stringify({ error: 'forbidden' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const { user_id, title, body, data } = await req.json();
    if (!user_id || !title || !body) {
      return new Response(JSON.stringify({ error: 'user_id, title, and body are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const adminKey = Deno.env.get('SB_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, adminKey);
    const { data: tokens, error } = await supabase.from('push_tokens').select('token').eq('user_id', user_id);
    if (error) throw error;

    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ sent: 0, reason: 'no registered devices' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const messages = tokens.map((row) => ({
      to: row.token,
      title,
      body,
      data: data ?? {},
      sound: 'default',
    }));

    const expoResponse = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages),
    });
    const result = await expoResponse.json();

    return new Response(JSON.stringify({ sent: messages.length, result }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Failed to send push' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
