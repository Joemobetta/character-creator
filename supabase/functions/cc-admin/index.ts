// cc-admin: owner/admin member management for the character builder team chat.
// The caller must be an active owner or admin (checked below from their JWT).
// Deploy: supabase functions deploy cc-admin  (or paste this file in the dashboard).
// Secret used: CC_SERVICE_KEY = the project's service_role key (set in the
// Supabase dashboard, never in the browser or the repo).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('CC_SERVICE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

function out(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
}

function svc(path: string, init: RequestInit = {}) {
  const headers: Record<string, string> = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  return fetch(`${SUPABASE_URL}${path}`, { ...init, headers });
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = ['admin', 'agent'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return out({ error: 'Use POST.' }, 405);
  if (!SUPABASE_URL || !SERVICE_KEY) return out({ error: 'Server is not configured.' }, 500);

  // 1. Identify the caller from their access token.
  const auth = req.headers.get('Authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (!token) return out({ error: 'Sign in first.' }, 401);
  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: ANON_KEY || token, Authorization: `Bearer ${token}` },
  });
  if (!userRes.ok) return out({ error: 'Your session is not valid. Sign in again.' }, 401);
  const user = await userRes.json();

  // 2. Caller must be an active owner or admin.
  const memRes = await svc(`/rest/v1/cc_members?id=eq.${user.id}&select=id,role,disabled`);
  const rows = memRes.ok ? await memRes.json() : [];
  const caller = Array.isArray(rows) ? rows[0] : null;
  if (!caller || caller.disabled) return out({ error: 'Your account is not an active team member.' }, 403);
  if (caller.role !== 'owner' && caller.role !== 'admin') {
    return out({ error: 'Only the owner or an admin can manage members.' }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return out({ error: 'Invalid request.' }, 400);
  }
  const action = String(body.action ?? '');

  if (action === 'create_member') {
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const role = String(body.role ?? 'agent');
    const name = String(body.display_name ?? '').trim().slice(0, 80);
    if (!EMAIL.test(email)) return out({ error: 'Enter a valid email address.' }, 400);
    if (password.length < 8) return out({ error: 'Use a password with at least 8 characters.' }, 400);
    if (!ROLES.includes(role)) return out({ error: 'Choose the agent or admin role.' }, 400);
    const created = await svc('/auth/v1/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: name || email.split('@')[0] },
      }),
    });
    const createdData = await created.json().catch(() => ({}));
    if (!created.ok) {
      const msg = String(createdData?.msg || createdData?.message || createdData?.error_description || '');
      if (created.status === 422 || /already|exists|registered/i.test(msg)) {
        return out({ error: 'An account with this email already exists.' }, 409);
      }
      return out({ error: 'Could not create the account. ' + (msg || `Auth error ${created.status}`) }, 400);
    }
    const row = {
      id: createdData.id,
      email,
      display_name: name || email.split('@')[0],
      role,
      disabled: false,
    };
    const ins = await svc('/rest/v1/cc_members', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(row),
    });
    if (!ins.ok) {
      // Roll back the auth user so the state stays clean.
      await svc(`/auth/v1/admin/users/${createdData.id}`, { method: 'DELETE' });
      return out({ error: 'Could not save the member. ' + (await ins.text()).slice(0, 200) }, 400);
    }
    return out({ ok: true, member: row });
  }

  // Every other action targets one existing member.
  const targetId = String(body.user_id ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(targetId)) return out({ error: 'Missing member id.' }, 400);
  const tRes = await svc(`/rest/v1/cc_members?id=eq.${targetId}&select=id,role,disabled,email`);
  const tRows = tRes.ok ? await tRes.json() : [];
  const target = Array.isArray(tRows) ? tRows[0] : null;
  if (!target) return out({ error: 'That member no longer exists.' }, 404);
  if (target.role === 'owner') {
    return out({ error: 'The owner account is protected. It cannot be changed, disabled or removed.' }, 403);
  }
  if (target.id === caller.id) return out({ error: 'You cannot change your own membership.' }, 403);

  if (action === 'set_role') {
    const role = String(body.role ?? '');
    if (!ROLES.includes(role)) return out({ error: 'Choose the agent or admin role.' }, 400);
    const r = await svc(`/rest/v1/cc_members?id=eq.${targetId}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ role }),
    });
    if (!r.ok) return out({ error: 'Could not change the role. ' + (await r.text()).slice(0, 200) }, 400);
    return out({ ok: true });
  }

  if (action === 'set_disabled') {
    const disabled = Boolean(body.disabled);
    const r = await svc(`/rest/v1/cc_members?id=eq.${targetId}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ disabled }),
    });
    if (!r.ok) return out({ error: 'Could not update the account. ' + (await r.text()).slice(0, 200) }, 400);
    const b = await svc(`/auth/v1/admin/users/${targetId}`, {
      method: 'PUT',
      body: JSON.stringify({ ban_duration: disabled ? '876000h' : 'none' }),
    });
    if (!b.ok) return out({ ok: true, warning: 'Saved, but the sign-in block did not apply. Try again.' });
    return out({ ok: true });
  }

  if (action === 'remove_member') {
    const del = await svc(`/auth/v1/admin/users/${targetId}`, { method: 'DELETE' });
    if (!del.ok && del.status !== 404) {
      return out({ error: 'Could not remove the account. ' + (await del.text()).slice(0, 200) }, 400);
    }
    await svc(`/rest/v1/cc_members?id=eq.${targetId}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' },
    });
    return out({ ok: true });
  }

  return out({ error: 'Unknown action.' }, 400);
});
