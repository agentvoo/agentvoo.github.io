// Hippo Raft Rush admin panel. A static site: it talks straight to Firestore, signed in with Google.
// What it may do is decided by firestore.rules (admins/{auth uid}), not by anything in this file.
// Everything players typed (names, answers, comments) is put on the page as text, never as HTML.
import * as fb from './firebase.js';

const PROJECT = 'fart2-d0d9f';
const CONFIG_KEY = 'hippoAdmin.firebase';
const ID_RE = /^[1-9][0-9]{7}$/;
const MAX_GIFT = 100000, MAX_LEVEL = 100, MAX_TITLE = 60, MAX_MESSAGE = 1200, MAX_PUSH = 140;
const QUESTIONS = [
  'What must every river have before it can be published?',
  'Which kind of river do you most want to make?',
  'What names and words can you give your rivers?',
  'What makes a river fun to race?',
  "Can you publish a copy of someone else's river?",
];
const MODES = ['BASIC', '1V1', '2V2'];
const emulator = location.hostname === '127.0.0.1' && new URLSearchParams(location.search).has('emu');

let auth, db, me;
const root = document.getElementById('app');

// ------------------------------------------------------------------ small tools
const ICONS = {
  home: 'M3 11l9-8 9 8v10a1 1 0 01-1 1h-5v-7H9v7H4a1 1 0 01-1-1z',
  gift: 'M3 9h18v4H3zM5 13h14v9H5zM12 9v13M12 9S10 3 7 4s0 5 5 5zm0 0s2-6 5-5 0 5-5 5z',
  bell: 'M6 9a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8zM10 21h4',
  form: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8',
  star: 'M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 18l-6.3 3.5 1.6-7.2L2 9.6 9 9z',
  crown: 'M3 7l5 5 4-8 4 8 5-5-2 13H5z',
  users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-7 7-7s7 3 7 7M16 3.5a4 4 0 010 7.5M18 14c2.5 1 4 3.6 4 7',
  river: 'M2 7c3-3 6-3 10 0s7 3 10 0M2 13c3-3 6-3 10 0s7 3 10 0M2 19c3-3 6-3 10 0s7 3 10 0',
  flag: 'M5 22V3M5 4h13l-3 4 3 4H5',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-2-4-2 1-2-1-1-3H10L9 7 7 8 5 7l-2 4 2 1v2l-2 1 2 4 2-1 2 1 1 3h4l1-3 2-1 2 1 2-4-2-1z',
  log: 'M12 7v5l3 3M12 22a10 10 0 110-20 10 10 0 010 20z',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  target: 'M12 22a10 10 0 110-20 10 10 0 010 20zM12 17a5 5 0 110-10 5 5 0 010 10zM12 13a1 1 0 100-2 1 1 0 000 2z',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0zM7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4',
  medal: 'M8 2l4 7 4-7M12 22a6 6 0 110-12 6 6 0 010 12zM12 13.5l1 2 2 .3-1.5 1.4.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.4 2-.3z',
  ticket: 'M3 8a2 2 0 002-2h14a2 2 0 002 2v2a2 2 0 000 4v2a2 2 0 00-2 2H5a2 2 0 00-2-2v-2a2 2 0 000-4zM14 6v12',
  back: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-2',
  clock: 'M12 22a10 10 0 110-20 10 10 0 010 20zM12 6v6l4 2',
  coin: 'M12 22a10 10 0 110-20 10 10 0 010 20zM15 8.5c-.6-1-1.7-1.5-3-1.5-1.8 0-3 1-3 2.3 0 3.2 6 1.7 6 4.9 0 1.3-1.3 2.3-3 2.3-1.4 0-2.6-.6-3.2-1.6M12 5.5v1.5M12 17v1.5',
  cart: 'M3 4h2l2.5 11h11L21 8H7M10 20a1 1 0 100-2 1 1 0 000 2zM18 20a1 1 0 100-2 1 1 0 000 2z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', pulse: 'M2 12h4l3-8 4 16 3-8h6', help: 'M3 14v-2a9 9 0 0118 0v2M3 14a2 2 0 012-2h1v7H5a2 2 0 01-2-2zM21 14a2 2 0 00-2-2h-1v7h1a2 2 0 002-2zM18 19c0 2-2 3-5 3', menu: 'M3 6h18M3 12h18M3 18h18', copy: 'M9 9h12v12H9zM5 15H3V3h12v2', trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[name] || ''); svg.append(p);
  return svg;
}
/** Builds an element. Strings always become text, so player words can't turn into code. */
function h(tag, attrs, ...kids) {
  const [name, ...classes] = tag.split('.');
  const e = document.createElement(name || 'div');
  if (classes.length) e.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className += (e.className ? ' ' : '') + v;
    else if (k === 'value') e.value = v;
    else if (k === 'disabled' || k === 'checked') e[k] = !!v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) e.append(kid instanceof Node ? kid : String(kid));
  return e;
}
function toast(text, bad) {
  const t = h('div.toast', { class: bad ? 'err' : '' }, text);
  document.getElementById('toasts').append(t);
  setTimeout(() => t.remove(), bad ? 7000 : 3800);
}
/** Firebase's free daily limit (Spark plan): one calm banner instead of errors everywhere. It goes away by itself. */
let quotaShown = false;
function quotaHit(e) {
  const c = String(e && (e.code || e.message) || '');
  if (!/resource-exhausted|quota/i.test(c)) return false;
  if (!quotaShown) {
    quotaShown = true;
    const bar = h('div.quota', {}, h('b', {}, 'Firebase daily free limit reached. '), 'Some numbers cannot load until it resets (about 1:30 PM India time), or switch Firebase to the Blaze plan. Nothing is broken; the game keeps its data.',
      h('button.btn.small.ghost', { onclick: () => { bar.remove(); quotaShown = false; } }, 'OK'));
    document.body.prepend(bar);
  }
  return true;
}
window.addEventListener('unhandledrejection', ev => { quotaHit(ev.reason); console.warn('unhandled', ev.reason); ev.preventDefault(); });
function friendly(e) {
  const c = e && e.code || '';
  if (quotaHit(e)) return 'Firebase daily free limit reached: this loads again after the reset (about 1:30 PM India time).';
  if (c.includes('permission-denied')) return 'Permission denied. Are the firestore.rules deployed? (Setup guide, step 4)';
  if (c.includes('unavailable') || c.includes('network')) return 'Could not reach Firebase. Check the internet and try again.';
  if (c.includes('popup-closed') || c.includes('cancelled-popup')) return 'The sign-in window was closed.';
  if (c.includes('popup-blocked')) return 'The browser blocked the sign-in popup. Allow popups for this site.';
  if (c.includes('unauthorized-domain')) return 'This website is not an authorized domain in Firebase Auth (Setup guide, step 3).';
  if (c.includes('operation-not-allowed')) return 'Google sign-in is not enabled in Firebase Auth (Setup guide, step 2).';
  if (c.includes('api-key')) return 'The Firebase config is wrong. Paste it again.';
  return (e && e.message) || 'Something went wrong.';
}
/** Runs a click's work: the button waits, and any failure is said in plain words. */
function act(fn) {
  return async ev => {
    const b = ev && ev.currentTarget;
    if (b) b.disabled = true;
    try { await fn(ev); } catch (e) { console.error(e); toast(friendly(e), true); }
    if (b && b.isConnected) b.disabled = false;
  };
}
function ask({ title, body, yes = 'Yes', danger, word }) {
  return new Promise(done => {
    const close = v => { back.remove(); document.removeEventListener('keydown', esc); done(v); };
    const esc = e => { if (e.key === 'Escape') close(false); };
    const typed = word ? h('input', { placeholder: word, 'aria-label': `Type ${word}`, autocomplete: 'off', oninput: () => { ok.disabled = typed.value.trim().toUpperCase() !== word; } }) : null;
    const ok = h(`button.btn.${danger ? 'bad' : 'go'}`, { disabled: !!word, onclick: () => close(true) }, yes);
    const back = h('div.modalback', { onclick: e => { if (e.target === back) close(false); } },
      h('div.modal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h2', {}, title), body ? h('p', {}, body) : null,
        word ? h('label.f', {}, h('span', {}, `Type ${word} to confirm`), typed) : null,
        h('div.row', { style: 'justify-content:flex-end' }, h('button.btn.ghost', { onclick: () => close(false) }, 'Cancel'), ok)));
    document.body.append(back); document.addEventListener('keydown', esc); (typed || ok).focus();
  });
}
function sheet(title, content) {
  const close = () => { back.remove(); document.removeEventListener('keydown', esc); };
  const esc = e => { if (e.key === 'Escape') close(); };
  const back = h('div.modalback', { onclick: e => { if (e.target === back) close(); } },
    h('div.modal.wide', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div.row.between', {}, h('h2', {}, title), h('button.btn.small.ghost', { onclick: close }, 'Close')), content));
  document.body.append(back); document.addEventListener('keydown', esc);
  return close;
}
const showId = id => String(id).replace(/^(\d{4})(\d{4})$/, '$1 $2');
function whenText(v) {
  let d = null;
  if (v && v.toDate) d = v.toDate();
  else if (/^\d{13}$/.test(String(v))) d = new Date(Number(v));
  else if (/^\d{9,11}$/.test(String(v))) d = new Date(Number(v) * 1000);
  else if (v) { const x = new Date(v); if (!isNaN(x)) d = x; }
  return d ? d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '-';
}
function agoText(sec) {
  const n = Number(sec); if (!n) return 'never';
  const s = Date.now() / 1000 - n;
  if (s < 120) return 'online now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} hours ago`;
  return `${Math.floor(s / 86400)} days ago`;
}
const pic = base64 => typeof base64 === 'string' && base64.length > 20 && /^[A-Za-z0-9+/=]+$/.test(base64) ? `data:image/jpeg;base64,${base64}` : null;
const avatar = (name, photo) => { const src = pic(photo); return src ? h('img.ava', { src, alt: '' }) : h('div.ava', {}, [...cleanName(name)][0]?.toUpperCase() || '?'); };
const col = name => fb.collection(db, name);
const ref = (...path) => fb.doc(db, ...path);

// ---------------------------------------------------------------- game versions
// Each player's CURRENT version is in stats_players.version (updated with every report), so "versions today" counts the
// players who reported today by the version they run now. The day's dims only remember the version of the first report
// of the day, which stays old for anyone who updated later that day.
const verParts = v => String(v || '').split(/[^0-9]+/).filter(Boolean).map(Number);
const verCmp = (a, b) => { const x = verParts(a), y = verParts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
let appConfigP = null;
const appConfig = () => appConfigP || (appConfigP = fb.getDoc(ref('config', 'app')).then(s => (s.exists() ? s.data() : {})).catch(() => ({})));
/** Listens to today's players and calls back with [{v, n}] newest version first, and the newest version known. */
/** Today's players by the version they run now, counted on the server: a few reads whatever the number of players.
 *  The versions to count come from today's and yesterday's first reports and Game Settings' latest version. */
async function readVersions() {
  const today = Number(dayKey()), conf = await appConfig();
  const dims = async key => { try { return (await fb.getDocs(col(`stats_days/${key}/dims`))).docs.map(d => d.id).filter(id => id.startsWith('v_')).map(id => id.slice(2)); } catch { return []; } };
  const names = [...new Set([...(await dims(dayKey())), ...(await dims(dayKey(1))), String(conf.latestVersion || '')].filter(Boolean))];
  const base = fb.query(col('stats_players'), fb.where('lastDay', '==', today));
  const total = await count(base);
  let rows;
  try {
    rows = (await Promise.all(names.map(async v => ({ v, n: (await fb.getCountFromServer(fb.query(col('stats_players'), fb.where('lastDay', '==', today), fb.where('version', '==', v)))).data().count })))).filter(r => r.n > 0);
  } catch (e) {   // no index for two filters: read the day's players instead (bounded)
    console.warn('versions by count', e);
    const snap = await fb.getDocs(fb.query(col('stats_players'), fb.where('lastDay', '==', today), fb.limit(5000)));
    const by = new Map(); snap.docs.forEach(d => { const v = String(d.data().version || '').trim() || '?'; by.set(v, (by.get(v) || 0) + 1); });
    rows = [...by].map(([v, n]) => ({ v, n }));
  }
  const counted = rows.reduce((t, r) => t + r.n, 0);
  if (total && total > counted) rows.push({ v: '?', n: total - counted });
  rows.sort((a, b) => verCmp(b.v, a.v));
  const newest = [String(conf.latestVersion || ''), ...rows.map(r => r.v)].filter(v => v && v !== '?').sort((a, b) => verCmp(b, a))[0] || '';
  return { rows, newest, total: total || counted };
}
/** Reads the versions now and every minute while the page is open. */
function watchVersions(next, live, onLeave) {
  let busy = false;
  const read = async () => { if (busy || !live()) return; busy = true; try { const r = await readVersions(); if (live()) next(r.rows, r.newest, r.total); } catch (e) { console.warn(e); } finally { busy = false; } };
  read();
  const t = setInterval(read, 60000);
  onLeave(() => clearInterval(t));
}

// ---------------------------------------------------------------- NameBook: every player's name, from any source, shared by all pages
// stats_days rows carry no name and new stats rows can arrive before the game writes one, so a row never waits on its own
// doc: the name comes from whatever already saw that player (users, stats_players, presence), else one batched lookup.
const nameBook = new Map(), nameWaiting = new Set(), nameFailed = new Set(), nameSubs = new Set();
let nameTimer = null;
const cleanName = n => String(n ?? '').replace(/<[^>]*>/g, '').replace(/[\u0000-\u001f\u007f​-‏‪-‮]/g, '').replace(/\s+/g, ' ').trim().slice(0, 32);
function learn(id, data) {
  if (!id || !data) return;
  const name = cleanName(data.name), was = nameBook.get(id) || {};
  const next = { name: name || was.name || '', level: Number(data.level) || was.level || 0, country: data.country || was.country || '' };
  if (next.name !== was.name || next.level !== was.level || next.country !== was.country) { nameBook.set(id, next); if (next.name !== was.name) nameChanged(); }
}
/** The best name known for a player. Unknown ids are looked up in the background; subscribers redraw when they land. */
function nameOf(id, ...more) {
  for (const m of more) { const c = cleanName(m); if (c) { learn(id, { name: c }); return c; } }
  const known = nameBook.get(id)?.name;
  if (known) return known;
  if (id && !nameFailed.has(id)) { nameWaiting.add(String(id)); if (!nameTimer) nameTimer = setTimeout(lookUpNames, 120); }
  return `Player ${showId(id)}`;
}
const levelOf = (id, ...more) => more.map(Number).find(x => x > 0) || nameBook.get(id)?.level || '-';
async function lookUpNames() {
  nameTimer = null;
  const ids = [...nameWaiting].filter(id => !nameBook.get(id)?.name); nameWaiting.clear();
  for (const part of chunks(ids, 30)) {
    try {
      const [users, stats] = await Promise.all([fb.getDocs(fb.query(col('users'), fb.where(fb.documentId(), 'in', part))), fb.getDocs(fb.query(col('stats_players'), fb.where(fb.documentId(), 'in', part)))]);
      stats.docs.forEach(d => learn(d.id, d.data())); users.docs.forEach(d => learn(d.id, d.data()));
      part.forEach(id => { if (!nameBook.get(id)?.name) nameFailed.add(id); });
    } catch (e) { console.warn('names', e); }
  }
}
let nameSoon = null;
function nameChanged() { if (!nameSoon) nameSoon = setTimeout(() => { nameSoon = null; nameSubs.forEach(fn => { try { fn(); } catch (e) { console.warn(e); } }); }, 200); }
/** Calls fn whenever new names arrive; returns the stop. */
const onNames = fn => { nameSubs.add(fn); return () => nameSubs.delete(fn); };
const docs = async q => (await fb.getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
const count = async q => { try { return (await fb.getCountFromServer(q)).data().count; } catch (e) { quotaHit(e); console.warn(e); return null; } };
async function logDo(action, detail) {
  try { await fb.addDoc(col('admin_log'), { action, detail: String(detail).slice(0, 300), by: me.email || me.uid, at: fb.serverTimestamp() }); } catch (e) { console.warn('log', e); }
}
/** Pulls 8-digit ids out of what was typed: "1234 5678, 87654321" and one per line both work. */
function parseIds(text) {
  const ids = new Set(), bad = [];
  for (const part of String(text).split(/[,;\n]+/)) {
    const digits = part.replace(/[\s-]/g, '');
    if (!digits) continue;
    if (/^\d+$/.test(digits) && digits.length % 8 === 0) {
      for (let i = 0; i < digits.length; i += 8) { const id = digits.slice(i, i + 8); (ID_RE.test(id) ? ids : { add: x => bad.push(x) }).add(id); }
    } else bad.push(part.trim());
  }
  return { ids: [...ids], bad };
}
async function names(ids) {
  const map = {};
  await Promise.all([...new Set(ids)].slice(0, 200).map(async id => { try { const s = await fb.getDoc(ref('users', id)); if (s.exists()) map[id] = s.data(); } catch { /* shown as unknown */ } }));
  return map;
}
async function inBatches(list, each) {
  for (let i = 0; i < list.length; i += 400) {
    const b = fb.writeBatch(db);
    list.slice(i, i + 400).forEach(x => each(b, x));
    await b.commit();
  }
}
const head = (title, line, right) => h('div.head', {}, h('div', {}, h('h1', {}, title), line ? h('p', {}, line) : null), right || null);
const loading = () => h('div.loading', {}, 'Loading...');
const empty = text => h('div.empty', {}, text);
function field(label, input, hint) { return h('label.f', {}, h('span', {}, label, hint ? h('small', {}, `  ${hint}`) : null), input); }

// ------------------------------------------------------------------ first run, login, not an admin
function readConfig() { try { const c = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null'); return c && c.projectId === PROJECT && c.apiKey ? c : null; } catch { return null; } }
function parseConfig(text) {
  const get = k => (String(text).match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`)) || [])[1];
  const c = { apiKey: get('apiKey'), authDomain: get('authDomain'), projectId: get('projectId'), storageBucket: get('storageBucket'), messagingSenderId: get('messagingSenderId'), appId: get('appId') };
  if (!c.apiKey || !c.projectId) throw new Error('No apiKey or projectId found. Paste the whole firebaseConfig.');
  if (c.projectId !== PROJECT) throw new Error(`This config is for the project "${c.projectId}". The game's project is ${PROJECT}.`);
  c.authDomain = c.authDomain || `${PROJECT}.firebaseapp.com`;
  return c;
}
function setupScreen() {
  const box = h('textarea', { rows: 8, placeholder: 'const firebaseConfig = {\n  apiKey: "...",\n  authDomain: "...",\n  projectId: "fart2-d0d9f",\n  ...\n};', 'aria-label': 'Firebase config' });
  root.replaceChildren(h('div.center', {}, h('div.auth', {},
    h('img', { src: 'assets/logo.png', alt: 'Hippo Raft Rush' }), h('h1', {}, 'First-time setup'),
    h('ol.steps', {},
      h('li', {}, 'In the Firebase console, open ', h('b', {}, 'Project settings'), '.'),
      h('li', {}, 'Under ', h('b', {}, 'Your apps'), ', add a ', h('b', {}, 'Web </>'), ' app (name: Admin Panel).'),
      h('li', {}, 'Copy the whole ', h('b', {}, 'firebaseConfig'), ' it shows and paste it here.')),
    box, h('button.btn.go.big', { onclick: () => { try { localStorage.setItem(CONFIG_KEY, JSON.stringify(parseConfig(box.value))); start(); } catch (e) { toast(e.message, true); } } }, 'SAVE'),
    h('p.faint', {}, 'Saved in this browser only. The config holds no password.'))));
}
function loginScreen() {
  root.replaceChildren(h('div.center', {}, h('div.auth', {},
    h('img', { src: 'assets/logo.png', alt: 'Hippo Raft Rush' }), h('h1', {}, 'Admin Panel'),
    h('p.muted', { style: 'text-align:center' }, 'Sign in with your Google account.'),
    h('button.btn.gold.big', { onclick: act(async () => {
      const provider = new fb.GoogleAuthProvider(); provider.setCustomParameters({ prompt: 'select_account' });
      await fb.signInWithPopup(auth, provider);
    }) }, 'LOGIN WITH GOOGLE'),
    emulator ? h('button.btn', { id: 'emuLogin', onclick: act(() => fb.signInWithCredential(auth, fb.GoogleAuthProvider.credential(JSON.stringify({ sub: new URLSearchParams(location.search).get('emu') || 'admin1', email: `${new URLSearchParams(location.search).get('emu') || 'admin1'}@example.com`, email_verified: true })))) }, 'Emulator login') : null,
    h('button.btn.small.ghost', { onclick: async () => { if (await ask({ title: 'Change the Firebase config?', yes: 'Change' })) { localStorage.removeItem(CONFIG_KEY); location.reload(); } } }, 'Change Firebase config'))));
}
function notAdminScreen() {
  const copy = h('button.btn.small', { onclick: act(async () => { await navigator.clipboard.writeText(me.uid); toast('Copied!'); }) }, icon('copy'), 'Copy');
  root.replaceChildren(h('div.center', {}, h('div.auth', {},
    h('img', { src: 'assets/logo.png', alt: 'Hippo Raft Rush' }), h('h1', {}, 'One last step'),
    h('p.muted', {}, 'This Google account is not an admin yet. Do this once in Firebase:'),
    h('div.code', {}, h('code', {}, me.uid), copy),
    h('ol.steps', {},
      h('li', {}, 'Open Firebase console > ', h('b', {}, 'Firestore Database'), '.'),
      h('li', {}, 'Press ', h('b', {}, '+ Start collection'), '. Collection ID: ', h('b', {}, 'admins')),
      h('li', {}, 'Paste the code above as the Document ID.'),
      h('li', {}, 'Field: ', h('b', {}, 'role'), ' (string) = ', h('b', {}, 'owner'), '. Save.')),
    h('button.btn.go.big', { onclick: () => location.reload() }, 'DONE, CHECK AGAIN'),
    h('button.btn.ghost', { onclick: () => fb.signOut(auth) }, 'Use another account'))));
}

// ------------------------------------------------------------------ purchases, active players, retention
// The game writes one purchases/{order} document per Google order (HIPPO PASS, Pearl packs), once, with the price Google
// showed that phone. Live: a new purchase shows up the moment it lands. A pass bought before the game reported purchases
// appears (marked RESTORED) when its owner next opens the updated game.
const money = (amount, cur) => {
  const n = Number(amount) || 0;
  try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: cur || 'INR', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); } catch { return `${cur || ''} ${n.toLocaleString('en-IN')}`.trim(); }
};
const sumBy = (rows, cur) => rows.filter(r => (r.currency || 'INR') === cur).reduce((s, r) => s + (Number(r.amount) || 0), 0);
async function purchases(v, live, onLeave) {
  const stops = []; onLeave(() => stops.splice(0).forEach(s => { try { s(); } catch { /* gone */ } }));
  const tiles = h('div.stats'), chartBox = h('div.card.stack', {}, loading()), buyersBox = h('div.card.stack', {}, loading()), listBox = h('div.card.stack', {}, loading());
  const activeBox = h('div.card.stack', {}, loading()), retBox = h('div.card.stack', {}, loading());
  v.replaceChildren(head('Purchases', 'Who bought HIPPO PASS and Pearls, for how much, and how many players stay. Live.', h('span.livepill', {}, h('i'), 'LIVE')),
    tiles, h('div.two', { style: 'margin-bottom:16px' }, chartBox, buyersBox), listBox,
    h('h2', { style: 'margin:28px 0 14px' }, 'Active players & retention'), h('div.two', {}, activeBox, retBox));

  // ---------------------------------------------------------------- the purchases, live
  let rows = [], tab = 'all', search = '';
  const searchBox = h('input', { type: 'search', placeholder: 'Search name, ID or order', 'aria-label': 'Search purchases', oninput: e => { search = e.target.value.trim().toLowerCase(); drawList(); } });
  const tabsEl = h('div.tabs', { style: 'margin:0' });
  const listBody = h('div.scroll.tall');
  listBox.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Every purchase'), h('div.row', {}, tabsEl, h('div', { style: 'width:min(240px,100%)' }, searchBox),
    h('button.btn.small', { onclick: () => { if (!rows.length) return toast('No purchases yet.', true); csv([['Time', 'Player', 'ID', 'Item', 'Pearls', 'Price', 'Amount', 'Currency', 'Country', 'Version', 'Order', 'Restored'], ...shown().map(r => [whenText(Math.floor(r.at / 1000)), nameOf(r.uid, r.name), r.uid, itemName(r), r.pearls || '', r.price, r.amount, r.currency, countryName(r.country), r.version, r.order, r.restored])], 'hippo-purchases'); } }, 'Export CSV'))), listBody);
  const itemName = r => r.kind === 'pass' ? 'HIPPO PASS' : `${num(r.pearls)} Pearls`;
  const shown = () => rows.filter(r => (tab === 'all' || r.kind === tab) && (!search || `${nameOf(r.uid, r.name)} ${r.uid} ${r.order}`.toLowerCase().includes(search)));
  function drawList() {
    const counts = { all: rows.length, pass: rows.filter(r => r.kind === 'pass').length, pearls: rows.filter(r => r.kind === 'pearls').length };
    tabsEl.replaceChildren(...[['all', 'All'], ['pass', 'Hippo Pass'], ['pearls', 'Pearls']].map(([k, l]) => h('button.tab', { class: tab === k ? 'on' : '', onclick: () => { tab = k; drawList(); } }, `${l} (${num(counts[k])})`)));
    const list = shown();
    listBody.replaceChildren(list.length ? h('table', {}, h('thead', {}, h('tr', {}, ['When', 'Player', 'Item', 'Price', 'Country', 'Version', 'Order'].map(x => h('th', {}, x)))),
      h('tbody', {}, list.slice(0, 300).map(r => h('tr.link', { onclick: () => go('players', { id: r.uid }) },
        h('td', {}, h('div', {}, whenText(Math.floor(r.at / 1000))), h('div.faint', {}, seenText(Math.floor(r.at / 1000)))),
        h('td', {}, h('div.name', {}, nameOf(r.uid, r.name)), h('div.faint.mono', {}, showId(r.uid))),
        h('td', {}, h('span.tag', { class: r.kind === 'pass' ? 'y' : 'b' }, itemName(r)), r.restored === 'yes' ? h('span.tag', { style: 'margin-left:6px', title: 'Bought before the game reported purchases' }, 'RESTORED') : null),
        h('td.mono', {}, r.amount ? money(r.amount, r.currency) : (r.price || '-')),
        h('td', {}, `${flag(r.country)} ${countryName(r.country)}`), h('td.mono', {}, r.version ? `v${r.version}` : '-'),
        h('td.mono.faint', { style: 'max-width:180px;overflow:hidden;text-overflow:ellipsis' }, r.order || '-'))))) : empty(rows.length ? 'Nothing matches.' : 'No purchases yet. They appear here the moment a player buys.'));
  }
  function drawTotals() {
    const curs = [...new Set(rows.map(r => r.currency || 'INR'))].sort((a, b) => rows.filter(r => (r.currency || 'INR') === b).length - rows.filter(r => (r.currency || 'INR') === a).length);
    const cur = curs[0] || 'INR', nowMs = Date.now(), day = dayKey();
    const fresh = rows.filter(r => r.restored !== 'yes');   // revenue counts purchases made since the game reports them
    const inDays = n => fresh.filter(r => nowMs - r.at <= n * 86400000);
    const today = fresh.filter(r => String(r.day) === day);
    const payers = new Set(rows.map(r => r.uid)).size, passOwners = new Set(rows.filter(r => r.kind === 'pass').map(r => r.uid)).size;
    const allSum = sumBy(fresh, cur);
    const tile = (label, value, sub, c) => h('div.stat.flat', { style: `--c:${c}` }, h('b', {}, value), h('span', {}, label), sub ? h('small', {}, sub) : null);
    const other = curs.slice(1).map(c => money(sumBy(fresh, c), c)).join(' + ');
    tiles.replaceChildren(
      tile('Revenue today', money(sumBy(today, cur), cur), `${num(today.length)} purchases`, 'var(--gold)'),
      tile('Last 7 days', money(sumBy(inDays(7), cur), cur), `${num(inDays(7).length)} purchases`, 'var(--gold)'),
      tile('Last 30 days', money(sumBy(inDays(30), cur), cur), `${num(inDays(30).length)} purchases`, 'var(--gold)'),
      tile('All time', money(allSum, cur), other ? `+ ${other}` : `${num(fresh.length)} purchases`, 'var(--gold)'),
      tile('Hippo Pass owners', num(passOwners), `${num(rows.filter(r => r.kind === 'pass' && r.restored !== 'yes').length)} bought since tracking`, 'var(--green)'),
      tile('Pearl purchases', num(rows.filter(r => r.kind === 'pearls').length), `${num(rows.filter(r => r.kind === 'pearls').reduce((s, r) => s + (Number(r.pearls) || 0), 0))} Pearls sold`, 'var(--blue)'),
      tile('Paying players', num(payers), payers ? `avg ${money(allSum / payers, cur)} each` : '', 'var(--pink)'),
      tile('Avg purchase', fresh.length ? money(allSum / fresh.length, cur) : '-', 'per purchase', 'var(--purple)'));
    // 30 days of revenue
    const keys = Array.from({ length: 30 }, (_, i) => dayKey(29 - i));
    const days = keys.map(key => { const d = fresh.filter(r => String(r.day) === key && (r.currency || 'INR') === cur); return { key, t: { amount: d.reduce((s, r) => s + (Number(r.amount) || 0), 0), n: d.length } }; });
    chartBox.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Revenue, last 30 days'), h('span.faint', {}, `${cur} · today's bar is live`)),
      dayChart(days, { name: 'Revenue', get: t => t.amount, text: x => money(x, cur), axis: x => money(Math.round(x), cur) }));
    // the biggest spenders
    const by = new Map();
    for (const r of rows) { const b = by.get(r.uid) || { uid: r.uid, name: r.name, spent: 0, n: 0, pass: false, cur: r.currency || 'INR' }; if ((r.currency || 'INR') === cur && r.restored !== 'yes') b.spent += Number(r.amount) || 0; b.n++; b.pass = b.pass || r.kind === 'pass'; by.set(r.uid, b); }
    const top = [...by.values()].sort((a, b) => b.spent - a.spent || b.n - a.n).slice(0, 12);
    buyersBox.replaceChildren(h('h2', {}, 'Top buyers'), top.length ? h('div.list', {}, top.map((b, i) => h('button.item.linkrow', { onclick: () => go('players', { id: b.uid }) },
      h('span.faint.mono', { style: 'width:22px' }, String(i + 1)), avatar(nameOf(b.uid, b.name)),
      h('div.grow', {}, h('div.name', {}, nameOf(b.uid, b.name)), h('div.faint', {}, `${num(b.n)} purchase${b.n > 1 ? 's' : ''}${b.pass ? ' · HIPPO PASS' : ''}`)),
      h('b.mono', {}, money(b.spent, cur))))) : empty('No buyers yet.'));
  }
  stops.push(fb.onSnapshot(fb.query(col('purchases'), fb.orderBy('at', 'desc'), fb.limit(2000)), snap => {
    if (!live()) return;
    rows = snap.docs.map(d => { const x = d.data(); learn(x.uid, x); return { id: d.id, ...x, at: Number(x.at) || 0 }; });
    drawTotals(); drawList();
  }, e => {
    const msg = /permission/i.test(String(e && (e.code || e.message))) ? 'The new Firestore rules are not published yet. Publish firestore.rules from this update (see UPDATE_GUIDE.txt), then refresh.' : friendly(e);
    [chartBox, buyersBox, listBox].forEach(b => b.replaceChildren(h('div.note.warn', {}, msg)));
    tiles.replaceChildren();
  }));
  onLeave(onNames(() => { if (live()) { drawTotals(); drawList(); } }));

  // ---------------------------------------------------------------- active players: today, 7 days, this month
  async function readActive() { try { await readActiveNow(); } catch (e) { console.warn(e); if (live()) activeBox.replaceChildren(h('h2', {}, 'Active players'), h('p.faint', {}, friendly(e))); } }
  async function readActiveNow() {
    // counted on the server (a read per 1,000 players): today's players, everyone who reported in the last 7 days, this month
    const [dau, wau, mau] = await Promise.all([count(col(`stats_days/${dayKey()}/players`)), count(fb.query(col('stats_players'), fb.where('lastAt', '>=', nowSec() - 7 * 86400))), count(col(`stats_months/${dayKey().slice(0, 6)}/players`))]);
    const t = await dayTotals(dayKey(), true), y = await dayTotals(dayKey(1), true).catch(() => null);
    if (!live()) return;
    const stick = mau ? Math.round(dau / mau * 100) : 0;
    const box = (label, value, sub) => h('div.mini-stat', {}, h('b', {}, value), h('span', {}, label), sub ? h('small', {}, sub) : null);
    activeBox.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Active players'), h('button.btn.small.ghost', { onclick: () => { activeBox.replaceChildren(loading()); readActive(); } }, 'Refresh')),
      h('div.fields', { style: 'grid-template-columns:repeat(auto-fit,minmax(140px,1fr))' },
        box('Today (DAU)', num(dau), y ? `yesterday ${num(y.players)}` : ''),
        box('Last 7 days (WAU)', num(wau), 'different players'),
        box('This month (MAU)', num(mau), 'since the 1st'),
        box('Stickiness', `${stick}%`, 'DAU ÷ MAU'),
        box('New today', num(t.fresh), dau ? `${Math.round(t.fresh / dau * 100)}% of today` : ''),
        box('Returning today', num(Math.max(0, dau - t.fresh)), 'played before')),
      h('p.faint', {}, 'Active = opened the game and played. Days run on India time, like in the game.'));
  }

  // ---------------------------------------------------------------- retention: of the new players each day, how many came back
  async function readRetention() {
    const marks = [1, 3, 7, 14, 30];
    const cohorts = Array.from({ length: 10 }, (_, i) => dayKey(i + 1));   // the last ten finished days
    const rowsR = await Promise.all(cohorts.map(async key => {
      const base = await dayTotals(key, key >= dayKey(1)).catch(() => null), fresh = base ? base.fresh : 0;
      const back = await Promise.all(marks.map(async m => {
        const ageDays = cohorts.indexOf(key) + 1;
        if (m > ageDays - 1 + 1 || !fresh) return null;   // that day hasn't come yet for this cohort
        const later = dayKey(ageDays - m);
        const n = await count(fb.query(col(`stats_days/${later}/players`), fb.where('firstDay', '==', Number(key))));
        return n === null ? null : Math.round(n / fresh * 100);
      }));
      return { key, fresh, back };
    }));
    if (!live()) return;
    const avg = marks.map((_, j) => { const xs = rowsR.map(r => r.back[j]).filter(x => x !== null && x !== undefined); return xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null; });
    const cell = p => p === null || p === undefined ? h('td.n.faint', {}, '-') : h('td.n.mono', { style: `background:rgba(214,180,122,${Math.min(0.35, p / 100 * 0.6)})` }, `${p}%`);
    retBox.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Retention'), h('button.btn.small.ghost', { onclick: () => { retBox.replaceChildren(loading()); readRetention(); } }, 'Refresh')),
      h('div.fields', { style: 'grid-template-columns:repeat(3,minmax(0,1fr))' },
        h('div.mini-stat', {}, h('b', {}, avg[0] === null ? '-' : `${avg[0]}%`), h('span', {}, 'Day 1'), h('small', {}, 'came back next day')),
        h('div.mini-stat', {}, h('b', {}, avg[2] === null ? '-' : `${avg[2]}%`), h('span', {}, 'Day 7'), h('small', {}, 'came back after a week')),
        h('div.mini-stat', {}, h('b', {}, avg[4] === null ? '-' : `${avg[4]}%`), h('span', {}, 'Day 30'), h('small', {}, 'came back after a month'))),
      h('div.scroll', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'New on'), h('th.n', {}, 'New'), marks.map(m => h('th.n', {}, `D${m}`)))),
        h('tbody', {}, rowsR.map(r => h('tr', {}, h('td', {}, dayLabel(r.key)), h('td.n.mono', {}, num(r.fresh)), r.back.map(cell)))))),
      h('p.faint', {}, 'Each row: the players who first played that day, and the share of them who played again 1, 3, 7, 14 and 30 days later. Averages above use every row that has the day.'));
  }
  readActive(); readRetention();
}

// ------------------------------------------------------------------ earnings: ads (estimated from eCPM) + purchases
// The game counts every ad it shows (by type, per player and per day). Earnings from ads are an estimate: those counts times
// the eCPM (what 1,000 ads pay, from AdMob) set below, kept in config/earnings for every admin. Purchases come from the
// purchases collection. AdMob and Play Console stay the official numbers.
const AD_TYPES = [['rewarded', 'Rewarded'], ['interstitial', 'Interstitial'], ['banner', 'Banner'], ['native', 'Native']];
const DEFAULT_ECPM = { rewarded: 60, interstitial: 40, banner: 5, native: 15, currency: 'INR' };
const adEarn = (t, e) => AD_TYPES.reduce((s, [k]) => s + (Number(t[k]) || 0) * (Number(e[k]) || 0) / 1000, 0);
async function earnings(v, live, onLeave) {
  const stops = []; onLeave(() => stops.splice(0).forEach(s => { try { s(); } catch { /* gone */ } }));
  let ecpm = { ...DEFAULT_ECPM }, days = [], allAds = null, buys = [], buysOk = true;
  const tiles = h('div.stats'), setBox = h('div.card.stack'), chartBox = h('div.card.stack', {}, loading()), arpuBox = h('div.card.stack', {}, loading());
  const geoBox = h('div.card.stack', {}, loading()), reportBox = h('div.card.stack');
  v.replaceChildren(head('Earnings', 'Ads (estimated from your eCPM) plus purchases: per day, per player and per country.', h('span.livepill', {}, h('i'), 'LIVE')),
    tiles, h('div.two', { style: 'margin-bottom:16px' }, chartBox, setBox), h('div.two', { style: 'margin-bottom:16px' }, arpuBox, reportBox), geoBox);
  const cur = () => ecpm.currency || 'INR';
  const m = x => money(x, cur());

  // ---------------------------------------------------------------- eCPM settings
  function drawSettings() {
    const inputs = AD_TYPES.map(([k, l]) => [k, h('input', { type: 'number', min: 0, step: '0.01', inputmode: 'decimal', value: ecpm[k], 'aria-label': `${l} eCPM` }), l]);
    const curIn = h('input', { value: cur(), maxlength: 3, 'aria-label': 'Currency', style: 'text-transform:uppercase' });
    setBox.replaceChildren(h('h2', {}, 'Your eCPM'), h('p.faint', {}, 'What 1,000 ads of each type pay you. Find it in AdMob > Reports (eCPM per ad format). Saved for every admin.'),
      h('div.fields', { style: 'grid-template-columns:repeat(2,minmax(0,1fr))' }, ...inputs.map(([, el, l]) => h('label.f', {}, h('span', {}, `${l} (per 1,000)`), el)), h('label.f', {}, h('span', {}, 'Currency'), curIn)),
      h('button.btn.go', { onclick: act(async () => {
        const next = { currency: (curIn.value.trim().toUpperCase() || 'INR').slice(0, 3) };
        for (const [k, el] of inputs) { const n = Number(el.value); if (!(n >= 0) || n > 100000) return toast('eCPM must be a number from 0 to 100000.', true); next[k] = Math.round(n * 100) / 100; }
        await fb.setDoc(ref('config', 'earnings'), next, { merge: true }); ecpm = { ...ecpm, ...next };
        await logDo('eCPM saved', AD_TYPES.map(([k, l]) => `${l} ${next[k]}`).join(', ') + ` ${next.currency}`); toast('Saved'); drawAll();
      }) }, 'Save eCPM'));
  }

  // ---------------------------------------------------------------- the numbers
  const buysOn = key => buys.filter(r => String(r.day) === key && r.restored !== 'yes' && (r.currency || 'INR') === cur());
  const buySum = list => list.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const dayRow = d => { const ads = adEarn(d.t, ecpm), b = buysOn(d.key), bs = buySum(b); return { ...d, ads, buys: bs, nBuys: b.length, total: ads + bs }; };
  function drawAll() {
    if (!days.length) return;
    const rows = days.map(dayRow), today = rows[rows.length - 1], month = rows.filter(r => r.key.slice(0, 6) === dayKey().slice(0, 6));
    const last = n => rows.slice(-n), sum = (list, f) => list.reduce((s, r) => s + r[f], 0);
    const allAdE = allAds ? adEarn(allAds, ecpm) : null, allBuy = buySum(buys.filter(r => r.restored !== 'yes' && (r.currency || 'INR') === cur()));
    const tile = (label, value, sub, c) => h('div.stat.flat', { style: `--c:${c}` }, h('b', {}, value), h('span', {}, label), sub ? h('small', {}, sub) : null);
    tiles.replaceChildren(
      tile('Today', m(today.total), `ads ${m(today.ads)} · buys ${m(today.buys)}`, 'var(--gold)'),
      tile('Last 7 days', m(sum(last(7), 'total')), `ads ${m(sum(last(7), 'ads'))} · buys ${m(sum(last(7), 'buys'))}`, 'var(--gold)'),
      tile('Last 30 days', m(sum(last(30), 'total')), `ads ${m(sum(last(30), 'ads'))} · buys ${m(sum(last(30), 'buys'))}`, 'var(--gold)'),
      tile('This month', m(sum(month, 'total')), `ads ${m(sum(month, 'ads'))} · buys ${m(sum(month, 'buys'))}`, 'var(--gold)'),
      tile('All time', allAdE === null ? '-' : m(allAdE + allBuy), allAdE === null ? '' : `ads ${m(allAdE)} · buys ${m(allBuy)}`, 'var(--green)'),
      tile('Ads today', num(adsOf(today.t)), `${m(today.ads)} estimated`, 'var(--blue)'));
    drawChart(rows); drawArpu(rows);
  }
  let chartMetric = 'total';
  function drawChart(rows) {
    const M = { total: ['Total', r => r.total], ads: ['Ads', r => r.ads], buys: ['Purchases', r => r.buys] };
    const list = rows.slice(-30).map(r => ({ key: r.key, t: r }));
    chartBox.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Earnings, last 30 days'),
      h('div.tabs', { style: 'margin:0' }, Object.entries(M).map(([k, [l]]) => h('button.tab', { class: chartMetric === k ? 'on' : '', onclick: () => { chartMetric = k; drawChart(rows); } }, l)))),
      dayChart(list, { name: M[chartMetric][0], get: M[chartMetric][1], text: x => m(x), axis: x => m(Math.round(x)) }),
      h('p.faint', {}, `Ads are estimated: ad count × your eCPM ÷ 1,000. ${buysOk ? '' : 'Purchases need the new Firestore rules (see Purchases).'}`));
  }
  let mau = null;
  function drawArpu(rows) {
    const today = rows[rows.length - 1], last30 = rows.slice(-30);
    const e30 = last30.reduce((s, r) => s + r.total, 0), players30 = last30.reduce((s, r) => s + r.t.players, 0);
    const payers = new Set(buys.filter(r => r.restored !== 'yes').map(r => r.uid)).size, paid = buySum(buys.filter(r => r.restored !== 'yes' && (r.currency || 'INR') === cur()));
    const box = (label, value, sub) => h('div.mini-stat', {}, h('b', {}, value), h('span', {}, label), sub ? h('small', {}, sub) : null);
    arpuBox.replaceChildren(h('h2', {}, 'Per player'),
      h('div.fields', { style: 'grid-template-columns:repeat(auto-fit,minmax(150px,1fr))' },
        box('Per player today', today.t.players ? m(today.total / today.t.players) : '-', `ARPDAU · ${num(today.t.players)} players`),
        box('Per player-day (30 days)', players30 ? m(e30 / players30) : '-', 'average day'),
        box('Per player this month', mau ? m(rows.filter(r => r.key.slice(0, 6) === dayKey().slice(0, 6)).reduce((s, r) => s + r.total, 0) / mau) : '-', `ARPU · ${num(mau)} players`),
        box('Per paying player', payers ? m(paid / payers) : '-', `ARPPU · ${num(payers)} payers`),
        box('Ads per player today', today.t.players ? (adsOf(today.t) / today.t.players).toFixed(1) : '-', 'all types'),
        box('Ad share of earnings', e30 ? `${Math.round(last30.reduce((s, r) => s + r.ads, 0) / e30 * 100)}%` : '-', 'last 30 days')),
      h('p.faint', {}, 'ARPDAU: earnings per player who played that day. ARPU: per player this month. ARPPU: purchases per player who paid.'));
  }

  // ---------------------------------------------------------------- by country (all time): every player's ads, plus purchases
  // Per country, all time. Fast way: counted and summed by Firebase (needs 4 small indexes, links shown once).
  // Until those exist: a live listener on the most recent 10,000 players, added up here (updates as players play).
  let geoFixes = [], geoMode = '', geoStop = null;
  async function serverGeo() {
    const all = (await fb.getDocs(col('stats_all'))).docs.filter(d => d.id.startsWith('c_')).map(d => ({ c: d.id.slice(2), n: Number(d.data().n) || 0 }))
      .sort((a, b) => b.n - a.n).slice(0, 30);
    if (!all.length) return null;   // no country list yet: add them up from the players instead
    const fixes = new Set(); let failed = false;
    const groups = await Promise.all(all.map(async ({ c }) => {
      const q = fb.query(col('stats_players'), fb.where('country', '==', c));
      const players = await count(q);
      const sums = await Promise.all(AD_TYPES.map(([k]) => fb.getAggregateFromServer(q, { v: fb.sum(k) }).then(r => r.data().v || 0).catch(e => {
        failed = true; const u = String(e && e.message || '').match(/https:\/\/console\.firebase\.google\.com\S+/); if (u) fixes.add(u[0].replace(/[).,]+$/, '')); return 0;
      })));
      const g = { c, players: players || 0 }; AD_TYPES.forEach(([k], i) => { g[k] = sums[i]; }); return g;
    }));
    if (failed) { geoFixes = [...fixes]; return null; }
    geoFixes = []; return groups;
  }
  function listenGeo() {
    if (geoStop) return;
    geoMode = 'live';
    geoStop = fb.onSnapshot(fb.query(col('stats_players'), fb.orderBy('lastAt', 'desc'), fb.limit(10000)), snap => {
      if (!live()) return;
      const by = new Map();
      for (const d of snap.docs) { const x = d.data(), c = x.country || 'XX', g = by.get(c) || { c, players: 0, rewarded: 0, interstitial: 0, banner: 0, native: 0 };
        g.players++; for (const [k] of AD_TYPES) g[k] += Number(x[k]) || 0; by.set(c, g); }
      geoData = [...by.values()]; geoCapped = snap.size >= 10000; drawGeo();
    }, e => geoBox.replaceChildren(h('div.note.danger', {}, friendly(e))));
    stops.push(() => { if (geoStop) geoStop(); geoStop = null; });
  }
  let geoCapped = false;
  async function readGeo() {
    if (geoMode === 'live') return;   // the listener keeps it up to date
    // up to 10,000 players: every player, live and exact. Beyond that: counted by Firebase, refreshed every minute.
    const everyone = await count(col('stats_players'));
    if (!live()) return;
    if (everyone !== null && everyone <= 10000) { listenGeo(); return; }
    let groups = null;
    try { groups = await serverGeo(); } catch (e) { console.warn('geo', e); }
    if (!live()) return;
    if (!groups) { listenGeo(); return; }
    geoMode = 'server'; geoData = groups; drawGeo();
  }
  let geoData = null;
  function drawGeo(docs = geoData) {
    if (!docs) return;
    const by = new Map();
    for (const p of docs) {
      const c = p.c || 'XX', g = by.get(c) || { c, players: 0, ads: 0, adE: 0, buys: 0, buyE: 0 };
      g.players += p.players; g.ads += adsOf(p); g.adE += adEarn(p, ecpm); by.set(c, g);
    }
    for (const r of buys) if (r.restored !== 'yes' && (r.currency || 'INR') === cur()) { const c = r.country || 'XX', g = by.get(c) || { c, players: 0, ads: 0, adE: 0, buys: 0, buyE: 0 }; g.buys++; g.buyE += Number(r.amount) || 0; by.set(c, g); }
    const list = [...by.values()].map(g => ({ ...g, total: g.adE + g.buyE })).sort((a, b) => b.total - a.total);
    const most = Math.max(1, ...list.map(g => g.total));
    geoBox.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Earnings by country'), h('span.row', {}, h('span.livepill', {}, h('i'), 'LIVE'), h('span.faint', {}, geoMode === 'live' ? `all time · ${num(docs.reduce((t, g) => t + g.players, 0))} players${geoCapped ? ' (the 10,000 most recent)' : ''}` : `all time · ${num(docs.reduce((t, g) => t + g.players, 0))} players in the top ${docs.length} countries`))),
      ...(geoMode === 'live' && geoFixes.length ? [h('div.note', {}, h('b', {}, 'Optional, for 10,000+ players: '), 'open each link once and press Create (Firebase builds a small index in a few minutes). Then this table counts every player and reads much less.', h('div.chips', { style: 'margin-top:8px' }, geoFixes.map((u, i) => h('a.btn.small', { href: u, target: '_blank', rel: 'noopener' }, `Create index ${i + 1}`))))] : []),
      list.length ? h('div.scroll', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Country'), ['Players', 'Ads', 'Ad earnings', 'Purchases', 'Purchase earnings', 'Total', 'Per player'].map(x => h('th.n', {}, x)), h('th', {}, ''))),
        h('tbody', {}, list.slice(0, 40).map(g => h('tr', {}, h('td', {}, `${flag(g.c)} ${countryName(g.c)}`), h('td.n.mono', {}, num(g.players)), h('td.n.mono', {}, num(g.ads)), h('td.n.mono', {}, m(g.adE)),
          h('td.n.mono', {}, num(g.buys)), h('td.n.mono', {}, m(g.buyE)), h('td.n.mono', {}, h('b', {}, m(g.total))), h('td.n.mono', {}, g.players ? m(g.total / g.players) : '-'),
          h('td', { style: 'width:22%;min-width:90px' }, h('div.track', {}, h('i', { style: `width:${Math.max(g.total / most * 100, 1)}%` })))))))) : empty('No data yet.'));
  }

  // ---------------------------------------------------------------- daily report (CSV)
  async function reportRows(keys) {
    const out = [];
    for (const key of keys) {
      const t = (days.find(d => d.key === key) || {}).t || await dayTotals(key, key === dayKey()).catch(() => ({ ...EMPTY_DAY }));
      const b = buys.filter(r => String(r.day) === key && r.restored !== 'yes'), bs = buySum(b.filter(r => (r.currency || 'INR') === cur())), ae = adEarn(t, ecpm);
      let d1 = '';
      if (key < dayKey() && t.fresh) { const n = await count(fb.query(col(`stats_days/${nextDay(key)}/players`), fb.where('firstDay', '==', Number(key)))); if (n !== null) d1 = `${Math.round(n / t.fresh * 100)}%`; }
      out.push([`${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6)}`, t.players, t.fresh, Math.max(0, t.players - t.fresh), (t.seconds / 3600).toFixed(1), t.players ? Math.round(t.seconds / t.players / 60) : 0, t.sessions, t.races,
        t.rewarded, t.interstitial, t.banner, t.native, adsOf(t), ae.toFixed(2), b.length, b.filter(r => r.kind === 'pass').length, b.filter(r => r.kind === 'pearls').length, bs.toFixed(2), (ae + bs).toFixed(2), t.players ? ((ae + bs) / t.players).toFixed(2) : '0', d1]);
    }
    return [['Date', 'Players', 'New players', 'Returning players', 'Hours played', 'Avg minutes per player', 'Sessions', 'Races', 'Rewarded ads', 'Interstitial ads', 'Banner ads', 'Native ads', 'Ads total',
      `Ad earnings est (${cur()})`, 'Purchases', 'Hippo Pass sold', 'Pearl packs sold', `Purchase earnings (${cur()})`, `Total earnings (${cur()})`, `Per player (${cur()})`, 'Day 1 retention'], ...out];
  }
  const nextDay = key => { const d = new Date(Date.UTC(+key.slice(0, 4), +key.slice(4, 6) - 1, +key.slice(6) + 1)); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`; };
  function drawReport() {
    const pick = h('input', { type: 'date', value: `${dayKey().slice(0, 4)}-${dayKey().slice(4, 6)}-${dayKey().slice(6)}`, max: `${dayKey().slice(0, 4)}-${dayKey().slice(4, 6)}-${dayKey().slice(6)}`, 'aria-label': 'Report day' });
    reportBox.replaceChildren(h('h2', {}, 'Daily report'), h('p.faint', {}, 'Everything for a day in one CSV file: players, new and returning, time played, races, every ad type, estimated ad earnings, purchases, total, per player and Day 1 retention. Opens in Excel or Google Sheets.'),
      h('label.f', {}, h('span', {}, 'Day'), pick),
      h('div.row', {},
        h('button.btn.go', { onclick: act(async () => { const key = pick.value.replace(/-/g, ''); if (!/^\d{8}$/.test(key)) return toast('Pick a day.', true); csv(await reportRows([key]), `hippo-report-${key}`); }) }, 'Download this day'),
        h('button.btn', { onclick: act(async () => { csv(await reportRows(Array.from({ length: 30 }, (_, i) => dayKey(29 - i))), 'hippo-report-30-days'); }) }, 'Last 30 days')));
  }

  // ---------------------------------------------------------------- go: settings, days, purchases (live), all-time ads
  try { const s = await fb.getDoc(ref('config', 'earnings')); if (s.exists()) ecpm = { ...ecpm, ...s.data() }; } catch (e) { console.warn(e); }
  if (!live()) return;
  drawSettings(); drawReport();
  stops.push(fb.onSnapshot(fb.query(col('purchases'), fb.orderBy('at', 'desc'), fb.limit(5000)), snap => {
    if (!live()) return; buysOk = true; buys = snap.docs.map(d => ({ ...d.data(), at: Number(d.data().at) || 0 })); drawAll(); drawGeo();
  }, () => { buysOk = false; buys = []; drawAll(); }));
  const keys = Array.from({ length: 31 }, (_, i) => dayKey(30 - i));
  const got = await Promise.all(keys.map(k => dayTotals(k, k >= dayKey(1)).catch(() => ({ ...EMPTY_DAY }))));
  days = keys.map((key, i) => ({ key, t: got[i] }));
  [allAds, mau] = await Promise.all([totals('stats_players').catch(() => null), count(col(`stats_months/${dayKey().slice(0, 6)}/players`))]);
  if (!live()) return;
  drawAll(); readGeo();
  // today keeps moving: the game reports every minute
  const timer = setInterval(async () => {
    if (!live()) return;
    const t = await dayTotals(dayKey(), true).catch(() => null);
    if (t && days.length && days[days.length - 1].key === dayKey()) { days[days.length - 1].t = t; drawAll(); }
    if (geoMode === 'server' && !document.hidden) readGeo();
  }, 60000);
  onLeave(() => clearInterval(timer));
}

// ------------------------------------------------------------------ health alerts (dashboard)
// Checks the game's own numbers for trouble and says it in a line: players down against the same half hour yesterday, ads per
// hour of play falling (ads not loading), many players on an old version, no purchase for days. Nothing to change in the game.
const minuteKeyIST = ms => { const d = new Date(ms + IST); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}`; };
/** The sum of stats_minutes.players for minute keys from..to (to not included): phones that played, minute by minute. */
async function minuteSum(fromKey, toKey) {
  const q = fb.query(col('stats_minutes'), fb.where(fb.documentId(), '>=', `${fromKey}_0`), fb.where(fb.documentId(), '<', `${toKey}_0`));
  try { return (await fb.getAggregateFromServer(q, { v: fb.sum('players') })).data().v || 0; }
  catch (e) { console.warn('sum, reading instead', e); const s = await fb.getDocs(q); return s.docs.reduce((t, d) => t + (Number(d.data().players) || 0), 0); }
}
async function healthChecks() {
  const out = [], now = Date.now();
  // 1. players: the last 30 minutes against the same 30 minutes yesterday
  try {
    const end = now - 2 * 60000, start = end - 30 * 60000;
    const [t, y] = await Promise.all([minuteSum(minuteKeyIST(start), minuteKeyIST(end)), minuteSum(minuteKeyIST(start - 86400000), minuteKeyIST(end - 86400000))]);
    if (y >= 30 && t < y * 0.6) out.push({ level: 'danger', text: `Players are down ${Math.round((1 - t / y) * 100)}% against this time yesterday.`, hint: 'Check that the game opens and that the servers work. Look at Help & Support for reports.' });
    else if (y >= 30 && t > y * 1.4) out.push({ level: 'good', text: `Players are up ${Math.round((t / y - 1) * 100)}% against this time yesterday.` });
  } catch (e) { console.warn(e); }
  // 2. ads: per hour played today against the last 7 days (per hour, so the time of day does not matter)
  try {
    const [today, ...week] = await Promise.all([dayTotals(dayKey(), true), ...Array.from({ length: 7 }, (_, i) => dayTotals(dayKey(i + 1), i === 0).catch(() => ({ ...EMPTY_DAY })))]);
    const rate = (d, k) => d.seconds > 0 ? (k ? d[k] || 0 : adsOf(d)) / (d.seconds / 3600) : 0;
    const w = addUp(week), hoursToday = today.seconds / 3600;
    if (hoursToday >= 1 && rate(w) > 0) {
      const r = rate(today), avg = rate(w);
      if (r < avg * 0.5) out.push({ level: 'danger', text: `Ads per hour played fell to ${r.toFixed(1)} (usually ${avg.toFixed(1)}).`, hint: 'Ads may not be loading. Check AdMob for warnings or limits. This costs earnings.' });
      for (const [k, l] of [['rewarded', 'rewarded'], ['interstitial', 'interstitial']]) {
        if (hoursToday >= 2 && rate(w, k) >= 1 && !(today[k] > 0)) out.push({ level: 'warn', text: `No ${l} ads shown today (usually ${rate(w, k).toFixed(1)} an hour).`, hint: 'That ad unit may be failing. Check it in AdMob.' });
      }
    }
  } catch (e) { console.warn(e); }
  // 3. old versions among today's players
  try {
    const { rows: vr, newest, total } = await readVersions();
    const old = vr.filter(r => r.v !== '?' && verCmp(r.v, newest) < 0).reduce((t, r) => t + r.n, 0);
    if (total >= 20 && old / total > 0.4) out.push({ level: 'warn', text: `${Math.round(old / total * 100)}% of today's players are on a version older than v${newest}.`, hint: 'Send an update notification, or set a minimum version in Game Settings once the new one is live.' });
  } catch (e) { console.warn(e); }
  // 4. purchases: none for 3 days (only once purchases are being reported)
  try {
    const snap = await fb.getDocs(fb.query(col('purchases'), fb.orderBy('at', 'desc'), fb.limit(1)));
    if (!snap.empty) {
      const last = Number(snap.docs[0].data().at) || 0, daysAgo = Math.floor((now - last) / 86400000);
      if (daysAgo >= 3) out.push({ level: 'warn', text: `No purchase for ${daysAgo} days.`, hint: 'Check that Google Play billing works in the game (try the shop), or run an offer.' });
    }
  } catch { /* rules not published yet: nothing to say */ }
  return out;
}
async function drawHealth(box, live) {
  const checks = await healthChecks();
  if (!live()) return;
  const bad = checks.filter(c => c.level !== 'good');
  box.replaceChildren(h('div.row.between', {}, h('div.row', {}, h('h2', {}, 'Health'), h('span.tag', { class: bad.some(c => c.level === 'danger') ? 'r' : bad.length ? 'y' : 'g' }, bad.some(c => c.level === 'danger') ? 'NEEDS A LOOK' : bad.length ? 'WATCH' : 'ALL GOOD')),
    h('span.faint', {}, `checked ${new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' })} IST`)),
    checks.length ? h('div.stack', { style: 'gap:8px' }, checks.map(c => h(`div.note${c.level === 'danger' ? '.danger' : c.level === 'warn' ? '.warn' : ''}`, {}, h('b', {}, c.text), c.hint ? h('div', { style: 'margin-top:2px;opacity:.85' }, c.hint) : null)))
      : h('p.faint', {}, 'Players, ads, versions and purchases all look normal.'));
}

// ------------------------------------------------------------------ win back: players who played a lot and stopped
async function winback(v, live, onLeave) {
  let minHours = 2, away = 3, buyersOnly = false, rows = [], spent = new Map(), picked = new Set();
  const controls = h('div.card.stack'), box = h('div.card.stack', {}, loading());
  v.replaceChildren(head('Win Back', 'Players who played a lot and then stopped coming. Send them a gift to bring them back.'), controls, box);
  const tabs = (items, now, set) => h('div.tabs', { style: 'margin:0' }, items.map(([k, l]) => h('button.tab', { class: now === k ? 'on' : '', onclick: () => { set(k); load(); } }, l)));
  function drawControls() {
    controls.replaceChildren(h('div.row', { style: 'gap:18px' },
      h('div.stack', { style: 'gap:6px' }, h('span.lab', {}, 'Played at least'), tabs([[1, '1 hour'], [2, '2 hours'], [5, '5 hours'], [10, '10 hours']], minHours, k => { minHours = k; })),
      h('div.stack', { style: 'gap:6px' }, h('span.lab', {}, 'Away for at least'), tabs([[3, '3 days'], [7, '7 days'], [14, '14 days'], [30, '30 days']], away, k => { away = k; })),
      h('div.stack', { style: 'gap:6px' }, h('span.lab', {}, 'Who'), tabs([[false, 'Everyone'], [true, 'Buyers only']], buyersOnly, k => { buyersOnly = k; }))));
  }
  async function load() {
    drawControls(); box.replaceChildren(loading());
    const nowS = nowSec();
    try {
      const [snap, buys] = await Promise.all([
        fb.getDocs(fb.query(col('stats_players'), fb.where('lastAt', '<=', nowS - away * 86400), fb.where('lastAt', '>=', nowS - 90 * 86400), fb.orderBy('lastAt', 'desc'), fb.limit(5000))),
        fb.getDocs(fb.query(col('purchases'), fb.orderBy('at', 'desc'), fb.limit(5000))).catch(() => null)]);
      spent = new Map();
      if (buys) for (const d of buys.docs) { const x = d.data(); if (x.restored === 'yes' && x.kind !== 'pass') continue; const s = spent.get(x.uid) || { amount: 0, cur: x.currency || 'INR', n: 0, pass: false }; s.amount += x.restored === 'yes' ? 0 : Number(x.amount) || 0; s.n++; s.pass = s.pass || x.kind === 'pass'; spent.set(x.uid, s); }
      rows = snap.docs.map(d => { learn(d.id, d.data()); return { id: d.id, ...d.data() }; })
        .filter(r => (Number(r.seconds) || 0) >= minHours * 3600 && (!buyersOnly || spent.has(r.id)))
        .sort((a, b) => (Number(b.seconds) || 0) - (Number(a.seconds) || 0));
      picked = new Set(rows.slice(0, 200).map(r => r.id));
    } catch (e) { box.replaceChildren(h('div.note.danger', {}, friendly(e))); return; }
    if (live()) draw();
  }
  function draw() {
    const sendBtn = h('button.btn.gold', { disabled: !picked.size, onclick: () => {
      const ids = rows.filter(r => picked.has(r.id)).map(r => r.id).slice(0, 200);
      go('gift', { id: ids.join(', '), title: 'We miss you!', message: 'The river misses you, hippo! Here is a gift to get you racing again.', bubbles: 500, push: 'We miss you! A gift is waiting in your mail' });
    } }, icon('gift'), `Send a gift to ${num(Math.min(picked.size, 200))}`);
    const all = h('input', { type: 'checkbox', checked: rows.length > 0 && rows.slice(0, 200).every(r => picked.has(r.id)), 'aria-label': 'Select the first 200', style: 'width:auto', onchange: e => { picked = new Set(e.target.checked ? rows.slice(0, 200).map(r => r.id) : []); draw(); } });
    box.replaceChildren(h('div.row.between', {}, h('div', {}, h('h2', {}, `${num(rows.length)} players to win back`), h('p.faint', {}, `Played ${minHours}+ hours, not seen for ${away}+ days (up to 90). A gift goes to 200 players at a time.`)),
      h('div.row', {}, h('button.btn.small', { onclick: () => { if (!rows.length) return toast('Nobody in this list.', true); csv([['Player', 'ID', 'Hours played', 'Races', 'Level', 'Country', 'Last seen', 'Spent', 'Hippo Pass'], ...rows.map(r => { const s = spent.get(r.id); return [nameOf(r.id, r.name), r.id, ((Number(r.seconds) || 0) / 3600).toFixed(1), r.races || 0, r.level || '', countryName(r.country), whenText(r.lastAt), s ? s.amount : 0, s && s.pass ? 'yes' : 'no']; })], 'hippo-win-back'); } }, 'Export CSV'), sendBtn)),
      rows.length ? h('div.scroll.tall', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, all), ['Player', 'Played', 'Races', 'Level', 'Country', 'Last seen', 'Spent'].map((x, i) => h(i >= 1 && i <= 3 ? 'th.n' : 'th', {}, x)))),
        h('tbody', {}, rows.slice(0, 500).map(r => { const s = spent.get(r.id), box_ = h('input', { type: 'checkbox', checked: picked.has(r.id), style: 'width:auto', 'aria-label': `Select ${nameOf(r.id, r.name)}`, onchange: e => { if (e.target.checked) picked.add(r.id); else picked.delete(r.id); draw(); } });
          return h('tr', {}, h('td', {}, box_), h('td', {}, h('button.linkrow', { style: 'border:0;padding:0', onclick: () => go('players', { id: r.id }) }, h('div.name', {}, nameOf(r.id, r.name)), h('div.faint.mono', {}, showId(r.id)))),
            h('td.n.mono', {}, hours(r.seconds)), h('td.n.mono', {}, num(r.races || 0)), h('td.n.mono', {}, r.level || '-'), h('td', {}, `${flag(r.country)} ${countryName(r.country)}`),
            h('td', {}, seenText(r.lastAt)), h('td', {}, s ? h('span.tag', { class: s.pass ? 'y' : 'b' }, `${s.amount ? money(s.amount, s.cur) : ''}${s.pass ? (s.amount ? ' · ' : '') + 'PASS' : ''}` || `${s.n} buys`) : h('span.faint', {}, '-'))); }))))
        : empty('Nobody here. Everyone who played that much is still coming back.'),
      ...(rows.length > 500 ? [h('p.faint', {}, `Showing the 500 who played most of ${num(rows.length)}. Export CSV has them all.`)] : []));
  }
  onLeave(onNames(() => { if (live() && rows.length) draw(); }));
  load();
}

// ------------------------------------------------------------------ best time: when players are online, hour by hour
// stats_minutes counts the phones playing each minute; summed per hour, divided by 60, that is how many were online on average.
// Finished days are kept in this browser, so only today is read again.
async function besttime(v, live, onLeave) {
  const grid = h('div.card.stack', {}, loading()), best = h('div.card.stack', {}, loading()), byHour = h('div.card.stack', {}, loading());
  v.replaceChildren(head('Best Time', 'When your players are online, hour by hour (India time). Send notifications just before the busiest hours.'), h('div.two', { style: 'margin-bottom:16px' }, best, byHour), grid);
  const keys = Array.from({ length: 7 }, (_, i) => dayKey(6 - i)), today = dayKey(), nowHour = istDate().getUTCHours();
  const hourLabel = hh => { const h12 = hh % 12 || 12; return `${h12} ${hh < 12 ? 'AM' : 'PM'}`; };
  async function hoursOf(key) {
    const cacheKey = `hippoAdmin.hours.v1.${key}`;
    if (key !== today) { try { const c = JSON.parse(localStorage.getItem(cacheKey) || 'null'); if (c && c.length === 24) return c; } catch { /* read again */ } }
    const out = new Array(24).fill(null);
    for (let start = 0; start < 24; start += 6) {   // six hours at a time
      await Promise.all(Array.from({ length: 6 }, (_, j) => start + j).map(async hh => {
        if (key === today && hh > nowHour) return;
        const hs = String(hh).padStart(2, '0');
        out[hh] = (await minuteSum(`${key}${hs}00`, `${key}${hs}60`)) / 60;
      }));
    }
    if (key !== today) { try { localStorage.setItem(cacheKey, JSON.stringify(out)); } catch { /* full */ } }
    return out;
  }
  let data;
  try { data = []; for (const k of keys) { data.push({ key: k, hours: await hoursOf(k) }); if (!live()) return; } }
  catch (e) { [grid, best, byHour].forEach(b => b.replaceChildren(h('div.note.danger', {}, friendly(e)))); return; }
  if (!live()) return;
  const most = Math.max(0.0001, ...data.flatMap(d => d.hours.filter(x => x !== null)));
  const hasAny = data.some(d => d.hours.some(x => x > 0));
  const weekday = key => new Date(Date.UTC(+key.slice(0, 4), +key.slice(4, 6) - 1, +key.slice(6))).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
  const cell = x => x === null ? h('td', { style: 'background:transparent' }) : h('td.mono', { title: `${x.toFixed(1)} online`, style: `text-align:center;font-size:11px;padding:6px 2px;background:rgba(214,180,122,${(x / most * 0.85).toFixed(3)});color:${x / most > 0.55 ? '#1b1408' : 'var(--soft)'}` }, x >= 0.5 ? String(Math.round(x)) : '');
  grid.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Last 7 days, hour by hour'), h('span.faint', {}, 'average players online · India time')),
    h('div.scroll', {}, h('table', { style: 'border-spacing:2px;border-collapse:separate' },
      h('thead', {}, h('tr', {}, h('th', {}, ''), Array.from({ length: 24 }, (_, hh) => h('th', { style: 'text-align:center;padding:4px 2px;font-size:10px' }, hh % 3 === 0 ? hourLabel(hh) : '')))),
      h('tbody', {}, data.map(d => h('tr', {}, h('td', { style: 'white-space:nowrap;padding-right:10px' }, h('b', {}, weekday(d.key)), ' ', h('span.faint', {}, d.key === today ? 'today' : dayLabel(d.key))), d.hours.map(cell)))))),
    ...(hasAny ? [] : [h('p.faint', {}, 'No minute-by-minute data yet. It fills in as players play the newer game versions.')]));
  // averages per hour (finished hours only) and the best ones
  const avg = Array.from({ length: 24 }, (_, hh) => { const xs = data.map(d => d.hours[hh]).filter(x => x !== null); return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0; });
  const order = avg.map((x, hh) => [hh, x]).sort((a, b) => b[1] - a[1]);
  const top = order.slice(0, 3).filter(([, x]) => x > 0);
  const dayTotal = data.map(d => ({ key: d.key, sum: d.hours.reduce((s, x) => s + (x || 0), 0) })).filter(d => d.key !== today && d.sum > 0).sort((a, b) => b.sum - a.sum);
  const peak = top[0];
  best.replaceChildren(h('h2', {}, 'When to send'),
    peak ? h('div.stack', { style: 'gap:10px' },
      h('div.mini-stat', {}, h('b', {}, hourLabel((peak[0] + 23) % 24)), h('span', {}, 'Send notifications around this time'), h('small', {}, `an hour before the busiest hour, ${hourLabel(peak[0])}-${hourLabel((peak[0] + 1) % 24)} (about ${peak[1].toFixed(1)} online)`)),
      h('div.fields', { style: 'grid-template-columns:repeat(auto-fit,minmax(150px,1fr))' },
        h('div.mini-stat', {}, h('b', {}, top.map(([hh]) => hourLabel(hh)).join(', ')), h('span', {}, 'Busiest hours'), h('small', {}, 'average of the last 7 days')),
        h('div.mini-stat', {}, h('b', {}, dayTotal[0] ? weekday(dayTotal[0].key) : '-'), h('span', {}, 'Busiest day'), h('small', {}, dayTotal[0] ? dayLabel(dayTotal[0].key) : '')),
        h('div.mini-stat', {}, h('b', {}, hourLabel(order[order.length - 1][0])), h('span', {}, 'Quietest hour'), h('small', {}, 'good for updates and fixes'))))
      : empty('Not enough data yet.'));
  const top1 = Math.max(0.0001, ...avg);
  byHour.replaceChildren(h('h2', {}, 'Average by hour'), h('div.hbars', {}, avg.map((x, hh) => h('div.hbar', {}, h('span.hlabel.mono', {}, hourLabel(hh)), h('span.htrack', {}, h('i', { style: `width:${Math.max(x / top1 * 100, x > 0 ? 1.5 : 0)}%;background:${top.some(([t]) => t === hh) ? 'var(--gold)' : '#71717a'}` })), h('small.mono', { style: 'grid-column:auto' }, x.toFixed(1))))));
}

// ------------------------------------------------------------------ free pass: HIPPO PASS earned by watching rewarded ads
// The game writes free_passes/{player}_{ms} each time a player's ads earn a pass (6 hours of HIPPO PASS for 5 rewarded ads).
async function freepass(v, live, onLeave) {
  const stops = []; onLeave(() => stops.splice(0).forEach(s => { try { s(); } catch { /* gone */ } }));
  let rows = [], buyers = new Set(), ecpm = { ...DEFAULT_ECPM }, range = 30, search = '', view = 'players';
  const tiles = h('div.stats'), chartBox = h('div.card.stack', {}, loading()), convBox = h('div.card.stack', {}, loading()), listBox = h('div.card.stack', {}, loading());
  v.replaceChildren(head('Free Pass', 'Who took the free HIPPO PASS (5 rewarded ads = 6 hours), how many times, and who went on to buy it. Live.', h('span.livepill', {}, h('i'), 'LIVE')),
    tiles, h('div.two', { style: 'margin-bottom:16px' }, chartBox, convBox), listBox);
  const cur = () => ecpm.currency || 'INR';
  const searchBox = h('input', { type: 'search', placeholder: 'Search name or ID', 'aria-label': 'Search players', oninput: e => { search = e.target.value.trim().toLowerCase(); drawList(); } });
  const rangeTabs = h('div.tabs', { style: 'margin:0' }), viewTabs = h('div.tabs', { style: 'margin:0' }), listBody = h('div.scroll.tall');
  listBox.replaceChildren(h('div.row.between', {}, h('div.row', {}, h('h2', {}, 'Players'), viewTabs), h('div.row', {}, rangeTabs, h('div', { style: 'width:min(220px,100%)' }, searchBox),
    h('button.btn.small', { onclick: () => exportCsv() }, 'Export CSV'))), listBody);
  const inRange = () => rows.filter(r => range === 0 || Date.now() - r.at <= range * 86400000);
  function perPlayer(list) {
    const by = new Map();
    for (const r of list) {
      const p = by.get(r.uid) || { uid: r.uid, name: r.name, n: 0, first: r.at, last: r.at, level: r.level, country: r.country, version: r.version, lifetime: 0 };
      p.n++; p.first = Math.min(p.first, r.at); if (r.at >= p.last) { p.last = r.at; p.level = r.level; p.country = r.country; p.version = r.version; p.name = r.name || p.name; }
      p.lifetime = Math.max(p.lifetime, Number(r.number) || 0);
      by.set(r.uid, p);
    }
    return [...by.values()].sort((a, b) => b.n - a.n || b.last - a.last);
  }
  const match = (uid, name) => !search || `${nameOf(uid, name)} ${uid}`.toLowerCase().includes(search.replace(/\s/g, '')) || nameOf(uid, name).toLowerCase().includes(search);
  function drawList() {
    rangeTabs.replaceChildren(...[[1, 'Today'], [7, '7 days'], [30, '30 days'], [0, 'All time']].map(([k, l]) => h('button.tab', { class: range === k ? 'on' : '', onclick: () => { range = k; drawList(); } }, l)));
    viewTabs.replaceChildren(...[['players', 'By player'], ['log', 'Every pass']].map(([k, l]) => h('button.tab', { class: view === k ? 'on' : '', onclick: () => { view = k; drawList(); } }, l)));
    const list = range === 1 ? rows.filter(r => String(r.day) === dayKey()) : inRange();
    if (view === 'players') {
      const ps = perPlayer(list).filter(p => match(p.uid, p.name));
      listBody.replaceChildren(ps.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Player'), h('th.n', {}, 'Passes'), h('th.n', {}, 'All time'), h('th.n', {}, 'Ads watched'), h('th', {}, 'First'), h('th', {}, 'Last'), h('th.n', {}, 'Level'), h('th', {}, 'Country'), h('th', {}, 'Bought pass?'))),
        h('tbody', {}, ps.slice(0, 500).map(p => h('tr.link', { onclick: () => go('players', { id: p.uid }) },
          h('td', {}, h('div.name', {}, nameOf(p.uid, p.name)), h('div.faint.mono', {}, showId(p.uid))),
          h('td.n.mono', {}, h('b', {}, num(p.n))), h('td.n.mono', {}, num(Math.max(p.lifetime, p.n))), h('td.n.mono', {}, num(p.n * 5)),
          h('td', {}, h('div', {}, whenText(Math.floor(p.first / 1000)))), h('td', {}, h('div', {}, seenText(Math.floor(p.last / 1000)))),
          h('td.n.mono', {}, p.level || '-'), h('td', {}, `${flag(p.country)} ${countryName(p.country)}`),
          h('td', {}, buyers.has(p.uid) ? h('span.tag.g', {}, 'BOUGHT') : h('span.faint', {}, 'no')))))) : empty(rows.length ? 'Nobody in this range.' : 'No free passes yet. They appear here the moment a player earns one.'));
    } else {
      const ls = list.filter(r => match(r.uid, r.name));
      listBody.replaceChildren(ls.length ? h('table', {}, h('thead', {}, h('tr', {}, ['When', 'Player', 'Pass no.', 'Level', 'Country', 'Version'].map(x => h('th', {}, x)))),
        h('tbody', {}, ls.slice(0, 500).map(r => h('tr.link', { onclick: () => go('players', { id: r.uid }) },
          h('td', {}, h('div', {}, whenText(Math.floor(r.at / 1000))), h('div.faint', {}, seenText(Math.floor(r.at / 1000)))),
          h('td', {}, h('div.name', {}, nameOf(r.uid, r.name)), h('div.faint.mono', {}, showId(r.uid))),
          h('td.mono', {}, r.number ? `#${r.number}` : '-'), h('td.mono', {}, r.level || '-'), h('td', {}, `${flag(r.country)} ${countryName(r.country)}`), h('td.mono', {}, r.version ? `v${r.version}` : '-'))))) : empty(rows.length ? 'Nothing in this range.' : 'No free passes yet.'));
    }
  }
  function exportCsv() {
    if (!rows.length) return toast('No free passes yet.', true);
    const list = range === 1 ? rows.filter(r => String(r.day) === dayKey()) : inRange();
    if (view === 'players') csv([['Player', 'ID', 'Passes', 'All time', 'Ads watched', 'First', 'Last', 'Level', 'Country', 'Bought pass'], ...perPlayer(list).map(p => [nameOf(p.uid, p.name), p.uid, p.n, Math.max(p.lifetime, p.n), p.n * 5, whenText(Math.floor(p.first / 1000)), whenText(Math.floor(p.last / 1000)), p.level || '', countryName(p.country), buyers.has(p.uid) ? 'yes' : 'no'])], 'hippo-free-pass-players');
    else csv([['When', 'Player', 'ID', 'Pass no.', 'Level', 'Country', 'Version'], ...list.map(r => [whenText(Math.floor(r.at / 1000)), nameOf(r.uid, r.name), r.uid, r.number || '', r.level || '', countryName(r.country), r.version || ''])], 'hippo-free-passes');
  }
  function drawTop() {
    const today = rows.filter(r => String(r.day) === dayKey()), d7 = rows.filter(r => Date.now() - r.at <= 7 * 86400000), d30 = rows.filter(r => Date.now() - r.at <= 30 * 86400000);
    const people = new Set(rows.map(r => r.uid)), people30 = new Set(d30.map(r => r.uid));
    const perPass = 5 * (Number(ecpm.rewarded) || 0) / 1000;   // what one pass earned in rewarded ads
    const tile = (label, value, sub, c) => h('div.stat.flat', { style: `--c:${c}` }, h('b', {}, value), h('span', {}, label), sub ? h('small', {}, sub) : null);
    tiles.replaceChildren(
      tile('Free passes today', num(today.length), `${num(new Set(today.map(r => r.uid)).size)} players`, 'var(--green)'),
      tile('Last 7 days', num(d7.length), `${num(new Set(d7.map(r => r.uid)).size)} players`, 'var(--green)'),
      tile('Last 30 days', num(d30.length), `${num(people30.size)} players`, 'var(--green)'),
      tile('All time', num(rows.length), `${num(people.size)} players`, 'var(--green)'),
      tile('Passes per player', people.size ? (rows.length / people.size).toFixed(1) : '-', 'average, all time', 'var(--blue)'),
      tile('Rewarded ads for passes', num(rows.length * 5), `about ${money(rows.length * perPass, cur())} at your eCPM`, 'var(--gold)'));
    const keys = Array.from({ length: 30 }, (_, i) => dayKey(29 - i));
    const days = keys.map(key => ({ key, t: { n: rows.filter(r => String(r.day) === key).length } }));
    chartBox.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Free passes, last 30 days'), h('span.faint', {}, "today's bar is live")),
      dayChart(days, { name: 'Free passes', whole: true, get: t => t.n, text: num, axis: x => num(Math.round(x)) }));
    // from free to paid: of the players who took a free pass, how many bought HIPPO PASS
    const took = [...people], bought = took.filter(u => buyers.has(u));
    const again = perPlayer(rows).filter(p => p.n >= 2).length;
    const box = (label, value, sub) => h('div.mini-stat', {}, h('b', {}, value), h('span', {}, label), sub ? h('small', {}, sub) : null);
    convBox.replaceChildren(h('h2', {}, 'Free to paid'),
      h('div.fields', { style: 'grid-template-columns:repeat(auto-fit,minmax(150px,1fr))' },
        box('Bought HIPPO PASS', took.length ? `${Math.round(bought.length / took.length * 100)}%` : '-', `${num(bought.length)} of ${num(took.length)} free-pass players`),
        box('Came back for more', took.length ? `${Math.round(again / took.length * 100)}%` : '-', `${num(again)} took 2 or more`),
        box('Most passes', (() => { const t = perPlayer(rows)[0]; return t ? num(t.n) : '-'; })(), (() => { const t = perPlayer(rows)[0]; return t ? nameOf(t.uid, t.name) : ''; })())),
      h('p.faint', {}, 'Each free pass is 5 rewarded ads watched in full, then 6 hours of HIPPO PASS. Bought = the player also has a HIPPO PASS purchase.'));
  }
  try { const s = await fb.getDoc(ref('config', 'earnings')); if (s.exists()) ecpm = { ...ecpm, ...s.data() }; } catch { /* the defaults */ }
  if (!live()) return;
  stops.push(fb.onSnapshot(fb.query(col('purchases'), fb.where('kind', '==', 'pass'), fb.limit(5000)), snap => {
    if (!live()) return; buyers = new Set(snap.docs.map(d => d.data().uid)); drawTop(); drawList();
  }, () => { buyers = new Set(); }));
  stops.push(fb.onSnapshot(fb.query(col('free_passes'), fb.orderBy('at', 'desc'), fb.limit(5000)), snap => {
    if (!live()) return;
    rows = snap.docs.map(d => { const x = d.data(); learn(x.uid, x); return { id: d.id, ...x, at: Number(x.at) || 0 }; });
    drawTop(); drawList();
  }, e => {
    const msg = /permission/i.test(String(e && (e.code || e.message))) ? 'The new Firestore rules are not published yet. Publish firestore.rules from this update (see UPDATE_GUIDE.txt), then refresh.' : friendly(e);
    [chartBox, convBox, listBox].forEach(b => b.replaceChildren(h('div.note.warn', {}, msg))); tiles.replaceChildren();
  }));
  onLeave(onNames(() => { if (live()) { drawTop(); drawList(); } }));
}

// ------------------------------------------------------------------ shared: days, earnings of a day, D1 retention
const nextDayKey = key => { const d = new Date(Date.UTC(+key.slice(0, 4), +key.slice(4, 6) - 1, +key.slice(6) + 1)); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`; };
/** Day totals for many days, a few days at a time (finished days come from this browser's cache after the first time). */
async function manyDays(keys) {
  const out = [];
  for (let i = 0; i < keys.length; i += 8) {
    const part = keys.slice(i, i + 8);
    const got = await Promise.all(part.map(k => dayTotals(k, k >= dayKey(1)).catch(() => ({ ...EMPTY_DAY }))));
    part.forEach((k, j) => out.push({ key: k, t: got[j] }));
  }
  return out;
}
async function earningsSettings() { try { const s = await fb.getDoc(ref('config', 'earnings')); return { ...DEFAULT_ECPM, ...(s.exists() ? s.data() : {}) }; } catch { return { ...DEFAULT_ECPM }; } }
/** The newest purchases (up to 5000), shared by the pages for 5 minutes so opening pages does not read them again and again. */
let buysMemo = null;
function recentPurchases() {
  if (buysMemo && Date.now() - buysMemo.at < 300000) return buysMemo.p;
  const p = fb.getDocs(fb.query(col('purchases'), fb.orderBy('at', 'desc'), fb.limit(5000))).then(s => s.docs.map(d => d.data())).catch(() => { buysMemo = null; return []; });
  buysMemo = { at: Date.now(), p }; return p;
}
const purchaseSum = (buys, keys, cur) => buys.filter(r => keys.includes(String(r.day)) && r.restored !== 'yes' && (r.currency || 'INR') === cur).reduce((t, r) => t + (Number(r.amount) || 0), 0);
/** D1 retention of the players who were new on key (the next day must have started). */
async function dayOneRate(key, fresh) {
  if (!fresh || key >= dayKey()) return null;
  const n = await count(fb.query(col(`stats_days/${nextDayKey(key)}/players`), fb.where('firstDay', '==', Number(key))));
  return n === null ? null : n / fresh * 100;
}
const pctChange = (now, was) => !was ? null : Math.round((now - was) / was * 100);
function changeTag(p, goodUp = true) {
  if (p === null || !isFinite(p)) return h('span.faint', {}, '-');
  const good = goodUp ? p >= 0 : p <= 0;
  return h('span.tag', { class: p === 0 ? '' : good ? 'g' : 'r' }, `${p > 0 ? '▲ +' : p < 0 ? '▼ ' : ''}${p}%`);
}

// ------------------------------------------------------------------ weekly report: this week against last week
async function weekly(v, live, onLeave) {
  const box = h('div.card.stack', {}, loading()), daysBox = h('div.card.stack', {}, loading());
  v.replaceChildren(head('Weekly Report', 'The last 7 finished days against the 7 before them. Green is better, red is worse.'), box, daysBox);
  const keys = Array.from({ length: 14 }, (_, i) => dayKey(14 - i));   // yesterday back to 14 days ago
  const [days, ecpm, buys] = await Promise.all([manyDays(keys), earningsSettings(), recentPurchases()]);
  if (!live()) return;
  const prev = days.slice(0, 7), cur = days.slice(7), c = ecpm.currency || 'INR';
  const sum = (list, f) => list.reduce((t, d) => t + f(d.t), 0);
  const d1 = async list => { const r = (await Promise.all(list.slice(0, 6).map(d => dayOneRate(d.key, d.t.fresh)))).filter(x => x !== null); return r.length ? r.reduce((t, x) => t + x, 0) / r.length : null; };
  const [d1Cur, d1Prev] = await Promise.all([d1(cur), d1(prev)]);
  if (!live()) return;
  const earn = list => sum(list, t => adEarn(t, ecpm)) + purchaseSum(buys, list.map(d => d.key), c);
  const rowsM = [
    ['Average players a day', sum(cur, t => t.players) / 7, sum(prev, t => t.players) / 7, x => num(Math.round(x))],
    ['New players', sum(cur, t => t.fresh), sum(prev, t => t.fresh), num],
    ['Hours played', sum(cur, t => t.seconds) / 3600, sum(prev, t => t.seconds) / 3600, x => num(Math.round(x))],
    ['Minutes per player a day', sum(cur, t => t.seconds) / 60 / Math.max(1, sum(cur, t => t.players)), sum(prev, t => t.seconds) / 60 / Math.max(1, sum(prev, t => t.players)), x => x.toFixed(1)],
    ['Races', sum(cur, t => t.races), sum(prev, t => t.races), num],
    ['Ads watched', sum(cur, t => adsOf(t)), sum(prev, t => adsOf(t)), num],
    ['Ad earnings (estimate)', sum(cur, t => adEarn(t, ecpm)), sum(prev, t => adEarn(t, ecpm)), x => money(x, c)],
    ['Purchase earnings', purchaseSum(buys, cur.map(d => d.key), c), purchaseSum(buys, prev.map(d => d.key), c), x => money(x, c)],
    ['Total earnings', earn(cur), earn(prev), x => money(x, c)],
    ['Day 1 retention', d1Cur, d1Prev, x => x === null ? '-' : `${Math.round(x)}%`],
  ];
  const best = [...cur].sort((a, b) => b.t.players - a.t.players)[0];
  const range = list => `${dayLabel(list[0].key)} - ${dayLabel(list[list.length - 1].key)}`;
  box.replaceChildren(h('div.row.between', {}, h('h2', {}, 'This week vs last week'),
    h('button.btn.small', { onclick: () => csv([['Measure', `This week (${range(cur)})`, `Last week (${range(prev)})`, 'Change %'], ...rowsM.map(([l, a, b, f]) => [l, f(a), f(b), a === null || b === null ? '' : pctChange(a, b) ?? ''])], 'hippo-weekly') }, 'Export CSV')),
    h('div.scroll', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th.n', {}, `This week`), h('th.n', {}, 'Last week'), h('th.n', {}, 'Change'))),
      h('tbody', {}, rowsM.map(([l, a, b, f]) => h('tr', {}, h('td', {}, l), h('td.n.mono', {}, h('b', {}, f(a))), h('td.n.mono.faint', {}, f(b)), h('td.n', {}, a === null || b === null ? h('span.faint', {}, '-') : changeTag(pctChange(a, b)))))))),
    h('p.faint', {}, `This week: ${range(cur)}. Last week: ${range(prev)}. Today is left out until it is over. ${best && best.t.players ? `Best day this week: ${dayLabel(best.key)} with ${num(best.t.players)} players.` : ''}`));
  const most = Math.max(1, ...days.map(d => d.t.players));
  daysBox.replaceChildren(h('h2', {}, 'Day by day'), h('div.hbars', {}, [...cur].reverse().map((d, i) => {
    const before = prev[6 - i];
    return h('div.hbar', {}, h('span.hlabel', {}, `${new Date(Date.UTC(+d.key.slice(0, 4), +d.key.slice(4, 6) - 1, +d.key.slice(6))).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })} ${dayLabel(d.key)}`),
      h('span.htrack', {}, h('i', { style: `width:${Math.max(d.t.players / most * 100, d.t.players ? 1.5 : 0)}%;background:#a1a1aa` })),
      h('small.mono', { style: 'grid-column:auto' }, `${num(d.t.players)} `, changeTag(pctChange(d.t.players, before ? before.t.players : 0))));
  })), h('p.faint', {}, 'Players each day; the change is against the same weekday last week.'));
}

// ------------------------------------------------------------------ goals: targets with progress (config/goals, shared by every admin)
const GOALS = [
  ['dau', 'Players today', 'players who played today', x => num(Math.round(x))],
  ['fresh', 'New players today', 'first time in the game today', x => num(Math.round(x))],
  ['total', 'Total players', 'everyone who ever opened the game', x => num(Math.round(x))],
  ['month', 'Earnings this month', 'ads (estimate) + purchases', null],
  ['d1', 'Day 1 retention', 'average of the last 7 days', x => `${Math.round(x)}%`],
];
async function goalValues() {
  const monthKeys = (() => { const out = []; for (let i = 0; i < 31; i++) { const k = dayKey(i); if (k.slice(0, 6) === dayKey().slice(0, 6)) out.push(k); } return out; })();
  const [today, total, ecpm, buys, monthDays, last8] = await Promise.all([dayTotals(dayKey(), true), count(col('users')), earningsSettings(), recentPurchases(), manyDays(monthKeys), manyDays(Array.from({ length: 7 }, (_, i) => dayKey(i + 1)))]);
  const c = ecpm.currency || 'INR';
  const rates = (await Promise.all(last8.map(d => dayOneRate(d.key, d.t.fresh)))).filter(x => x !== null);
  return { c, values: { dau: today.players, fresh: today.fresh, total: total || 0, month: monthDays.reduce((t, d) => t + adEarn(d.t, ecpm), 0) + purchaseSum(buys, monthKeys, c), d1: rates.length ? rates.reduce((t, x) => t + x, 0) / rates.length : 0 } };
}
async function readGoals() { try { const s = await fb.getDoc(ref('config', 'goals')); return s.exists() ? s.data() : {}; } catch { return {}; } }
function goalBars(goals, got) {
  const set = GOALS.filter(([k]) => Number(goals[k]) > 0);
  if (!set.length) return null;
  return h('div.stack', { style: 'gap:14px' }, set.map(([k, label, , fmt]) => {
    const f = fmt || (x => money(x, got.c)), target = Number(goals[k]), now = got.values[k] || 0, p = Math.min(100, now / target * 100), done = now >= target;
    return h('div.stack', { style: 'gap:6px' }, h('div.row.between', {}, h('b', {}, label), h('span.mono', {}, h('b', {}, f(now)), h('span.faint', {}, ` / ${f(target)}`), ' ', done ? h('span.tag.y.goaldone', {}, 'REACHED!') : h('span.faint', {}, `${Math.round(p)}%`))),
      h('div.track', { style: 'height:10px' }, h('i', { style: `width:${Math.max(p, 1)}%;background:${done ? 'var(--accent)' : '#a1a1aa'}` })));
  }));
}
async function goalsPage(v, live, onLeave) {
  const edit = h('div.card.stack', {}, loading()), prog = h('div.card.stack', {}, loading());
  v.replaceChildren(head('Goals', 'Set your targets; the bars fill up as the game grows. Every admin sees the same goals.'), h('div.two', {}, prog, edit));
  let goals = await readGoals();
  const draw = async () => {
    const got = await goalValues(); if (!live()) return;
    const bars = goalBars(goals, got);
    prog.replaceChildren(h('h2', {}, 'Progress'), bars || empty('No goals yet. Set one on the right.'));
  };
  const inputs = GOALS.map(([k, label, hint]) => [k, h('input', { type: 'number', min: 0, step: k === 'month' ? '1' : k === 'd1' ? '1' : '1', inputmode: 'numeric', value: goals[k] || '', placeholder: 'off', 'aria-label': label }), label, hint]);
  edit.replaceChildren(h('h2', {}, 'Targets'), h('p.faint', {}, 'Leave a box empty (or 0) to switch that goal off. Earnings use the currency set on the Earnings page.'),
    ...inputs.map(([k, el, label, hint]) => h('label.f', {}, h('span', {}, `${label}${k === 'd1' ? ' (%)' : ''}`), el, h('small', {}, hint))),
    h('button.btn.go', { onclick: act(async () => {
      const next = {};
      for (const [k, el, label] of inputs) { const n = el.value === '' ? 0 : Number(el.value); if (!(n >= 0) || n > 1e9 || (k === 'd1' && n > 100)) return toast(`${label}: enter a number${k === 'd1' ? ' from 0 to 100' : ''}.`, true); next[k] = Math.round(n * 100) / 100; }
      await fb.setDoc(ref('config', 'goals'), next, { merge: true }); goals = { ...goals, ...next };
      await logDo('Goals saved', GOALS.map(([k, l]) => next[k] ? `${l} ${next[k]}` : '').filter(Boolean).join(', ') || 'none'); toast('Saved'); prog.replaceChildren(h('h2', {}, 'Progress'), loading()); draw();
    }) }, 'Save goals'));
  await draw();
  const t = setInterval(() => { if (live() && !document.hidden) draw(); }, 120000); onLeave(() => clearInterval(t));
}

// ------------------------------------------------------------------ records and milestones (Hall of Fame)
const MILESTONES = [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];
async function readRecords() {
  const keys = Array.from({ length: 90 }, (_, i) => dayKey(89 - i));
  const [days, ecpm, buys, total, longest, racer] = await Promise.all([manyDays(keys), earningsSettings(), recentPurchases(), count(col('users')),
    fb.getDocs(fb.query(col('stats_players'), fb.orderBy('seconds', 'desc'), fb.limit(1))).catch(() => null),
    fb.getDocs(fb.query(col('stats_players'), fb.orderBy('races', 'desc'), fb.limit(1))).catch(() => null)]);
  const c = ecpm.currency || 'INR';
  const withE = days.map(d => ({ ...d, earn: adEarn(d.t, ecpm) + purchaseSum(buys, [d.key], c) }));
  const top = f => withE.reduce((b, d) => (f(d) > (b ? f(b) : 0) ? d : b), null);
  const spend = new Map(); for (const r of buys) if (r.restored !== 'yes' && (r.currency || 'INR') === c) { const s = spend.get(r.uid) || { uid: r.uid, name: r.name, amount: 0 }; s.amount += Number(r.amount) || 0; spend.set(r.uid, s); }
  const bigSpender = [...spend.values()].sort((a, b) => b.amount - a.amount)[0] || null;
  const first = (snap) => snap && !snap.empty ? { id: snap.docs[0].id, ...snap.docs[0].data() } : null;
  return { c, total: total || 0, players: top(d => d.t.players), fresh: top(d => d.t.fresh), hours: top(d => d.t.seconds), earn: top(d => d.earn), longest: first(longest), racer: first(racer), bigSpender };
}
function recordCards(r, small) {
  const card = (label, value, sub, onclick) => h(onclick ? 'button.mini-stat' : 'div.mini-stat', onclick ? { onclick, style: 'text-align:left;cursor:pointer;color:inherit;font:inherit' } : {}, h('b', {}, value), h('span', {}, label), sub ? h('small', {}, sub) : null);
  const day = d => d ? dayLabel(d.key) : '';
  const list = [
    card('Most players in a day', r.players ? num(r.players.t.players) : '-', day(r.players)),
    card('Most new players in a day', r.fresh ? num(r.fresh.t.fresh) : '-', day(r.fresh)),
    card('Best earning day', r.earn && r.earn.earn ? money(r.earn.earn, r.c) : '-', day(r.earn)),
    card('Most hours in a day', r.hours ? hours(r.hours.t.seconds) : '-', day(r.hours)),
    card('Played the longest', r.longest ? hours(r.longest.seconds) : '-', r.longest ? nameOf(r.longest.id, r.longest.name) : '', r.longest ? () => go('players', { id: r.longest.id }) : null),
    card('Most races', r.racer ? num(r.racer.races) : '-', r.racer ? nameOf(r.racer.id, r.racer.name) : '', r.racer ? () => go('players', { id: r.racer.id }) : null),
    card('Biggest spender', r.bigSpender ? money(r.bigSpender.amount, r.c) : '-', r.bigSpender ? nameOf(r.bigSpender.uid, r.bigSpender.name) : '', r.bigSpender ? () => go('players', { id: r.bigSpender.uid }) : null),
  ];
  return h('div.fields', { style: `grid-template-columns:repeat(auto-fit,minmax(${small ? 150 : 170}px,1fr))` }, small ? list.slice(0, 4) : list);
}
function milestoneBar(total) {
  const reached = MILESTONES.filter(m => total >= m), next = MILESTONES.find(m => total < m);
  const lastM = reached[reached.length - 1] || 0, p = next ? Math.min(100, (total - lastM) / (next - lastM) * 100) : 100;
  return h('div.stack', { style: 'gap:8px' },
    h('div.row.between', {}, h('b', {}, reached.length ? `${num(lastM)} players reached!` : 'First milestone: 100 players'), next ? h('span.faint', {}, `${num(next - total)} more to ${num(next)}`) : h('span.tag.y.goaldone', {}, 'ALL REACHED')),
    h('div.track', { style: 'height:10px' }, h('i', { style: `width:${Math.max(p, 1)}%;background:var(--accent)` })),
    h('div.chips', {}, MILESTONES.slice(0, Math.max(6, reached.length + 2)).map(m => h('span.tag', { class: total >= m ? 'y' : '' }, `${total >= m ? '★ ' : ''}${num(m)}`))));
}
async function records(v, live) {
  const ms = h('div.card.stack', {}, loading()), rec = h('div.card.stack', {}, loading());
  v.replaceChildren(head('Hall of Fame', 'Your best days, your top players and the milestones on the way. Days: the last 90.'), ms, rec);
  const r = await readRecords(); if (!live()) return;
  ms.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Milestones'), h('span.faint', {}, `${num(r.total)} players so far`)), milestoneBar(r.total));
  rec.replaceChildren(h('h2', {}, 'Records'), recordCards(r, false), h('p.faint', {}, 'Earnings: ads are estimated from your eCPM (Earnings page). Tap a player record to open the player.'));
}

// ------------------------------------------------------------------ ranked leaderboard (ranked_s{100 + season}, read by everyone)
const SEASON_DAYS = 70, SEASON_RESTART = 100, DEFAULT_SEASON_START = Date.UTC(2026, 11, 2) / 1000;
const TIER_NAMES = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND', 'CROWN', 'ACE', 'CONQUEROR'], TIER_FLOORS = [0, 250, 500, 850, 1200, 1600, 2000, 2400];
const tierOf = (points, place) => { if (points >= TIER_FLOORS[7] && place > 0 && place <= 500) return 7; let t = 0; for (let k = 1; k < 7; k++) if (points >= TIER_FLOORS[k]) t = k; if (points >= TIER_FLOORS[7]) t = 6; return t; };
async function seasonNow() {
  let start = DEFAULT_SEASON_START;
  try { const s = await fb.getDoc(ref('config', 'season')); const x = s.exists() ? Number(s.data().start) : 0; if (x > start) start = x; } catch { /* default */ }
  return { start, current: Math.max(1, Math.floor((nowSec() - start) / (SEASON_DAYS * 86400)) + 1) };
}
async function ranked(v, live, onLeave) {
  const { start, current } = await seasonNow();
  let season = current, rows = [];
  const tabs = h('div.tabs', { style: 'margin:0' }), box = h('div.card.stack', {}, loading()), info = h('p.faint', {});
  v.replaceChildren(head('Ranked', 'The top 100 of each ranked season, live. Big jumps in points are marked so cheaters stand out.', h('span.livepill', {}, h('i'), 'LIVE')),
    h('div.card.stack', { style: 'margin-bottom:16px' }, h('div.row.between', {}, tabs, info)), box);
  let stop = null; onLeave(() => stop && stop());
  const memKey = s => `hippoAdmin.ranked.${s}`;
  function watch() {
    if (stop) stop();
    tabs.replaceChildren(...Array.from({ length: current }, (_, i) => current - i).slice(0, 6).map(s => h('button.tab', { class: season === s ? 'on' : '', onclick: () => { season = s; box.replaceChildren(loading()); watch(); } }, s === current ? `Season ${s} (now)` : `Season ${s}`)));
    const sStart = start + (season - 1) * SEASON_DAYS * 86400, elapsed = Math.max(1, Math.min(SEASON_DAYS, (nowSec() - sStart) / 86400));
    info.textContent = season === current ? `Day ${Math.ceil(elapsed)} of ${SEASON_DAYS} · ${Math.max(0, Math.ceil(SEASON_DAYS - elapsed))} days left` : 'Finished season';
    stop = fb.onSnapshot(fb.query(col(`ranked_s${SEASON_RESTART + season}`), fb.orderBy('score', 'desc'), fb.limit(100)), snap => {
      if (!live()) return;
      let seen = {}; try { seen = JSON.parse(localStorage.getItem(memKey(season)) || '{}'); } catch { /* fresh */ }
      // an outlier is far ahead of the normal top players: 2.5x the middle player's RP (and 500+ RP), or a jump of 600+ RP in under a day
      const all = snap.docs.map(d => Number(d.data().score) || 0).sort((a, b) => a - b), mid = all.length ? all[Math.floor(all.length / 2)] : 0;
      rows = snap.docs.map((d, i) => { const x = d.data(); learn(d.id, x); const pts = Number(x.score) || 0, was = seen[d.id];
        const far = all.length >= 10 && pts >= 500 && pts > mid * 2.5, jump = was && was.p !== undefined && pts - was.p > 600 && nowSec() - was.t < 86400;
        return { id: d.id, ...x, pts, place: i + 1, gained: was && was.p !== undefined ? pts - was.p : null, flag: jump ? `+${num(pts - was.p)} RP in under a day` : far ? `${(pts / Math.max(mid, 1)).toFixed(1)}x the middle player · ${Math.round(pts / elapsed)} RP a day` : null }; });
      // remember what was seen, at most once an hour per player, so "gained" means since the admin last looked
      const next = { ...seen }; for (const r of rows) if (!seen[r.id] || nowSec() - seen[r.id].t > 3600) next[r.id] = { p: r.pts, t: nowSec() };
      try { localStorage.setItem(memKey(season), JSON.stringify(next)); } catch { /* full */ }
      draw();
    }, e => box.replaceChildren(h('div.note.danger', {}, friendly(e))));
  }
  function draw() {
    const flagged = rows.filter(r => r.flag).length;
    box.replaceChildren(h('div.row.between', {}, h('h2', {}, `Top ${num(rows.length)}`), h('div.row', {}, flagged ? h('span.tag.r', {}, `${flagged} to check`) : h('span.tag.g', {}, 'nothing odd'),
      h('button.btn.small', { onclick: () => { if (!rows.length) return toast('Nobody yet.', true); csv([['Place', 'Player', 'ID', 'RP', 'Tier', 'Level', 'Last seen', 'Check'], ...rows.map(r => [r.place, nameOf(r.id, r.name), r.id, r.pts, TIER_NAMES[tierOf(r.pts, r.place)], r.level || '', whenText(r.seen), r.flag || ''])], `hippo-ranked-s${season}`); } }, 'Export CSV'))),
      rows.length ? h('div.scroll.tall', {}, h('table', {}, h('thead', {}, h('tr', {}, ['#', 'Player', 'RP', 'Tier', 'Level', 'Last seen', 'Since you looked', ''].map((x, i) => h(i === 2 || i === 4 || i === 6 ? 'th.n' : 'th', {}, x)))),
        h('tbody', {}, rows.map(r => h('tr.link', { onclick: () => go('players', { id: r.id }) }, h('td.mono', {}, String(r.place)),
          h('td', {}, h('div.name', {}, nameOf(r.id, r.name)), h('div.faint.mono', {}, showId(r.id))), h('td.n.mono', {}, h('b', {}, num(r.pts))),
          h('td', {}, h('span.tag', { class: tierOf(r.pts, r.place) >= 6 ? 'y' : '' }, TIER_NAMES[tierOf(r.pts, r.place)])), h('td.n.mono', {}, r.level || '-'), h('td', {}, seenText(r.seen)),
          h('td.n.mono', {}, r.gained ? (r.gained > 0 ? `+${num(r.gained)}` : num(r.gained)) : h('span.faint', {}, '-')),
          h('td', {}, r.flag ? h('span.tag.r', { title: 'Much faster than normal play: worth a look' }, `CHECK · ${r.flag}`) : null)))))) : empty('Nobody has ranked points this season yet.'),
      h('p.faint', {}, 'CHECK: 2.5 times the RP of the middle player in the top 100, or 600+ RP in under a day since you last looked. It is a hint, not proof: open the player and look before you act. "Since you looked" is counted in this browser.'));
  }
  watch();
  onLeave(onNames(() => { if (live() && rows.length) draw(); }));
}

// ------------------------------------------------------------------ a player's story, newest first (on the player page)
async function playerTimeline(u, box, live) {
  const safe = p => p.catch(() => null);
  const [stats, buys, frees, mails, tickets] = await Promise.all([
    safe(fb.getDoc(ref('stats_players', u.id))), safe(fb.getDocs(fb.query(col('purchases'), fb.where('uid', '==', u.id)))), safe(fb.getDocs(fb.query(col('free_passes'), fb.where('uid', '==', u.id)))),
    safe(fb.getDocs(fb.query(col('mail'), fb.where('to', '==', u.id), fb.limit(50)))), safe(fb.getDocs(fb.query(col('support'), fb.where('uid', '==', u.id), fb.limit(50))))]);
  if (!live()) return;
  const ev = [];
  const sec = x => { if (!x) return 0; if (typeof x.toMillis === 'function') return Math.floor(x.toMillis() / 1000); if (typeof x.seconds === 'number') return x.seconds; const n = Number(x); return n > 1e12 ? Math.floor(n / 1000) : n; };
  const st = stats && stats.exists() ? stats.data() : null;
  if (st && st.firstDay) { const k = String(st.firstDay); ev.push({ at: Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6)) / 1000 - 19800, icon: '★', text: 'First played the game', tag: 'g' }); }
  if (buys) buys.docs.forEach(d => { const x = d.data(); ev.push({ at: sec(x.at), icon: '₹', text: `Bought ${x.kind === 'pass' ? 'HIPPO PASS' : `${num(x.pearls)} Pearls`} for ${x.amount ? money(x.amount, x.currency) : x.price || '?'}${x.restored === 'yes' ? ' (bought before tracking)' : ''}`, tag: 'y' }); });
  if (frees) frees.docs.forEach(d => { const x = d.data(); ev.push({ at: sec(x.at), icon: '▶', text: `Took free pass #${x.number || '?'} (5 ads)`, tag: 'b' }); });
  if (mails) mails.docs.forEach(d => { const x = d.data(); const g = [x.pearls && `${num(x.pearls)} Pearls`, x.bubbles && `${num(x.bubbles)} Bubbles`, x.level && `Level ${x.level}`, x.rp && `${x.rp} RP`].filter(Boolean).join(', '); ev.push({ at: sec(x.sentAt), icon: '✉', text: `You sent "${x.title || 'Mail'}"${g ? `: ${g}` : ''}`, tag: '' }); });
  if (tickets) tickets.docs.forEach(d => { const x = d.data(); ev.push({ at: sec(x.at), icon: '?', text: `Support message (${x.topic || 'OTHER'}, ${x.status || 'open'}): ${String(x.text || x.message || '').slice(0, 90)}${String(x.text || x.message || '').length > 90 ? '...' : ''}`, tag: x.status === 'open' ? 'r' : '' }); });
  try { const { current } = await seasonNow(); const r = await fb.getDoc(ref(`ranked_s${SEASON_RESTART + current}`, u.id)); if (r.exists()) ev.push({ at: Number(r.data().seen) || 0, icon: '♛', text: `Ranked season ${current}: ${num(Number(r.data().score) || 0)} RP (${TIER_NAMES[tierOf(Number(r.data().score) || 0, 0)]})`, tag: 'y' }); } catch { /* not ranked */ }
  if (!live()) return;
  if (st && st.lastAt) ev.push({ at: Number(st.lastAt), icon: '●', text: `Last game report: ${hours(st.seconds)} played in total, level ${st.level || '-'}`, tag: '' });
  ev.sort((a, b) => b.at - a.at);
  box.replaceChildren(h('div.faint', {}, 'Timeline'), ev.length ? h('div.timeline', {}, ev.slice(0, 60).map(e => h('div.tl', {}, h('span.tldot', { class: e.tag ? `t${e.tag}` : '' }, e.icon), h('div.grow', {}, h('div', {}, e.text), h('div.faint', {}, e.at ? `${whenText(e.at)} · ${seenText(e.at)}` : ''))))) : h('div.name', {}, 'Nothing yet'));
}

// ------------------------------------------------------------------ the frame
const NAV = [
  ['', [['dashboard', 'Dashboard', 'home'], ['live', 'Live Board', 'pulse'], ['analytics', 'Analytics', 'chart'], ['support', 'Help & Support', 'help']]],
  ['GROWTH', [['weekly', 'Weekly Report', 'calendar'], ['goals', 'Goals', 'target'], ['records', 'Hall of Fame', 'trophy'], ['ranked', 'Ranked', 'medal']]],
  ['SEND', [['gift', 'Send Gift / Mail', 'gift'], ['notify', 'Notification', 'bell'], ['history', 'Sent Mail', 'mail'], ['winback', 'Win Back', 'back'], ['besttime', 'Best Time', 'clock']]],
  ['COMMUNITY', [['forms', 'Creator Forms', 'form'], ['creators', 'Creators', 'star'], ['partners', 'Partners', 'crown'], ['players', 'Players', 'users']]],
  ['MONEY', [['earnings', 'Earnings', 'coin'], ['purchases', 'Purchases', 'cart'], ['freepass', 'Free Pass', 'ticket']]],
  ['GAME', [['rivers', 'Rivers', 'river'], ['reports', 'Reports', 'flag'], ['settings', 'Game Settings', 'gear'], ['log', 'Activity Log', 'log']]],
];
const PAGES = { dashboard, live: liveBoard, analytics, support, gift: v => composer(v, false), notify: v => composer(v, true), history, forms, creators: v => people(v, 'creators'), partners: v => people(v, 'partners'), players, rivers, reports, settings, log: activity, purchases, earnings, winback, besttime, freepass, weekly, goals: goalsPage, records, ranked };
let view, side, pendingBadge, supportBadge, prefill = null, leaveWork = [];
function go(page, data) { prefill = data || null; if (location.hash.slice(1) === page) route(); else location.hash = page; }
function shell() {
  view = h('main.main', { id: 'main' });
  pendingBadge = h('span.count', { hidden: true });
  supportBadge = h('span.count', { hidden: true });
  const menu = h('nav', { 'aria-label': 'Main' }, NAV.map(([group, items]) => [group ? h('div.navgroup', {}, group) : null, items.map(([id, label, ic]) =>
    h('button.navbtn', { 'data-page': id, onclick: () => { side.classList.remove('open'); document.querySelector('.scrim')?.remove(); go(id); } }, icon(ic), label, id === 'forms' ? pendingBadge : id === 'support' ? supportBadge : null))]));
  side = h('aside.side', {}, h('div.brand', {}, h('img', { src: 'assets/logo.png', alt: 'Hippo Raft Rush' }), h('span', {}, 'ADMIN')), menu,
    h('div.who', {}, me.photoURL ? h('img', { src: me.photoURL, alt: '', referrerpolicy: 'no-referrer' }) : null, h('div', {}, h('b', {}, me.displayName || me.email || 'Admin')), h('button.btn.small.ghost', { onclick: () => fb.signOut(auth) }, 'Logout')));
  const top = h('header.top', {}, h('img', { src: 'assets/logo.png', alt: 'Hippo Raft Rush' }), h('b', {}, 'ADMIN'), h('button.btn.small', { 'aria-label': 'Menu', onclick: () => { side.classList.add('open'); const s = h('div.scrim', { onclick: () => { side.classList.remove('open'); s.remove(); } }); document.body.append(s); } }, icon('menu')));
  root.replaceChildren(top, h('div.shell', {}, side, view));
  window.onhashchange = route;
  route(); refreshBadge();
  setInterval(() => { if (!document.hidden && me) refreshBadge(); }, 60000);   // the menu's waiting counts stay current
}
async function refreshBadge() {
  const n = await count(fb.query(col('wow_apply'), fb.where('status', '==', 'pending')));
  if (pendingBadge) { pendingBadge.hidden = !n; pendingBadge.textContent = n || ''; }
  const s = await count(fb.query(col('support'), fb.where('status', '==', 'open')));
  if (supportBadge) { supportBadge.hidden = !s; supportBadge.textContent = s || ''; }
}
let routeToken = 0;
// A hidden tab stops its listeners after 2 minutes (nothing is read in the background) and starts again when shown.
let hiddenTimer = null, sleeping = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenTimer = setTimeout(() => { if (!view || !view.isConnected) return; sleeping = true; leaveWork.splice(0).forEach(stop => { try { stop(); } catch (e) { console.warn(e); } }); routeToken++; view.replaceChildren(h('div.card', {}, h('p.faint', {}, 'Paused while this tab was hidden. Loading again...'))); }, 120000);
  } else {
    clearTimeout(hiddenTimer);
    if (sleeping) { sleeping = false; route(); }
  }
});
async function route() {
  const page = PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
  document.querySelectorAll('.navbtn').forEach(b => b.classList.toggle('on', b.dataset.page === page));
  leaveWork.splice(0).forEach(stop => { try { stop(); } catch (e) { console.warn(e); } });
  const token = ++routeToken, holder = h('div', {}, loading());
  view.replaceChildren(holder); scrollTo(0, 0);
  try { await PAGES[page](holder, () => token === routeToken, stop => { if (token === routeToken) leaveWork.push(stop); else stop(); }); }
  catch (e) { console.error(e); if (token === routeToken) holder.replaceChildren(h('div.note.danger', {}, friendly(e))); }
}

// ------------------------------------------------------------------ dashboard
async function dashboard(v, live, onLeave) {
  // Live: the waiting forms and the last actions come by listener; the counts are re-counted on the server every 30 s.
  const stats = h('div.stats'), formsBox = h('div.card.stack', {}, loading()), logsBox = h('div.card.stack', {}, loading());
  const healthBox = h('div.card.stack', { style: 'margin-bottom:16px' }, h('h2', {}, 'Health'), loading());
  const goalsBox = h('div.card.stack', {}, h('h2', {}, 'Goals'), loading()), fameBox = h('div.card.stack', {}, h('h2', {}, 'Hall of Fame'), loading());
  v.replaceChildren(head('Dashboard', 'Everything about the game in one place.', h('span.livepill', {}, h('i'), 'LIVE')), stats, healthBox, h('div.two', { style: 'margin-bottom:16px' }, goalsBox, fameBox),
    h('div.two', {}, formsBox, h('div.stack', {},
      h('div.card.stack', {}, h('h2', {}, 'Quick actions'), h('div.row', {}, h('button.btn.gold', { onclick: () => go('gift') }, icon('gift'), 'Send gift'), h('button.btn', { onclick: () => go('notify') }, icon('bell'), 'Notification'), h('button.btn', { onclick: () => go('analytics') }, icon('chart'), 'Analytics'), h('button.btn', { onclick: () => go('support') }, icon('help'), 'Support'), h('button.btn', { onclick: () => go('partners') }, icon('crown'), 'Add partner'))),
      logsBox)));
  const stat = (n, label, page, c, alert) => h('button.stat', { class: alert ? 'alert' : '', style: `--c:${c}`, onclick: () => go(page) }, h('b', {}, n === null ? '-' : n.toLocaleString('en-IN')), h('span', {}, label));
  async function counts() {
    const nowS = Math.floor(Date.now() / 1000);
    const [pending, creators, partners, players_, rivers_, mails, rr, pr, onlineNow, openSupport] = await Promise.all([
      count(fb.query(col('wow_apply'), fb.where('status', '==', 'pending'))), count(col('wow_creators')), count(col('partners')), count(col('users')),
      count(col('wow_rivers')), count(col('mail')), count(col('wow_reports')), count(col('photo_reports')), count(fb.query(col('users'), fb.where('seen', '>=', String(nowS - LIVE_SECONDS)))), count(fb.query(col('support'), fb.where('status', '==', 'open')))]);
    if (!live()) return;
    stats.replaceChildren(stat(onlineNow, 'Online now', 'analytics', 'var(--green)'), stat(pending, 'Forms waiting', 'forms', 'var(--gold)', pending > 0), stat(openSupport, 'Support waiting', 'support', 'var(--blue)', openSupport > 0), stat(players_, 'Players', 'players', 'var(--blue)'), stat(creators, 'Creators', 'creators', 'var(--pink)'), stat(partners, 'Partners', 'partners', 'var(--gold)'),
      stat(rivers_, 'Creator rivers', 'rivers', '#a8a29e'), stat(mails, 'Mails sent', 'history', 'var(--green)'), stat((rr || 0) + (pr || 0), 'Reports', 'reports', 'var(--red)', (rr || 0) + (pr || 0) > 0));
  }
  const stops = [];
  stops.push(fb.onSnapshot(fb.query(col('wow_apply'), fb.where('status', '==', 'pending'), fb.limit(5)), snap => {
    if (!live()) return;
    const recent = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    formsBox.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Forms waiting'), h('button.btn.small', { onclick: () => go('forms') }, 'See all')),
      recent.length ? h('div.list', {}, recent.map(a => h('div.item', {}, avatar(a.name), h('div.grow', {}, h('div.name', {}, a.name || 'Player'), h('div.faint.mono', {}, showId(a.id))), h('span.tag.y', {}, 'pending')))) : empty('No forms waiting.'));
    counts().catch(console.warn);
  }, e => formsBox.replaceChildren(h('div.note.danger', {}, friendly(e)))));
  stops.push(fb.onSnapshot(fb.query(col('admin_log'), fb.orderBy('at', 'desc'), fb.limit(6)), snap => {
    if (!live()) return;
    const logs = snap.docs.map(d => d.data());
    logsBox.replaceChildren(h('h2', {}, 'Last actions'), logs.length ? h('div.list', {}, logs.map(l => h('div.item', {}, h('div.grow', {}, h('div.name', {}, l.action), h('div.faint', {}, whenText(l.at)))))) : h('p.faint', {}, 'Nothing yet.'));
  }, e => logsBox.replaceChildren(h('div.note.danger', {}, friendly(e)))));
  drawHealth(healthBox, live).catch(e => { console.warn(e); healthBox.replaceChildren(h('h2', {}, 'Health'), h('p.faint', {}, 'Could not check right now.')); });
  (async () => {
    const [goals, got] = await Promise.all([readGoals(), goalValues()]);
    if (!live()) return;
    goalsBox.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Goals'), h('button.btn.small.ghost', { onclick: () => go('goals') }, 'Edit')), goalBars(goals, got) || h('p.faint', {}, 'No goals yet. Set targets on the Goals page and watch them fill up.'));
  })().catch(e => { console.warn(e); goalsBox.replaceChildren(h('h2', {}, 'Goals'), h('p.faint', {}, 'Could not load right now.')); });
  (async () => {
    const r = await readRecords(); if (!live()) return;
    fameBox.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Hall of Fame'), h('button.btn.small.ghost', { onclick: () => go('records') }, 'All records')), milestoneBar(r.total), recordCards(r, true));
  })().catch(e => { console.warn(e); fameBox.replaceChildren(h('h2', {}, 'Hall of Fame'), h('p.faint', {}, 'Could not load right now.')); });
  const healthTimer = setInterval(() => { if (live() && !document.hidden) drawHealth(healthBox, live).catch(console.warn); }, 300000);
  await counts();
  const timer = setInterval(() => { if (live() && !document.hidden) counts().catch(console.warn); }, 120000);
  onLeave(() => { clearInterval(timer); clearInterval(healthTimer); stops.forEach(s => s()); });
}

// ------------------------------------------------------------------ gift, mail and notification
function composer(v, pushOnly) {
  const given = prefill || {}; prefill = null;
  const s = { to: given.id ? 'ids' : 'ids', checked: {} };
  const ids = h('textarea', { rows: 2, value: given.id || '', placeholder: '12345678, 87654321\nOne or many IDs', 'aria-label': 'Player IDs', oninput: () => { s.checked = {}; paint(); } });
  const title = h('input', { maxlength: MAX_TITLE, placeholder: pushOnly ? 'New update is here!' : 'Thank you, Creator!', oninput: () => paint() });
  const message = h('textarea', { maxlength: MAX_MESSAGE, placeholder: 'The message inside the mail...', oninput: () => paint() });
  const push = h('input', { maxlength: MAX_PUSH, placeholder: pushOnly ? 'Double Bubbles weekend starts now!' : 'Leave empty for: Check your mail! A surprise is waiting', oninput: () => paint() });
  const num = ph => h('input', { type: 'number', min: 0, inputmode: 'numeric', placeholder: ph, oninput: () => paint() });
  const pearls = num('0'), bubbles = num('0'), level = num('-'), rp = num('-');
  if (given.title) title.value = String(given.title).slice(0, MAX_TITLE);
  if (given.message) message.value = String(given.message).slice(0, MAX_MESSAGE);
  if (given.push && !pushOnly) push.value = String(given.push).slice(0, MAX_PUSH);
  if (given.bubbles) bubbles.value = String(given.bubbles);
  const seg = h('div.seg', { role: 'group', 'aria-label': 'Who gets it' });
  const idsBox = h('div.stack', {}, field('Player IDs', ids, 'spaces are fine'));
  const chips = h('div.chips'), preview = h('div'), warn = h('div');
  const AUD = [['ids', 'Player ID'], ['creators', 'All Creators'], ['partners', 'All Partners'], ['all', 'Everyone']];
  const amount = el => Math.round(Number(el.value) || 0);
  function paint() {
    seg.replaceChildren(...AUD.map(([k, l]) => h('button', { class: s.to === k ? 'on' : '', 'aria-pressed': String(s.to === k), onclick: () => { s.to = k; paint(); } }, l)));
    idsBox.hidden = s.to !== 'ids';
    const { ids: list, bad } = parseIds(ids.value);
    chips.replaceChildren(...list.map(id => { const c = s.checked[id]; return h('span.chip', { class: c === undefined ? '' : c ? 'ok' : 'no' }, c ? `${c} · ${showId(id)}` : c === false ? `${showId(id)} not found` : showId(id)); }), ...bad.map(x => h('span.chip.no', {}, `${x} is not a valid ID`)));
    const gifts = [[amount(pearls), 'Pearls'], [amount(bubbles), 'Bubbles'], [amount(level), 'Level'], [amount(rp), 'RP']].filter(g => g[0] > 0);
    const headText = title.value.trim() || (pushOnly && push.value.trim()) || (gifts.length ? 'A gift for you!' : 'Message');
    preview.replaceChildren(h('div.lab', { style: 'margin-bottom:6px' }, 'What the player sees'),
      h('div.preview', {}, h('div.from', {}, 'Hippo Raft Rush Official'), h('h3', {}, headText), h('div.msg', {}, message.value || (pushOnly ? push.value : '') || '...'), gifts.length ? h('div.gifts', {}, gifts.map(([n, l]) => h('span.gift', {}, `${l === 'Level' ? 'Level ' + n : '+' + n.toLocaleString('en-IN') + ' ' + l}`))) : null),
      h('div.phone', {}, h('b', {}, 'Hippo Raft Rush Official'), h('span', {}, push.value.trim() || 'Check your mail! A surprise is waiting for you')));
    warn.replaceChildren(...(s.to === 'all' && gifts.length ? [h('div.note.danger', {}, 'This gift goes to EVERY player. Check the amounts before you send.')] : []));
  }
  async function send() {
    const t = title.value.trim(), m = message.value.trim(), p = push.value.trim();
    if (pushOnly && !p) return toast('Write the notification text.', true);
    if (!pushOnly && !t) return toast('Write a title.', true);
    for (const [el, most, label] of [[pearls, MAX_GIFT, 'Pearls'], [bubbles, MAX_GIFT, 'Bubbles'], [level, MAX_LEVEL, 'Level'], [rp, MAX_GIFT, 'RP']]) {
      const n = Number(el.value || 0);
      if (!Number.isInteger(n) || n < 0 || n > most) return toast(`${label} must be a whole number from 0 to ${most.toLocaleString('en-IN')}.`, true);
    }
    let targets = [s.to], who = { creators: 'all Creators', partners: 'all Partners', all: 'ALL players' }[s.to];
    if (s.to === 'ids') {
      const { ids: list, bad } = parseIds(ids.value);
      if (bad.length) return toast(`Not a valid ID: ${bad[0]}`, true);
      if (!list.length) return toast('Enter at least one Player ID.', true);
      if (list.length > 200) return toast('Up to 200 IDs at a time.', true);
      const found = await names(list);
      list.forEach(id => { s.checked[id] = found[id] ? (found[id].name || 'Player') : false; });
      paint();
      const missing = list.filter(id => !found[id]);
      if (missing.length) return toast(`This ID is not in the game: ${showId(missing[0])}`, true);
      targets = list; who = list.length === 1 ? `${found[list[0]].name || 'Player'} (${showId(list[0])})` : `${list.length} players`;
    }
    const gift = { pearls: amount(pearls), bubbles: amount(bubbles), level: amount(level), rp: amount(rp) };
    const has = Object.values(gift).some(Boolean);
    const summary = [gift.pearls && `${gift.pearls} Pearls`, gift.bubbles && `${gift.bubbles} Bubbles`, gift.level && `Level ${gift.level}`, gift.rp && `${gift.rp} RP`].filter(Boolean).join(', ');
    const okay = await ask({ title: pushOnly ? 'Send the notification?' : 'Send the mail?', body: `To: ${who}\n${has ? `Gift: ${summary}\n` : ''}\nOnce a player collects it, it cannot be taken back.`, yes: 'SEND', danger: s.to === 'all', word: s.to === 'all' ? 'SEND' : null });
    if (!okay) return;
    const heading = (t || (pushOnly ? p : '')).slice(0, MAX_TITLE), body = (m || (pushOnly ? p : '')).slice(0, MAX_MESSAGE);
    await inBatches(targets, (b, to) => {
      const data = { to, title: heading, message: body, sentAt: fb.serverTimestamp(), sentBy: 'admin' };
      for (const [k, n] of Object.entries(gift)) if (n > 0) data[k] = n;
      if (p) data.push = p;
      b.set(fb.doc(col('mail')), data);
    });
    await logDo(pushOnly ? 'Notification sent' : 'Mail sent', `${who}${has ? ': ' + summary : ''} - ${heading}`);
    toast(`Sent to ${who}`);
    [title, message, push, pearls, bubbles, level, rp].forEach(el => { el.value = ''; }); if (s.to === 'ids') ids.value = ''; s.checked = {}; paint();
  }
  v.replaceChildren(
    head(pushOnly ? 'Notification' : 'Send Gift / Mail', pushOnly ? 'A push notification on players\' phones, with the same message in their MAIL.' : 'Pearls, Bubbles, Level or Rank Points, straight into the player\'s MAIL.'),
    h('div.two', {},
      h('div.card.stack', {}, h('div.stack', {}, h('div.lab', {}, 'Who gets it?'), seg), idsBox, chips, warn,
        pushOnly ? field('Notification text', push, `up to ${MAX_PUSH} letters`) : null,
        field('Title', title, pushOnly ? 'optional' : ''), field('Message', message, pushOnly ? 'optional' : ''),
        pushOnly ? null : h('div.fields', {}, field('Pearls', pearls), field('Bubbles', bubbles), field('Level', level, '1-100'), field('Rank Points', rp)),
        pushOnly ? null : h('div.chips', {}, [[100, 500], [500, 5000], [1000, 10000]].map(([a, b]) => h('button.chip', { onclick: () => { pearls.value = a; bubbles.value = b; paint(); } }, `${a} Pearls + ${b.toLocaleString('en-IN')} Bubbles`))),
        pushOnly ? null : field('Notification text', push, 'optional'),
        h('button.btn.go.big', { onclick: act(send) }, icon(pushOnly ? 'bell' : 'gift'), pushOnly ? 'SEND NOTIFICATION' : 'SEND')),
      h('div.stack', {}, h('div.card', {}, preview),
        h('div.note', {}, 'A notification arrives within 1 to 15 minutes, only for players who opened the game once and allowed notifications. With the game open, the MAIL button shows a red number.'),
        s.to ? h('div.note', {}, 'Mail to All Creators / Partners / Everyone reaches only those in that group at the moment it is sent.') : null)));
  paint();
}

async function history(v, live) {
  const rows = await docs(fb.query(col('mail'), fb.limit(300)));
  if (!live()) return;
  rows.sort((a, b) => (b.sentAt?.seconds || 0) - (a.sentAt?.seconds || 0));
  const list = h('div.list');
  const toLabel = to => ({ all: 'Everyone', creators: 'Creators', partners: 'Partners' }[to] || `ID ${showId(to)}`);
  list.append(...rows.map(m => {
    const got = h('span.tag', {}, '...');
    const row = h('div.item', {}, h('div.grow', {}, h('div.name', {}, m.title || '(no title)'), h('div.faint', {}, `${toLabel(m.to)} · ${m.sentAt ? whenText(m.sentAt) : 'old mail'}`)),
      h('div.chips', {}, m.pearls ? h('span.tag.p', {}, `${m.pearls} Pearls`) : null, m.bubbles ? h('span.tag.b', {}, `${m.bubbles} Bubbles`) : null, m.level ? h('span.tag.g', {}, `Lv ${m.level}`) : null, m.rp ? h('span.tag.y', {}, `${m.rp} RP`) : null, m.push ? h('span.tag', {}, 'push') : null, m.pearls || m.bubbles || m.level || m.rp ? got : null),
      h('button.btn.small.bad', { 'aria-label': 'Delete mail', onclick: act(async () => {
        if (!await ask({ title: 'Delete this mail?', body: 'Players who have not collected it will no longer get it. Gifts already collected stay.', yes: 'Delete', danger: true })) return;
        await fb.deleteDoc(ref('mail', m.id)); await logDo('Mail deleted', `${toLabel(m.to)} - ${m.title || ''}`); row.remove(); toast('Deleted');
      }) }, icon('trash')));
    if (m.pearls || m.bubbles || m.level || m.rp) count(fb.query(col('mail_claims'), fb.where(fb.documentId(), '>=', `${m.id}_`), fb.where(fb.documentId(), '<', `${m.id}\``))).then(n => { got.textContent = n === null ? '-' : `${n} collected`; });
    return row;
  }));
  v.replaceChildren(head('Sent Mail', 'What was sent, to whom, and how many collected it.', h('button.btn.gold', { onclick: () => go('gift') }, icon('gift'), 'New mail')), h('div.card', {}, rows.length ? list : empty('No mail sent yet.')));
}

// ------------------------------------------------------------------ creators, partners
async function grant(kind, id) {
  const since = new Date().toISOString().slice(0, 10);
  const applied = kind === 'creators' ? await fb.getDoc(ref('wow_apply', id)) : null;
  const b = fb.writeBatch(db);
  b.set(ref(kind === 'creators' ? 'wow_creators' : 'partners', id), { since, by: 'admin' });
  if (applied && applied.exists()) b.update(ref('wow_apply', id), { status: 'approved' });
  await b.commit();
  await logDo(kind === 'creators' ? 'Creator added' : 'Partner title given', showId(id));
}
async function revoke(kind, id) {
  const applied = kind === 'creators' ? await fb.getDoc(ref('wow_apply', id)) : null;
  const b = fb.writeBatch(db);
  b.delete(ref(kind === 'creators' ? 'wow_creators' : 'partners', id));
  if (applied && applied.exists()) b.update(ref('wow_apply', id), { status: 'denied' });
  await b.commit();
  await logDo(kind === 'creators' ? 'Creator removed' : 'Partner title removed', showId(id));
}
async function people(v, kind) {
  const live = () => true;
  const creators = kind === 'creators', coll = creators ? 'wow_creators' : 'partners', word = creators ? 'Creator' : 'Partner';
  const rows = await docs(fb.query(col(coll), fb.limit(500)));
  const info = await names(rows.map(r => r.id));
  const input = h('input', { placeholder: 'Player ID, e.g. 1234 5678', 'aria-label': 'Player ID', inputmode: 'numeric' });
  const search = h('input', { placeholder: 'Search by name or ID', 'aria-label': 'Search', oninput: () => draw() });
  const list = h('div.list');
  const reload = () => route();
  function draw() {
    const q = search.value.trim().toLowerCase().replace(/\s/g, '');
    const shown = rows.filter(r => !q || r.id.includes(q) || String(info[r.id]?.name || '').toLowerCase().replace(/\s/g, '').includes(q));
    list.replaceChildren(...(shown.length ? shown.map(r => { const u = info[r.id] || {}; return h('div.item', {}, avatar(u.name), h('div.grow', {}, h('div.name', {}, u.name || 'Unknown player'), h('div.faint.mono', {}, `${showId(r.id)} · since ${r.since || '-'}`)),
      h('span.tag', {}, `Lv ${u.level || '-'}`), h('span.faint', {}, agoText(u.seen)),
      h('button.btn.small.gold', { onclick: () => go('gift', { id: r.id }) }, 'Gift'),
      h('button.btn.small.bad', { onclick: act(async () => { if (!await ask({ title: `Remove this ${word}?`, body: `${u.name || showId(r.id)} will lose the ${word} ${creators ? 'access' : 'title'}.${creators ? ' Their published rivers stay.' : ''}`, yes: 'Remove', danger: true })) return; await revoke(kind, r.id); toast('Removed'); reload(); }) }, 'Remove')); }) : [empty(`No ${word}s found.`)]));
  }
  const add = act(async () => {
    const { ids, bad } = parseIds(input.value);
    if (bad.length || ids.length !== 1) return toast('Enter one valid 8-digit Player ID.', true);
    const id = ids[0], snap = await fb.getDoc(ref('users', id));
    if (!snap.exists()) return toast(`ID ${showId(id)} is not in the game.`, true);
    if (rows.some(r => r.id === id)) return toast('Already on the list.', true);
    if (!await ask({ title: `Make ${word}?`, body: `${snap.data().name || 'Player'} (${showId(id)})`, yes: 'Yes, add' })) return;
    await grant(kind, id); toast(`${snap.data().name || 'Player'} is now a ${word}`); reload();
  });
  if (!live()) return;
  draw();
  v.replaceChildren(head(creators ? 'Creators' : 'Partners', creators ? 'Players who can build rivers. They get the Golden Rivers Creator title automatically.' : 'Players with the "Hippo Raft Rush Official Partner" title.'),
    h('div.card.stack', { style: 'margin-bottom:14px' }, h('h2', {}, `New ${word}`), h('div.row', {}, h('div.grow', {}, input), h('button.btn.go', { onclick: add }, `Add ${word}`))),
    h('div.card.stack', {}, h('div.row.between', {}, h('h2', {}, `${rows.length} ${word}${rows.length === 1 ? '' : 's'}`), h('div', { style: 'width:min(300px,100%)' }, search)), list));
}

// ------------------------------------------------------------------ creator forms
async function forms(v, live) {
  const [apps, cr] = await Promise.all([docs(fb.query(col('wow_apply'), fb.limit(500))), docs(fb.query(col('wow_creators'), fb.limit(500)))]);
  if (!live()) return;
  const isCreator = new Set(cr.map(c => c.id));
  const state = a => isCreator.has(a.id) ? 'approved' : a.status === 'denied' ? 'denied' : 'pending';
  apps.sort((a, b) => Number(b.at || 0) - Number(a.at || 0));
  let tab = 'pending';
  const tabs = h('div.tabs'), grid = h('div.grid', { style: 'grid-template-columns:repeat(auto-fill,minmax(330px,1fr))' });
  function draw() {
    const n = k => apps.filter(a => k === 'all' || state(a) === k).length;
    tabs.replaceChildren(...[['pending', 'Pending'], ['approved', 'Approved'], ['denied', 'Denied'], ['all', 'All']].map(([k, l]) => h('button.tab', { class: tab === k ? 'on' : '', onclick: () => { tab = k; draw(); } }, `${l} (${n(k)})`)));
    const shown = apps.filter(a => tab === 'all' || state(a) === tab);
    grid.replaceChildren(...(shown.length ? shown.map(card) : [h('div.card', { style: 'grid-column:1/-1' }, empty(tab === 'pending' ? 'All done. No forms waiting.' : 'Nothing here.'))]));
  }
  function card(a) {
    const st = state(a);
    const yes = h('button.btn.go', { onclick: act(async () => { await grant('creators', a.id); isCreator.add(a.id); a.status = 'approved'; toast(`${a.name || 'Player'} is now a Creator`); draw(); refreshBadge(); }) }, 'APPROVE');
    const no = h('button.btn.bad', { onclick: act(async () => { if (!await ask({ title: 'Deny this form?', body: `${a.name || 'Player'} will see "Not this time" in the game.`, yes: 'Deny', danger: true })) return; await fb.updateDoc(ref('wow_apply', a.id), { status: 'denied' }); await logDo('Creator form denied', showId(a.id)); a.status = 'denied'; toast('Denied'); draw(); refreshBadge(); }) }, 'DENY');
    const again = h('button.btn.small', { onclick: act(async () => { if (!await ask({ title: 'Allow a new application?', body: 'This form is removed and the player can apply again.', yes: 'Allow' })) return; await fb.deleteDoc(ref('wow_apply', a.id)); await logDo('Creator form reset', showId(a.id)); apps.splice(apps.indexOf(a), 1); toast('They can apply again now'); draw(); refreshBadge(); }) }, 'Allow re-apply');
    const remove = h('button.btn.small.bad', { onclick: act(async () => { if (!await ask({ title: 'Remove Creator access?', yes: 'Remove', danger: true })) return; await revoke('creators', a.id); isCreator.delete(a.id); a.status = 'denied'; toast('Removed'); draw(); }) }, 'Remove access');
    return h('div.card.stack', {}, h('div.row', {}, avatar(a.name), h('div.grow', {}, h('div.name', {}, a.name || 'Player'), h('div.faint.mono', {}, `${showId(a.id)} · ${whenText(a.at)}`)), h('span.tag', { class: { pending: 'y', approved: 'g', denied: 'r' }[st] }, st)),
      h('ul.answers', {}, QUESTIONS.map((q, i) => h('li', {}, h('small', {}, q), h('b', {}, a[`q${i + 1}`] || '-')))),
      st === 'pending' ? h('div.row', {}, h('div.grow', { style: 'display:grid' }, yes), h('div.grow', { style: 'display:grid' }, no)) : h('div.row', {}, st === 'approved' ? remove : yes, st === 'denied' ? again : null));
  }
  draw();
  v.replaceChildren(head('Creator Forms', 'Who applied and what they answered. APPROVE gives them Creator mode at once and notifies them.'), tabs, grid);
}

// ------------------------------------------------------------------ players
async function players(v, live, onLeave) {
  let stopView = [];   // the listeners of what is on screen: the recent list, or one player
  const stopAll = () => { stopView.forEach(x => x()); stopView = []; };
  onLeave(stopAll);
  const input = h('input', { placeholder: 'Player ID or name', 'aria-label': 'Search player', onkeydown: e => { if (e.key === 'Enter') find(); } });
  const out = h('div', {}, loading());
  const find = act(async () => {
    const text = input.value.trim(); if (!text) return showRecent();
    out.replaceChildren(loading());
    const digits = text.replace(/\s/g, '');
    if (/^\d+$/.test(digits)) {
      if (!ID_RE.test(digits)) { out.replaceChildren(h('div.note.warn', {}, 'A Player ID has 8 digits.')); return; }
      const s = await fb.getDoc(ref('users', digits));
      if (!s.exists()) { out.replaceChildren(h('div.card', {}, empty('No player with this ID.'))); return; }
      return open({ id: s.id, ...s.data() });
    }
    const rows = await docs(fb.query(col('users'), fb.orderBy('name'), fb.startAt(text), fb.endAt(`${text}`), fb.limit(30)));
    out.replaceChildren(h('div.card', {}, rows.length ? listOf(rows) : empty('Nobody found with this name. Names must match capital and small letters exactly.')));
  });
  const onlineNow = u => u.state !== 'off' && Math.floor(Date.now() / 1000) - Number(u.seen || 0) <= LIVE_SECONDS;
  const listOf = rows => h('div.list', {}, rows.map(u => h('div.item', {}, h('span.dot', { class: onlineNow(u) ? 'on' : '' }), avatar(u.name), h('div.grow', {}, h('div.name', {}, nameOf(u.id, u.name)), h('div.faint.mono', {}, showId(u.id))), h('span.tag', {}, `Lv ${u.level || '-'}`), onlineNow(u) ? h('span.tag.g', {}, u.state === 'race' ? 'racing' : 'online') : h('span.faint', {}, seenText(u.seen)), h('button.btn.small', { onclick: act(() => open(u)) }, 'Open'))));
  async function showRecent() {
    stopAll();
    let rows = [];
    const draw = () => { if (live()) out.replaceChildren(h('div.card.stack', {}, h('div.row.between', {}, h('h2', {}, 'Recently active'), h('span.livepill.small', {}, h('i'), 'LIVE')), rows.length ? listOf(rows) : empty('No players yet.'))); };
    stopView.push(fb.onSnapshot(fb.query(col('users'), fb.orderBy('seen', 'desc'), fb.limit(40)), snap => { rows = snap.docs.map(d => ({ id: d.id, ...d.data() })); rows.forEach(r => learn(r.id, r)); draw(); }, e => out.replaceChildren(h('div.note.danger', {}, friendly(e)))));
    const tick = setInterval(draw, 5000); stopView.push(() => clearInterval(tick));
  }
  async function open(u) {
    stopAll();
    const [c, p, ban, photo] = await Promise.all([fb.getDoc(ref('wow_creators', u.id)), fb.getDoc(ref('partners', u.id)), fb.getDoc(ref('photo_bans', u.id)), fb.getDoc(ref('photos', u.id))]);
    const isC = c.exists(), isP = p.exists(), banned = ban.exists(), image = photo.exists() ? photo.data().pic : '';
    const again = () => open(u);
    const stat = (k, val) => h('div', {}, h('div.faint', {}, k), h('div.name', {}, val));
    // live: the heartbeat (level, last seen, home or racing) and the game's stats report, as they change
    const liveFields = h('div.fields'), statsBox = h('div.fields'), buysBox = h('div.stack', { style: 'gap:6px' }), freeBox = h('div.stack', { style: 'gap:6px' }), timelineBox = h('div.stack', { style: 'gap:6px' }, h('div.faint', {}, 'Timeline'), loading());
    playerTimeline(u, timelineBox, live).catch(e => { console.warn(e); timelineBox.replaceChildren(); });
    stopView.push(fb.onSnapshot(fb.query(col('free_passes'), fb.where('uid', '==', u.id)), snap => {
      if (!live()) return;
      const list = snap.docs.map(d => d.data()).sort((a, b) => Number(b.at) - Number(a.at));
      const most = Math.max(list.length, ...list.map(r => Number(r.number) || 0));
      freeBox.replaceChildren(h('div.faint', {}, 'Free passes (5 ads each)'), list.length
        ? h('div.row', { style: 'gap:8px' }, h('span.tag.g', {}, `${num(most)} free pass${most === 1 ? '' : 'es'}`), h('span.faint', {}, `last ${seenText(Math.floor(Number(list[0].at) / 1000))} · ${num(list.length * 5)} ads watched`))
        : h('div.name', {}, 'None yet'));
    }, () => freeBox.replaceChildren()));
    stopView.push(fb.onSnapshot(fb.query(col('purchases'), fb.where('uid', '==', u.id)), snap => {
      if (!live()) return;
      const list = snap.docs.map(d => d.data()).sort((a, b) => Number(b.at) - Number(a.at));
      buysBox.replaceChildren(h('div.faint', {}, 'Purchases'), list.length ? h('div.chips', {}, list.map(r => h('span.tag', { class: r.kind === 'pass' ? 'y' : 'b', title: r.order || '' },
        `${r.kind === 'pass' ? 'HIPPO PASS' : `${num(r.pearls)} Pearls`} · ${r.amount ? money(r.amount, r.currency) : r.price || ''} · ${whenText(Math.floor(Number(r.at) / 1000))}`))) : h('div.name', {}, 'None yet'));
    }, () => buysBox.replaceChildren()));
    let seasonRp = null;
    seasonNow().then(({ current }) => fb.getDoc(ref(`ranked_s${SEASON_RESTART + current}`, u.id))).then(d => { if (d && d.exists()) { seasonRp = Number(d.data().score) || 0; drawLiveFields(); } }).catch(() => {});
    const drawLiveFields = () => { if (!live()) return; const on = onlineNow(u); liveFields.replaceChildren(stat('Level', u.level || '-'), stat('Rank Points', Number(u.rp) >= 0 ? u.rp : seasonRp !== null ? num(seasonRp) : 'Not ranked'), stat('Last seen', on ? 'online now' : seenText(u.seen)), stat('Now', !on ? 'Offline' : u.state === 'race' ? `Racing ${u.river || ''}` : 'Home')); };
    drawLiveFields();
    stopView.push(fb.onSnapshot(ref('users', u.id), snap => { if (snap.exists()) { Object.assign(u, snap.data()); drawLiveFields(); } }, console.warn));
    stopView.push(fb.onSnapshot(ref('stats_players', u.id), snap => {
      if (!live()) return;
      if (!snap.exists()) { statsBox.replaceChildren(h('p.faint', {}, 'No game stats from this player yet (older game version).')); return; }
      const x = snap.data();
      const verTag = h('span.tag', {}, '...');
      appConfig().then(c => { const l = c.latestVersion; if (!x.version || !l) verTag.remove(); else if (verCmp(x.version, l) >= 0) { verTag.className = 'tag g'; verTag.textContent = 'latest'; } else { verTag.className = 'tag y'; verTag.textContent = `older (latest v${l})`; } });
      statsBox.replaceChildren(stat('Country', `${flag(x.country)} ${countryName(x.country)}`), stat('Time played', hours(x.seconds)), stat('Races', num(x.races || 0)), stat('Sessions', num(x.sessions || 0)),
        stat('Ads seen', `${num(x.ads || 0)} (R ${num(x.rewarded || 0)} · I ${num(x.interstitial || 0)} · B ${num(x.banner || 0)} · N ${num(x.native || 0)})`), stat('Game version', x.version ? h('span', {}, `v${x.version}`, x.build ? h('span.faint', {}, ` (build ${x.build})`) : null, ' ', verTag) : '-'),
        stat('First day', x.firstDay ? dayLabel(String(x.firstDay)) : '-'), stat('Last report', seenText(x.lastAt)));
    }, console.warn));
    const tick = setInterval(drawLiveFields, 5000); stopView.push(() => clearInterval(tick));
    out.replaceChildren(h('div.card.stack', {},
      h('div.row', {}, avatar(u.name, image), h('div.grow', {}, h('h2', {}, nameOf(u.id, u.name)), h('div.faint.mono', {}, `ID ${showId(u.id)}`)), isC ? h('span.tag.p', {}, 'Creator') : null, isP ? h('span.tag.y', {}, 'Partner') : null, banned ? h('span.tag.r', {}, 'Photo banned') : null),
      liveFields, statsBox, buysBox, freeBox, timelineBox,
      h('div.row', {},
        h('button.btn.gold', { onclick: () => go('gift', { id: u.id }) }, icon('gift'), 'Send gift'),
        h(`button.btn.${isC ? 'bad' : 'go'}`, { onclick: act(async () => { if (!await ask({ title: isC ? 'Remove Creator?' : 'Make Creator?', body: u.name || showId(u.id), danger: isC })) return; await (isC ? revoke : grant)('creators', u.id); toast('Done'); await again(); }) }, isC ? 'Remove Creator' : 'Make Creator'),
        h(`button.btn.${isP ? 'bad' : 'go'}`, { onclick: act(async () => { if (!await ask({ title: isP ? 'Remove the Partner title?' : 'Give the Partner title?', body: u.name || showId(u.id), danger: isP })) return; await (isP ? revoke : grant)('partners', u.id); toast('Done'); await again(); }) }, isP ? 'Remove Partner' : 'Give Partner title'),
        image ? h('button.btn', { onclick: act(async () => { if (!await ask({ title: 'Remove the profile photo?', yes: 'Remove', danger: true })) return; await removePhoto(u.id); toast('Photo removed'); await again(); }) }, 'Remove photo') : null,
        h('button.btn', { onclick: act(async () => { if (!await ask({ title: banned ? 'Lift the photo ban?' : 'Ban profile photos?', body: banned ? '' : 'This player will not be able to set a new profile photo.', danger: !banned })) return; await setPhotoBan(u.id, !banned); toast('Done'); await again(); }) }, banned ? 'Unban photo' : 'Ban photo')),
      h('button.btn.small.ghost', { style: 'justify-self:start', onclick: act(showRecent) }, 'Back to list')));
  }
  v.replaceChildren(head('Players', 'Find any player by ID or name.'), h('div.card', { style: 'margin-bottom:14px' }, h('div.row', {}, h('div.grow', {}, input), h('button.btn.gold', { onclick: find }, 'Search'))), out);
  const wanted = prefill && prefill.id; prefill = null;
  if (wanted) { input.value = wanted; await find(); } else await showRecent();
}
async function removePhoto(id) {
  await fb.setDoc(ref('photos', id), { pic: '', at: String(Math.floor(Date.now() / 1000)) });
  await logDo('Photo removed', showId(id));
}
async function setPhotoBan(id, on) {
  if (on) await fb.setDoc(ref('photo_bans', id), { at: String(Math.floor(Date.now() / 1000)) }); else await fb.deleteDoc(ref('photo_bans', id));
  await logDo(on ? 'Photo banned' : 'Photo unbanned', showId(id));
}

// ------------------------------------------------------------------ rivers
const riverMode = ver => { const m = String(ver || '').match(/m(\d)/); return MODES[m ? Number(m[1]) : 0] || 'BASIC'; };
async function deleteRiver(r) {
  const [cm, rt] = await Promise.all([docs(col(`wow_rivers/${r.id}/comments`)), docs(col(`wow_rivers/${r.id}/ratings`))]);
  await inBatches([...cm.map(x => ref('wow_rivers', r.id, 'comments', x.id)), ...rt.map(x => ref('wow_rivers', r.id, 'ratings', x.id))], (b, x) => b.delete(x));
  const b = fb.writeBatch(db); b.delete(ref('wow_maps', r.id)); b.delete(ref('wow_rivers', r.id)); await b.commit();
  await logDo('River deleted', `${r.title || r.id} (${r.id})`);
}
async function rivers(v, live) {
  const rows = await docs(fb.query(col('wow_rivers'), fb.limit(300)));
  if (!live()) return;
  rows.sort((a, b) => Number(b.plays || 0) - Number(a.plays || 0));
  const search = h('input', { placeholder: 'River or creator name', 'aria-label': 'Search rivers', oninput: () => draw() });
  const grid = h('div.grid');
  async function comments(r) {
    const box = h('div', {}, loading()); sheet(`Comments: ${r.title || r.id}`, box);
    const c = await docs(col(`wow_rivers/${r.id}/comments`));
    box.replaceChildren(c.length ? h('div.list', {}, c.map(x => { const row = h('div.item', {}, h('div.grow', {}, h('div.name', {}, x.name || 'Player'), h('div.muted', { style: 'overflow-wrap:anywhere' }, x.text || '')), h('button.btn.small.bad', { onclick: act(async () => { await fb.deleteDoc(ref('wow_rivers', r.id, 'comments', x.id)); await logDo('Comment deleted', `${r.title}: ${x.text}`); row.remove(); toast('Comment deleted'); }) }, 'Delete')); return row; })) : empty('No comments.'));
  }
  function draw() {
    const q = search.value.trim().toLowerCase();
    const shown = rows.filter(r => !q || `${r.title} ${r.creator}`.toLowerCase().includes(q));
    grid.replaceChildren(...(shown.length ? shown.map(r => {
      const src = pic(r.thumb), rating = Number(r.rcount) ? (Number(r.rsum) / Number(r.rcount)).toFixed(1) : '-';
      return h('div.card.river', {}, src ? h('img.thumb', { src, alt: '', loading: 'lazy' }) : h('div.thumb'),
        h('div.row.between', {}, h('h3', { style: 'overflow-wrap:anywhere' }, r.title || r.id), h('span.tag.p', {}, riverMode(r.ver))),
        h('div.faint', {}, `by ${r.creator || 'Player'} · ${Number(r.plays || 0)} plays · ${rating} stars`),
        h('div.row', {}, h('button.btn.small', { onclick: act(() => comments(r)) }, 'Comments'), h('button.btn.small.bad', { onclick: act(async () => { if (!await ask({ title: 'Delete this river?', body: `"${r.title}" is removed for everyone, forever, with its plays, stars and comments.`, yes: 'Delete forever', danger: true, word: 'DELETE' })) return; await deleteRiver(r); rows.splice(rows.indexOf(r), 1); toast('River deleted'); draw(); }) }, 'Delete')));
    }) : [h('div.card', { style: 'grid-column:1/-1' }, empty('No rivers found.'))]));
  }
  draw();
  v.replaceChildren(head('Rivers', 'Rivers built by players.', h('div', { style: 'width:min(300px,100%)' }, search)), grid);
}

// ------------------------------------------------------------------ reports
async function reports(v, live) {
  const [rr, pr] = await Promise.all([docs(fb.query(col('wow_reports'), fb.limit(200))), docs(fb.query(col('photo_reports'), fb.limit(200)))]);
  if (!live()) return;
  const riverCache = {};
  const river = async id => { if (!(id in riverCache)) { const s = await fb.getDoc(ref('wow_rivers', id)); riverCache[id] = s.exists() ? { id, ...s.data() } : null; } return riverCache[id]; };
  let tab = 'rivers';
  const tabs = h('div.tabs'), box = h('div.card');
  const dropRiverReport = async r => { await fb.deleteDoc(ref('wow_reports', r.id)); rr.splice(rr.indexOf(r), 1); };
  async function draw() {
    tabs.replaceChildren(h('button.tab', { class: tab === 'rivers' ? 'on' : '', onclick: () => { tab = 'rivers'; draw(); } }, `Rivers & comments (${rr.length})`), h('button.tab', { class: tab === 'photos' ? 'on' : '', onclick: () => { tab = 'photos'; draw(); } }, `Photos (${pr.length})`));
    box.replaceChildren(loading());
    if (tab === 'rivers') {
      const rows = await Promise.all(rr.map(async r => {
        const rv = await river(r.rid); let cm = null;
        if (r.cid && rv) { const s = await fb.getDoc(ref('wow_rivers', r.rid, 'comments', r.cid)); cm = s.exists() ? s.data() : null; }
        return h('div.item', {}, h('div.grow', {}, h('div.row', {}, h('span.tag.r', {}, r.cid ? 'comment' : 'river'), h('span.name', {}, rv ? rv.title : `${r.rid} (already deleted)`)), r.cid ? h('div.muted', { style: 'overflow-wrap:anywhere' }, cm ? `${cm.name || 'Player'}: ${cm.text}` : 'Comment already deleted') : null, h('div.faint', {}, `reported by ${showId(r.uid || '-')}`)),
          r.cid && cm ? h('button.btn.small.bad', { onclick: act(async () => { await fb.deleteDoc(ref('wow_rivers', r.rid, 'comments', r.cid)); await dropRiverReport(r); await logDo('Reported comment deleted', cm.text); toast('Comment deleted'); draw(); }) }, 'Delete comment') : null,
          !r.cid && rv ? h('button.btn.small.bad', { onclick: act(async () => { if (!await ask({ title: 'Delete this river?', body: `"${rv.title}" is removed forever.`, yes: 'Delete forever', danger: true, word: 'DELETE' })) return; await deleteRiver(rv); riverCache[r.rid] = null; await dropRiverReport(r); toast('River deleted'); draw(); }) }, 'Delete river') : null,
          h('button.btn.small', { onclick: act(async () => { await dropRiverReport(r); await logDo('Report dismissed', r.rid); toast('Report dismissed'); draw(); }) }, 'Ignore'));
      }));
      box.replaceChildren(rows.length ? h('div.list', {}, rows) : empty('No reports. All clear.'));
    } else {
      const byTarget = {}; pr.forEach(r => { (byTarget[r.target] ||= []).push(r); });
      const clear = async t => { await inBatches(byTarget[t], (b, x) => b.delete(ref('photo_reports', x.id))); byTarget[t].forEach(x => pr.splice(pr.indexOf(x), 1)); };
      const rows = await Promise.all(Object.keys(byTarget).map(async t => {
        const [p, u] = await Promise.all([fb.getDoc(ref('photos', t)), fb.getDoc(ref('users', t))]);
        const image = p.exists() ? p.data().pic : '', name = u.exists() ? u.data().name : 'Player';
        return h('div.item', {}, avatar(name, image), h('div.grow', {}, h('div.name', {}, name), h('div.faint.mono', {}, `${showId(t)} · ${byTarget[t].length} report${byTarget[t].length > 1 ? 's' : ''}`), image ? null : h('div.faint', {}, 'Photo already removed')),
          image ? h('button.btn.small', { onclick: () => sheet(`Photo: ${name}`, h('img', { src: pic(image), alt: '', style: 'max-width:100%;border-radius:12px' })) }, 'View') : null,
          h('button.btn.small.bad', { onclick: act(async () => { if (!await ask({ title: 'Remove the photo and ban?', body: `${name} will not be able to set a new photo.`, yes: 'Remove + Ban', danger: true })) return; await removePhoto(t); await setPhotoBan(t, true); await clear(t); toast('Done'); draw(); }) }, 'Remove + Ban'),
          h('button.btn.small', { onclick: act(async () => { await removePhoto(t); await clear(t); toast('Photo removed'); draw(); }) }, 'Remove'),
          h('button.btn.small', { onclick: act(async () => { await clear(t); await logDo('Photo report dismissed', showId(t)); toast('Report dismissed'); draw(); }) }, 'Ignore'));
      }));
      box.replaceChildren(rows.length ? h('div.list', {}, rows) : empty('No photo reports.'));
    }
  }
  v.replaceChildren(head('Reports', 'What players reported.'), tabs, box);
  await draw();
}

// ------------------------------------------------------------------ game settings
async function settings(v, live) {
  const [appS, seasonS] = await Promise.all([fb.getDoc(ref('config', 'app')), fb.getDoc(ref('config', 'season'))]);
  if (!live()) return;
  const app = appS.exists() ? appS.data() : {}, season = seasonS.exists() ? seasonS.data() : {};
  const input = (val, ph) => h('input', { value: val || '', placeholder: ph || '' });
  const min = input(app.minVersion, 'Empty = no forced update'), latest = input(app.latestVersion, '1.50'), f = [1, 2, 3].map(i => input(app[`feature${i}`], `Feature ${i}`));
  const toLocal = sec => { const d = new Date(Number(sec) * 1000); return isNaN(d) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const start = h('input', { type: 'datetime-local', value: season.start ? toLocal(season.start) : '', 'aria-label': 'Season start' });
  const saveApp = act(async () => {
    const m = min.value.trim(), l = latest.value.trim();
    if (m && !/^\d+(\.\d+)*$/.test(m)) return toast('Write the version like 1.50', true);
    if (l && !/^\d+(\.\d+)*$/.test(l)) return toast('Write the version like 1.50', true);
    if (m !== (app.minVersion || '') && m) { if (!await ask({ title: 'Force an update?', body: `Players with a version older than ${m} will NOT be able to play until they update.\n\nFirst make sure ${m} is live on Google Play.`, yes: 'Force update', danger: true, word: 'UPDATE' })) return; }
    const data = { minVersion: m, latestVersion: l, feature1: f[0].value.trim(), feature2: f[1].value.trim(), feature3: f[2].value.trim() };
    await fb.setDoc(ref('config', 'app'), data, { merge: true }); Object.assign(app, data); appConfigP = null; await logDo('Update settings saved', `min ${m || 'none'}, latest ${l || '-'}`); toast('Saved');
  });
  const saveSeason = act(async () => {
    const d = new Date(start.value); if (isNaN(d)) return toast('Pick a date.', true);
    if (!await ask({ title: 'Change the season date?', body: 'This changes everyone\'s season number and days left. A wrong date can break the rankings.', yes: 'Change', danger: true, word: 'SEASON' })) return;
    const sec = String(Math.floor(d.getTime() / 1000)); await fb.setDoc(ref('config', 'season'), { start: sec }, { merge: true }); await logDo('Season start changed', whenText(sec)); toast('Saved');
  });
  v.replaceChildren(head('Game Settings', 'Forced updates and the ranked season.'), h('div.two', {},
    h('div.card.stack', {}, h('h2', {}, 'App update'), h('div.note.warn', {}, 'A wrong minimum version locks players out of the game. Write the version exactly as the game does: 1.50 (1.5 is different).'),
      h('div.fields', { style: 'grid-template-columns:repeat(auto-fit,minmax(180px,1fr))' }, field('Minimum version (force update)', min), field('Latest version', latest)), f.map((x, i) => field(`What's new ${i + 1}`, x)), h('button.btn.go', { onclick: saveApp }, 'Save')),
    h('div.card.stack', {}, h('h2', {}, 'Ranked season'), h('p.muted', {}, 'When Season 1 started. Every season lasts 60 days.'), field('Season 1 start', start), h('button.btn.bad', { onclick: saveSeason }, 'Change date'))));
}

async function activity(v, live, onLeave) {
  const box = h('div.card', {}, loading());
  v.replaceChildren(head('Activity Log', 'Everything done from this panel.', h('span.livepill', {}, h('i'), 'LIVE')), box);
  onLeave(fb.onSnapshot(fb.query(col('admin_log'), fb.orderBy('at', 'desc'), fb.limit(150)), snap => {
    if (!live()) return;
    const rows = snap.docs.map(d => d.data());
    box.replaceChildren(rows.length ? h('div.list', {}, rows.map(l => h('div.item', {}, h('div.grow', {}, h('div.name', {}, l.action), h('div.muted', { style: 'overflow-wrap:anywhere' }, l.detail || '')), h('span.faint', {}, whenText(l.at))))) : empty('Nothing has happened yet.'));
  }, e => box.replaceChildren(h('div.note.danger', {}, friendly(e)))));
}

// ------------------------------------------------------------------ analytics
// A day runs on India time, the same as in the game. Finished days never change, so they are kept in this browser.
const IST = 330 * 60000;
const istDate = (back = 0) => new Date(Date.now() + IST - back * 86400000);
const dayKey = (back = 0) => { const d = istDate(back); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`; };
const dayLabel = key => new Date(Date.UTC(+key.slice(0, 4), +key.slice(4, 6) - 1, +key.slice(6))).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const num = n => n === null || n === undefined ? '-' : Number(n).toLocaleString('en-IN');
function hours(sec) {
  const s = Number(sec) || 0; if (s < 60) return `${s}s`;
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${m}m` : `${m}m`;
}
const EMPTY_DAY = { players: 0, seconds: 0, sessions: 0, races: 0, fresh: 0, rewarded: 0, interstitial: 0, banner: 0, native: 0 };
// One measure per query: several sums in one query would need a custom Firestore index for every combination.
const SUMS = { seconds: 'seconds', sessions: 'sessions', races: 'races', fresh: 'new', rewarded: 'rewarded', interstitial: 'interstitial', banner: 'banner', native: 'native' };
async function totals(path) {
  const c = col(path);
  try {
    const players = (await fb.getCountFromServer(c)).data().count;
    if (!players) return { ...EMPTY_DAY };   // nobody that day: one read instead of nine
    const got = await Promise.all(Object.entries(SUMS).map(async ([key, field]) => [key, (await fb.getAggregateFromServer(c, { v: fb.sum(field) })).data().v || 0]));
    return { ...EMPTY_DAY, players, ...Object.fromEntries(got) };
  } catch (e) {
    if (quotaHit(e)) throw e;
    console.warn('sums, adding up instead', e);   // the server could not count: add up the players (at most 10,000)
    const snap = await fb.getDocs(fb.query(c, fb.limit(10000)));
    const t = { ...EMPTY_DAY, players: snap.size };
    snap.docs.forEach(d => { const x = d.data(); for (const [key, field] of Object.entries(SUMS)) t[key] += Number(x[field]) || 0; });
    return t;
  }
}
async function dayTotals(key, today) {
  const cacheKey = `hippoAdmin.day.${key}`;
  if (!today) { try { const c = JSON.parse(localStorage.getItem(cacheKey) || 'null'); if (c) return c; } catch { /* read it again */ } }
  let t;
  try { t = await totals(`stats_days/${key}/players`); }
  catch (e) { console.warn('day', key, e); return { ...EMPTY_DAY, failed: true }; }   // shown as 0 for now, never remembered
  if (key < dayKey(1)) { try { localStorage.setItem(cacheKey, JSON.stringify(t)); } catch { /* full */ } }
  return t;
}
const addUp = list => list.reduce((s, d) => { for (const k of Object.keys(EMPTY_DAY)) s[k] += d[k] || 0; return s; }, { ...EMPTY_DAY });
const adsOf = d => (d.rewarded || 0) + (d.interstitial || 0) + (d.banner || 0) + (d.native || 0);
const regionNames = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; } })();
const countryName = c => { if (!c || c === 'XX') return 'Unknown'; try { return regionNames ? regionNames.of(c) : c; } catch { return c; } };
const flag = c => !c || c === 'XX' || !/^[A-Z]{2}$/.test(c) ? '🌍' : String.fromCodePoint(...[...c].map(x => 127397 + x.charCodeAt(0)));

/** One measure over the last 30 days: bars from a common zero, the value on hover or tap, and the same numbers as a table. */
function dayChart(days, metric) {
  const value = d => metric.get(d.t), most = Math.max(1, ...days.map(value));
  const top = (() => { const want = most / 4, p = 10 ** Math.floor(Math.log10(want)); for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= want) return (metric.whole ? Math.max(Math.ceil(m * p), 1) : m * p) * 4; return most; })();
  const tip = h('div.tip', { hidden: true, role: 'status' });
  const plot = h('div.plot', {}, [4, 3, 2, 1, 0].map(i => h('div.gridline', { style: `bottom:${i * 25}%` }, h('span', {}, metric.axis(top * i / 4)))),
    h('div.bars', {}, days.map(d => {
      const v = value(d), show = () => { tip.hidden = false; tip.replaceChildren(h('b', {}, metric.text(v)), h('span', {}, `${metric.name} · ${dayLabel(d.key)}`)); };
      return h('button.barhit', { 'aria-label': `${dayLabel(d.key)}: ${metric.text(v)} ${metric.name}`, onmouseenter: show, onfocus: show, onclick: show, onmouseleave: () => { tip.hidden = true; } },
        h('i', { style: `height:${v ? Math.max(v / top * 100, 1.5) : 0}%` }));
    })));
  const axis = h('div.xaxis', {}, days.map((d, i) => h('span', {}, i % 5 === 4 || i === days.length - 1 ? dayLabel(d.key) : '')));
  const table = h('details.datatable', {}, h('summary', {}, 'Show as table'), h('div.scroll', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Day'), h('th.n', {}, metric.name))),
    h('tbody', {}, [...days].reverse().map(d => h('tr', {}, h('td', {}, dayLabel(d.key)), h('td.n', {}, metric.text(value(d)))))))));
  return h('div.chart', {}, h('div.tipwrap', {}, tip), plot, axis, table);
}

// Everything on this page is live: Firestore listeners push each change the moment the game sends it, instead of the page
// asking again on a timer. Every listener reads a bounded number of documents and the big totals are counted and summed on
// the server, so the page costs the same with a hundred players or a million.
const nowSec = () => Math.floor(Date.now() / 1000);
const LIVE_SECONDS = 200;      // the game beats every 90 s: two missed beats and the player has gone
const PRESENCE_CAP = 1000;     // players the live list holds; past this the live number is counted on the server
const TOP_SIZES = [25, 50, 100];
function seenText(sec) {
  const n = Number(sec); if (!n) return 'never';
  const s = Math.max(0, nowSec() - n);
  if (s < 10) return 'just now'; if (s < 60) return `${s}s ago`; if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`; const dd = Math.floor(s / 86400); return dd === 1 ? '1 day ago' : `${dd} days ago`;
}
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
/** Redraws a box without losing where its scrolling list was: a live list that jumps to the top on every update can't be read. */
function keepScroll(box, selector, redraw) {
  const old = box.querySelector(selector), top = old ? old.scrollTop : 0;
  redraw();
  const now = box.querySelector(selector);
  if (now && top) now.scrollTop = top;
}
function csv(rows, name = 'hippo-top-players') {
  const cell = x => { const s = String(x ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const blob = new Blob([rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `${name}-${dayKey()}.csv` }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ------------------------------------------------------------------ time played, to the second
// The game adds each player's seconds to the server every minute (an older game every three) and beats its heartbeat every
// 40 s. A player who is online has also played the time since their own last report. The server's sum plus that, player
// by player, moves every second and lands on the server's number as each report comes in: nothing counted twice, nothing
// lost, and when a player stops, their part stops with them.
const UNREPORTED_MOST = 200;   // one report's worth and a little: past this a player's time waits for their next report
const PLAY_MEM = 'hippoAdmin.play.v1';   // who is playing since when: shared by the pages, so a refresh or a page change carries on
function playClock(listen, liveNow, userOf, onLeave) {
  const reports = new Map();   // id -> the game's time of their last report, for everyone who reported in the last 15 min
  const covered = new Map();   // the same, as of the last time the server added up: the time before it is in the sums
  const sighted = new Map();   // id -> when they were seen to start playing (their time before it is not counted)
  const playing = new Map();   // id -> 0 while playing, else when they stopped (kept until their last report is in the sums)
  let stop = null, gotReports = false, gotPresence = false, wake = null, ticks = 0;
  const ready = new Promise(r => { wake = r; });
  const check = () => { if (gotReports && gotPresence) wake(); };
  function watch() {
    if (stop) stop();
    stop = listen(fb.query(col('stats_players'), fb.where('lastAt', '>=', nowSec() - 900), fb.orderBy('lastAt', 'desc'), fb.limit(PRESENCE_CAP)), snap => {
      reports.clear(); snap.docs.forEach(d => reports.set(d.id, Number(d.data().lastAt) || 0));
      gotReports = true; check();
    });
  }
  // A player's time counts from their last report, but never from before they were seen playing: a player back after a
  // break has not reported this session yet. One already playing when the panel opened counts from that moment, and their
  // next report (within a minute) brings what came before. So it never shows more than was really played.
  const start = (id, at) => Math.max(at, sighted.get(id) || 0);
  /** Seconds this player has played that the server does not have yet, counted from `at`, their report the caller holds. */
  function extra(id, at) {
    const left = playing.get(id);
    if (left === undefined) return 0;
    return Math.min(Math.max((left || nowSec()) - start(id, Number(at) || 0), 0), UNREPORTED_MOST);
  }
  /** Once a second: who is playing now, and all they have played that the last server sum does not have. */
  function tick() {
    const now = nowSec(), here = new Set();
    for (const u of liveNow()) {
      here.add(u.id);
      if (playing.get(u.id) === 0) continue;
      sighted.set(u.id, now); playing.set(u.id, 0);
    }
    for (const [id, left] of playing) {
      if (!left) {
        if (here.has(id) || !gotPresence) continue;
        const u = userOf(id), seen = Number(u && u.seen) || now;
        playing.set(id, Math.min(now, u && u.state === 'off' ? seen : seen + 40));   // the heartbeat stopped: they played until about then
      } else if ((covered.get(id) || 0) >= left - 5 || now - left > 600) { playing.delete(id); sighted.delete(id); }
    }
    let sum = 0;
    for (const id of playing.keys()) sum += extra(id, covered.get(id) || 0);
    if (++ticks % 3 === 0) save();
    return sum;
  }
  function save() { try { localStorage.setItem(PLAY_MEM, JSON.stringify({ at: nowSec(), p: [...playing].map(([id, left]) => [id, left, start(id, covered.get(id) || 0)]) })); } catch { /* full or blocked */ } }
  try {   // carry on from the last page, if it was only a moment ago
    const o = JSON.parse(localStorage.getItem(PLAY_MEM) || 'null');
    if (o && Array.isArray(o.p) && nowSec() - o.at < 180) for (const [id, left, from] of o.p) { playing.set(id, left || 0); sighted.set(id, from); }
  } catch { /* start fresh */ }
  addEventListener('pagehide', save); onLeave(() => { save(); removeEventListener('pagehide', save); });
  return {
    watch, tick, extra, ready,
    /** Call as the server's sums come in: from now on everything before each player's last report is in them. */
    synced() { covered.clear(); reports.forEach((at, id) => covered.set(id, at)); },
    presenceIn() { if (!gotPresence) { gotPresence = true; check(); } },
    reportAt: id => reports.get(id) || 0,
    isPlaying: id => playing.get(id) === 0,
    playingCount() { let n = 0; for (const left of playing.values()) if (!left) n++; return n; },
  };
}
/** Runs `fn` once each new second. Checked four times a second: a browser that delays timers (energy saver, a busy tab)
 *  can stretch a plain one-second timer to two, and the counters would visibly skip. */
function eachSecond(every, fn) { let last = 0; every(250, () => { const s = nowSec(); if (s !== last) { last = s; fn(); } }); }
/** Waits for a promise, but never longer than `ms`. */
const atMost = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);

async function analytics(v, live, onLeave) {
  const startDay = dayKey();
  const stops = [], timers = [];
  onLeave(() => { stops.splice(0).forEach(s => { try { s(); } catch { /* gone */ } }); timers.splice(0).forEach(clearInterval); });
  let lastPush = Date.now(), healthy = true;
  const status = h('span.livepill', {}, h('i'), 'LIVE'), stamp = h('span.faint', {}, 'Connecting...');
  function setHealthy(ok) {
    if (ok === healthy) return; healthy = ok;
    status.className = ok ? 'livepill' : 'livepill off';
    status.replaceChildren(h('i'), ok ? 'LIVE' : 'RECONNECTING');
  }
  /** A Firestore listener that stops when the page is left. Returns its own stop. */
  function listen(q, next) {
    const stop = fb.onSnapshot(q, { includeMetadataChanges: true }, snap => {
      if (!live()) return;
      setHealthy(!snap.metadata.fromCache || navigator.onLine);
      if (snap.metadata.hasPendingWrites) return;
      lastPush = Date.now(); stamp.textContent = 'Updated just now'; next(snap);
    }, e => { console.warn(e); setHealthy(false); stamp.textContent = friendly(e); });
    stops.push(stop);
    return () => { stop(); const i = stops.indexOf(stop); if (i >= 0) stops.splice(i, 1); };
  }
  const every = (ms, fn) => timers.push(setInterval(() => { if (live()) fn(); }, ms));

  const tiles = h('div.stats'), adsBox = h('div.card.stack'), trend = h('div.card.stack'), geo = h('div.card.stack'), top = h('div.card.stack'),
    health = h('div.card.stack'), now = h('div.card.stack'), feed = h('div.card.stack');
  v.replaceChildren(head('Analytics', 'All the game data, live: every change shows up here the moment it happens.', h('div.row', {}, status, stamp)),
    tiles, h('div.two', { style: 'margin-bottom:16px' }, now, feed), top, h('div.two', { style: 'margin:16px 0' }, trend, adsBox), h('div.two', {}, geo, health));
  [now, feed, top, trend, adsBox, geo, health].forEach(c => c.append(loading()));

  // ---------------------------------------------------------------- who is in the game right now
  // users/{id}.seen is the game's heartbeat (every 40 s, and at once when a race starts or ends). One listener over the
  // last few minutes of beats; the window slides forward every two minutes, and players drop out of it on this clock.
  const online = new Map();
  let presenceCapped = false, serverLive = null, stopPresence = null;
  function watchPresence() {
    if (stopPresence) stopPresence();
    const since = String(nowSec() - 180);
    stopPresence = listen(fb.query(col('users'), fb.where('seen', '>=', since), fb.orderBy('seen', 'desc'), fb.limit(PRESENCE_CAP)), snap => {
      online.clear(); snap.docs.forEach(d => { online.set(d.id, { id: d.id, ...d.data() }); learn(d.id, d.data()); });
      presenceCapped = snap.size >= PRESENCE_CAP;
      play.presenceIn(); drawLive(); drawTopSoon();
    });
  }
  const isLive = u => u && u.state !== 'off' && nowSec() - Number(u.seen || 0) <= LIVE_SECONDS;
  const livePlayers = () => [...online.values()].filter(isLive).sort((a, b) => (b.state === 'race') - (a.state === 'race') || Number(b.seen) - Number(a.seen));
  const play = playClock(listen, livePlayers, id => online.get(id) || presence.get(id), onLeave);
  function drawLive() {
    const list = livePlayers(), racing = list.filter(u => u.state === 'race').length;
    const shown = presenceCapped && serverLive !== null ? serverLive : list.length;
    liveTile.b.textContent = presenceCapped && serverLive !== null ? num(serverLive) : num(list.length) + (presenceCapped ? '+' : '');
    liveTile.small.textContent = `${num(racing)} racing · ${num(Math.max(0, list.length - racing))} on home`;
    keepScroll(now, '.livelist', () => now.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Playing now'), h('span.tag.g', {}, `${num(shown)} online`)),
      list.length ? h('div.list.livelist', {}, list.slice(0, 60).map(u => h('button.item.linkrow', { onclick: () => go('players', { id: u.id }) }, h('span.dot.on', { 'aria-hidden': 'true' }), avatar(nameOf(u.id, u.name)),
        h('div.grow', {}, h('div.name', {}, nameOf(u.id, u.name)), h('div.faint', {}, u.state === 'race' ? `Racing ${u.river || ''}`.trim() : 'On home screen', ` · Lv ${levelOf(u.id, u.level)}`)),
        h('span.tag', { class: u.state === 'race' ? 'g' : 'b' }, u.state === 'race' ? 'race' : 'home'), h('span.faint.mono', {}, seenText(u.seen))))) : empty('Nobody is online right now.'),
      ...(list.length > 60 ? [h('p.faint', {}, `+${num(list.length - 60)} more players online`)] : [])));
  }

  // ---------------------------------------------------------------- the totals (counted and summed on the server)
  const tile = (label, c) => { const b = h('b', {}, '-'), small = h('small', {}, ''); return { b, small, el: h('div.stat.flat', { style: `--c:${c}` }, b, h('span', {}, label), small) }; };
  const liveTile = tile('Live now', 'var(--green)'), T = {
    today: tile('Played today', 'var(--blue)'), month: tile('Played this month', 'var(--pink)'), fresh: tile('New today', '#a8a29e'), users: tile('Total players', 'var(--gold)'),
    avg: tile('Avg time today', 'var(--gold)'), races: tile('Races today', 'var(--blue)'), ads: tile('Ads today', 'var(--green)'), hours: tile('Hours today (all players)', 'var(--pink)'),
    allHours: tile('Hours all time (all players)', 'var(--pink)'),
  };
  T.hours.b.classList.add('mono', 'tick'); T.allHours.b.classList.add('mono', 'tick');
  tiles.replaceChildren(liveTile.el, ...Object.values(T).map(t => t.el));
  let days = [], held = null, totalsBusy = false, totalsAgain = false, lastTotals = 0, todayShown = 0, allShown = 0;
  const setTile = (t, text, sub) => { if (t.b.textContent !== text && t.b.textContent !== '-') { t.el.classList.remove('flash'); void t.el.offsetWidth; t.el.classList.add('flash'); } t.b.textContent = text; t.small.textContent = sub || ''; };
  let totalsP = null;
  function readTotals() {
    if (totalsBusy) { totalsAgain = true; return totalsP || Promise.resolve(); }
    return (totalsP = readTotalsNow());
  }
  async function readTotalsNow() {
    totalsBusy = true; lastTotals = Date.now();
    try {
      if (!held) await atMost(play.ready, 6000);   // the first sums wait for who is playing, so the hours start from the right place
      const [today, all, month, users] = await Promise.all([dayTotals(dayKey(), true), totals('stats_players').catch(e => { console.warn(e); return held ? held.all : { ...EMPTY_DAY }; }),
        count(col(`stats_months/${dayKey().slice(0, 6)}/players`)).then(n => n ?? (held ? held.month : 0)), count(col('users')).then(n => n ?? (held ? held.users : 0))]);
      if (presenceCapped) serverLive = (await count(fb.query(col('users'), fb.where('seen', '>=', String(nowSec() - LIVE_SECONDS))))) ?? serverLive;
      if (!live()) return;
      play.synced();
      held = { today, all, month, users }; tickPlay();
      if (days.length) days[days.length - 1].t = today;
      drawTotals();
    } catch (e) { console.warn(e); } finally { totalsBusy = false; if (totalsAgain) { totalsAgain = false; setTimeout(readTotals, 3000); } }
  }
  // New data from the game: the totals follow within seconds, but at most once every 10 s however busy it gets.
  let totalsSoon = null;
  function totalsChanged() {
    if (totalsSoon) return;
    totalsSoon = setTimeout(() => { totalsSoon = null; if (live()) readTotals(); }, Math.max(1500, 60000 - (Date.now() - lastTotals)));
  }
  onLeave(() => clearTimeout(totalsSoon));
  function drawTotals() {
    if (!held) return;
    const { today, all, month, users } = held;
    setTile(T.today, num(today.players)); setTile(T.month, num(month)); setTile(T.fresh, num(today.fresh)); setTile(T.users, num(users));
    setTile(T.avg, hours(today.players ? Math.round(today.seconds / today.players) : 0), 'per player'); setTile(T.races, num(today.races));
    setTile(T.ads, num(adsOf(today)), today.players ? `${(adsOf(today) / today.players).toFixed(1)} per player` : '');
    const yesterday = days.length > 1 ? days[days.length - 2].t : EMPTY_DAY, week = addUp(days.slice(-7).map(d => d.t)), thisMonth = addUp(days.filter(d => d.key.slice(0, 6) === dayKey().slice(0, 6)).map(d => d.t));
    const cols = [today, yesterday, week, thisMonth, all];
    adsBox.replaceChildren(h('h2', {}, 'Ads seen'), h('div.scroll', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Type'), ['Today', 'Yesterday', '7 days', 'Month', 'All time'].map(x => h('th.n', {}, x)))),
      h('tbody', {}, [['Rewarded', 'rewarded'], ['Interstitial', 'interstitial'], ['Banner', 'banner'], ['Native Advanced', 'native']].map(([l, k]) => h('tr', {}, h('td', {}, l), cols.map(c => h('td.n.mono', {}, num(c[k] || 0))))), h('tr.total', {}, h('td', {}, 'Total'), cols.map(c => h('td.n.mono', {}, num(adsOf(c)))))))),
      h('p.faint', {}, 'Counted when the game shows an ad. For earnings, AdMob has the real numbers.'));
    drawTrend();
  }

  // ---------------------------------------------------------------- 30 days
  let metricId = 'players';
  const METRICS = {
    players: { name: 'Players', whole: true, get: d => d.players, text: num, axis: x => num(Math.round(x)) },
    fresh: { name: 'New players', whole: true, get: d => d.fresh, text: num, axis: x => num(Math.round(x)) },
    ads: { name: 'Ads seen', whole: true, get: adsOf, text: num, axis: x => num(Math.round(x)) },
    hours: { name: 'Hours played', get: d => d.seconds / 3600, text: x => x.toFixed(1), axis: x => (x < 10 ? x.toFixed(1) : num(Math.round(x))) },
    races: { name: 'Races', whole: true, get: d => d.races, text: num, axis: x => num(Math.round(x)) },
  };
  function drawTrend() {
    trend.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Last 30 days'), h('span.faint', {}, 'today\'s bar is live')),
      h('div.tabs', { style: 'margin:0' }, Object.entries(METRICS).map(([k, m]) => h('button.tab', { class: metricId === k ? 'on' : '', onclick: () => { metricId = k; drawTrend(); } }, m.name))), days.length ? dayChart(days.slice(-30), METRICS[metricId]) : loading());
  }

  // ---------------------------------------------------------------- live activity: every report the game sends, as it lands
  // stats_players ordered by lastAt: the newest reports. Each change shows what that player added since their last one.
  const was = new Map(), events = [];
  let feedReady = false;
  listen(fb.query(col('stats_players'), fb.orderBy('lastAt', 'desc'), fb.limit(100)), snap => {
    for (const ch of snap.docChanges()) {
      if (ch.type === 'removed') continue;
      const u = { id: ch.doc.id, ...ch.doc.data() }, before = was.get(u.id);
      was.set(u.id, u); learn(u.id, u);
      if (!feedReady) { events.push({ u, d: null, at: Number(u.lastAt) || 0 }); continue; }
      const d = before ? { seconds: (u.seconds || 0) - (before.seconds || 0), ads: (u.ads || 0) - (before.ads || 0), races: (u.races || 0) - (before.races || 0) } : null;
      events.unshift({ u, d, at: Number(u.lastAt) || nowSec(), fresh: true });
    }
    events.sort((a, b) => b.at - a.at); events.splice(100);
    if (feedReady) totalsChanged();
    feedReady = true; drawFeed();
  });
  function drawFeed() {
    const what = e => {
      if (!e.d) return `${hours(e.u.seconds)} played · ${num(e.u.ads || 0)} ads · ${num(e.u.races || 0)} races`;
      const bits = [e.d.seconds > 0 ? `+${hours(e.d.seconds)} played` : null, e.d.races > 0 ? `+${e.d.races} race${e.d.races > 1 ? 's' : ''}` : null, e.d.ads > 0 ? `+${e.d.ads} ad${e.d.ads > 1 ? 's' : ''}` : null].filter(Boolean);
      return bits.length ? bits.join(' · ') : 'came back';
    };
    keepScroll(feed, '.livelist', () => feed.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Live activity'), h('span.faint', {}, 'game reports, as they arrive')),
      events.length ? h('div.list.livelist', {}, events.slice(0, 100).map(e => h('button.item.linkrow', { class: e.fresh ? 'flash' : '', onclick: () => go('players', { id: e.u.id }) }, avatar(nameOf(e.u.id, online.get(e.u.id)?.name, e.u.name)),
        h('div.grow', {}, h('div.name', {}, nameOf(e.u.id, online.get(e.u.id)?.name, e.u.name), ' ', h('span.faint', {}, `${flag(e.u.country)} Lv ${levelOf(e.u.id, online.get(e.u.id)?.level, e.u.level)}`)), h('div.faint', {}, what(e))), h('span.faint.mono', {}, seenText(e.at))))) : empty('No data yet.')));
    events.forEach(e => { e.fresh = false; });
  }

  onLeave(onNames(() => { if (!live()) return; drawLive(); drawFeed(); drawTopSoon(); }));

  // ---------------------------------------------------------------- top players, live
  // The tabs and the search box are built once; only the rows change, so typing and scrolling are never interrupted.
  // Hours tick every second for a player who is playing: their last report plus the time since it, never going back.
  let sortBy = 'seconds', period = 'all', topN = 25, search = '', topRows = [], stopTop = null, rankWas = new Map(), valuesWas = new Map();
  const presence = new Map();   // the heartbeat of each player in the table: last seen to the second, online or not, racing where
  let presenceIds = '', presenceStops = [];
  const COLS = [['seconds', 'Hours', u => hours(u.seconds)], ['ads', 'Ads', u => num(u.ads || 0)], ['races', 'Races', u => num(u.races || 0)], ['sessions', 'Sessions', u => num(u.sessions || 0)], ['level', 'Level', u => u.level || '-']];
  const searchBox = h('input', { type: 'search', placeholder: 'Search by name or ID', 'aria-label': 'Search top players', oninput: e => { search = e.target.value.trim().toLowerCase(); drawTop(); } });
  const topInfo = h('p.faint', {}, ''), topScroll = h('div.scroll.tall');
  const shownRow = new Map(), grewAt = new Map();   // what each row's hours have shown (never back) / when its seconds last grew
  let hourCells = [];
  const onNow = id => isLive(presence.get(id)) || isLive(online.get(id));
  function watchTop() {
    if (stopTop) stopTop();
    if (period === 'today' && sortBy === 'level') sortBy = 'seconds';
    const path = period === 'today' ? `stats_days/${dayKey()}/players` : 'stats_players';
    topRows = null; grewAt.clear(); drawTopFrame();
    stopTop = listen(fb.query(col(path), fb.orderBy(sortBy, 'desc'), fb.limit(topN)), snap => {
      const before = new Map((topRows || []).map(r => [r.id, r.seconds]));
      topRows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (period !== 'today') topRows.forEach(r => learn(r.id, r));
      for (const r of topRows) if (before.has(r.id) && before.get(r.id) !== r.seconds) grewAt.set(r.id, nowSec());
      watchPresenceOf(topRows.map(r => r.id));
      drawTop(true);
    });
  }
  function watchPresenceOf(ids) {
    const key = [...ids].sort().join(',');
    if (key === presenceIds) return;
    presenceIds = key; presenceStops.forEach(s => s()); presenceStops = [];
    for (const part of chunks(ids, 30)) presenceStops.push(listen(fb.query(col('users'), fb.where(fb.documentId(), 'in', part)), snap => { snap.docs.forEach(d => { presence.set(d.id, { id: d.id, ...d.data() }); learn(d.id, d.data()); }); drawTopSoon(); }));
  }
  onLeave(() => presenceStops.forEach(s => s()));
  /** A row's hours now. A day's row has no report time of its own: the player's last report, or when this row last grew. */
  function rowSeconds(u) {
    const at = period === 'today' ? Math.max(play.reportAt(u.id), (grewAt.get(u.id) || 0) - 3) : Number(u.lastAt) || 0;
    const key = `${period}.${u.id}`, v = Math.max(shownRow.get(key) || 0, (u.seconds || 0) + play.extra(u.id, at));
    shownRow.set(key, v);
    return v;
  }
  const rowHours = u => clockText(rowSeconds(u));   // to the second for everyone, so a player who stops never looks like they went back
  function tickRows() { for (const c of hourCells) { const t = rowHours(c.u); if (c.td.textContent !== t) c.td.textContent = t; } }
  function drawTopFrame() {
    const head2 = h('div.row.between', {}, h('div.row', {}, h('h2', {}, 'Top players'), h('span.livepill.small', {}, h('i'), 'LIVE')),
      h('div.row', {}, h('div.tabs', { style: 'margin:0' }, [['all', 'All time'], ['today', 'Today']].map(([k, l]) => h('button.tab', { class: period === k ? 'on' : '', onclick: () => { period = k; watchTop(); } }, l))),
        h('div.tabs', { style: 'margin:0' }, TOP_SIZES.map(n => h('button.tab', { class: topN === n ? 'on' : '', onclick: () => { topN = n; watchTop(); } }, `Top ${n}`)))));
    const tabs = h('div.row.between', {}, h('div.tabs', { style: 'margin:0' }, COLS.filter(([k]) => !(period === 'today' && k === 'level')).map(([k, l]) => h('button.tab', { class: sortBy === k ? 'on' : '', onclick: () => { sortBy = k; watchTop(); } }, `Most ${l.toLowerCase()}`))),
      h('div.row', {}, h('div', { style: 'width:min(240px,100%)' }, searchBox), h('button.btn.small', { onclick: () => {
        if (!topRows || !topRows.length) return toast('No data yet.', true);
        csv([['Rank', 'Player', 'ID', 'Country', 'Hours', 'Ads', 'Races', 'Sessions', 'Level', 'Last seen', 'Online'], ...topRows.map((u, i) => { const p = presence.get(u.id) || {}; return [i + 1, nameOf(u.id, p.name, u.name), u.id, countryName(u.country), (rowSeconds(u) / 3600).toFixed(2), u.ads || 0, u.races || 0, u.sessions || 0, levelOf(u.id, p.level, u.level), whenText(Math.max(Number(p.seen) || 0, Number(u.lastAt) || 0)), onNow(u.id) ? 'yes' : 'no']; })]);
      } }, 'Export CSV')));
    top.replaceChildren(head2, tabs, topInfo, topScroll);
    drawTop();
  }
  let topSoon = null, topFresh = false;
  function drawTopSoon(fresh) {   // heartbeats arrive all the time with many players: one redraw for each quarter second at most
    topFresh = topFresh || !!fresh;
    if (!topSoon) topSoon = setTimeout(() => { topSoon = null; const f = topFresh; topFresh = false; if (live()) drawTop(f); }, 250);
  }
  onLeave(() => clearTimeout(topSoon));
  function drawTop(fresh) {
    hourCells = [];
    if (!topRows) { topInfo.textContent = ''; topScroll.replaceChildren(loading()); return; }
    const shown = topRows.map((u, i) => ({ u, rank: i + 1 })).filter(({ u }) => { const p = presence.get(u.id); const n = nameOf(u.id, p?.name, u.name).toLowerCase(); return !search || u.id.includes(search.replace(/\s/g, '')) || n.includes(search) || n.replace(/\s/g, '').includes(search.replace(/\s/g, '')); });
    const onlineCount = topRows.filter(u => onNow(u.id)).length;
    topInfo.textContent = `${num(onlineCount)} of these ${num(topRows.length)} players are online now · ${period === 'today' ? 'today' : 'all time'} · hours of online players tick every second; ads and races update with each game report`;
    if (!topRows.length) { topScroll.replaceChildren(empty('No data yet.')); return; }
    const body = shown.map(({ u, rank }) => {
      const p = presence.get(u.id) || online.get(u.id) || {}, on = onNow(u.id), seen = Math.max(Number(p.seen) || 0, Number(u.lastAt) || 0);
      const prevRank = rankWas.get(u.id), move = fresh && prevRank && prevRank !== rank ? (prevRank > rank ? h('span.up', { title: `was #${prevRank}` }, '▲') : h('span.down', { title: `was #${prevRank}` }, '▼')) : null;
      const prev = valuesWas.get(u.id), changed = k => fresh && prev && prev[k] !== u[k];
      const cells = COLS.map(([k, , show]) => {
        const td = h('td.n.mono', { class: changed(k) ? 'flash' : '' }, k === 'level' ? levelOf(u.id, u.level, p.level) : k === 'seconds' ? rowHours(u) : show(u));
        if (k === 'seconds') hourCells.push({ td, u });
        return td;
      });
      return h('tr.link', { tabindex: 0, onclick: () => go('players', { id: u.id }), onkeydown: e => { if (e.key === 'Enter') go('players', { id: u.id }); } },
        h('td.mono', {}, rank, ' ', move), h('td', {}, h('div.row', { style: 'gap:8px;flex-wrap:nowrap' }, h('span.dot', { class: on ? 'on' : '', title: on ? 'online' : 'offline' }), h('div', {}, h('div.name', {}, nameOf(u.id, p.name, u.name)), h('div.faint.mono', {}, showId(u.id))))),
        h('td', {}, `${flag(u.country)} ${countryName(u.country)}`), cells,
        h('td', {}, on ? h('span.tag.g', {}, p.state === 'race' ? `LIVE · racing ${p.river || ''}`.trim() : 'LIVE · home') : h('span.faint', {}, seenText(seen))));
    });
    if (fresh) { rankWas = new Map(topRows.map((u, i) => [u.id, i + 1])); valuesWas = new Map(topRows.map(u => [u.id, { ...u }])); }
    const st = topScroll.scrollTop, sl = topScroll.scrollLeft;
    topScroll.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, ['#', 'Player', 'Country'].map(x => h('th', {}, x)), COLS.map(([k, l]) => h('th.n', { class: sortBy === k ? 'sorted' : '' }, l)), h('th', {}, 'Last seen'))),
      h('tbody', {}, body.length ? body : h('tr', {}, h('td', { colspan: 9 }, empty('Nobody matches this search.'))))));
    topScroll.scrollTop = st; topScroll.scrollLeft = sl;
  }

  /** Once a second: the hours of everyone playing, in the tiles and the table. */
  function tickPlay() {
    const extra = play.tick();
    tickRows();
    if (!held) return;
    todayShown = Math.max(todayShown, held.today.seconds + extra); allShown = Math.max(allShown, held.all.seconds + extra);
    T.hours.b.textContent = clockText(todayShown); T.allHours.b.textContent = clockText(allShown);
    const n = play.playingCount(), sub = n ? `${num(n)} playing now` : 'nobody is playing right now';
    T.hours.small.textContent = sub; T.allHours.small.textContent = `${num(Math.floor(allShown / 3600))} hours · since launch`;
  }

  // ---------------------------------------------------------------- countries and game versions, live
  let geoTab = 'today', geoRows = [], stopGeo = null, versions = [];
  function watchGeo() {
    if (stopGeo) stopGeo();
    const path = { today: `stats_days/${dayKey()}/dims`, month: `stats_months/${dayKey().slice(0, 6)}/dims`, all: 'stats_all' }[geoTab];
    stopGeo = listen(fb.query(col(path), fb.limit(300)), snap => {
      geoRows = snap.docs.filter(d => d.id.startsWith('c_')).map(d => ({ c: d.id.slice(2), n: d.data().n || 0 })).sort((a, b) => b.n - a.n);
      drawGeo();
    });
  }
  function drawGeo() {
    const sum = geoRows.reduce((s, r) => s + r.n, 0), big = geoRows[0]?.n || 1;
    geo.replaceChildren(h('div.row.between', {}, h('h2', {}, 'Countries'), h('span.faint', {}, `${num(geoRows.length)} countries`)),
      h('div.tabs', { style: 'margin:0' }, [['today', 'Today'], ['month', 'This month'], ['all', 'All time']].map(([k, l]) => h('button.tab', { class: geoTab === k ? 'on' : '', onclick: () => { geoTab = k; watchGeo(); } }, l))),
      geoRows.length ? h('div.meters', {}, geoRows.slice(0, 20).map(r => h('div.meter', {}, h('span.mflag', { 'aria-hidden': 'true' }, flag(r.c)), h('span.mname', {}, countryName(r.c)), h('span.track', {}, h('i', { style: `width:${Math.max(r.n / big * 100, 2)}%` })), h('b.mono', {}, num(r.n)), h('span.faint.mono.pct', {}, `${Math.round(r.n / sum * 100)}%`)))) : empty('No data yet.'));
  }
  let newestVer = '';
  watchVersions((rows, newest) => { versions = rows; newestVer = newest; drawHealth(); }, live, onLeave);

  // ---------------------------------------------------------------- players coming back (changes slowly: every 5 minutes)
  let back = { d1: null, d7: null };
  async function readHealth() {
    const rate = async ago => {
      const start = dayKey(ago), base = await dayTotals(start, ago <= 1).catch(() => null);
      if (!base || !base.fresh) return null;
      const n = await count(fb.query(col(`stats_days/${dayKey(0)}/players`), fb.where('firstDay', '==', Number(start))));
      return n === null ? null : Math.round(n / base.fresh * 100);
    };
    const [d1, d7] = await Promise.all([rate(1), rate(7)]);
    if (!live()) return;
    back = { d1, d7 }; drawHealth();
  }
  function drawHealth() {
    health.replaceChildren(h('h2', {}, 'Players coming back'), h('div.fields', { style: 'grid-template-columns:1fr 1fr' },
      h('div.mini-stat', {}, h('b', {}, back.d1 === null ? '-' : `${back.d1}%`), h('span', {}, 'Day 1'), h('small', {}, 'new players from yesterday who came back today')), h('div.mini-stat', {}, h('b', {}, back.d7 === null ? '-' : `${back.d7}%`), h('span', {}, 'Day 7'), h('small', {}, 'new players from 7 days ago who came back today'))),
      h('div.lab', {}, 'Game versions of today\'s players (live, the version they run now)'), versions.length ? h('div.chips', {}, versions.slice(0, 8).map(x => h('span.tag', { class: x.v === newestVer ? 'g' : '' }, `v${x.v}${x.v === newestVer ? ' (latest)' : ''}: ${num(x.n)}`))) : h('p.faint', {}, 'No data yet.'));
  }

  // ---------------------------------------------------------------- start everything
  watchPresence(); play.watch(); watchTop(); watchGeo(); drawHealth(); drawTrend();
  const keys = Array.from({ length: 31 }, (_, i) => dayKey(30 - i));   // a whole month, whatever the date; finished days come from this browser's cache
  await readTotals();
  if (!live()) return;
  const past = await Promise.all(keys.map(k => k === dayKey() && held ? held.today : dayTotals(k, k >= dayKey(1))));
  if (!live()) return;
  days = keys.map((key, i) => ({ key, t: past[i] }));
  drawTotals(); readHealth();

  every(5000, () => {   // the clock: who has dropped off, "x seconds ago", and a new day at midnight (India time)
    if (dayKey() !== startDay) { route(); return; }
    drawLive(); drawTopSoon();
    const ago = Math.round((Date.now() - lastPush) / 1000);
    stamp.textContent = ago < 5 ? 'Updated just now' : `Last change ${seenText(nowSec() - ago)}`;
    if (!navigator.onLine) setHealthy(false);
  });
  eachSecond(every, tickPlay);                                   // the hours of everyone playing tick each second
  every(120000, () => { watchPresence(); play.watch(); });     // slide the live windows forward
  every(60000, () => { if (Date.now() - lastTotals > 55000) readTotals(); });   // quiet times still refresh once a minute
  every(300000, readHealth);
}

// ------------------------------------------------------------------ live board
// One screen to leave open (or put on a TV): what is happening in the game right now, as pictures. Everything moves on
// its own: listeners bring each change, the hours tick every second for the players who are online, and the graphs
// grow from the moment the board is opened.
const SVG_NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, ...kids) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== null) e.setAttribute(k, String(v));
  for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) e.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return e;
}
const niceTop = most => { if (most <= 4) return 4; const p = 10 ** Math.floor(Math.log10(most)); for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= most) return Math.ceil(m * p); return most; };
const legend = items => h('div.legend', {}, items.map(([color, label]) => h('span', {}, h('i', { style: `background:${color}` }), label)));

/** Stacked area over time: points [{t, a, b}] (a under b). The newest point is on the right. */
function areaChart(points, colors, minutes) {
  const W = 720, H = 220, L = 34, B = 24, T = 10, R = 8;
  const tot = p => p.a + p.b + (p.c || 0);
  const top = niceTop(Math.max(1, ...points.map(tot)));
  const end = Date.now(), start = end - minutes * 60000;
  const x = t => L + (Math.max(t, start) - start) / (end - start) * (W - L - R), y = v => T + (1 - v / top) * (H - T - B);
  const grid = [0, 0.25, 0.5, 0.75, 1].map(f => [svg('line', { x1: L, x2: W - R, y1: y(top * f), y2: y(top * f), class: 'gl' }), svg('text', { x: L - 6, y: y(top * f) + 4, 'text-anchor': 'end' }, Math.round(top * f))]);
  const step = minutes <= 6 ? 1 : minutes <= 15 ? 3 : minutes <= 30 ? 5 : minutes <= 60 ? 10 : 20;
  const ticks = Array.from({ length: Math.floor(minutes / step) + 1 }, (_, i) => i * step).map(m => svg('text', { x: x(end - m * 60000), y: H - 6, 'text-anchor': m === 0 ? 'end' : m === minutes ? 'start' : 'middle' }, m === 0 ? 'now' : m >= 60 && m % 60 === 0 ? `${m / 60}h` : m > 60 ? `${Math.floor(m / 60)}h${m % 60}m` : `${m}m`));
  if (points.length < 2) return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chartsvg', role: 'img', 'aria-label': 'Online players over time' }, grid, ticks, svg('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', class: 'wait' }, 'Building the graph...'));
  const path = (lo, hi) => {
    const up = points.map(p => `${x(p.t).toFixed(1)},${y(hi(p)).toFixed(1)}`), down = [...points].reverse().map(p => `${x(p.t).toFixed(1)},${y(lo(p)).toFixed(1)}`);
    return `M${up.join('L')}L${down.join('L')}Z`;
  };
  const line = f => `M${points.map(p => `${x(p.t).toFixed(1)},${y(f(p)).toFixed(1)}`).join('L')}`;
  const last = points[points.length - 1];
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chartsvg', role: 'img', 'aria-label': `Online players: ${tot(last)} now` }, grid, ticks,
    svg('path', { d: path(() => 0, p => p.a), fill: colors[0], 'fill-opacity': 0.55 }), svg('path', { d: path(p => p.a, p => p.a + p.b), fill: colors[1], 'fill-opacity': 0.4 }),
    svg('path', { d: path(p => p.a + p.b, tot), fill: colors[2] || '#44444b', 'fill-opacity': 0.45 }),
    svg('path', { d: line(tot), fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
    svg('circle', { cx: x(last.t), cy: y(tot(last)), r: 5, class: 'nowdot' }));
}

/** A ring cut into parts [{label, value, color}], the total (or a word) in the middle. */
function donut(parts, middle, sub) {
  const total = parts.reduce((s, p) => s + p.value, 0), r = 70, c = 2 * Math.PI * r;
  let at = 0;
  const rings = total ? parts.filter(p => p.value > 0).map(p => { const len = p.value / total * c, seg = svg('circle', { cx: 90, cy: 90, r, fill: 'none', stroke: p.color, 'stroke-width': 26, 'stroke-dasharray': `${Math.max(len - 2, 0.5)} ${c}`, 'stroke-dashoffset': -at, transform: 'rotate(-90 90 90)' }); at += len; return seg; })
    : [svg('circle', { cx: 90, cy: 90, r, fill: 'none', stroke: '#232327', 'stroke-width': 26 })];
  return h('div.donutwrap', {}, svg('svg', { viewBox: '0 0 180 180', class: 'donut', role: 'img', 'aria-label': parts.map(p => `${p.label} ${p.value}`).join(', ') }, rings,
    svg('text', { x: 90, y: 92, 'text-anchor': 'middle', class: 'dbig' }, middle), svg('text', { x: 90, y: 114, 'text-anchor': 'middle', class: 'dsmall' }, sub || '')),
  h('div.dlegend', {}, parts.map(p => h('div', {}, h('i', { style: `background:${p.color}` }), h('span', {}, p.label), h('b.mono', {}, num(p.value)), h('small', {}, total ? `${Math.round(p.value / total * 100)}%` : '')))));
}

/** Horizontal bars [{label, value, note}] longest first. */
function hbars(rows, color, emptyText) {
  if (!rows.length) return empty(emptyText);
  const most = Math.max(1, ...rows.map(r => r.value));
  return h('div.hbars', {}, rows.map(r => h('div.hbar', {}, h('span.hlabel', {}, r.label), h('span.htrack', {}, h('i', { style: `width:${Math.max(r.value / most * 100, 3)}%;background:${r.color || color}` })), h('b.mono', {}, num(r.value)), r.note ? h('small.faint', {}, r.note) : null)));
}

/** Bars per minute, two kinds side by side: buckets [{label, a, b}]. */
function minuteBars(buckets, colors, names) {
  const W = 720, H = 200, L = 30, B = 24, T = 10, R = 6, n = buckets.length, slot = (W - L - R) / n;
  const top = niceTop(Math.max(1, ...buckets.map(k => Math.max(k.a, k.b)))), y = v => T + (1 - v / top) * (H - T - B);
  const grid = [0, 0.5, 1].map(f => [svg('line', { x1: L, x2: W - R, y1: y(top * f), y2: y(top * f), class: 'gl' }), svg('text', { x: L - 6, y: y(top * f) + 4, 'text-anchor': 'end' }, Math.round(top * f))]);
  const bars = buckets.map((k, i) => {
    const bw = Math.max(slot * 0.36, 1.5), x0 = L + i * slot + slot * 0.12;
    return svg('g', {}, svg('title', {}, `${k.label}: ${k.a} ${names[0]}, ${k.b} ${names[1]}`),
      k.a ? svg('rect', { x: x0, y: y(k.a), width: bw, height: H - B - y(k.a), rx: 2, fill: colors[0] }) : null,
      k.b ? svg('rect', { x: x0 + bw + 1, y: y(k.b), width: bw, height: H - B - y(k.b), rx: 2, fill: colors[1] }) : null,
      (n - 1 - i) % (n > 60 ? 15 : n > 15 ? 5 : 2) === 0 ? svg('text', { x: x0 + bw, y: H - 6, 'text-anchor': i === n - 1 ? 'end' : 'middle' }, k.label) : null);
  });
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chartsvg', role: 'img', 'aria-label': `Per minute: ${names.join(' and ')}` }, grid, bars);
}

/** A number that rolls to its new value instead of jumping. */
function rollTo(el, value, format) {
  const from = Number(el.dataset.v || 0), to = Number(value) || 0;
  el.dataset.v = to;
  if (from === to || !el.isConnected) { el.textContent = format(to); return; }
  const t0 = performance.now(), dur = 700;
  const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - (1 - k) ** 3; el.textContent = format(from + (to - from) * e); if (k < 1 && Number(el.dataset.v) === to) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const clockText = sec => { const s = Math.max(0, Math.floor(sec)), hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60), ss = s % 60; return `${num(hh)}h ${String(mm).padStart(2, '0')}m ${String(ss).padStart(2, '0')}s`; };

async function liveBoard(v, live, onLeave) {
  const startDay = dayKey(), openedAt = Date.now();
  const stops = [], timers = [];
  onLeave(() => { stops.splice(0).forEach(s => { try { s(); } catch { /* gone */ } }); timers.splice(0).forEach(clearInterval); });
  const listen = (q, next) => { const stop = fb.onSnapshot(q, snap => { if (live()) next(snap); }, e => { console.warn(e); pill.className = 'livepill off'; pill.replaceChildren(h('i'), 'RECONNECTING'); }); stops.push(stop); return () => { stop(); const i = stops.indexOf(stop); if (i >= 0) stops.splice(i, 1); }; };
  const every = (ms, fn) => timers.push(setInterval(() => { if (live()) fn(); }, ms));

  const pill = h('span.livepill', {}, h('i'), 'LIVE'), clock = h('b.clock.mono', {}, '');
  const board = h('div.board');
  const tvBtn = h('button.btn.small', { onclick: () => { if (document.fullscreenElement) document.exitFullscreen(); else board.requestFullscreen?.().catch(() => toast('Full screen is not available in this browser.', true)); } }, 'TV mode');
  v.replaceChildren(head('Live Board', 'What is happening in the game right now. Leave this page open: everything updates by itself.', h('div.row', {}, pill, clock, tvBtn)), board);

  // the cards
  const card = (cls, title, why) => { const body = h('div.cbody'); const el = h(`div.card.lcard${cls ? `.${cls}` : ''}`, {}, h('div.ctitle', {}, h('h2', {}, title), why ? h('p.why', {}, why) : null), body); return { el, body }; };
  const heroNum = h('b.heronum', { 'data-v': 0 }, '0'), heroSub = h('div.herosub', {}, '');
  const hero = card('hero', 'Players online now', 'The higher the line, the more players in the game. Light = racing, grey = home screen, dark = earlier minutes from the game\'s own data (while this board was closed).');
  hero.el.insertBefore(h('div.herotop', {}, heroNum, heroSub), hero.body);
  const doing = card('', 'What they are doing', 'Of the players online, how many are racing and how many are in the menus.');
  const counters = h('div.counters');
  const perMin = card('wide', 'Minute by minute', 'Each bar is one minute. Grey = races started, gold = ads watched. The graph survives a refresh.');
  const rivers = card('', 'Rivers being raced', 'Which river each racing player is on right now.');
  const levels = card('', 'Levels online', 'The levels of the players online now: newcomers (1-10) or veterans.');
  const ads = card('', 'Ads today, by type', 'Rewarded and Interstitial ads earn the most.');
  const countries = card('', 'Where they play from', 'The countries of today\'s players.');
  const versions = card('', 'Game versions today', 'The version each of today\'s players runs right now. If many are on an old one, send an update notification.');
  const ticker = card('wide', 'Just now', 'Every report from the game, newest first.');
  const nowCard = card('wide', 'Playing now', 'Everyone in the game this minute, by name. Racing players first. Tap a name to open the player.');
  const played = card('wide.played', 'Total time played by all players', 'Every player\'s time added up: one plays 1 hour, another 2, the total is 3 hours. It ticks every second.');
  board.replaceChildren(h('div.boardrow.r1', {}, hero.el, doing.el), played.el, counters, perMin.el, h('div.boardrow.r3', {}, rivers.el, levels.el, ads.el), h('div.boardrow.r2', {}, nowCard.el, ticker.el), h('div.boardrow.r2', {}, countries.el, versions.el));

  // ---------------------------------------------------------------- presence: who is online, racing where, at what level
  const online = new Map();
  let stopPresence = null;
  const watchPresence = () => {
    if (stopPresence) stopPresence();
    stopPresence = listen(fb.query(col('users'), fb.where('seen', '>=', String(nowSec() - 300)), fb.orderBy('seen', 'desc'), fb.limit(PRESENCE_CAP)), snap => {
      online.clear(); snap.docs.forEach(d => { online.set(d.id, { id: d.id, ...d.data() }); learn(d.id, d.data()); });
      if (!presenceReady) { presenceReady = true; sample(); }
      play.presenceIn(); drawPresence();
    });
  };
  let presenceReady = false;   // no sample until the first answer: an empty list before it is not 'nobody online'
  const liveList = () => [...online.values()].filter(u => u.state !== 'off' && nowSec() - Number(u.seen || 0) <= LIVE_SECONDS);
  const play = playClock(listen, liveList, id => online.get(id), onLeave);
  // What the graphs have seen is kept in this browser, so a refresh or another page and back carries on where it was.
  // The game's per-minute history (stats_minutes) fills in the time this board was closed, on any device.
  const KEEP_MS = 2 * 3600000, MEM = 'hippoAdmin.board.v1';
  let series = [], windowMin = 30, savedPlayed = 0, savedAll = 0;
  const minutes = new Map(), server = new Map();   // minute start (ms) -> {races, ads} seen here / {players, races, ads} from the game
  try {
    const m = JSON.parse(localStorage.getItem(MEM) || 'null');
    if (m && m.day === startDay) {
      series = (m.series || []).map(([t, a, b]) => ({ t, a, b })).filter(p => p.t > Date.now() - KEEP_MS);
      (m.minutes || []).forEach(([t, r, a]) => { if (t > Date.now() - KEEP_MS) minutes.set(t, { races: r, ads: a }); });
      windowMin = m.window || 30;
      if (m.played && Date.now() - m.played.at < 30 * 60000) savedPlayed = m.played.s;   // the 'played today' counter carries on, never back
      if (m.all && Date.now() - m.all.at < 30 * 60000) savedAll = m.all.s;
    }
  } catch { /* start fresh */ }
  const remember = () => { try { localStorage.setItem(MEM, JSON.stringify({ day: startDay, window: windowMin, series: series.map(p => [p.t, p.a, p.b]), minutes: [...minutes].map(([t, k]) => [t, k.races, k.ads]), played: { s: shownSeconds, at: Date.now() }, all: { s: allShown, at: Date.now() } })); } catch { /* full or blocked */ } };
  const keep = () => remember();   // a refresh or a closed tab keeps the very last second too
  addEventListener('pagehide', keep); onLeave(() => { remember(); removeEventListener('pagehide', keep); });
  function sample() { if (!presenceReady) return; const l = liveList(), racing = l.filter(u => u.state === 'race').length; series.push({ t: Date.now(), a: racing, b: l.length - racing }); while (series.length && series[0].t < Date.now() - KEEP_MS) series.shift(); remember(); }
  // India-time minute keys, as the game writes them: 202611242131
  const minuteKey = ms => { const d = new Date(ms + IST); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}`; };
  const keyMs = k => Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), +k.slice(8, 10), +k.slice(10, 12)) - IST;
  let stopHistory = null;
  function watchHistory() {
    if (stopHistory) stopHistory();
    stopHistory = listen(fb.query(col('stats_minutes'), fb.where(fb.documentId(), '>=', `${minuteKey(Date.now() - KEEP_MS)}_0`), fb.orderBy(fb.documentId()), fb.limit(1500)), snap => {
      server.clear();
      snap.docs.forEach(d => { const t = keyMs(d.id.slice(0, 12)), x = d.data(), k = server.get(t) || { players: 0, races: 0, ads: 0 }; k.players += x.players || 0; k.races += x.races || 0; k.ads += x.ads || 0; server.set(t, k); });
      drawPresence(); drawMinutes();
    });
  }
  // The online line: this board's own 5-second samples where it has them, the game's minute counts for the rest (purple).
  function onlinePoints() {
    const start = Date.now() - windowMin * 60000, mine = series.filter(p => p.t >= start), covered = new Set(mine.map(p => Math.floor(p.t / 60000) * 60000));
    const avg5 = t => { let s = 0; for (let i = 0; i < 5; i++) { const k = server.get(t - i * 60000); if (k) s += k.players; } return Math.round(s / 5); };   // phones report every 5 minutes
    const past = [...server].filter(([t]) => t >= start && t < Date.now() - 60000 && !covered.has(t)).map(([t]) => ({ t: t + 30000, a: 0, b: 0, c: avg5(t) }));
    return [...past, ...mine].sort((a, b) => a.t - b.t);
  }
  const windowTabs = () => h('div.tabs', { style: 'margin:0' }, [[30, '30 min'], [120, '2 hours']].map(([m, l]) => h('button.tab', { class: windowMin === m ? 'on' : '', onclick: () => { windowMin = m; remember(); drawPresence(); drawMinutes(); } }, l)));
  function drawPresence() {
    const l = liveList(), racing = l.filter(u => u.state === 'race'), home = l.length - racing.length;
    rollTo(heroNum, l.length, x => num(Math.round(x)) + (online.size >= PRESENCE_CAP ? '+' : ''));
    const pts = onlinePoints(), peak = pts.length ? Math.max(...pts.map(p => p.a + p.b + (p.c || 0))) : 0;
    heroSub.replaceChildren(h('span.tag.g', {}, `${num(racing.length)} racing`), h('span.tag.b', {}, `${num(home)} home`), h('span.faint', {}, pts.length > 1 ? `Peak in the last ${windowMin === 30 ? '30 min' : '2 hours'}: ${num(peak)}` : ''));
    // with no history yet, zoom to what there is; with the game's history, the whole window
    const span = server.size ? windowMin : pts.length ? Math.min(windowMin, Math.max(2, Math.ceil((Date.now() - pts[0].t) / 60000))) : 2;
    hero.body.replaceChildren(windowTabs(), areaChart(pts, ['#e7e5e4', '#8b8b93', '#44444b'], span), legend([['#e7e5e4', 'Racing'], ['#8b8b93', 'Home screen'], ['#44444b', 'Earlier (game minute data)']]));
    doing.body.replaceChildren(donut([{ label: 'Racing', value: racing.length, color: '#e7e5e4' }, { label: 'Home screen', value: home, color: '#8b8b93' }], num(l.length), 'online'));
    const byRiver = {}; racing.forEach(u => { const r = u.river || 'Unknown'; byRiver[r] = (byRiver[r] || 0) + 1; });
    rivers.body.replaceChildren(hbars(Object.entries(byRiver).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 8), '#e7e5e4', 'Nobody is racing right now.'));
    const bands = [['1-10', 1, 10, '#52525b'], ['11-20', 11, 20, '#71717a'], ['21-40', 21, 40, '#a1a1aa'], ['41-60', 41, 60, '#d4d4d8'], ['61-100', 61, 100, '#d6b47a']];
    drawNow(l);
    levels.body.replaceChildren(l.length ? hbars(bands.map(([label, lo, hi, color]) => ({ label: `Lv ${label}`, value: l.filter(u => { const x = Number(u.level) || 1; return x >= lo && x <= hi; }).length, color })), '#44444b', '') : empty('Nobody is online right now.'));
  }

  function drawNow(l = liveList()) {
    const list = [...l].sort((a, b) => (b.state === 'race') - (a.state === 'race') || (Number(b.level) || 0) - (Number(a.level) || 0) || nameOf(a.id, a.name).localeCompare(nameOf(b.id, b.name)));
    const st = nowCard.body.firstChild?.scrollTop || 0;
    nowCard.body.replaceChildren(list.length ? h('div.list.nowlist', {}, list.slice(0, 80).map(u => { const race = u.state === 'race', c = nameBook.get(u.id)?.country;
      return h('button.item.linkrow', { onclick: () => go('players', { id: u.id }) }, h('span.dot.on', { 'aria-hidden': 'true' }), avatar(nameOf(u.id, u.name)),
        h('div.grow', {}, h('div.name', {}, nameOf(u.id, u.name), c ? h('span.faint', {}, ` ${flag(c)}`) : null), h('div.faint', {}, race ? `Racing${u.river ? ` · ${u.river}` : ''}` : 'Home screen', ` · Lv ${levelOf(u.id, u.level)}`)),
        h('span.tag', { class: race ? 'g' : 'b' }, race ? 'RACE' : 'HOME'), h('span.faint.mono', {}, seenText(u.seen))); }),
      ...(list.length > 80 ? [h('p.faint', {}, `+${num(list.length - 80)} more online`)] : [])) : empty('Nobody is online right now.'));
    if (nowCard.body.firstChild) nowCard.body.firstChild.scrollTop = st;
  }
  onLeave(onNames(() => { if (live()) { drawNow(); drawTicker(); } }));

  // ---------------------------------------------------------------- today's totals, with the hours ticking for everyone online
  const C = {};
  const counter = (key, label, color, sub) => { const b = h('b.cnum.mono', { 'data-v': 0 }, '0'), s = h('small', {}, sub || ''), bar = h('i'); C[key] = { b, s, bar }; return h('div.counter', { style: `--c:${color}` }, h('span.clabel', {}, label), b, h('div.vs', {}, h('span.vstrack', {}, bar), s)); };
  counters.replaceChildren(counter('hours', 'Played today (all players)', 'var(--pink)'), counter('players', 'Players today', 'var(--blue)'), counter('races', 'Races today', '#a8a29e'), counter('ads', 'Ads watched today', 'var(--gold)'), counter('fresh', 'New players today', 'var(--green)'));
  let today = { ...EMPTY_DAY }, yesterday = null, shownSeconds = savedPlayed, busy = false, again = false, lastRead = 0, soon = null, firstTotals = true;
  async function readTotals() {
    if (busy) { again = true; return; }
    busy = true; lastRead = Date.now();
    try {
      if (firstTotals) await atMost(play.ready, 6000);   // the first sums wait for who is playing, so the hours start from the right place
      const [t, all] = await Promise.all([dayTotals(dayKey(), true), fb.getAggregateFromServer(col('stats_players'), { v: fb.sum('seconds') }).then(r => r.data().v || 0).catch(e => { console.warn(e); return null; })]);
      if (!live()) return;
      play.synced();
      if (all !== null) { allSeconds = all; allError = false; } else if (allSeconds === null) allError = true;
      today = t;
      if (firstTotals) {   // what this browser remembered is kept only while it agrees with the server
        firstTotals = false;
        const extra = play.tick();
        if (shownSeconds > t.seconds + extra + 60) shownSeconds = 0;
        if (allSeconds !== null && allShown > allSeconds + extra + 60) allShown = 0;
      }
      tickHours(); drawTotals();
      if (playDays.length) { playDays[playDays.length - 1].t = t; drawPlayed(); }
      ads.body.replaceChildren(donut([{ label: 'Rewarded', value: t.rewarded, color: '#e7e5e4' }, { label: 'Interstitial', value: t.interstitial, color: '#d6b47a' }, { label: 'Banner', value: t.banner, color: '#8b8b93' }, { label: 'Native', value: t.native, color: '#5c5c64' }], num(adsOf(t)), 'ads today'));
    } catch (e) { console.warn(e); } finally { busy = false; if (again) { again = false; setTimeout(readTotals, 3000); } }
  }
  const totalsChanged = () => { if (!soon) soon = setTimeout(() => { soon = null; if (live()) readTotals(); }, Math.max(1500, 60000 - (Date.now() - lastRead))); };
  onLeave(() => clearTimeout(soon));
  const vsYesterday = (key, now) => {
    const c = C[key];
    if (!yesterday) { c.s.textContent = ''; c.bar.style.width = '0'; return; }
    const was = key === 'hours' ? yesterday.seconds : key === 'ads' ? adsOf(yesterday) : yesterday[key] || 0, pct = was ? Math.round(now / was * 100) : 0;
    c.bar.style.width = `${Math.min(pct, 100)}%`;
    c.s.textContent = was ? `${pct}% of yesterday (${key === 'hours' ? hours(was) : num(was)})` : 'no data for yesterday';
  };
  function drawTotals() {
    rollTo(C.players.b, today.players, x => num(Math.round(x))); vsYesterday('players', today.players);
    rollTo(C.races.b, today.races, x => num(Math.round(x))); vsYesterday('races', today.races);
    rollTo(C.ads.b, adsOf(today), x => num(Math.round(x))); vsYesterday('ads', adsOf(today));
    rollTo(C.fresh.b, today.fresh, x => num(Math.round(x))); vsYesterday('fresh', today.fresh);
  }

  // ---------------------------------------------------------------- all players together, and day by day
  // Built once: the numbers tick in place, the bars redraw now and then, and the date list keeps its scroll and its open state.
  let allSeconds = null, allError = false, allShown = savedAll, playDays = [], playRange = 30, playSort = 'new', todayCell = null;
  const dateText = key => new Date(Date.UTC(+key.slice(0, 4), +key.slice(4, 6) - 1, +key.slice(6))).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const hrs = sec => (sec / 3600).toFixed(sec < 36000 ? 1 : 0);
  const allNum = h('b.allnum.mono', {}, '-'), allSub = h('small.faint', {}, 'Adding up on the server...'), liveLine = h('div.playlive', {}, '');
  const nToday = h('b.mono', {}, '-'), nMonth = h('b.mono', {}, '-'), nRangeLbl = h('span', {}, 'Last 30 days'), nRange = h('b.mono', {}, '-'), nBest = h('b', {}, '-'), nBestSub = h('small', {}, '');
  const rangeTabs = h('div.tabs', { style: 'margin:0' }), sortTabs = h('div.tabs', { style: 'margin:0' }), chartBox = h('div', {}, loading()), listScroll = h('div.scroll.daylist');
  played.body.replaceChildren(
    h('div.playtop', {},
      h('div.allbox', {}, h('span.clabel', {}, 'Since launch, all players together'), allNum, allSub, liveLine),
      h('div.minis', {},
        h('div.mini', {}, h('span', {}, 'Today'), nToday),
        h('div.mini', {}, h('span', {}, 'This month'), nMonth),
        h('div.mini', {}, nRangeLbl, nRange),
        h('div.mini.best', {}, h('span', {}, 'Busiest day'), nBest, nBestSub))),
    h('div.row.between', {}, h('h3', { style: 'margin:0' }, 'Day by day'), rangeTabs),
    chartBox,
    legend([['#d6b47a', 'Busiest day'], ['#e7e5e4', 'Today (live)'], ['#5c5c64', 'Other days']]),
    h('details.datatable', { open: true }, h('summary', {}, 'List by date'), h('div.row', { style: 'margin:8px 0' }, sortTabs), listScroll));
  async function readPlayDays() {
    const keys = Array.from({ length: 30 }, (_, i) => dayKey(29 - i));   // finished days come from this browser's cache after the first time
    const got = await Promise.all(keys.map(k => k === dayKey() ? Promise.resolve(today) : dayTotals(k, k >= dayKey(1)).catch(() => ({ ...EMPTY_DAY }))));
    if (!live()) return;
    playDays = keys.map((key, i) => ({ key, t: got[i] }));
    drawPlayed();
  }
  const secsOf = d => d.key === dayKey() ? shownSeconds : d.t.seconds;
  const bestOf = list => list.reduce((b, d) => (secsOf(d) > (b ? secsOf(b) : 0) ? d : b), null);
  /** One bar a day, the busiest one in gold with its hours written on it. */
  function playBars(list) {
    const W = 720, H = 230, L = 40, B = 34, T = 22, R = 6, n = list.length, slot = (W - L - R) / n;
    const val = d => secsOf(d) / 3600;
    const most = Math.max(...list.map(val)), top = niceTop(Math.max(1, most)), y = v => T + (1 - v / top) * (H - T - B);
    const grid = [0, 0.5, 1].map(f => [svg('line', { x1: L, x2: W - R, y1: y(top * f), y2: y(top * f), class: 'gl' }), svg('text', { x: L - 6, y: y(top * f) + 4, 'text-anchor': 'end' }, `${Math.round(top * f)}h`)]);
    const bestAt = most > 0 ? list.findIndex(d => val(d) === most) : -1;
    const bars = list.map((d, i) => {
      const v = val(d), best = i === bestAt, today_ = d.key === dayKey(), bw = slot * 0.7, x0 = L + i * slot + slot * 0.15;
      const label = new Date(Date.UTC(+d.key.slice(0, 4), +d.key.slice(4, 6) - 1, +d.key.slice(6))).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
      return svg('g', {}, svg('title', {}, `${dateText(d.key)}: ${hours(Math.round(v * 3600))} · ${num(d.t.players)} players`),
        v > 0 ? svg('rect', { x: x0, y: y(v), width: bw, height: H - B - y(v), rx: 3, fill: best ? '#d6b47a' : today_ ? '#e7e5e4' : '#5c5c64', 'fill-opacity': best || today_ ? 1 : 0.75 }) : null,
        best || (n <= 7 && v > 0) ? svg('text', { x: x0 + bw / 2, y: y(v) - 6, 'text-anchor': 'middle', class: best ? 'bestlbl' : '' }, `${hrs(v * 3600)}h`) : null,
        best || n <= 7 || (i % 3 === (n - 1) % 3 && Math.abs(i - bestAt) > 1) ? svg('text', { x: x0 + bw / 2, y: H - B + 15, 'text-anchor': 'middle', class: best ? 'bestlbl' : '' }, today_ ? 'Today' : label) : null);
    });
    return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chartsvg', role: 'img', 'aria-label': 'Hours played each day' }, grid, bars);
  }
  const tabsInto = (box, items, now, set) => box.replaceChildren(...items.map(([k, l]) => h('button.tab', { class: now === k ? 'on' : '', onclick: () => { set(k); drawPlayed(); } }, l)));
  /** The numbers only: every second. */
  function drawPlayedNums() {
    if (allSeconds === null) { allNum.textContent = '-'; allSub.textContent = allError ? 'Could not get the total from the server. Check the internet; it retries by itself.' : 'Adding up on the server...'; }
    else { allNum.textContent = clockText(allShown); allSub.textContent = `${num(Math.floor(allShown / 3600))} hours · every player's time added up`; }
    const n = play.playingCount();
    liveLine.className = n ? 'playlive on' : 'playlive';
    liveLine.textContent = n ? `${num(n)} ${n === 1 ? 'player is' : 'players are'} playing now · the total grows +${num(n)} s every second` : 'Nobody is playing right now, so the total is paused. It moves the moment someone opens the game.';
    nToday.textContent = firstTotals ? '-' : clockText(shownSeconds);
    if (!playDays.length) return;
    const list = playDays.slice(-playRange), best = bestOf(list);
    nMonth.textContent = hours(playDays.filter(d => d.key.slice(0, 6) === dayKey().slice(0, 6)).reduce((s, d) => s + secsOf(d), 0));
    nRangeLbl.textContent = `Last ${playRange} days`; nRange.textContent = hours(list.reduce((s, d) => s + secsOf(d), 0));
    nBest.textContent = best ? (best.key === dayKey() ? 'Today' : dateText(best.key)) : '-';
    nBestSub.textContent = best ? `${hours(secsOf(best))} · ${num(best.t.players)} players` : '';
    if (todayCell) todayCell.textContent = hours(shownSeconds);
  }
  /** The bars and the date list: when a report lands, and the bars every half minute so today's grows. */
  function drawPlayed() {
    tabsInto(rangeTabs, [[7, '7 days'], [30, '30 days']], playRange, k => { playRange = k; });
    tabsInto(sortTabs, [['new', 'Newest first'], ['most', 'Most played first']], playSort, k => { playSort = k; });
    if (playDays.length) {
      const list = playDays.slice(-playRange), best = bestOf(list), rows = [...list].sort((a, b) => playSort === 'most' ? secsOf(b) - secsOf(a) : b.key.localeCompare(a.key));
      chartBox.replaceChildren(playBars(list));
      todayCell = null;
      const st = listScroll.scrollTop;
      listScroll.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Date'), h('th.n', {}, 'Total played'), h('th.n', {}, 'Players'), h('th.n', {}, 'Avg per player'), h('th.n', {}, 'Races'))),
        h('tbody', {}, rows.map(d => {
          const total = h('td.n.mono', {}, hours(secsOf(d)));
          if (d.key === dayKey()) todayCell = total;
          return h('tr', { class: d === best ? 'besttr' : '' }, h('td', {}, d.key === dayKey() ? `Today · ${dateText(d.key)}` : dateText(d.key)), total, h('td.n.mono', {}, num(d.t.players)), h('td.n.mono', {}, hours(d.t.players ? Math.round(secsOf(d) / d.t.players) : 0)), h('td.n.mono', {}, num(d.t.races)));
        }))));
      listScroll.scrollTop = st;
    }
    drawPlayedNums();
  }

  /** Once a second: the server's sums plus what everyone playing has played since their own last report. Never goes back. */
  function tickHours() {
    const extra = play.tick();
    if (!firstTotals) {
      shownSeconds = Math.max(shownSeconds, today.seconds + extra);
      C.hours.b.textContent = clockText(shownSeconds); vsYesterday('hours', shownSeconds);
      if (allSeconds !== null) allShown = Math.max(allShown, allSeconds + extra);
    }
    drawPlayedNums();
  }

  // ---------------------------------------------------------------- every report as it lands: the per-minute bars and the ticker
  const was = new Map(), events = [];
  let ready = false;
  listen(fb.query(col('stats_players'), fb.orderBy('lastAt', 'desc'), fb.limit(60)), snap => {
    for (const ch of snap.docChanges()) {
      if (ch.type === 'removed') continue;
      const u = { id: ch.doc.id, ...ch.doc.data() }, before = was.get(u.id); was.set(u.id, u); learn(u.id, u);
      if (!ready) { events.push({ u, at: Number(u.lastAt) || 0 }); continue; }
      const d = before ? { seconds: Math.max(0, (u.seconds || 0) - (before.seconds || 0)), ads: Math.max(0, (u.ads || 0) - (before.ads || 0)), races: Math.max(0, (u.races || 0) - (before.races || 0)) } : null;
      events.unshift({ u, d, at: nowSec(), fresh: true });
      if (d) { const m = Math.floor(Date.now() / 60000) * 60000, k = minutes.get(m) || { races: 0, ads: 0 }; k.races += d.races; k.ads += d.ads; minutes.set(m, k); remember(); }
    }
    events.sort((a, b) => b.at - a.at); events.splice(30);
    if (ready) totalsChanged();
    ready = true; drawTicker(); drawMinutes();
  });
  function drawMinutes() {
    const nowM = Math.floor(Date.now() / 60000) * 60000;
    // the game's own count of each minute when it has one (it has every player), else what this board saw
    const firstSeen = Math.min(openedAt, ...[...minutes.keys()], ...(server.size ? [...server.keys()] : []));
    const n = server.size ? windowMin : Math.min(windowMin, Math.max(10, Math.ceil((Date.now() - firstSeen) / 60000) + 1));
    const buckets = Array.from({ length: n }, (_, i) => { const m = nowM - (n - 1 - i) * 60000, k = server.get(m) || minutes.get(m) || { races: 0, ads: 0 }; return { label: i === n - 1 ? 'now' : n - 1 - i >= 60 ? `${Math.floor((n - 1 - i) / 60)}h${(n - 1 - i) % 60 ? (n - 1 - i) % 60 + 'm' : ''}` : `${n - 1 - i}m`, a: k.races, b: k.ads }; });
    for (const m of minutes.keys()) if (m < nowM - KEEP_MS) minutes.delete(m);
    const tot = buckets.reduce((s, k) => ({ a: s.a + k.a, b: s.b + k.b }), { a: 0, b: 0 });
    perMin.body.replaceChildren(h('div.row', { style: 'gap:18px;margin-bottom:6px' }, h('span.kpi', {}, h('b', { style: 'color:#8b8b93' }, num(tot.a)), ' races'), h('span.kpi', {}, h('b', { style: 'color:#d6b47a' }, num(tot.b)), ' ads'), h('span.faint', {}, `in the last ${n >= 60 ? `${n / 60} hours` : `${n} minutes`}`), h('div', { style: 'margin-left:auto' }, windowTabs())),
      minuteBars(buckets, ['#8b8b93', '#d6b47a'], ['races', 'ads']), legend([['#8b8b93', 'Races'], ['#d6b47a', 'Ads']]));
  }
  function drawTicker() {
    const what = e => !e.d ? `${hours(e.u.seconds)} played in total` : [e.d.seconds > 0 ? `+${hours(e.d.seconds)} played` : null, e.d.races > 0 ? `+${e.d.races} race${e.d.races > 1 ? 's' : ''}` : null, e.d.ads > 0 ? `+${e.d.ads} ad${e.d.ads > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ') || 'came back';
    keepScroll(ticker.body, '.ticker', () => ticker.body.replaceChildren(events.length ? h('div.list.ticker', {}, events.slice(0, 30).map(e => h('button.item.linkrow', { class: e.fresh ? 'flash' : '', onclick: () => go('players', { id: e.u.id }) }, avatar(nameOf(e.u.id, online.get(e.u.id)?.name, e.u.name)), h('div.grow', {}, h('div.name', {}, nameOf(e.u.id, online.get(e.u.id)?.name, e.u.name), ' ', h('span.faint', {}, `${flag(e.u.country)} Lv ${levelOf(e.u.id, online.get(e.u.id)?.level, e.u.level)}`)), h('div.faint', {}, what(e))), h('span.faint.mono', {}, seenText(e.at))))) : empty('No data yet.')));
    events.forEach(e => { e.fresh = false; });
  }

  // ---------------------------------------------------------------- countries and versions today
  listen(fb.query(col(`stats_days/${dayKey()}/dims`), fb.limit(300)), snap => {
    const rows = snap.docs.map(d => ({ id: d.id, n: d.data().n || 0 }));
    countries.body.replaceChildren(hbars(rows.filter(r => r.id.startsWith('c_')).sort((a, b) => b.n - a.n).slice(0, 8).map(r => ({ label: `${flag(r.id.slice(2))} ${countryName(r.id.slice(2))}`, value: r.n })), '#5c5c64', 'No data yet.'));
  });
  watchVersions((vs, newest, total) => {
    const palette = ['#d6b47a', '#a1a1aa', '#71717a', '#52525b', '#3f3f46'];
    const parts = vs.slice(0, 4).map((r, i) => ({ label: `v${r.v}${r.v === newest ? ' · latest' : ''}`, value: r.n, color: r.v === newest ? '#d6b47a' : palette[Math.min(i + 1, 4)] }));
    if (vs.length > 4) parts.push({ label: 'Older', value: vs.slice(4).reduce((s, r) => s + r.n, 0), color: '#3f3f46' });
    const old = vs.filter(r => r.v !== newest).reduce((s, r) => s + r.n, 0), onNew = total - old;
    versions.body.replaceChildren(...(vs.length ? [donut(parts, newest ? `${Math.round(onNew / Math.max(total, 1) * 100)}%` : '-', newest ? `on v${newest}` : 'players'),
      h('p.faint', {}, old ? `${num(old)} of ${num(total)} players today are on an older version.` : `All ${num(total)} players today are on the latest version.`)] : [empty('No data yet.')]));
  }, live, onLeave);

  // ---------------------------------------------------------------- go
  const tickClock = () => { clock.textContent = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' IST'; };
  tickClock(); watchPresence(); play.watch(); watchHistory(); sample(); drawPresence(); drawMinutes(); drawTicker(); drawPlayed();
  await readTotals();
  yesterday = await dayTotals(dayKey(1), true).catch(() => null);
  readPlayDays();
  if (!live()) return;
  drawTotals();
  eachSecond(every, () => { tickClock(); tickHours(); });
  every(5000, () => { if (dayKey() !== startDay) { route(); return; } sample(); drawPresence(); drawMinutes(); });   // the day list redraws when a report lands, so its scroll stays put
  every(30000, () => { if (playDays.length) chartBox.replaceChildren(playBars(playDays.slice(-playRange))); });   // today's bar grows
  every(120000, () => { watchPresence(); play.watch(); });
  every(600000, watchHistory);   // slide the two-hour window forward
  every(60000, () => { if (Date.now() - lastRead > 55000) readTotals(); });
}

// ------------------------------------------------------------------ help and support
const TOPIC_TAG = { BUG: 'r', PAYMENT: 'y', ADS: 'b', ACCOUNT: 'p', IDEA: 'g', OTHER: '' };
async function support(v, live, onLeave) {
  let rows = [], tab = 'open', topic = 'ALL', firstLoad = true;
  const replies = {};
  const tabs = h('div.tabs'), topics = h('div.chips', { style: 'margin-bottom:14px' }), grid = h('div.grid', { style: 'grid-template-columns:repeat(auto-fill,minmax(min(100%,400px),1fr))' });
  v.replaceChildren(head('Help & Support', 'Players\' messages land here. Your reply goes to their in-game MAIL.', h('span.livepill', {}, h('i'), 'LIVE')), tabs, topics, grid);
  function card(t) {
    const box = h('textarea', { id: `reply-${t.id}`, rows: 3, maxlength: MAX_MESSAGE, placeholder: 'Write your reply...', value: replies[t.id] || '', 'aria-label': 'Reply', oninput: e => { replies[t.id] = e.target.value; } });
    const info = [['Player ID', showId(t.uid)], ['Country', `${flag(t.country)} ${countryName(t.country)}`], ['Level', t.level || '-'], ['Game', `v${t.version || '-'}`], ['Phone', t.device || '-'], ['System', t.os || '-'], ['Language', t.language || '-'], ['Hippo Pass', t.pass || '-'], ['Screen', t.screen || '-']];
    const send = act(async () => {
      const words = box.value.trim(); if (!words) return toast('Write a reply.', true);
      const b = fb.writeBatch(db);
      b.set(fb.doc(col('mail')), { to: t.uid, title: 'Reply from Support', message: words.slice(0, MAX_MESSAGE), push: 'Support replied to your message. Open MAIL!', sentAt: fb.serverTimestamp(), sentBy: 'admin' });
      b.update(ref('support', t.id), { status: 'replied', reply: words.slice(0, MAX_MESSAGE), repliedAt: fb.serverTimestamp() });
      await b.commit(); await logDo('Support reply sent', `${t.name || 'Player'} (${showId(t.uid)})`); delete replies[t.id]; toast('Reply sent to the player\'s MAIL');
    });
    const setStatus = (status, msg) => act(async () => { await fb.updateDoc(ref('support', t.id), { status }); await logDo(`Support ${status}`, showId(t.uid)); toast(msg); });
    return h('div.card.stack', {}, h('div.row', {}, avatar(t.name), h('div.grow', {}, h('div.name', {}, t.name || 'Player'), h('div.faint', {}, whenText(t.at))), h('span.tag', { class: TOPIC_TAG[t.topic] || '' }, t.topic || 'OTHER'), h('span.tag', { class: { open: 'y', replied: 'g', closed: '' }[t.status] }, t.status)),
      h('div.ticket', {}, t.message || ''), h('dl.details', {}, info.map(([k, x]) => h('div', {}, h('dt', {}, k), h('dd', {}, x)))),
      t.reply ? h('div.note', {}, h('b', {}, 'Your reply: '), t.reply) : null, t.status !== 'closed' ? box : null,
      h('div.row', {}, t.status !== 'closed' ? h('button.btn.go', { onclick: send }, t.reply ? 'Send again' : 'Send reply') : null, t.status !== 'closed' ? h('button.btn', { onclick: setStatus('closed', 'Closed') }, 'Close') : h('button.btn', { onclick: setStatus('open', 'Reopened') }, 'Reopen'), h('button.btn.small.ghost', { onclick: () => go('players', { id: t.uid }) }, 'Open player'),
        h('button.btn.small.bad', { 'aria-label': 'Delete message', onclick: act(async () => { if (!await ask({ title: 'Delete this message?', yes: 'Delete', danger: true })) return; await fb.deleteDoc(ref('support', t.id)); await logDo('Support deleted', showId(t.uid)); toast('Deleted'); }) }, icon('trash'))));
  }
  function draw() {
    const n = k => rows.filter(t => k === 'all' || t.status === k).length;
    tabs.replaceChildren(...[['open', 'New'], ['replied', 'Replied'], ['closed', 'Closed'], ['all', 'All']].map(([k, l]) => h('button.tab', { class: tab === k ? 'on' : '', onclick: () => { tab = k; draw(); } }, `${l} (${n(k)})`)));
    topics.replaceChildren(...['ALL', 'BUG', 'PAYMENT', 'ADS', 'ACCOUNT', 'IDEA', 'OTHER'].map(k => h('button.chip', { class: topic === k ? 'ok' : '', onclick: () => { topic = k; draw(); } }, k)));
    const shown = rows.filter(t => (tab === 'all' || t.status === tab) && (topic === 'ALL' || t.topic === topic));
    const focusId = document.activeElement?.id;
    grid.replaceChildren(...(shown.length ? shown.map(card) : [h('div.card', { style: 'grid-column:1/-1' }, empty(tab === 'open' ? 'No new messages.' : 'Nothing here.'))]));
    if (focusId) document.getElementById(focusId)?.focus();
  }
  grid.replaceChildren(loading());
  const stop = fb.onSnapshot(fb.query(col('support'), fb.orderBy('at', 'desc'), fb.limit(300)), snap => {
    if (!live()) return;
    const added = snap.docChanges().filter(c => c.type === 'added').length;
    rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (!firstLoad && added) toast('New support message!');
    firstLoad = false; draw(); refreshBadge();
  }, e => { console.error(e); grid.replaceChildren(h('div.note.danger', {}, friendly(e))); });
  onLeave(stop);
}

// ------------------------------------------------------------------ start
function start() {
  const config = emulator ? { apiKey: 'demo-key', authDomain: 'localhost', projectId: new URLSearchParams(location.search).get('project') || 'demo-raft' } : readConfig();
  if (!config) return setupScreen();
  try {
    const app = fb.initializeApp(config);
    auth = fb.getAuth(app); db = fb.getFirestore(app);
    if (emulator) { fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); fb.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
  } catch (e) { localStorage.removeItem(CONFIG_KEY); toast(friendly(e), true); return setupScreen(); }
  fb.onAuthStateChanged(auth, async user => {
    me = user;
    if (!user) { leaveWork.splice(0).forEach(stop => stop()); routeToken++; window.onhashchange = null; return loginScreen(); }
    try {
      const s = await fb.getDoc(ref('admins', user.uid));
      if (s.exists()) shell(); else notAdminScreen();
    } catch (e) { console.error(e); if (String(e.code).includes('permission-denied')) notAdminScreen(); else { toast(friendly(e), true); loginScreen(); } }
  });
}
start();
