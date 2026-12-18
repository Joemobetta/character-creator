// ============================================================================
//  admin.js — private team area for the Character Builder.
//  Sign in with Supabase Auth (email + password). Members read and write
//  cc_messages / cc_attachments and upload files to the cc-chat bucket.
//  Only the owner and admins see the Members panel; account changes go through
//  the cc-admin Edge Function, which checks the caller's role on the server.
// ============================================================================

import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js';

const MAX_FILE_BYTES = 100 * 1024 * 1024; // same limit as the cc-chat bucket
const POLL_MS = 12000;
const ROLE_LABEL = { owner: 'Owner', admin: 'Admin', agent: 'Agent' };
const NOTE_DEFAULT = 'Enter an email. If a login already uses that email, we add that login as it is. If not, enter a password and we create a new login.';

const $ = (sel, root = document) => root.querySelector(sel);

let sb = null;
let me = null;
let members = [];
let pendingFiles = [];
const signedCache = new Map();
let lastSig = '';
let pollTimer = 0;
let sending = false;
let toastTimer = 0;

// ---------------------------------------------------------------------------
//  Small helpers
// ---------------------------------------------------------------------------

function fmtSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

function fmtTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function setStatus(text, tone = '') {
  const el = $('#chat-status');
  if (el && activePanel() === 'chat') { el.textContent = text; el.className = 'form-status' + (tone ? ' ' + tone : ''); }
}

function setLoginStatus(text, tone = '') {
  const el = $('#login-status');
  el.textContent = text;
  el.className = 'form-status' + (tone ? ' ' + tone : '');
}

function setMembersStatus(text, tone = '') {
  const el = $('#members-status');
  el.textContent = text;
  el.className = 'form-status' + (tone ? ' ' + tone : '');
}

function toast(text, tone = '') {
  const el = $('#toast');
  el.textContent = text;
  el.className = 'toast' + (tone ? ' ' + tone : '');
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { el.hidden = true; }, 3200);
}

function activePanel() {
  return $('#view-members').hidden ? 'chat' : 'members';
}

function newId() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function safeName(name) {
  const clean = String(name || 'file')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(-80);
  return clean || 'file';
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

function triggerDownload(url, name) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
}

function isAdmin() {
  return Boolean(me && (me.role === 'owner' || me.role === 'admin'));
}

// ---------------------------------------------------------------------------
//  Boot and auth
// ---------------------------------------------------------------------------

function init() {
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    setLoginStatusShown('The sign-in library did not load. Check your connection and reload the page.');
    return;
  }
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  bindEvents();
  sb.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') showLogin();
  });
  boot();
}

function setLoginStatusShown(text) {
  $('#login-view').hidden = false;
  setLoginStatus(text, 'error');
}

async function boot() {
  try {
    const { data } = await sb.auth.getSession();
    if (data && data.session) {
      await enterApp(data.session.user);
      return;
    }
  } catch (err) {
    console.warn('Session check failed:', err);
  }
  showLogin();
}

async function enterApp(user) {
  showLogin();
  const { data, error } = await sb
    .from('cc_members')
    .select('id, email, display_name, role, disabled')
    .eq('id', user.id)
    .maybeSingle();
  if (error) {
    await sb.auth.signOut();
    showLogin();
    setLoginStatus('Could not check your team account: ' + error.message, 'error');
    return;
  }
  if (!data || data.disabled) {
    await sb.auth.signOut();
    showLogin();
    setLoginStatus('This account is not an active team member. Ask the owner to enable it.', 'error');
    return;
  }
  me = data;
  showApp();
}

function showLogin() {
  stopPolling();
  $('#app-view').hidden = true;
  $('#admin-user').hidden = true;
  $('#login-view').hidden = false;
  $('#login-status').textContent = '';
  me = null;
  members = [];
  pendingFiles = [];
  lastSig = '';
  signedCache.clear();
  $('#chat-log').textContent = '';
  $('#login-email').focus();
}

function showApp() {
  $('#login-view').hidden = true;
  $('#app-view').hidden = false;
  $('#admin-user').hidden = false;
  $('#who-name').textContent = me.display_name || me.email.split('@')[0];
  const roleEl = $('#who-role');
  roleEl.textContent = ROLE_LABEL[me.role] || me.role;
  roleEl.className = 'role-badge role-' + me.role;
  $('#tab-members').hidden = !isAdmin();
  switchTab('chat');
  loadMessages(true);
  startPolling();
}

async function onLogin(event) {
  event.preventDefault();
  const email = $('#login-email').value.trim();
  const password = $('#login-password').value;
  const btn = $('#login-submit');
  if (!email || !password) {
    setLoginStatus('Enter your email and password.', 'error');
    return;
  }
  btn.disabled = true;
  setLoginStatus('Signing in…');
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    $('#login-password').value = '';
    await enterApp(data.user);
  } catch (err) {
    const msg = String((err && err.message) || err);
    if (/invalid login/i.test(msg)) setLoginStatus('Wrong email or password.', 'error');
    else if (/email not confirmed/i.test(msg)) setLoginStatus('This email is not confirmed yet. Ask the owner.', 'error');
    else if (/banned|disabled/i.test(msg)) setLoginStatus('This account is disabled. Ask the owner to enable it.', 'error');
    else if (/rate limit|too many/i.test(msg)) setLoginStatus('Too many tries. Wait a minute and try again.', 'error');
    else setLoginStatus('Sign-in failed: ' + msg, 'error');
  } finally {
    btn.disabled = false;
  }
}

async function onSignOut() {
  stopPolling();
  try { await sb.auth.signOut(); } catch { /* ignore */ }
  showLogin();
  setLoginStatus('Signed out.');
}

// ---------------------------------------------------------------------------
//  Tabs and polling
// ---------------------------------------------------------------------------

function switchTab(id) {
  const isChat = id === 'chat';
  if (!isChat && !isAdmin()) return;
  $('#tab-chat').setAttribute('aria-selected', isChat ? 'true' : 'false');
  $('#tab-members').setAttribute('aria-selected', isChat ? 'false' : 'true');
  $('#view-chat').hidden = !isChat;
  $('#view-members').hidden = isChat;
  if (!isChat) loadMembers();
}

function startPolling() {
  stopPolling();
  pollTimer = window.setInterval(() => {
    if (document.visibilityState !== 'visible' || !me || $('#app-view').hidden) return;
    if (activePanel() === 'chat' && !sending) loadMessages(false);
  }, POLL_MS);
}

function stopPolling() {
  window.clearInterval(pollTimer);
  pollTimer = 0;
}

// ---------------------------------------------------------------------------
//  Chat: load and render
// ---------------------------------------------------------------------------

async function loadMessages(forceScroll) {
  const { data, error } = await sb
    .from('cc_messages')
    .select('id, sender_id, sender_name, sender_role, body, created_at, attachments:cc_attachments(id, storage_path, file_name, mime_type, size_bytes)')
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .limit(400);
  if (error) {
    setStatus('Could not load messages: ' + error.message, 'error');
    return;
  }
  const list = data || [];
  const sig = list.map((m) => m.id + ':' + ((m.attachments || []).length)).join(',');
  if (!forceScroll && sig === lastSig) return;
  lastSig = sig;
  renderMessages(list, forceScroll);
}

function renderMessages(list, forceScroll) {
  const log = $('#chat-log');
  const stick = forceScroll || (log.scrollHeight - log.scrollTop - log.clientHeight < 120);
  log.textContent = '';
  $('#chat-empty').hidden = list.length > 0;
  for (const m of list) log.append(messageEl(m));
  fillImages(log);
  if (stick) log.scrollTop = log.scrollHeight;
}

function messageEl(m) {
  const art = document.createElement('article');
  art.className = 'msg' + (me && m.sender_id === me.id ? ' mine' : '');

  const head = document.createElement('div');
  head.className = 'msg-head';
  const name = document.createElement('span');
  name.className = 'msg-name';
  name.textContent = m.sender_name || 'Former member';
  const role = document.createElement('span');
  role.className = 'role-badge role-' + (m.sender_role || 'agent');
  role.textContent = ROLE_LABEL[m.sender_role] || m.sender_role || 'Agent';
  const time = document.createElement('time');
  time.className = 'msg-time';
  time.dateTime = m.created_at;
  time.textContent = fmtTime(m.created_at);
  head.append(name, role, time);
  art.append(head);

  if (m.body) art.append(bodyEl(m.body));

  const atts = (m.attachments || []).slice().sort((a, b) => a.id - b.id);
  if (atts.length) {
    const wrap = document.createElement('div');
    wrap.className = 'atts';
    for (const a of atts) wrap.append(attEl(a));
    art.append(wrap);
  }
  return art;
}

/** Split a message body into plain text and ``` code blocks. */
function bodyEl(text) {
  const wrap = document.createElement('div');
  wrap.className = 'msg-body';
  const re = /```([A-Za-z0-9_+-]*)[ \t]*\n?([\s\S]*?)```/g;
  let last = 0;
  let m;
  const pushText = (raw) => {
    const t = raw.replace(/^\n+|\n+$/g, '');
    if (!t) return;
    const p = document.createElement('div');
    p.className = 'msg-text';
    p.textContent = t;
    wrap.append(p);
  };
  while ((m = re.exec(text))) {
    pushText(text.slice(last, m.index));
    wrap.append(codeBlock(m[2].replace(/\n$/, ''), m[1]));
    last = re.lastIndex;
  }
  pushText(text.slice(last));
  if (!wrap.children.length) pushText(text);
  return wrap;
}

function codeBlock(code, lang) {
  const box = document.createElement('div');
  box.className = 'code-block';
  const bar = document.createElement('div');
  bar.className = 'code-bar';
  const label = document.createElement('span');
  label.className = 'code-lang';
  label.textContent = lang || 'code';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn-tiny';
  btn.textContent = 'Copy';
  btn.setAttribute('aria-label', 'Copy this code block');
  btn.addEventListener('click', async () => {
    const ok = await copyText(code);
    btn.textContent = ok ? 'Copied' : 'Copy failed';
    window.setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
  });
  bar.append(label, btn);
  const pre = document.createElement('pre');
  const c = document.createElement('code');
  c.textContent = code;
  pre.append(c);
  box.append(bar, pre);
  return box;
}

// ---------------------------------------------------------------------------
//  Attachments: signed links, previews, downloads
// ---------------------------------------------------------------------------

function isImage(a) {
  return /^image\//i.test(a.mime_type || '');
}

async function signedUrl(path, downloadName) {
  const key = path + '|' + (downloadName || '');
  const hit = signedCache.get(key);
  if (hit && hit.exp > Date.now() + 60000) return hit.url;
  const opts = downloadName ? { download: downloadName } : undefined;
  const { data, error } = await sb.storage.from('cc-chat').createSignedUrl(path, 3600, opts);
  if (error) throw error;
  signedCache.set(key, { url: data.signedUrl, exp: Date.now() + 3600 * 1000 });
  return data.signedUrl;
}

function attEl(a) {
  const box = document.createElement('div');
  box.className = 'att';
  const meta = document.createElement('div');
  meta.className = 'att-meta';
  const name = document.createElement('span');
  name.className = 'att-name';
  name.textContent = a.file_name;
  name.title = a.file_name;
  const info = document.createElement('span');
  info.className = 'att-info';
  info.textContent = `${fmtSize(a.size_bytes)} · ${a.mime_type || 'file'}`;
  const dl = document.createElement('a');
  dl.className = 'att-dl';
  dl.href = '#';
  dl.textContent = 'Download';
  dl.addEventListener('click', async (event) => {
    event.preventDefault();
    if (dl.textContent === 'Preparing…') return;
    dl.textContent = 'Preparing…';
    try {
      const url = await signedUrl(a.storage_path, a.file_name);
      triggerDownload(url, a.file_name);
      dl.textContent = 'Download';
    } catch (err) {
      dl.textContent = 'Failed';
      toast('Download failed: ' + ((err && err.message) || err), 'error');
      window.setTimeout(() => { dl.textContent = 'Download'; }, 2000);
    }
  });
  meta.append(name, info, dl);
  box.append(meta);

  if (isImage(a)) {
    box.classList.add('has-img');
    const img = document.createElement('img');
    img.className = 'att-img';
    img.alt = a.file_name;
    img.loading = 'lazy';
    img.hidden = true;
    img.dataset.path = a.storage_path;
    img.title = 'Open full image';
    box.append(img);
  }
  return box;
}

async function fillImages(root) {
  const imgs = root.querySelectorAll('img.att-img[data-path]');
  for (const img of imgs) {
    const path = img.dataset.path;
    try {
      img.src = await signedUrl(path);
      img.hidden = false;
    } catch {
      img.hidden = true;
    }
  }
}

// ---------------------------------------------------------------------------
//  Pending files (attach, multi-select, drag and drop)
// ---------------------------------------------------------------------------

function addFiles(fileList) {
  const errors = [];
  let added = 0;
  for (const file of Array.from(fileList || [])) {
    if (file.size === 0) { errors.push(`${file.name} is empty.`); continue; }
    if (file.size > MAX_FILE_BYTES) { errors.push(`${file.name} is ${fmtSize(file.size)}. The limit is ${fmtSize(MAX_FILE_BYTES)} per file.`); continue; }
    const dup = pendingFiles.some((p) => p.file.name === file.name && p.file.size === file.size && p.file.lastModified === file.lastModified);
    if (dup) continue;
    pendingFiles.push({ file, key: newId(), preview: /^image\//i.test(file.type || '') ? URL.createObjectURL(file) : '' });
    added += 1;
  }
  renderPending();
  if (errors.length) setStatus(errors.join(' '), 'error');
  else if (added) setStatus('');
}

function clearPending() {
  for (const p of pendingFiles) if (p.preview) URL.revokeObjectURL(p.preview);
  pendingFiles = [];
  renderPending();
}

function renderPending() {
  const wrap = $('#pending-files');
  wrap.textContent = '';
  wrap.hidden = pendingFiles.length === 0;
  for (const item of pendingFiles) {
    const chip = document.createElement('div');
    chip.className = 'pending-item';
    if (item.preview) {
      const img = document.createElement('img');
      img.src = item.preview;
      img.alt = '';
      chip.append(img);
    } else {
      const thumb = document.createElement('span');
      thumb.className = 'pending-thumb';
      const ext = (item.file.name.split('.').pop() || 'file').slice(0, 4).toUpperCase();
      thumb.textContent = ext;
      chip.append(thumb);
    }
    const name = document.createElement('span');
    name.className = 'pending-name';
    name.textContent = item.file.name;
    const size = document.createElement('span');
    size.className = 'pending-size';
    size.textContent = fmtSize(item.file.size);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'pending-remove';
    remove.setAttribute('aria-label', `Remove ${item.file.name}`);
    remove.textContent = '×';
    remove.addEventListener('click', () => {
      pendingFiles = pendingFiles.filter((p) => p.key !== item.key);
      if (item.preview) URL.revokeObjectURL(item.preview);
      renderPending();
    });
    chip.append(name, size, remove);
    wrap.append(chip);
  }
}

// ---------------------------------------------------------------------------
//  Send a message
// ---------------------------------------------------------------------------

async function onSend(event) {
  event.preventDefault();
  if (sending || !me) return;
  const ta = $('#msg-text');
  let text = ta.value.trim();
  const format = $('#msg-format').value;
  if (format === 'code' && text) text = '```\n' + text + '\n```';
  if (!text && pendingFiles.length === 0) {
    setStatus('Type a message or attach a file.', 'error');
    ta.focus();
    return;
  }

  sending = true;
  const btn = $('#btn-send');
  btn.disabled = true;
  const failures = [];
  const queue = pendingFiles.slice();
  let uploaded = 0;

  try {
    setStatus('Sending message…');
    const { data: msg, error } = await sb
      .from('cc_messages')
      .insert({ sender_id: me.id, body: text })
      .select('id')
      .single();
    if (error) throw error;

    const rows = [];
    let done = 0;
    for (const item of queue) {
      done += 1;
      setStatus(`Uploading ${done} of ${queue.length}: ${item.file.name}…`);
      const file = item.file;
      const path = `${me.id}/${newId()}-${safeName(file.name)}`;
      const up = await sb.storage.from('cc-chat').upload(path, file, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
        cacheControl: '3600',
      });
      if (up.error) {
        failures.push({ item, reason: up.error.message || String(up.error) });
        continue;
      }
      rows.push({
        message_id: msg.id,
        uploader_id: me.id,
        storage_path: path,
        file_name: file.name.slice(0, 200),
        mime_type: file.type || 'application/octet-stream',
        size_bytes: file.size,
      });
      uploaded += 1;
    }

    if (rows.length) {
      const ins = await sb.from('cc_attachments').insert(rows);
      if (ins.error) {
        uploaded = 0;
        failures.push({ item: null, reason: 'the files uploaded, but their details could not be saved: ' + ins.error.message });
      }
    }

    const failedItems = failures.map((f) => f.item).filter(Boolean);
    for (const p of pendingFiles) if (!failedItems.includes(p) && p.preview) URL.revokeObjectURL(p.preview);
    pendingFiles = pendingFiles.filter((p) => failedItems.includes(p));
    renderPending();
    if (!failures.length) {
      ta.value = '';
      $('#msg-format').value = 'text';
    }
    lastSig = '';
    await loadMessages(true);

    if (failures.length) {
      setStatus('Some files failed: ' + failures.map((f) => (f.item ? f.item.file.name + ' — ' : '') + f.reason).join('; '), 'error');
    } else if (uploaded) {
      setStatus(`Message sent with ${uploaded} file${uploaded === 1 ? '' : 's'}.`, 'ok');
    } else {
      setStatus('Message sent.', 'ok');
    }
  } catch (err) {
    setStatus('Could not send: ' + ((err && err.message) || String(err)), 'error');
  } finally {
    sending = false;
    btn.disabled = false;
  }
}

// ---------------------------------------------------------------------------
//  Members (owner / admin only)
// ---------------------------------------------------------------------------

async function adminCall(payload) {
  const { data } = await sb.auth.getSession();
  const session = data && data.session;
  if (!session) throw new Error('Your session ended. Sign in again.');
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/cc-admin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + session.access_token,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('The server could not be reached. Check your connection and try again.');
  }
  let json = {};
  try { json = await res.json(); } catch { /* ignore */ }
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status}).`);
  if (json.warning) toast(json.warning, 'error');
  return json;
}

async function loadMembers() {
  if (!isAdmin()) return;
  const { data, error } = await sb
    .from('cc_members')
    .select('id, email, display_name, role, disabled, created_at')
    .order('created_at', { ascending: true });
  if (error) {
    setMembersStatus('Could not load members: ' + error.message, 'error');
    return;
  }
  members = data || [];
  renderMembers();
}

function renderMembers() {
  const list = $('#members-list');
  list.textContent = '';
  for (const m of members) list.append(memberEl(m));
}

function memberEl(m) {
  const row = document.createElement('div');
  row.className = 'member' + (m.disabled ? ' is-disabled' : '');

  const info = document.createElement('div');
  info.className = 'member-info';
  const name = document.createElement('div');
  name.className = 'member-name';
  name.textContent = m.display_name || m.email.split('@')[0];
  if (me && m.id === me.id) {
    const you = document.createElement('span');
    you.className = 'you-tag';
    you.textContent = 'you';
    name.append(' ', you);
  }
  const email = document.createElement('div');
  email.className = 'member-email';
  email.textContent = m.email + (m.disabled ? ' · disabled' : '');
  info.append(name, email);

  const badge = document.createElement('span');
  badge.className = 'role-badge role-' + m.role;
  badge.textContent = ROLE_LABEL[m.role] || m.role;

  const actions = document.createElement('div');
  actions.className = 'member-actions';

  const locked = m.role === 'owner' || (me && m.id === me.id);
  if (locked) {
    const note = document.createElement('span');
    note.className = 'muted small';
    note.textContent = m.role === 'owner' ? 'Protected owner' : 'This is you';
    actions.append(note);
  } else {
    const roleSel = document.createElement('select');
    roleSel.className = 'btn-small';
    roleSel.setAttribute('aria-label', `Role for ${m.email}`);
    for (const r of ['agent', 'admin']) {
      const o = document.createElement('option');
      o.value = r;
      o.textContent = ROLE_LABEL[r];
      if (m.role === r) o.selected = true;
      roleSel.append(o);
    }
    roleSel.addEventListener('change', async () => {
      roleSel.disabled = true;
      try {
        await adminCall({ action: 'set_role', user_id: m.id, role: roleSel.value });
        setMembersStatus(`${m.email} is now ${ROLE_LABEL[roleSel.value]}.`, 'ok');
        await loadMembers();
      } catch (err) {
        setMembersStatus(err.message, 'error');
        roleSel.value = m.role;
        roleSel.disabled = false;
      }
    });

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'btn-small';
    toggle.textContent = m.disabled ? 'Enable' : 'Disable';
    toggle.addEventListener('click', async () => {
      toggle.disabled = true;
      try {
        await adminCall({ action: 'set_disabled', user_id: m.id, disabled: !m.disabled });
        setMembersStatus(`${m.email} is now ${m.disabled ? 'enabled' : 'disabled'}.`, 'ok');
        await loadMembers();
      } catch (err) {
        setMembersStatus(err.message, 'error');
        toggle.disabled = false;
      }
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn-small btn-danger';
    remove.textContent = 'Remove';
    remove.addEventListener('click', async () => {
      if (!window.confirm(`Remove ${m.email}? This deletes the account. Their messages stay in the chat.`)) return;
      remove.disabled = true;
      try {
        await adminCall({ action: 'remove_member', user_id: m.id });
        setMembersStatus(`${m.email} was removed.`, 'ok');
        await loadMembers();
      } catch (err) {
        setMembersStatus(err.message, 'error');
        remove.disabled = false;
      }
    });

    actions.append(roleSel, toggle, remove);
  }

  row.append(info, badge, actions);
  return row;
}

function setAccountNote(text) {
  const el = $('#account-note');
  if (el) el.textContent = text;
}

/** On email blur: tell the admin whether the login already exists. */
async function checkMemberEmail() {
  if (!isAdmin()) return;
  const email = $('#new-email').value.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setAccountNote(NOTE_DEFAULT); return; }
  try {
    const chk = await adminCall({ action: 'check_account', email });
    if ($('#new-email').value.trim().toLowerCase() !== email) return;
    if (chk.member) {
      setAccountNote(chk.disabled
        ? `${email} is already a team member, but the account is disabled. Use Enable in the list below.`
        : `${email} is already a team member.`);
    } else if (chk.exists) {
      setAccountNote('This email already has a login. Leave the password empty and press Add member to add it.');
    } else {
      setAccountNote('New email. Enter a password of at least 8 characters and we create a new login.');
    }
  } catch {
    setAccountNote(NOTE_DEFAULT);
  }
}

async function onCreateMember(event) {
  event.preventDefault();
  if (!isAdmin()) return;
  const name = $('#new-name').value.trim();
  const email = $('#new-email').value.trim().toLowerCase();
  const password = $('#new-password').value;
  const role = $('#new-role').value;
  const btn = $('#btn-create');
  if (!email) { setMembersStatus('Enter an email address.', 'error'); return; }
  btn.disabled = true;
  setMembersStatus('Checking the email…');
  try {
    const chk = await adminCall({ action: 'check_account', email });
    if (chk.member) {
      setMembersStatus(chk.disabled
        ? `${email} is already a team member, but the account is disabled. Use Enable in the list below.`
        : `${email} is already a team member.`, 'error');
      return;
    }
    if (chk.exists) {
      setMembersStatus('Existing login found. Adding it to the team…');
      await adminCall({ action: 'create_member', email, role, display_name: name });
      event.target.reset();
      setAccountNote(NOTE_DEFAULT);
      setMembersStatus(`${email} was added as ${ROLE_LABEL[role] || role}. The existing login and password did not change.`, 'ok');
      await loadMembers();
      return;
    }
    if (password.length < 8) {
      setAccountNote('New email. Enter a password of at least 8 characters and we create a new login.');
      setMembersStatus('No login uses this email yet. Enter a password of at least 8 characters to create one.', 'error');
      $('#new-password').focus();
      return;
    }
    setMembersStatus('Creating the new login…');
    await adminCall({ action: 'create_member', email, password, role, display_name: name });
    event.target.reset();
    setAccountNote(NOTE_DEFAULT);
    setMembersStatus(`New account created for ${email}. Share the password with them directly.`, 'ok');
    await loadMembers();
  } catch (err) {
    setMembersStatus(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

// ---------------------------------------------------------------------------
//  Events
// ---------------------------------------------------------------------------

function bindEvents() {
  $('#login-form').addEventListener('submit', onLogin);
  $('#btn-signout').addEventListener('click', onSignOut);
  $('#tab-chat').addEventListener('click', () => switchTab('chat'));
  $('#tab-members').addEventListener('click', () => switchTab('members'));
  $('#btn-refresh').addEventListener('click', () => { lastSig = ''; loadMessages(true); });
  $('#btn-members-refresh').addEventListener('click', loadMembers);
  $('#composer').addEventListener('submit', onSend);
  $('#create-form').addEventListener('submit', onCreateMember);
  $('#new-email').addEventListener('blur', checkMemberEmail);
  $('#new-email').addEventListener('input', () => setAccountNote(NOTE_DEFAULT));

  $('#btn-attach').addEventListener('click', () => $('#file-input').click());
  $('#file-input').addEventListener('change', (event) => {
    addFiles(event.target.files);
    event.target.value = '';
  });

  // Drag and drop anywhere on the page (while the chat is open).
  const comp = $('#composer');
  const hasFiles = (event) => event.dataTransfer && Array.from(event.dataTransfer.types || []).includes('Files');
  window.addEventListener('dragover', (event) => {
    if (!hasFiles(event) || $('#app-view').hidden) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('drop', (event) => {
    if (!hasFiles(event) || $('#app-view').hidden) return;
    event.preventDefault();
    comp.classList.remove('dragging');
    addFiles(event.dataTransfer.files);
  });
  comp.addEventListener('dragenter', (event) => {
    if (hasFiles(event)) comp.classList.add('dragging');
  });
  comp.addEventListener('dragleave', (event) => {
    if (!comp.contains(event.relatedTarget)) comp.classList.remove('dragging');
  });

  // Ctrl/Cmd+Enter sends from the textarea.
  $('#msg-text').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      $('#composer').requestSubmit();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && me && !$('#app-view').hidden && activePanel() === 'chat' && !sending) {
      loadMessages(false);
    }
  });
}

init();
