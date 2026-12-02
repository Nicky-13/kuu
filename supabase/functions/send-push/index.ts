// Called only by Postgres (via pg_net, see notify_push in schema.sql section
// 26), never directly by the app — the caller authenticates with the
// service-role key, which also means default JWT verification just works
// without any extra config here. Looks up the recipient's push tokens and
// relays through Expo's push API (no Expo access token needed for basic
// sends).
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  try {
    // Gateway JWT verification accepts ANY project JWT, including the public
    // anon key — so without this check anyone could push arbitrary text to
    // any user. Only the service-role key (what notify_push sends) may call.
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!serviceKey || bearer !== serviceKey) {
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

    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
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
