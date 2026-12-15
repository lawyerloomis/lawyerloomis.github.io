/* The Loomis Firm: data layer shared by the public site and the admin portal.

   Live mode: Supabase (free plan). Tables and security rules are in supabase-setup.sql.
   Demo mode: everything lives in this browser's localStorage, so the portal can be tried before Supabase is set up.
   Off:       no Supabase settings and no demo flag. The public site shows only its built-in content.

   Tables
     site       key 'content' -> { [textKey]: html }   text Bonnie changed with the page editor
                key 'motd'    -> { on, text, linkText, link, style, until, everywhere }
     posts      title, body, style, places[], images[{id,w,h,alt}], date, pinned, status, created_at, updated_at
     messages   name, phone, email, topic, message, read, created_at
     admins     email                                  who may use the admin portal
   Photos: storage bucket 'media', files <id>/thumb.jpg and <id>/full.jpg
*/
import { supabaseConfig, emailCopyTo } from './site-config.js';

function demoWanted() {
  if (window.LOOMIS_DEMO) return true;
  try { return localStorage.getItem('loomis-demo') === '1'; } catch (e) { return false; }
}

export const mode = supabaseConfig ? 'live' : (demoWanted() ? 'demo' : 'off');

/* The contact form works when either the inbox or the email copy is available */
export const canReceiveMessages = mode !== 'off' || !!emailCopyTo;

export function enableDemo(on) {
  try { on ? localStorage.setItem('loomis-demo', '1') : localStorage.removeItem('loomis-demo'); } catch (e) { /* storage blocked */ }
}

const nowISO = () => new Date().toISOString();
export const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/* ------------------------------------------------------------------ */
/* Supabase                                                            */
/* ------------------------------------------------------------------ */

let clientPromise = null;

function sb() {
  if (clientPromise) return clientPromise;
  clientPromise = new Promise((resolve, reject) => {
    const make = () => resolve(window.supabase.createClient(supabaseConfig.url, supabaseConfig.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'loomis-admin-session' }
    }));
    if (window.supabase && window.supabase.createClient) return make();
    const s = document.createElement('script');
    s.src = new URL('./vendor/supabase.js', import.meta.url).href;
    s.onload = make;
    s.onerror = () => { clientPromise = null; reject(Object.assign(new Error('The database can’t be reached right now.'), { code: 'unavailable' })); };
    document.head.append(s);
  });
  return clientPromise;
}

/* Throws the Supabase error so explain() can word it */
function check({ data, error }) {
  if (error) throw error;
  return data;
}

const fromPost = (r) => r && ({
  id: r.id, title: r.title, body: r.body, style: r.style, places: r.places || [], images: r.images || [],
  date: r.date, pinned: r.pinned, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at
});
const fromMessage = (r) => ({
  id: r.id, name: r.name, phone: r.phone, email: r.email, topic: r.topic, message: r.message,
  read: r.read, createdAt: r.created_at
});

/* ------------------------------------------------------------------ */
/* Demo storage                                                        */
/* ------------------------------------------------------------------ */

const DEMO_KEY = 'loomis-demo-data';
let memoryDemo = null;

function seed() {
  return {
    content: {},
    motd: {
      on: true,
      text: 'Our office is closed Thursday and Friday for Thanksgiving. Happy holidays from all of us.',
      linkText: 'Book a consultation',
      link: 'contact/',
      style: 'ribbon',
      until: '',
      everywhere: false,
      updatedAt: nowISO()
    },
    posts: [
      {
        id: 'sample-welcome',
        title: 'Welcome to our new website',
        body: '<p>We built this site to make it easier to understand your options and to reach us. You&rsquo;ll find updates from the office here, along with plain-language articles about South Carolina family law.</p><p>If you have a question that isn&rsquo;t answered here, call us at (843) 299-0400. Your first consultation is free.</p>',
        style: 'feature',
        places: ['home', 'blog'],
        images: [{ id: 'sample-photo', w: 2000, h: 1333, alt: 'Bonnie and Chris Loomis' }],
        date: todayISO(),
        pinned: true,
        status: 'published',
        createdAt: nowISO(), updatedAt: nowISO()
      },
      {
        id: 'sample-mediation',
        title: 'What to expect at your first mediation',
        body: '<p>Mediation is a private meeting where you and your spouse work toward an agreement with the help of a neutral mediator. Most sessions take a few hours.</p><h3>Before the day</h3><ul><li>Gather recent pay stubs, tax returns and account statements.</li><li>Write down what matters most to you, especially about the children.</li></ul><p>We&rsquo;ll prepare with you beforehand, so nothing about the day is a surprise.</p>',
        style: 'card',
        places: ['home', 'blog'],
        images: [],
        date: todayISO(),
        pinned: false,
        status: 'published',
        createdAt: nowISO(), updatedAt: nowISO()
      },
      {
        id: 'sample-holiday',
        title: 'Holiday parenting schedules',
        body: '<p>The holidays can be the hardest part of a new parenting plan. A clear, written holiday schedule prevents most arguments before they start.</p>',
        style: 'note',
        places: ['blog', 'about'],
        images: [],
        date: todayISO(),
        pinned: false,
        status: 'draft',
        createdAt: nowISO(), updatedAt: nowISO()
      }
    ],
    media: {
      'sample-photo': { thumb: 'URL:images/bonnie-chris.jpg', full: 'URL:images/bonnie-chris.jpg', w: 2000, h: 1333 }
    },
    messages: [
      { id: 'sample-msg-1', name: 'Sample: Jordan Avery', phone: '(843) 555-0142', email: 'jordan@example.com', topic: 'Child custody or visitation', message: 'This is a sample message so you can see how the inbox works. Real messages from the contact form will appear here.', read: false, createdAt: nowISO() },
      { id: 'sample-msg-2', name: 'Sample: Casey Morgan', phone: '(843) 555-0187', email: '', topic: 'Mediation', message: 'Another sample. Mark messages as read, or delete them once you have called the person back.', read: true, createdAt: new Date(Date.now() - 86400000).toISOString() }
    ]
  };
}

function demoLoad() {
  if (memoryDemo) return memoryDemo;
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    memoryDemo = raw ? JSON.parse(raw) : seed();
  } catch (e) {
    memoryDemo = seed();
  }
  return memoryDemo;
}

function demoSave() {
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(memoryDemo));
  } catch (e) {
    throw new Error('This browser is out of space for demo photos. Remove a photo or reset the demo.');
  }
}

export function resetDemo() {
  memoryDemo = seed();
  try { localStorage.removeItem(DEMO_KEY); } catch (e) { /* ignore */ }
}

const demoListeners = new Set();
function demoNotify() { demoListeners.forEach((fn) => fn(demoLoad().messages.slice())); }

/* ------------------------------------------------------------------ */
/* Site text and message of the day                                    */
/* ------------------------------------------------------------------ */

export async function getSite() {
  if (mode === 'demo') {
    const d = demoLoad();
    return { content: { ...d.content }, motd: d.motd ? { ...d.motd } : null };
  }
  if (mode !== 'live') return { content: {}, motd: null };
  const db = await sb();
  const rows = check(await db.from('site').select('key, data, updated_at'));
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  return {
    content: (by.content && by.content.data) || {},
    motd: by.motd ? { ...by.motd.data, updatedAt: by.motd.updated_at } : null
  };
}

async function readSiteRow(db, key) {
  const rows = check(await db.from('site').select('data').eq('key', key));
  return rows[0] ? rows[0].data || {} : {};
}

/* patch: { key: html } to set, { key: null } to restore the original text */
export async function saveContent(patch) {
  if (mode === 'demo') {
    const d = demoLoad();
    Object.entries(patch).forEach(([k, v]) => { if (v === null) delete d.content[k]; else d.content[k] = v; });
    demoSave();
    return;
  }
  const db = await sb();
  const content = await readSiteRow(db, 'content');
  Object.entries(patch).forEach(([k, v]) => { if (v === null) delete content[k]; else content[k] = v; });
  check(await db.from('site').upsert({ key: 'content', data: content }));
}

export async function clearContent() {
  if (mode === 'demo') { demoLoad().content = {}; demoSave(); return; }
  const db = await sb();
  check(await db.from('site').upsert({ key: 'content', data: {} }));
}

export async function saveMotd(motd) {
  const clean = {
    on: !!motd.on,
    text: String(motd.text || '').slice(0, 280),
    linkText: String(motd.linkText || '').slice(0, 60),
    link: String(motd.link || '').slice(0, 300),
    style: ['ribbon', 'leather', 'quiet'].includes(motd.style) ? motd.style : 'ribbon',
    until: motd.until || '',
    everywhere: !!motd.everywhere
  };
  if (mode === 'demo') { demoLoad().motd = { ...clean, updatedAt: nowISO() }; demoSave(); return; }
  const db = await sb();
  check(await db.from('site').upsert({ key: 'motd', data: clean }));
}

/* ------------------------------------------------------------------ */
/* Posts                                                               */
/* ------------------------------------------------------------------ */

export function sortPosts(list) {
  return list.slice().sort((a, b) =>
    (b.pinned === true) - (a.pinned === true) ||
    String(b.date || '').localeCompare(String(a.date || '')) ||
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

export async function listPublishedPosts() {
  if (mode === 'demo') return sortPosts(demoLoad().posts.filter((p) => p.status === 'published'));
  if (mode !== 'live') return [];
  const db = await sb();
  return sortPosts(check(await db.from('posts').select('*').eq('status', 'published')).map(fromPost));
}

export async function listAllPosts() {
  if (mode === 'demo') return sortPosts(demoLoad().posts);
  const db = await sb();
  return sortPosts(check(await db.from('posts').select('*')).map(fromPost));
}

export async function getPost(id) {
  if (!id) return null;
  if (mode === 'demo') return demoLoad().posts.find((p) => p.id === id) || null;
  if (mode !== 'live') return null;
  const db = await sb();
  const rows = check(await db.from('posts').select('*').eq('id', id));
  return rows[0] ? fromPost(rows[0]) : null;
}

export async function savePost(post) {
  const data = {
    title: String(post.title || '').slice(0, 200),
    body: String(post.body || ''),
    style: ['card', 'feature', 'note', 'gallery'].includes(post.style) ? post.style : 'card',
    places: (post.places || []).filter((p) => ['home', 'blog', 'about', 'contact'].includes(p)),
    images: (post.images || []).map((i) => ({ id: i.id, w: i.w || 0, h: i.h || 0, alt: String(i.alt || '').slice(0, 200) })),
    date: post.date || todayISO(),
    pinned: !!post.pinned,
    status: post.status === 'published' ? 'published' : 'draft'
  };
  if (mode === 'demo') {
    const d = demoLoad();
    if (post.id) {
      const i = d.posts.findIndex((p) => p.id === post.id);
      if (i > -1) d.posts[i] = { ...d.posts[i], ...data, updatedAt: nowISO() };
      demoSave();
      return post.id;
    }
    const id = 'post-' + uid();
    d.posts.push({ id, ...data, createdAt: nowISO(), updatedAt: nowISO() });
    demoSave();
    return id;
  }
  const db = await sb();
  if (post.id) {
    check(await db.from('posts').update(data).eq('id', post.id));
    return post.id;
  }
  const id = 'post-' + uid();
  check(await db.from('posts').insert({ id, ...data }));
  return id;
}

export async function deletePost(post) {
  for (const img of post.images || []) await deleteMedia(img.id).catch(() => {});
  if (mode === 'demo') {
    const d = demoLoad();
    d.posts = d.posts.filter((p) => p.id !== post.id);
    demoSave();
    return;
  }
  const db = await sb();
  check(await db.from('posts').delete().eq('id', post.id));
}

/* ------------------------------------------------------------------ */
/* Photos: compressed in the browser, stored in the 'media' bucket     */
/* ------------------------------------------------------------------ */

const mediaCache = new Map();
const BUCKET = 'media';

async function dataUrlToBlob(dataUrl) {
  return (await fetch(dataUrl)).blob();
}

/* thumb and full are JPEG data URLs made by the admin portal */
export async function saveMedia({ thumb, full, w, h }) {
  if (mode === 'demo') {
    const d = demoLoad();
    const id = 'img-' + uid();
    d.media[id] = { thumb, full, w, h };
    try { demoSave(); } catch (e) { delete d.media[id]; throw e; }
    return id;
  }
  const db = await sb();
  const id = 'img-' + uid();
  const opts = { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false };
  check(await db.storage.from(BUCKET).upload(`${id}/full.jpg`, await dataUrlToBlob(full), opts));
  check(await db.storage.from(BUCKET).upload(`${id}/thumb.jpg`, await dataUrlToBlob(thumb), opts));
  return id;
}

/* size: 'thumb' or 'full'. Returns a URL usable as <img src>, or null. */
export async function getMedia(id, size = 'thumb') {
  const key = id + ':' + size;
  if (mediaCache.has(key)) return mediaCache.get(key);
  let url = null;
  if (mode === 'demo') {
    const m = demoLoad().media[id];
    if (m) url = size === 'full' ? m.full : m.thumb;
    if (url && url.startsWith('URL:')) url = new URL(url.slice(4), new URL('../', import.meta.url)).href;
  } else if (mode === 'live' && /^[\w-]+$/.test(String(id))) {
    url = `${supabaseConfig.url.replace(/\/+$/, '')}/storage/v1/object/public/${BUCKET}/${id}/${size === 'full' ? 'full' : 'thumb'}.jpg`;
  }
  mediaCache.set(key, url);
  return url;
}

export async function deleteMedia(id) {
  mediaCache.delete(id + ':thumb'); mediaCache.delete(id + ':full');
  if (mode === 'demo') {
    const d = demoLoad();
    if (!String(id).startsWith('sample-')) delete d.media[id];
    demoSave();
    return;
  }
  const db = await sb();
  check(await db.storage.from(BUCKET).remove([`${id}/thumb.jpg`, `${id}/full.jpg`]));
}

/* ------------------------------------------------------------------ */
/* Contact messages                                                    */
/* ------------------------------------------------------------------ */

/* A copy of each message by email, through FormSubmit.co. Resolves true if it was accepted. */
async function emailCopy(data) {
  if (!emailCopyTo) return false;
  // A plain form post (no custom headers) needs no CORS preflight, so it can safely use keepalive
  const fields = {
    _subject: `New website message from ${data.name || 'a visitor'}`,
    _template: 'table',
    Name: data.name,
    Phone: data.phone,
    Email: data.email,
    'Help with': data.topic,
    Message: data.message,
    'Sent from': location.origin + location.pathname
  };
  if (data.email) fields._replyto = data.email;
  const res = await fetch('https://formsubmit.co/ajax/' + encodeURIComponent(emailCopyTo), {
    method: 'POST',
    keepalive: true,
    headers: { Accept: 'application/json' },
    body: new URLSearchParams(fields)
  });
  const out = await res.json().catch(() => ({}));
  return res.ok && String(out.success) === 'true';
}

export async function sendMessage(msg) {
  const data = {
    name: String(msg.name || '').trim().slice(0, 119),
    phone: String(msg.phone || '').trim().slice(0, 39),
    email: String(msg.email || '').trim().slice(0, 199),
    topic: String(msg.topic || '').trim().slice(0, 99),
    message: String(msg.message || '').trim().slice(0, 4999)
  };
  if (mode === 'demo') {
    demoLoad().messages.unshift({ id: 'msg-' + uid(), ...data, read: false, createdAt: nowISO() });
    demoSave();
    demoNotify();
    return;
  }
  // The email copy can take a while, so it carries on in the background (keepalive) once the inbox has the message.
  const emailed = emailCopy(data).catch((err) => { console.warn('Email copy failed', err); return false; });
  if (mode === 'live') {
    try {
      const db = await sb();
      check(await db.from('messages').insert(data));
      return;
    } catch (err) {
      console.warn('Inbox save failed', err);
    }
  }
  // No inbox (or it failed): the message only counts as sent if the email copy goes through
  const ok = await Promise.race([emailed, new Promise((resolve) => setTimeout(() => resolve(false), 30000))]);
  if (!ok) throw new Error('not-sent');
}

/* Calls back with the full list, newest first, whenever it changes. Returns an unsubscribe function. */
const messageWatchers = new Set();

export function watchMessages(cb, onError) {
  if (mode === 'demo') {
    const fn = (list) => cb(list.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))));
    demoListeners.add(fn);
    fn(demoLoad().messages);
    return () => demoListeners.delete(fn);
  }
  let stopped = false;
  let last = null;
  const load = async () => {
    if (stopped) return;
    try {
      const db = await sb();
      const rows = check(await db.from('messages').select('*').order('created_at', { ascending: false }));
      // only redraw when something changed, so an open message or a half-finished delete isn't reset
      const snap = JSON.stringify(rows);
      if (!stopped && snap !== last) { last = snap; cb(rows.map(fromMessage)); }
    } catch (err) {
      if (!stopped && onError) onError(err);
    }
  };
  const onVisible = () => { if (document.visibilityState === 'visible') load(); };
  const timer = setInterval(load, 30000);
  document.addEventListener('visibilitychange', onVisible);
  messageWatchers.add(load);
  load();
  return () => {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
    messageWatchers.delete(load);
  };
}

const refreshMessages = () => messageWatchers.forEach((fn) => fn());

export async function updateMessage(id, patch) {
  if (mode === 'demo') {
    const m = demoLoad().messages.find((x) => x.id === id);
    if (m) Object.assign(m, patch);
    demoSave();
    demoNotify();
    return;
  }
  const db = await sb();
  const allowed = {};
  if ('read' in patch) allowed.read = !!patch.read;
  check(await db.from('messages').update(allowed).eq('id', id));
  refreshMessages();
}

export async function deleteMessage(id) {
  if (mode === 'demo') {
    const d = demoLoad();
    d.messages = d.messages.filter((m) => m.id !== id);
    demoSave();
    demoNotify();
    return;
  }
  const db = await sb();
  check(await db.from('messages').delete().eq('id', id));
  refreshMessages();
}

/* ------------------------------------------------------------------ */
/* Sign-in                                                             */
/* ------------------------------------------------------------------ */

const demoAuthListeners = new Set();

/* cb(user, isAdmin). user is { email, uid } or null. Called again only when the signed-in person changes. */
export function onAuth(cb) {
  if (mode === 'demo') {
    let email = null;
    try { email = localStorage.getItem('loomis-demo-user'); } catch (e) { /* ignore */ }
    setTimeout(() => cb(email ? { email, uid: 'demo' } : null, !!email), 0);
    demoAuthListeners.add(cb);
    return () => demoAuthListeners.delete(cb);
  }
  if (mode !== 'live') { setTimeout(() => cb(null, false), 0); return () => {}; }
  let sub = null;
  let last = undefined;
  let stopped = false;
  sb().then((db) => {
    if (stopped) return;
    sub = db.auth.onAuthStateChange((event, session) => {
      const u = session && session.user;
      const key = u ? u.id : null;
      if (key === last) return;
      last = key;
      // Supabase asks not to call it again from inside this callback, so check admin rights just after
      setTimeout(async () => {
        if (!u) return cb(null, false);
        let admin = false;
        try { admin = check(await db.rpc('is_admin')) === true; } catch (e) { admin = false; }
        cb({ email: u.email, uid: u.id }, admin);
      }, 0);
    }).data.subscription;
  }).catch(() => cb(null, false));
  return () => { stopped = true; if (sub) sub.unsubscribe(); };
}

export async function signIn(email, password) {
  if (mode === 'demo') {
    try { localStorage.setItem('loomis-demo-user', email || 'demo@lawyerloomis.com'); } catch (e) { /* ignore */ }
    demoAuthListeners.forEach((cb) => cb({ email: email || 'demo@lawyerloomis.com', uid: 'demo' }, true));
    return;
  }
  const db = await sb();
  check(await db.auth.signInWithPassword({ email, password }));
}

export async function signOut() {
  if (mode === 'demo') {
    try { localStorage.removeItem('loomis-demo-user'); } catch (e) { /* ignore */ }
    demoAuthListeners.forEach((cb) => cb(null, false));
    return;
  }
  const db = await sb();
  await db.auth.signOut();
}

export async function changePassword(current, next) {
  if (mode === 'demo') return;
  const db = await sb();
  const { data } = await db.auth.getUser();
  const email = data && data.user && data.user.email;
  if (!email) throw Object.assign(new Error('Sign in again, then change your password.'), { code: 'no_session' });
  // confirm the current password first
  const again = await db.auth.signInWithPassword({ email, password: current });
  if (again.error) throw Object.assign(new Error('Your current password isn’t right.'), { code: 'wrong_current' });
  check(await db.auth.updateUser({ password: next }));
}

/* Friendly wording for errors */
export function explain(err) {
  const code = String((err && (err.code || err.error_code)) || '');
  const text = String((err && err.message) || '');
  const map = {
    invalid_credentials: 'That email and password don’t match. Check them and try again.',
    wrong_current: 'Your current password isn’t right.',
    no_session: 'Sign in again, then change your password.',
    over_request_rate_limit: 'Too many tries. Wait a few minutes and try again.',
    over_email_send_rate_limit: 'Too many tries. Wait a few minutes and try again.',
    weak_password: 'Choose a longer password: at least 8 characters.',
    same_password: 'That’s already your password. Choose a new one.',
    user_banned: 'This account has been switched off.',
    '42501': 'This account doesn’t have permission to do that. Ask Joe to add it as an admin.',
    PGRST301: 'You’ve been signed out. Sign in again and try once more.',
    unavailable: 'The database can’t be reached right now. Check your connection and try again.'
  };
  if (map[code]) return map[code];
  if (/row-level security|permission denied/i.test(text)) return map['42501'];
  if (/JWT expired/i.test(text)) return map.PGRST301;
  if (/Failed to fetch|NetworkError|Load failed/i.test(text)) return 'You appear to be offline, or the database can’t be reached. Check your connection and try again.';
  if (/payload too large|exceeded the maximum allowed size/i.test(text)) return 'That photo is too large. Try a smaller one.';
  return text || 'Something went wrong. Try again.';
}
