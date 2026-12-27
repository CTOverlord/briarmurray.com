/* Briar's Learning: Cambridge Lower Secondary maths and science, one short session a day.
   Laptop first, fine on a phone. Everything works offline: progress lives in this browser and is copied to a
   Google Sheet whenever the laptop is online. tools/build.py joins app/js/*.js in name order into app.js. */
'use strict';

const VERSION = '0391872289';
const LS = { state: 'briar-learn-v1', key: 'briar-learn-key', parent: 'briar-learn-parent', sync: 'briar-learn-sync',
  parentCache: 'briar-learn-parent-cache', run: 'briar-learn-run', installLater: 'briar-learn-install-later', gate: 'briar-learn-gate',
  rewards: 'briar-learn-rewards' };
const INTERVALS = [1, 3, 7, 14, 30, 60]; // days until a skill comes back, by box (1 to 6)
const GOAL = 100;                          // XP a day for the daily goal
const WARMUP = 4, PRACTICE_N = 8, BOSS_N = 10, BOSS_EVERY = 3;
const XP = { right: 10, second: 5, lesson: 20, lab: 50, teach: 20, dad: 20, boss: 30, fact: 2, probe: 5, start: 50,
  twin: 5, own: 5, goal: 20, practice: 20 };

let COURSE = null, S = null, MODE = 'student', RUN = null;
let ARC = null; // a Comet Patrol game on screen, its game-over screen included (35-arcade.js)
const LESSONS = {};
let META = {};
let hadController = false, updateWaiting = false;
let installEvt = null; // Chrome's or Edge's offer to install the app, kept for the Install button (see 90-boot.js)
let GATE = null;       // the sheet's last word on the lock on her laptop (see "The lock on her laptop" below)
let REWARDS = [];      // Dad's real rewards, as the sheet last sent them (see "Dad's real rewards" below)

/* ---------------- small helpers ---------------- */
const app = () => document.getElementById('app');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => isoDate(new Date());
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return isoDate(d); };
const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmt = (s, withYear) => { const d = parseISO(s); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`; };
const fmtDM = (s) => { const d = parseISO(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const fmtTime = (ts) => { const d = new Date(ts); let h = d.getHours(); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${pad(d.getMinutes())}${ap}`; };
const ago = (ts) => {
  if (!ts) return 'never';
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24); return `${d} day${d === 1 ? '' : 's'} ago`;
};
const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = (o) => JSON.parse(JSON.stringify(o));
const plural = (n, w, ws) => `${n} ${n === 1 ? w : ws || w + 's'}`;
function shuffle(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const weekStart = (s) => { const d = parseISO(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoDate(d); };
const isoWd = (s) => ((parseISO(s).getDay() + 6) % 7) + 1; // Monday 1 to Sunday 7
const plain = (h) => { const d = document.createElement('div'); d.innerHTML = h || ''; return (d.textContent || '').trim(); };

let toastTimer = null;
function toast(msg, action) {
  const t = document.getElementById('toast');
  t.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button">${esc(action.label)}</button>` : '');
  if (action) t.querySelector('button').onclick = () => { t.classList.remove('show'); guard(action.fn)(); };
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), action ? 6000 : 3200);
}
function guard(fn) {
  return (...args) => {
    try { const r = fn(...args); if (r && r.catch) r.catch(report); return r; } catch (e) { report(e); }
  };
}
function report(e) { console.error(e); toast('Something went wrong: ' + (e && e.message ? e.message : e)); }
// a button that needs a second tap to do something big (never a browser pop-up)
let armTimer = null;
function armed(el, msg) {
  if (el.dataset.armed === '1') { el.dataset.armed = ''; clearTimeout(armTimer); return true; }
  document.querySelectorAll('[data-armed="1"]').forEach((x) => { x.dataset.armed = ''; x.textContent = x.dataset.label; });
  el.dataset.label = el.textContent; el.dataset.armed = '1'; el.textContent = msg || 'Tap again to confirm';
  clearTimeout(armTimer);
  armTimer = setTimeout(() => { if (el.dataset.armed === '1') { el.dataset.armed = ''; el.textContent = el.dataset.label; } }, 4000);
  return false;
}

async function loadJSON(url) {
  const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'v=' + VERSION);
  if (!r.ok) throw new Error(`Could not load ${url}`);
  return r.json();
}
async function getLesson(id) {
  if (!LESSONS[id]) LESSONS[id] = await loadJSON(`lessons/${id}.json`);
  return LESSONS[id];
}

/* ---------------- state ---------------- */
function blankState() {
  return { v: 1, created: Date.now(), updatedAt: 0,
    profile: { name: 'Briar', theme: '', avatar: '', frame: '', colour: '', readAloud: false, timer: false,
      tables: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], factMode: 'x', daysOff: [], swap: '' },
    place: { maths: {}, science: {} }, // starting point answers, by part
    lessons: {},  // id -> { done, known (from the starting point), back (sent back after misses), t, date, right, total }
    review: {},   // id -> { box, best, due, n, miss, t }
    facts: {},    // times-table fact -> { n, r, row, t }
    labs: {},     // lesson id -> { predict, results, after, conclusion, done, t }
    best: {},     // fluency personal bests -> { secs, t }
    arcade: {},   // Comet Patrol (35-arcade.js): best score, games played, chosen ship and laser, sound, question level
    log: [],      // everything she does that earns XP: { id, t, date, kind, xp, counts, ... }
    buys: [],     // what she has bought for her character (45-character.js): { id, item, cost, t, date }
    char: null,   // her character's name, look and what she is wearing; the copy she changed last wins
    misses: [], followups: [], flags: [] };
}
function loadState() {
  try {
    const raw = localStorage.getItem(LS.state);
    if (raw) { const s = JSON.parse(raw); const b = blankState(); return Object.assign(b, s, { profile: Object.assign(b.profile, s.profile || {}), place: Object.assign(b.place, s.place || {}) }); }
  } catch (e) { console.error(e); }
  return blankState();
}
function save(sync = true) {
  S.updatedAt = Date.now();
  localStorage.setItem(LS.state, JSON.stringify(S));
  if (!syncMeta().dirtySince) setSyncMeta({ dirtySince: S.updatedAt });
  // mid-lesson saves go to the sheet at most every 30 seconds; the end of a lesson or game sends at once
  if (sync) scheduleSync(); else scheduleSync(30000, true);
  paintXP();
}
const syncMeta = () => { try { return JSON.parse(localStorage.getItem(LS.sync)) || {}; } catch (e) { return {}; } };
const setSyncMeta = (m) => { localStorage.setItem(LS.sync, JSON.stringify(Object.assign(syncMeta(), m))); paintSyncPill(); };
const hasProgress = (s) => !!(s && (((s.log || []).length) || Object.keys(s.lessons || {}).length || (s.profile && s.profile.theme)));
const logRec = (id, st = S) => (st.log || []).find((x) => x.id === id);

/* ---------------- the calendar ---------------- */
// term days have a planned session (Mon, Wed, Fri maths; Tue, Thu science); everything else is optional
function dayInfo(d) {
  const c = COURSE.cal, wd = isoWd(d);
  if (d < c.fullStart) return { kind: 'summer', label: c.summer.label, light: c.lightDays.includes(wd) };
  const ph = c.publicHolidays.find((p) => p.date === d);
  if (ph) return { kind: 'public', label: ph.label };
  const hol = c.holidays.find((h) => d >= h.from && d <= h.to);
  if (hol) return { kind: 'holiday', label: hol.label, light: c.lightDays.includes(wd) };
  if (wd >= 6) return { kind: 'weekend', label: 'Weekend' };
  if (d > c.planEnd) return { kind: 'holiday', label: 'Summer holidays', light: c.lightDays.includes(wd) };
  return { kind: 'term', subject: c.pattern[String(wd)] };
}
const dayOff = (d, st = S) => (st.profile.daysOff || []).includes(d);
const plannedDay = (d, st = S) => dayInfo(d).kind === 'term' && !dayOff(d, st);
const SUBJ = { maths: 'Maths', science: 'Science' };
const other = (s) => (s === 'maths' ? 'science' : 'maths');

/* ---------------- lessons and the starting point ---------------- */
const lessonMeta = (id) => META[id];
const subjLessons = (s) => COURSE.lessons.filter((l) => l.subject === s);
const isDone = (id, st = S) => !!(st.lessons[id] && st.lessons[id].done);
const isKnown = (id, st = S) => !!(st.lessons[id] && st.lessons[id].known && !st.lessons[id].done);
const isLearnt = (id, st = S) => isDone(id, st) || isKnown(id, st);
const nextLesson = (s, st = S) => subjLessons(s).find((l) => !isLearnt(l.id, st));
const unitOf = (id) => COURSE.units.find((u) => u.id === (META[id] || {}).unit) || { title: '' };
const lessonNo = (id) => Number(String(id).slice(1));
const parts = (s) => ((COURSE.placement || {})[s] || { parts: [] }).parts;
const partRec = (s, i, st = S) => (st.place[s] || {})[i];
const partDone = (s, i, st = S) => !!(partRec(s, i, st) && partRec(s, i, st).done);
function firstCovered(s, i) {
  const ids = new Set(parts(s)[i].probes.flatMap((p) => p.lessons));
  return subjLessons(s).findIndex((l) => ids.has(l.id));
}
// the starting point comes first in each subject; a later part waits until she reaches the lessons it asks about
function placementDue(s, st = S) {
  const ps = parts(s);
  for (let i = 0; i < ps.length; i++) {
    if (partDone(s, i, st)) continue;
    if (i === 0) return 0;
    const nx = nextLesson(s, st);
    const pos = nx ? subjLessons(s).indexOf(nx) : Infinity;
    if (pos >= firstCovered(s, i)) return i;
  }
  return null;
}
function applyPlacement(s, st = S) {
  const by = {};
  parts(s).forEach((p, i) => p.probes.forEach((pr) => pr.lessons.forEach((l) => (by[l] = by[l] || []).push([i, pr.id]))));
  const known = [];
  for (const [lid, list] of Object.entries(by)) {
    if (!list.every(([i]) => partDone(s, i, st))) continue; // wait until every part that asks about it is done
    if (!list.every(([i, pid]) => (partRec(s, i, st).ans || {})[pid] === 'right')) continue;
    const rec = st.lessons[lid];
    if (rec && (rec.done || rec.back || rec.known)) continue;
    st.lessons[lid] = Object.assign(rec || {}, { known: true, t: Date.now(), date: today() });
    if (!st.review[lid]) st.review[lid] = { box: 1, best: 1, due: addDays(today(), 3), n: 0, miss: 0, t: Date.now() };
    known.push(lid);
  }
  return known;
}

/* ---------------- XP, levels, unlocks ---------------- */
const xpTotal = (st = S) => (st.log || []).reduce((a, x) => a + (x.xp || 0), 0);
const xpOn = (d, st = S) => (st.log || []).filter((x) => x.date === d).reduce((a, x) => a + (x.xp || 0), 0);
function levelOf(xp) {
  let L = 1, need = 100;
  while (xp >= need) { xp -= need; L++; need = 100 + 50 * (L - 1); }
  return { level: L, into: xp, need };
}
const THEMES = {
  cricket: { name: 'Cricket', icon: '🏏', accent: '#c8452c', journey: 'Your cricket season', start: 'First ball', end: 'Season trophy', endIcon: '🏆', boss: 'The final over', bossIcon: '🏏', marks: ['🏏', '🧢', '🏟️', '⭐'], blurb: 'Every lesson is a ball faced. Build an innings all year.' },
  ski: { name: 'Skiing', icon: '⛷️', accent: '#1f78d1', journey: 'Your ski season', start: 'First chairlift', end: 'The summit', endIcon: '🏔️', boss: 'The black run', bossIcon: '⛷️', marks: ['🎿', '❄️', '🚡', '🏂'], blurb: 'Every lesson takes you further up the mountain.' },
  space: { name: 'Space', icon: '🚀', accent: '#6a4bd8', journey: 'Your space mission', start: 'Lift-off', end: 'A new planet', endIcon: '🪐', boss: 'The asteroid field', bossIcon: '☄️', marks: ['🛰️', '🌙', '⭐', '🚀'], blurb: 'Every lesson is a step across the solar system.' },
  ocean: { name: 'Ocean', icon: '🐬', accent: '#0e8f96', journey: 'Your ocean voyage', start: 'Setting sail', end: 'Treasure island', endIcon: '🏝️', boss: 'The deep dive', bossIcon: '🐙', marks: ['🐚', '🐠', '⛵', '🐋'], blurb: 'Every lesson is a sea mile on the way to the island.' },
};
const theme = (st = S) => THEMES[(st && st.profile.theme) || 'ski'] || THEMES.ski;
const STARTER_AVATARS = ['🦊', '🐧', '🐶', '🐱', '🐼', '🐨', '🦘', '🐸'];
const UNLOCKS = [
  { level: 2, kind: 'avatar', id: '🦉', name: 'Owl' },
  { level: 3, kind: 'colour', id: '#0e8f96', name: 'Lake teal' },
  { level: 4, kind: 'avatar', id: '🐬', name: 'Dolphin' },
  { level: 5, kind: 'frame', id: 'silver', name: 'Silver frame' },
  { level: 6, kind: 'avatar', id: '🦄', name: 'Unicorn' },
  { level: 7, kind: 'colour', id: '#7a4fd6', name: 'Night sky purple' },
  { level: 8, kind: 'avatar', id: '🐉', name: 'Dragon' },
  { level: 9, kind: 'colour', id: '#d9480f', name: 'Sunset orange' },
  { level: 10, kind: 'frame', id: 'gold', name: 'Gold frame' },
  { level: 12, kind: 'avatar', id: '🦁', name: 'Lion' },
  { level: 14, kind: 'colour', id: '#c2255c', name: 'Raspberry' },
  { level: 16, kind: 'avatar', id: '🐙', name: 'Octopus' },
  { level: 18, kind: 'avatar', id: '🦅', name: 'Eagle' },
  { level: 20, kind: 'frame', id: 'rainbow', name: 'Rainbow frame' },
  { level: 25, kind: 'avatar', id: '🐯', name: 'Tiger' },
  { level: 30, kind: 'avatar', id: '👑', name: 'Crown' },
];
const unlockedAt = (lvl) => UNLOCKS.filter((u) => u.level <= lvl);
function applyLook(st = S) {
  const acc = (st.profile.colour && /^#[0-9a-f]{6}$/i.test(st.profile.colour)) ? st.profile.colour : theme(st).accent;
  document.documentElement.style.setProperty('--accent', acc);
  const mt = document.querySelector('meta[name="theme-color"]');
  if (mt) mt.setAttribute('content', acc);
}
function avatarHTML(st = S, size) {
  const f = st.profile.frame ? ` f-${st.profile.frame}` : '';
  return `<span class="avatar${f}"${size ? ` style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.55)}px"` : ''}><span class="emo">${esc(st.profile.avatar || theme(st).icon)}</span></span>`;
}

/* ---------------- streak ---------------- */
// a day counts when she finishes a session (a lesson, a starting point part, a practice session, a boss round or a kitchen lab)
const STREAK_RULES = 'A day counts when you finish a session: a lesson, a starting point, a practice session, a boss round or a kitchen lab. School days in term are the planned days. Weekends, holidays, public holidays and any day you take off never break your streak, and a session on one of those days adds a bonus day.';
const STREAK_MILESTONES = { 3: 'Three in a row. Nice start.', 5: 'Five days. The habit is forming.', 10: 'Double figures.', 15: 'Fifteen. That is a proper run.', 20: 'Twenty days in a row.', 30: 'Thirty. That is a month of learning.', 50: 'Fifty days. Seriously impressive.', 75: 'Seventy-five.', 100: 'One hundred days in a row.', 150: '150 days.', 200: '200 days.' };
function streakDays(st = S) {
  const days = new Set();
  for (const x of st.log || []) if (x.counts) days.add(x.date);
  return days;
}
function streakInfo(st = S) {
  const t = today(), days = streakDays(st), first = [...days].sort()[0];
  let now = 0, best = 0;
  if (first) {
    for (let d = first, g = 0; d <= t && g < 4000; d = addDays(d, 1), g++) {
      if (days.has(d)) { now++; if (now > best) best = now; }
      else if (d < t && plannedDay(d, st)) now = 0; // a missed school day ends the run; today is not over yet
    }
  }
  return { now, best, days, today: days.has(t), todayPlanned: plannedDay(t, st) };
}
const nextMilestone = (n) => Object.keys(STREAK_MILESTONES).map(Number).find((m) => m > n);
const flame = (n) => `<svg class="flame${n ? '' : ' cold'}" viewBox="0 0 24 24" aria-hidden="true"><path class="o" d="M12 1.5C12.8 4.6 15.6 6.6 17.3 9.3c1.8 2.8 2.1 6.6.1 9.4-1.9 2.8-5.7 3.9-8.8 2.6C5.4 20 3.6 16.4 4.5 13c.5-2 1.9-3.6 3.3-5 .1 1.6.8 3 2 3.7C9.5 8 10.4 4.4 12 1.5z"/><path class="i" d="M12.3 11.2c1.3 1.5 2.9 3 2.8 5.2-.1 2.2-1.9 3.8-3.9 3.6-2-.2-3.3-2.2-2.8-4.1.3-1.1 1.1-2 1.8-2.8.2.8.7 1.5 1.4 1.8-.4-1.3-.1-2.6.7-3.7z"/></svg>`;
const DAY_WORDS = { done: 'done', off: 'day off', rest: 'no session planned', todo: 'to do today', missed: 'missed', plan: 'planned', optional: 'optional' };
function dayState(d, st, info, t) {
  if (info.days.has(d)) return 'done';
  const di = dayInfo(d);
  if (dayOff(d, st) && di.kind === 'term') return 'off';
  if (di.kind !== 'term') return di.light && d >= t ? 'optional' : 'rest';
  if (d === t) return 'todo';
  return d < t ? 'missed' : 'plan';
}

/* ---------------- reviews: every learnt skill comes back to be practised ---------------- */
function scheduleReview(id, right, st = S) {
  const t = today(), r = st.review[id] || { box: 1, best: 1, n: 0, miss: 0 };
  r.n = (r.n || 0) + 1;
  if (right) {
    r.box = Math.min((r.box || 1) + 1, INTERVALS.length);
    r.best = Math.max(r.best || 1, r.box);
    r.due = addDays(t, INTERVALS[r.box - 1]);
  } else {
    r.box = 1; r.miss = (r.miss || 0) + 1; r.due = addDays(t, 1);
    const l = st.lessons[id];
    if (l && l.known && !l.done && r.miss >= 2) { l.known = false; l.back = true; l.t = Date.now(); } // the starting point was too kind
  }
  r.t = Date.now(); r.last = t;
  st.review[id] = r;
}
function dueReviews(limit, st = S, exclude) {
  const t = today();
  return Object.entries(st.review)
    .filter(([id, r]) => r.due && r.due <= t && META[id] && META[id].ready && isLearnt(id, st) && id !== exclude)
    .sort((a, b) => a[1].due.localeCompare(b[1].due) || (a[1].box || 1) - (b[1].box || 1))
    .slice(0, limit).map(([id]) => id);
}
function stars(id, st = S) {
  if (!isLearnt(id, st)) return 0;
  const r = st.review[id], best = r ? r.best || 1 : 1;
  return best >= 3 ? 3 : best >= 2 ? 2 : 1;
}
const kept = (id, st = S) => !!(st.review[id] && (st.review[id].best || 0) >= 5);
const needsPolish = (id, st = S) => !!(st.review[id] && st.review[id].box === 1 && (st.review[id].best || 0) >= 2);
const starsHTML = (n) => `<span class="stars" aria-label="${n} of 3 stars">${[1, 2, 3].map((k) => (k <= n ? '★' : '<span class="off">★</span>')).join('')}</span>`;

/* ---------------- sync with the progress sheet ---------------- */
let syncTimer = null, syncing = false, syncAgain = false, syncFails = 0;
const studentKey = () => localStorage.getItem(LS.key);
const parentKey = () => localStorage.getItem(LS.parent);
function scheduleSync(ms = 2500, slow = false) {
  if (slow && syncTimer) return; // a send is already on its way, and a slow one never pushes it back
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncTimer = null; syncNow(); }, ms);
}
function paintSyncPill() {
  const p = document.getElementById('sync-pill');
  if (!p || MODE !== 'student' || !COURSE) return;
  if (!COURSE.api || !studentKey()) { p.hidden = false; p.className = 'sync-pill off'; p.textContent = 'This laptop only'; return; }
  const m = syncMeta();
  p.hidden = false;
  if (m.lastOk && (!m.dirtySince || m.lastOk >= m.dirtySince)) { p.className = 'sync-pill ok'; p.textContent = 'Saved'; }
  else { p.className = 'sync-pill wait'; p.textContent = navigator.onLine ? 'Saving…' : 'Offline'; }
}
function mergeStates(a, b) {
  if (!a || !hasProgress(a)) return Object.assign(blankState(), clone(b));
  if (!b || !hasProgress(b)) return clone(a);
  const aNewer = (a.updatedAt || 0) >= (b.updatedAt || 0);
  const base = Object.assign(blankState(), clone(aNewer ? a : b)), oth = aNewer ? b : a;
  const later = (x, y) => !x || (y.t || 0) > (x.t || 0);
  for (const [id, l] of Object.entries(oth.lessons || {})) {
    const m = base.lessons[id];
    if (!m || (!m.done && l.done) || (!!m.done === !!l.done && later(m, l))) base.lessons[id] = l;
  }
  for (const k of ['review', 'facts', 'labs', 'best']) {
    base[k] = base[k] || {};
    for (const [id, r] of Object.entries(oth[k] || {})) if (later(base[k][id], r)) base[k][id] = r;
  }
  for (const s of ['maths', 'science']) {
    const bp = (base.place[s] = base.place[s] || {});
    for (const [i, p] of Object.entries((oth.place || {})[s] || {})) {
      const m = bp[i];
      if (!m || (!m.done && p.done) || (!!m.done === !!p.done && later(m, p))) bp[i] = p;
    }
  }
  // every entry from both copies; for the same id the newer copy's entry wins
  const union = (x = [], y = []) => { const m = new Map(); y.concat(x).forEach((e) => m.set(e.id, e)); return [...m.values()].sort((p, q) => (p.t || 0) - (q.t || 0)); };
  for (const k of ['log', 'buys', 'misses', 'followups', 'flags']) base[k] = union(base[k], oth[k]);
  // her character (45-character.js): the look and outfit from the copy where she last changed them
  if (oth.char && (oth.char.setAt || 0) > ((base.char || {}).setAt || 0)) base.char = clone(oth.char);
  base.profile.daysOff = [...new Set([...(base.profile.daysOff || []), ...(((oth.profile || {}).daysOff) || [])])].sort();
  // Comet Patrol: ship, laser and sound from the copy where she last changed them; the higher rank, game count and best
  if (base.arcade || oth.arcade) {
    const x = base.arcade || {}, y = oth.arcade || {}, m = Object.assign({}, x);
    if ((y.setAt || 0) > (x.setAt || 0)) for (const k of ['ship', 'laser', 'mute', 'setAt']) if (k in y) m[k] = y[k];
    m.rank = Math.max(x.rank || 0, y.rank || 0);
    m.games = Math.max(x.games || 0, y.games || 0);
    const ok = (v) => (v && typeof v.score === 'number' ? v : null), bx = ok(x.best), by = ok(y.best);
    if (bx || by) m.best = !bx ? by : !by ? bx : by.score > bx.score ? by : bx;
    base.arcade = m;
  }
  base.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0);
  return base;
}
// Google's script now and then never answers a request at all, so every call gives up after a while
// (20 seconds to read, 30 to save) and the caller tries again, rather than waiting minutes on the browser
async function api(method, payload) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), method === 'GET' ? 20000 : 30000);
  try {
    const r = method === 'GET'
      ? await fetch(`${COURSE.api}?a=get&k=${encodeURIComponent(payload.k)}`, { cache: 'no-store', signal: ctl.signal })
      : await fetch(COURSE.api, { method: 'POST', body: JSON.stringify(payload), signal: ctl.signal });
    return await r.json();
  } catch (e) {
    throw ctl.signal.aborted ? new Error('the sheet took too long to answer') : e;
  } finally {
    clearTimeout(timer);
  }
}
async function syncNow(opts = {}) {
  if (!COURSE || !S || MODE !== 'student' || !COURSE.api || !studentKey()) { paintSyncPill(); return; }
  if (syncing) { syncAgain = true; return; }
  syncing = true;
  const sentAt = S.updatedAt;
  setSyncMeta({ lastTry: Date.now(), dirtySince: syncMeta().dirtySince || S.updatedAt });
  try {
    const j = await api('POST', { k: studentKey(), state: S, summary: buildSummary(S), tz: localTz() });
    if (!j.ok) throw new Error(j.error || 'not saved');
    syncFails = 0;
    if ('gate' in j) setGate(j.gate);
    if (Array.isArray(j.rewards)) setRewards(j.rewards);
    if (j.newer && j.state) {
      S = mergeStates(S, j.state); save(false); syncAgain = true;
    } else if (S.updatedAt === sentAt) {
      setSyncMeta({ lastOk: Date.now(), dirtySince: 0, error: '' });
    } else {
      setSyncMeta({ lastOk: Date.now(), error: '' }); syncAgain = true; // changed while saving: send again
    }
    if (opts.loud) toast('Progress saved to the sheet.');
  } catch (e) {
    setSyncMeta({ error: String(e.message || e) });
    syncFails++;
    if (opts.loud) toast(navigator.onLine ? 'Could not reach the sheet. It will try again.' : 'Offline. It will save when you are back online.');
  } finally {
    syncing = false;
    if (syncAgain) { syncAgain = false; scheduleSync(1500); }
    // a save that failed tries again by itself after 10 seconds, then 20, 40 and so on, never more than 5 minutes apart
    // (offline, the 'online' event sends it instead)
    else if (syncFails && navigator.onLine) scheduleSync(Math.min(300000, 10000 * 2 ** (syncFails - 1)), true);
  }
}
async function pullAndMerge() {
  if (!COURSE || !S || !COURSE.api || !studentKey()) return;
  try {
    const j = await api('GET', { k: studentKey() });
    if (j.ok && 'gate' in j) setGate(j.gate);
    if (j.ok && Array.isArray(j.rewards)) setRewards(j.rewards);
    if (j.ok && j.state) {
      const before = JSON.stringify(S);
      S = mergeStates(S, j.state);
      if (JSON.stringify(S) !== before) { localStorage.setItem(LS.state, JSON.stringify(S)); if (!RUN) route(); }
    }
  } catch (e) { /* offline is fine */ }
  syncNow();
}

/* ---------------- The lock on her laptop ---------------- */
// Her laptop looks web addresses up through a NextDNS filter, and the progress sheet switches it (apps-script/Code.gs).
// Every day (weekends too, from 19 December 2026) it stays locked until the day has a real session and the daily goal;
// the sheet's free days are open all day, and Dad can open it for a day from the parent view. The full lock (from 11 December 2026) shuts
// everything but this app; the older one shut YouTube and Roblox only. The app only explains: the sheet decides.
const GATE_NAMES = { youtube: 'YouTube', roblox: 'Roblox' };
// the full lock unless the sheet says YouTube and Roblox only (the sheet's answers before 11 December 2026 had no mode)
const lockFull = (g = GATE) => (g ? g.mode === 'full' : true);
// the laptop's time zone, sent with each save so the sheet's day is her day (Pacific/Auckland at home)
const localTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } };
function loadGate() { try { GATE = JSON.parse(localStorage.getItem(LS.gate)) || null; } catch (e) { GATE = null; } }
function setGate(g) {
  GATE = g && g.on ? Object.assign({}, g, { seen: Date.now() }) : null;
  try { if (GATE) localStorage.setItem(LS.gate, JSON.stringify(GATE)); else localStorage.removeItem(LS.gate); } catch (e) { /* storage can be full or blocked */ }
  if (typeof paintGate === 'function') paintGate();
}
// session: a real one today. nothing: the app found nothing she could do today ('auto' is that day's free streak
// record, 'nothing' the same on a day outside the plan), so the daily goal alone is enough. A day off counts for nothing here.
function gateEarned(d, st = S) {
  let goal = false, session = false, nothing = false;
  for (const x of st.log || []) {
    if (x.date !== d) continue;
    if (x.kind === 'goal') goal = true;
    if (x.counts && x.kind !== 'auto') session = true;
    if (x.kind === 'auto' || x.kind === 'nothing') nothing = true;
  }
  return { goal, session, nothing, both: goal && (session || nothing) };
}
// null when the unlock is not set up; sheet is the sheet's own answer when its last one was for this day
function gateDay(d, st = S, g = GATE) {
  if (!g || !g.on) return null;
  const free = (g.freeDays || {})[d] || ((g.days || [1, 2, 3, 4, 5]).includes(isoWd(d)) ? '' : 'Weekend');
  return { free, e: gateEarned(d, st), sheet: g.day === d ? g : null };
}
const gateWaiting = () => { const d = gateDay(today()); return !!(d && !d.free && d.e.both && !(d.sheet && d.sheet.open)); };

/* ---------------- Dad's real rewards ---------------- */
// A short list Dad keeps in the parent view (the sheet stores it): something real at a level, such as a movie night pick
// at level 8. Today shows the next one, the Done screen cheers when she reaches one, and Me lists them all.
function loadRewards() { try { REWARDS = JSON.parse(localStorage.getItem(LS.rewards)) || []; } catch (e) { REWARDS = []; } }
function setRewards(list) {
  REWARDS = Array.isArray(list) ? list : [];
  try { localStorage.setItem(LS.rewards, JSON.stringify(REWARDS)); } catch (e) { /* storage can be full or blocked */ }
  if (typeof paintRewards === 'function') paintRewards();
}
const rewardsSorted = (list = REWARDS) => (list || []).slice().sort((a, b) => a.level - b.level);
// XP at the start of a level (levelOf in reverse): level 2 at 100, 3 at 250, 4 at 450, 5 at 700
const levelStart = (L) => 100 * (L - 1) + 25 * (L - 1) * (L - 2);
// the day her XP first reached a level, from her log; null when it has not yet
function levelReachedOn(L, st = S) {
  const need = levelStart(L);
  let tot = 0;
  for (const x of (st.log || []).slice().sort((a, b) => (a.t || 0) - (b.t || 0))) { tot += x.xp || 0; if (tot >= need) return x.date; }
  return null;
}

/* ---------------- questions: drawing, checking, help after a miss ---------------- */

/* the number line the lessons ask for with [[nl ...]] and generated questions carry as q.dg */
let DG_N = 0;
function drawNL(d) {
  const lo = d.lo, hi = d.hi, step = d.step || 1, dp = d.dp || 0;
  const jumps = d.jumps || [], marks = d.marks || [];
  const W = 640, P = 28, n = Math.round((hi - lo) / step);
  const lift = jumps.length ? 34 + 16 * Math.min(jumps.length, 3) : 22;
  const y = lift + 14, H = y + 42;
  const x = (v) => P + ((v - lo) / (hi - lo)) * (W - 2 * P);
  const lab = (v) => { let s = Number(v).toFixed(dp); if (Number(s) === 0) s = (0).toFixed(dp); return s.startsWith('-') ? '−' + s.slice(1) : s; };
  const every = n <= 20 ? 1 : n <= 40 ? 2 : 5;
  const id = 'nl' + (++DG_N);
  let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Number line from ${lab(lo)} to ${lab(hi)}">`;
  s += `<defs><marker id="${id}-m" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="ah-m" d="M0 0L10 5L0 10z"/></marker>`
    + `<marker id="${id}-n" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="ah-w" d="M0 0L10 5L0 10z"/></marker>`
    + `<marker id="${id}-e" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path class="ah" d="M0 0L10 5L0 10z"/></marker></defs>`;
  s += `<line class="arrow" x1="${P - 18}" y1="${y}" x2="${W - P + 18}" y2="${y}" marker-start="url(#${id}-e)" marker-end="url(#${id}-e)"/>`;
  for (let i = 0; i <= n; i++) {
    const v = lo + i * step, X = x(v), big = i % every === 0;
    s += `<line class="ln-thin" x1="${X}" y1="${y - (big ? 7 : 4)}" x2="${X}" y2="${y + (big ? 7 : 4)}"/>`;
    if (big) s += `<text class="lbl-s mid" text-anchor="middle" x="${X}" y="${y + 26}">${lab(v)}</text>`;
  }
  if (lo < 0 && hi > 0 && Number.isInteger(step)) s += `<line class="ln" x1="${x(0)}" y1="${y - 9}" x2="${x(0)}" y2="${y + 9}"/>`;
  let pos = d.from, level = 0;
  for (const j of jumps) {
    const a = x(pos), b = x(pos + j), h = 20 + 14 * (level % 3), right = j > 0;
    s += `<path class="${right ? 'jump' : 'jump-neg'}" d="M${a} ${y - 4} Q${(a + b) / 2} ${y - 4 - 2 * h} ${b} ${y - 4}" marker-end="url(#${id}-${right ? 'm' : 'n'})"/>`;
    s += `<text class="${right ? 'lbl-m' : 'lbl-w'}" text-anchor="middle" x="${(a + b) / 2}" y="${y - 8 - h}">${right ? '+' : '−'}${lab(Math.abs(j))}</text>`;
    pos += j; level++;
  }
  for (const m of marks) s += `<circle class="dot" cx="${x(m)}" cy="${y}" r="5"/><text class="lbl-b" text-anchor="middle" x="${x(m)}" y="${y - 12}">${lab(m)}</text>`;
  if (d.from != null) s += `<circle class="acc-fill" cx="${x(d.from)}" cy="${y}" r="6"/>`;
  if (jumps.length) s += `<circle class="dot" cx="${x(pos)}" cy="${y}" r="6"/>`;
  return s + '</svg>';
}
function drawDiagrams(root) {
  (root || document).querySelectorAll('figure.dgjs:not(.drawn)').forEach((f) => {
    try {
      const d = JSON.parse(f.dataset.dg);
      if (d.k === 'nl') f.insertAdjacentHTML('afterbegin', drawNL(d));
      f.classList.add('drawn');
    } catch (e) { console.error(e); }
  });
}
const dgFigure = (d, cap) => (d ? `<figure class="dg">${drawNL(d)}${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>` : '');

/* ---------------- reading answers ---------------- */
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
function parseNum(raw, unit) {
  let s = String(raw == null ? '' : raw).trim().replace(/[−–—]/g, '-').replace(/\s+/g, ' ');
  if (unit) { const u = unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); s = s.replace(new RegExp('\\s*' + u + '$', 'i'), ''); }
  s = s.replace(/^\$\s*/, '').replace(/\s*(°c|°|cm²|cm³|m²|m³|km|cm|mm|kg|mL|ml|g|m|l|dollars?|degrees|%)$/i, '').trim();
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  if (/^-?\d{1,3}( \d{3})+(\.\d+)?$/.test(s)) s = s.replace(/ /g, '');
  let m = s.match(/^(-?)(\d+) (\d+) ?\/ ?(\d+)$/);
  if (m) {
    const w = +m[2], fn = +m[3], fd = +m[4];
    if (!fd) return null;
    const sign = m[1] ? -1 : 1;
    return { n: sign * (w * fd + fn), d: fd, isFrac: true, mixed: true, fn, fd, dp: 0, src: s };
  }
  m = s.match(/^(-?\d+) ?\/ ?(-?\d+)$/);
  if (m) {
    const fn = +m[1], fd = +m[2];
    if (!fd) return null;
    return { n: fd < 0 ? -fn : fn, d: Math.abs(fd), isFrac: true, fn: Math.abs(fn), fd: Math.abs(fd), dp: 0, src: s };
  }
  m = s.match(/^([-+]?)(\d*)(?:\.(\d+))?$/);
  if (m && (m[2] || m[3])) {
    const dec = m[3] || '', d = Math.pow(10, dec.length);
    const n = (Number(m[2] || '0') * d + Number(dec || '0')) * (m[1] === '-' ? -1 : 1);
    return { n, d, isFrac: false, dp: dec.length, src: s };
  }
  return null;
}
const ratEq = (a, b) => a.n * b.d === b.n * a.d;
function checkNum(q, raw) {
  const v = parseNum(raw, q.unit);
  if (!v) return { bad: true, empty: !String(raw || '').trim() };
  const a = parseNum(q.a);
  if (ratEq(v, a)) {
    const f = q.form;
    if (f === 'int' && (v.isFrac || v.dp)) return { ok: false, formMsg: 'Right amount. Write it as a whole number.' };
    if (f && f.startsWith('dp')) {
      const k = Number(f.slice(2));
      if (v.isFrac || v.dp !== k) return { ok: false, formMsg: `Right amount. Now write it with exactly ${plural(k, 'decimal place')}.` };
    }
    if (f === 'simplest' && v.isFrac && gcd(v.fn, v.fd) !== 1) return { ok: false, formMsg: 'Right amount. Can you simplify the fraction?' };
    if (f === 'frac' && !v.isFrac && a.d !== 1) return { ok: false, formMsg: 'Right amount. Write it as a fraction.' };
    if (f === 'dec' && v.isFrac) return { ok: false, formMsg: 'Right amount. Write it as a decimal.' };
    return { ok: true };
  }
  const h = (q.hints || []).find(([w]) => { const hv = parseNum(w); return hv && ratEq(hv, v); });
  return { ok: false, hint: h ? h[1] : null };
}

/* ---------------- read aloud (optional, in Me) ---------------- */
function speakable(el) {
  const c = el.cloneNode(true);
  c.querySelectorAll('svg, button, .say, .why, .miss, input, textarea').forEach((x) => x.remove());
  return (c.textContent || '')
    .replace(/(\d)\s?\/\s?(\d)/g, '$1 over $2')
    .replace(/−/g, ' minus ').replace(/×/g, ' times ').replace(/÷/g, ' divided by ')
    .replace(/²/g, ' squared ').replace(/³/g, ' cubed ').replace(/√/g, ' the square root of ')
    .replace(/°C/g, ' degrees ').replace(/\s+/g, ' ').trim();
}
// a voice that lives on the laptop first: Chrome's Google voices come over the internet, which the lock shuts until
// the day's session is done (11 December 2026). New Zealand English, then Australian, then British, then any English.
function pickVoice() {
  const vs = speechSynthesis.getVoices(), local = vs.filter((v) => v.localService);
  const find = (list) => list.find((v) => /en-NZ/i.test(v.lang)) || list.find((v) => /en-AU/i.test(v.lang)) || list.find((v) => /en-GB/i.test(v.lang)) || list.find((v) => /^en/i.test(v.lang));
  return find(local) || find(vs) || null;
}
let speakingBtn = null;
function speak(btn) {
  if (!('speechSynthesis' in window)) return toast('This browser cannot read aloud.');
  const was = speakingBtn === btn;
  speechSynthesis.cancel();
  if (speakingBtn) { speakingBtn.classList.remove('on'); speakingBtn.textContent = '🔊 Read to me'; speakingBtn = null; }
  if (was) return;
  const target = btn.closest('[data-say]') || btn.parentElement;
  const u = new SpeechSynthesisUtterance(speakable(target));
  u.voice = pickVoice();
  u.rate = 0.95;
  u.onend = () => { if (speakingBtn === btn) { btn.classList.remove('on'); btn.textContent = '🔊 Read to me'; speakingBtn = null; } };
  btn.classList.add('on'); btn.textContent = '■ Stop'; speakingBtn = btn;
  speechSynthesis.speak(u);
}
const sayBtn = () => (S && S.profile.readAloud && 'speechSynthesis' in window ? '<button class="say" type="button" data-action="say">🔊 Read to me</button>' : '');
function stopSpeaking() { if ('speechSynthesis' in window) speechSynthesis.cancel(); speakingBtn = null; }

/* ---------------- one question on screen ----------------
   item = { k: 'q', q, key, lesson, src, bank }. Its answer state lives in item.st, so a run saved half way and
   opened again shows exactly what was on screen. mode: 'learn' (feedback and help after a miss), 'start' (the
   starting point: no marking, just on to the next) or 'boss' (marking and the reasons, no extra help). */
const KEYS = 'ABCD';
function qState(item) {
  if (!item.st) {
    const q = item.q, st = { tries: 0 };
    if (q.t === 'mcq') st.order = shuffle(q.o.map((_, i) => i));
    if (q.t === 'sort') { st.pool = shuffle(q.items.map((_, i) => i)); st.placed = {}; }
    if (q.t === 'order') { let a; do { a = shuffle(q.items.map((_, i) => i)); } while (a.every((v, i) => v === i) && a.length > 1); st.arr = a; }
    item.st = st;
  }
  return item.st;
}
function qHTML(item, mode) {
  const q = item.q, st = qState(item), done = st.done;
  let body = '';
  if (q.t === 'mcq') {
    body = `<div class="opts${q.o.length === 4 && q.o.every((o) => plain(o).length < 40) ? ' two' : ''}">${st.order.map((k, pos) => {
      let cls = '';
      if (done && mode !== 'start') cls = k === q.a ? 'right' : k === st.picked ? 'wrong' : '';
      else if (done && k === st.picked) cls = 'picked';
      return `<button class="opt ${cls}" data-action="pick" data-k="${k}" ${done ? 'disabled' : ''}><span class="k">${KEYS[pos]}</span><span>${q.o[k]}</span></button>`;
    }).join('')}</div>`;
  } else if (q.t === 'num') {
    const cls = done && mode !== 'start' ? (st.right ? 'right' : 'wrong') : '';
    body = `<div class="ans-row"><input id="ans" class="${cls}" type="text" inputmode="text" autocomplete="off" spellcheck="false" aria-label="Your answer"
        value="${esc(st.input || '')}" ${done ? 'disabled' : ''} placeholder="Type your answer">${q.unit ? `<span class="unit">${esc(q.unit)}</span>` : ''}
        ${done ? '' : `<button class="btn" data-action="num-check">${mode === 'start' ? 'Next' : 'Check'}</button>`}</div>
      ${!done && st.nudge ? `<div class="nudge">${st.nudge}</div>` : ''}
      ${!done ? '<p class="hint-line">Negative numbers: type a minus sign, like −4 or -4. Fractions: 3/4. Mixed numbers: 1 1/2.</p>' : ''}`;
  } else if (q.t === 'sort') {
    const tok = (i) => {
      const placed = st.placed[i];
      let cls = st.sel === i ? ' sel' : '';
      if (done && mode !== 'start') cls += placed === q.items[i][1] ? ' right' : ' wrong';
      return `<span class="tok${cls}" draggable="${done ? 'false' : 'true'}" data-action="tok" data-i="${i}" tabindex="0">${q.items[i][0]}</span>`;
    };
    const inPool = st.pool.filter((i) => st.placed[i] === undefined);
    body = `${done ? '' : `<p class="small muted" style="margin-bottom:8px">Drag each one into a group, or click it and then click the group.</p>
        <div class="pool" data-drop="pool" data-action="grp" data-g="-1">${inPool.map(tok).join('') || '<span class="small muted">All sorted. Press Check.</span>'}</div>`}
      <div class="groups">${q.g.map((g, gi) => `<div class="group" data-drop="${gi}" data-action="grp" data-g="${gi}"><h4>${g}</h4>
        <div class="tok-list">${st.pool.filter((i) => st.placed[i] === gi).map(tok).join('')}</div></div>`).join('')}</div>
      ${done ? '' : `<div class="step-nav"><button class="btn" data-action="sort-check" ${inPool.length ? 'disabled' : ''}>${mode === 'start' ? 'Next' : 'Check'}</button></div>`}
      ${done && !st.right && mode !== 'start' ? `<div class="why"><b>Where they go:</b> ${q.g.map((g, gi) => `<br><b>${g}</b>: ${q.items.filter((it) => it[1] === gi).map((it) => it[0]).join(', ')}`).join('')}</div>` : ''}`;
  } else if (q.t === 'order') {
    body = `<ol class="order-list">${st.arr.map((k, pos) => {
      const cls = done && mode !== 'start' ? (k === pos ? 'right' : 'wrong') : '';
      return `<li class="${cls}"><span class="n">${pos + 1}</span><span class="grow">${q.items[k]}</span>
        ${done ? '' : `<button type="button" data-action="ord" data-p="${pos}" data-d="-1" aria-label="Move up" ${pos === 0 ? 'disabled' : ''}>↑</button><button type="button" data-action="ord" data-p="${pos}" data-d="1" aria-label="Move down" ${pos === st.arr.length - 1 ? 'disabled' : ''}>↓</button>`}</li>`;
    }).join('')}</ol>
      ${done ? '' : `<div class="step-nav"><button class="btn" data-action="ord-check">${mode === 'start' ? 'Next' : 'Check'}</button></div>`}
      ${done && !st.right && mode !== 'start' ? `<div class="why"><b>The right order:</b> ${q.items.join(', ')}</div>` : ''}`;
  }
  let after = '';
  if (done && mode === 'learn') after = st.right && !st.guessed ? rightBlock(item) : missPanel(item);
  if (done && mode === 'boss') after = verdict(item, true);
  const skip = mode === 'start' && !done ? '<div class="step-nav"><button class="btn ghost full" data-action="not-learnt">I haven\'t learnt this yet</button></div>' : '';
  return `<div class="card q-card" data-say>${sayBtn()}<div class="q-text">${q.q}</div>${body}${skip}${after}</div>`;
}
function verdict(item, withMore) {
  const q = item.q, st = item.st;
  const ans = q.t === 'num' ? `The answer is <b>${esc(q.a)}${q.unit ? ' ' + esc(q.unit) : ''}</b>. ` : '';
  const head = st.right ? `<b class="ok">Right.</b>${st.tries > 1 ? ' Second go.' : ''}` : `<b class="bad">Not this time.</b>`;
  return `<div class="why">${head} ${st.right ? '' : ans}${q.why || ''}${st.xpGot ? `<span class="xp-pop">+${st.xpGot} XP</span>` : ''}
    ${withMore && !st.right && q.more ? `<details class="explain step"><summary>Step by step</summary><div class="prose">${dgFigure(q.dg)}${q.more}</div></details>` : ''}</div>`;
}
function rightBlock(item) {
  return `${verdict(item)}${item.src === 'placement' ? '' : '<div class="guess-row"><button class="link dim small" data-action="guessed">Right, but I guessed</button></div>'}`;
}

/* ---------------- help after a miss ----------------
   A wrong answer (or "Right, but I guessed") opens: the step by step, a question like it, and putting it in her
   own words. Nothing moves on until she taps. Each miss is logged as it happens and updated as she uses the
   panel; the next time that question comes up on a later day, a follow-up records whether it stuck. */
const missRec = (id) => (S.misses || []).find((x) => x.id === id);
function startMiss(item, guessed) {
  const m = { id: uid(), t: Date.now(), date: today(), key: item.key, lesson: item.lesson, where: item.src, q: plain(item.q.q).slice(0, 160) };
  if (guessed) m.guessed = true;
  (S.misses = S.misses || []).push(m);
  item.st.ui = { missId: m.id, t0: Date.now() };
  save();
}
function updMiss(item, patch) {
  const m = item.st.ui && missRec(item.st.ui.missId);
  if (m) { Object.assign(m, patch); save(); }
}
function noteFollowup(item, right) {
  const t = today(), linked = new Set((S.followups || []).map((f) => f.miss));
  const m = (S.misses || []).filter((x) => x.key === item.key && x.date < t && !linked.has(x.id)).pop();
  if (m) (S.followups = S.followups || []).push({ id: uid(), t: Date.now(), date: t, miss: m.id, key: item.key, right: !!right, where: item.src });
}
function makeTwin(item) {
  // a question like it: the lesson's own, or another draw from the same generator
  if (item.q.twin) return clone(item.q.twin);
  if (item.bank && RUN && RUN.banks && RUN.banks[item.bank]) {
    const pool = RUN.banks[item.bank].filter((x) => x.q !== item.q.q);
    if (pool.length) return clone(pick(pool));
  }
  return null;
}
function missPanel(item) {
  const st = item.st, ui = st.ui || {}, q = item.q;
  let twin = '';
  if (ui.twin) {
    const tw = { k: 'q', q: ui.twin, st: ui.twinSt || (ui.twinSt = { tries: 0, order: ui.twin.t === 'mcq' ? shuffle(ui.twin.o.map((_, i) => i)) : undefined }) };
    const ts = tw.st;
    let tb = '';
    if (ui.twin.t === 'mcq') {
      tb = `<div class="opts">${ts.order.map((k, pos) => {
        const cls = ts.done ? (k === ui.twin.a ? 'right' : k === ts.picked ? 'wrong' : '') : '';
        return `<button class="opt ${cls}" data-action="twin-pick" data-k="${k}" ${ts.done ? 'disabled' : ''}><span class="k">${KEYS[pos]}</span><span>${ui.twin.o[k]}</span></button>`;
      }).join('')}</div>`;
    } else if (ui.twin.t === 'num') {
      tb = `<div class="ans-row"><input id="twin-ans" class="${ts.done ? (ts.right ? 'right' : 'wrong') : ''}" type="text" autocomplete="off" spellcheck="false" aria-label="Your answer" value="${esc(ts.input || '')}" ${ts.done ? 'disabled' : ''}>
        ${ui.twin.unit ? `<span class="unit">${esc(ui.twin.unit)}</span>` : ''}${ts.done ? '' : '<button class="btn" data-action="twin-check">Check</button>'}</div>
        ${!ts.done && ts.nudge ? `<div class="nudge">${ts.nudge}</div>` : ''}`;
    }
    twin = `<div class="twin"><div class="q-count">One like it</div><div class="q-text">${ui.twin.q}</div>${tb}
      ${ts.done ? `<div class="why"><b class="${ts.right ? 'ok' : 'bad'}">${ts.right ? 'Right. You have got it.' : 'Not quite.'}</b>
        ${ui.twin.t === 'num' && !ts.right ? `The answer is <b>${esc(ui.twin.a)}</b>. ` : ''}${ui.twin.why || ''}${ts.right ? `<span class="xp-pop">+${XP.twin} XP</span>` : ''}
        ${ts.right ? '' : '<p class="small" style="margin-top:6px">Read the step by step above once more, slowly. It comes back in a later review.</p>'}</div>` : ''}</div>`;
  }
  let own = '';
  if (ui.ownOpen) {
    const answerText = q.t === 'mcq' ? `“${plain(q.o[q.a])}”` : q.t === 'num' ? esc(q.a) : 'right';
    own = ui.ownText === undefined
      ? `<div class="own"><label class="lab small" for="own-text">In your own words: why is the answer ${answerText}?</label>
        <textarea id="own-text" class="box" rows="3" placeholder="One or two sentences, as if you were explaining it to a friend.">${esc(ui.ownDraft || '')}</textarea>
        <button class="btn small soft" style="margin-top:8px" data-action="own-check">Compare with the explanation</button></div>`
      : `<div class="own"><p class="small"><b>You wrote:</b> ${esc(ui.ownText)}</p><p class="small" style="margin-top:6px"><b>The explanation:</b> ${q.why}</p>
        ${ui.ownRate === undefined ? `<p class="small muted" style="margin-top:10px">How close was yours?</p>
          <div class="rate">${[[2, 'Spot on'], [1, 'Partly'], [0, 'Not really']].map(([r, l]) => `<button class="btn small ghost" data-action="own-rate" data-r="${r}">${l}</button>`).join('')}</div>`
        : `<p class="tiny muted" style="margin-top:8px">You said ${['not really', 'partly', 'spot on'][ui.ownRate]}. Saved.</p>`}</div>`;
  }
  const canTwin = !!(item.q.twin || (item.bank && RUN && RUN.banks && RUN.banks[item.bank]));
  const waiting = ui.twin && !(ui.twinSt && ui.twinSt.done);
  const btns = [];
  if (canTwin && !ui.twin) btns.push('<button class="btn" data-action="twin">Try one like it</button>');
  else if (!waiting) btns.push('<button class="btn" data-action="next">Next →</button>');
  if (!ui.ownOpen && (q.t === 'mcq' || q.t === 'num')) btns.push('<button class="btn soft" data-action="own">Put it in my own words</button>');
  if (waiting || (canTwin && !ui.twin)) btns.push('<button class="btn ghost" data-action="next">Move on</button>');
  const more = q.more || q.dg ? `<details class="explain step" data-track="more" ${ui.moreOpen ? 'open' : ''}><summary>Step by step</summary><div class="prose">${dgFigure(q.dg)}${q.more || ''}</div></details>` : '';
  return `${verdict(item)}<div class="miss"><p class="miss-lead small">${st.guessed ? 'Good call to say so. It comes back tomorrow, and here is the reasoning.' : 'Take your time with this one. Nothing moves on until you choose.'}</p>
    ${more}${twin}${own}<div class="step-nav col">${btns.join('')}</div></div>`;
}

/* ---------------- what is helping ---------------- */
const PATHS = [['twin', 'Tried one like it'], ['more', 'Read the step by step'], ['own', 'Put it in own words'], ['none', 'Moved straight on']];
function missPaths(m) {
  const p = [];
  if (typeof m.twin === 'boolean') p.push('twin');
  if (m.more) p.push('more');
  if (m.own) p.push('own');
  return p.length ? p : ['none'];
}
function helpStats(st) {
  const fu = new Map();
  (st.followups || []).forEach((f) => { if (!fu.has(f.miss)) fu.set(f.miss, f); });
  const rows = PATHS.map(([k, label]) => ({ k, label, n: 0, f: 0, r: 0 })), by = {};
  rows.forEach((r) => { by[r.k] = r; });
  const ms = st.misses || [];
  for (const m of ms) {
    const f = fu.get(m.id);
    for (const k of missPaths(m)) { const r = by[k]; r.n++; if (f) { r.f++; if (f.right) r.r++; } }
  }
  const tw = ms.filter((m) => typeof m.twin === 'boolean');
  return { rows, total: ms.length, twinOf: tw.length, twinRight: tw.filter((m) => m.twin).length,
    guessed: ms.filter((m) => m.guessed).length, own: ms.filter((m) => m.own).slice(-5).reverse() };
}
const nextTimeTxt = (r) => (r.f ? `${r.r} of ${r.f}${r.f >= 5 ? ` (${pct(r.r, r.f)}%)` : ''}` : 'not asked again yet');
function helpCard(st, parent) {
  const h = helpStats(st);
  if (!h.total) return '';
  const name = parent ? esc(st.profile.name || 'Briar') : 'you';
  return `<div class="card"><h2>What's helping</h2>
    <p class="small muted">After a wrong answer or a guess: what ${name} did, and how it went the next time that question came up on a later day.</p>
    <div class="tbl"><table><thead><tr><th>After a miss</th><th>Times</th><th>Right next time</th></tr></thead><tbody>
    ${h.rows.filter((r) => r.n).map((r) => `<tr><td>${r.label}</td><td>${r.n}</td><td>${nextTimeTxt(r)}</td></tr>`).join('')}</tbody></table></div>
    ${h.twinOf ? `<p class="small">Questions like it, right first go: <b>${h.twinRight} of ${h.twinOf}</b>.</p>` : ''}
    ${h.guessed ? `<p class="small">Right but guessed: <b>${h.guessed}</b>. Those come back the next day.</p>` : ''}
    ${h.own.length ? `<h3>In ${parent ? `${name}'s` : 'your'} own words</h3><ul class="result-list">${h.own.map((m) => `<li><div class="tiny muted">${fmt(m.date)} · ${esc((lessonMeta(m.lesson) || {}).title || m.lesson || '')}${m.rate !== undefined ? ` · rated it ${['not really', 'partly', 'spot on'][m.rate]}` : ''}</div>
      ${m.q ? `<div class="small" style="margin-top:2px"><b>${esc(m.q)}</b></div>` : ''}<div class="small" style="margin-top:2px">${esc(m.own)}</div></li>`).join('')}</ul>` : ''}
    <p class="tiny muted" style="margin-top:10px">Early days: a row needs about 10 next times before its number means much.</p></div>`;
}

/* ---------------- what today's session is ---------------- */
function lastLessonSubject(st = S) {
  const x = (st.log || []).filter((r) => r.kind === 'lesson' && r.done).slice(-1)[0];
  return x ? x.subject : null;
}
function todayPlan(st = S) {
  const t = today(), di = dayInfo(t), info = streakInfo(st);
  const base = { di, done: info.today };
  for (const s of ['maths', 'science']) if (parts(s).length && !partDone(s, 0, st)) return Object.assign(base, { kind: 'start', subject: s, part: 0 });
  let subj = di.subject || (lastLessonSubject(st) ? other(lastLessonSubject(st)) : 'maths');
  if (st.profile.swap === t) subj = other(subj);
  const p = placementDue(subj, st);
  if (p !== null) return Object.assign(base, { kind: 'start', subject: subj, part: p });
  let next = nextLesson(subj, st);
  if (!(next && next.ready)) {
    const s2 = other(subj), alt = nextLesson(s2, st), p2 = placementDue(s2, st);
    if (p2 !== null) return Object.assign(base, { kind: 'start', subject: s2, part: p2 });
    if (alt && alt.ready) { subj = s2; next = alt; }
  }
  // a holiday or a term weekend is practice, unless nothing is learnt yet to practise: then the next lesson, so there is always something to do
  const learnt = COURSE.lessons.some((l) => l.ready && isLearnt(l.id, st));
  if (((di.kind === 'holiday' || di.kind === 'weekend') && learnt) || !(next && next.ready)) return Object.assign(base, { kind: 'practice', subject: subj, next, light: di.kind === 'holiday' });
  return Object.assign(base, { kind: 'lesson', subject: subj, lesson: next.id });
}
function bossReady(st = S) {
  const learnt = COURSE.lessons.filter((l) => l.ready && isLearnt(l.id, st)).length;
  if (learnt < 3) return false;
  const lastBoss = (st.log || []).filter((x) => x.kind === 'boss' && x.done).slice(-1)[0];
  const since = (st.log || []).filter((x) => x.kind === 'lesson' && x.done && (!lastBoss || x.t > lastBoss.t)).length;
  return since >= BOSS_EVERY;
}
const pendingLabs = (st = S) => Object.entries(st.labs || {}).filter(([id, l]) => l.pending && !l.done && META[id]).map(([id]) => id);

/* ---------------- building a run ---------------- */
async function reviewItem(lessonId, src = 'review') {
  const L = await getLesson(lessonId);
  const keys = (L.review || []).length ? L.review : Object.keys(L.qs);
  const k = pick(keys);
  if (L.banks[k]) {
    const bank = `${lessonId}:${k}`;
    RUN.banks[bank] = L.banks[k];
    return { k: 'q', q: clone(pick(L.banks[k])), key: bank, lesson: lessonId, src, bank };
  }
  return { k: 'q', q: clone(L.qs[k]), key: k, lesson: lessonId, src };
}
function lessonItems(L) {
  const items = [{ k: 'intro', lesson: L.id }];
  for (const f of L.flow) {
    if (f.k === 'q') items.push({ k: 'q', q: clone(L.qs[f.id]), key: f.id, lesson: L.id, src: 'check' });
    else if (f.k === 'lab') items.push({ k: 'lab', lesson: L.id });
    else items.push(Object.assign({ lesson: L.id }, clone(f)));
  }
  const prac = [];
  for (const p of L.practice) {
    if (p.bank) {
      const bank = `${L.id}:${p.bank}`;
      RUN.banks[bank] = L.banks[p.bank];
      shuffle(L.banks[p.bank]).slice(0, p.n).forEach((q) => prac.push({ k: 'q', q: clone(q), key: bank, lesson: L.id, src: 'practice', bank }));
    } else prac.push({ k: 'q', q: clone(L.qs[p.id]), key: p.id, lesson: L.id, src: 'practice' });
  }
  if (prac.length) items.push({ k: 'section', title: 'Practice', html: `<p>${plural(prac.length, 'question')} to finish the lesson. Take your time: there is no clock.</p>` }, ...prac);
  return items;
}
function newRun(kind, extra) {
  stopSpeaking();
  RUN = Object.assign({ id: uid(), kind, date: today(), t0: Date.now(), items: [], i: 0, xp: 0, parts: {}, right: 0, total: 0, banks: {} }, extra);
  return RUN;
}
async function startToday() {
  const p = todayPlan();
  if (p.kind === 'start') return startPlacement(p.subject, p.part);
  if (p.kind === 'lesson') return startLesson(p.lesson, true);
  return startPractice(p.light);
}
async function startLesson(id, withWarmup) {
  const L = await getLesson(id);
  newRun('lesson', { lesson: id, subject: L.subject, title: L.title });
  const warm = withWarmup ? dueReviews(WARMUP, S, id) : [];
  const wItems = [];
  for (const lid of warm) wItems.push(await reviewItem(lid));
  RUN.items = lessonItems(L);
  if (wItems.length) RUN.items.splice(1, 0, { k: 'section', title: 'Warm-up', html: `<p>${wItems.length === 1 ? 'One quick question' : `${wItems.length} quick questions`} from earlier lessons, then today's lesson.</p>`, warm: true }, ...wItems,
    { k: 'section', title: L.title, html: `<p>Now for today's lesson.</p>${L.intro ? `<p class="muted">${L.intro}</p>` : ''}` });
  openRun();
}
async function startPractice(light) {
  newRun('practice', { title: light ? 'Holiday practice' : 'Practice session' });
  let ids = dueReviews(PRACTICE_N);
  if (ids.length < 4) {
    const extra = shuffle(COURSE.lessons.filter((l) => l.ready && isLearnt(l.id) && !ids.includes(l.id)).map((l) => l.id));
    ids = ids.concat(extra.slice(0, Math.max(0, 5 - ids.length)));
  }
  if (!ids.length) { RUN = null; toast('Nothing to practise yet. Try the fact game.'); location.hash = '#/games'; return; }
  const items = [{ k: 'section', title: RUN.title, html: `<p>${plural(ids.length, 'question')} from your lessons${light ? ': a light day for the holidays' : ''}. Then a fact game if you feel like it.</p>` }];
  for (const lid of ids) items.push(await reviewItem(lid));
  RUN.items = items;
  openRun();
}
async function startPolish(id) {
  newRun('polish', { lesson: id, subject: META[id].subject, title: `Practise: ${META[id].title}` });
  const items = [{ k: 'section', title: META[id].title, html: '<p>Three questions to keep this one fresh.</p>' }];
  for (let i = 0; i < 3; i++) items.push(await reviewItem(id));
  RUN.items = items;
  openRun();
}
async function startBoss() {
  const th = theme();
  newRun('boss', { title: th.boss });
  const pool = COURSE.lessons.filter((l) => l.ready && isLearnt(l.id));
  // weaker and more recent skills more often
  const weight = (l) => { const r = S.review[l.id] || {}; return 1 + (r.box ? 6 - r.box : 3) + (S.lessons[l.id] && S.lessons[l.id].t > Date.now() - 14 * 86400000 ? 2 : 0); };
  const ids = [];
  for (let g = 0; ids.length < BOSS_N && g < 500; g++) {
    const total = pool.reduce((a, l) => a + weight(l), 0);
    let x = Math.random() * total, chosen = pool[0];
    for (const l of pool) { x -= weight(l); if (x <= 0) { chosen = l; break; } }
    if (ids.filter((i) => i === chosen.id).length < (pool.length >= 5 ? 1 : 3)) ids.push(chosen.id);
  }
  const items = [{ k: 'section', title: `${th.bossIcon} ${th.boss}`, html: `<p>${plural(ids.length, 'mixed question')} from your lessons, maths and science together. No clock, and no help until the end of each one: show what you know.</p>` }];
  for (const lid of shuffle(ids)) items.push(await reviewItem(lid, 'boss'));
  RUN.items = items;
  openRun();
}
function startPlacement(subject, part) {
  const pt = parts(subject)[part];
  newRun('start', { subject, part, title: `${SUBJ[subject]} starting point${parts(subject).length > 1 ? `, part ${part + 1}` : ''}` });
  const n = pt.probes.length;
  RUN.items = [{ k: 'section', title: RUN.title, start: true, html: `<p>This is <b>not a test</b>. It finds what you already know, so the year skips those bits and you never sit through a lesson you don't need.</p>
      <ul><li>${plural(n, 'question')} on ${pt.title.toLowerCase()}, about ${Math.max(5, Math.round(n * 0.6))} minutes.</li>
      <li>If you haven't learnt something yet, tap <b>I haven't learnt this yet</b>. That is a useful answer too.</li>
      <li>No marks as you go. You see what it found at the end.</li></ul>` }]
    .concat(pt.probes.map((pr) => ({ k: 'q', q: clone(pr.q), key: `${subject}:${pr.id}`, pid: pr.id, needs: pr.needs, lesson: pr.lessons[0], src: 'placement' })));
  S.place[subject] = S.place[subject] || {};
  if (!S.place[subject][part]) S.place[subject][part] = { ans: {}, t: Date.now() };
  openRun();
}
async function startLabOnly(id) {
  const L = await getLesson(id);
  newRun('lab', { lesson: id, subject: L.subject, title: L.title });
  RUN.items = [{ k: 'lab', lesson: id }];
  openRun();
}

/* ---------------- keeping a run safe ---------------- */
function saveRun() {
  if (!RUN || RUN.finished) return;
  const copy = Object.assign({}, RUN, { banks: undefined });
  try { localStorage.setItem(LS.run, JSON.stringify(copy)); } catch (e) { /* full storage: the run still works */ }
}
function clearRun() { localStorage.removeItem(LS.run); }
function savedRun() {
  try {
    const r = JSON.parse(localStorage.getItem(LS.run));
    if (r && r.items && r.date && daysBetween(r.date, today()) <= 2) return r;
  } catch (e) { /* ignore */ }
  return null;
}
async function resumeRun() {
  const r = savedRun();
  if (!r) return;
  RUN = Object.assign(r, { banks: {} });
  for (const it of RUN.items) {
    if (it.bank) {
      const [lid, k] = it.bank.split(':');
      const L = await getLesson(lid);
      RUN.banks[it.bank] = L.banks[k];
    }
  }
  if (RUN.lesson) await getLesson(RUN.lesson);
  openRun();
}
function openRun() { saveRun(); location.hash = '#/run'; renderRun(); }
function runLog() {
  let rec = logRec(RUN.id);
  if (!rec) {
    rec = { id: RUN.id, t: RUN.t0, date: RUN.date, kind: RUN.kind, xp: 0 };
    if (RUN.lesson) rec.lesson = RUN.lesson;
    if (RUN.subject) rec.subject = RUN.subject;
    if (RUN.kind === 'start') rec.part = RUN.part;
    S.log.push(rec);
  }
  return rec;
}
function addXP(n, why) {
  if (!RUN || !n) return;
  RUN.xp += n;
  RUN.parts[why] = (RUN.parts[why] || 0) + n;
  const rec = runLog();
  rec.xp = RUN.xp;
  save();
}
const XP_WORDS = { right: 'Right answers', second: 'Right on the second go', twin: 'Questions like it', own: 'In your own words', probe: 'Starting point answers',
  finish: 'Finishing', lab: 'Kitchen lab', boss: 'Boss round answers' };

/* ---------------- the run on screen ---------------- */
const cur = () => RUN && RUN.items[RUN.i];
const runMode = (item) => (item.src === 'placement' ? 'start' : item.src === 'boss' ? 'boss' : 'learn');
function renderRun() {
  if (!RUN) { location.hash = '#/today'; return; }
  document.body.classList.add('in-run');
  if (RUN.finished) return renderDone();
  const item = cur();
  const L = RUN.lesson ? LESSONS[RUN.lesson] : null;
  const sub = RUN.kind === 'lesson' || RUN.kind === 'lab' ? `${SUBJ[RUN.subject]} · ${esc(plain(unitOf(RUN.lesson).title))}` : RUN.kind === 'start' ? 'Starting point' : RUN.kind === 'boss' ? 'Boss round' : 'Practice';
  const head = `<div class="run-head"><div class="row between"><button class="back" data-action="leave">✕ Leave</button>
      <span class="small muted">${RUN.xp ? `<b style="color:var(--gold)">+${RUN.xp} XP</b>` : ''}</span></div>
    <div class="row" style="margin-top:4px">${RUN.subject ? `<span class="subj ${RUN.subject}"></span>` : ''}<span class="small muted">${sub}</span></div>
    <h1 style="font-size:1.35rem;margin-top:2px">${esc(RUN.title)}</h1>
    <div class="dots">${RUN.items.map((_, k) => `<i class="${k < RUN.i ? 'done' : k === RUN.i ? 'on' : ''}"></i>`).join('')}</div></div>`;
  let body = '';
  const canBack = RUN.i > 0 && RUN.items[RUN.i - 1].k !== 'q' && item.k !== 'q';
  const nav = (label = 'Next →', extra = '') => `<div class="step-nav">${canBack ? '<button class="btn ghost" data-action="back">←</button>' : ''}<button class="btn" data-action="next">${label}</button>${extra}</div>`;
  if (item.k === 'intro') {
    const warm = RUN.items.filter((x) => x.src === 'review').length;
    body = `<div class="card feature" data-say>${sayBtn()}<div class="step-label">${SUBJ[RUN.subject]} · lesson ${lessonNo(RUN.lesson)}</div><h2>${esc(L.title)}</h2>
        ${L.intro ? `<p style="margin-top:6px">${L.intro}</p>` : ''}
        <p class="small muted" style="margin-top:10px">About ${L.minutes} minutes${warm ? `, after a ${plural(warm, 'question')} warm-up` : ''}. ${L.flow.filter((f) => f.k === 'learn').length} short cards, a few quick checks, then practice.</p></div>
      <div class="step-nav"><button class="btn full" data-action="next">${warm ? 'Start the warm-up' : 'Start'}</button></div>`;
  } else if (item.k === 'section') {
    body = `<div class="card${item.start ? ' feature' : ''}" data-say>${sayBtn()}<h2>${esc(item.title)}</h2><div class="prose" style="margin-top:6px">${item.html}</div></div>${nav(item.start ? 'Start' : 'Next →')}`;
  } else if (item.k === 'learn') {
    const n = RUN.items.filter((x) => x.k === 'learn'), k = n.indexOf(item) + 1;
    body = `<div class="card" data-say>${sayBtn()}<div class="step-label">Card ${k} of ${n.length}</div><h2>${item.title}</h2><div class="prose" style="margin-top:8px">${item.html}</div></div>${nav()}${flagBox()}`;
  } else if (item.k === 'example') {
    const shown = item.shown || 0, all = shown >= item.steps.length;
    body = `<div class="card worked" data-say>${sayBtn()}<div class="step-label">Worked example</div><h2>${item.title}</h2><div class="prose" style="margin-top:8px">${item.html}
        <ol>${item.steps.map((s, k) => `<li class="${k < shown ? '' : 'hide'}">${s}</li>`).join('')}</ol>
        ${all && item.answer ? `<div class="callout remember"><b>Answer:</b> ${item.answer}</div>` : ''}</div></div>
      ${all ? nav() : `<div class="step-nav">${canBack ? '<button class="btn ghost" data-action="back">←</button>' : ''}<button class="btn" data-action="reveal">${shown ? 'Show the next step' : 'Show the first step'}</button></div>`}${flagBox()}`;
  } else if (item.k === 'try') {
    body = `<div class="card try"><div class="row"><span class="chip acc">Try it</span><b>${esc(item.title)}</b></div>
      <ol class="small" style="margin-top:10px">${item.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
      <a class="btn soft full" style="margin-top:12px" href="${esc(item.url)}" target="_blank" rel="noopener">Open the simulation ↗</a>
      <p class="small" style="margin-top:12px"><b>Then:</b> ${item.q}</p>
      <details class="how"><summary class="link small">Show the answer</summary><p class="small">${item.a}</p></details>
      <p class="tiny muted" style="margin-top:8px">A free simulation from PhET, University of Colorado Boulder. It opens in a new tab, so come back here when you are done.</p></div>${nav()}`;
  } else if (item.k === 'lab') {
    body = labHTML(item);
  } else if (item.k === 'q') {
    const mode = runMode(item), st = qState(item);
    const qs = RUN.items.filter((x) => x.k === 'q'), k = qs.indexOf(item) + 1;
    const label = item.src === 'review' ? 'From an earlier lesson' : item.src === 'check' ? 'Quick check' : item.src === 'practice' ? 'Practice' : item.src === 'boss' ? `${theme().boss}` : 'Starting point';
    const from = (item.src === 'review' || item.src === 'boss') && META[item.lesson] ? ` · ${esc(META[item.lesson].title)}` : '';
    let foot = '';
    if (st.done && (mode !== 'learn' || (st.right && !st.guessed))) foot = `<div class="step-nav"><button class="btn" data-action="next">Next →</button></div>`;
    body = `<div class="q-count">${label} · ${k} of ${qs.length}${from}</div>${qHTML(item, mode)}${foot}${mode === 'learn' ? flagBox() : ''}`;
  }
  app().innerHTML = head + body;
  drawDiagrams(app());
  lastRender = Date.now();
  const inp = document.getElementById('ans');
  if (inp && !inp.disabled) inp.focus({ preventScroll: true });
  // a new step starts at the top; redrawing the same step (a sorting click, the help after a miss) keeps her place
  const pos = `${RUN.id}:${RUN.i}`;
  if (pos !== lastRunPos) { window.scrollTo({ top: 0 }); lastRunPos = pos; }
}
let lastRunPos = '';
function flagBox() {
  return `<details class="flag-box"><summary class="link dim small">Something here doesn't make sense</summary>
    <textarea id="flag-note" class="box" rows="3" placeholder="What is confusing? Even 'all of it' is useful."></textarea>
    <button class="btn small soft" style="margin-top:8px" data-action="flag">Send to Dad</button></details>`;
}

/* ---------------- moving through a run ---------------- */
function placementSkips() {
  // skip a starting point question whose earlier questions were not right: it would only be a guess
  while (RUN.i < RUN.items.length) {
    const it = cur();
    if (it.k !== 'q' || it.src !== 'placement' || !(it.needs || []).length) return;
    const ans = S.place[RUN.subject][RUN.part].ans;
    if (it.needs.every((n) => ans[n] === 'right')) return;
    ans[it.pid] = 'auto';
    qState(it).done = true; it.st.auto = true;
    RUN.i++;
  }
}
function advance() {
  const it = cur();
  if (it && it.k === 'q' && !(it.st && it.st.done)) return;
  stopSpeaking();
  RUN.i++;
  if (RUN.kind === 'start') placementSkips();
  if (RUN.i >= RUN.items.length) return finishRun();
  saveRun(); renderRun();
}
function back() { if (RUN.i > 0) { RUN.i--; saveRun(); renderRun(); } }
function onAnswered(item) {
  const st = item.st, mode = runMode(item);
  if ((item.src === 'review' || item.src === 'boss') && st.prev === undefined) st.prev = S.review[item.lesson] ? clone(S.review[item.lesson]) : null;
  if (mode === 'start') {
    const ans = S.place[RUN.subject][RUN.part].ans;
    ans[item.pid] = st.skip ? 'skip' : st.right ? 'right' : 'wrong';
    S.place[RUN.subject][RUN.part].t = Date.now();
    addXP(XP.probe, 'probe');
    save();
    return advance();
  }
  RUN.total++;
  if (st.right) RUN.right++;
  const xp = st.right ? (st.tries > 1 ? XP.second : XP.right) : 0;
  st.xpGot = xp;
  if (xp) addXP(xp, mode === 'boss' ? 'boss' : st.tries > 1 ? 'second' : 'right');
  const firstGo = st.right && st.tries <= 1;
  if (item.src === 'review') {
    if (firstGo) scheduleReview(item.lesson, true);
    else if (st.right) { const r = S.review[item.lesson]; if (r) { r.due = addDays(today(), 1); r.t = Date.now(); } }
    else scheduleReview(item.lesson, false);
  } else if (item.src === 'boss') {
    const r = S.review[item.lesson];
    if (!st.right) scheduleReview(item.lesson, false);
    else if (firstGo && r && r.due <= today()) scheduleReview(item.lesson, true);
  }
  noteFollowup(item, firstGo);
  if (!st.right) startMiss(item);
  save(); saveRun(); renderRun();
}
function finishRun() {
  const r = RUN, t = today();
  const before = { level: levelOf(xpTotal() - r.xp).level, streak: streakInfo() };
  r.finished = { before };
  if (r.kind === 'lesson') {
    const rec = S.lessons[r.lesson] || {};
    S.lessons[r.lesson] = Object.assign(rec, { done: true, known: false, t: Date.now(), date: t, right: r.right, total: r.total });
    const rv = S.review[r.lesson];
    S.review[r.lesson] = { box: 1, best: Math.max(1, rv ? rv.best || 1 : 1), due: addDays(t, 1), n: rv ? rv.n || 0 : 0, miss: rv ? rv.miss || 0 : 0, t: Date.now() };
    addXP(XP.lesson, 'finish');
  } else if (r.kind === 'start') {
    const p = S.place[r.subject][r.part];
    p.done = true; p.t = Date.now(); p.date = t;
    r.finished.known = applyPlacement(r.subject);
    addXP(XP.start, 'finish');
  } else if (r.kind === 'practice') addXP(XP.practice, 'finish');
  else if (r.kind === 'boss') addXP(XP.boss, 'finish');
  const rec = runLog();
  Object.assign(rec, { done: true, right: r.right, total: r.total, mins: Math.max(1, Math.round((Date.now() - r.t0) / 60000)) });
  if (['lesson', 'start', 'practice', 'boss', 'lab'].includes(r.kind)) rec.counts = true;
  if (xpOn(t) >= GOAL && !logRec('goal-' + t)) { S.log.push({ id: 'goal-' + t, t: Date.now(), date: t, kind: 'goal', xp: XP.goal }); r.finished.goal = true; }
  save(); clearRun();
  renderDone();
  syncNow();
}

/* ---------------- the Done screen ---------------- */
function confetti() {
  const box = document.createElement('div'); box.className = 'confetti';
  const cols = ['#f0642a', '#e8a417', '#4f56d8', '#17935b', '#1f78d1', '#c2255c'];
  for (let i = 0; i < 60; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw'; p.style.background = pick(cols);
    p.style.animationDelay = Math.random() * 0.6 + 's'; p.style.transform = `rotate(${Math.random() * 180}deg)`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2600);
}
function goalRing(xp) {
  const r = 26, c = 2 * Math.PI * r, f = Math.min(1, xp / GOAL);
  return `<svg class="ring" viewBox="0 0 64 64" aria-hidden="true"><circle class="bgc" cx="32" cy="32" r="${r}"/><circle class="fg" cx="32" cy="32" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}" transform="rotate(-90 32 32)"/><text x="32" y="33">${Math.min(xp, 999)}</text></svg>`;
}
function renderDone() {
  const r = RUN, f = r.finished, th = theme();
  const lv = levelOf(xpTotal()), up = lv.level > f.before.level;
  const unlocks = up ? UNLOCKS.filter((u) => u.level > f.before.level && u.level <= lv.level) : [];
  const gifts = up ? rewardsSorted().filter((g) => g.level > f.before.level && g.level <= lv.level) : []; // Dad's real rewards
  const info = streakInfo(), newDay = info.today && !f.before.streak.today;
  let title = 'Done', lead = '';
  if (r.kind === 'lesson') { title = 'Lesson done'; lead = esc(r.title); }
  else if (r.kind === 'start') { title = 'Starting point done'; lead = `${SUBJ[r.subject]}: now the year knows where you are.`; }
  else if (r.kind === 'practice') { title = 'Practice done'; lead = `${r.right} of ${r.total} right.`; }
  else if (r.kind === 'polish') { title = 'Polished'; lead = esc(r.title); }
  else if (r.kind === 'boss') { title = r.right >= Math.ceil(r.total * 0.7) ? `${th.boss}: beaten` : `${th.boss}: done`; lead = `${r.right} of ${r.total} right.`; }
  else if (r.kind === 'lab') { title = 'Kitchen lab done'; lead = esc(r.title); }
  const xpList = Object.entries(r.parts).filter(([, n]) => n).map(([k, n]) => `<li><span class="grow">${XP_WORDS[k] || k}</span><b>+${n}</b></li>`).join('');
  let extra = '';
  if (r.kind === 'start') {
    const known = f.known || [];
    const ans = S.place[r.subject][r.part].ans, vals = Object.values(ans);
    const nx = nextLesson(r.subject);
    extra = `<div class="card"><h2>What it found</h2>
      <p class="small">${vals.filter((v) => v === 'right').length} right, ${vals.filter((v) => v === 'skip' || v === 'auto').length} not learnt yet${vals.filter((v) => v === 'wrong').length ? `, ${vals.filter((v) => v === 'wrong').length} to work on` : ''}.</p>
      ${known.length ? `<p style="margin-top:8px">You already know ${plural(known.length, 'lesson')}, so they get a star on your map straight away:</p>
        <ul class="small">${known.map((id) => `<li>${esc(META[id].title)}</li>`).join('')}</ul>
        <p class="small muted">Each comes back once in a review in a few days, just to check.</p>`
      : '<p style="margin-top:8px">Everything here is new or worth a proper look, so the plan starts at the beginning. That is exactly what this was for.</p>'}
      ${nx ? `<p style="margin-top:10px"><b>Next up in ${SUBJ[r.subject].toLowerCase()}:</b> ${esc(nx.title)}${nx.ready ? '' : ' (being written now)'}.</p>` : ''}</div>`;
  }
  if (r.kind === 'lesson') {
    const L = LESSONS[r.lesson];
    extra += `<div class="card" style="text-align:center"><div>${starsHTML(stars(r.lesson))}</div><p class="small muted" style="margin-top:4px">One star for learning it. The next stars come when you remember it in later reviews.</p></div>`;
    if (L && L.lab && !(S.labs[r.lesson] && S.labs[r.lesson].done)) extra += `<div class="card quiet"><p class="small"><b>Kitchen lab still to do.</b> It waits on your Today page until you have time.</p></div>`;
    if (L && L.teach) extra += teachCard(r);
  }
  if (r.kind === 'boss') extra += dadCard(r);
  const nextUp = todayPlan();
  app().innerHTML = `<div class="card reward feature">
      <div class="step-label">${title}</div><p>${lead}</p>
      <div class="xp" style="margin-top:6px">+${r.xp + (f.goal ? XP.goal : 0)} XP</div>
      <ul class="list small" style="max-width:320px;margin:8px auto 0;text-align:left">${xpList}${f.goal ? `<li><span class="grow">Daily goal reached</span><b>+${XP.goal}</b></li>` : ''}</ul></div>
    ${up ? `<div class="card" style="text-align:center"><div class="step-label">Level up</div><div class="level-num">Level ${lv.level}</div>
      ${unlocks.length ? `<div class="unlock">Unlocked: ${unlocks.map((u) => (u.kind === 'avatar' ? `<span class="emo">${u.id}</span> ${esc(u.name)}` : esc(u.name))).join(', ')}. Find ${unlocks.length === 1 ? 'it' : 'them'} in Me.</div>` : ''}
      ${gifts.length ? `<div class="unlock">🎁 A reward from Dad: <b>${gifts.map((g) => esc(g.what)).join(', ')}</b>. Tell Dad!</div>` : ''}</div>` : ''}
    ${newDay ? `<div class="card"><div class="streak-num">${flame(info.now)}<b>${info.now}</b><span>day streak${info.now > 1 && info.now === info.best ? ' · your best yet' : ''}</span></div>
      ${STREAK_MILESTONES[info.now] ? `<p class="small" style="margin-top:6px">${STREAK_MILESTONES[info.now]}</p>` : ''}</div>` : ''}
    <div class="card"><div class="goal">${goalRing(xpOn(today()))}<div><b>Today: ${xpOn(today())} of ${GOAL} XP</b><p class="small muted">${xpOn(today()) >= GOAL ? 'Daily goal reached.' : `${GOAL - xpOn(today())} more for the daily goal.`}</p></div></div></div>
    <div data-slot="gate" data-where="done">${gateCard('done')}</div>
    ${charDoneCard(r.xp + (f.goal ? XP.goal : 0))}
    ${extra}
    <div class="step-nav col"><a class="btn" href="#/today" data-action="home">Back to Today</a>
      ${r.kind !== 'boss' && bossReady() ? `<button class="btn soft" data-action="boss">${th.bossIcon} ${th.boss} is ready</button>` : ''}
      ${nextUp.kind === 'start' ? `<button class="btn soft" data-action="start-today">Next: ${SUBJ[nextUp.subject]} starting point</button>`
        : nextUp.kind === 'lesson' && info.today ? `<button class="btn soft" data-action="start-lesson" data-id="${nextUp.lesson}">Keep going: ${esc(META[nextUp.lesson].title)}</button>` : ''}
      <a class="btn ghost" href="#/games">Play a fact game</a></div>`;
  if (up || f.goal || (r.kind === 'boss' && r.right >= Math.ceil(r.total * 0.7))) confetti();
}

/* ---------------- Teach it back and Challenge Dad ---------------- */
function teachCard(r) {
  const L = LESSONS[r.lesson], tb = r.teach || {};
  if (tb.done) return `<div class="card quiet"><p class="small"><b>Taught.</b> ${['We got stuck', 'Some of it', 'They got it'][tb.how]}. +${XP.teach} XP</p></div>`;
  return `<div class="card"><div class="row"><span class="chip acc">Teach it back</span><b>+${XP.teach} XP</b></div>
    <div class="prose small" style="margin-top:8px">${L.teach}</div>
    ${tb.open ? `<p class="small" style="margin-top:10px"><b>How did it go?</b></p>
      <div class="rate">${[[2, 'They got it'], [1, 'Some of it'], [0, 'We got stuck']].map(([v, l]) => `<button class="btn small ghost" data-action="teach-how" data-v="${v}">${l}</button>`).join('')}</div>
      <textarea id="teach-note" class="box" rows="2" placeholder="Anything they asked that you could not answer? (optional)"></textarea>`
    : '<div class="step-nav"><button class="btn soft" data-action="teach-open">I taught it</button></div>'}</div>`;
}
function teachDone(how) {
  const r = RUN, note = (document.getElementById('teach-note') || {}).value || '';
  r.teach = { done: true, how };
  S.log.push({ id: uid(), t: Date.now(), date: today(), kind: 'teach', lesson: r.lesson, how, note: note.trim().slice(0, 500), xp: XP.teach });
  save(); renderDone();
  toast(`+${XP.teach} XP for teaching it back.`);
}
function dadCard(r) {
  const d = r.dad;
  if (d && d.done) return `<div class="card quiet"><p><b>Challenge Dad:</b> Dad got ${d.score} of ${d.qs.length}. You got ${r.right} of ${r.total}. +${XP.dad} XP</p></div>`;
  if (d) {
    const q = r.items[d.qs[d.i]].q, shown = d.shown;
    const ans = q.t === 'mcq' ? plain(q.o[q.a]) : q.t === 'num' ? `${q.a}${q.unit ? ' ' + q.unit : ''}` : q.t === 'order' ? q.items.map(plain).join(', ') : q.g.map((g, gi) => `${plain(g)}: ${q.items.filter((it) => it[1] === gi).map((it) => plain(it[0])).join(', ')}`).join('; ');
    return `<div class="card feature"><div class="step-label">Challenge Dad · question ${d.i + 1} of ${d.qs.length}</div>
      <p class="small muted">You are the quizmaster. Read it out, let Dad answer, then check.</p>
      <div class="q-text" style="margin-top:8px">${q.q}</div>
      ${q.t === 'mcq' ? `<ul class="small">${q.o.map((o) => `<li>${o}</li>`).join('')}</ul>` : ''}
      ${shown ? `<div class="why"><b>Answer:</b> ${esc(ans)}</div><div class="rate" style="margin-top:10px"><button class="btn small" data-action="dad-mark" data-v="1">Dad got it</button><button class="btn small ghost" data-action="dad-mark" data-v="0">Dad missed it</button></div>`
      : '<div class="step-nav"><button class="btn soft" data-action="dad-show">Show the answer</button></div>'}</div>`;
  }
  return `<div class="card"><div class="row"><span class="chip acc">Challenge Dad</span><b>+${XP.dad} XP</b></div>
    <p class="small" style="margin-top:8px">Now you be the quizmaster: ask Dad 5 of these questions. Can Dad beat your ${r.right} of ${r.total}?</p>
    <div class="step-nav"><button class="btn soft" data-action="dad-start">Challenge Dad</button></div></div>`;
}
function dadStart() {
  const r = RUN, qi = r.items.map((it, k) => (it.k === 'q' ? k : -1)).filter((k) => k >= 0);
  const rightOnes = qi.filter((k) => r.items[k].st && r.items[k].st.right);
  r.dad = { qs: shuffle(rightOnes.length >= 5 ? rightOnes : qi).slice(0, 5), i: 0, score: 0, shown: false };
  renderDone();
}
function dadMark(v) {
  const d = RUN.dad;
  d.score += v; d.i++; d.shown = false;
  if (d.i >= d.qs.length) {
    d.done = true;
    S.log.push({ id: uid(), t: Date.now(), date: today(), kind: 'dad', dad: d.score, of: d.qs.length, briar: RUN.right, briarOf: RUN.total, xp: XP.dad });
    save();
    toast(d.score < RUN.right * d.qs.length / RUN.total ? 'You beat Dad.' : 'Dad held his own this time.');
  }
  renderDone();
}

/* ---------------- kitchen labs ---------------- */
const LAB_STEPS = ['Get ready', 'Predict', 'Do it', 'Results', 'Think about it', 'Conclusion'];
const labName = (title) => { const s = title.replace(/^Kitchen lab:\s*/i, ''); return s.charAt(0).toUpperCase() + s.slice(1); };
function labState(id) {
  S.labs[id] = S.labs[id] || { step: 0, t: Date.now() };
  return S.labs[id];
}
function labHTML(item) {
  const L = LESSONS[item.lesson], lab = L.lab, ls = labState(item.lesson), k = ls.step || 0;
  const head = `<div class="step-label">Kitchen lab · ${LAB_STEPS[k]} (${k + 1} of ${LAB_STEPS.length})</div>`;
  let body = '';
  if (k === 0) {
    body = `<h2>${esc(labName(L.title))}</h2><p style="margin-top:6px"><b>Aim:</b> ${lab.aim}</p>
      <p class="small muted">${lab.time ? `About ${esc(lab.time)}.` : ''}${lab.adult ? ' <b>Ask a grown-up to help with this one.</b>' : ''}</p>
      <h3>You need</h3><ul class="need">${lab.need.map((n, i) => `<li><input type="checkbox" id="need${i}" ${(ls.need || [])[i] ? 'checked' : ''} data-action="lab-tick" data-list="need" data-i="${i}"><label for="need${i}">${n}</label></li>`).join('')}</ul>
      <h3>Stay safe</h3><ul class="small">${lab.safety.map((s) => `<li>${s}</li>`).join('')}</ul>
      <div class="step-nav col"><button class="btn" data-action="lab-next">I've got everything. Let's start</button>
      ${RUN.kind === 'lesson' ? '<button class="btn ghost" data-action="lab-later">Do the lab another day</button>' : ''}</div>`;
  } else if (k === 1) {
    body = `<h2>Predict</h2><p style="margin-top:6px">${lab.predict}</p>
      <textarea id="lab-text" class="box" rows="3" placeholder="I think... because...">${esc(ls.predict || '')}</textarea>
      <div class="step-nav"><button class="btn ghost" data-action="lab-back">←</button><button class="btn" data-action="lab-save" data-field="predict">Save my prediction</button></div>`;
  } else if (k === 2) {
    body = `<h2>Do it</h2><p class="small muted">Tick each step as you go.</p><ol class="steps-check">${lab.steps.map((s, i) => `<li><label><input type="checkbox" ${(ls.steps || [])[i] ? 'checked' : ''} data-action="lab-tick" data-list="steps" data-i="${i}"><span>${i + 1}. ${s}</span></label></li>`).join('')}</ol>
      <div class="step-nav"><button class="btn ghost" data-action="lab-back">←</button><button class="btn" data-action="lab-next">Done. Add my results</button></div>`;
  } else if (k === 3) {
    const res = ls.results || [];
    body = `<h2>Results</h2><p class="small muted">Fill in what you measured. Numbers only where you can.</p>
      <div class="tbl results"><table><thead><tr>${lab.cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>
      ${lab.rows.map((rw, ri) => `<tr><td><b>${rw}</b></td>${lab.cols.slice(1).map((_, ci) => `<td><input type="text" data-r="${ri}" data-c="${ci}" value="${esc((res[ri] || [])[ci] || '')}" aria-label="${esc(plain(rw))}, ${esc(plain(lab.cols[ci + 1]))}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="step-nav"><button class="btn ghost" data-action="lab-back">←</button><button class="btn" data-action="lab-results">Save my results</button></div>`;
  } else if (k === 4) {
    const ans = ls.after || {};
    ls.ord = ls.ord || {}; // options shuffled once per lab and kept, so going back shows the same order
    body = `<h2>Think about it</h2>${lab.after.map((q, qi) => {
      const a = ans[qi];
      const ord = q.t === 'mcq' ? (ls.ord[qi] = ls.ord[qi] && ls.ord[qi].length === q.o.length ? ls.ord[qi] : shuffle(q.o.map((_, i) => i))) : [];
      return `<div class="q-text" style="margin-top:14px">${q.q}</div><div class="opts">${ord.map((k2) => {
        const cls = a === undefined ? '' : k2 === q.a ? 'right' : k2 === a ? 'wrong' : '';
        return `<button class="opt ${cls}" data-action="lab-q" data-q="${qi}" data-k="${k2}" ${a !== undefined ? 'disabled' : ''}><span>${q.o[k2]}</span></button>`;
      }).join('')}</div>${a !== undefined ? `<div class="why"><b class="${a === q.a ? 'ok' : 'bad'}">${a === q.a ? 'Right.' : 'Not quite.'}</b> ${q.why}</div>` : ''}`;
    }).join('')}
      <div class="step-nav"><button class="btn ghost" data-action="lab-back">←</button><button class="btn" data-action="lab-next" ${lab.after.every((q, qi) => q.t !== 'mcq' || ans[qi] !== undefined) ? '' : 'disabled'}>Next →</button></div>`;
  } else {
    body = `<h2>Conclusion</h2><p style="margin-top:6px">${lab.conclusion}</p>
      ${ls.predict ? `<p class="small muted" style="margin-top:6px"><b>Your prediction was:</b> ${esc(ls.predict)}</p>` : ''}
      <textarea id="lab-text" class="box" rows="3">${esc(ls.conclusion || '')}</textarea>
      <div class="step-nav"><button class="btn ghost" data-action="lab-back">←</button><button class="btn" data-action="lab-finish">Finish the lab · +${XP.lab} XP</button></div>`;
  }
  return `<div class="card" data-say>${sayBtn()}${head}${body}</div>`;
}
function labAction(a, el) {
  const item = cur(), id = item.lesson, ls = labState(id);
  const text = () => ((document.getElementById('lab-text') || {}).value || '').trim();
  if (a === 'lab-tick') { const list = (ls[el.dataset.list] = ls[el.dataset.list] || []); list[+el.dataset.i] = el.checked; ls.t = Date.now(); save(false); return; }
  if (a === 'lab-next') ls.step = Math.min((ls.step || 0) + 1, LAB_STEPS.length - 1);
  if (a === 'lab-back') ls.step = Math.max((ls.step || 0) - 1, 0);
  if (a === 'lab-save') { ls[el.dataset.field] = text(); ls.step++; }
  if (a === 'lab-results') {
    const res = [];
    app().querySelectorAll('.results input').forEach((inp) => { const r = +inp.dataset.r, c = +inp.dataset.c; (res[r] = res[r] || [])[c] = inp.value.trim(); });
    ls.results = res; ls.step++;
    const lab = LESSONS[id].lab; ls.cols = lab.cols.map(plain); ls.rows = lab.rows.map(plain); // so the sheet can label the numbers later
  }
  if (a === 'lab-q') { ls.after = ls.after || {}; ls.after[+el.dataset.q] = +el.dataset.k; }
  if (a === 'lab-later') {
    ls.pending = true; ls.t = Date.now(); save();
    toast('Saved. The lab waits on your Today page.');
    item.st = { done: true }; return advance();
  }
  if (a === 'lab-finish') {
    ls.conclusion = text(); ls.done = true; ls.pending = false; ls.date = today(); ls.t = Date.now();
    addXP(XP.lab, 'lab');
    save();
    item.st = { done: true };
    return advance();
  }
  ls.t = Date.now(); save(); renderRun();
}

/* ---------------- fact games: times tables and division facts ----------------
   Untimed unless she turns the timer on, and then only ever against her own best. No leaderboards.
   Each fact keeps how often it was right in a row, so weaker facts come up more often. */
let GAME = null;
const ROUND = 20;
const factKey = (st = S) => `${st.profile.factMode}:${(st.profile.tables || []).join(',')}`;
function factPool(st = S) {
  const tabs = st.profile.tables && st.profile.tables.length ? st.profile.tables : [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const mode = st.profile.factMode || 'x';
  return COURSE.facts.filter((f) => tabs.includes(f.t) && (mode === 'both' || f.op === mode));
}
function factWeight(f, st = S) {
  const r = st.facts[f.k];
  if (!r) return 3;
  return 1 + Math.max(0, 3 - (r.row || 0)) * 2 + (r.n && r.r / r.n < 0.7 ? 2 : 0);
}
function startGame() {
  const pool = factPool();
  if (!pool.length) return toast('Pick at least one times table first.');
  const queue = [];
  for (let g = 0; queue.length < ROUND && g < 2000; g++) {
    const total = pool.reduce((a, f) => a + factWeight(f), 0);
    let x = Math.random() * total, chosen = pool[0];
    for (const f of pool) { x -= factWeight(f); if (x <= 0) { chosen = f; break; } }
    if (queue.slice(-4).some((q) => q.k === chosen.k)) continue;
    if (queue.filter((q) => q.k === chosen.k).length >= (pool.length >= 10 ? 1 : 3)) continue;
    queue.push(chosen);
  }
  GAME = { queue, i: 0, right: 0, firstRight: 0, missed: [], requeued: {}, t0: Date.now(), tq: Date.now(), timed: !!S.profile.timer, wrong: null, id: uid(), xp: 0 };
  location.hash = '#/game';
  renderGame();
}
function renderGame() {
  document.body.classList.add('in-run');
  if (!GAME) { location.hash = '#/games'; return; }
  if (GAME.over) return renderGameOver();
  const f = GAME.queue[GAME.i];
  app().innerHTML = `<div class="run-head"><div class="row between"><button class="back" data-action="game-quit">✕ Stop</button>
      <span class="small muted">${GAME.timed ? `<span class="timer" id="timer">0:00</span>` : 'No clock'}</span></div>
    <h1 style="font-size:1.35rem">Times tables</h1>
    <div class="dots">${GAME.queue.map((_, k) => `<i class="${k < GAME.i ? 'done' : k === GAME.i ? 'on' : ''}"></i>`).join('')}</div></div>
    <div class="card" id="fact-card">
      <div class="fact">${esc(f.q)} = ?</div>
      ${GAME.wrong ? `<div class="why" style="text-align:center"><b>${esc(f.q)} = ${f.a}</b><br><span class="small muted">That one comes back later in this round.</span></div>
        <div class="step-nav"><button class="btn full" data-action="game-next">Got it →</button></div>`
      : `<div class="ans-row"><input id="fact-ans" type="text" inputmode="numeric" autocomplete="off" aria-label="Your answer"><button class="btn" data-action="game-check">Enter</button></div>`}
      <p class="small muted" style="margin-top:10px;text-align:center">${GAME.right} right so far</p></div>`;
  const inp = document.getElementById('fact-ans');
  if (inp) inp.focus();
  tickTimer();
}
let timerInt = null;
function tickTimer() {
  clearInterval(timerInt);
  if (!GAME || !GAME.timed || GAME.over) return;
  const paint = () => { const el = document.getElementById('timer'); if (!el || !GAME) return clearInterval(timerInt); const s = Math.floor((Date.now() - GAME.t0) / 1000); el.textContent = `${Math.floor(s / 60)}:${pad(s % 60)}`; };
  paint(); timerInt = setInterval(paint, 500);
}
function factRec(k) { return (S.facts[k] = S.facts[k] || { n: 0, r: 0, row: 0, t: 0 }); }
function gameCheck() {
  const inp = document.getElementById('fact-ans');
  if (!inp || !GAME) return;
  const v = inp.value.trim();
  if (!v) return;
  const f = GAME.queue[GAME.i], rec = factRec(f.k), ms = Date.now() - GAME.tq;
  rec.n++; rec.t = Date.now(); rec.ms = ms;
  if (Number(v) === f.a) {
    rec.r++; rec.row = (rec.row || 0) + 1;
    GAME.right++;
    if (!GAME.requeued[f.k]) { GAME.firstRight++; GAME.xp += XP.fact; }
    document.getElementById('fact-card').classList.add('flash-ok');
    save(false);
    setTimeout(gameAdvance, 180);
  } else {
    rec.row = 0;
    if (!GAME.missed.includes(f.k)) GAME.missed.push(f.k);
    if (!GAME.requeued[f.k]) { GAME.requeued[f.k] = 1; GAME.queue.splice(Math.min(GAME.i + 4, GAME.queue.length), 0, f); }
    GAME.wrong = true;
    save(false);
    renderGame();
  }
}
function gameAdvance() {
  if (!GAME) return;
  GAME.wrong = null; GAME.i++; GAME.tq = Date.now();
  if (GAME.i >= GAME.queue.length) return gameOver();
  renderGame();
}
function gameOver() {
  const g = GAME;
  g.over = true; g.secs = Math.round((Date.now() - g.t0) / 1000);
  clearInterval(timerInt);
  const key = factKey(), best = S.best[key];
  if (g.timed) { g.prevBest = best ? best.secs : null; if (!best || g.secs < best.secs) { S.best[key] = { secs: g.secs, t: Date.now() }; g.newBest = !!best; } }
  const t = today();
  S.log.push({ id: g.id, t: Date.now(), date: t, kind: 'fluency', xp: g.xp, n: ROUND, right: g.firstRight, secs: g.secs, timed: g.timed, mode: S.profile.factMode });
  if (xpOn(t) >= GOAL && !logRec('goal-' + t)) { S.log.push({ id: 'goal-' + t, t: Date.now(), date: t, kind: 'goal', xp: XP.goal }); g.goal = true; }
  save();
  renderGameOver();
  if (g.newBest || g.goal) confetti();
}
const mmss = (s) => `${Math.floor(s / 60)}:${pad(s % 60)}`;
function renderGameOver() {
  const g = GAME, factBy = {};
  COURSE.facts.forEach((f) => { factBy[f.k] = f; });
  app().innerHTML = `<div class="card reward feature"><div class="step-label">Round done</div>
      <div class="big-score">${g.firstRight} of ${ROUND}</div><p class="muted">right first time</p>
      <div class="xp" style="margin-top:6px">+${g.xp + (g.goal ? XP.goal : 0)} XP</div>
      ${g.timed ? `<p style="margin-top:6px">Time: <b>${mmss(g.secs)}</b>${g.newBest ? ' · a new personal best' : g.prevBest ? ` · your best is ${mmss(g.prevBest)}` : ' · your first timed round'}</p>` : ''}</div>
    <div data-slot="gate" data-where="done">${gateCard('done')}</div>
    ${g.missed.length ? `<div class="card"><h2>Worth another look</h2><p>${g.missed.map((k) => `<b>${esc(factBy[k].q)} = ${factBy[k].a}</b>`).join(' · ')}</p>
      <p class="small muted" style="margin-top:6px">These come up more often until you have them.</p></div>` : '<div class="card"><p>Every fact right first time.</p></div>'}
    <div class="step-nav col"><button class="btn" data-action="game-start">Play again</button><a class="btn ghost" href="#/games" data-action="game-done">Back to games</a></div>`;
}
function heatMap(st = S) {
  let h = '<span class="h">×</span>' + Array.from({ length: 11 }, (_, i) => `<span class="h">${i + 2}</span>`).join('');
  for (let a = 2; a <= 12; a++) {
    h += `<span class="h">${a}</span>`;
    for (let b = 2; b <= 12; b++) {
      const r = st.facts[`${a}x${b}`];
      const c = !r || !r.n ? 0 : (r.row || 0) >= 3 ? 4 : (r.row || 0) === 2 ? 3 : (r.row || 0) === 1 ? 2 : 1;
      h += `<span class="c${c}" title="${a} × ${b} = ${a * b}">${a * b}</span>`;
    }
  }
  return `<div class="heat" style="grid-template-columns:34px repeat(11,1fr)">${h}</div>
    <div class="legend tiny muted"><span><span class="sd" style="background:var(--panel-2)"></span>not yet</span><span><span class="sd" style="background:var(--f-red)"></span>tricky</span><span><span class="sd" style="background:var(--f-yellow)"></span>right once</span><span><span class="sd" style="background:var(--f-green)"></span>twice in a row</span><span><span class="sd" style="background:var(--ok)"></span>got it</span></div>`;
}
function renderGames() {
  const tabs = S.profile.tables || [], mode = S.profile.factMode || 'x', best = S.best[factKey()];
  const th = theme(), ready = bossReady();
  const learnt = COURSE.lessons.filter((l) => l.ready && isLearnt(l.id)).length;
  const lastBoss = (S.log || []).filter((x) => x.kind === 'boss' && x.done).slice(-1)[0];
  const since = (S.log || []).filter((x) => x.kind === 'lesson' && x.done && (!lastBoss || x.t > lastBoss.t)).length;
  app().innerHTML = `<section class="hello"><div><h1>Games</h1><p class="sub">Practice that earns XP. Blast comets, or take the times tables at your own pace.</p></div></section>
    ${arcadeCard()}
    <div class="card feature"><h2>Times tables</h2><p class="small muted">${ROUND} facts a round. Facts you find tricky come up more often.</p>
      <label class="lab small">Tables</label><div class="toggle-row">${Array.from({ length: 12 }, (_, i) => i + 1).map((n) => `<button type="button" class="${tabs.includes(n) ? 'on' : ''}" data-action="tab-toggle" data-n="${n}">${n}</button>`).join('')}
        <button type="button" data-action="tab-all">All</button></div>
      <label class="lab small">Facts</label><div class="toggle-row">${[['x', 'Times ×'], ['d', 'Divide ÷'], ['both', 'Both']].map(([k, l]) => `<button type="button" class="${mode === k ? 'on' : ''}" data-action="fact-mode" data-m="${k}">${l}</button>`).join('')}</div>
      <label class="lab small">Clock</label><div class="toggle-row"><button type="button" class="${S.profile.timer ? '' : 'on'}" data-action="timer" data-v="0">No clock</button><button type="button" class="${S.profile.timer ? 'on' : ''}" data-action="timer" data-v="1">Beat my best time</button></div>
      ${S.profile.timer ? `<p class="small" style="margin-top:8px">${best ? `Your best for these settings: <b>${mmss(best.secs)}</b>` : 'No best time yet for these settings.'}</p>` : ''}
      <div class="step-nav"><button class="btn full" data-action="game-start">Play</button></div></div>
    <div class="card"><h2>Your times tables</h2>${heatMap()}</div>
    <div class="card"><h2>${th.bossIcon} ${th.boss}</h2>
      ${ready ? `<p>${BOSS_N} mixed questions from your lessons. Beat it with ${Math.ceil(BOSS_N * 0.7)} or more right, then challenge Dad.</p><div class="step-nav"><button class="btn" data-action="boss">Start the boss round</button></div>`
      : `<p class="small muted">${learnt < 3 ? `Unlocks once you have learnt 3 lessons (${learnt} so far).` : `Ready after ${plural(BOSS_EVERY - since, 'more lesson')}.`} A new one comes every ${BOSS_EVERY} lessons.</p>`}</div>`;
}

/* ---------------- Comet Patrol: the space arcade game on the Games page ---------------- */
// Comets fall towards her shields, each carrying a question, and typing the answer fires her laser at it. It starts on
// her times tables and climbs to division, missing numbers and bigger mental maths once she proves herself (reaching
// wave 4 with 85% accuracy moves S.arcade.rank up one, and it never goes down), with questions from the maths lessons
// she has learnt mixed in. Ships, lasers, trails, extra shields and a star bomb unlock with her level, so lessons are the
// fastest way to new gear. 2 XP a hit, at most 40 a game and 80 a day, so it never takes the place of a lesson.
// ARC (00-core.js) holds the game while it, or its game-over screen, is on screen. route() in 90-boot.js shows it at
// #/arcade and calls stopArcade() when she leaves; clicks on data-action="arc-..." come to arcadeAction().

const ARC_GEAR = [
  { level: 1, kind: 'ship', id: 'scout', name: 'Scout' },
  { level: 1, kind: 'laser', id: 'beam', name: 'Standard laser' },
  { level: 3, kind: 'ship', id: 'dart', name: 'Dart' },
  { level: 4, kind: 'trail', id: 'comet', name: 'Comet trail' },
  { level: 5, kind: 'ship', id: 'nova', name: 'Nova' },
  { level: 6, kind: 'laser', id: 'twin', name: 'Twin laser' },
  { level: 7, kind: 'shield', id: 's4', name: '4th shield' },
  { level: 8, kind: 'ship', id: 'manta', name: 'Manta' },
  { level: 9, kind: 'laser', id: 'plasma', name: 'Plasma laser' },
  { level: 10, kind: 'ship', id: 'aurora', name: 'Aurora' },
  { level: 11, kind: 'power', id: 'bomb', name: 'Star bomb' },
  { level: 12, kind: 'ship', id: 'phoenix', name: 'Phoenix' },
  { level: 13, kind: 'laser', id: 'rainbow', name: 'Rainbow laser' },
  { level: 14, kind: 'shield', id: 's5', name: '5th shield' },
  { level: 15, kind: 'ship', id: 'galaxy', name: 'Galaxy' },
  { level: 18, kind: 'trail', id: 'rainbow', name: 'Rainbow trail' },
  { level: 20, kind: 'ship', id: 'legend', name: 'Legend' },
];

// Every ship is drawn from these paths, nose up, about 64 units across: as SVG in the hangar, with Path2D in the game.
// c is the colour: hull, hull2, dark, glass and gold are fixed; acc is her colour and acc2 a lighter shade of it.
const ARC_SHIPS = {
  scout: { nose: [0, -28], guns: [[-21, 15], [21, 15]], tails: [[0, 27]], layers: [
    { c: 'hull', d: 'M0,-28 L7,-10 L9,2 L24,14 L24,20 L9,17 L5,23 L-5,23 L-9,17 L-24,20 L-24,14 L-9,2 L-7,-10 Z' },
    { c: 'acc', d: 'M9,4 L24,14 L24,20 L14,18 Z M-9,4 L-24,14 L-24,20 L-14,18 Z' },
    { c: 'hull2', d: 'M-3,-3 L3,-3 L4,16 L-4,16 Z' },
    { c: 'glass', d: 'M0,-20 C3,-20 4,-13 4,-10 C4,-6 2,-4 0,-4 C-2,-4 -4,-6 -4,-10 C-4,-13 -3,-20 0,-20 Z' },
    { c: 'dark', d: 'M-5,23 L5,23 L4,27 L-4,27 Z' }] },
  dart: { nose: [0, -33], guns: [[-14, 22], [14, 22]], tails: [[0, 30]], layers: [
    { c: 'hull', d: 'M0,-33 L4,-14 L5,6 L15,20 L15,25 L4,20 L2,26 L-2,26 L-4,20 L-15,25 L-15,20 L-5,6 L-4,-14 Z' },
    { c: 'hull2', d: 'M5,6 L15,20 L15,25 L4,20 Z M-5,6 L-15,20 L-15,25 L-4,20 Z' },
    { c: 'acc', d: 'M-1.4,-26 L1.4,-26 L2.2,10 L-2.2,10 Z M4,-6 L11,-1 L4,1 Z M-4,-6 L-11,-1 L-4,1 Z' },
    { c: 'glass', d: 'M0,-19 C1.8,-19 2.6,-14 2.6,-12 C2.6,-9 1.4,-8 0,-8 C-1.4,-8 -2.6,-9 -2.6,-12 C-2.6,-14 -1.8,-19 0,-19 Z' },
    { c: 'dark', d: 'M-2,26 L2,26 L1.6,30 L-1.6,30 Z' }] },
  nova: { nose: [0, -31], guns: [[-21, 11], [21, 11]], tails: [[0, 22]], layers: [
    { c: 'acc', d: 'M0,-31 L5,-13 L-5,-13 Z M26,15 L11,12 L15,3 Z M-26,15 L-11,12 L-15,3 Z' },
    { c: 'hull', d: 'M15,1 A15,15 0 1 1 -15,1 A15,15 0 1 1 15,1 Z' },
    { c: 'hull2', rule: 'evenodd', d: 'M15,1 A15,15 0 1 1 -15,1 A15,15 0 1 1 15,1 Z M11,1 A11,11 0 1 0 -11,1 A11,11 0 1 0 11,1 Z' },
    { c: 'acc2', d: 'M-2,10 L2,10 L2,14 L-2,14 Z M-2,-12 L2,-12 L2,-8 L-2,-8 Z' },
    { c: 'glass', d: 'M6,-1 A6,6 0 1 1 -6,-1 A6,6 0 1 1 6,-1 Z' },
    { c: 'dark', d: 'M-5,15 L5,15 L4,22 L-4,22 Z' }] },
  manta: { nose: [0, -20], guns: [[-25, 8], [25, 8]], tails: [[0, 26]], layers: [
    { c: 'hull', d: 'M0,-20 C9,-19 17,-8 31,8 C23,10 15,11 9,16 L3,22 L-3,22 L-9,16 C-15,11 -23,10 -31,8 C-17,-8 -9,-19 0,-20 Z' },
    { c: 'acc', d: 'M-5,-19 L-9,-29 L-2,-20 Z M5,-19 L9,-29 L2,-20 Z M31,8 C23,10 15,11 9,16 L10,12 C16,8 22,7 31,8 Z M-31,8 C-23,10 -15,11 -9,16 L-10,12 C-16,8 -22,7 -31,8 Z' },
    { c: 'hull2', d: 'M-2,-8 L2,-8 L3,18 L-3,18 Z' },
    { c: 'glass', d: 'M0,-14 C3,-14 4,-9 4,-7 C4,-4 2,-2 0,-2 C-2,-2 -4,-4 -4,-7 C-4,-9 -3,-14 0,-14 Z' },
    { c: 'dark', d: 'M-3,22 L3,22 L2,26 L-2,26 Z' }] },
  aurora: { nose: [0, -31], guns: [[-22, -6], [22, -6]], tails: [[0, 28]], layers: [
    { c: 'acc', d: 'M8,17 C12,22 14,27 18,32 C12,30 8,26 5,21 Z M-8,17 C-12,22 -14,27 -18,32 C-12,30 -8,26 -5,21 Z' },
    { c: 'hull', d: 'M0,-31 C5,-22 7,-10 7,2 L25,-9 C24,4 18,14 8,17 L4,24 L-4,24 L-8,17 C-18,14 -24,4 -25,-9 L-7,2 C-7,-10 -5,-22 0,-31 Z' },
    { c: 'acc2', d: 'M7,2 L25,-9 C24,-4 22,0 19,3 Z M-7,2 L-25,-9 C-24,-4 -22,0 -19,3 Z' },
    { c: 'hull2', d: 'M-2,-4 L2,-4 L3,18 L-3,18 Z' },
    { c: 'glass', d: 'M0,-22 C2.5,-22 3.4,-15 3.4,-12 C3.4,-8 1.8,-6 0,-6 C-1.8,-6 -3.4,-8 -3.4,-12 C-3.4,-15 -2.5,-22 0,-22 Z' },
    { c: 'dark', d: 'M-4,24 L4,24 L3,28 L-3,28 Z' }] },
  phoenix: { nose: [0, -31], guns: [[-24, -6], [24, -6]], tails: [[0, 22]], layers: [
    { c: 'acc', d: 'M5,-4 C14,-15 24,-19 33,-17 C27,-11 29,-7 23,-3 C27,1 25,5 19,5 C21,9 16,13 5,11 Z M-5,-4 C-14,-15 -24,-19 -33,-17 C-27,-11 -29,-7 -23,-3 C-27,1 -25,5 -19,5 C-21,9 -16,13 -5,11 Z' },
    { c: 'acc2', d: 'M5,0 C12,-6 18,-9 24,-10 C19,-5 17,-1 5,4 Z M-5,0 C-12,-6 -18,-9 -24,-10 C-19,-5 -17,-1 -5,4 Z' },
    { c: 'gold', d: 'M-3,14 L-9,31 L0,24 L9,31 L3,14 Z' },
    { c: 'hull', d: 'M0,-31 C5,-25 6,-15 5,-5 L5,15 L0,22 L-5,15 L-5,-5 C-6,-15 -5,-25 0,-31 Z' },
    { c: 'glass', d: 'M0,-22 C2,-22 3,-17 3,-14 C3,-10 1.5,-9 0,-9 C-1.5,-9 -3,-10 -3,-14 C-3,-17 -2,-22 0,-22 Z' }] },
  galaxy: { nose: [0, -12], guns: [[-13, -28], [13, -28]], tails: [[-13, 26], [13, 26]], layers: [
    { c: 'acc2', d: 'M-26,4 L-18,-2 L-18,14 L-26,16 Z M26,4 L18,-2 L18,14 L26,16 Z' },
    { c: 'hull2', d: 'M-8,-6 L8,-6 L10,12 L-10,12 Z' },
    { c: 'hull', d: 'M-13,-28 L-8,-16 L-8,22 L-18,22 L-18,-16 Z M13,-28 L18,-16 L18,22 L8,22 L8,-16 Z' },
    { c: 'acc', d: 'M-13,-21 L-11,-15 L-11,17 L-15,17 L-15,-15 Z M13,-21 L15,-15 L15,17 L11,17 L11,-15 Z' },
    { c: 'glass', d: 'M0,-12 C4,-12 6,-7 6,-4 C6,0 3,2 0,2 C-3,2 -6,0 -6,-4 C-6,-7 -4,-12 0,-12 Z' },
    { c: 'dark', d: 'M-17,22 L-9,22 L-10,26 L-16,26 Z M9,22 L17,22 L16,26 L10,26 Z' }] },
  legend: { nose: [0, -32], guns: [[-22, -16], [22, -16]], tails: [[0, 26]], layers: [
    { c: 'gold', rule: 'evenodd', d: 'M28,0 A28,28 0 1 1 -28,0 A28,28 0 1 1 28,0 Z M25,0 A25,25 0 1 0 -25,0 A25,25 0 1 0 25,0 Z' },
    { c: 'hull', d: 'M0,-32 L6,-12 L22,-16 L12,-2 L26,12 L8,10 L0,26 L-8,10 L-26,12 L-12,-2 L-22,-16 L-6,-12 Z' },
    { c: 'acc', d: 'M0,-22 L4,-9 L14,-11 L8,-1 L16,8 L5,7 L0,17 L-5,7 L-16,8 L-8,-1 L-14,-11 L-4,-9 Z' },
    { c: 'gold', d: 'M0,-32 L2,-25 L-2,-25 Z M26,12 L20,11 L22,8 Z M-26,12 L-20,11 L-22,8 Z' },
    { c: 'glass', d: 'M0,-12 C3,-12 4,-7 4,-5 C4,-2 2,0 0,0 C-2,0 -4,-2 -4,-5 C-4,-7 -3,-12 0,-12 Z' }] },
};
const ARC_INK = { hull: '#e4e9f5', hull2: '#98a4bd', dark: '#2b3249', glass: '#7fe0ff', gold: '#f5c04a' };
const ARC_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const ARC_MINUS = '−'; // a proper minus sign for the comets (the answer box takes either)
const ARC_TIER_ROCKS = ['times table', 'division', 'missing number', 'big mental maths'];
const ARC_TONES = [['#b3a596', '#6e6157', '#2b2420'], ['#a7afbf', '#5f6674', '#252931'], ['#bba58d', '#776656', '#30271e'],
  ['#ada8c2', '#625e78', '#26232f'], ['#b8a39f', '#73605c', '#2e2422']];
const ARC_SPECIAL = { gold: ['#fff4b8', '#eeb02c', '#7a4f00'], ice: ['#ffffff', '#a3e6ff', '#2c6c9c'], boss: ['#e0895c', '#7d3424', '#2a0f0a'] };

/* ---------------- small helpers ---------------- */
const arcRi = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const arcGcd = (a, b) => (b ? arcGcd(b, a % b) : Math.abs(a));
const arcLcm = (a, b) => (a / arcGcd(a, b)) * b;
const arcNum = (x) => { const v = Math.round(x * 1e6) / 1e6; return String(v === 0 ? 0 : v); }; // the answer, as text
const arcSn = (n) => (n < 0 ? ARC_MINUS + arcNum(-n) : arcNum(n));    // a number to show on a comet
const arcPn = (n) => (n < 0 ? `(${arcSn(n)})` : arcNum(n));         // the same, in brackets when negative
const arcShow = (a) => String(a).replace(/^-/, ARC_MINUS);
const arcFmt = (n) => Number(n || 0).toLocaleString('en-NZ');
const arcSt = () => (S.arcade = S.arcade || {});
const arcLevel = () => levelOf(xpTotal()).level;
const arcMult = (n) => (n >= 20 ? 4 : n >= 10 ? 3 : n >= 5 ? 2 : 1);
const arcAcc = (g) => g.hits / Math.max(1, g.hits + g.wrong + g.lost);
const arcXpToday = (st = S) => (st.log || []).filter((x) => x.kind === 'arcade' && x.date === today()).reduce((s, x) => s + (x.xp || 0), 0);
const arcXpFor = (L) => levelStart(L); // where level L starts (00-core.js)
function arcRGB(s) {
  let h = String(s || '').trim().replace('#', '');
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return [138, 125, 255];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const arcMix = (c, d, t) => c.map((v, i) => Math.round(v + (d[i] - v) * t));
const arcRgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const ARC_PATHS = {};
const arcPath = (d) => ARC_PATHS[d] || (ARC_PATHS[d] = new Path2D(d));

// the gear she has: a choice she made that is still unlocked, otherwise the starter ship and laser
function arcOwned(kind, id, lvl) {
  const it = ARC_GEAR.find((x) => x.kind === kind && x.id === id);
  return it && it.level <= lvl ? id : kind === 'ship' ? 'scout' : 'beam';
}
// her best game, from S.arcade and her log (so a best survives even if one copy of the progress loses the other)
function arcadeBest(st = S, skip) {
  if (!st) return null;
  const a = st.arcade || {};
  let b = a.best && typeof a.best.score === 'number' ? { score: a.best.score, wave: a.best.wave || 1 } : null;
  for (const x of st.log || []) if (x.kind === 'arcade' && x.id !== skip && (!b || (x.score || 0) > b.score)) b = { score: x.score || 0, wave: x.wave || 1 };
  return b;
}
// her question level, 0 to 3: what S.arcade says, or what her games in the log have earned if that is higher
function arcRank(st = S) {
  const a = st.arcade || {};
  const won = (st.log || []).filter((x) => x.kind === 'arcade' && (x.wave || 0) >= 4
    && (x.hits || 0) / Math.max(1, (x.hits || 0) + (x.wrong || 0) + (x.missed || []).length) >= 0.85).length;
  return Math.min(3, Math.max(a.rank || 0, won));
}
function arcNextLine(lvl) {
  const nx = ARC_GEAR.filter((x) => x.level > lvl).sort((a, b) => a.level - b.level)[0];
  if (!nx) return 'Every ship and laser is yours. Legend.';
  return `Next unlock: Level ${nx.level}, ${esc(nx.name)}, ${Math.max(1, arcXpFor(nx.level) - xpTotal())} XP to go. Lessons get you there fastest.`;
}

/* ---------------- the questions ---------------- */
// Tiers she climbs: 0 times tables, 1 division (both from her chosen tables, tricky facts more often, and both update
// her facts like the times tables game), 2 missing numbers, 3 bigger mental maths. A game mixes about 45% from her
// newest tier, 35% from the tiers below and 20% from the maths lessons she has learnt (any share with nothing in it goes
// to her newest tier). Every answer is worked out here, never written by hand.
function arcFact(op) {
  const tabs = S.profile.tables && S.profile.tables.length ? S.profile.tables : [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  let pool = COURSE.facts.filter((f) => f.op === op && tabs.includes(f.t));
  if (!pool.length) pool = COURSE.facts.filter((f) => f.op === op && f.t >= 2);
  let tot = 0;
  const w = pool.map((f) => (tot += factWeight(f)));
  const r = Math.random() * tot;
  return pool[w.findIndex((x) => x > r)] || pool[0];
}
function arcTierQ(tier) {
  if (tier <= 0) { const f = arcFact('x'); return { q: f.q, a: String(f.a), k: f.k }; }
  if (tier === 1) { const f = arcFact('d'); return { q: f.q, a: String(f.a), k: f.k }; }
  if (tier === 2) {
    const f = arcFact('x'), a = f.t, b = Number(f.k.split('x')[1]), c = a * b;
    return pick([{ q: `? × ${b} = ${c}`, a: String(a) }, { q: `${a} × ? = ${c}`, a: String(b) },
      { q: `${c} ÷ ? = ${b}`, a: String(a) }, { q: `? ÷ ${a} = ${b}`, a: String(c) }]);
  }
  const f = arcRi(0, 4);
  if (f === 0) { let n; do { n = arcRi(13, 99); } while (n % 10 === 0); return { q: `Double ${n}`, a: arcNum(2 * n) }; }
  if (f === 1) { let n; do { n = 2 * arcRi(12, 99); } while (n % 10 === 0); return { q: `Half of ${n}`, a: arcNum(n / 2) }; }
  if (f === 2) { const a = pick([15, 25, 50, 20, 30, 40, 60]), b = arcRi(2, 9); return { q: `${a} × ${b}`, a: arcNum(a * b) }; }
  if (f === 3) { const p = pick([10, 100]), n = arcRi(2, 99); return { q: `${n} × ${p}`, a: arcNum(n * p) }; }
  const p = pick([10, 100]), n = arcRi(2, 99) * p;
  return { q: `${n} ÷ ${p}`, a: arcNum(n / p) };
}
// questions from her lessons, only once the lesson is learnt (done, or known at the starting point). Short labels,
// a line break where a label would make a very wide comet. m is what shows when one gets through.
const ARC_TOPICS = {
  M01: () => { // adding and subtracting negative numbers
    const f = arcRi(0, 3), M = ` ${ARC_MINUS} `;
    if (f === 0) { const a = -arcRi(2, 12), b = arcRi(2, 15); return { q: `${arcSn(a)} + ${b}`, a: arcNum(a + b) }; }
    if (f === 1) { const a = arcRi(1, 12), b = arcRi(a + 1, a + 12); return { q: `${a}${M}${b}`, a: arcNum(a - b) }; }
    if (f === 2) { const a = arcRi(-9, 12) || 5, b = -arcRi(2, 12); return { q: `${arcSn(a)} + ${arcPn(b)}`, a: arcNum(a + b) }; }
    const a = arcRi(-12, 9) || -4, b = -arcRi(2, 12);
    return { q: `${arcSn(a)}${M}${arcPn(b)}`, a: arcNum(a - b) };
  },
  M02: () => { // multiplying and dividing negative numbers
    const x = arcRi(2, 9), y = arcRi(2, 9), sx = pick([1, -1]), sy = sx > 0 ? -1 : pick([1, -1]);
    const p = sx * x, d = sy * y;
    if (Math.random() < 0.55) return { q: `${arcSn(p)} × ${arcPn(d)}`, a: arcNum(p * d) };
    return { q: `${arcSn(p * d)} ÷ ${arcPn(d)}`, a: arcNum(p) };
  },
  M03: () => { // the order of operations
    const f = arcRi(0, 3), a = arcRi(2, 12), b = arcRi(2, 9), c = arcRi(2, 9);
    if (f === 0) return { q: `${a} + ${b} × ${c}`, a: arcNum(a + b * c) };
    if (f === 1) return { q: `(${a} + ${b}) × ${c}`, a: arcNum((a + b) * c) };
    if (f === 2) { const n = b * c + arcRi(1, 20); return { q: `${n} ${ARC_MINUS} ${b} × ${c}`, a: arcNum(n - b * c) }; }
    const k = arcRi(2, 9);
    return { q: `${a} + ${b * k} ÷ ${b}`, a: arcNum(a + k) };
  },
  M04: () => { // squares, cubes and roots
    const f = arcRi(0, 3);
    if (f === 0) { const n = arcRi(2, 15); return { q: `${n}²`, a: arcNum(n * n) }; }
    if (f === 1) { const n = pick([2, 3, 4, 5, 10]); return { q: `${n}³`, a: arcNum(n ** 3) }; }
    if (f === 2) { const n = arcRi(2, 15); return { q: `√${n * n}`, a: arcNum(n) }; }
    const n = pick([2, 3, 4, 5, 10]);
    return { q: `∛${n ** 3}`, a: arcNum(n) };
  },
  M05: () => { // multiplying and dividing by 10, 100 and 1000
    const p = pick([10, 100, 1000]);
    if (Math.random() < 0.5) { const t = arcRi(1, 99) / pick([10, 100]); return { q: `${arcNum(t)} × ${p}`, a: arcNum(t * p) }; }
    const n = arcRi(2, 999);
    return { q: `${n} ÷ ${p}`, a: arcNum(n / p) };
  },
  M07: () => { // HCF and LCM
    if (Math.random() < 0.5) {
      const h = arcRi(2, 9);
      let m = 2, n = 3;
      for (let i = 0; i < 30; i++) { const x = arcRi(1, 6), y = arcRi(1, 6); if (x !== y && arcGcd(x, y) === 1) { m = x; n = y; break; } }
      return { q: `HCF of ${h * m} and ${h * n}`, a: arcNum(h) };
    }
    let a = 4, b = 6;
    for (let i = 0; i < 30; i++) { const x = arcRi(2, 12), y = arcRi(2, 12); if (x !== y && x % y && y % x && arcLcm(x, y) <= 72) { a = x; b = y; break; } }
    return { q: `LCM of ${a} and ${b}`, a: arcNum(arcLcm(a, b)) };
  },
  M09: () => { // fractions, decimals and percentages
    const fr = [[1, 2], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5], [1, 10], [3, 10], [7, 10], [9, 10], [1, 20], [3, 20], [1, 25], [1, 50]];
    const f = arcRi(0, 3);
    if (f === 0) { const [n, d] = pick(fr), v = arcNum((100 * n) / d); return { q: `${n}/${d} as a %`, a: v, m: `${n}/${d} = ${v}%` }; }
    if (f === 1) { const p = arcRi(1, 99), d = arcNum(p / 100); return { q: `${d} as a %`, a: arcNum(p), m: `${d} = ${p}%` }; }
    if (f === 2) { const p = arcRi(1, 99), d = arcNum(p / 100); return { q: `${p}% as a decimal`, a: d, m: `${p}% = ${d}` }; }
    const [n, d] = pick(fr), v = arcNum(n / d);
    return { q: `${n}/${d} as a decimal`, a: v, m: `${n}/${d} = ${v}` };
  },
  M12: () => { // a fraction of an amount
    let n = 3, d = 4;
    for (let i = 0; i < 30; i++) { const y = arcRi(2, 10), x = arcRi(1, y - 1); if (arcGcd(x, y) === 1) { n = x; d = y; break; } }
    const k = arcRi(2, 12);
    return { q: `${n}/${d} of ${d * k}`, a: arcNum(n * k) };
  },
  M14: () => { // adding and subtracting decimals
    const dp = () => { let v; do { v = arcRi(11, 99); } while (v % 10 === 0); return v; };
    const a = dp(), b = dp();
    if (Math.random() < 0.5) return { q: `${arcNum(a / 10)} + ${arcNum(b / 10)}`, a: arcNum((a + b) / 10) };
    const [x, y] = a >= b ? [a, b] : [b, a];
    return { q: `${arcNum(x / 10)} ${ARC_MINUS} ${arcNum(y / 10)}`, a: arcNum((x - y) / 10) };
  },
  M15: () => { // multiplying and dividing decimals by whole numbers
    const k = arcRi(2, 9);
    let a; do { a = arcRi(2, 99); } while (a % 10 === 0);
    if (Math.random() < 0.5) return { q: `${arcNum(a / 10)} × ${k}`, a: arcNum((a * k) / 10) };
    let q; do { q = arcRi(2, 40); } while (q % 10 === 0);
    return { q: `${arcNum((q * k) / 10)} ÷ ${k}`, a: arcNum(q / 10) };
  },
  M17: () => { // percentages of amounts
    const p = pick([10, 20, 25, 50, 5, 75, 30, 40, 15, 1]), unit = 100 / arcGcd(p, 100);
    const amt = unit * arcRi(1, Math.max(1, Math.floor(240 / unit)));
    return { q: `${p}% of ${amt}`, a: arcNum((p * amt) / 100) };
  },
  M23: () => { // solving equations
    const x = arcRi(2, 12), f = arcRi(0, 3);
    let q;
    if (f === 0) { const b = arcRi(2, 20); q = `x + ${b} = ${x + b}`; }
    else if (f === 1) { const b = arcRi(1, x - 1); q = `x ${ARC_MINUS} ${b} = ${x - b}`; }
    else if (f === 2) { const a = arcRi(2, 9); q = `${a}x = ${a * x}`; }
    else { const a = arcRi(2, 6), b = arcRi(1, 15); q = `${a}x + ${b} = ${a * x + b}`; }
    return { q, a: arcNum(x), m: `${q}, so x = ${x}` };
  },
  M25: () => { // angles on a line, around a point and in a quadrilateral
    const f = arcRi(0, 2);
    if (f === 0) { const a = arcRi(3, 33) * 5; return { q: `Straight line\n${a}° and ?`, a: arcNum(180 - a), m: `${a}° + ${180 - a}° = 180°` }; }
    if (f === 1) {
      const a = arcRi(6, 18) * 10, b = arcRi(4, 26 - a / 10) * 10, c = 360 - a - b;
      return { q: `Around a point\n${a}°, ${b}°, ?`, a: arcNum(c), m: `${a}° + ${b}° + ${c}° = 360°` };
    }
    const a = arcRi(60, 120), b = arcRi(60, 120), c = arcRi(60, 110), d = 360 - a - b - c;
    return { q: `Quadrilateral\n${a}°, ${b}°, ${c}°, ?`, a: arcNum(d), m: `${a}° + ${b}° + ${c}° + ${d}° = 360°` };
  },
  M29: () => { // the next term of a sequence
    const d = pick([2, 3, 4, 5, 6, 7, 8, 9, 11, 12, -2, -3, -4, -5, -6]);
    const s = d > 0 ? arcRi(1, 30) : arcRi(-d * 5 + 2, 80);
    const t = [0, 1, 2, 3].map((i) => s + i * d), nx = s + 4 * d;
    return { q: `${t.join(', ')}, ?`, a: arcNum(nx), m: `${t.join(', ')}, ${nx}` };
  },
  M31: () => { // function machines
    const x = arcRi(2, 12), m = arcRi(2, 6), c = arcRi(1, 15), add = x * m - c < 1 || Math.random() < 0.6;
    const out = add ? x * m + c : x * m - c, op = add ? `+${c}` : `${ARC_MINUS}${c}`;
    return { q: `${x} → ×${m} → ${op} → ?`, a: arcNum(out), m: `${x} → ×${m} → ${op} → ${out}` };
  },
  M35: () => { // areas of rectangles and triangles
    if (Math.random() < 0.5) { const a = arcRi(3, 15), b = arcRi(2, 12); return { q: `Rectangle area\n${a} by ${b}`, a: arcNum(a * b), m: `${a} × ${b} = ${a * b}` }; }
    const b = arcRi(2, 12) * 2, h = arcRi(2, 12);
    return { q: `Triangle area\nbase ${b}, height ${h}`, a: arcNum((b * h) / 2), m: `½ × ${b} × ${h} = ${(b * h) / 2}` };
  },
  M37: () => { // volume of cuboids
    const a = arcRi(2, 10), b = arcRi(2, 6), c = arcRi(2, 5);
    return { q: `Cuboid volume\n${a} × ${b} × ${c}`, a: arcNum(a * b * c), m: `${a} × ${b} × ${c} = ${a * b * c}` };
  },
  M40: () => { // sharing in a ratio
    let p = 2, q = 3;
    for (let i = 0; i < 30; i++) { const x = arcRi(1, 5), y = arcRi(1, 5); if (x !== y && arcGcd(x, y) === 1) { p = x; q = y; break; } }
    const k = arcRi(2, 10), tot = (p + q) * k, big = Math.random() < 0.5;
    return { q: `Share ${tot} in ${p}:${q}\n${big ? 'bigger' : 'smaller'} share?`, a: arcNum((big ? Math.max(p, q) : Math.min(p, q)) * k), m: `${tot} in ${p}:${q} is ${p * k} and ${q * k}` };
  },
};
// a question ready for a comet: answer text checked, label lines, and what shows if it gets through
function arcFill(q) {
  if (!q || !/^-?\d+(\.\d+)?$/.test(String(q.a))) return null;
  q.a = String(q.a);
  q.lines = String(q.q).split('\n');
  if (!q.m) { const flat = q.lines.join(' '), shown = arcShow(q.a); q.m = flat.includes('?') ? flat.replace('?', shown) : `${flat} = ${shown}`; }
  return q;
}
function arcMixQ(g) {
  const r = g.rank, wNew = r === 0 ? 0.8 : 0.45, wLow = r > 0 ? 0.35 : 0, wLes = g.topics.length ? 0.2 : 0;
  let x = Math.random() * (wNew + wLow + wLes);
  if ((x -= wNew) < 0) return arcTierQ(r);
  if ((x -= wLow) < 0) return arcTierQ(arcRi(0, r - 1));
  return ARC_TOPICS[pick(g.topics)]();
}
// another comet on screen whose answer starts the same way would stop the laser firing by itself, so avoid that
function arcClash(g, q, again) {
  if (!again && g.recent.includes(q.q)) return true;
  return g.rocks.some((r) => !r.gone && !r.dying && (r.a.startsWith(q.a) || q.a.startsWith(r.a)));
}
function arcPickQ(g, tier) {
  // one that got through comes back a few comets later
  if (tier == null && g.again.length && g.again[0].due <= g.spawned && Math.random() < 0.6 && !arcClash(g, g.again[0], true)) return g.again.shift();
  let q = null;
  for (let i = 0; i < 8; i++) {
    let c = null;
    try { c = arcFill(tier == null ? arcMixQ(g) : arcTierQ(tier)); } catch (e) { c = null; }
    if (!c) continue;
    q = c;
    if (!arcClash(g, q)) break;
  }
  if (!q) q = arcFill(arcTierQ(0));
  g.recent.push(q.q);
  if (g.recent.length > 12) g.recent.shift();
  return q;
}

/* ---------------- sound: a small synth, made on the Launch click ---------------- */
let arcAC = null, arcNoiseBuf = null;
function arcAudioOn() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!arcAC) arcAC = new AC();
    if (arcAC.state === 'suspended') arcAC.resume().catch(() => {});
  } catch (e) { arcAC = null; }
}
function arcNoise(ac) {
  if (arcNoiseBuf && arcNoiseBuf.sampleRate === ac.sampleRate) return arcNoiseBuf;
  const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return (arcNoiseBuf = b);
}
function arcSfx(name) {
  const g = ARC;
  if (!g || !arcAC || g.paused || arcAC.state !== 'running' || arcSt().mute) return;
  try {
    const ac = arcAC, t = ac.currentTime + 0.01;
    if (!g.mix) { g.mix = ac.createGain(); g.mix.gain.value = 0.55; g.mix.connect(ac.destination); }
    const out = g.mix;
    const tone = (type, f0, f1, dur, vol, at = 0) => {
      const o = ac.createOscillator(), v = ac.createGain(), s = t + at;
      o.type = type; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), s + dur);
      v.gain.setValueAtTime(0.0001, s); v.gain.exponentialRampToValueAtTime(vol, s + 0.012); v.gain.exponentialRampToValueAtTime(0.0001, s + dur);
      o.connect(v); v.connect(out); o.start(s); o.stop(s + dur + 0.05);
    };
    const hiss = (dur, vol, f0, f1, at = 0) => {
      const n = ac.createBufferSource(), fl = ac.createBiquadFilter(), v = ac.createGain(), s = t + at;
      n.buffer = arcNoise(ac); fl.type = 'lowpass';
      fl.frequency.setValueAtTime(f0, s); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), s + dur);
      v.gain.setValueAtTime(vol, s); v.gain.exponentialRampToValueAtTime(0.0001, s + dur);
      n.connect(fl); fl.connect(v); v.connect(out); n.start(s); n.stop(s + dur + 0.05);
    };
    const notes = (fs, type, step, dur, vol) => fs.forEach((f, i) => tone(type, f, f, dur, vol, i * step));
    switch (name) {
      case 'laser':
        if (g.laser === 'twin') { tone('sawtooth', 1500, 260, 0.12, 0.05); tone('sawtooth', 1320, 230, 0.12, 0.05, 0.02); }
        else if (g.laser === 'plasma') { tone('sine', 560, 80, 0.22, 0.2); tone('square', 1900, 500, 0.07, 0.03); }
        else if (g.laser === 'rainbow') { tone('triangle', 800, 2000, 0.07, 0.09); tone('triangle', 2000, 500, 0.12, 0.07, 0.06); }
        else tone('square', 1400, 220, 0.13, 0.06);
        break;
      case 'boom': hiss(0.45, 0.35, 2600, 120); tone('sine', 150, 45, 0.3, 0.22); break;
      case 'big': hiss(1.3, 0.5, 3200, 60); tone('sine', 95, 30, 1.1, 0.4); hiss(0.8, 0.25, 1600, 80, 0.25); break;
      case 'thud': tone('sine', 120, 38, 0.38, 0.45); hiss(0.25, 0.22, 700, 80); break;
      case 'wave': notes([523.25, 659.25, 783.99, 1046.5], 'triangle', 0.09, 0.16, 0.09); break;
      case 'gold': notes([1046.5, 1318.5, 1568, 2093], 'sine', 0.06, 0.14, 0.07); break;
      case 'ice': notes([1760, 2349.3, 1975.5, 2637], 'triangle', 0.07, 0.3, 0.05); break;
      case 'wrong': tone('square', 180, 120, 0.1, 0.035); break;
      case 'over': tone('sawtooth', 640, 60, 1.4, 0.12); tone('square', 320, 40, 1.4, 0.05, 0.05); hiss(1.2, 0.3, 2000, 60); break;
      case 'siren': {
        const o = ac.createOscillator(), fl = ac.createBiquadFilter(), v = ac.createGain();
        o.type = 'sawtooth'; fl.type = 'lowpass'; fl.frequency.value = 1600;
        o.frequency.setValueAtTime(520, t);
        for (let i = 1; i <= 6; i++) o.frequency.linearRampToValueAtTime(i % 2 ? 820 : 520, t + i * 0.32);
        v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.07, t + 0.05);
        v.gain.setValueAtTime(0.07, t + 1.8); v.gain.exponentialRampToValueAtTime(0.0001, t + 2);
        o.connect(fl); fl.connect(v); v.connect(out); o.start(t); o.stop(t + 2.05);
        break;
      }
    }
  } catch (e) { /* sound is a bonus, never a reason to stop the game */ }
}

/* ---------------- starting, pausing and stopping ---------------- */
function startArcade() {
  if (ARC && ARC.state === 'play') { if (currentPage() !== 'arcade') location.hash = '#/arcade'; return; } // a double tap on Launch
  if (ARC) stopArcade(); // the game-over screen of the last game
  arcAudioOn();
  const a = arcSt(), lvl = arcLevel(), rank = arcRank();
  const g = {
    id: 'arc-' + uid(), state: 'play', paused: false, t: 0,
    lvl, rank, bossTier: Math.min(3, rank + 1), topics: Object.keys(ARC_TOPICS).filter((id) => isLearnt(id)),
    ship: arcOwned('ship', a.ship, lvl), laser: arcOwned('laser', a.laser, lvl),
    trail: lvl >= 18 ? 'rainbow' : lvl >= 4 ? 'comet' : 'none',
    maxShields: 3 + (lvl >= 7 ? 1 : 0) + (lvl >= 14 ? 1 : 0), bombReady: lvl >= 11,
    wave: 1, speed: 1, toSpawn: 0, spawnT: 0, gap: 5, fall: 18, bossIn: 0, between: 2.4, waveLost: 0, spawned: 0,
    score: 0, hits: 0, wrong: 0, lost: 0, streak: 0, lastMult: 1, missed: [], again: [], recent: [],
    rocks: [], shots: [], parts: [], pops: [], ripples: [],
    slowT: 0, shake: 0, flash: null, banner: null, ang: 0, aim: 0, aimHold: 0, bob: 0, starT: 0, trailAcc: 0,
    timers: [], raf: 0, last: 0, calm: !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches),
    stars: arcStars(),
  };
  g.shields = g.maxShields;
  arcBanner(g, 'Wave 1', 'Type the answer to fire', 2.4);
  ARC = g;
  arcListen(g, true);
  if (currentPage() === 'arcade') { window.scrollTo(0, 0); renderArcade(); } else location.hash = '#/arcade';
}
function arcListen(g, on) {
  if (on) g.on = {
    key: guard(arcKey),
    vis: () => { if (document.hidden) arcPause('hidden'); },
    blur: () => arcPause('blur'),
    size: () => {
      if (g.sizeRaf) cancelAnimationFrame(g.sizeRaf);
      g.sizeRaf = requestAnimationFrame(() => { g.sizeRaf = 0; if (ARC === g && g.cv && g.cv.isConnected) { arcSize(g); arcDraw(g); } });
    },
    // the tab closing mid-game still keeps the game's XP
    hide: () => { if (ARC === g && g.state === 'play' && g.hits > 0) arcFinish(g); },
  };
  if (!g.on) return;
  const f = on ? 'addEventListener' : 'removeEventListener';
  document[f]('keydown', g.on.key, true);
  document[f]('visibilitychange', g.on.vis);
  window[f]('blur', g.on.blur);
  window[f]('resize', g.on.size);
  window[f]('pagehide', g.on.hide);
}
function stopArcade() {
  const g = ARC;
  if (!g) return;
  if (S && g.state === 'play' && g.hits > 0) arcFinish(g); // left mid-game: it still counts, quietly
  g.state = 'gone';
  if (g.raf) cancelAnimationFrame(g.raf);
  if (g.sizeRaf) cancelAnimationFrame(g.sizeRaf);
  g.raf = 0;
  g.timers.forEach(clearTimeout);
  arcListen(g, false);
  if (g.mix) { try { g.mix.disconnect(); } catch (e) { /* already gone */ } g.mix = null; }
  if (arcAC && arcAC.state === 'running') arcAC.suspend().catch(() => {});
  document.body.classList.remove('arc-on');
  ARC = null;
}
function arcPause(why) {
  const g = ARC;
  if (!g || g.state !== 'play' || g.paused) return;
  g.paused = why || 'button';
  if (g.raf) { cancelAnimationFrame(g.raf); g.raf = 0; }
  if (g.el && g.el.pause) g.el.pause.hidden = false;
  if (arcAC && arcAC.state === 'running') arcAC.suspend().catch(() => {});
  if (g.cv && g.cv.isConnected) arcDraw(g); // a still picture behind the pause screen
}
function arcResume() {
  const g = ARC;
  if (!g || !g.paused || g.state !== 'play') return;
  g.paused = false;
  if (g.el && g.el.pause) g.el.pause.hidden = true;
  arcAudioOn();
  arcRun(g);
  arcFocus(g);
}
function arcQuit(el) {
  const g = ARC;
  if (!g || g.state !== 'play') { location.hash = '#/games'; return; }
  if (!armed(el, 'Tap again to stop')) { arcPause('stop'); return; }
  if (g.hits > 0) arcGameOver(g, 'stopped');
  else location.hash = '#/games';
}
function arcBomb() {
  const g = ARC;
  if (!g || g.state !== 'play' || g.paused || !g.bombReady) return;
  g.bombReady = false;
  for (const rk of g.rocks) {
    if (rk.dying || rk.gone) continue;
    const x = rk.x * g.w, y = arcRockY(g, rk);
    if (rk.kind === 'boss') { rk.p = Math.max(0, rk.p - 0.35); arcBoom(g, x, y, 'chip', { r: 40 }); continue; } // the giant comet is only knocked back
    rk.gone = true;
    arcBoom(g, x, y, rk.kind, rk);
  }
  g.shake = Math.max(g.shake, 16);
  g.flash = { t: 0.5, max: 0.5, c: [255, 255, 255] };
  arcBanner(g, 'Star bomb!', '', 1.4);
  arcSfx('big');
  if (g.inp) g.inp.value = '';
}
// the game ends: by losing the last shield, or her Stop
function arcGameOver(g, why) {
  if (g.state !== 'play') return;
  g.state = 'over'; g.overT = 0; g.why = why;
  if (g.paused) { g.paused = false; if (g.el && g.el.pause) g.el.pause.hidden = true; }
  if (g.inp) { g.inp.value = ''; g.inp.disabled = true; }
  arcFinish(g);
  if (why === 'stopped') { arcShowOver(g); return; }
  for (const rk of g.rocks) if (!rk.gone && !rk.dying) { rk.gone = true; arcBoom(g, rk.x * g.w, arcRockY(g, rk), rk.kind, rk); }
  arcBoom(g, g.w / 2, g.shipY, 'boss', { r: 44 });
  g.shipGone = true; g.shake = 20;
  arcBanner(g, 'Shields down', '', 2);
  arcSfx('over'); // the frame loop runs on for the explosion, then arcShowOver() takes over
}
function arcShowOver(g) {
  g.overShown = true;
  if (g.raf) { cancelAnimationFrame(g.raf); g.raf = 0; }
  if (ARC !== g) return;
  if (currentPage() === 'arcade') { renderArcade(); window.scrollTo(0, 0); }
  if (g.newBest || g.goal) confetti();
}
// records the game: XP (2 a hit, 40 a game, 80 a day), her best, the question level and the daily goal. Run again
// for the same game (the tab closed, then came back), it updates the same log entry.
function arcFinish(g) {
  const t = today(), a = arcSt();
  const others = (S.log || []).filter((x) => x.kind === 'arcade' && x.date === t && x.id !== g.id).reduce((s, x) => s + (x.xp || 0), 0);
  const raw = 2 * g.hits, left = Math.max(0, 80 - others);
  g.xp = Math.min(raw, 40, left);
  g.capped = raw > g.xp ? (left < Math.min(raw, 40) ? 'day' : 'game') : '';
  if (!g.recorded) g.prevBest = arcadeBest(S, g.id);
  g.newBest = g.score > 0 && (!g.prevBest || g.score > g.prevBest.score);
  if (!g.promoted && g.rank < 3 && g.wave >= 4 && arcAcc(g) >= 0.85) { g.promoted = true; g.rankUp = g.rank + 1; a.rank = Math.max(a.rank || 0, g.rankUp); }
  if (g.newBest) a.best = { score: g.score, wave: g.wave, t: Date.now() };
  if (!g.recorded) a.games = (a.games || 0) + 1;
  const rec = { id: g.id, t: Date.now(), date: t, kind: 'arcade', xp: g.xp, score: g.score, wave: g.wave, hits: g.hits, wrong: g.wrong,
    secs: Math.round(g.t), missed: g.missed.slice(0, 12), best: g.newBest || undefined };
  const i = S.log.findIndex((x) => x.id === g.id);
  if (i >= 0) S.log[i] = rec; else S.log.push(rec);
  if (xpOn(t) >= GOAL && !logRec('goal-' + t)) { S.log.push({ id: 'goal-' + t, t: Date.now(), date: t, kind: 'goal', xp: XP.goal }); g.goal = true; }
  g.recorded = true;
  save();
}

/* ---------------- typing answers ---------------- */
function arcClean(v) { return String(v || '').replace(/−/g, '-').replace(/[^0-9.\-]/g, '').replace(/^(-?)\./, '$10.'); }
// comets she can see (one still above the top could not be read yet)
const arcTargets = (g) => g.rocks.filter((r) => !r.dying && !r.gone && arcRockY(g, r) + r.r > 4);
const arcLowest = (g, list) => list.reduce((b, r) => (arcRockY(g, r) + r.r > arcRockY(g, b) + b.r ? r : b));
// fires by itself once the box holds a comet's whole answer and no other comet's answer is longer and starts the same
function arcTyped(g) {
  if (ARC !== g || g.state !== 'play' || g.paused || g.bad || !g.inp) return;
  const inp = g.inp, v = arcClean(inp.value);
  if (v !== inp.value) inp.value = v;
  if (!v) return;
  const tg = arcTargets(g);
  if (!tg.length) { inp.value = ''; return; } // nothing to aim at yet: no harm done
  if (!tg.some((r) => r.a.startsWith(v))) { arcWrong(g); return; }
  const exact = tg.filter((r) => r.a === v);
  if (exact.length && !tg.some((r) => r.a.length > v.length && r.a.startsWith(v))) arcShoot(g, arcLowest(g, exact));
}
function arcEnter(g) {
  if (g.state !== 'play' || g.paused || g.bad || !g.inp) return;
  const v = arcClean(g.inp.value);
  if (!v) return;
  const tg = arcTargets(g), exact = tg.filter((r) => r.a === v);
  if (exact.length) arcShoot(g, arcLowest(g, exact));
  else if (tg.length) arcWrong(g);
  else g.inp.value = '';
}
function arcWrong(g) {
  g.wrong++; g.streak = 0; g.lastMult = 1;
  g.flash = { t: 0.22, max: 0.22, c: [255, 80, 80] };
  arcSfx('wrong');
  g.bad = true;
  if (g.inp) g.inp.classList.add('bad');
  g.timers.push(setTimeout(() => {
    if (ARC !== g) return;
    g.bad = false;
    if (g.inp) { g.inp.classList.remove('bad'); g.inp.value = ''; }
  }, 260));
}
// a comet left (shot or through the shields): what she was typing may have been for it
function arcRecheck(g) {
  if (!g.inp || !g.inp.value || g.bad) return;
  const v = arcClean(g.inp.value);
  if (!arcTargets(g).some((r) => r.a.startsWith(v))) g.inp.value = '';
}
function arcKey(ev) {
  const g = ARC;
  if (!g || g.state !== 'play' || !g.inp || !g.inp.isConnected || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const k = ev.key, tg = ev.target;
  if (g.paused) {
    if (['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'CapsLock', 'Fn', 'Dead', 'Unidentified'].includes(k)) return;
    if ((k === 'Enter' || k === ' ') && tg && /^(BUTTON|A)$/.test(tg.tagName)) return; // the button she is on does its own job
    ev.preventDefault(); ev.stopPropagation();
    arcResume();
    return;
  }
  if (k === 'Escape' || k === 'p' || k === 'P') { ev.preventDefault(); ev.stopPropagation(); arcPause('key'); return; }
  if (k === ' ' || k === 'Spacebar') { ev.preventDefault(); arcBomb(); return; }
  if (k === 'Enter') { if (tg === g.inp) { ev.preventDefault(); ev.stopPropagation(); arcEnter(g); } return; }
  if (tg !== g.inp && /^[0-9.\-−]$/.test(k)) arcFocus(g); // the key then lands in the answer box
}
function arcFocus(g) {
  if (!g || !g.inp || g.inp.disabled || !g.inp.isConnected) return;
  try { g.inp.focus({ preventScroll: true }); } catch (e) { g.inp.focus(); }
}

/* ---------------- the game: comets, shots and scoring ---------------- */
const arcBanner = (g, title, sub, dur) => { g.banner = { title, sub, t: 0, dur: dur || 2.2 }; };
const arcPop = (g, x, y, txt, c, px, life) => { g.pops.push({ x, y, txt, c: c || '#fff', px: px || 18, t: 0, life: life || 0.9, rise: 36 }); };
const arcDomeY = (g, x) => { const u = (x - g.dcx) / g.drx; return g.dcy - g.dry * Math.sqrt(Math.max(0, 1 - u * u)); };
// a comet's height: p runs from 0 (just above the top) to 1 (touching the shield), so a resize keeps it in place
function arcRockY(g, rk) { const y0 = -rk.r, end = arcDomeY(g, rk.x * g.w) - rk.r * 0.8; return y0 + (end - y0) * rk.p; }
function arcShipPt(g, p) {
  const sc = g.shipSc, ca = Math.cos(g.ang), sa = Math.sin(g.ang);
  return [g.w / 2 + (p[0] * ca - p[1] * sa) * sc, g.shipY + g.bob + (p[0] * sa + p[1] * ca) * sc];
}
function arcSetQ(rk, q) { rk.q = q.q; rk.a = q.a; rk.k = q.k || ''; rk.m = q.m; rk.lines = q.lines; }
function arcMakeRock(g, kind, q, parts) {
  const boss = kind === 'boss', px = boss ? g.fontPx + 4 : g.fontPx, c = g.ctx;
  c.font = `800 ${px}px ${ARC_FONT}`;
  let tw = 0, nl = 1;
  for (const p of parts || [q]) { nl = Math.max(nl, p.lines.length); for (const l of p.lines) tw = Math.max(tw, c.measureText(l).width); }
  const th = nl * px * 1.12;
  const r = Math.max(boss ? 76 : 30, tw / 2 + (boss ? 26 : 14), th / 2 + (boss ? 30 : 14)); // wide labels make wide comets
  // the spot furthest from the comets still near the top
  const m = Math.min(0.5, (r + 6) / g.w);
  let x = 0.5, far = -Infinity;
  for (let i = 0; i < 7; i++) {
    const cx = m + Math.random() * (1 - 2 * m);
    const d = g.rocks.filter((o) => !o.gone && o.p < 0.35).reduce((mn, o) => Math.min(mn, Math.abs(o.x - cx) * g.w - o.r - r), 1e9);
    if (d > far) { far = d; x = cx; }
  }
  const n = arcRi(10, 13), shape = [];
  for (let i = 0; i < n; i++) shape.push([(i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.3, 0.86 + Math.random() * 0.2]);
  const craters = Array.from({ length: arcRi(2, boss ? 6 : 4) }, () => ({ a: Math.random() * 6.283, d: 0.2 + Math.random() * 0.45, s: 0.11 + Math.random() * 0.1 }));
  const rk = { kind, x, p: 0, r, px, born: g.t, fall: boss ? 30 : g.fall, rot: Math.random() * 6.283, vr: (Math.random() - 0.5) * (boss ? 0.25 : 0.9),
    shape, craters, tone: ARC_TONES[arcRi(0, ARC_TONES.length - 1)], parts: parts || null, part: 0, hitFlash: 0 };
  arcSetQ(rk, q);
  rk.sp = arcSprite(g, rk);
  return rk;
}
// each comet is painted once onto its own little canvas, then turned as it falls
function arcSprite(g, rk) {
  const R = rk.r, size = Math.ceil(R * 2.5), d = g.dpr;
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.ceil(size * d);
  const c = cv.getContext('2d');
  c.scale(d, d); c.translate(size / 2, size / 2);
  const pal = ARC_SPECIAL[rk.kind] || rk.tone;
  c.beginPath();
  rk.shape.forEach(([a, f], i) => { const x = Math.cos(a) * R * f, y = Math.sin(a) * R * f; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
  c.closePath();
  const gr = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.15);
  gr.addColorStop(0, pal[0]); gr.addColorStop(0.55, pal[1]); gr.addColorStop(1, pal[2]);
  c.fillStyle = gr; c.fill();
  c.lineWidth = 2; c.strokeStyle = 'rgba(0,0,0,.35)'; c.stroke();
  c.save(); c.clip();
  for (const k of rk.craters) {
    const x = Math.cos(k.a) * R * k.d, y = Math.sin(k.a) * R * k.d, s = R * k.s;
    c.beginPath(); c.arc(x, y, s, 0, 6.283); c.fillStyle = 'rgba(0,0,0,.3)'; c.fill();
    c.beginPath(); c.arc(x + s * 0.2, y + s * 0.2, s * 0.72, 0, 6.283); c.fillStyle = 'rgba(255,255,255,.07)'; c.fill();
    c.beginPath(); c.arc(x, y, s, 0.1, 1.5); c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 1.2; c.stroke();
  }
  if (rk.kind === 'boss') { // glowing cracks
    c.strokeStyle = 'rgba(255,150,70,.9)'; c.lineWidth = 2.4; c.shadowColor = 'rgba(255,120,40,.9)'; c.shadowBlur = 8;
    for (let i = 0; i < 6; i++) {
      let a = Math.random() * 6.283, x = Math.cos(a) * R * 0.15, y = Math.sin(a) * R * 0.15;
      c.beginPath(); c.moveTo(x, y);
      for (let j = 0; j < 4; j++) { a += (Math.random() - 0.5) * 0.9; const st = R * (0.16 + Math.random() * 0.12); x += Math.cos(a) * st; y += Math.sin(a) * st; c.lineTo(x, y); }
      c.stroke();
    }
  }
  c.restore();
  return { cv, s: size };
}
function arcSpawn(g, force) {
  g.spawned++;
  let kind = force || 'rock';
  if (!force && g.spawned > 3) { if (Math.random() < 1 / 15) kind = 'gold'; else if (g.slowT <= 0 && Math.random() < 1 / 20) kind = 'ice'; }
  let q, parts = null;
  if (kind === 'boss') { parts = [0, 1, 2].map(() => arcPickQ(g, g.bossTier)); q = parts[0]; } else q = arcPickQ(g);
  const rk = arcMakeRock(g, kind, q, parts);
  g.rocks.push(rk);
  const x = rk.x * g.w;
  if (kind === 'boss') { arcSfx('siren'); arcBanner(g, 'Giant comet!', 'Three answers to smash it', 2.2); }
  // the first gold and ice comet of a game say what they do, in a line that travels under the comet
  const tip = (txt, c) => { arcPop(g, x, 0, txt, c, 16, 3.2); Object.assign(g.pops[g.pops.length - 1], { rk, rise: 0 }); };
  if (kind === 'gold' && !g.seenGold) { g.seenGold = true; tip('Gold comet: a shield back!', '#ffe28a'); }
  if (kind === 'ice' && !g.seenIce) { g.seenIce = true; tip('Ice comet: slows them all!', '#bfeaff'); }
}
function arcWave(g) {
  const boss = g.wave % 5 === 0, n = Math.min(24, 6 + 2 * g.wave);
  g.fall = Math.max(7, 18 - 1.1 * (g.speed - 1));
  g.gap = Math.max(1.6, 5 - 0.35 * (g.speed - 1)) * (boss ? 1.6 : 1);
  g.toSpawn = boss ? Math.ceil(n / 2) : n;
  g.spawnT = boss ? 3.5 : 0.5;
  g.bossIn = boss ? 0.8 : 0;
  g.waveLost = 0;
}
function arcWaveDone(g) {
  const clean = g.waveLost === 0, bonus = clean ? 50 * g.wave : 0;
  if (clean) { g.score += bonus; arcPop(g, g.w / 2, g.h * 0.55, `Clean sweep +${arcFmt(bonus)}`, '#ffd166', 22, 2); }
  if (g.waveLost < 2) g.speed++; // two shields lost in a wave: the next one stays at the same speed
  g.wave++;
  const boss = g.wave % 5 === 0;
  g.between = boss ? 3.2 : 2.6;
  arcBanner(g, `Wave ${g.wave}`, boss ? 'A giant comet is coming!' : g.waveLost >= 2 ? "Same speed again. You've got this." : 'Faster now', g.between);
  arcSfx('wave');
}
function arcPlay(g, dt, slow) {
  if (g.between > 0) {
    g.between -= dt;
    if (g.between <= 0) arcWave(g);
  } else {
    if (g.bossIn > 0) { g.bossIn -= dt; if (g.bossIn <= 0) arcSpawn(g, 'boss'); }
    const live = g.rocks.filter((r) => !r.gone && !r.dying).length;
    if (g.toSpawn > 0) {
      g.spawnT -= dt * slow; // slow motion holds back new comets too
      if (!live && g.bossIn <= 0) g.spawnT = Math.min(g.spawnT, 0.35); // nothing to shoot: bring the next one now
      if (g.spawnT <= 0 && live < 7) { arcSpawn(g); g.toSpawn--; g.spawnT = g.gap; }
    } else if (g.bossIn <= 0 && !g.rocks.some((r) => !r.gone)) arcWaveDone(g);
  }
  for (const rk of g.rocks) {
    if (rk.gone) continue;
    rk.rot += rk.vr * dt * slow;
    if (rk.dying || g.state !== 'play') continue;
    rk.p += (dt * slow) / rk.fall;
    if (rk.p >= 1) arcLost(g, rk);
  }
}
function arcShoot(g, rk) {
  const x = rk.x * g.w, y = arcRockY(g, rk);
  g.aim = Math.max(-1.2, Math.min(1.2, Math.atan2(x - g.w / 2, g.shipY - y)));
  g.aimHold = 0.45;
  g.ang += (g.aim - g.ang) * 0.6;
  const travel = g.laser === 'plasma' ? 0.13 : 0.05;
  g.shots.push({ rk, kind: g.laser, t: 0, hitAt: travel, life: travel + 0.16, done: false });
  arcSfx('laser');
  g.hits++; g.streak++;
  const mult = arcMult(g.streak);
  if (rk.k) { const rec = factRec(rk.k); rec.n++; rec.r++; rec.row = (rec.row || 0) + 1; rec.t = Date.now(); rec.ms = Math.round((g.t - rk.born) * 1000); }
  let pts;
  if (rk.kind === 'boss') {
    pts = 100;
    if (rk.part < rk.parts.length - 1) { rk.part++; arcSetQ(rk, rk.parts[rk.part]); rk.born = g.t; rk.hitFlash = 0.3; } else rk.dying = true;
  } else {
    pts = 10 * mult + (g.t - rk.born <= 4 ? 5 : 0);
    rk.dying = true;
  }
  g.score += pts;
  arcPop(g, x, y - rk.r * 0.5, `+${pts}`);
  if (rk.kind === 'gold') {
    if (g.shields < g.maxShields) { g.shields++; arcPop(g, x, y + 14, 'Shield back!', '#ffe28a', 20, 1.4); }
    else { g.score += 200; arcPop(g, x, y + 14, '+200', '#ffe28a', 24, 1.4); }
    arcSfx('gold');
  }
  if (rk.kind === 'ice') { g.slowT = 6; arcPop(g, x, y + 14, 'Slow motion!', '#bfeaff', 20, 1.4); arcSfx('ice'); }
  if (mult > g.lastMult) arcPop(g, g.w / 2, g.h * 0.5, `Combo ×${mult}!`, '#ffd166', 28, 1.2);
  g.lastMult = mult;
  if (g.inp) g.inp.value = '';
  save(false);
}
function arcImpact(g, s) {
  const rk = s.rk, x = rk.x * g.w, y = arcRockY(g, rk);
  if (rk.kind === 'boss' && !rk.dying) { // one answer of the giant comet: a chunk flies off
    const a = Math.random() * 6.283;
    arcBoom(g, x + Math.cos(a) * rk.r * 0.5, y + Math.sin(a) * rk.r * 0.5, 'chip', { r: 26 });
    g.shake = Math.max(g.shake, 6);
    arcSfx('boom');
    return;
  }
  rk.gone = true;
  if (rk.kind === 'boss') {
    for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283; arcBoom(g, x + Math.cos(a) * rk.r * 0.4, y + Math.sin(a) * rk.r * 0.4, 'boss', rk); }
    g.shake = Math.max(g.shake, 18);
    g.flash = { t: 0.4, max: 0.4, c: [255, 200, 140] };
    arcBanner(g, 'Giant comet smashed!', '', 1.8);
    arcSfx('big');
  } else { arcBoom(g, x, y, rk.kind, rk); arcSfx('boom'); }
  arcRecheck(g);
}
// a comet reached the shields
function arcLost(g, rk) {
  rk.gone = true;
  const x = rk.x * g.w, y = arcDomeY(g, x);
  g.lost++; g.waveLost++; g.streak = 0; g.lastMult = 1;
  g.shields = Math.max(0, g.shields - 1);
  arcBoom(g, x, y, 'shield', rk);
  g.ripples.push({ x, t: 0 });
  g.shake = Math.max(g.shake, 11);
  g.flash = { t: 0.35, max: 0.35, c: [255, 90, 70] };
  arcSfx('thud');
  arcPop(g, x, y - 40, rk.m, '#ffc2b8', g.fontPx + 2, 2.4);
  if (!g.missed.includes(rk.m) && g.missed.length < 12) g.missed.push(rk.m);
  if (rk.kind !== 'boss') g.again.push({ q: rk.q, a: rk.a, k: rk.k, m: rk.m, lines: rk.lines, due: g.spawned + 3 });
  if (rk.k) { const rec = factRec(rk.k); rec.n++; rec.row = 0; rec.t = Date.now(); save(false); }
  arcRecheck(g);
  if (g.shields <= 0) arcGameOver(g, 'shields');
}
function arcBoom(g, x, y, kind, rk) {
  const big = kind === 'boss', n = (big ? 2.4 : kind === 'chip' ? 0.6 : 1) * (g.calm ? 0.5 : 1), R = rk ? rk.r : 30;
  const base = kind === 'gold' ? [245, 192, 74] : kind === 'ice' ? [150, 220, 255] : kind === 'boss' || kind === 'chip' ? [255, 130, 70]
    : kind === 'shield' ? [255, 150, 120] : arcRGB((rk && rk.tone && rk.tone[1]) || '#8a7d70');
  const add = (p) => { if (g.parts.length >= 400) g.parts.splice(0, g.parts.length - 399); g.parts.push(p); };
  for (let i = 0; i < 10 * n; i++) {
    const a = Math.random() * 6.283, v = 50 + Math.random() * 190;
    add({ k: 'deb', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, gy: 140, t: 0, life: 0.6 + Math.random() * 0.6, s: 2 + Math.random() * 3.5,
      c: arcMix(base, [0, 0, 0], Math.random() * 0.45), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12 });
  }
  for (let i = 0; i < 18 * n; i++) {
    const a = Math.random() * 6.283, v = 120 + Math.random() * 300;
    add({ k: 'spk', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.2, t: 0, life: 0.25 + Math.random() * 0.4, s: 1.5 + Math.random() * 1.5,
      c: pick([g.accL, [255, 255, 255], [255, 214, 120], base]) });
  }
  add({ k: 'ring', x, y, t: 0, life: big ? 0.6 : 0.38, s: R * (big ? 1.8 : 1.3), c: kind === 'shield' ? [255, 120, 90] : g.accL });
  add({ k: 'fl', x, y, t: 0, life: 0.16, s: R * 1.4, c: [255, 240, 220] });
}
// sparks streaming from the engines, once the trail is unlocked
function arcTrail(g, dt) {
  if (g.trail === 'none' || g.shipGone) return;
  const sh = ARC_SHIPS[g.ship] || ARC_SHIPS.scout;
  g.trailAcc += dt * 40;
  while (g.trailAcc >= 1) {
    g.trailAcc -= 1;
    if (g.parts.length > 320) continue;
    for (const tp of sh.tails) {
      const [x, y] = arcShipPt(g, [tp[0] + (Math.random() - 0.5) * 4, tp[1] + 2]);
      const a = g.ang + Math.PI / 2 + (Math.random() - 0.5) * 0.6, v = 40 + Math.random() * 45;
      g.parts.push({ k: 'tr', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.8, t: 0, life: 0.5 + Math.random() * 0.4, s: 2 + Math.random() * 2.2,
        c: Math.random() < 0.35 ? [255, 255, 255] : g.accL, hue: g.trail === 'rainbow' ? (g.t * 240 + Math.random() * 40) % 360 : null });
    }
  }
}
function arcUpdate(g, dt) {
  g.t += dt;
  const slow = g.slowT > 0 ? 0.3 : 1;
  if (g.slowT > 0) g.slowT = Math.max(0, g.slowT - dt);
  g.starT += dt * slow * (1 + Math.min(g.speed, 12) * 0.07);
  g.bob = Math.sin(g.t * 2.2) * 2;
  g.shake = Math.max(0, g.shake - dt * 30);
  if (g.flash && (g.flash.t -= dt) <= 0) g.flash = null;
  if (g.banner && (g.banner.t += dt) >= g.banner.dur) g.banner = null;
  if (g.aimHold > 0) g.aimHold -= dt; else g.aim = 0;
  g.ang += (g.aim - g.ang) * Math.min(1, dt * 14);
  if (g.state === 'play') { arcPlay(g, dt, slow); arcTrail(g, dt); }
  for (const rk of g.rocks) if (rk.hitFlash > 0) rk.hitFlash -= dt;
  for (const s of g.shots) { s.t += dt; if (!s.done && s.t >= s.hitAt) { s.done = true; arcImpact(g, s); } }
  g.shots = g.shots.filter((s) => s.t < s.life);
  g.rocks = g.rocks.filter((r) => !r.gone);
  for (const p of g.parts) {
    p.t += dt;
    if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; }
    if (p.vx != null) { p.vy += (p.gy || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    if (p.vr) p.rot += p.vr * dt;
  }
  g.parts = g.parts.filter((p) => p.t < p.life);
  for (const p of g.pops) p.t += dt;
  g.pops = g.pops.filter((p) => p.t < p.life);
  for (const r of g.ripples) r.t += dt;
  g.ripples = g.ripples.filter((r) => r.t < 0.6);
  if (g.state === 'over' && !g.overShown && (g.overT += dt) >= 1.9) arcShowOver(g);
}
function arcFrame(ts) {
  const g = ARC;
  if (!g) return;
  g.raf = 0;
  if (g.paused || g.overShown || g.state === 'gone') return;
  const dt = g.last ? Math.min(0.05, Math.max(0, (ts - g.last) / 1000)) : 0;
  g.last = ts;
  try {
    arcUpdate(g, dt);
    if (ARC === g && !g.overShown && g.cv && g.cv.isConnected) arcDraw(g);
  } catch (e) { report(e); return; } // a fault stops the picture rather than repeating every frame
  if (ARC === g && !g.paused && !g.overShown && g.state !== 'gone') g.raf = requestAnimationFrame(arcFrame);
}
function arcRun(g) { if (!g.raf && !g.paused && !g.overShown) { g.last = 0; g.raf = requestAnimationFrame(arcFrame); } }

/* ---------------- drawing ---------------- */
function arcStars() {
  return [{ n: 132, sp: 0.01, s: 1, a: 0.5 }, { n: 72, sp: 0.024, s: 1.5, a: 0.75 }, { n: 36, sp: 0.055, s: 2.2, a: 1 }]
    .map((l) => Object.assign(l, { st: Array.from({ length: l.n }, () => ({ x: Math.random(), y: Math.random(), tw: Math.random() * 6.28 })) }));
}
function arcSize(g) {
  const w = Math.max(240, Math.round(g.cv.parentElement.clientWidth || 600));
  const h = Math.round(Math.max(260, Math.min(window.innerHeight * 0.62, 600)));
  g.dpr = Math.min(2, window.devicePixelRatio || 1);
  g.cv.style.height = h + 'px';
  g.cv.width = Math.round(w * g.dpr); g.cv.height = Math.round(h * g.dpr);
  g.w = w; g.h = h;
  g.acc = arcRGB(getComputedStyle(document.documentElement).getPropertyValue('--accent'));
  g.accL = arcMix(g.acc, [255, 255, 255], 0.45);
  const narrow = w < 520;
  g.fontPx = narrow ? 18 : 20;
  g.shipSc = narrow ? 0.8 : 0.95;
  g.shipY = h - (narrow ? 34 : 40);
  g.dcx = w / 2; g.dcy = h + 12; g.drx = w * 0.8; g.dry = Math.max(92, Math.min(130, h * 0.24));
  g.starK = Math.max(0.35, Math.min(1, (w * h) / (960 * 600)));
  const c = g.ctx;
  g.bgGrad = c.createLinearGradient(0, 0, 0, h);
  g.bgGrad.addColorStop(0, '#03040c'); g.bgGrad.addColorStop(0.6, '#070b1e'); g.bgGrad.addColorStop(1, '#0d1336');
  // a soft nebula in her colour, painted small and stretched (it is all blur anyway)
  const nw = Math.max(64, Math.round(w / 3)), nh = Math.max(64, Math.round(h / 3));
  const nb = document.createElement('canvas');
  nb.width = nw; nb.height = nh;
  const x = nb.getContext('2d');
  const blob = (cx, cy, r, col, a) => {
    const gr = x.createRadialGradient(cx * nw, cy * nh, 0, cx * nw, cy * nh, r * nw);
    gr.addColorStop(0, arcRgba(col, a)); gr.addColorStop(1, arcRgba(col, 0));
    x.fillStyle = gr; x.fillRect(0, 0, nw, nh);
  };
  blob(0.22, 0.28, 0.55, g.acc, 0.32); blob(0.82, 0.18, 0.42, [40, 170, 200], 0.16); blob(0.62, 0.72, 0.5, [190, 60, 150], 0.13); blob(0.42, 0.52, 0.3, g.accL, 0.1);
  g.neb = nb;
}
// white bold text with a dark outline, so it reads on any comet
function arcLabel(c, lines, x, y, px, fill, clampW) {
  c.font = `800 ${px}px ${ARC_FONT}`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  if (clampW) { const tw = Math.max(...lines.map((l) => c.measureText(l).width)); x = Math.max(tw / 2 + 6, Math.min(clampW - tw / 2 - 6, x)); }
  const lh = px * 1.12, y0 = y - ((lines.length - 1) * lh) / 2;
  c.lineWidth = Math.max(4, px * 0.26); c.strokeStyle = 'rgba(6,8,24,.92)';
  lines.forEach((l, i) => c.strokeText(l, x, y0 + i * lh));
  c.fillStyle = fill || '#fff';
  lines.forEach((l, i) => c.fillText(l, x, y0 + i * lh));
}
function arcDrawRock(c, g, rk) {
  const x = rk.x * g.w, y = arcRockY(g, rk);
  if (rk.kind !== 'rock') { // gold, ice and the giant comet glow
    const col = rk.kind === 'gold' ? [255, 200, 80] : rk.kind === 'ice' ? [140, 220, 255] : [255, 110, 60];
    const pulse = 0.75 + 0.25 * Math.sin(g.t * 5 + rk.r);
    c.globalCompositeOperation = 'lighter';
    if (rk.kind === 'ice') { // the tail streams up behind it
      const tl = rk.r * 3.4, tg = c.createLinearGradient(x, y, x, y - tl);
      tg.addColorStop(0, 'rgba(170,232,255,.5)'); tg.addColorStop(1, 'rgba(170,232,255,0)');
      c.fillStyle = tg; c.beginPath(); c.moveTo(x - rk.r * 0.85, y); c.quadraticCurveTo(x, y - tl * 1.15, x + rk.r * 0.85, y); c.closePath(); c.fill();
    }
    const gr = c.createRadialGradient(x, y, rk.r * 0.5, x, y, rk.r * 1.7);
    gr.addColorStop(0, arcRgba(col, 0.45 * pulse)); gr.addColorStop(1, arcRgba(col, 0));
    c.fillStyle = gr; c.beginPath(); c.arc(x, y, rk.r * 1.7, 0, 6.283); c.fill();
    c.globalCompositeOperation = 'source-over';
  }
  c.save(); c.translate(x, y); c.rotate(rk.rot);
  c.drawImage(rk.sp.cv, -rk.sp.s / 2, -rk.sp.s / 2, rk.sp.s, rk.sp.s);
  c.restore();
  if (rk.hitFlash > 0) { c.fillStyle = `rgba(255,255,255,${(rk.hitFlash / 0.3) * 0.5})`; c.beginPath(); c.arc(x, y, rk.r * 0.95, 0, 6.283); c.fill(); }
  if (rk.kind === 'gold' || rk.kind === 'ice') arcLabel(c, [rk.kind === 'gold' ? '⭐' : '❄️'], x, y - rk.r * 0.78, 15, '#fff');
  arcLabel(c, rk.lines, x, y, rk.px, rk.kind === 'gold' ? '#fff7d6' : '#fff');
  if (rk.kind === 'boss') { // one light for each answer still to go
    const left = rk.dying ? 0 : rk.parts.length - rk.part, py = y + (rk.lines.length * rk.px * 1.12) / 2 + 14;
    for (let i = 0; i < rk.parts.length; i++) {
      c.beginPath(); c.arc(x + (i - (rk.parts.length - 1) / 2) * 18, py, 5.5, 0, 6.283);
      c.fillStyle = i < left ? '#ffb070' : 'rgba(255,255,255,.2)'; c.fill();
    }
  }
}
function arcDrawShip(c, g) {
  const sh = ARC_SHIPS[g.ship] || ARC_SHIPS.scout;
  c.save();
  c.translate(g.w / 2, g.shipY + g.bob); c.rotate(g.ang); c.scale(g.shipSc, g.shipSc);
  c.globalCompositeOperation = 'lighter';
  for (const [tx, ty] of sh.tails) { // engine flames
    const fl = 9 + Math.random() * 7 + (g.trail !== 'none' ? 4 : 0);
    const gr = c.createLinearGradient(tx, ty, tx, ty + fl);
    gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.35, arcRgba(g.trail === 'none' ? [255, 170, 80] : g.accL, 0.85)); gr.addColorStop(1, 'rgba(255,120,60,0)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(tx - 4, ty); c.lineTo(tx + 4, ty); c.lineTo(tx, ty + fl); c.closePath(); c.fill();
  }
  c.globalCompositeOperation = 'source-over';
  c.lineWidth = 1.2; c.strokeStyle = 'rgba(0,0,0,.4)';
  for (const l of sh.layers) {
    const p = arcPath(l.d);
    c.fillStyle = l.c === 'acc' ? arcRgba(g.acc, 1) : l.c === 'acc2' ? arcRgba(g.accL, 1) : ARC_INK[l.c] || '#ccc';
    c.fill(p, l.rule || 'nonzero');
    if (l.c === 'hull') c.stroke(p);
  }
  c.restore();
}
function arcDrawShots(c, g) {
  const sh = ARC_SHIPS[g.ship] || ARC_SHIPS.scout;
  c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  const line = (ax, ay, bx, by, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); };
  for (const s of g.shots) {
    const rk = s.rk, tx = rk.x * g.w, ty = arcRockY(g, rk);
    const fade = s.t <= s.hitAt ? 1 : Math.max(0, 1 - (s.t - s.hitAt) / (s.life - s.hitAt));
    if (s.kind === 'plasma') { // a glowing bolt that flies to the comet
      if (s.t > s.hitAt) continue;
      const [ox, oy] = arcShipPt(g, sh.nose), f = Math.min(1, s.t / s.hitAt), bx = ox + (tx - ox) * f, by = oy + (ty - oy) * f;
      const tf = Math.max(0, f - 0.25);
      line(ox + (tx - ox) * tf, oy + (ty - oy) * tf, bx, by, 6, arcRgba(g.acc, 0.5));
      const gr = c.createRadialGradient(bx, by, 0, bx, by, 16);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, arcRgba(g.accL, 0.9)); gr.addColorStop(1, arcRgba(g.acc, 0));
      c.fillStyle = gr; c.beginPath(); c.arc(bx, by, 16, 0, 6.283); c.fill();
      continue;
    }
    for (const gp of s.kind === 'twin' ? sh.guns : [sh.nose]) {
      const [ox, oy] = arcShipPt(g, gp), ex = tx + (s.kind === 'twin' ? (gp[0] < 0 ? -4 : 4) : 0);
      if (s.kind === 'rainbow') {
        const gr = c.createLinearGradient(ox, oy, ex, ty);
        for (let i = 0; i <= 6; i++) gr.addColorStop(i / 6, `hsla(${(i * 60 + g.t * 400) % 360},100%,62%,${0.95 * fade})`);
        line(ox, oy, ex, ty, 7, gr);
        line(ox, oy, ex, ty, 2, `rgba(255,255,255,${0.9 * fade})`);
      } else {
        const tw = s.kind === 'twin';
        line(ox, oy, ex, ty, tw ? 7 : 10, arcRgba(g.acc, 0.35 * fade));
        line(ox, oy, ex, ty, tw ? 2.5 : 3.5, arcRgba(g.accL, 0.9 * fade));
        line(ox, oy, ex, ty, 1.2, `rgba(255,255,255,${0.85 * fade})`);
      }
    }
  }
  c.globalCompositeOperation = 'source-over';
}
function arcDrawDome(c, g) {
  const st = g.shields / g.maxShields, low = g.shields === 1 && g.state === 'play';
  const pulse = low ? 0.55 + 0.45 * Math.sin(g.t * 8) : 1;
  const col = low ? [255, 110, 90] : arcMix(g.accL, [120, 230, 255], 0.35);
  c.globalCompositeOperation = 'lighter';
  if (g.shields > 0) {
    c.beginPath(); c.ellipse(g.dcx, g.dcy, g.drx, g.dry, 0, Math.PI, Math.PI * 2);
    c.lineWidth = 16; c.strokeStyle = arcRgba(col, (0.06 + 0.1 * st) * pulse); c.stroke();
    c.lineWidth = 6; c.strokeStyle = arcRgba(col, (0.16 + 0.22 * st) * pulse); c.stroke();
    c.lineWidth = 1.8; c.strokeStyle = arcRgba(arcMix(col, [255, 255, 255], 0.6), (0.45 + 0.4 * st) * pulse); c.stroke();
  }
  for (const r of g.ripples) { // a bright flare where a comet struck
    const k = 1 - r.t / 0.6, u = Math.max(-1, Math.min(1, (r.x - g.dcx) / g.drx)), a = Math.PI * 2 - Math.acos(u), sp = 0.1 + 0.25 * (1 - k);
    c.beginPath(); c.ellipse(g.dcx, g.dcy, g.drx, g.dry, 0, a - sp, a + sp);
    c.lineWidth = 3 + 9 * k; c.strokeStyle = arcRgba([255, 160, 120], 0.8 * k); c.stroke();
  }
  c.globalCompositeOperation = 'source-over';
}
function arcDrawParts(c, g, glow) {
  c.globalCompositeOperation = glow ? 'lighter' : 'source-over'; c.lineCap = 'round';
  for (const p of g.parts) {
    if ((p.k !== 'deb') !== glow) continue;
    const k = Math.max(0, 1 - p.t / p.life);
    if (p.k === 'deb') {
      c.fillStyle = arcRgba(p.c, Math.min(1, k * 1.4));
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.s, -p.s * 0.6, p.s * 2, p.s * 1.2); c.restore();
    } else if (p.k === 'spk') {
      c.strokeStyle = arcRgba(p.c, k); c.lineWidth = p.s;
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); c.stroke();
    } else if (p.k === 'ring') {
      c.strokeStyle = arcRgba(p.c, k * 0.8); c.lineWidth = 3 * k + 0.5;
      c.beginPath(); c.arc(p.x, p.y, p.s * (0.25 + 0.75 * (1 - k)), 0, 6.283); c.stroke();
    } else if (p.k === 'fl') {
      const gr = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s);
      gr.addColorStop(0, arcRgba(p.c, 0.9 * k)); gr.addColorStop(1, arcRgba(p.c, 0));
      c.fillStyle = gr; c.beginPath(); c.arc(p.x, p.y, p.s, 0, 6.283); c.fill();
    } else if (p.k === 'tr') {
      c.fillStyle = p.hue != null ? `hsla(${p.hue},100%,66%,${k * 0.9})` : arcRgba(p.c, k * 0.9);
      c.beginPath(); c.arc(p.x, p.y, p.s * (0.4 + 0.6 * k), 0, 6.283); c.fill();
    }
  }
  c.globalCompositeOperation = 'source-over';
}
function arcDraw(g) {
  const c = g.ctx;
  if (!c || !g.w) return;
  const w = g.w, h = g.h;
  c.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  c.fillStyle = g.bgGrad; c.fillRect(0, 0, w, h);
  if (g.neb) c.drawImage(g.neb, 0, Math.sin(g.t * 0.05) * 8 - 8, w, h + 16);
  // three layers of stars, the near ones faster
  c.fillStyle = '#fff';
  for (const l of g.stars) {
    const lim = Math.round(l.st.length * g.starK);
    for (let i = 0; i < lim; i++) {
      const s = l.st[i], y = ((s.y + g.starT * l.sp) % 1) * h;
      c.globalAlpha = l.a * (0.65 + 0.35 * Math.sin(s.tw + g.t * 2.2));
      c.fillRect(s.x * w, y, l.s > 2 ? 1.6 : l.s, l.s > 2 ? l.s * 2.4 : l.s);
    }
  }
  c.globalAlpha = 1;
  c.save();
  if (g.shake > 0.3 && !g.calm) c.translate((Math.random() - 0.5) * 2 * g.shake, (Math.random() - 0.5) * 2 * g.shake);
  if (g.slowT > 0) { c.fillStyle = `rgba(110,190,255,${0.08 * Math.min(1, g.slowT)})`; c.fillRect(-30, -30, w + 60, h + 60); }
  for (const rk of g.rocks) if (!rk.gone) arcDrawRock(c, g, rk);
  arcDrawParts(c, g, false);
  if (!g.shipGone) arcDrawShip(c, g);
  arcDrawShots(c, g);
  arcDrawDome(c, g);
  arcDrawParts(c, g, true);
  for (const p of g.pops) {
    if (p.rk) { // a line that travels under its comet
      if (p.rk.gone || p.rk.dying) continue;
      p.x = p.rk.x * w; p.y = arcRockY(g, p.rk) + p.rk.r + 14;
    }
    const k = p.t / p.life;
    c.globalAlpha = Math.max(0, Math.min(1, k / 0.12, (1 - k) / 0.3));
    arcLabel(c, [p.txt], p.x, Math.max(p.px * 0.7 + 4, p.y - p.rise * k), p.px, p.c, w);
  }
  c.globalAlpha = 1;
  c.restore();
  if (g.banner) {
    const b = g.banner, narrow = w < 520;
    c.globalAlpha = Math.max(0, Math.min(1, b.t / 0.25, (b.dur - b.t) / 0.4));
    arcLabel(c, [b.title], w / 2, h * 0.36, narrow ? 34 : 46, '#fff', w);
    if (b.sub) arcLabel(c, [b.sub], w / 2, h * 0.36 + (narrow ? 34 : 44), narrow ? 16 : 19, '#d3d9ff', w);
    c.globalAlpha = 1;
  }
  if (g.flash) {
    const k = g.flash.t / g.flash.max, gr = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
    gr.addColorStop(0, arcRgba(g.flash.c, 0)); gr.addColorStop(1, arcRgba(g.flash.c, 0.35 * k));
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  }
  arcHud(g);
}
// the bar above the game, changed only when something in it changes
function arcHud(g) {
  if (!g.el || !g.el.score || !g.el.score.isConnected) return;
  const mult = arcMult(g.streak), mute = !!arcSt().mute, slow = Math.ceil(g.slowT);
  const key = `${g.score}|${g.wave}|${mult}|${slow}|${g.shields}|${g.maxShields}|${g.bombReady}|${mute}`;
  if (key === g.hudKey) return;
  g.hudKey = key;
  g.el.score.textContent = arcFmt(g.score);
  g.el.wave.textContent = `Wave ${g.wave}`;
  g.el.combo.textContent = mult > 1 ? `Combo ×${mult}` : '';
  g.el.slow.textContent = slow > 0 ? `❄️ Slow ${slow}` : '';
  g.el.shields.innerHTML = Array.from({ length: g.maxShields }, (_, i) => `<span class="${i < g.shields ? 'on' : 'off'}">🛡️</span>`).join('');
  g.el.shields.setAttribute('aria-label', `${plural(g.shields, 'shield')} left`);
  g.el.bomb.hidden = !g.bombReady;
  g.el.mute.textContent = mute ? '🔇' : '🔊';
  g.el.mute.setAttribute('aria-label', mute ? 'Sound is off' : 'Sound is on');
}

/* ---------------- the screens ---------------- */
function renderArcade() {
  const g = ARC;
  if (!g) { location.hash = '#/games'; return; }
  if (g.state === 'over' && g.overShown) { document.body.classList.remove('arc-on'); app().innerHTML = arcOverHTML(g); return; }
  document.body.classList.add('arc-on');
  app().innerHTML = `<div class="arc">
    <div class="arc-stage">
      <div class="arc-hud">
        <div class="arc-stats"><span class="arc-score" id="arc-score">0</span><span class="arc-wave" id="arc-wave">Wave 1</span><span class="arc-combo" id="arc-combo"></span><span class="arc-slow" id="arc-slow"></span></div>
        <div class="arc-shields" id="arc-shields" role="img" aria-label="Shields"></div>
        <div class="arc-btns">
          <button type="button" class="arc-ib" id="arc-bomb" data-action="arc-bomb" title="Star bomb (Space)" aria-label="Star bomb" hidden>💥</button>
          <button type="button" class="arc-ib" id="arc-mute" data-action="arc-mute" title="Sound" aria-label="Sound">🔊</button>
          <button type="button" class="arc-ib" data-action="arc-pause" title="Pause (P)" aria-label="Pause">⏸️</button>
          <button type="button" class="arc-ib" data-action="arc-quit">Stop</button>
        </div>
      </div>
      <div class="arc-play">
        <canvas id="arc-cv" aria-hidden="true"></canvas>
        <div class="arc-pause" id="arc-pause" hidden><div>
          <h2>Paused</h2>
          <p>Press any key, or tap Carry on.</p>
          <button type="button" class="btn" data-action="arc-resume">Carry on</button>
          <p class="arc-keys">Type an answer to fire. Enter fires too. P or Esc pauses.${g.lvl >= 11 ? ' Space drops your star bomb.' : ''}</p>
        </div></div>
      </div>
    </div>
    <div class="arc-type"><input id="arc-ans" type="text" inputmode="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="enter" maxlength="10" placeholder="Type an answer to fire" aria-label="Answer: type a comet's answer to blast it"></div>
  </div>`;
  g.cv = document.getElementById('arc-cv');
  g.ctx = g.cv.getContext('2d');
  g.inp = document.getElementById('arc-ans');
  g.el = { score: document.getElementById('arc-score'), wave: document.getElementById('arc-wave'), combo: document.getElementById('arc-combo'),
    slow: document.getElementById('arc-slow'), shields: document.getElementById('arc-shields'), bomb: document.getElementById('arc-bomb'), mute: document.getElementById('arc-mute'),
    pause: document.getElementById('arc-pause') };
  g.inp.addEventListener('input', guard(() => arcTyped(g)));
  // a tap on the picture keeps the answer box in charge (and brings up the keyboard on a phone)
  g.cv.addEventListener('pointerdown', (ev) => { ev.preventDefault(); arcFocus(g); });
  arcSize(g);
  g.hudKey = '';
  g.el.pause.hidden = !g.paused;
  if (g.state !== 'play') g.inp.disabled = true;
  arcDraw(g);
  if (!g.paused) arcRun(g);
  arcFocus(g);
}
function arcOverHTML(g) {
  const lvl = arcLevel(), prev = g.prevBest, acc = Math.round(arcAcc(g) * 100), total = g.xp + (g.goal ? XP.goal : 0);
  const bestLine = g.newBest ? (prev ? `New personal best! Your old best was ${arcFmt(prev.score)}.` : 'Your first score. Now try to beat it.')
    : `Your best: ${arcFmt(prev ? prev.score : g.score)}`;
  const cap = g.capped === 'day' ? "That is today's Comet Patrol XP used up (80 a day). Lessons and practice still earn XP."
    : g.capped === 'game' ? 'That is the most one game can earn (40 XP).' : '';
  const rankNote = g.rankUp != null ? `<p class="unlock">🚀 Promoted! Your next game adds ${ARC_TIER_ROCKS[g.rankUp]} comets.</p>`
    : g.rank < 3 ? `<p class="small muted" style="margin-top:8px">Reach wave 4 with 85% accuracy to add ${ARC_TIER_ROCKS[g.rank + 1]} comets.</p>` : '';
  const missed = g.missed.length
    ? `<div class="card"><h2>Worth another look</h2><div class="arc-missed">${g.missed.map((m) => `<b>${esc(m)}</b>`).join('')}</div>
      <p class="small muted" style="margin-top:8px">Times tables you miss come up more often until you have them.</p></div>`
    : '<div class="card"><p>Nothing got past your answers. Brilliant.</p></div>';
  return `<div class="card reward feature arc-over"><div class="step-label">${g.why === 'stopped' ? 'Patrol stopped' : 'Patrol over'}</div>
      <div class="big-score">${arcFmt(g.score)}</div><p class="${g.newBest ? 'arc-new' : 'muted'}">${bestLine}</p>
      <p class="arc-over-stats">Wave <b>${g.wave}</b> · <b>${g.hits}</b> ${g.hits === 1 ? 'hit' : 'hits'} · <b>${acc}%</b> accuracy</p>
      <div class="xp" style="margin-top:6px">+${total} XP</div>${g.goal ? `<p class="small">Includes ${XP.goal} XP for reaching today's goal.</p>` : ''}
      ${cap ? `<p class="small muted">${cap}</p>` : ''}${rankNote}</div>
    <div data-slot="gate" data-where="done">${gateCard('done')}</div>
    ${missed}
    <div class="card quiet"><p class="small">${arcNextLine(lvl)}</p></div>
    <div class="step-nav col"><button class="btn" data-action="arc-start">Play again</button><a class="btn ghost" href="#/games">Back to games</a></div>`;
}
function arcShipSVG(id) {
  const sh = ARC_SHIPS[id] || ARC_SHIPS.scout;
  const flames = sh.tails.map(([x, y]) => `<path class="s-flame" d="M${x - 3},${y} L${x + 3},${y} L${x},${y + 8} Z"/>`).join('');
  return `<svg viewBox="-36 -36 72 72" aria-hidden="true">${flames}${sh.layers.map((l) => `<path class="s-${l.c}" d="${l.d}"${l.rule ? ` fill-rule="${l.rule}"` : ''}/>`).join('')}</svg>`;
}
// the card on the Games page: best game, the hangar, and what unlocks next
function arcadeCard() {
  if (!S || !COURSE) return '';
  const a = arcSt(), lvl = arcLevel(), best = arcadeBest(), xpToday = arcXpToday();
  const ship = arcOwned('ship', a.ship, lvl), laser = arcOwned('laser', a.laser, lvl);
  const ships = ARC_GEAR.filter((x) => x.kind === 'ship').map((x) => {
    const open = x.level <= lvl, on = open && x.id === ship;
    return `<button type="button" class="arc-tile${on ? ' on' : ''}" data-action="arc-ship" data-id="${x.id}"${open ? ` aria-pressed="${on}"` : ` disabled title="Unlocks at Level ${x.level}"`}>
      ${arcShipSVG(x.id)}<span>${esc(x.name)}</span><span class="lv">${open ? (on ? 'Flying' : 'Ready') : `🔒 Level ${x.level}`}</span></button>`;
  }).join('');
  const lasers = ARC_GEAR.filter((x) => x.kind === 'laser').map((x) => {
    const open = x.level <= lvl;
    return `<button type="button" class="${open && x.id === laser ? 'on' : ''}" data-action="arc-laser" data-id="${x.id}"${open ? '' : ` disabled title="Unlocks at Level ${x.level}"`}>${open ? '' : '🔒 '}${esc(x.name)}${open ? '' : `, Level ${x.level}`}</button>`;
  }).join('');
  const extras = ARC_GEAR.filter((x) => x.kind !== 'ship' && x.kind !== 'laser')
    .map((x) => (x.level <= lvl ? `<span class="chip ok">✓ ${esc(x.name)}</span>` : `<span class="chip">🔒 ${esc(x.name)}, Level ${x.level}</span>`)).join('');
  return `<div class="card feature arc-card">
      <div class="arc-card-top"><div><h2>☄️ Comet Patrol</h2><p class="small muted">Comets are heading for your shields. Type the answer on a comet to blast it.</p></div>
        <div class="arc-best">${best ? `<span class="tiny muted">Your best</span><b>${arcFmt(best.score)}</b><span class="tiny muted">wave ${best.wave}</span>` : '<span class="small muted">No games yet</span>'}</div></div>
      <label class="lab small">Your ship</label><div class="arc-hangar">${ships}</div>
      <label class="lab small">Laser</label><div class="toggle-row">${lasers}</div>
      <div class="arc-gear">${extras}</div>
      <p class="small" style="margin-top:12px">${arcNextLine(lvl)}</p>
      <p class="tiny muted">2 XP a comet, up to 40 a game and 80 a day${xpToday ? `: ${xpToday} so far today` : ''}.</p>
      <div class="step-nav"><button class="btn full arc-launch" data-action="arc-start">🚀 Launch</button></div></div>`;
}
function arcPick(kind, id) {
  const it = ARC_GEAR.find((x) => x.kind === kind && x.id === id);
  if (!it) return;
  if (arcLevel() < it.level) { toast(`${it.name} unlocks at Level ${it.level}.`); return; }
  const st = arcSt();
  st[kind] = id; st.setAt = Date.now();
  save(false);
  const card = document.querySelector('#app .arc-card');
  if (card) card.outerHTML = arcadeCard();
}
function arcadeAction(a, el) {
  if (a === 'arc-start') return startArcade();
  if (a === 'arc-ship') return arcPick('ship', el.dataset.id);
  if (a === 'arc-laser') return arcPick('laser', el.dataset.id);
  if (a === 'arc-quit') return arcQuit(el);
  const g = ARC;
  if (!g) return;
  if (a === 'arc-pause') { if (g.paused) arcResume(); else arcPause('button'); return; }
  if (a === 'arc-resume') return arcResume();
  if (a === 'arc-mute') { const st = arcSt(); st.mute = !st.mute; st.setAt = Date.now(); save(false); arcHud(g); arcFocus(g); return; }
  if (a === 'arc-bomb') { arcBomb(); arcFocus(g); }
}

/* ---------------- pages: Today, Map, Plan, Me, first open, and the parent view ---------------- */
let MAPF = 'both', ONB = null, parentData = null, parentTimer = null, mapCols = 0;

const hello = (title, sub) => `<section class="hello"><div><h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div></section>`;
const lessonTitle = (id) => (META[id] ? META[id].title : id);
function onPlan(diff) {
  if (diff === 0) return 'on plan';
  return diff > 0 ? `${plural(diff, 'lesson')} ahead` : `${plural(-diff, 'lesson')} to catch up`;
}
function subjStats(s, st = S, t = today()) {
  const ls = subjLessons(s), learnt = ls.filter((l) => isLearnt(l.id, st)).length;
  const due = ls.filter((l) => l.planDate <= t).length;
  return { total: ls.length, learnt, known: ls.filter((l) => isKnown(l.id, st)).length, due, diff: learnt - due, next: nextLesson(s, st) };
}
function weekStrip(st, info, t) {
  const ws = weekStart(t);
  let h = '';
  for (let i = 0; i < 7; i++) { const d = addDays(ws, i); h += `<span class="dl${d === t ? ' now' : ''}">${DAYS[parseISO(d).getDay()].slice(0, 2)}</span>`; }
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i), s = dayState(d, st, info, t);
    h += `<span class="sd ${s}${d === t ? ' is-today' : ''}" title="${fmt(d)}: ${DAY_WORDS[s]}">${parseISO(d).getDate()}</span>`;
  }
  return `<div class="wk">${h}</div>
    <div class="legend tiny muted"><span><span class="sd done"></span>done</span><span><span class="sd todo"></span>today</span><span><span class="sd plan"></span>planned</span><span><span class="sd optional"></span>optional</span><span><span class="sd off"></span>day off</span><span><span class="sd missed"></span>missed</span></div>`;
}
function streakCard(st = S) {
  const t = today(), info = streakInfo(st), nm = nextMilestone(info.now);
  const lead = info.today ? 'Today counts. ' : info.todayPlanned ? 'Finish a session today to keep it going. ' : '';
  const goal = !nm ? '' : info.now ? `${plural(nm - info.now, 'more day')} to reach ${nm} in a row.` : 'Finish a session to start your streak.';
  return `<div class="card"><div class="streak-head"><div class="streak-num">${flame(info.now)}<b>${info.now}</b><span>day streak</span></div>
      <span class="small muted">Best ${info.best}</span></div>
    ${weekStrip(st, info, t)}
    <p class="small" style="margin-top:10px">${lead}${goal}</p>
    <details class="how"><summary>How the streak works</summary><p>${STREAK_RULES}</p></details></div>`;
}
function goalLevelCard() {
  const x = xpOn(today()), lv = levelOf(xpTotal()), nu = UNLOCKS.find((u) => u.level > lv.level);
  return `<div class="grid2 section">
    <div class="card"><div class="goal">${goalRing(x)}<div><b>Daily goal</b><p class="small muted">${x >= GOAL ? 'Reached today. Nice.' : `${x} of ${GOAL} XP today`}</p></div></div></div>
    <div class="card"><div class="level-row">${avatarHTML()}<div style="flex:1;min-width:0"><b>Level ${lv.level}</b>
      <div class="bar" style="margin-top:6px"><i style="width:${Math.round((100 * lv.into) / lv.need)}%"></i></div>
      <p class="tiny muted" style="margin-top:4px">${lv.need - lv.into} XP to level ${lv.level + 1}${nu ? ` · next unlock at level ${nu.level}: ${nu.kind === 'avatar' ? `<span class="emo">${nu.id}</span> ` : ''}${esc(nu.name)}` : ''}</p></div></div></div></div>`;
}
function dayLine(t, di) {
  const name = DAYS_LONG[parseISO(t).getDay()];
  if (di.kind === 'summer') return `${fmt(t)} · Summer holidays: one session a day, and you are getting ahead before school starts on ${fmt(COURSE.cal.fullStart)}.`;
  if (di.kind === 'public') return `${fmt(t)} · ${esc(di.label)}: a day off.`;
  if (di.kind === 'holiday') return `${fmt(t)} · ${esc(di.label)}: a light day, if you feel like it.`;
  if (di.kind === 'weekend') return `${fmt(t)} · Weekend: one practice session today.`;
  return `${fmt(t)} · ${name} is a ${di.subject} day.`;
}

/* ---------------- Today ---------------- */
function renderToday() {
  if (!S.profile.theme) return renderOnboard();
  const t = today(), di = dayInfo(t), info = streakInfo(), th = theme(), off = dayOff(t);
  const anyLearnt = COURSE.lessons.some((l) => l.ready && isLearnt(l.id));
  let p = todayPlan();
  // a school day with nothing written and nothing to practise still counts, so the streak never breaks for that
  if (plannedDay(t) && !info.today && p.kind === 'practice' && !p.light && !anyLearnt && !logRec('auto-' + t)) {
    S.log.push({ id: 'auto-' + t, t: Date.now(), date: t, kind: 'auto', counts: true, xp: 0 });
    save(); p = todayPlan();
  }
  const saved = savedRun();
  const dayOffBit = di.kind === 'term' && !info.today
    ? (off ? `<p class="small" style="margin-top:12px">Today is a day off. Your streak is safe. <button class="link small" data-action="day-off-undo">Undo</button></p>`
      : `<div class="row" style="margin-top:10px"><button class="link dim small" data-action="day-off">Taking today off? (a ski day, cricket, a trip)</button></div>`) : '';
  // when the half-done run IS today's plan, the Carry on card replaces the plan card rather than sitting on top of a copy
  const same = !!saved && saved.kind === p.kind && (p.kind === 'start' ? saved.subject === p.subject && saved.part === p.part
    : p.kind === 'lesson' ? saved.lesson === p.lesson : p.kind === 'practice');
  let main = '';
  if (saved) {
    main += `<div class="card feature"><div class="step-label">Carry on</div><h2>${esc(saved.title)}</h2>
      <p class="small muted">You stopped part way through. Everything you did is saved.</p>
      <div class="step-nav"><button class="btn" data-action="resume">Carry on</button><button class="btn ghost" data-action="drop-run">Start fresh</button></div>${same ? dayOffBit : ''}</div>`;
  }
  if (same) { /* the Carry on card above is today's plan */ } else if (p.kind === 'start') {
    const pt = parts(p.subject)[p.part], n = pt.probes.length, first = p.part === 0;
    const both = ['maths', 'science'].filter((s) => partDone(s, 0)).length;
    main += `<div class="card${saved ? '' : ' feature'}"><div class="step-label">${first ? (both ? 'Next: your other starting point' : 'Start here') : 'Before your next lessons'}</div>
      <h2><span class="subj ${p.subject}"></span> ${SUBJ[p.subject]} starting point${parts(p.subject).length > 1 ? `, part ${p.part + 1}` : ''}</h2>
      <p style="margin-top:6px">${first ? 'This is <b>not a test</b>. It finds what you already know, so the year skips those bits and you never sit through a lesson you do not need.'
        : `A few questions on ${esc(pt.title.toLowerCase())}, now your lessons are getting close. Anything you already know gets skipped.`}</p>
      <p class="small muted" style="margin-top:6px">${plural(n, 'question')}, about ${Math.max(5, Math.round(n * 0.6))} minutes.${first ? ` ${both} of 2 starting points done.` : ''}</p>
      <div class="step-nav"><button class="btn full" data-action="start-today">Start</button></div>${dayOffBit}</div>`;
  } else if (p.kind === 'lesson') {
    const m = META[p.lesson], warm = dueReviews(WARMUP, S, p.lesson).length;
    const optional = di.kind !== 'term' || off;
    const lead = p.done ? 'Done for today. Keep going?' : di.kind === 'summer' ? 'Optional over summer' : optional ? 'Optional today' : "Today's lesson";
    const alt = nextLesson(other(m.subject));
    const swap = !p.done && alt && alt.ready && placementDue(other(m.subject)) === null
      ? `<button class="btn ghost" data-action="swap">${S.profile.swap === t ? `Back to ${SUBJ[other(m.subject)].toLowerCase()}` : `Swap to ${SUBJ[other(m.subject)].toLowerCase()} today`}</button>` : '';
    main += `<div class="card${saved ? '' : ' feature'}"><div class="step-label">${lead}</div>
      <h2><span class="subj ${m.subject}"></span> ${esc(m.title)}</h2>
      <p class="small muted">${SUBJ[m.subject]} · ${esc(plain(unitOf(m.id).title))} · about ${m.minutes} minutes${warm && !p.done ? `, after a ${plural(warm, 'question')} warm-up` : ''}</p>
      ${m.kind === 'lab' ? '<p class="small" style="margin-top:6px">This one is a kitchen lab: you need a grown-up nearby and a few things from the kitchen. You can save the lab itself for another day.</p>' : ''}
      <div class="step-nav col"><button class="btn${p.done ? ' soft' : ''}" data-action="start-today">${p.done ? 'Do the next lesson' : 'Start'}</button>${swap}</div>${dayOffBit}</div>`;
  } else if (anyLearnt) {
    const due = dueReviews(PRACTICE_N).length;
    const why = p.light ? `${esc(di.label)}: a short practice keeps things fresh.`
      : p.next && !p.next.ready ? `Your next lesson, <b>${esc(p.next.title)}</b>, is still being written. A practice session counts for your streak in the meantime.`
      : 'A practice session from your lessons.';
    main += `<div class="card${saved ? '' : ' feature'}"><div class="step-label">${p.done ? 'Done for today' : p.light ? 'Optional' : 'Today'}</div><h2>Practice</h2>
      <p style="margin-top:6px">${why}</p><p class="small muted">${due ? `${plural(due, 'skill')} due for a review. ` : ''}About 8 minutes.</p>
      <div class="step-nav"><button class="btn full" data-action="start-today">Start practice</button></div>${dayOffBit}</div>`;
  } else {
    // nothing she can do today: on a weekday the daily goal alone (times tables) opens YouTube and Roblox, so she is never locked out with nothing to do
    if (!saved && isoWd(t) <= 5 && !logRec('nothing-' + t)) { S.log.push({ id: 'nothing-' + t, t: Date.now(), date: t, kind: 'nothing', xp: 0 }); save(); }
    main += `<div class="card"><h2>Your next lesson is on its way</h2><p class="small">It is still being written${plannedDay(t) ? ', so today counts for your streak anyway' : ''}. A times tables round in Games keeps your number facts sharp.</p>
      <div class="step-nav"><a class="btn soft" href="#/games">Games</a></div></div>`;
  }
  const boss = bossReady() ? `<div class="card"><h2>${th.bossIcon} ${th.boss} is ready</h2><p class="small muted">${BOSS_N} mixed questions from your lessons, then you can challenge Dad.</p>
      <div class="step-nav"><button class="btn soft" data-action="boss">Start the boss round</button></div></div>` : '';
  const labs = pendingLabs().map((id) => `<div class="card"><div class="row"><span class="chip acc">Kitchen lab</span><b>${esc(labName(META[id].title))}</b></div>
      <p class="small muted" style="margin-top:6px">Waiting for a day when you have time and a grown-up nearby.</p>
      <div class="step-nav"><button class="btn soft" data-action="lab-open" data-id="${id}">Do the lab</button></div></div>`).join('');
  // a planned day in the last two that was missed: if it was really a day off she can say so, and the streak comes back
  const firstDay = [...info.days].sort()[0];
  const missed = [1, 2].map((k) => addDays(t, -k)).find((d) => firstDay && d > firstDay && dayState(d, S, info, t) === 'missed');
  const missedHint = missed ? `<div class="card quiet"><p class="small">No session on ${fmt(missed)}. If it was a day off (sport, a trip, feeling unwell), <button class="link small" data-action="day-off-past" data-d="${missed}">mark it as a day off</button> and it will not break your streak.</p></div>` : '';
  const game = `<div class="card quiet"><div class="row between"><span class="small">Two minutes spare? A times tables round earns XP.</span><a class="btn small soft" href="#/games">Play</a></div></div>`;
  app().innerHTML = `${hello(`Kia ora, ${esc(S.profile.name || 'Briar')}`, dayLine(t, di))}${main}<div data-slot="gate" data-where="today">${gateCard('today')}</div>${boss}${labs}<div class="section">${streakCard()}</div>${missedHint}${goalLevelCard()}<div data-slot="reward">${rewardCard()}</div>${charCard()}<div class="section">${game}</div>
    <div data-slot="install" data-where="today">${installCard('today')}</div>`;
}

// The lock on her laptop (the sheet switches it; see "The lock on her laptop" in 00-core.js). On Today it always says
// where things stand; on a Done screen only on a day that needs the goal. Most of the words depend on how much it shuts:
// everything but this app (the full lock, from 11 December 2026) or YouTube and Roblox only.
// Not linked (a new login or Chrome profile, or its site data cleared): her work stays on this laptop and the sheet
// never sees it, so say so plainly on the welcome screen and in place of the lock card (added 10 December 2026)
function connectCard(where) {
  if (MODE !== 'student' || !COURSE || !COURSE.api || studentKey()) return '';
  const full = lockFull(), what = full ? 'the internet' : 'YouTube and Roblox';
  // under the full lock her email is shut too, and the join link lives there (11 December 2026)
  const mail = full ? ' If your email won\'t open because the internet is locked, ask Dad to open it for today from his parent page.' : '';
  return where === 'onboard'
    ? `<div class="card gate"><h2>🔗 Connect this laptop first</h2><p class="small">Open the join link from Dad (it's in your email) on this laptop, and your journey, XP and lessons come straight back. Without it, what you do here stays on this laptop and can't unlock ${what}.${mail}</p></div>`
    : `<div class="card gate"><h2>🔗 Connect this laptop</h2><p class="small">What you do here is saved on this laptop only, so on weekdays it can't unlock ${what}. Open the join link from Dad (it's in your email) once on this laptop, and everything you've done here carries over.${mail}</p></div>`;
}
function gateCard(where) {
  if (MODE !== 'student' || !S) return '';
  const unlinked = connectCard(where);
  if (unlinked) return unlinked;
  const t = today(), d = gateDay(t);
  if (!d) return '';
  const full = lockFull(), sh = d.sheet;
  if (d.free) {
    return where === 'today' ? `<div class="card quiet gate"><p class="small"><b>${full ? 'Everything is' : 'YouTube and Roblox are'} open all day today</b> (${d.free === 'Weekend' ? 'the weekend' : esc(d.free)}).</p></div>` : '';
  }
  const e = d.e, x = xpOn(t);
  if (!e.both && sh && sh.open && sh.setWhy === 'dad') {
    const at = sh.setAt ? Date.parse(sh.setAt) : 0;
    return `<div class="card gate open"><h2>🔓 Dad opened ${full ? 'everything' : 'YouTube and Roblox'} today</h2><p class="small">Open for the rest of today${at ? `, since ${fmtTime(at)}` : ''}. Your lessons still count for your streak and XP.</p></div>`;
  }
  if (!e.both) {
    const item = (ok, txt) => `<li><span class="gate-tick${ok ? ' ok' : ''}" aria-label="${ok ? 'done' : 'not yet'}">${ok ? '✓' : ''}</span><span class="grow">${txt}</span></li>`;
    const sess = e.nothing && !e.session ? item(true, 'No session needed today: nothing new is ready for you yet')
      : item(e.session, 'Finished a session: a lesson, practice, starting point, boss round or kitchen lab');
    return `<div class="card gate"><h2>🔒 ${full ? 'The internet is locked' : 'YouTube and Roblox'}</h2><p class="small">${full ? "Everything except Briar's Learning opens for the rest of today once you have:" : 'They unlock for the rest of today once you have:'}</p>
      <ul class="list small gate-list">${sess}${item(e.goal, `Reached your daily goal${e.goal ? '' : ` (${x} of ${GOAL} XP so far)`}`)}</ul>
      ${dayOff(t) ? `<p class="small muted" style="margin-top:8px">A day off keeps your streak safe, but ${full ? 'the internet still needs' : 'these still need'} both ticks.</p>` : ''}</div>`;
  }
  if (sh && sh.open) {
    const at = sh.setAt ? Date.parse(sh.setAt) : 0;
    return `<div class="card gate open"><h2>🔓 ${full ? 'Everything is open' : 'YouTube and Roblox are unlocked'}</h2><p class="small">Open for the rest of today${at ? `, since ${fmtTime(at)}` : ''}. Nice work.</p></div>`;
  }
  const m = syncMeta(), saved = !!(m.lastOk && (!m.dirtySince || m.lastOk >= m.dirtySince));
  const trouble = sh && sh.error && sh.earned;
  return `<div class="card gate wait"><h2>🔓 ${full ? 'Opening everything' : 'Unlocking YouTube and Roblox'}</h2><p class="small">${!saved ? 'Saving your goal to the sheet first. ' : ''}${trouble
    ? `The sheet could not reach the filter just now. It tries again every 10 minutes. If ${full ? 'websites are' : 'they are'} still locked in half an hour, tell Dad.`
    : `Give it a few minutes, then try ${full ? 'again' : 'YouTube or Roblox again'}.`}</p></div>`;
}

// Me: every reward Dad has set, and where she stands with each (repaints when the sheet sends the list)
function meRewardsCard() {
  if (!S || !REWARDS.length) return '';
  const tot = xpTotal(), lv = levelOf(tot).level;
  return `<div class="card"><h2>🎁 Rewards from Dad</h2><p class="small muted">Real ones. Reach the level, then tell Dad.</p><ul class="list">${rewardsSorted().map((r) => `<li><span class="when">Level ${r.level}</span><span class="grow small">${esc(r.what)}</span><span class="small">${r.given ? '✓ had it' : r.level <= lv ? '<b>earned: tell Dad</b>' : `${(levelStart(r.level) - tot).toLocaleString('en-NZ')} XP to go`}</span></li>`).join('')}</ul></div>`;
}
// Dad's next real reward, and any she has reached that he has not given yet (repaints when the sheet sends the list)
function rewardCard() {
  if (MODE !== 'student' || !S || !REWARDS.length) return '';
  const tot = xpTotal(), lv = levelOf(tot).level, list = rewardsSorted();
  const due = list.filter((r) => r.level <= lv && !r.given), next = list.find((r) => r.level > lv);
  if (!due.length && !next) return '';
  return `<div class="card reward-card">${due.length ? `<p><b>🎁 You've earned ${due.length === 1 ? 'a reward' : 'rewards'} from Dad:</b> ${due.map((r) => esc(r.what)).join(', ')}. Tell Dad!</p>` : ''}
    ${next ? `<p class="small"${due.length ? ' style="margin-top:6px"' : ''}><b>🎁 Next from Dad:</b> ${esc(next.what)} at level ${next.level}. ${(levelStart(next.level) - tot).toLocaleString('en-NZ')} XP to go.</p>` : ''}</div>`;
}

// The Install button shows only once Chrome or Edge has offered to install the app, so never in a copy that is
// already installed or in a browser that cannot install it. "Not now" hides it on Today for this laptop; Me keeps it.
function installCard(where) {
  if (!installEvt || MODE !== 'student') return '';
  if (where === 'today') {
    if (localStorage.getItem(LS.installLater)) return '';
    return `<div class="card quiet"><h2>Put Learning on your laptop</h2><p class="small">Install it and it gets its own icon and window, so it opens in one click like your other apps.</p>
      <div class="step-nav"><button class="btn small soft" data-action="install">Install</button><button class="btn small ghost" data-action="install-later">Not now</button></div></div>`;
  }
  return `<div class="card"><h2>Install the app</h2><p class="small muted">Gives Learning its own icon and window on this laptop, so it opens in one click.</p>
    <div class="step-nav"><button class="btn small soft" data-action="install">Install</button></div></div>`;
}

/* ---------------- first open: pick a journey and an avatar ---------------- */
function renderOnboard() {
  document.body.classList.add('onboard');
  ONB = ONB || { step: 0, theme: '', avatar: '' };
  let h = '';
  if (ONB.step === 0) {
    h = `${hello('Kia ora, Briar', 'This is your own learning app for maths and science: one short session a day, about 20 minutes.')}${connectCard('onboard')}
      <div class="card"><h2>First, pick your journey</h2><p class="small muted">Your year of lessons is drawn as a journey on the map. You can change it any time in Me.</p>
      <div class="themes">${Object.entries(THEMES).map(([k, th]) => `<button type="button" class="theme-card${ONB.theme === k ? ' on' : ''}" data-action="onb-theme" data-t="${k}">
        <span class="big emo">${th.icon}</span><b>${th.name}</b><p class="small muted" style="margin-top:4px">${th.blurb}</p></button>`).join('')}</div>
      <div class="step-nav"><button class="btn" data-action="onb-next" ${ONB.theme ? '' : 'disabled'}>Next →</button></div></div>`;
  } else if (ONB.step === 1) {
    const locked = UNLOCKS.filter((u) => u.kind === 'avatar');
    h = `${hello('Pick your avatar', 'It walks along your map and sits on your Me page.')}
      <div class="card"><div class="avatars">${STARTER_AVATARS.map((a) => `<button type="button" class="emo${ONB.avatar === a ? ' on' : ''}" data-action="onb-avatar" data-a="${a}">${a}</button>`).join('')}
        ${locked.map((u) => `<button type="button" class="emo" disabled title="Unlocks at level ${u.level}">${u.id}</button>`).join('')}</div>
      <p class="small muted" style="margin-top:10px">The faded ones unlock as you earn XP and level up.</p>
      <div class="step-nav"><button class="btn ghost" data-action="onb-back">←</button><button class="btn" data-action="onb-next" ${ONB.avatar ? '' : 'disabled'}>Next →</button></div></div>`;
  } else {
    h = `${hello('How it works', '')}
      <div class="card"><ul class="small">
        <li><b>Two starting points first</b>, one for maths and one for science. They are not tests. They find what you already know, so you skip it.</li>
        <li><b>One session on school days.</b> Maths on Monday, Wednesday and Friday. Science on Tuesday and Thursday. At the weekend it is a practice session.</li>
        <li><b>Over summer it is one session a day</b>, weekends too, until school starts on ${fmt(COURSE.cal.fullStart)}. Every lesson now gets you ahead.</li>
        <li><b>Your streak</b> counts the days you finish a session. Weekends, holidays and days off never break it.</li>
        <li><b>XP and levels.</b> Right answers, lessons and kitchen labs earn XP, and levels unlock new avatars, frames and colours.</li>
        <li><b>Stars on your map.</b> One for learning a lesson, more for remembering it when it comes back later.</li>
        <li><b>Dad can see how you are going.</b> If something doesn't make sense, use the link under any question to tell him.</li></ul>
      <div class="step-nav"><button class="btn ghost" data-action="onb-back">←</button><button class="btn" data-action="onb-done">Let's go</button></div></div>`;
  }
  app().innerHTML = h;
}

/* ---------------- the map: the year as a journey ---------------- */
function mapList() {
  return COURSE.lessons.slice().sort((a, b) => a.order - b.order).filter((l) => MAPF === 'both' || l.subject === MAPF);
}
function renderMap() {
  const th = theme(), list = mapList();
  const cols = window.innerWidth >= 760 ? 8 : 4;
  mapCols = cols;
  const gap = 96, rowH = 120, padX = 56, top = 110, bulge = 44;
  const W = padX * 2 + gap * (cols - 1);
  const at = (i) => { const r = Math.floor(i / cols), c = i % cols; return { x: padX + gap * (r % 2 ? cols - 1 - c : c), y: top + r * rowH, r }; };
  const pts = list.map((l, i) => Object.assign({ l }, at(i)));
  const end = at(list.length), H = end.y + 90;
  const pathTo = (k) => {
    let d = `M${padX} ${top - 70} L${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i <= k && i <= pts.length; i++) {
      const p = i < pts.length ? pts[i] : end, q = pts[i - 1];
      if (q.r === p.r) d += ` L${p.x} ${p.y}`;
      else { const ox = q.x + (q.r % 2 ? -bulge : bulge); d += ` C${ox} ${q.y} ${ox} ${p.y} ${p.x} ${p.y}`; }
    }
    return d;
  };
  const firstOpen = list.findIndex((l) => !isLearnt(l.id));
  const doneTo = firstOpen === -1 ? list.length : firstOpen;
  const next = { maths: nextLesson('maths'), science: nextLesson('science') };
  const tp = todayPlan();
  const pinId = tp.lesson || (next.maths || next.science || {}).id;
  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(th.journey)}: your lessons as a journey">`;
  svg += `<path class="map-path" d="${pathTo(list.length)}"/>`;
  if (doneTo > 0) svg += `<path class="map-path-done" d="${pathTo(doneTo - 1)}"/>`;
  // decorations in the turns between rows
  for (let r = 0; r < Math.floor((list.length) / cols); r++) {
    const side = r % 2 ? -1 : 1, x = (side > 0 ? padX + gap * (cols - 1) : padX) + side * 14;
    svg += `<text class="map-emoji emo" style="font-size:17px" x="${x}" y="${top + r * rowH + rowH / 2 + 2}">${th.marks[r % th.marks.length]}</text>`;
  }
  svg += `<g><text class="map-emoji emo" x="${padX}" y="${top - 78}">${th.icon}</text><text class="map-label" x="${padX + 74}" y="${top - 73}">${esc(th.start)}</text></g>`;
  svg += `<g><text class="map-emoji emo" style="font-size:34px" x="${end.x}" y="${end.y}">${th.endIcon}</text><text class="map-label" x="${end.x}" y="${end.y + 36}">${esc(th.end)}</text></g>`;
  let lastMonth = '';
  for (const { l, x, y } of pts) {
    const learnt = isLearnt(l.id, S), mo = l.planDate.slice(0, 7);
    if (mo !== lastMonth) { svg += `<text class="map-month" text-anchor="middle" x="${x}" y="${y - 38}">${MONTHS[Number(mo.slice(5)) - 1]}</text>`; lastMonth = mo; }
    const isNext = next[l.subject] && next[l.subject].id === l.id;
    const cls = `node ${l.subject} ${isDone(l.id) ? 'done' : isKnown(l.id) ? 'known' : l.ready ? 'todo' : 'soon'}${isNext ? ' next' : ''}${needsPolish(l.id) ? ' dull' : ''}`;
    const ic = l.kind === 'lab' ? '🧪' : (l.subject === 'maths' ? 'M' : 'S') + lessonNo(l.id);
    const s = learnt ? stars(l.id) : 0;
    svg += `<g class="${cls}" data-action="node" data-id="${l.id}" tabindex="0" role="button" aria-label="${esc(l.title)}${learnt ? `, ${s} stars` : ''}">
      <circle class="c" cx="${x}" cy="${y}" r="24"/><text class="ic${l.kind === 'lab' ? ' emo' : ''}" x="${x}" y="${y}">${ic}</text>
      ${learnt ? `<text class="st" x="${x}" y="${y + 43}">${[1, 2, 3].map((k) => (k <= s ? '★' : '<tspan class="no">★</tspan>')).join('')}</text>` : ''}
      ${kept(l.id) ? `<text class="crown emo" x="${x - 21}" y="${y - 17}">👑</text>` : needsPolish(l.id) ? `<text class="crown emo" x="${x - 21}" y="${y - 17}">✨</text>` : ''}</g>`;
  }
  const pp = pts.find((p) => p.l.id === pinId);
  if (pp) svg += `<g transform="translate(${pp.x + 25} ${pp.y - 27})" pointer-events="none"><g class="avatar-pin"><circle r="17" style="fill:var(--panel);stroke:var(--accent);stroke-width:3"/><text class="map-emoji emo" style="font-size:19px" y="1">${esc(S.profile.avatar || th.icon)}</text></g></g>`;
  svg += '</svg>';
  const all = COURSE.lessons, learntN = all.filter((l) => isLearnt(l.id)).length, starN = all.reduce((a, l) => a + stars(l.id), 0);
  app().innerHTML = `${hello(esc(th.journey), `${learntN} of ${all.length} lessons learnt · ${starN} stars`)}
    <div class="toggle-row" style="margin:0 0 12px">${[['both', 'Both'], ['maths', 'Maths'], ['science', 'Science']].map(([k, n]) => `<button type="button" class="${MAPF === k ? 'on' : ''}" data-action="map-filter" data-f="${k}">${n}</button>`).join('')}</div>
    <div class="map-wrap">${svg}</div>
    <div class="map-key"><span><svg width="14" height="14"><circle cx="7" cy="7" r="6" style="fill:var(--maths)"/></svg>maths</span><span><svg width="14" height="14"><circle cx="7" cy="7" r="6" style="fill:var(--science)"/></svg>science</span>
      <span>pale: known from the starting point</span><span>dashed: still being written</span><span>★ remembered in reviews</span><span class="emo">👑</span><span>kept for a month</span><span class="emo">✨</span><span>worth a polish</span></div>
    <p class="small muted">Tap any lesson to see it. Stars: one for learning it, a second when you remember it in a review, a third when it is still there a week later.</p>`;
  const pin = document.querySelector('.avatar-pin');
  if (pin && pp && pp.y > 500) pin.scrollIntoView({ block: 'center' });
}
function openNode(id) {
  const l = META[id], u = unitOf(id), r = S.review[id];
  const nx = nextLesson(l.subject), isNext = !!(nx && nx.id === id), learnt = isLearnt(id);
  let state = '';
  if (isDone(id)) state = `Learnt on ${fmt(S.lessons[id].date, true)}.`;
  else if (isKnown(id)) state = 'You already knew this one from your starting point.';
  else if (!l.ready) state = 'Still being written. It will be ready before you get to it.';
  else if (isNext) state = `Your next ${SUBJ[l.subject].toLowerCase()} lesson.`;
  else state = `Comes after ${esc(nx ? nx.title : 'the lessons before it')}.`;
  let rv = '';
  if (learnt && r) rv = r.due && r.due <= today() ? 'Due for a review: it comes up in your next warm-up or practice.' : `Next review: ${fmt(r.due)}.`;
  const btns = [];
  if (isNext && l.ready && placementDue(l.subject) === null) btns.push(`<button class="btn" data-action="start-lesson" data-id="${id}">Start this lesson</button>`);
  if (learnt && l.ready) btns.push(`<button class="btn soft" data-action="polish" data-id="${id}">Practise this (3 questions)</button>`);
  if (isDone(id) && l.ready) btns.push(`<button class="btn ghost" data-action="redo" data-id="${id}">Do the whole lesson again</button>`);
  if (l.kind === 'lab' && learnt && l.ready && !(S.labs[id] && S.labs[id].done)) btns.push(`<button class="btn soft" data-action="lab-open" data-id="${id}">Do the kitchen lab</button>`);
  const sh = document.getElementById('sheet');
  sh.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-label="${esc(l.title)}">
    <div class="row between"><span class="small muted"><span class="subj ${l.subject}"></span> ${SUBJ[l.subject]} · lesson ${lessonNo(id)}</span><button class="back" data-action="sheet-close">✕ Close</button></div>
    <h2 style="margin-top:6px">${esc(l.title)}</h2>
    <p class="small muted">${esc(plain(u.title))} · planned for ${fmt(l.planDate, true)}</p>
    ${learnt ? `<div style="margin-top:8px">${starsHTML(stars(id))}${kept(id) ? ' <span class="emo">👑</span>' : ''}</div>` : ''}
    <p style="margin-top:8px">${state}</p>${rv ? `<p class="small muted">${rv}</p>` : ''}
    ${needsPolish(id) ? '<p class="small" style="margin-top:6px"><span class="emo">✨</span> This one slipped a little in a review. A quick practice brings it back.</p>' : ''}
    ${btns.length ? `<div class="step-nav col">${btns.join('')}</div>` : ''}</div>`;
  sh.hidden = false;
  const f = sh.querySelector('.btn') || sh.querySelector('.back');
  if (f) f.focus({ preventScroll: true });
}
function closeSheet() { const sh = document.getElementById('sheet'); sh.hidden = true; sh.innerHTML = ''; }

/* ---------------- the plan for the year ---------------- */
function periods() {
  const c = COURSE.cal, h = c.holidays, out = [{ kind: 'summer', label: 'Summer holidays', from: c.summer.from, to: addDays(c.fullStart, -1) }];
  let from = c.fullStart, n = 1;
  for (const hol of h) {
    if (hol.from > c.planEnd) break;
    out.push({ kind: 'term', label: `Term ${n++}`, from, to: addDays(hol.from, -1) });
    out.push({ kind: 'holiday', label: hol.label, from: hol.from, to: hol.to });
    from = addDays(hol.to, 1);
  }
  out.push({ kind: 'term', label: `Term ${n}`, from, to: c.planEnd });
  return out;
}
function renderPlan() {
  const t = today(), info = streakInfo(), tp = todayPlan();
  const per = periods();
  // the year at a glance
  const first = parseISO(COURSE.cal.summer.from), months = [];
  for (let i = 0; i < 13; i++) months.push(new Date(first.getFullYear(), first.getMonth() + i, 1));
  const kindOn = (d) => { const p = per.find((x) => d >= x.from && d <= x.to); return p ? p.kind : 'after'; };
  const bars = months.map((m) => {
    const dim = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), segs = [];
    for (let day = 1; day <= dim; day++) {
      const k = kindOn(isoDate(new Date(m.getFullYear(), m.getMonth(), day)));
      const lastSeg = segs[segs.length - 1];
      if (lastSeg && lastSeg.k === k) lastSeg.n++; else segs.push({ k, s: day - 1, n: 1 });
    }
    const now = isoDate(m).slice(0, 7) === t.slice(0, 7);
    return `<div class="b${now ? ' now' : ''}" title="${MONTHS_LONG[m.getMonth()]} ${m.getFullYear()}">${segs.filter((s) => s.k !== 'after').map((s) => `<i class="${s.k === 'summer' ? 'sum' : s.k === 'holiday' ? 'hol' : ''}" style="left:${(100 * s.s) / dim}%;width:${(100 * s.n) / dim}%"></i>`).join('')}</div>`;
  }).join('');
  const labels = months.map((m) => `<span class="m">${MONTHS[m.getMonth()].slice(0, 1)}</span>`).join('');
  const year = `<div class="year" style="grid-template-columns:repeat(13,1fr)">${labels}${bars}</div>
    <div class="legend tiny muted"><span><span class="sd" style="background:var(--accent)"></span>school term: a session each school day</span><span><span class="sd" style="background:var(--f-yellow)"></span>holidays: light, optional</span><span><span class="sd" style="background:var(--f-orange)"></span>summer: optional</span></div>`;
  // where she is against the plan
  const where = ['maths', 'science'].map((s) => {
    const x = subjStats(s);
    return `<div class="subject-row"><b><span class="subj ${s}"></span> ${SUBJ[s]}</b><div class="bar ${s}"><i style="width:${Math.round((100 * x.learnt) / x.total)}%"></i></div><span class="small">${x.learnt} of ${x.total}</span></div>
      <p class="tiny muted" style="margin:4px 0 0 106px">${t < COURSE.cal.fullStart ? (x.learnt ? `${plural(x.learnt, 'lesson')} ahead before term starts` : 'The plan starts in February') : onPlan(x.diff)}${x.known ? ` · ${x.known} known from the starting point` : ''}</p>`;
  }).join('');
  // this week, day by day
  const q = { maths: subjLessons('maths').filter((l) => !isLearnt(l.id)), science: subjLessons('science').filter((l) => !isLearnt(l.id)) };
  const ws = weekStart(t), wk = [];
  const what = (r) => (r.kind === 'lesson' ? `${SUBJ[r.subject]}: ${esc(lessonTitle(r.lesson))}` : r.kind === 'start' ? `${SUBJ[r.subject]} starting point` : r.kind === 'practice' ? 'Practice' : r.kind === 'boss' ? 'Boss round' : r.kind === 'lab' ? 'Kitchen lab' : 'Nothing written yet: counted');
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i), di = dayInfo(d), stt = dayState(d, S, info, t);
    let w = '';
    if (stt === 'done') w = S.log.filter((r) => r.date === d && r.counts).map(what).join(' · ');
    else if (stt === 'off') w = 'Day off';
    else if (di.kind === 'term') {
      if (d < t) w = 'Missed';
      else if (d === t && tp.kind === 'start') w = `${SUBJ[tp.subject]} starting point`;
      else {
        const s = d === t && tp.subject ? tp.subject : di.subject, l = q[s].shift();
        w = l ? `${SUBJ[s]}: ${esc(l.title)}${l.ready ? '' : ' (being written)'}` : `${SUBJ[s]}: practice`;
      }
    } else w = di.kind === 'weekend' ? 'Practice session' : `${esc(di.label)}${di.light && d >= t ? ': an optional short session' : ''}`;
    wk.push(`<li><span class="day">${fmt(d)}</span><span class="grow small">${w}</span>${d === t ? '<span class="chip acc">today</span>' : ''}</li>`);
  }
  // terms and holidays
  const perRows = per.map((p) => {
    const ls = COURSE.lessons.filter((l) => l.planDate >= p.from && l.planDate <= p.to);
    const m = ls.filter((l) => l.subject === 'maths').length, sc = ls.length - m;
    const now = t >= p.from && t <= p.to;
    return `<li${now ? ' style="font-weight:700"' : ''}><span class="day">${p.label}</span><span class="grow small">${fmtDM(p.from)} to ${fmtDM(p.to)}${p.kind === 'term' ? ` · ${m} maths and ${sc} science lessons` : ' · optional, light'}</span>${now ? '<span class="chip acc">now</span>' : ''}</li>`;
  }).join('');
  // units in the order they come
  const units = COURSE.units.map((u) => {
    const ls = COURSE.lessons.filter((l) => l.unit === u.id);
    const ds = ls.map((l) => l.planDate).sort();
    return { u, ls, from: ds[0], to: ds[ds.length - 1] };
  }).filter((x) => x.ls.length).sort((a, b) => a.from.localeCompare(b.from));
  const unitRows = units.map(({ u, ls, from, to }) => {
    const n = ls.filter((l) => isLearnt(l.id)).length;
    const mfrom = MONTHS[parseISO(from).getMonth()], mto = MONTHS[parseISO(to).getMonth()];
    return `<div class="unit-row"><div><b><span class="subj ${u.subject}"></span> ${esc(plain(u.title))}</b><div class="tiny muted">${mfrom === mto ? mfrom : `${mfrom} to ${mto}`} · ${plural(ls.length, 'lesson')}</div></div>
      <span class="small muted">${n} of ${ls.length}</span>
      <div class="mini">${ls.map((l) => `<i class="${isDone(l.id) ? 'done' : isKnown(l.id) ? 'known' : l.ready ? 'ready' : ''}" title="${esc(l.title)}"></i>`).join('')}</div></div>`;
  }).join('');
  const lastDate = COURSE.lessons.map((l) => l.planDate).sort().pop();
  app().innerHTML = `${hello('Your year', 'Cambridge Lower Secondary maths and science: Stage 7 first, then Stage 8 through 2027.')}
    <div class="card"><h2>The year at a glance</h2>${year}</div>
    <div class="card"><h2>Where you are</h2>${where}</div>
    <div class="card"><h2>This week</h2><ul class="list week-plan">${wk.join('')}</ul></div>
    <div class="card"><h2>Terms and holidays</h2><ul class="list week-plan">${perRows}</ul>
      <p class="small muted" style="margin-top:8px">The last lessons are planned for ${fmt(lastDate, true)}. After that it is review and boss rounds until the summer holidays.</p></div>
    <div class="card"><h2>Units</h2><p class="small muted">Each square is a lesson: filled when learnt, outlined when it is ready for you.</p>${unitRows}</div>
    <div class="card quiet"><h2>2028</h2><p class="small">Stage 9 maths and science, the last stage of Cambridge Lower Secondary, for your Year 9. That plan gets made once this year is done, starting from where you are by then.</p></div>`;
}

/* ---------------- Me: avatar, locker, settings, history ---------------- */
function renderMe() {
  const tot = xpTotal(), lv = levelOf(tot), th = theme(), m = syncMeta();
  const own = (u) => u.level <= lv.level;
  const avatars = STARTER_AVATARS.map((a) => ({ kind: 'avatar', id: a, name: '', level: 1 })).concat(UNLOCKS.filter((u) => u.kind === 'avatar'));
  const frames = [{ kind: 'frame', id: '', name: 'No frame', level: 1 }].concat(UNLOCKS.filter((u) => u.kind === 'frame'));
  const colours = [{ kind: 'colour', id: '', name: `${th.name} colour`, level: 1 }].concat(UNLOCKS.filter((u) => u.kind === 'colour'));
  const cur = { avatar: S.profile.avatar || th.icon, frame: S.profile.frame || '', colour: S.profile.colour || '' };
  const item = (u) => {
    const ic = u.kind === 'avatar' ? `<span class="ic emo">${u.id}</span>`
      : u.kind === 'frame' ? `<span class="avatar${u.id ? ' f-' + u.id : ''}" style="width:40px;height:40px;font-size:22px"><span class="emo">${esc(cur.avatar)}</span></span>`
      : `<span class="sw" style="background:${u.id || th.accent}"></span>`;
    return `<button type="button" class="lock-item${own(u) ? '' : ' locked'}${cur[u.kind] === u.id ? ' on' : ''}" data-action="equip" data-kind="${u.kind}" data-id="${esc(u.id)}" ${own(u) ? '' : 'disabled'}>
      ${ic}<div class="tiny" style="margin-top:4px">${esc(u.name)}${own(u) ? '' : `${u.name ? '<br>' : ''}Level ${u.level}`}</div></button>`;
  };
  const syncTxt = !COURSE.api ? 'Your progress is saved on this laptop. The progress sheet is not connected yet.'
    : !studentKey() ? 'Your progress is saved on this laptop only. Open the join link from Dad once to connect it.'
    : m.lastOk ? `Saved to the progress sheet ${ago(m.lastOk)}.${m.dirtySince && m.dirtySince > m.lastOk ? ' Newer changes are waiting to be saved.' : ''}` : 'Not saved to the sheet yet.';
  const kinds = { lesson: 'Lesson', start: 'Starting point', practice: 'Practice', boss: 'Boss round', lab: 'Kitchen lab', polish: 'Practice', fluency: 'Times tables', arcade: 'Comet Patrol', teach: 'Taught it back', dad: 'Challenged Dad', goal: 'Daily goal' };
  const hist = (S.log || []).filter((x) => kinds[x.kind] && (x.done || !['lesson', 'start', 'practice', 'boss', 'polish', 'lab'].includes(x.kind))).slice(-12).reverse().map((x) => {
    const d = x.kind === 'lesson' || x.kind === 'polish' || x.kind === 'lab' || x.kind === 'teach' ? esc(lessonTitle(x.lesson)) : x.kind === 'start' ? SUBJ[x.subject] : x.kind === 'fluency' ? `${x.right} of ${x.n} right first time${x.timed ? `, ${mmss(x.secs)}` : ''}` : x.kind === 'arcade' ? `score ${(x.score || 0).toLocaleString('en-NZ')}, wave ${x.wave}` : x.kind === 'dad' ? `Dad got ${x.dad} of ${x.of}` : x.total ? `${x.right} of ${x.total} right` : '';
    return `<li><span class="when">${fmtDM(x.date)}</span><span class="grow small"><b>${kinds[x.kind]}</b>${d ? ` · ${d}` : ''}</span><span class="small" style="color:var(--gold);font-weight:700">+${x.xp || 0}</span></li>`;
  }).join('');
  const offs = (S.profile.daysOff || []).filter((d) => d >= COURSE.cal.fullStart || d >= addDays(today(), -60));
  app().innerHTML = `<section class="hello">${avatarHTML(S, 72)}<div><h1>${esc(S.profile.name || 'Briar')}</h1><p class="sub">Level ${lv.level} · ${tot} XP</p></div></section>
    <div class="card"><div class="bar gold"><i style="width:${Math.round((100 * lv.into) / lv.need)}%"></i></div><p class="small muted" style="margin-top:6px">${lv.need - lv.into} XP to level ${lv.level + 1}.</p></div>
    ${charCard()}
    <div class="card"><h2>Your locker</h2><p class="small muted">Everything here is earned with XP. Tap one to use it.</p>
      <h3>Avatars</h3><div class="locker">${avatars.map(item).join('')}</div>
      <h3>Frames</h3><div class="locker">${frames.map(item).join('')}</div>
      <h3>Colours</h3><div class="locker">${colours.map(item).join('')}</div></div>
    <div data-slot="me-rewards">${meRewardsCard()}</div>
    <div class="card"><h2>Your journey</h2><div class="themes">${Object.entries(THEMES).map(([k, x]) => `<button type="button" class="theme-card${S.profile.theme === k ? ' on' : ''}" data-action="set-theme" data-t="${k}"><span class="big emo">${x.icon}</span><b>${x.name}</b></button>`).join('')}</div></div>
    <div class="card"><h2>Read aloud</h2><p class="small muted">Adds a "Read to me" button to lessons and questions. Handy when your eyes are tired.</p>
      <div class="toggle-row"><button type="button" class="${S.profile.readAloud ? '' : 'on'}" data-action="read-aloud" data-v="0">Off</button><button type="button" class="${S.profile.readAloud ? 'on' : ''}" data-action="read-aloud" data-v="1">On</button>
      ${S.profile.readAloud ? '<button type="button" data-action="say-test">Test it</button>' : ''}</div></div>
    <div class="card"><h2>Saving</h2><p class="small">${syncTxt}</p>${COURSE.api && studentKey() ? '<div class="step-nav"><button class="btn small soft" data-action="sync-now">Save now</button></div>' : ''}</div>
    <div data-slot="install" data-where="me">${installCard('me')}</div>
    ${helpCard(S, false)}
    ${hist ? `<div class="card"><h2>Recently</h2><ul class="list">${hist}</ul></div>` : ''}
    ${offs.length ? `<div class="card quiet"><p class="small">Days off: ${offs.map((d) => fmtDM(d)).join(', ')}.</p></div>` : ''}`;
}
const sayTest = () => {
  if (!('speechSynthesis' in window)) return toast('This browser cannot read aloud.');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance('Kia ora Briar. This is how questions will sound.');
  u.voice = pickVoice();
  u.rate = 0.95; speechSynthesis.speak(u);
};

/* ---------------- the parent view (Dad's link) ---------------- */
function renderParent() {
  document.body.classList.add('parent');
  if (!COURSE.api) {
    app().innerHTML = `${hello("Briar's learning", 'Parent view')}<div class="card"><h2>Not connected yet</h2><p class="small">The progress sheet is not connected to the app yet. Once it is, Briar's progress shows here and this page keeps itself up to date.</p></div>`;
    return;
  }
  const cached = parentData || (() => { try { return JSON.parse(localStorage.getItem(LS.parentCache)); } catch (e) { return null; } })();
  if (!cached) { app().innerHTML = '<p class="loading">Loading Briar\'s progress…</p>'; return; }
  const st = loadedState(cached.state);
  const synced = cached.syncedAt ? Date.parse(cached.syncedAt) : 0;
  const stale = cached.fetchedAt && Date.now() - cached.fetchedAt > 15 * 60000;
  app().innerHTML = `${hello(`${esc(st.profile.name || 'Briar')}'s learning`, `Parent view · ${fmt(today())}`)}
    <div class="card quiet small">${hasProgress(cached.state) ? `Last saved from Briar's laptop <b>${ago(synced)}</b>${synced ? ` (${fmt(isoDate(new Date(synced)))} ${fmtTime(synced)})` : ''}.` : "Connected, but nothing from Briar's laptop yet. Her progress shows here after her first session with the app linked."}
      ${stale ? `<br><span class="chip warn" style="margin-top:6px">Could not refresh since ${fmtTime(cached.fetchedAt)}</span>` : `<br><span class="muted">Checked ${ago(cached.fetchedAt)}. This page updates itself every few minutes.</span>`}
      <div class="row" style="margin-top:10px"><button class="btn small soft" data-action="parent-refresh">Refresh now</button></div></div>
    ${parentGateCard(st, cached.gate)}
    ${parentRewardsCard(st, cached.rewards || [])}
    ${hasProgress(cached.state) ? charParentCard(st) : ''}
    ${hasProgress(cached.state) ? parentBody(st) : ''}`;
}
// the lock as the sheet last set it, and as NextDNS itself last reported it, so a change by hand shows; Dad's buttons
function parentGateCard(st, g) {
  if (!g || !g.on) return '';
  const t = g.day || today(), d = gateDay(t, st, g), e = d.e, sh = d.sheet, full = lockFull(g);
  const when = (iso) => { const ts = Date.parse(iso); return isoDate(new Date(ts)) === today() ? fmtTime(ts) : `${fmt(isoDate(new Date(ts)))} ${fmtTime(ts)}`; };
  const waived = e.nothing && !e.session; // nothing was ready for her to do today, so the goal alone opens it
  const sofar = `So far today: ${waived ? '' : `${e.session ? 'a session done' : 'no session yet'}, `}${xpOn(t, st)} of ${GOAL} XP.`;
  let now, btn = '';
  if (d.free) now = `<b>Open all day today</b> (${d.free === 'Weekend' ? 'the weekend' : esc(d.free)}).`;
  else if (sh && sh.open && sh.setWhy === 'dad' && !e.both) {
    now = `<b>Open because you opened it for today</b>${g.dadAt ? ` at ${when(g.dadAt)}` : ''}. She has not earned it yet. ${sofar}`;
    btn = '<button class="btn small soft" data-action="parent-undo">Lock it again</button>';
  } else if (sh && sh.open) now = sh.earned || e.both ? `<b>Unlocked</b>${sh.setAt ? ` at ${when(sh.setAt)}` : ''}, after ${waived ? 'her daily goal (nothing new was ready for her to do today, so no session was needed)' : 'her session and daily goal'}.` : '<b>Still open from earlier.</b> The sheet locks it again at its next check, within 10 minutes.';
  else if (e.both) now = '<b>Earned today.</b> The sheet is unlocking it now.';
  else if (waived) now = `<b>Locked</b> until she reaches her daily goal. Nothing new was ready for her to do today, so no session is needed. ${sofar}`;
  else now = `<b>Locked</b> until she finishes a session and reaches her daily goal. ${sofar}`;
  if (!d.free && !(sh && sh.open) && !e.both) btn = '<button class="btn small soft" data-action="parent-open">Open it for today</button>';
  if (!d.free && dayOff(t, st)) now += ' She marked today as a day off: that keeps her streak, but does not open it.';
  const everyDay = (g.days || [1, 2, 3, 4, 5]).length >= 7;
  const coming = Object.keys(g.freeDays || {}).filter((x) => x > t && (g.days || [1, 2, 3, 4, 5]).includes(isoWd(x))).sort().slice(0, 4)
    .map((x) => `${fmt(x)} (${esc(g.freeDays[x])})`);
  const ids = g.services || Object.keys(GATE_NAMES), live = g.live && g.live.svc;
  const tl = g.live && typeof g.live.tlds === 'number' ? g.live.tlds : null;
  const liveTxt = live ? ids.map((id) => `${GATE_NAMES[id] || id} ${live[id] ? 'blocked' : 'open'}`).join(', ')
    + (tl === null ? '' : tl ? `, and every other website except the allowlist (${tl.toLocaleString('en-NZ')} top-level domains blocked)` : ', and no other websites blocked') : '';
  const lockedNow = !!(sh && !sh.open);
  const byHand = !!(live && sh && (ids.some((id) => !!live[id] !== lockedNow) || (tl !== null && (tl > 0) !== (lockedNow && g.setMode === 'full'))));
  const mode = `<div class="toggle-row" style="margin-top:10px"><button type="button" class="${full ? 'on' : ''}" data-action="parent-mode" data-m="full"${full ? ' disabled' : ''}>Lock everything but the app</button><button type="button" class="${full ? '' : 'on'}" data-action="parent-mode" data-m="services"${full ? '' : ' disabled'}>YouTube and Roblox only</button></div>`;
  return `<div class="card section"><h2>${full ? 'The lock on her laptop' : 'YouTube and Roblox'}</h2><p class="small">${now}</p>
    ${btn ? `<div class="row" style="margin-top:10px">${btn}</div>` : ''}
    ${liveTxt ? `<p class="small muted" style="margin-top:8px">NextDNS right now: ${liveTxt} (checked ${ago(Date.parse(g.live.at))}).${byHand ? ' That differs from what the sheet set, so it was changed by hand in NextDNS. It stays that way until midnight.' : ''}</p>` : ''}
    ${g.error ? `<p class="small" style="margin-top:6px"><span class="chip warn">Problem</span> Could not reach NextDNS at ${when(g.error.at)}: ${esc(g.error.msg)}. The sheet tries again every 10 minutes.</p>` : ''}
    ${g.tz && g.tz !== 'Pacific/Auckland' ? `<p class="small muted" style="margin-top:6px">Her laptop is on ${esc(g.tz)} time, so her day starts and ends at midnight there.</p>` : ''}
    <p class="small" style="margin-top:12px"><b>What it locks</b></p>${mode}
    <details class="how"><summary>How it works</summary><p>${everyDay ? 'Every day, weekends included' : 'Monday to Friday'}, ${full ? "every website except Briar's Learning is blocked on her laptop" : 'YouTube and Roblox are blocked on her laptop'} from midnight until she finishes a session (a lesson, practice, starting point, boss round or kitchen lab) and reaches her daily goal of ${GOAL} XP. Then ${full ? 'everything opens' : 'they open'} for the rest of the day. If nothing new is ready for her to do, the daily goal alone opens it (times tables get her there). ${everyDay ? `Only the days off set in the sheet are open all day${coming.length ? `; the next ones are ${coming.join(', ')}` : ''}` : `Weekends and public holidays are open all day${coming.length ? `; the next weekday ones are ${coming.join(', ')}` : ''}`}. A day she marks off keeps her streak but does not open it.</p>
      <p>Open it for today lasts until midnight; Lock it again undoes it, unless she has earned it by then. ${full ? 'To keep one site open all the time (WhatsApp, say), add it to the allowlist in NextDNS: my.nextdns.io, then Briar\'s laptop, then Allowlist. ' : ''}A block or unblock you make by hand in NextDNS stays until midnight, except that earning the unlock still opens it; the allowlist stays as you leave it. Allow a few minutes after any change for her laptop to catch up.</p></details></div>`;
}
// Dad's real rewards: what, at which level, when she reached it and whether he has given it
function parentRewardsCard(st, list) {
  const tot = xpTotal(st), lv = levelOf(tot).level, rs = rewardsSorted(list);
  const byDay = {};
  (st.log || []).forEach((x) => { byDay[x.date] = (byDay[x.date] || 0) + (x.xp || 0); });
  const sessDays = [...new Set((st.log || []).filter((x) => x.counts && x.kind !== 'auto').map((x) => x.date))];
  const avg = sessDays.length ? Math.round(sessDays.reduce((a, dd) => a + byDay[dd], 0) / sessDays.length) : 0;
  const rows = rs.map((r) => {
    const on = r.level <= lv ? levelReachedOn(r.level, st) : null;
    const status = r.given ? `Given ${fmtDM(r.given)}` : r.level <= lv ? `<b>Reached${on ? ` ${fmtDM(on)}` : ''}</b>, not given yet` : `${(levelStart(r.level) - tot).toLocaleString('en-NZ')} XP to go`;
    return `<li class="reward-row"><span class="grow small"><b>Level ${r.level}:</b> ${esc(r.what)}<br><span class="muted">${status}</span></span>
      <span class="row">${r.level <= lv ? `<button class="btn small soft" data-action="reward-given" data-id="${esc(r.id)}">${r.given ? 'Mark not given' : 'Mark as given'}</button>` : ''}<button class="btn small ghost" data-action="reward-del" data-id="${esc(r.id)}">Remove</button></span></li>`;
  }).join('');
  const opts = Array.from({ length: 25 }, (_, i) => lv + 1 + i).map((L) => {
    const to = levelStart(L) - tot;
    return `<option value="${L}">Level ${L}: ${to.toLocaleString('en-NZ')} XP to go${avg ? ` (about ${plural(Math.max(1, Math.ceil(to / avg)), 'day')})` : ''}</option>`;
  }).join('');
  return `<div class="card section"><h2>🎁 Real rewards</h2>
    <p class="small">Something real at a level, such as a movie night pick. She sees the next one on her Today page and gets a cheer when she reaches it. She is on level ${lv} with ${tot.toLocaleString('en-NZ')} XP.${avg ? ` Her days with a session have brought ${avg} XP on average (${plural(sessDays.length, 'day')} so far), which the level list uses to say about how many such days each level is away.` : ''}</p>
    ${rows ? `<ul class="list" style="margin-top:8px">${rows}</ul>` : '<p class="small muted" style="margin-top:8px">None yet.</p>'}
    <div class="reward-add"><input id="reward-what" type="text" maxlength="80" autocomplete="off" placeholder="Such as: movie night pick" aria-label="The reward"><select id="reward-level" aria-label="At which level">${opts}</select><button class="btn small" data-action="reward-add">Add</button></div></div>`;
}
// Dad's buttons send these with the parent key; the answer brings the lock and the rewards back
async function parentPost(body, okMsg) {
  try {
    const j = await api('POST', Object.assign({ k: parentKey() }, body));
    if (!j.ok) throw new Error(j.error || 'not saved');
    if (parentData) {
      if ('gate' in j) parentData.gate = j.gate;
      if (Array.isArray(j.rewards)) parentData.rewards = j.rewards;
      parentData.fetchedAt = Date.now();
      localStorage.setItem(LS.parentCache, JSON.stringify(parentData));
      renderParent();
    } else await parentFetch();
    toast(okMsg);
  } catch (e) {
    toast(navigator.onLine ? `Could not save that just now: ${e.message || e}` : 'Offline just now. Try again when you are back online.');
    renderParent(); // puts the armed button's own words back
  }
}
const parentRewards = () => ((parentData || (() => { try { return JSON.parse(localStorage.getItem(LS.parentCache)); } catch (e) { return null; } })() || {}).rewards || []);
function rewardAdd() {
  const what = ((document.getElementById('reward-what') || {}).value || '').replace(/\s+/g, ' ').trim();
  const level = Number((document.getElementById('reward-level') || {}).value);
  if (!what) return toast('Type the reward first, such as movie night pick.');
  return parentPost({ a: 'rewards', rewards: parentRewards().concat([{ id: uid(), what: what.slice(0, 80), level }]) }, `Added: ${what.slice(0, 80)}, at level ${level}.`);
}
function loadedState(raw) {
  const b = blankState(), s = raw || {};
  return Object.assign(b, s, { profile: Object.assign(b.profile, s.profile || {}), place: Object.assign(b.place, s.place || {}) });
}
function parentBody(st) {
  const t = today(), info = streakInfo(st), lv = levelOf(xpTotal(st));
  const wkFrom = weekStart(t), wkLog = (st.log || []).filter((x) => x.counts && x.date >= wkFrom);
  const wkDays = new Set(wkLog.map((x) => x.date)).size;
  let planned = 0; for (let i = 0; i < 5; i++) if (plannedDay(addDays(wkFrom, i), st)) planned++;
  const learntAll = COURSE.lessons.filter((l) => isLearnt(l.id, st)).length;
  const subj = ['maths', 'science'].map((s) => {
    const x = subjStats(s, st, t), nx = x.next;
    const buffer = subjLessons(s).filter((l) => l.ready && !isLearnt(l.id, st)).length;
    return `<div class="subject-row"><b><span class="subj ${s}"></span> ${SUBJ[s]}</b><div class="bar ${s}"><i style="width:${Math.round((100 * x.learnt) / x.total)}%"></i></div><span class="small">${x.learnt} of ${x.total}</span></div>
      <p class="small" style="margin:6px 0 0">${t < COURSE.cal.fullStart ? 'Plan starts 1 February.' : `Against the plan: <b>${onPlan(x.diff)}</b>.`} ${x.known ? `${x.known} known from the starting point.` : ''}</p>
      <p class="small muted" style="margin:2px 0 12px">Next: ${nx ? `${esc(nx.title)} (${nx.id}) ${nx.ready ? '' : '<span class="chip warn">not written yet</span>'}` : 'all done'} · ${plural(buffer, 'written lesson')} ready ahead of her.</p>`;
  }).join('');
  const startRows = ['maths', 'science'].map((s) => parts(s).map((pt, i) => {
    const rec = partRec(s, i, st);
    if (!rec || !rec.done) return `<li><span class="grow small"><b>${SUBJ[s]}${parts(s).length > 1 ? `, part ${i + 1}` : ''}</b> · ${esc(pt.title)}</span><span class="chip">${i === 0 ? 'not done yet' : 'comes later'}</span></li>`;
    const v = Object.values(rec.ans || {});
    const known = pt.probes.filter((pr) => rec.ans[pr.id] === 'right').flatMap((pr) => pr.lessons).filter((id, k, a) => a.indexOf(id) === k && isKnown(id, st));
    return `<li style="display:block"><div class="small"><b>${SUBJ[s]}${parts(s).length > 1 ? `, part ${i + 1}` : ''}</b> · ${fmt(rec.date, true)} · ${v.filter((x) => x === 'right').length} right, ${v.filter((x) => x === 'wrong').length} wrong, ${v.filter((x) => x === 'skip' || x === 'auto').length} not learnt yet</div>
      ${known.length ? `<div class="tiny muted" style="margin-top:2px">Skipped as known: ${known.map((id) => esc(lessonTitle(id))).join(', ')}</div>` : ''}</li>`;
  }).join('')).join('');
  const kinds = { lesson: 'Lesson', start: 'Starting point', practice: 'Practice', boss: 'Boss round', lab: 'Kitchen lab', polish: 'Polish', fluency: 'Times tables', arcade: 'Comet Patrol' };
  const sess = (st.log || []).filter((x) => kinds[x.kind] && (x.done || x.kind === 'fluency' || x.kind === 'arcade')).slice(-15).reverse().map((x) => {
    const d = x.lesson ? esc(lessonTitle(x.lesson)) : x.kind === 'start' ? SUBJ[x.subject] : x.kind === 'fluency' ? `${x.right} of ${x.n} first time${x.timed ? `, ${mmss(x.secs)}` : ''}`
      : x.kind === 'arcade' ? `score ${(x.score || 0).toLocaleString('en-NZ')}, wave ${x.wave}` : '';
    const right = x.kind === 'arcade' ? `${x.hits} hit${x.hits === 1 ? '' : 's'}` : x.total ? `${x.right}/${x.total}` : '';
    return `<tr><td>${fmtDM(x.date)}</td><td>${kinds[x.kind]}${d ? `: ${d}` : ''}</td><td>${right}</td><td>${x.kind === 'arcade' ? Math.max(1, Math.round((x.secs || 0) / 60)) : x.mins || ''}</td><td>${x.xp || 0}</td></tr>`;
  }).join('');
  const bosses = (st.log || []).filter((x) => x.kind === 'boss' && x.done);
  const dads = (st.log || []).filter((x) => x.kind === 'dad');
  const labsDone = Object.entries(st.labs || {}).filter(([, l]) => l.done);
  const labsWaiting = Object.entries(st.labs || {}).filter(([, l]) => l.pending && !l.done);
  const teach = (st.log || []).filter((x) => x.kind === 'teach').slice(-8).reverse();
  const flags = (st.flags || []).slice(-10).reverse();
  const mastered = Object.entries(st.facts || {}).filter(([k, r]) => /^(\d+)x(\d+)$/.test(k) && (r.row || 0) >= 3).length;
  const tablesTxt = (list) => {
    const n = list.split(',').map(Number).filter(Boolean).sort((a, b) => a - b);
    const run = n.length > 2 && n.every((v, i) => !i || v === n[i - 1] + 1);
    return n.length === 1 ? `the ${n[0]} table` : run ? `tables ${n[0]} to ${n[n.length - 1]}` : `tables ${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
  };
  const bests = Object.entries(st.best || {}).map(([k, b]) => {
    const [mode, list] = k.split(':');
    return `${mode === 'x' ? 'times' : mode === 'd' ? 'dividing' : 'times and dividing'}, ${tablesTxt(list || '')}: ${mmss(b.secs)}`;
  });
  const offs = (st.profile.daysOff || []).slice(-10);
  const written = COURSE.lessons.filter((l) => l.ready).length;
  const unwritten = COURSE.lessons.slice().sort((a, b) => a.order - b.order).filter((l) => !l.ready).slice(0, 6);
  return `<div class="kpis section">
      <div class="kpi"><b>${info.now}</b><span>day streak (best ${info.best})</span></div>
      <div class="kpi"><b>${learntAll}</b><span>of ${COURSE.lessons.length} lessons learnt</span></div>
      <div class="kpi"><b>${lv.level}</b><span>level · ${xpTotal(st)} XP</span></div></div>
    <div class="card section"><h2>This week</h2><p class="small">${wkDays} day${wkDays === 1 ? '' : 's'} with a session${planned ? `, ${planned} planned` : ''}. ${info.today ? 'Done today.' : plannedDay(t, st) ? 'Not done yet today.' : 'Nothing planned today.'}</p>${weekStrip(st, info, t)}</div>
    <div class="card"><h2>Maths and science</h2>${subj}</div>
    <div class="card"><h2>Starting points</h2><ul class="list">${startRows}</ul></div>
    ${sess ? `<div class="card"><h2>Recent sessions</h2><div class="tbl"><table><thead><tr><th>Date</th><th>What</th><th>Right</th><th>Min</th><th>XP</th></tr></thead><tbody>${sess}</tbody></table></div></div>` : ''}
    ${bosses.length || dads.length ? `<div class="card"><h2>Boss rounds and Challenge Dad</h2><ul class="list">${bosses.slice(-5).reverse().map((b) => `<li><span class="when">${fmtDM(b.date)}</span><span class="grow small">Boss round: ${b.right} of ${b.total}</span></li>`).join('')}
      ${dads.slice(-5).reverse().map((d) => `<li><span class="when">${fmtDM(d.date)}</span><span class="grow small">Challenged Dad: you got ${d.dad} of ${d.of} (Briar had ${d.briar} of ${d.briarOf})</span></li>`).join('')}</ul></div>` : ''}
    ${labsDone.length || labsWaiting.length ? `<div class="card"><h2>Kitchen labs</h2><ul class="result-list">${labsDone.map(([id, l]) => `<li><div class="small"><b>${esc(lessonTitle(id))}</b> · ${fmtDM(l.date)}</div>
        ${l.predict ? `<div class="tiny muted">Predicted: ${esc(l.predict)}</div>` : ''}${labResults(l) ? `<div class="tiny muted">Results: ${esc(labResults(l))}</div>` : ''}${l.conclusion ? `<div class="tiny muted">Concluded: ${esc(l.conclusion)}</div>` : ''}</li>`).join('')}
      ${labsWaiting.map(([id]) => `<li class="small"><b>${esc(lessonTitle(id))}</b> · waiting for a day with time and a grown-up</li>`).join('')}</ul></div>` : ''}
    ${teach.length ? `<div class="card"><h2>Teach it back</h2><ul class="list">${teach.map((x) => `<li><span class="when">${fmtDM(x.date)}</span><span class="grow small">${esc(lessonTitle(x.lesson))}: ${['we got stuck', 'some of it', 'they got it'][x.how]}${x.note ? `<br><span class="muted">${esc(x.note)}</span>` : ''}</span></li>`).join('')}</ul></div>` : ''}
    ${flags.length ? `<div class="card"><h2>Confusing bits she flagged</h2><ul class="result-list">${flags.map((f) => `<li><div class="tiny muted">${fmt(f.date)} · ${esc(lessonTitle(f.lesson))} · ${esc(f.where || '')}</div>${f.q ? `<div class="small"><b>${esc(f.q)}</b></div>` : ''}<div class="small">${esc(f.note)}</div></li>`).join('')}</ul></div>` : ''}
    ${helpCard(st, true)}
    <div class="card"><h2>Times tables</h2><p class="small">${mastered} of 121 facts (2 to 12) right three times in a row.${bests.length ? ` Best ${bests.length === 1 ? 'time' : 'times'} (only against her own): ${bests.join('; ')}.` : ''}${arcadeTxt(st) ? ` ${arcadeTxt(st)}` : ''}</p>${heatMap(st)}</div>
    ${offs.length ? `<div class="card quiet"><p class="small">Days off taken: ${offs.map((d) => fmt(d)).join(', ')}.</p></div>` : ''}
    <div class="card quiet"><h2>Lessons written</h2><p class="small">${written} of ${COURSE.lessons.length} written so far.${unwritten.length ? ` Next to write: ${unwritten.map((l) => `${l.id} ${esc(l.title)} (planned ${fmtDM(l.planDate)})`).join('; ')}.` : ''}</p>
      <p class="tiny muted" style="margin-top:6px">${esc(COURSE.sources.maths || '')}. ${esc(COURSE.sources.science || '')}.</p></div>`;
}
async function parentFetch(loud, again) {
  if (!COURSE.api) return renderParent();
  try {
    const j = await api('GET', { k: parentKey() });
    if (!j.ok) throw new Error(j.error || 'not allowed');
    parentData = { state: j.state, syncedAt: j.syncedAt, gate: j.gate || null, rewards: Array.isArray(j.rewards) ? j.rewards : [], fetchedAt: Date.now() };
    localStorage.setItem(LS.parentCache, JSON.stringify(parentData));
    if (loud) toast('Up to date.');
  } catch (e) {
    if (loud) toast(navigator.onLine ? 'Could not reach the progress sheet just now. Trying again.' : 'Offline just now. It will refresh when you are back online.');
    // Google's script now and then never answers, so one more try straight away rather than in 5 minutes
    if (!again && navigator.onLine) setTimeout(() => parentFetch(false, true), 5000);
  }
  renderParent();
}

// Comet Patrol (35-arcade.js) in one line for Dad: her best game and how many she has played, from her log
function arcadeTxt(st) {
  const g = (st.log || []).filter((x) => x.kind === 'arcade');
  if (!g.length) return '';
  const b = g.reduce((m, x) => ((x.score || 0) > (m.score || 0) ? x : m), g[0]);
  return `Comet Patrol: best score ${(b.score || 0).toLocaleString('en-NZ')} (wave ${b.wave || 1}, ${fmtDM(b.date)}), ${plural(g.length, 'game')} played.`;
}

/* ---------------- what goes to the progress sheet ---------------- */
// a lab's results table as one line: 'Towel A: Test 1 (g) 10, Test 2 (g) 11; Towel B: ...'
function labResults(l) {
  return (l.results || []).map((r, i) => [r || [], i]).filter(([r]) => r.some((v) => v)).map(([r, i]) => {
    const vals = r.map((v, j) => (l.cols ? `${l.cols[j + 1]} ${v || '-'}` : v || '-')).join(', ');
    return l.rows ? `${l.rows[i]}: ${vals}` : vals;
  }).join('; ');
}
function buildSummary(st) {
  const t = today(), info = streakInfo(st), lv = levelOf(xpTotal(st)), hs = helpStats(st);
  const wkFrom = weekStart(t), wkDays = new Set((st.log || []).filter((x) => x.counts && x.date >= wkFrom).map((x) => x.date)).size;
  const sx = { maths: subjStats('maths', st, t), science: subjStats('science', st, t) };
  const kinds = { lesson: 'Lesson', start: 'Starting point', practice: 'Practice', boss: 'Boss round', lab: 'Kitchen lab', polish: 'Polish', fluency: 'Times tables', arcade: 'Comet Patrol' };
  const bosses = (st.log || []).filter((x) => x.kind === 'boss' && x.done);
  const dads = (st.log || []).filter((x) => x.kind === 'dad');
  const mastered = Object.entries(st.facts || {}).filter(([k, r]) => /^(\d+)x(\d+)$/.test(k) && (r.row || 0) >= 3).length;
  const nextUnwritten = COURSE.lessons.slice().sort((a, b) => a.order - b.order).find((l) => !l.ready);
  const startTxt = (s) => parts(s).map((pt, i) => { const r = partRec(s, i, st); return `part ${i + 1}: ${r && r.done ? `done ${fmt(r.date)}` : 'not yet'}`; }).join(', ');
  const summary = [
    ['Last updated', `${fmt(t, true)} ${fmtTime(Date.now())}`],
    ['Today', info.today ? 'Done' : dayOff(t, st) ? 'Day off' : plannedDay(t, st) ? 'Not done yet' : 'Nothing planned (optional day)'],
    ['Streak (days in a row)', String(info.now)],
    ['Best streak', String(info.best)],
    ['Days with a session this week', String(wkDays)],
    ['Level and XP', `Level ${lv.level}, ${xpTotal(st)} XP`],
    ['XP today', String(xpOn(t, st))],
    ...['maths', 'science'].flatMap((s) => [
      [`${SUBJ[s]} lessons learnt`, `${sx[s].learnt} of ${sx[s].total}${sx[s].known ? ` (${sx[s].known} known from the starting point)` : ''}`],
      [`${SUBJ[s]} against the plan`, t < COURSE.cal.fullStart ? 'Plan starts 1 February' : onPlan(sx[s].diff)],
      [`Next ${s} lesson`, sx[s].next ? `${sx[s].next.id} ${sx[s].next.title}${sx[s].next.ready ? '' : ' (not written yet)'}` : 'All done'],
      [`${SUBJ[s]} starting point`, startTxt(s)],
    ]),
    ['Boss rounds', bosses.length ? `${bosses.length} played; last ${bosses[bosses.length - 1].right} of ${bosses[bosses.length - 1].total} on ${fmt(bosses[bosses.length - 1].date)}` : 'None yet'],
    ['Challenge Dad', dads.length ? dads.slice(-3).map((d) => `Dad ${d.dad}/${d.of} v Briar ${d.briar}/${d.briarOf}`).join('; ') : 'Not yet'],
    ['Kitchen labs', `${Object.values(st.labs || {}).filter((l) => l.done).length} done, ${Object.values(st.labs || {}).filter((l) => l.pending && !l.done).length} waiting`],
    ['Teach it back', String((st.log || []).filter((x) => x.kind === 'teach').length)],
    ['Confusing bits flagged', String((st.flags || []).length)],
    ['Times tables facts with 3 right in a row (2 to 12)', `${mastered} of 121`],
    ['Comet Patrol (space game)', arcadeTxt(st) || 'Not played yet'],
    ['Days off', (st.profile.daysOff || []).length ? (st.profile.daysOff || []).slice(-8).map((d) => fmt(d)).join(', ') : 'None'],
    ...hs.rows.map((r) => [`After a miss: ${r.label.toLowerCase()}`, r.n ? `${r.n} time${r.n === 1 ? '' : 's'}; right next time ${nextTimeTxt(r)}` : '-']),
    ['Questions like it, right first go', hs.twinOf ? `${hs.twinRight} of ${hs.twinOf}` : '-'],
    ['Right but guessed', String(hs.guessed)],
    ['Lessons written', `${COURSE.lessons.filter((l) => l.ready).length} of ${COURSE.lessons.length}${nextUnwritten ? `; next to write ${nextUnwritten.id} ${nextUnwritten.title}, planned for ${fmt(nextUnwritten.planDate, true)}` : ''}`],
    ['App version', VERSION],
  ];
  const sessions = (st.log || []).filter((x) => kinds[x.kind] && (x.done || x.kind === 'fluency' || x.kind === 'arcade')).slice().reverse().map((x) => [
    fmt(x.date, true), fmtTime(x.t), kinds[x.kind], x.subject ? SUBJ[x.subject] : '', x.lesson ? `${x.lesson} ${lessonTitle(x.lesson)}` : '',
    x.kind === 'fluency' ? `${x.right}/${x.n}` : x.kind === 'arcade' ? `${x.hits} hits, score ${(x.score || 0).toLocaleString('en-NZ')}, wave ${x.wave}` : x.total ? `${x.right}/${x.total}` : '',
    x.kind === 'fluency' ? (x.timed ? mmss(x.secs) : '') : x.kind === 'arcade' ? String(Math.max(1, Math.round((x.secs || 0) / 60))) : String(x.mins || ''), String(x.xp || 0)]);
  const skills = COURSE.lessons.slice().sort((a, b) => a.order - b.order).filter((l) => isLearnt(l.id, st) || (st.lessons[l.id] && st.lessons[l.id].back)).map((l) => {
    const r = st.review[l.id] || {}, rec = st.lessons[l.id] || {};
    return [l.id, SUBJ[l.subject], plain(unitOf(l.id).title), l.title, rec.done ? `Learnt ${fmt(rec.date, true)}` : rec.known ? 'Known from the starting point' : 'Sent back to learn properly',
      '★'.repeat(stars(l.id, st)) + (kept(l.id, st) ? ' kept' : ''), String(r.box || ''), r.due ? fmt(r.due, true) : '', r.last ? fmt(r.last, true) : ''];
  });
  const start = ['maths', 'science'].flatMap((s) => parts(s).flatMap((pt, i) => {
    const rec = partRec(s, i, st);
    if (!rec) return [];
    return pt.probes.filter((pr) => rec.ans && rec.ans[pr.id]).map((pr) => [SUBJ[s], `Part ${i + 1}`, `${pr.id} ${plain(pr.q.q).slice(0, 140)}`,
      { right: 'Right', wrong: 'Wrong', skip: "Hasn't learnt it yet", auto: 'Skipped (earlier answer was not right)' }[rec.ans[pr.id]] || rec.ans[pr.id], pr.lessons.join(', ')]);
  }));
  const boss = bosses.slice().reverse().map((b) => {
    const d = dads.find((x) => x.t > b.t && x.t - b.t < 3 * 3600000);
    return [fmt(b.date, true), `${b.right}/${b.total}`, d ? `${d.dad}/${d.of}` : ''];
  });
  const labs = Object.entries(st.labs || {}).filter(([, l]) => l.done || l.pending).map(([id, l]) => [l.date ? fmt(l.date, true) : '', 'Kitchen lab', `${id} ${lessonTitle(id)}`,
    l.done ? `Predicted: ${l.predict || '-'} | Results: ${labResults(l) || '-'} | Concluded: ${l.conclusion || '-'}` : 'Waiting to be done'])
    .concat((st.log || []).filter((x) => x.kind === 'teach').map((x) => [fmt(x.date, true), 'Teach it back', `${x.lesson} ${lessonTitle(x.lesson)}`, `${['We got stuck', 'Some of it', 'They got it'][x.how]}${x.note ? `. ${x.note}` : ''}`]));
  const flags = (st.flags || []).slice().reverse().map((f) => [fmt(f.date, true), `${f.lesson || ''} ${f.lesson ? lessonTitle(f.lesson) : ''}`.trim(), f.where || '', f.q || '', f.note]);
  return { summary, sessions, skills, start, boss, labs, flags };
}

/* ---------------- My character: a girl she names, dresses and shops for with her XP (added 20 December 2026) ----------------
   Briar asked for a character she can buy clothes and other things for with the XP she earns.

   How the money works: XP to spend = every XP she has ever earned, less what she has spent here. Spending NEVER lowers
   her level, her daily goal, Dad's real rewards or the lock on her laptop: those all read the log, and nothing here
   writes to the log. A purchase is one line in S.buys ({ id: 'buy-<item>', item, cost, t, date }), merged between
   copies like the log (same id = same purchase, so buying on two devices never charges twice). Her look and what she
   is wearing live in S.char, and the copy she changed last wins.

   Adding things to the shop is the weekly rewards agent's job (projects/learning-rewards/README.md). The rules:
   - one chAdd(...) line per item, in CH_ITEMS below. Never change or remove an id that has shipped: she may own it.
   - price 0 = a starter everybody owns. `streak: n` = it can only be bought while her streak is n days or more
     (once bought it is hers for good). That is one way keeping up to date pays. The other is the streak sale
     (CH_SALE): a streak of 3 days takes 10% off every price in the shop, and 7 days takes 20% off. A purchase
     records the price she actually paid, so the sale never needs undoing.
   - `since: 'YYYY-MM-DD'` = the day it was added. For two weeks from then it carries a New tag in the shop and is
     named on her Today card, so a fresh drop gets noticed. Everything added after the first 72 has one.
   - every drawing is plain SVG in a 200 x 280 box with no ids, gradients or scripts; {skin}, {hair} and {tie} are
     swapped for her colours. Check a new item on all five hair styles before it ships.
   - nothing in this file may throw into a lesson: every entry point used by other files is wrapped (charSafe).
   - the weekly agent may ONLY add chAdd lines, one item to a line. Every other line of this file, and every chAdd
     line that has shipped, is pinned by projects/learning-rewards/tools/check_rewards.js, which must pass before
     anything is published. A change to the code itself is made in a session with Dad, who then re-pins it. */

const CH_SKIN = ['#f9dcc4', '#f0c8a0', '#dba878', '#b97c50', '#8a5a3c'];
const CH_HAIRCOL = { brown: '#6b4226', blonde: '#e3b95c', black: '#2b2320', red: '#b5482a', chestnut: '#8a4b2a', sandy: '#c99a5b' };
const CH_HAIRCOL_NAMES = { brown: 'Brown', blonde: 'Blonde', black: 'Black', red: 'Red', chestnut: 'Chestnut', sandy: 'Sandy' };
const CH_SLOTS = [['top', 'Tops'], ['bottom', 'Bottoms'], ['shoes', 'Shoes'], ['hat', 'Hats'], ['face', 'Glasses'], ['dye', 'Hair colour'],
  ['hold', 'In her hand'], ['pet', 'Pets'], ['place', 'Places']];
const CH_START = { top: 'top-tee-sky', bottom: 'bottom-shorts-navy', shoes: 'shoes-sneak-white', place: 'place-room' };
const CH_MUST = ['top', 'bottom', 'place']; // she always has one of these on
const CH_ON_WORD = { pet: 'With her', place: 'Here now', hold: 'Holding', dye: 'On now' };
const CH_ZOOM = { top: '30 30 140 196', bottom: '40 112 120 168', hat: '30 0 140 196', face: '40 0 120 168', dye: '30 0 140 196', hair: '30 0 140 196', shoes: '50 140 100 140', hold: '70 60 130 182', pet: '0 140 100 140' };

function chShade(hex, f) { // f below 1 is darker, above 1 is lighter
  const n = parseInt(hex.slice(1), 16);
  return '#' + [16, 8, 0].map((s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f))).toString(16).padStart(2, '0')).join('');
}
function chStar(cx, cy, r, fill) {
  let p = '';
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; p += `${i ? 'L' : 'M'}${(cx + q * Math.cos(a)).toFixed(1)} ${(cy + q * Math.sin(a)).toFixed(1)}`; }
  return `<path d="${p}Z" fill="${fill}"/>`;
}

/* ---- her body (drawn in this order: place, pet, hair behind, hood or collar behind her neck, legs, shoes, bottom, neck, top, arms, sleeves, head, face, hair in front, glasses, hat, hand) ---- */
// Shade and light are see-through shapes laid over the colours, so they suit every skin tone, hair colour and garment.
// The light comes from her top left: the right-hand side of each thing is a little darker.
const chDark = (d, o = 0.1) => `<path d="${d}" fill="#000" opacity="${o}"/>`;
const chWarm = (d, o = 0.14) => `<path d="${d}" fill="#7a2e12" opacity="${o}"/>`;
const chLite = (d, o = 0.18) => `<path d="${d}" fill="#fff" opacity="${o}"/>`;
const chLine = (d, w = 1.6, o = 0.14, col = '#000') => `<path d="${d}" fill="none" stroke="${col}" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"/>`;
const chLum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

const CH_LEGS = '<path d="M81.5 184h16.5l-2.5 72h-12z" fill="{skin}"/><path d="M102 184h16.5l-2 72h-12z" fill="{skin}"/>'
  + chWarm('M98 184l-2.5 72h-3.4l2.4-72zM102 184l2.5 72h3.4l-2.4-72z', 0.13)
  + chLine('M85.6 224q3.9 2.4 7.8 0M106.6 224q3.9 2.4 7.8 0', 1.5, 0.3, '#7a2e12')
  + '<ellipse cx="87" cy="258.5" rx="11" ry="5.6" fill="{skin}"/><ellipse cx="113" cy="258.5" rx="11" ry="5.6" fill="{skin}"/>';
const CH_NECK = '<path d="M92.5 106h15v22h-15z" fill="{skin}"/>' + chWarm('M92.5 115h15v8q-7.5 4.5-15 0z', 0.2);
const CH_ARMS = '<path d="M52.8 137a9.2 9.2 0 0 1 18.4 0l-2 44h-13.4z" fill="{skin}"/><path d="M128.8 137a9.2 9.2 0 0 1 18.4 0l-3 44h-13.4z" fill="{skin}"/>'
  + chWarm('M71.2 137l-2 44h-3.6l1.6-44zM128.8 137l2 44h3.6l-1.6-44z', 0.12)
  + '<ellipse cx="62.4" cy="186.5" rx="8" ry="8.6" fill="{skin}"/><ellipse cx="68.9" cy="183.6" rx="3" ry="4.7" fill="{skin}"/><ellipse cx="137.6" cy="186.5" rx="8" ry="8.6" fill="{skin}"/><ellipse cx="131.1" cy="183.6" rx="3" ry="4.7" fill="{skin}"/>'
  + chLine('M59.5 192.4q2.9 1.7 5.8 0M134.7 192.4q2.9 1.7 5.8 0', 1.3, 0.26, '#7a2e12');
const CH_HEAD = '<ellipse cx="60.4" cy="85" rx="6.6" ry="8" fill="{skin}"/><ellipse cx="139.6" cy="85" rx="6.6" ry="8" fill="{skin}"/>'
  + chLine('M58.6 81.5q3.4 3.4 1.2 8M141.4 81.5q-3.4 3.4-1.2 8', 1.6, 0.3, '#7a2e12')
  + '<path d="M60 78a40 40 0 0 1 80 0v5c0 21-18 36.5-40 36.5S60 104 60 83z" fill="{skin}"/>'
  + chWarm('M140 78v5c0 21-18 36.5-40 36.5c19.5-4.5 32.5-19 34-41.5z', 0.1);
const chEye = (x) => `<ellipse cx="${x}" cy="84" rx="5.8" ry="7.4" fill="#2a1f1c"/><ellipse cx="${x}" cy="86.9" rx="3.7" ry="3.9" fill="#6a4630"/><circle cx="${x + 2.1}" cy="80.9" r="2.3" fill="#fff"/><circle cx="${x - 2.2}" cy="87.7" r="1.05" fill="#fff" opacity=".85"/>`;
const CH_FACE = `<g class="ch-eyes">${chEye(86)}${chEye(114)}<path d="M79.6 81.6q1-5.2 6.4-5.4q5.4.2 6.6 5M79.6 81.6l-3.2-1.9M120.4 81.6q-1-5.2-6.4-5.4q-5.4.2-6.6 5M120.4 81.6l3.2-1.9" fill="none" stroke="#2a1f1c" stroke-width="2.1" stroke-linecap="round"/></g>`
  + '<path d="M78.6 70.4q6.4-4.4 13.2-1.8M121.4 70.4q-6.4-4.4-13.2-1.8" fill="none" stroke="{brow}" stroke-width="2.6" stroke-linecap="round"/>' + chLine('M78.6 70.4q6.4-4.4 13.2-1.8M121.4 70.4q-6.4-4.4-13.2-1.8', 2.6, 0.22)
  + chLine('M98 92.6q2 2.1 4.2.2', 1.7, 0.45, '#7a2e12')
  + '<path d="M91.5 99.4q8.5 8.6 17 0" fill="none" stroke="#b5443a" stroke-width="2.8" stroke-linecap="round"/>'
  + '<ellipse cx="74.6" cy="95.6" rx="7.4" ry="4.8" fill="#ff6f8e" opacity=".3"/><ellipse cx="125.4" cy="95.6" rx="7.4" ry="4.8" fill="#ff6f8e" opacity=".3"/>';

/* ---- her hair: what sits behind her, and what falls in front of her face ---- */
const CH_FRINGE = chWarm('M66 71C70 64 75 62 80 61C99 68 117 66 127 55L131.5 58.5C120 71 100 73 81 65.5C76 66.5 71 70 68.5 75Z', 0.16) // the fringe's shadow on her forehead
  + '<path d="M57 86C53 54 68 31 100 31C132 31 147 54 143 86C141 72 136 62 127 55C117 66 99 68 80 61C68 64 60 73 57 86Z" fill="{hair}"/>'
  + chLine('M69 56q9-14 29-17.5', 5, 0.2, '#fff') + chLine('M120 40q-7 15-28 20M131.5 48q-1 4.5-4.5 8', 1.6, 0.14);
const chLock = (d) => `<path d="${d}" fill="{hair}"/>`;
const chPlait = (x) => [0, 1, 2, 3, 4].map((i) => `<ellipse cx="${x}" cy="${95 + i * 12}" rx="8.2" ry="7.8" fill="{hair}"/>`).join('')
  + [0, 1, 2, 3].map((i) => chLine(`M${x - 6.6} ${101 + i * 12}q6.6 4.6 13.2 0`, 1.6, 0.2)).join('')
  + chLine(`M${x - 4.4} 91q1.6-3 4.6-3.4M${x - 4.4} 115q1.6-3 4.6-3.4M${x - 4.4} 139q1.6-3 4.6-3.4`, 2.2, 0.2, '#fff')
  + `<path d="M${x - 6.4} 156q6.4 15 12.8 0z" fill="{hair}"/><rect x="${x - 7.6}" y="150.6" width="15.2" height="6.4" rx="3.2" fill="{tie}"/>`;
const CH_HAIRS = {
  long: { name: 'Long', back: chLock('M55 80C47 118 50 156 61 171C68 177 77 171 84 175C94 179 106 179 116 175C123 171 132 177 139 171C150 156 153 118 145 80Z') + chDark('M68 104h64v70q-32 8-64 0z', 0.2),
    front: CH_FRINGE + chLock('M57 84C52 106 53 134 59.5 153C64 155 68.5 151 70.5 146C68 128 67 108 66.5 92C64 88 60 85 57 84Z') + chLock('M143 84C148 106 147 134 140.5 153C136 155 131.5 151 129.5 146C132 128 133 108 133.5 92C136 88 140 85 143 84Z')
      + chLine('M60.5 96q-2 26 3 50M139.5 96q2 26-3 50', 1.5, 0.14) + chLine('M57.6 100q-1.6 18 1.4 34', 2.4, 0.16, '#fff') },
  bob: { name: 'Bob', back: chLock('M55 80C48 106 53 124 66 131C82 136 118 136 134 131C147 124 152 106 145 80Z') + chDark('M70 104h60v29q-30 4-60 0z', 0.2),
    front: CH_FRINGE + chLock('M57 84C52 98 53 114 61 125C66.5 124 69.5 118 69 110C67.5 102 66.5 94 66.5 90C64 87 60 85 57 84Z') + chLock('M143 84C148 98 147 114 139 125C133.5 124 130.5 118 131 110C132.5 102 133.5 94 133.5 90C136 87 140 85 143 84Z')
      + chLine('M58 98q-.6 10 2.4 18', 2.4, 0.16, '#fff') },
  pony: { name: 'Ponytail', back: chLock('M132 48C158 44 176 70 170 104C167 124 157 138 146 142C153 122 154 100 146 82C143 70 139 58 132 48Z') + chLine('M160 70q8 17 2 40', 4, 0.2, '#fff') + chLine('M152 78q6 24-1 48', 1.5, 0.14),
    front: CH_FRINGE + '<circle cx="141" cy="60" r="5.4" fill="{tie}"/><circle cx="139.6" cy="58.4" r="1.7" fill="#fff" opacity=".4"/>' },
  plaits: { name: 'Plaits', back: '', front: CH_FRINGE + chPlait(57.5) + chPlait(142.5) },
  buns: { name: 'Space buns', back: '<circle cx="66" cy="44" r="16.5" fill="{hair}"/><circle cx="134" cy="44" r="16.5" fill="{hair}"/>' + chLine('M56 44q4-9 13-8M60 52q9 3 14-6M144 44q-4-9-13-8M140 52q-9 3-14-6', 1.6, 0.16) + chLine('M55 38q3-5 8-6.5M127 33q4-2.6 9-1.6', 2.6, 0.22, '#fff'), front: CH_FRINGE },
};

/* ---- shapes the shop's things are built from ---- */
const chNeckline = '<path d="M88.5 124q11.5 13 23 0z" fill="{skin}"/>' + chWarm('M88.5 124q11.5 9.5 23 0q-11.5 4-23 0z', 0.18) + chLine('M88.5 124q11.5 13 23 0', 2.2, 0.16);
const chBody = (c) => `<path d="M79 124h42a11 11 0 0 1 11 11v47a6 6 0 0 1-6 6h-52a6 6 0 0 1-6-6v-47a11 11 0 0 1 11-11z" fill="${c}"/>`
  + chDark('M121 124a11 11 0 0 1 11 11v47a6 6 0 0 1-6 6h-11q6-31 1-62z', 0.08) + chDark('M68 181h64v1a6 6 0 0 1-6 6h-52a6 6 0 0 1-6-6z', 0.1);
const chSleeves = (c, h) => [62, 138].map((cx, i) => {
  const yb = 124 + h, hw = +(11 - Math.max(0, yb - 137) * 0.057).toFixed(1), band = h > 40 ? 7 : 3.6, s = i ? 1 : -1, f = (n) => +n.toFixed(1);
  return `<path d="M${cx - 11} 137a11 11 0 0 1 22 0L${f(cx + hw)} ${yb}h${f(-2 * hw)}z" fill="${c}"/>`
    + chDark(`M${f(cx - hw)} ${yb - band}h${f(2 * hw)}v${band}h${f(-2 * hw)}z`, h > 40 ? 0.14 : 0.1)
    + chDark(`M${cx - s * 11} 137L${f(cx - s * hw)} ${yb}h${s * 4}L${cx - s * 7} 131z`, 0.07); // the side that faces her body
}).join('');
const chTee = (c, extra = '') => ({ svg: chBody(c) + chNeckline + extra, over: chSleeves(c, 28) });
const chHoodie = (c) => { const d = chShade(c, 0.78); return { under: `<path d="M78 128q-4-16 10-21h24q14 5 10 21z" fill="${d}"/>`,
  svg: chBody(c) + `<path d="M82 124q18 19 36 0l8.5 3.5q-26.5 27-53 0z" fill="${d}"/><path d="M83 163h34q4 0 5 4l3 15h-50l3-15q1-4 5-4z" fill="${d}"/>` + chLine('M83.6 170l-3 12M116.4 170l3 12', 1.6, 0.16)
    + '<path d="M94.5 141v13M105.5 141v13" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round"/><circle cx="94.5" cy="155.6" r="2" fill="#fff"/><circle cx="105.5" cy="155.6" r="2" fill="#fff"/>', over: chSleeves(c, 58) }; };
const chJacket = (c, c2) => ({ under: `<path d="M80 127q-2-13 9-16h22q11 3 9 16z" fill="${chShade(c, 0.8)}"/>`,
  svg: chBody(c) + `<path d="M68 160h64v22a6 6 0 0 1-6 6h-52a6 6 0 0 1-6-6z" fill="${c2}"/>` + chDark('M116 160h16v22a6 6 0 0 1-6 6h-11q3-14 1-28z', 0.1)
    + '<path d="M100 128v60" stroke="#fff" stroke-width="2.4"/><rect x="97.6" y="131" width="4.8" height="8" rx="2" fill="#fff"/>' + `<path d="M86 124q14 11 28 0l5 4.5q-19 15.5-38 0z" fill="${c2}"/>`
    + '<rect x="74" y="148" width="14" height="3" rx="1.5" fill="#000" opacity=".14"/><rect x="112" y="148" width="14" height="3" rx="1.5" fill="#000" opacity=".14"/>',
  over: chSleeves(c, 58) + [62, 138].map((cx) => `<rect x="${cx - 9.4}" y="171" width="18.8" height="11" rx="5" fill="${c2}"/>`).join('') });
const chDress = (c, trim, extra = '') => ({ svg: `<path d="M79 124h42a11 11 0 0 1 11 11l16 81q-48 9-96 0l16-81a11 11 0 0 1 11-11z" fill="${c}"/>` + chDark('M121 124a11 11 0 0 1 11 11l16 81q-16 3-32 4q5-49 0-95z', 0.08)
    + chLine('M83 176l-9 43M100 176v48M117 176l9 43', 2.4, 0.1) + chLite('M52.9 211.4q47.1 9 94.2 0L148 216q-48 9-96 0z', 0.26)
    + chNeckline + `<rect x="66.4" y="164" width="67.2" height="8" rx="4" fill="${trim}"/>${extra}`, over: chSleeves(c, 20), dress: true });
const chShorts = (c) => `<path d="M70 182h60v23a5 5 0 0 1-5 5h-18.5l-6.5-14-6.5 14h-18.5a5 5 0 0 1-5-5z" fill="${c}"/>` + chDark('M100 196l6.5 14h18.5a5 5 0 0 0 5-5v-23h-30z', 0.1)
  + chLine('M72.6 205.6h20.4M107 205.6h20.4', 1.5, 0.3, '#fff');
const chJeans = (c, extra = '') => `<path d="M72 182h56v66a4 4 0 0 1-4 4h-21l-3-44-3 44h-21a4 4 0 0 1-4-4z" fill="${c}"/>` + chDark('M100 208l3 44h21a4 4 0 0 0 4-4v-66h-28z', 0.1)
  + chLite('M72 244h25.5l-.5 8h-21a4 4 0 0 1-4-4zM128 244h-25.5l.5 8h21a4 4 0 0 0 4-4z', 0.2) + '<path d="M75.6 192v48M124.4 192v48" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.2" stroke-dasharray="3 3"/>' + extra;
const chLeggings = (c) => `<rect x="74" y="182" width="52" height="18" rx="6" fill="${c}"/><rect x="81" y="186" width="17" height="66" rx="7" fill="${c}"/><rect x="102" y="186" width="17" height="66" rx="7" fill="${c}"/>`
  + chDark('M100 182h20a6 6 0 0 1 6 6v6a6 6 0 0 1-6 6h-1v45a7 7 0 0 1-7 7h-3a7 7 0 0 1-7-7v-55h-2z', 0.1) + chLine('M85 218q1.6 6 0 14M106 218q1.6 6 0 14', 2.2, 0.16, '#fff');
const chSkirt = (c, extra = '') => `<path d="M70 182h60l10.5 32q-40.5 8-81 0z" fill="${c}"/>` + chDark('M100 182h30l10.5 32q-20 4-40.5 4z', 0.09) + chLine('M86 186l-5.5 31M100 186v32M114 186l5.5 31', 2, 0.12) + extra;
const chSneak = (c, sole = '#fff') => [87, 113].map((x) => { const leg = x < 100 ? 89.5 : 110.5;
  return `<rect x="${leg - 6.2}" y="243.5" width="12.4" height="9.5" rx="2.5" fill="#fff"/>` + chLine(`M${leg - 6.2} 246.8h12.4`, 1.2, 0.14)
    + `<path d="M${x - 13.5} 260q-1-11 13.5-11t13.5 11z" fill="${c}"/><path d="M${x - 13.5} 260q0-5.4 13.5-5.4t13.5 5.4z" fill="#fff" opacity=".42"/>`
    + `<rect x="${x - 14.5}" y="258.4" width="29" height="6" rx="3" fill="${sole}"/>` + chLine(`M${x - 11} 261.5h22`, 1.4, 0.13)
    + `<path d="M${x - 3.6} 252.8h7.2M${x - 3} 250.4h6" fill="none" stroke="${chLum(c) > 0.62 ? chShade(c, 0.7) : '#fff'}" stroke-width="1.5" stroke-linecap="round"/>`; }).join('');
const chBoot = (c, h, extra = '') => [[79, 87], [101, 113]].map(([x, cx]) => `<rect x="${x}" y="${260 - h}" width="20" height="${h}" rx="6" fill="${c}"/><ellipse cx="${cx}" cy="257" rx="14" ry="7.5" fill="${c}"/>`
  + chDark(`M${x + 13} ${262 - h}h4a3 3 0 0 1 3 3v${h - 8}h-7z`, 0.1) + `<rect x="${x}" y="${260 - h}" width="20" height="5" rx="2.5" fill="#fff" opacity=".22"/>`
  + `<rect x="${cx - 14.5}" y="258.6" width="29" height="5.6" rx="2.8" fill="${chShade(c, 0.6)}"/>`).join('') + extra;
const chJandal = (c) => [87, 113].map((x) => `<rect x="${x - 12.5}" y="260" width="25" height="5" rx="2.5" fill="${c}"/>` + chDark(`M${x - 12.5} 262.5h25a2.5 2.5 0 0 1-2.5 2.5h-20a2.5 2.5 0 0 1-2.5-2.5z`, 0.14)
  + `<path d="M${x - 8} 259l8-7 8 7" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`).join('');
const chBeanie = (c, pom) => `<path d="M58 66q-2-40 42-40t42 40q-42-14-84 0z" fill="${c}"/>` + chDark('M121 30q21 9 21 36q-9-3-19-5q4-16-2-31z', 0.08) + chLite('M70 44q8-12 24-14q-14 8-18 22z', 0.16)
  + `<path d="M57 60q43-16 86 0v10q-43-16-86 0z" fill="${chShade(c, 0.75)}"/>` + '<path d="M58.5 65q41.5-15.6 83 0" fill="none" stroke="#000" stroke-opacity=".13" stroke-width="8" stroke-dasharray="1.6 5.4"/>'
  + `<circle cx="100" cy="22" r="10" fill="${pom}"/><circle cx="96.5" cy="18.5" r="3.4" fill="#fff" opacity=".35"/>` + chDark('M108.6 16.9a10 10 0 0 1-13.7 13.7a10 10 0 0 0 13.7-13.7z', 0.1);
const chCap = (c) => `<path d="M60 62q0-32 40-32t40 32z" fill="${c}"/>` + chDark('M118 33q22 7 22 29h-17q2-16-5-29z', 0.08) + chLine('M100 30q-9 14-9 32M100 30q9 14 9 32', 1.4, 0.1)
  + `<path d="M60 62h80q20 2 26 12h-70q-36 0-36-12z" fill="${chShade(c, 0.7)}"/>` + chLite('M64 63.5h76q14 1.5 20 6h-66q-22 0-30-6z', 0.12) + `<circle cx="100" cy="30" r="3.5" fill="${chShade(c, 0.7)}"/>`;
const chBow = (c) => `<path d="M130 46c-6-13-21-15-22-3.5c-1 10 13 11.5 22 3.5zM130 46c6-13 21-15 22-3.5c1 10-13 11.5-22 3.5z" fill="${c}"/>` + chDark('M130 46c-9 8-23 6.5-22-3.5c2 6 12 7 22 3.5zM130 46c9 8 23 6.5 22-3.5c-2 6-12 7-22 3.5z', 0.14)
  + `<circle cx="130" cy="46" r="5.6" fill="${chShade(c, 0.75)}"/><circle cx="128.4" cy="44.3" r="1.9" fill="#fff" opacity=".3"/>`;
const chPet = (e) => `<ellipse cx="30" cy="267" rx="20" ry="4.5" fill="#000" opacity=".12"/><text x="30" y="264" font-size="46" text-anchor="middle">${e}</text>`;
const chHeart = 'M86 94c-16-10-13-22-5.5-22c3 0 5.5 2 5.5 5c0-3 2.5-5 5.5-5c7.5 0 10.5 12-5.5 22z';

/* ---- the shop ---- */
const CH_ITEMS = [];
const chAdd = (slot, id, name, price, parts, more) => CH_ITEMS.push(Object.assign({ id: `${slot}-${id}`, slot, name, price }, typeof parts === 'string' ? { svg: parts } : parts, more || {}));

chAdd('top', 'tee-sky', 'Sky tee', 0, chTee('#6fb7ee'));
chAdd('top', 'tee-coral', 'Coral tee', 50, chTee('#f2705d'));
chAdd('top', 'tee-mint', 'Mint tee', 50, chTee('#58c9a3'));
chAdd('top', 'tee-stripe', 'Stripy tee', 80, chTee('#2f4b8f', '<path d="M68 144h64M68 158h64M68 172h64" stroke="#fff" stroke-width="5"/>'));
chAdd('top', 'tee-star', 'Star tee', 90, chTee('#7a5bd6', chStar(100, 158, 14, '#f7d94c')));
chAdd('top', 'tee-rainbow', 'Rainbow tee', 110, chTee('#fbfbf7', '<g fill="none" stroke-width="4.5"><path d="M82 172a18 18 0 0 1 36 0" stroke="#ef5b5b"/><path d="M87 172a13 13 0 0 1 26 0" stroke="#f6a13c"/><path d="M92 172a8 8 0 0 1 16 0" stroke="#4aa3e8"/></g>'));
chAdd('top', 'hoodie-grey', 'Grey hoodie', 120, chHoodie('#8d95a3'));
chAdd('top', 'cricket', 'Cricket whites', 130, chTee('#fbfbf7', '<path d="M88 124l12 14 12-14 5 3-17 20-17-20z" fill="#dfe3dc"/><path d="M68 152h64" stroke="#1f6b3f" stroke-width="3"/>'));
chAdd('top', 'hoodie-pink', 'Pink hoodie', 140, chHoodie('#f08ab1'));
chAdd('top', 'hoodie-teal', 'Teal hoodie', 140, chHoodie('#1aa39a'));
chAdd('top', 'dress-sun', 'Sunshine dress', 180, chDress('#f7c843', '#fff'));
chAdd('top', 'dress-berry', 'Berry dress', 180, chDress('#c2356f', '#f7c843'));
chAdd('top', 'jacket-red', 'Ski jacket', 200, chJacket('#e2483d', '#2f3b55'));
chAdd('top', 'jacket-aqua', 'Powder day jacket', 200, chJacket('#25b6c9', '#f2c230'));
chAdd('top', 'tee-festive', 'Festive tee', 120, chTee('#c2372d', '<path d="M68 146l8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6" fill="none" stroke="#fff" stroke-width="3"/>' + chStar(100, 166, 10, '#f7d94c')), { since: '2026-12-21' });
chAdd('top', 'tee-fireworks', 'Fireworks tee', 110, chTee('#2a2f5c', '<path d="M107 156L117 156M104.9 160.9L112 168M100 163L100 173M95.1 160.9L88 168M93 156L83 156M95.1 151.1L88 144M100 149L100 139M104.9 151.1L112 144" fill="none" stroke="#f0569c" stroke-width="3" stroke-linecap="round"/><circle cx="100" cy="156" r="3" fill="#f7d94c"/>'), { since: '2026-12-27' });
chAdd('top', 'dress-gold', 'Gold party dress', 320, chDress('#e9b949', '#fff', chStar(84, 196, 6, '#fff') + chStar(116, 190, 5, '#fff') + chStar(102, 208, 4, '#fff') + chStar(100, 146, 5, '#fff')), { streak: 5 });

chAdd('bottom', 'shorts-navy', 'Navy shorts', 0, chShorts('#2f3b6b'));
chAdd('bottom', 'shorts-denim', 'Denim shorts', 50, chShorts('#6f9bd1'));
chAdd('bottom', 'leggings', 'Purple leggings', 80, chLeggings('#6f4fb8'));
chAdd('bottom', 'jeans', 'Blue jeans', 90, chJeans('#3f6fb0'));
chAdd('bottom', 'skirt-pink', 'Pink skirt', 90, chSkirt('#f08ab1'));
chAdd('bottom', 'jeans-black', 'Black jeans', 100, chJeans('#2a2c36'));
chAdd('bottom', 'cricket', 'Cricket trousers', 100, chJeans('#f4f4ee'));
chAdd('bottom', 'skirt-tartan', 'Tartan skirt', 110, chSkirt('#c2372d', '<path d="M85 184l-7 32M100 184v32M115 184l7 32M65 200h70" stroke="#fff" stroke-width="2" opacity=".75"/>'));
chAdd('bottom', 'ski', 'Ski pants', 150, chJeans('#2f3b55', '<path d="M76 196v52M124 196v52" stroke="#25b6c9" stroke-width="3"/>'));

chAdd('shoes', 'sneak-white', 'White sneakers', 0, chSneak('#f4f4f6', '#c9ccd4'));
chAdd('shoes', 'jandals', 'Jandals', 40, chJandal('#f2705d'));
chAdd('shoes', 'sneak-red', 'Red sneakers', 60, chSneak('#e2483d'));
chAdd('shoes', 'sneak-mint', 'Mint sneakers', 60, chSneak('#58c9a3'));
chAdd('shoes', 'hitop', 'Purple high tops', 90, chBoot('#7a5bd6', 18));
chAdd('shoes', 'boots-brown', 'Brown boots', 110, chBoot('#8a5a3c', 30));
chAdd('shoes', 'ski', 'Ski boots', 150, chBoot('#e9e9ee', 34, '<path d="M79 236h20M79 246h20M101 236h20M101 246h20" stroke="#e2483d" stroke-width="3"/>'));
chAdd('shoes', 'gold', 'Gold sneakers', 220, chSneak('#e9b949'), { streak: 3 });

chAdd('hat', 'bow-pink', 'Pink bow', 60, chBow('#f06aa8'));
chAdd('hat', 'bow-blue', 'Blue bow', 60, chBow('#4aa3e8'));
chAdd('hat', 'headband', 'Yellow headband', 70, '<path d="M60 72Q100 26 140 72L134 74Q100 38 66 74Z" fill="#f7c843"/>');
chAdd('hat', 'cap', 'Blue cap', 90, chCap('#2f7fd1'));
chAdd('hat', 'beanie-red', 'Red beanie', 100, chBeanie('#e2483d', '#fff'));
chAdd('hat', 'beanie-snow', 'Snowy beanie', 100, chBeanie('#f1f3f7', '#25b6c9'));
chAdd('hat', 'sun', 'Sun hat', 100, '<ellipse cx="100" cy="56" rx="64" ry="11" fill="#f0d9a0"/><path d="M66 56q0-30 34-30t34 30z" fill="#f0d9a0"/><path d="M66 50q34-10 68 0v6q-34-10-68 0z" fill="#e2483d"/>');
chAdd('hat', 'cricket', 'Cricket cap', 110, chCap('#1f6b3f'));
chAdd('hat', 'helmet', 'Ski helmet', 160, '<path d="M56 80q-4-52 44-52t44 52q-6-10-12-12q-32-12-64 0q-6 2-12 12z" fill="#e2483d"/><path d="M96 28h8v29h-8z" fill="#fff" opacity=".85"/>');
chAdd('hat', 'santa', 'Santa hat', 130, '<path d="M60 64q6-42 44-40q26 2 40 22l-8 8q-6-8-14-10q12 8 18 20z" fill="#d6312b"/><path d="M57 58q43-14 86 0v12q-43-14-86 0z" fill="#fff"/><circle cx="142" cy="48" r="9" fill="#fff"/>', { since: '2026-12-21' });
chAdd('hat', 'party', 'Party hat', 100, '<path d="M80 50L100 14L120 50Q100 58 80 50z" fill="#7a5bd6"/><path d="M100 14L120 50Q110 55 100 55z" fill="#000" opacity=".1"/><g fill="#f7d94c"><circle cx="100" cy="30" r="3"/><circle cx="92" cy="44" r="3"/><circle cx="109" cy="45" r="3"/></g><path d="M96 24l-7 16" stroke="#fff" opacity=".25" stroke-width="3" stroke-linecap="round"/><circle cx="100" cy="14" r="6" fill="#f0569c"/><circle cx="98" cy="12" r="2" fill="#fff" opacity=".3"/>', { since: '2026-12-27' });
chAdd('hat', 'crown', 'Crown', 400, '<path d="M72 44l4-26 12 14 12-20 12 20 12-14 4 26z" fill="#f2c230"/><rect x="72" y="40" width="56" height="8" rx="3" fill="#e0a91a"/><circle cx="88" cy="44" r="3" fill="#e2483d"/><circle cx="100" cy="44" r="3" fill="#4aa3e8"/><circle cx="112" cy="44" r="3" fill="#58c9a3"/>', { streak: 10 });

chAdd('face', 'glasses', 'Round glasses', 70, '<g fill="#fff" fill-opacity=".25" stroke="#3a3a4a" stroke-width="3"><circle cx="86" cy="83" r="11"/><circle cx="114" cy="83" r="11"/></g><path d="M97 83h6" stroke="#3a3a4a" stroke-width="3"/>');
chAdd('face', 'sunnies', 'Sunnies', 90, '<path d="M72 80l-12-2M128 80l12-2M98 81h4" stroke="#22232e" stroke-width="3"/><rect x="72" y="74" width="26" height="18" rx="8" fill="#22232e"/><rect x="102" y="74" width="26" height="18" rx="8" fill="#22232e"/>');
chAdd('face', 'hearts', 'Heart sunnies', 120, `<path d="M96 80h8" stroke="#c2356f" stroke-width="3"/><path d="${chHeart}" fill="#f0457b"/><path d="${chHeart}" fill="#f0457b" transform="translate(28)"/>`);
chAdd('face', 'goggles', 'Ski goggles', 130, '<rect x="58" y="77" width="84" height="8" fill="#2b2b36"/><rect x="68" y="69" width="64" height="26" rx="12" fill="#ff9d3c"/><rect x="73" y="73" width="54" height="18" rx="9" fill="#ffd27a" opacity=".6"/>');

chAdd('dye', 'pink', 'Pink hair', 120, '', { col: '#f06aa8' });
chAdd('dye', 'blue', 'Blue hair', 120, '', { col: '#4aa3e8' });
chAdd('dye', 'purple', 'Purple hair', 120, '', { col: '#8a5cd6' });
chAdd('dye', 'mint', 'Mint hair', 120, '', { col: '#35c4a8' });

chAdd('hold', 'book', 'A good book', 60, '<rect x="124" y="168" width="30" height="38" rx="3" fill="#2f7fd1"/><rect x="128" y="172" width="3" height="30" fill="#fff" opacity=".7"/><path d="M136 181h12M136 188h12" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>');
chAdd('hold', 'balloon', 'Balloon', 70, '<path d="M138 186q10-36 26-72" fill="none" stroke="#7d828c" stroke-width="1.5"/><ellipse cx="166" cy="92" rx="17" ry="21" fill="#f2545b"/><path d="M162 113h8l-4-5z" fill="#f2545b"/><ellipse cx="160" cy="84" rx="4" ry="6" fill="#fff" opacity=".5"/>');
chAdd('hold', 'icecream', 'Ice cream', 80, '<path d="M129 172l9 28 9-28z" fill="#e0a860"/><circle cx="138" cy="166" r="11" fill="#f7a8c4"/><circle cx="138" cy="152" r="9" fill="#fff3d6"/>');
chAdd('hold', 'bat', 'Cricket bat', 130, '<g transform="rotate(-18 138 186)"><rect x="134" y="150" width="8" height="40" rx="3" fill="#3b3b46"/><path d="M129 186h18v58a9 9 0 0 1-18 0z" fill="#e6c48f"/><path d="M138 192v50" stroke="#cfa868" stroke-width="2"/></g>');
chAdd('hold', 'skis', 'Skis', 160, '<rect x="140" y="64" width="9" height="200" rx="4.5" fill="#e0457b"/><rect x="152" y="64" width="9" height="200" rx="4.5" fill="#e0457b"/><rect x="139" y="176" width="11" height="10" rx="2" fill="#2b2b36"/><rect x="151" y="176" width="11" height="10" rx="2" fill="#2b2b36"/>');
chAdd('hold', 'wand', 'Star wand', 180, '<path d="M138 190L158 142" stroke="#8a5cd6" stroke-width="4" stroke-linecap="round"/>' + chStar(160, 136, 13, '#f7d94c'), { streak: 3 });
chAdd('hold', 'candycane', 'Candy cane', 80, '<path d="M140 198V146a10 10 0 0 1 20 0v6" fill="none" stroke="#c9ccd4" stroke-width="9" stroke-linecap="round"/><path d="M140 198V146a10 10 0 0 1 20 0v6" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M140 198V146a10 10 0 0 1 20 0v6" fill="none" stroke="#e2312d" stroke-width="7" stroke-dasharray="6 6"/>', { since: '2026-12-21' });
chAdd('hold', 'sparkler', 'Sparkler', 90, '<path d="M138 192L156 132" stroke="#8d95a3" stroke-width="3" stroke-linecap="round"/><path d="M162 126L170 126M160.5 129.5L166.2 135.2M157 131L157 139M153.5 129.5L147.8 135.2M152 126L144 126M153.5 122.5L147.8 116.8M157 121L157 113M160.5 122.5L166.2 116.8" fill="none" stroke="#ffd866" stroke-width="2" stroke-linecap="round"/><circle cx="157" cy="126" r="4" fill="#fff3b0"/>', { since: '2026-12-27' });
chAdd('hold', 'trophy', 'Trophy', 300, '<path d="M124 150h28v12a14 14 0 0 1-28 0z" fill="#f2c230"/><path d="M124 154h-6a6 6 0 0 0 6 10M152 154h6a6 6 0 0 1-6 10" fill="none" stroke="#f2c230" stroke-width="3"/><rect x="135" y="174" width="6" height="10" fill="#e0a91a"/><rect x="128" y="183" width="20" height="6" rx="2" fill="#e0a91a"/>', { streak: 7 });
chAdd('dye', 'silver', 'Silver hair', 120, '', { col: '#c3cbd8', since: '2026-12-27' });

chAdd('pet', 'hamster', 'Hamster', 120, chPet('🐹'));
chAdd('pet', 'puppy', 'Puppy', 160, chPet('🐶'));
chAdd('pet', 'kitten', 'Kitten', 160, chPet('🐱'));
chAdd('pet', 'bunny', 'Bunny', 180, chPet('🐰'));
chAdd('pet', 'penguin', 'Penguin', 220, chPet('🐧'));
chAdd('pet', 'fox', 'Fox', 260, chPet('🦊'));
chAdd('pet', 'unicorn', 'Unicorn', 400, chPet('🦄'), { streak: 5 });
chAdd('pet', 'dragon', 'Dragon', 500, chPet('🐉'), { streak: 7 });
chAdd('pet', 'reindeer', 'Reindeer', 240, chPet('🦌'), { since: '2026-12-21' });

chAdd('place', 'room', 'Her room', 0, '<rect width="200" height="280" fill="#fdf0dc"/><rect x="11" y="24" width="54" height="58" rx="7" fill="#fff"/><rect x="15" y="28" width="46" height="50" rx="4" fill="#bfe3fb"/><circle cx="49" cy="41" r="6.5" fill="#ffd866"/><path d="M15 64q12-11 23-4t23-7v21a4 4 0 0 1-4 4h-38a4 4 0 0 1-4-4z" fill="#8fd19e"/><path d="M38 28v50M15 53h46" fill="none" stroke="#fff" stroke-width="3"/><rect x="8" y="80" width="60" height="5.5" rx="2.75" fill="#f1dcc0"/><path d="M0 9q100 20 200 0" fill="none" stroke="#cdb99a" stroke-width="1.4"/><g fill="#ffd866" opacity=".3"><circle cx="22" cy="14.5" r="6"/><circle cx="62" cy="19.5" r="6"/><circle cx="100" cy="21" r="6"/><circle cx="138" cy="19.5" r="6"/><circle cx="178" cy="14.5" r="6"/></g><g fill="#ffcf4a"><circle cx="22" cy="14.5" r="2.8"/><circle cx="62" cy="19.5" r="2.8"/><circle cx="100" cy="21" r="2.8"/><circle cx="138" cy="19.5" r="2.8"/><circle cx="178" cy="14.5" r="2.8"/></g><rect x="146" y="98" width="50" height="5" rx="2.5" fill="#e6c99c"/><rect x="151" y="78" width="7" height="20" rx="1.5" fill="#f2705d"/><rect x="159" y="74" width="6" height="24" rx="1.5" fill="#58c9a3"/><rect x="166" y="81" width="8" height="17" rx="1.5" fill="#7a5bd6"/><path d="M185 88q-8-9-3-18q4 8 3 18zM185 88q8-8 4-17q-5 7-4 17z" fill="#4fb98a"/><path d="M179 87h12l-2 11h-8z" fill="#fff"/><rect y="230" width="200" height="8" fill="#fff8ec"/><rect y="237" width="200" height="43" fill="#e7cda6"/><path d="M0 251h200M0 266h200M44 237v14M124 237v14M84 251v15M164 251v15M30 266v14M110 266v14" fill="none" stroke="#d6b98b" stroke-width="1.2"/><ellipse cx="100" cy="265" rx="76" ry="11.5" fill="#f6a5b8"/><ellipse cx="100" cy="265" rx="64" ry="8.6" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.8" stroke-dasharray="4 4"/>');
chAdd('place', 'beach', 'The beach', 150, '<rect width="200" height="280" fill="#bfe6ff"/><circle cx="162" cy="44" r="20" fill="#ffd34d"/><rect y="150" width="200" height="70" fill="#4bb5d8"/><path d="M0 166q25-8 50 0t50 0t50 0t50 0" fill="none" stroke="#fff" stroke-width="2.5" opacity=".7"/><rect y="214" width="200" height="66" fill="#f4e0a8"/>');
chAdd('place', 'oval', 'Cricket oval', 150, '<rect width="200" height="280" fill="#bfe3ff"/><ellipse cx="46" cy="44" rx="22" ry="9" fill="#fff"/><ellipse cx="150" cy="70" rx="26" ry="10" fill="#fff"/><rect y="170" width="200" height="16" fill="#8794a8"/><rect y="186" width="200" height="94" fill="#5fae5a"/><ellipse cx="100" cy="258" rx="92" ry="20" fill="#6dbd66"/><g fill="#f3e6c8"><rect x="168" y="204" width="3" height="34"/><rect x="175" y="204" width="3" height="34"/><rect x="182" y="204" width="3" height="34"/><rect x="167" y="202" width="19" height="3"/></g>');
chAdd('place', 'snow', 'Ski field', 180, '<rect width="200" height="280" fill="#d6ecfb"/><path d="M0 210L46 104l30 52 38-86 86 140z" fill="#9db7cf"/><path d="M46 104L32 136l12-8 10 10 8-6zM114 70L98 106l12-10 12 14 12-8z" fill="#fff"/><rect y="206" width="200" height="74" fill="#fff"/><path d="M0 224q50-14 100 0t100 0v56h-200z" fill="#eaf3fb"/><g fill="#fff"><circle cx="24" cy="40" r="2.5"/><circle cx="170" cy="30" r="2.5"/><circle cx="160" cy="98" r="2"/><circle cx="18" cy="124" r="2"/><circle cx="184" cy="150" r="2.5"/></g>');
chAdd('place', 'lake', 'Lake at sunset', 200, '<rect width="200" height="280" fill="#ffd08a"/><rect width="200" height="110" fill="#f79a5c"/><rect width="200" height="70" fill="#d9617c"/><rect width="200" height="34" fill="#7d4f9c"/><circle cx="100" cy="152" r="22" fill="#fff0bf"/><path d="M0 170l40-52 30 30 40-60 50 56 40-30v56z" fill="#3b3f6b"/><rect y="168" width="200" height="64" fill="#6f7fc0"/><rect x="86" y="176" width="28" height="4" rx="2" fill="#fff0bf" opacity=".8"/><rect x="91" y="188" width="18" height="3" rx="1.5" fill="#fff0bf" opacity=".6"/><rect y="230" width="200" height="50" fill="#4f6b45"/>');
chAdd('place', 'rainbow', 'Rainbow hill', 220, '<rect width="200" height="280" fill="#d9f0ff"/><g fill="none" stroke-width="9"><circle cx="100" cy="236" r="118" stroke="#ef5b5b"/><circle cx="100" cy="236" r="109" stroke="#f6a13c"/><circle cx="100" cy="236" r="100" stroke="#f7d94c"/><circle cx="100" cy="236" r="91" stroke="#5bc470"/><circle cx="100" cy="236" r="82" stroke="#4aa3e8"/><circle cx="100" cy="236" r="73" stroke="#8a6bd8"/></g><path d="M0 236q100-40 200 0v44h-200z" fill="#7ccf73"/>');
chAdd('place', 'space', 'Outer space', 280, '<rect width="200" height="280" fill="#1b1740"/><g fill="#fff"><circle cx="22" cy="30" r="1.8"/><circle cx="60" cy="58" r="1.4"/><circle cx="96" cy="20" r="1.8"/><circle cx="30" cy="120" r="1.4"/><circle cx="178" cy="118" r="1.8"/><circle cx="120" cy="150" r="1.2"/><circle cx="16" cy="190" r="1.6"/><circle cx="186" cy="200" r="1.4"/></g><circle cx="158" cy="56" r="22" fill="#f2a65a"/><ellipse cx="158" cy="56" rx="36" ry="8" fill="none" stroke="#f7d9a8" stroke-width="3"/><ellipse cx="100" cy="292" rx="170" ry="56" fill="#8d8aa8"/><circle cx="40" cy="266" r="8" fill="#7a7796"/><circle cx="164" cy="270" r="6" fill="#7a7796"/>');
chAdd('place', 'xmas-eve', 'Christmas Eve', 320, '<rect width="200" height="280" fill="#1f2a52"/><g fill="#fff"><circle cx="24" cy="34" r="2"/><circle cx="62" cy="70" r="1.6"/><circle cx="132" cy="26" r="1.8"/><circle cx="118" cy="100" r="1.4"/><circle cx="28" cy="150" r="2"/><circle cx="70" cy="206" r="1.6"/><circle cx="134" cy="180" r="1.6"/><circle cx="18" cy="210" r="1.8"/></g><circle cx="168" cy="46" r="16" fill="#fff4cc"/><rect y="226" width="200" height="54" fill="#eef4fb"/><path d="M0 238q50-12 100 0t100 0v42h-200z" fill="#fff"/><rect x="167" y="212" width="10" height="18" fill="#7a4a2c"/><path d="M172 112l-18 38h10l-14 30h10l-14 34h52l-14-34h10l-14-30h10z" fill="#1f7a4a"/><circle cx="166" cy="158" r="3" fill="#f2545b"/><circle cx="180" cy="170" r="3" fill="#f7d94c"/><circle cx="160" cy="196" r="3" fill="#4aa3e8"/><circle cx="186" cy="204" r="3" fill="#f2545b"/><circle cx="174" cy="188" r="3" fill="#fff"/>' + chStar(172, 110, 9, '#f7d94c'), { streak: 7, since: '2026-12-21' });
chAdd('place', 'new-year', 'New Year sky', 300, '<rect width="200" height="280" fill="#1c1d45"/><g fill="#fff"><circle cx="96" cy="16" r="1.6"/><circle cx="70" cy="104" r="1.4"/><circle cx="136" cy="96" r="1.4"/><circle cx="12" cy="200" r="1.6"/><circle cx="190" cy="196" r="1.6"/><circle cx="120" cy="22" r="1.2"/></g><path d="M38 58L54 58M36.2 62.2L47.6 73.6M32 64L32 80M27.8 62.2L16.4 73.6M26 58L10 58M27.8 53.8L16.4 42.4M32 52L32 36M36.2 53.8L47.6 42.4" fill="none" stroke="#f0569c" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="58" r="3" fill="#f0569c"/><path d="M173 46L186 46M171.5 49.5L180.7 58.7M168 51L168 64M164.5 49.5L155.3 58.7M163 46L150 46M164.5 42.5L155.3 33.3M168 41L168 28M171.5 42.5L180.7 33.3" fill="none" stroke="#f7d94c" stroke-width="3" stroke-linecap="round"/><circle cx="168" cy="46" r="3" fill="#f7d94c"/><path d="M174 140L183 140M172.8 142.8L179.2 149.2M170 144L170 153M167.2 142.8L160.8 149.2M166 140L157 140M167.2 137.2L160.8 130.8M170 136L170 127M172.8 137.2L179.2 130.8" fill="none" stroke="#5fd4f0" stroke-width="2.5" stroke-linecap="round"/><circle cx="170" cy="140" r="2.5" fill="#5fd4f0"/><path d="M30 150L38 150M28.8 152.8L34.5 158.5M26 154L26 162M23.2 152.8L17.5 158.5M22 150L14 150M23.2 147.2L17.5 141.5M26 146L26 138M28.8 147.2L34.5 141.5" fill="none" stroke="#8fe3b0" stroke-width="2.5" stroke-linecap="round"/><circle cx="26" cy="150" r="2.5" fill="#8fe3b0"/><path d="M0 226q50-14 110-4t90-8v66h-200z" fill="#2b3058"/><rect y="244" width="200" height="36" fill="#363c68"/><path d="M0 252q50-6 100 0t100 0" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="2"/>', { streak: 5, since: '2026-12-27' });

const CH_BY = {};
CH_ITEMS.forEach((it) => { CH_BY[it.id] = it; });

/* ---- what she has, what she is wearing ---- */
const chGet = (st = S) => { const c = (st && st.char) || {}; return Object.assign({ skin: 1, hair: 'long', hairCol: 'brown', name: '' }, c, { wear: Object.assign({}, c.wear || {}) }); };
const chSpent = (st = S) => ((st && st.buys) || []).reduce((a, b) => a + (b.cost || 0), 0);
const chWallet = (st = S) => Math.max(0, xpTotal(st) - chSpent(st));
const chOwns = (id, st = S) => { const it = CH_BY[id]; return !!it && (!it.price || ((st && st.buys) || []).some((b) => b.item === id)); };
function chWearing(c, slot, st = S) {
  const v = c.wear[slot];
  if (v && chOwns(v, st) && CH_BY[v].slot === slot) return v;
  if (v === '' && !CH_MUST.includes(slot)) return '';
  return CH_START[slot] || '';
}
// the streak sale: keeping up to date makes her XP go further. [streak days, percent off], biggest first
const CH_SALE = [[7, 20], [3, 10]];
const chSaleNow = (streakNow) => { const s = CH_SALE.find(([d]) => streakNow >= d); return s ? s[1] : 0; };
const chPrice = (it, streakNow) => { const off = chSaleNow(streakNow); return off && it.price ? Math.max(5, Math.round((it.price * (100 - off)) / 500) * 5) : it.price; };
const chCanBuy = (it, wallet, streakNow) => !!it.price && wallet >= chPrice(it, streakNow) && !(it.streak && streakNow < it.streak);
// things added in the last two weeks carry a New tag (a day early is fine: the agent works on New Zealand time)
const CH_NEW_DAYS = 14;
const chIsNew = (it) => { if (!it.since) return false; const d = Math.round((Date.parse(today()) - Date.parse(it.since)) / 864e5); return d >= -1 && d < CH_NEW_DAYS; };
const chNewOnes = (st = S) => CH_ITEMS.filter((it) => chIsNew(it) && !chOwns(it.id, st));
const chNames = (list, max = 3) => { const n = list.slice(0, max).map((it) => `<b>${esc(it.name)}</b>`), more = list.length - n.length; return more > 0 ? `${n.join(', ')} and ${more} more` : n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n.join(''); };

function charSVG(c, o = {}) {
  const st = o.st || S, t = o.try || {};
  const worn = (slot) => CH_BY[slot in t ? t[slot] : chWearing(c, slot, st)] || null;
  const g = (it, k = 'svg') => (it && it[k]) || '';
  const dye = worn('dye'), hair = CH_HAIRS[c.hair] || CH_HAIRS.long;
  const top = worn('top') || CH_BY[CH_START.top], bottom = worn('bottom') || CH_BY[CH_START.bottom];
  const body = [g(worn('place')), '<ellipse cx="100" cy="266" rx="47" ry="5.6" fill="#000" opacity=".13"/><ellipse cx="100" cy="266" rx="30" ry="3.4" fill="#000" opacity=".1"/>', `<g class="ch-pet">${g(worn('pet'))}</g>`,
    '<g class="ch-fig">', hair.back, g(top, 'under'), CH_LEGS, g(worn('shoes')), top.dress ? '' : g(bottom), CH_NECK, g(top), CH_ARMS, g(top, 'over'), CH_HEAD, CH_FACE, hair.front, g(worn('face')), g(worn('hat')), g(worn('hold')), '</g>'].join('')
    .replace(/\{skin\}/g, CH_SKIN[c.skin] || CH_SKIN[1]).replace(/\{hair\}/g, (dye && dye.col) || CH_HAIRCOL[c.hairCol] || CH_HAIRCOL.brown).replace(/\{brow\}/g, CH_HAIRCOL[c.hairCol] || CH_HAIRCOL.brown).replace(/\{tie\}/g, '#f06aa8');
  return `<svg class="ch-svg" viewBox="${CH_ZOOM[o.zoom] || '0 0 200 280'}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(o.label || c.name || 'My character')}">${body}</svg>`;
}
// other files call these three; a fault in here must never break a lesson, Today or Me
function charSafe(fn) { try { return fn(); } catch (e) { console.error(e); return ''; } }

/* ---- the cards on Today, Me and the Done screen ---- */
function charCard() {
  return charSafe(() => {
    const c = chGet(), wallet = chWallet(), now = streakInfo().now;
    const fresh = !(S.char && S.char.setAt) && !(S.buys || []).length;
    const can = CH_ITEMS.filter((it) => !chOwns(it.id) && chCanBuy(it, wallet, now)).length;
    const line = fresh ? 'She is yours to name and dress. Spend the XP you earn on clothes, pets and places for her.'
      : `<b>${wallet} XP</b> to spend. ${can ? `You can afford ${plural(can, 'thing')} in the shop right now.` : 'Your next lesson gets you closer to something new.'}`;
    const newOnes = chNewOnes();
    const newLine = newOnes.length ? `<p class="small ch-newline"><span class="ch-new">New</span> ${chNames(newOnes)} ${newOnes.length === 1 ? 'has' : 'have'} just arrived in the shop.</p>` : '';
    return `<div class="card ch-card"><a class="ch-mini" href="#/character" aria-label="Open my character">${charSVG(c)}</a>
      <div class="grow"><h2>${fresh ? 'Meet your character' : esc(c.name || 'My character')}</h2><p class="small">${line}</p>${newLine}
      <div class="step-nav" style="margin-top:10px"><a class="btn small soft" href="#/character">${fresh ? 'Meet her' : 'Dress her and shop'}</a></div></div></div>`;
  });
}
function charDoneCard(earned) {
  return charSafe(() => {
    const c = chGet(), wallet = chWallet(), now = streakInfo().now, before = wallet - (earned || 0);
    const fresh = CH_ITEMS.filter((it) => !chOwns(it.id) && chCanBuy(it, wallet, now) && chPrice(it, now) > before).sort((a, b) => b.price - a.price).slice(0, 3);
    return `<div class="card ch-card"><a class="ch-mini" href="#/character" aria-label="Open my character">${charSVG(c)}</a>
      <div class="grow"><p><b>${wallet} XP</b> to spend${c.name ? ` on ${esc(c.name)}` : ''}.</p>
      ${fresh.length ? `<p class="small" style="margin-top:4px">That session means you can now afford: <b>${fresh.map((it) => esc(it.name)).join(', ')}</b>.</p>` : ''}
      <div class="step-nav" style="margin-top:10px"><a class="btn small soft" href="#/character">Visit the shop</a></div></div></div>`;
  });
}
// the parent view: what she has bought, so Dad can see where the XP went
function charParentCard(st) {
  return charSafe(() => {
    const buys = (st.buys || []).slice().sort((a, b) => (b.t || 0) - (a.t || 0));
    const c = chGet(st);
    return `<div class="card ch-card"><span class="ch-mini">${charSVG(c, { st })}</span><div class="grow"><h2>Her character${c.name ? `: ${esc(c.name)}` : ''}</h2>
      <p class="small">${chWallet(st)} XP to spend. ${buys.length ? `${plural(buys.length, 'thing')} bought for ${chSpent(st)} XP in all.` : 'Nothing bought yet.'} Spending never changes her level, her daily goal, your rewards or the lock.</p>
      ${buys.length ? `<p class="tiny muted" style="margin-top:4px">Latest: ${buys.slice(0, 6).map((b) => `${esc((CH_BY[b.item] || {}).name || b.item)} (${fmtDM(b.date)})`).join(', ')}.</p>` : ''}</div></div>`;
  });
}

/* ---- the character page: her, her look, and the shop ---- */
const CH_UI = { slot: 'top', arm: '', armT: null };
function renderCharacter() {
  const c = chGet(), wallet = chWallet(), info = streakInfo(), spent = chSpent();
  const newIn = {}; chNewOnes().forEach((it) => { newIn[it.slot] = true; });
  const chips = [['look', 'Her look']].concat(CH_SLOTS).map(([k, n]) => `<button type="button" class="ch-chip${CH_UI.slot === k ? ' on' : ''}" data-action="ch-slot" data-slot="${k}" aria-pressed="${CH_UI.slot === k}">${n}${newIn[k] ? '<i class="ch-dot" title="Something new"></i>' : ''}</button>`).join('');
  let body;
  if (CH_UI.slot === 'look') {
    body = `<div class="ch-look"><h3>Her name</h3><div class="ch-name"><input id="ch-name" type="text" maxlength="16" value="${esc(c.name)}" placeholder="Give her a name" autocomplete="off"><button type="button" class="btn small soft" data-action="ch-name">Save</button></div>
      <h3>Skin</h3><div class="row">${CH_SKIN.map((col, i) => `<button type="button" class="ch-sw${c.skin === i ? ' on' : ''}" style="background:${col}" data-action="ch-look" data-k="skin" data-v="${i}" aria-label="Skin tone ${i + 1}"></button>`).join('')}</div>
      <h3>Hair</h3><div class="ch-grid">${Object.entries(CH_HAIRS).map(([k, h]) => `<button type="button" class="ch-item${c.hair === k ? ' on' : ''}" data-action="ch-look" data-k="hair" data-v="${k}"><span class="ch-prev">${charSVG(Object.assign({}, c, { hair: k }), { zoom: 'hair', try: { hat: '' }, label: h.name })}</span><b>${h.name}</b></button>`).join('')}</div>
      <h3>Hair colour</h3><div class="row">${Object.entries(CH_HAIRCOL).map(([k, col]) => `<button type="button" class="ch-sw${c.hairCol === k ? ' on' : ''}" style="background:${col}" data-action="ch-look" data-k="hairCol" data-v="${k}" aria-label="${CH_HAIRCOL_NAMES[k]} hair"></button>`).join('')}</div>
      <p class="tiny muted" style="margin-top:10px">Everything on this page is free. Brighter hair colours are in the shop under Hair colour.</p></div>`;
  } else {
    const on = chWearing(c, CH_UI.slot);
    const items = CH_ITEMS.filter((it) => it.slot === CH_UI.slot).sort((a, b) => (chOwns(b.id) - chOwns(a.id)) || (a.price - b.price));
    body = `<div class="ch-grid">${items.map((it) => {
      const owned = chOwns(it.id), isOn = on === it.id, locked = !owned && it.streak && info.now < it.streak, price = chPrice(it, info.now), short = !owned && wallet < price;
      const tag = price < it.price ? `<s>${it.price}</s> ${price} XP` : `${it.price} XP`; // the streak sale shows the old price struck through
      const foot = isOn ? `<span class="ch-tag on">${CH_ON_WORD[it.slot] || 'Wearing'}</span>` : owned ? '<span class="ch-tag">Yours</span>'
        : CH_UI.arm === it.id ? '<span class="ch-tag buy">Tap again to buy</span>'
        : locked ? `<span class="ch-tag lock">${it.streak}-day streak</span><span class="ch-price short">${it.price} XP</span>`
        : `<span class="ch-price${short ? ' short' : ''}">${tag}</span>`;
      return `<button type="button" class="ch-item${isOn ? ' on' : ''}${locked ? ' locked' : ''}${it.streak ? ' special' : ''}" data-action="ch-item" data-id="${it.id}">${!owned && chIsNew(it) ? '<span class="ch-new corner">New</span>' : ''}<span class="ch-prev">${charSVG(c, { try: { [it.slot]: it.id }, zoom: it.slot, label: it.name })}</span><b>${esc(it.name)}</b>${foot}</button>`;
    }).join('')}</div>
    <p class="tiny muted" style="margin-top:10px">Tap something that is yours to put it on${CH_MUST.includes(CH_UI.slot) ? '' : ', and tap it again to take it off'}. Tap something with a price to buy it, then tap again to say yes.</p>`;
  }
  app().innerHTML = `${hello(esc(c.name || 'My character'), 'Spend the XP you earn on clothes, pets and places.')}
    <div class="ch-page"><div class="card ch-side"><div class="ch-stage">${charSVG(c)}</div>
      <div class="ch-info"><div class="ch-wallet">${wallet} XP</div><p class="small"><b>to spend.</b> You have earned ${xpTotal()} XP in all${spent ? ` and spent ${spent}` : ''}.</p>
        <p class="small muted" style="margin-top:6px">Spending never lowers your level or your rewards from Dad.</p>
        <p class="small" style="margin-top:10px">${flame(info.now)} <b>${info.now}-day streak.</b> ${chSaleLine(info.now)} ${chStreakLine(info.now)}</p></div></div>
    <div class="ch-main"><div class="ch-chips" role="group" aria-label="Sections">${chips}</div>
      <div class="card">${body}</div>
      <div class="step-nav"><a class="btn ghost" href="#/today">Back to Today</a></div></div></div>`;
}
function chSaleLine(now) {
  const off = chSaleNow(now), next = CH_SALE.slice().reverse().find(([d]) => d > now);
  return `${off ? `<b>Streak sale: ${off}% off everything in the shop.</b> ` : ''}${next ? `A ${next[0]}-day streak takes ${next[1]}% off everything.` : ''}`;
}
function chStreakLine(now) {
  const specials = CH_ITEMS.filter((it) => it.streak && !chOwns(it.id)).sort((a, b) => a.streak - b.streak);
  if (!specials.length) return 'You own every streak special.';
  const open = specials.filter((it) => it.streak <= now), next = specials.find((it) => it.streak > now);
  return `${open.length ? `Your streak has opened ${plural(open.length, 'streak special')}: ${open.map((it) => esc(it.name)).join(', ')}. ` : ''}${next ? `A ${next.streak}-day streak opens the ${esc(next.name)}.` : ''}`;
}
function chSet(patch) { S.char = Object.assign(chGet(), patch, { setAt: Date.now() }); save(); }
function charAction(a, el) {
  if (a === 'ch-slot') { CH_UI.slot = el.dataset.slot; CH_UI.arm = ''; return renderCharacter(); }
  if (a === 'ch-look') {
    const k = el.dataset.k; if (!['skin', 'hair', 'hairCol'].includes(k)) return;
    chSet({ [k]: k === 'skin' ? Number(el.dataset.v) : el.dataset.v }); return renderCharacter();
  }
  if (a === 'ch-name') {
    const v = ((document.getElementById('ch-name') || {}).value || '').trim().slice(0, 16);
    chSet({ name: v }); renderCharacter(); return toast(v ? `Say hello to ${v}.` : 'Name cleared.');
  }
  if (a === 'ch-item') return chTap(el.dataset.id);
}
function chTap(id) {
  const it = CH_BY[id]; if (!it) return;
  const c = chGet();
  if (chOwns(id)) {
    const wear = Object.assign({}, c.wear);
    if (chWearing(c, it.slot) === id) {
      if (CH_MUST.includes(it.slot)) return toast('Pick a different one to swap it.');
      wear[it.slot] = '';
    } else wear[it.slot] = id;
    chSet({ wear }); return renderCharacter();
  }
  const now = streakInfo().now, wallet = chWallet(), price = chPrice(it, now);
  if (it.streak && now < it.streak) return toast(`The ${it.name} is a streak special. It opens at a ${it.streak}-day streak, and you are on ${now}.`);
  if (wallet < price) return toast(`${price - wallet} more XP and the ${it.name} is yours. A lesson earns about 150.`);
  if (CH_UI.arm !== id) { // first tap arms it, the second buys (never a browser pop-up)
    CH_UI.arm = id; clearTimeout(CH_UI.armT);
    CH_UI.armT = setTimeout(() => { if (CH_UI.arm === id) { CH_UI.arm = ''; if (currentPage() === 'character') renderCharacter(); } }, 6000);
    return renderCharacter();
  }
  CH_UI.arm = ''; clearTimeout(CH_UI.armT);
  S.buys = (S.buys || []).filter((b) => b.item !== id).concat([{ id: 'buy-' + id, item: id, cost: price, t: Date.now(), date: today() }]);
  S.char = Object.assign(c, { wear: Object.assign({}, c.wear, { [it.slot]: id }), setAt: Date.now() });
  save(); renderCharacter(); confetti(); toast(`The ${it.name} is yours.`);
}

/* ---------------- routing ---------------- */
let lastDay = '', lastRender = 0;
const currentPage = () => (location.hash || '#/today').replace(/^#\/?/, '').split('/')[0];
function setTab(name) { document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === name)); }
function paintXP() {
  const p = document.getElementById('xp-pill');
  if (!p) return;
  if (MODE !== 'student' || !S || !S.profile.theme || !COURSE) { p.hidden = true; return; }
  const tot = xpTotal();
  p.hidden = false;
  p.textContent = `Level ${levelOf(tot).level} · ${tot} XP`;
}
function route() {
  if (/^#(join|parent)=/.test(location.hash)) { readHashKeys(); location.reload(); return; } // a link opened in a tab that already had the app
  const page = currentPage();
  closeSheet();
  stopSpeaking();
  lastDay = today(); lastRender = Date.now();
  if (MODE === 'parent') return renderParent();
  if (updateWaiting && !['run', 'game', 'arcade'].includes(page)) { location.reload(); return; }
  document.body.classList.remove('onboard');
  if (page !== 'run' && RUN) { saveRun(); RUN = null; }
  if (page !== 'game' && GAME) { GAME = null; clearInterval(timerInt); }
  if (page !== 'arcade' && ARC) stopArcade(); // Comet Patrol (35-arcade.js) ends its game and stops its sounds
  document.body.classList.toggle('in-run', ['run', 'game', 'arcade'].includes(page));
  window.scrollTo(0, 0);
  paintXP();
  switch (page) {
    case 'run':
      if (RUN) return renderRun();
      if (savedRun()) return guard(resumeRun)();
      location.hash = '#/today'; return;
    case 'game':
      if (GAME) return renderGame();
      location.hash = '#/games'; return;
    case 'arcade':
      if (ARC) return renderArcade();
      location.hash = '#/games'; return;
    case 'map': setTab('map'); return renderMap();
    case 'games': setTab('games'); return renderGames();
    case 'plan': setTab('plan'); return renderPlan();
    case 'me': setTab('me'); return renderMe();
    case 'character': // her character and its shop (45-character.js)
      if (!S.profile.theme) { location.hash = '#/today'; return; }
      setTab('me'); return renderCharacter();
    default: setTab('today'); return renderToday();
  }
}

/* ---------------- answering ---------------- */
function qItem() { const it = cur(); return it && it.k === 'q' ? it : null; }
function answerPick(k) {
  const it = qItem(); if (!it) return;
  const st = qState(it); if (st.done) return;
  st.picked = k; st.tries++; st.right = k === it.q.a; st.done = true;
  onAnswered(it);
}
function answerNum() {
  const it = qItem(); if (!it) return;
  const st = qState(it); if (st.done) return;
  const raw = (document.getElementById('ans') || {}).value || '';
  st.input = raw;
  const r = checkNum(it.q, raw);
  if (r.bad) { st.nudge = r.empty ? 'Type your answer first.' : 'That does not look like a number. Try something like 12, −4, 3/4, 1 1/2 or 2.5.'; saveRun(); return renderRun(); }
  if (r.formMsg) { st.nudge = r.formMsg; saveRun(); return renderRun(); }
  st.tries++;
  if (r.ok) { st.right = true; st.done = true; st.nudge = ''; return onAnswered(it); }
  // in a lesson a typed answer gets a second go, with a hint when it is a common slip
  if (runMode(it) === 'learn' && st.tries === 1) { st.nudge = r.hint || 'Not quite. Check your working and have another go.'; saveRun(); return renderRun(); }
  st.right = false; st.done = true; st.nudge = '';
  onAnswered(it);
}
function sortTok(i) {
  const it = qItem(); if (!it) return;
  const st = qState(it); if (st.done) return;
  st.sel = st.sel === i ? undefined : i;
  saveRun(); renderRun();
}
function sortPlace(i, g) {
  const it = qItem(); if (!it) return;
  const st = qState(it); if (st.done || i === undefined || Number.isNaN(i)) return;
  if (g < 0) delete st.placed[i]; else st.placed[i] = g;
  st.sel = undefined;
  saveRun(); renderRun();
}
function answerSort() {
  const it = qItem(); if (!it) return;
  const st = qState(it); if (st.done) return;
  if (it.q.items.some((_, i) => st.placed[i] === undefined)) return toast('Put every one in a group first.');
  st.tries++; st.sel = undefined; st.right = it.q.items.every((x, i) => st.placed[i] === x[1]); st.done = true;
  onAnswered(it);
}
function orderMove(p, d) {
  const it = qItem(); if (!it) return;
  const st = qState(it), q = p + d; if (st.done || q < 0 || q >= st.arr.length) return;
  [st.arr[p], st.arr[q]] = [st.arr[q], st.arr[p]];
  saveRun(); renderRun();
}
function answerOrder() {
  const it = qItem(); if (!it) return;
  const st = qState(it); if (st.done) return;
  st.tries++; st.right = st.arr.every((k, pos) => k === pos); st.done = true;
  onAnswered(it);
}
function markGuessed() {
  const it = qItem(); if (!it) return;
  const st = it.st; if (!st || !st.right || st.guessed) return;
  st.guessed = true;
  // an honest guess is not remembering: put the skill back where it was and bring it back tomorrow
  if (st.prev) S.review[it.lesson] = Object.assign(st.prev, { due: addDays(today(), 1), t: Date.now() });
  else if (S.review[it.lesson]) Object.assign(S.review[it.lesson], { due: addDays(today(), 1), t: Date.now() });
  const f = (S.followups || []).filter((x) => x.key === it.key && x.date === today()).pop();
  if (f) { f.right = false; f.guessed = true; }
  startMiss(it, true);
  saveRun(); renderRun();
}
function openTwin() {
  const it = qItem(); if (!it || !it.st) return;
  const ui = it.st.ui || (it.st.ui = { t0: Date.now() });
  const tw = makeTwin(it);
  if (!tw || !['mcq', 'num'].includes(tw.t)) return toast('No question like it for this one. Have a look at the step by step.');
  ui.twin = tw;
  saveRun(); renderRun();
  const ti = document.getElementById('twin-ans'); if (ti) ti.focus({ preventScroll: true });
}
function twinDone(it, right) {
  const ts = it.st.ui.twinSt;
  ts.done = true; ts.right = right; ts.nudge = '';
  updMiss(it, { twin: right });
  if (right) addXP(XP.twin, 'twin');
  saveRun(); renderRun();
}
function twinPick(k) {
  const it = qItem(); if (!it || !it.st.ui || !it.st.ui.twinSt || it.st.ui.twinSt.done) return;
  it.st.ui.twinSt.picked = k;
  twinDone(it, k === it.st.ui.twin.a);
}
function twinNum() {
  const it = qItem(); if (!it || !it.st.ui || !it.st.ui.twinSt || it.st.ui.twinSt.done) return;
  const ts = it.st.ui.twinSt, raw = (document.getElementById('twin-ans') || {}).value || '';
  ts.input = raw;
  const r = checkNum(it.st.ui.twin, raw);
  if (r.bad) { ts.nudge = r.empty ? 'Type your answer first.' : 'That does not look like a number.'; return renderRun(); }
  if (r.formMsg) { ts.nudge = r.formMsg; return renderRun(); }
  twinDone(it, !!r.ok);
}
function ownCheck() {
  const it = qItem(); if (!it || !it.st.ui) return;
  const v = ((document.getElementById('own-text') || {}).value || '').trim();
  if (v.length < 3) return toast('Write a sentence first, in your own words.');
  it.st.ui.ownText = v.slice(0, 600);
  updMiss(it, { own: it.st.ui.ownText });
  addXP(XP.own, 'own');
  saveRun(); renderRun();
}
function sendFlag() {
  const box = document.getElementById('flag-note');
  const note = ((box || {}).value || '').trim();
  if (!note) return toast('Write a few words about what is confusing.');
  const it = cur() || {};
  (S.flags = S.flags || []).push({ id: uid(), t: Date.now(), date: today(), lesson: it.lesson || (RUN && RUN.lesson) || '', key: it.key || '', where: it.src || it.k || '',
    q: it.q ? plain(it.q.q).slice(0, 160) : it.title ? plain(it.title).slice(0, 160) : '', note: note.slice(0, 1000) });
  save();
  toast('Sent to Dad. Thank you, that really helps.');
  const d = box.closest('details'); if (d) d.open = false;
  box.value = '';
}
function markDayOff(d) {
  if (!dayOff(d)) S.profile.daysOff = (S.profile.daysOff || []).concat(d).sort();
  save();
}

/* ---------------- every button in the app ---------------- */
const ACTIONS = {
  // Today
  'start-today': () => startToday(),
  'start-lesson': (el) => { closeSheet(); return startLesson(el.dataset.id, true); },
  resume: () => resumeRun(),
  'drop-run': (el) => { if (!armed(el, 'Tap again to start fresh')) return; clearRun(); renderToday(); },
  swap: () => { const t = today(); S.profile.swap = S.profile.swap === t ? '' : t; save(false); renderToday(); },
  'day-off': (el) => { if (!armed(el, 'Tap again to take today off')) return; markDayOff(today()); renderToday(); toast('Enjoy your day off. Your streak is safe.'); },
  'day-off-past': (el) => { if (!armed(el, 'Tap again to mark it a day off')) return; markDayOff(el.dataset.d); route(); toast('Marked as a day off.'); },
  'day-off-undo': () => { const t = today(); S.profile.daysOff = (S.profile.daysOff || []).filter((d) => d !== t); save(); renderToday(); },
  boss: () => startBoss(),
  'lab-open': (el) => { closeSheet(); return startLabOnly(el.dataset.id); },
  polish: (el) => { closeSheet(); return startPolish(el.dataset.id); },
  redo: (el) => { closeSheet(); return startLesson(el.dataset.id, false); },
  // Map
  node: (el) => openNode(el.dataset.id),
  'sheet-close': () => closeSheet(),
  'map-filter': (el) => { MAPF = el.dataset.f; renderMap(); },
  // first open
  'onb-theme': (el) => { ONB.theme = el.dataset.t; document.documentElement.style.setProperty('--accent', THEMES[ONB.theme].accent); renderOnboard(); },
  'onb-avatar': (el) => { ONB.avatar = el.dataset.a; renderOnboard(); },
  'onb-next': () => { ONB.step++; renderOnboard(); window.scrollTo(0, 0); },
  'onb-back': () => { ONB.step = Math.max(0, ONB.step - 1); renderOnboard(); },
  'onb-done': () => { S.profile.theme = ONB.theme; S.profile.avatar = ONB.avatar; ONB = null; save(); applyLook(); route(); },
  // a run
  leave: (el) => {
    if (!RUN) { location.hash = '#/today'; return; }
    const started = RUN.i > 0;
    if (started && !RUN.finished && !armed(el, 'Tap again to leave')) return;
    stopSpeaking();
    if (!RUN.finished && started) { saveRun(); toast('Your place is saved. Carry on from Today.'); } else clearRun();
    RUN = null; location.hash = '#/today';
  },
  next: () => { const it = qItem(); if (it && it.st && it.st.ui && it.st.ui.t0) updMiss(it, { secs: Math.round((Date.now() - it.st.ui.t0) / 1000) }); advance(); },
  back: () => back(),
  reveal: () => { const it = cur(); it.shown = (it.shown || 0) + 1; saveRun(); renderRun(); },
  home: () => { RUN = null; clearRun(); },
  pick: (el) => answerPick(Number(el.dataset.k)),
  'num-check': () => answerNum(),
  tok: (el) => sortTok(Number(el.dataset.i)),
  grp: (el) => { const it = qItem(); if (it && it.st && it.st.sel !== undefined) sortPlace(it.st.sel, Number(el.dataset.g)); },
  'sort-check': () => answerSort(),
  ord: (el) => orderMove(Number(el.dataset.p), Number(el.dataset.d)),
  'ord-check': () => answerOrder(),
  'not-learnt': () => { const it = qItem(); if (!it) return; const st = qState(it); if (st.done) return; st.skip = true; st.done = true; onAnswered(it); },
  guessed: () => markGuessed(),
  twin: () => openTwin(),
  'twin-pick': (el) => twinPick(Number(el.dataset.k)),
  'twin-check': () => twinNum(),
  own: () => { const it = qItem(); if (!it) return; (it.st.ui = it.st.ui || { t0: Date.now() }).ownOpen = true; saveRun(); renderRun(); const o = document.getElementById('own-text'); if (o) o.focus({ preventScroll: true }); },
  'own-check': () => ownCheck(),
  'own-rate': (el) => { const it = qItem(); if (!it || !it.st.ui) return; it.st.ui.ownRate = Number(el.dataset.r); updMiss(it, { rate: it.st.ui.ownRate }); saveRun(); renderRun(); },
  flag: () => sendFlag(),
  say: (el) => speak(el),
  'teach-open': () => { RUN.teach = { open: true }; renderDone(); },
  'teach-how': (el) => teachDone(Number(el.dataset.v)),
  'dad-start': () => dadStart(),
  'dad-show': () => { RUN.dad.shown = true; renderDone(); },
  'dad-mark': (el) => dadMark(Number(el.dataset.v)),
  // games
  'game-start': () => startGame(),
  'game-check': () => gameCheck(),
  'game-next': () => gameAdvance(),
  'game-quit': (el) => { if (GAME && GAME.i > 0 && !GAME.over && !armed(el, 'Tap again to stop')) return; GAME = null; clearInterval(timerInt); location.hash = '#/games'; },
  'game-done': () => { GAME = null; },
  'tab-toggle': (el) => { const n = Number(el.dataset.n), t = S.profile.tables || []; S.profile.tables = t.includes(n) ? t.filter((x) => x !== n) : t.concat(n).sort((x, y) => x - y); save(false); renderGames(); },
  'tab-all': () => { S.profile.tables = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]; save(false); renderGames(); },
  'fact-mode': (el) => { S.profile.factMode = el.dataset.m; save(false); renderGames(); },
  timer: (el) => { S.profile.timer = el.dataset.v === '1'; save(false); renderGames(); },
  // Me
  equip: (el) => { const k = el.dataset.kind, id = el.dataset.id; if (k === 'avatar') S.profile.avatar = id; else if (k === 'frame') S.profile.frame = id; else S.profile.colour = id; save(); applyLook(); renderMe(); },
  'set-theme': (el) => { S.profile.theme = el.dataset.t; save(); applyLook(); renderMe(); },
  'read-aloud': (el) => { S.profile.readAloud = el.dataset.v === '1'; save(false); renderMe(); },
  'say-test': () => sayTest(),
  'sync-now': () => {
    if (MODE !== 'student') return;
    if (!COURSE.api || !studentKey()) return toast('Saved on this laptop. The join link from Dad connects it to the progress sheet.');
    syncNow({ loud: true });
  },
  install: () => installApp(),
  'install-later': () => { localStorage.setItem(LS.installLater, today()); paintInstall(); toast('No problem. The Install button is in Me when you want it.'); },
  // parent view
  'parent-refresh': () => parentFetch(true),
  'parent-open': (el) => { if (!armed(el, 'Tap again to open it until midnight')) return; return parentPost({ a: 'gate', open: true }, 'Opened for the rest of today. Give her laptop a few minutes to catch up.'); },
  'parent-undo': (el) => { if (!armed(el, 'Tap again to lock it')) return; return parentPost({ a: 'gate', open: false }, 'Locked again (unless she has earned it). Give her laptop a few minutes.'); },
  'parent-mode': (el) => {
    const m = el.dataset.m;
    if (!armed(el, m === 'full' ? 'Tap again: lock everything' : 'Tap again: YouTube and Roblox only')) return;
    return parentPost({ a: 'gate', mode: m }, m === 'full' ? 'The lock now shuts everything but the app.' : 'The lock now shuts YouTube and Roblox only.');
  },
  'reward-add': () => rewardAdd(),
  'reward-del': (el) => { if (!armed(el, 'Tap again to remove')) return; return parentPost({ a: 'rewards', rewards: parentRewards().filter((r) => r.id !== el.dataset.id) }, 'Removed.'); },
  'reward-given': (el) => parentPost({ a: 'rewards', rewards: parentRewards().map((r) => (r.id === el.dataset.id ? Object.assign({}, r, { given: r.given ? null : today() }) : r)) }, 'Saved.'),
};
document.addEventListener('click', guard((ev) => {
  if (ev.target.id === 'sheet') return closeSheet();
  const el = ev.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const a = el.dataset.action;
  if (a.startsWith('lab-') && a !== 'lab-open') return labAction(a, el);
  if (a.startsWith('arc-')) return arcadeAction(a, el);
  if (a.startsWith('ch-')) { lastRender = Date.now(); return charAction(a, el); }
  const fn = ACTIONS[a];
  if (fn) { lastRender = Date.now(); return fn(el, ev); }
}));
// the step by step under a wrong answer: note that it was opened, and keep it open if the screen redraws
document.addEventListener('toggle', (ev) => {
  const d = ev.target;
  if (!d.matches || !d.matches('.miss details[data-track]')) return;
  const it = qItem(); if (!it || !it.st || !it.st.ui) return;
  if (it.st.ui.moreOpen === d.open) return;
  it.st.ui.moreOpen = d.open;
  if (d.open) updMiss(it, { more: true });
  saveRun();
}, true);
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'own-text') { const it = qItem(); if (it && it.st && it.st.ui) it.st.ui.ownDraft = ev.target.value; }
});

/* ---------------- drag and drop for sorting questions ---------------- */
document.addEventListener('dragstart', (ev) => {
  const t = ev.target.closest && ev.target.closest('.tok[draggable="true"]');
  if (!t) return;
  ev.dataTransfer.setData('text/plain', t.dataset.i);
  ev.dataTransfer.effectAllowed = 'move';
  t.classList.add('dragging');
});
document.addEventListener('dragend', () => {
  document.querySelectorAll('.tok.dragging, [data-drop].hover').forEach((x) => x.classList.remove('dragging', 'hover'));
});
document.addEventListener('dragover', (ev) => {
  const z = ev.target.closest && ev.target.closest('[data-drop]');
  if (!z) return;
  ev.preventDefault();
  ev.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('[data-drop].hover').forEach((x) => { if (x !== z) x.classList.remove('hover'); });
  z.classList.add('hover');
});
document.addEventListener('drop', guard((ev) => {
  const z = ev.target.closest && ev.target.closest('[data-drop]');
  if (!z) return;
  ev.preventDefault();
  const raw = ev.dataTransfer.getData('text/plain');
  if (raw === '') return;
  sortPlace(Number(raw), z.dataset.drop === 'pool' ? -1 : Number(z.dataset.drop));
}));

/* ---------------- keyboard: Enter, and A to D or 1 to 4 for choices ---------------- */
document.addEventListener('keydown', guard((ev) => {
  const sheet = document.getElementById('sheet');
  if (ev.key === 'Escape' && sheet && !sheet.hidden) return closeSheet();
  const tg = ev.target, tag = tg && tg.tagName;
  if (ev.key === 'Enter' && tag === 'INPUT') {
    const act = { ans: 'num-check', 'twin-ans': 'twin-check', 'fact-ans': 'game-check' }[tg.id];
    if (act) { ev.preventDefault(); const b = document.querySelector(`#app [data-action="${act}"]`); if (b) b.click(); }
    return;
  }
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if ((ev.key === 'Enter' || ev.key === ' ') && tg && tg.getAttribute && tg.getAttribute('role') === 'button' && !/^(BUTTON|A)$/.test(tag)) {
    ev.preventDefault();
    tg.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return;
  }
  if (ev.key === 'Enter') {
    if (/^(BUTTON|A|SUMMARY)$/.test(tag)) return; // the focused control handles it
    // never skips the help after a miss, and ignores a quick double press
    if (Date.now() - lastRender < 700 || document.querySelector('#app .miss')) return;
    const b = document.querySelector('#app .step-nav [data-action="next"], #app [data-action="game-next"]');
    if (b && !b.disabled) { ev.preventDefault(); b.click(); }
    return;
  }
  const k = ev.key.toUpperCase();
  const pos = '1234'.includes(k) ? '1234'.indexOf(k) : 'ABCD'.indexOf(k);
  if (pos < 0 || k.length !== 1) return;
  const groups = [...document.querySelectorAll('#app .opts')].filter((g) => g.querySelector('.opt:not([disabled])'));
  const g = groups[groups.length - 1];
  if (!g) return;
  const opts = g.querySelectorAll('.opt');
  if (opts[pos] && !opts[pos].disabled) { ev.preventDefault(); opts[pos].click(); }
}));

/* ---------------- keeping a screen current ---------------- */
window.addEventListener('online', () => { if (!COURSE) return; paintSyncPill(); if (MODE === 'parent') parentFetch(); else scheduleSync(500); });
window.addEventListener('offline', paintSyncPill);
const quietPages = ['today', '', 'map', 'plan', 'me', 'games'];
document.addEventListener('visibilitychange', () => {
  if (!COURSE || (MODE === 'student' && !S)) return; // still starting up
  if (document.visibilityState !== 'visible') { if (MODE === 'student' && syncMeta().dirtySince) syncNow(); return; }
  if (MODE === 'parent') return parentFetch();
  if (today() !== lastDay && quietPages.includes(currentPage()) && !RUN && !GAME && !ARC) route(); // a new day while the laptop slept
  pullAndMerge();
});
setInterval(() => {
  if (!COURSE || MODE !== 'student' || !S) return;
  // earned today but the sheet has not said "unlocked" yet: ask it again, so the card catches up by itself
  if (gateWaiting() && !syncing) pullAndMerge();
  if (RUN || GAME || ARC) return;
  if (today() !== lastDay && quietPages.includes(currentPage()) && document.getElementById('sheet').hidden) route();
}, 5 * 60000);
let resizeT = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    if (MODE === 'student' && S && currentPage() === 'map' && (window.innerWidth >= 760 ? 8 : 4) !== mapCols) renderMap();
  }, 200);
});

/* ---------------- an icon of its own on her laptop ---------------- */
// Chrome and Edge offer to install the app, so it opens in its own window from the desktop or Start menu.
// The offer arrives as an event: keep it and show an Install button (installCard in 40-pages.js) instead.
window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); installEvt = ev; paintInstall(); });
window.addEventListener('appinstalled', () => {
  installEvt = null; paintInstall(); keepStorage();
  toast('Installed. Learning has its own icon on this laptop now.');
});
function paintInstall() {
  document.querySelectorAll('[data-slot="install"]').forEach((el) => { el.innerHTML = installCard(el.dataset.where); });
}
// the lock card repaints in place whenever the sheet answers (gateCard in 40-pages.js), and so does Dad's next reward
function paintGate() {
  document.querySelectorAll('[data-slot="gate"]').forEach((el) => { el.innerHTML = gateCard(el.dataset.where); });
}
function paintRewards() {
  document.querySelectorAll('[data-slot="reward"]').forEach((el) => { el.innerHTML = rewardCard(); });
  document.querySelectorAll('[data-slot="me-rewards"]').forEach((el) => { el.innerHTML = meRewardsCard(); });
}
async function installApp() {
  const ev = installEvt;
  if (!ev) return toast('This browser cannot install it. Chrome or Edge can.');
  installEvt = null; // an offer works once; the browser sends a new one if she says not yet
  paintInstall();
  try {
    await ev.prompt();
    const c = await ev.userChoice;
    if (c && c.outcome !== 'accepted') toast('No problem. You can install it another day.');
  } catch (e) { /* the browser withdrew the offer */ }
}
// Asks Chrome or Edge to keep this laptop's saved progress and link even when the disk is nearly full.
// Those browsers decide by themselves without asking anyone; other browsers would pop up a question, so they are left alone.
function keepStorage() {
  if (!('onbeforeinstallprompt' in window) || !navigator.storage || !navigator.storage.persist) return;
  navigator.storage.persisted().then((p) => p || navigator.storage.persist()).catch(() => {});
}

/* ---------------- start ---------------- */
function readHashKeys() {
  const m = location.hash.match(/^#(join|parent)=([\w-]{6,})$/);
  if (!m) return null;
  localStorage.setItem(m[1] === 'join' ? LS.key : LS.parent, m[2]);
  sessionStorage.setItem('briar-learn-linked', m[1]);
  history.replaceState(null, '', location.pathname + (m[1] === 'join' ? '#/today' : '#/parent'));
  return m[1];
}
async function boot() {
  readHashKeys();
  const joined = sessionStorage.getItem('briar-learn-linked');
  sessionStorage.removeItem('briar-learn-linked');
  COURSE = await loadJSON('course.json');
  COURSE.lessons.forEach((l) => { META[l.id] = l; });
  if (parentKey() && !studentKey()) MODE = 'parent';
  if (MODE === 'parent') {
    document.getElementById('brand-name').textContent = 'Learning · parent view';
    document.getElementById('sync-pill').hidden = true;
    document.getElementById('xp-pill').hidden = true;
    renderParent();
    await parentFetch();
    clearInterval(parentTimer);
    parentTimer = setInterval(() => parentFetch(), 5 * 60000);
    return;
  }
  S = loadState();
  loadGate();
  loadRewards();
  keepStorage();
  applyLook();
  if (S.updatedAt && !syncMeta().lastOk) setSyncMeta({ dirtySince: S.updatedAt });
  window.addEventListener('hashchange', route);
  route();
  paintSyncPill();
  if (joined === 'join') toast('This laptop is linked. Progress will be saved to the sheet.');
  await pullAndMerge();
}
if ('serviceWorker' in navigator) {
  hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    if (MODE === 'parent' || (quietPages.includes(currentPage()) && !RUN && !GAME && !ARC)) location.reload();
    else updateWaiting = true;
  });
}
boot().catch((e) => { report(e); app().innerHTML = `<div class="card"><h2>Could not start</h2><p class="small">${esc(e.message || e)}</p><p class="small muted">Check the internet connection and open the app again.</p></div>`; });

