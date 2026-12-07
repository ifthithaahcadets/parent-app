/* Ifthithaah Cadets — parent app (Telegram Mini App).
   Data comes from the portal (Apps Script) through one POST per request; Telegram's signed
   initData goes with every request and the server checks it. */
(function () {
'use strict';
const tg = window.Telegram && window.Telegram.WebApp;
const Q = new URLSearchParams(location.search);
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const API = (LOCAL && Q.get('api')) || window.PA_API || '';
const INIT = (tg && tg.initData) || (LOCAL ? Q.get('devinit') || '' : '');
const UID = (() => { try { return String(tg.initDataUnsafe.user.id || ''); } catch (e) { return LOCAL ? 'dev' : ''; } })();
const START = Q.get('s') || (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || '';

// ── state ──────────────────────────────────────────────────────────────────
const S = { boot: null, rec: {}, company: null, camps: null, promo: null, notices: null, stack: [], tab: 'home',
            recTab: {}, recYear: {}, exc: { idx: '', sids: {}, reason: '', note: '' }, busy: false, more: {} };

// ── tiny helpers ───────────────────────────────────────────────────────────
const $ = s => document.querySelector(s);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function pd(s) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
function day(s, year) { const d = pd(s); if (!d) return esc(s || ''); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + (year ? ' ' + d.getFullYear() : ''); }
function dayY(s) { return day(s, true); }
function range(a, b) { if (!b || b === a) return dayY(a); const x = pd(a), y = pd(b); if (x && y && x.getFullYear() === y.getFullYear()) return day(a) + ' – ' + dayY(b); return dayY(a) + ' – ' + dayY(b); }
function when(at) { const d = new Date(at); if (isNaN(d)) return ''; const t = new Date(); const sameDay = d.toDateString() === t.toDateString(); return sameDay ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : day(d.toISOString().slice(0, 10), d.getFullYear() !== t.getFullYear()); }
function time(s) { return s.start ? esc(s.start) + (s.end ? '–' + esc(s.end) : '') : ''; }
const first = n => String(n || '').split(' ')[0];
const initial = n => esc(String(n || '?').trim().charAt(0).toUpperCase());
const today = () => (S.boot && S.boot.today) || new Date().toISOString().slice(0, 10);
const cadets = () => (S.boot && S.boot.cadets) || [];
const cadetOf = idx => cadets().find(c => c.index === String(idx));
const rateCls = r => r >= 85 ? 'c-ok' : r >= 70 ? 'c-warn' : 'c-err';
const ST = { Present: 'ok', Absent: 'err', Late: 'late', Excused: 'exc' };
const EXST = { Pending: ['warn', 'Waiting'], Approved: ['ok', 'Approved'], Rejected: ['err', 'Declined'] };
const CAMPST = { Pending: ['warn', 'Waiting for review'], Approved: ['ok', 'Signed up'], Completed: ['ok', 'Completed'], Rejected: ['err', 'Declined'], Withdrawn: ['', 'Withdrawn'] };
function pill(kind, text) { return '<span class="pill ' + (kind || '') + '">' + esc(text) + '</span>'; }

const IC = {
  home: '<path d="M3 10l8-6 8 6v9H3z"/><path d="M9 19v-5h4v5"/>',
  rec: '<rect x="4" y="3" width="14" height="16" rx="2"/><path d="M8 8h6M8 12h6M8 16h3"/>',
  exc: '<path d="M5 3h9l3 3v13H5z"/><path d="M8 11h6M8 15h4"/>',
  co: '<rect x="3" y="5" width="16" height="14" rx="2"/><path d="M3 9h16M8 3v4M14 3v4"/>',
  more: '<circle cx="5" cy="11" r="1.4"/><circle cx="11" cy="11" r="1.4"/><circle cx="17" cy="11" r="1.4"/>',
  camp: '<path d="M2 18l8-13 8 13z"/><path d="M10 5v13M7 18l3-5 3 5"/>',
  star: '<path d="M11 3l2.3 4.8 5.2.6-3.9 3.5 1.1 5.1L11 14.4 6.3 17l1.1-5.1L3.5 8.4l5.2-.6z"/>',
  msg: '<path d="M4 5h14v10H8l-4 3z"/>',
  chev: '<path d="M8 5l6 6-6 6"/>', plus: '<path d="M11 5v12M5 11h12"/>', user: '<circle cx="11" cy="8" r="3.5"/><path d="M4 19c1-4 4-5.5 7-5.5s6 1.5 7 5.5"/>',
  link: '<path d="M9 13l4-4M7 11l-2 2a3 3 0 004 4l2-2M15 11l2-2a3 3 0 00-4-4l-2 2"/>', doc: '<path d="M6 3h7l4 4v12H6z"/><path d="M13 3v4h4"/>'
};
const icon = (k, cls) => '<svg class="ic ' + (cls || '') + '" viewBox="0 0 22 22" aria-hidden="true">' + IC[k] + '</svg>';
const chev = '<svg class="chev" viewBox="0 0 22 22" fill="none" stroke-width="2" aria-hidden="true">' + IC.chev + '</svg>';

function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600); }
function buzz(k) { try { tg.HapticFeedback.notificationOccurred(k || 'success'); } catch (e) {} }
function confirmBox(text) {
  return new Promise(res => { try { if (tg && tg.showConfirm && tg.isVersionAtLeast && tg.isVersionAtLeast('6.2')) return tg.showConfirm(text, ok => res(!!ok)); } catch (e) {} res(window.confirm(text)); });
}

// ── data ───────────────────────────────────────────────────────────────────
async function api(op, a) {
  if (!API) throw Object.assign(new Error('The app is not connected to the portal yet.'), { code: 'setup' });
  let r;
  try { r = await fetch(API, { method: 'POST', body: JSON.stringify({ init: INIT, op: op, a: a || {} }) }); }
  catch (e) { throw Object.assign(new Error('No connection. Check your internet and try again.'), { code: 'net' }); }
  let j; try { j = await r.json(); } catch (e) { throw Object.assign(new Error('The portal did not answer. Try again in a minute.'), { code: 'net' }); }
  if (!j.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { code: j.code });
  return j.data;
}
const cacheKey = k => 'pa1_' + UID + '_' + k;
function cacheGet(k) { try { return JSON.parse(localStorage.getItem(cacheKey(k)) || 'null'); } catch (e) { return null; } }
function cacheSet(k, v) { try { localStorage.setItem(cacheKey(k), JSON.stringify(v)); } catch (e) {} }

async function loadBoot(quiet) {
  try { S.boot = await api('boot'); cacheSet('boot', S.boot); S.bootErr = null; }
  catch (e) { S.bootErr = e; if (!quiet || !S.boot) throw e; }
}
async function loadRec(idx, force) {
  if (!force && S.rec[idx] && S.rec[idx]._fresh) return S.rec[idx];
  const d = await api('records', { idx: idx }); d._fresh = 1; S.rec[idx] = d; cacheSet('rec_' + idx, d); return d;
}

// ── navigation ─────────────────────────────────────────────────────────────
const TABS = [['home', 'Home', 'home'], ['rec', 'Records', 'rec'], ['exc', 'Excuses', 'exc'], ['co', 'Company', 'co'], ['more', 'More', 'more']];
function nav() {
  const waiting = (S.boot && S.boot.excuses || []).filter(x => x.status === 'Pending').length;
  const on = { home: 'home', rec: 'rec', recPick: 'rec', exc: 'exc', co: 'co', more: 'more' }[cur().s] || S.tab;
  $('#nav').innerHTML = TABS.map(t => '<button type="button" data-act="tab" data-t="' + t[0] + '"' + (on === t[0] ? ' class="on" aria-current="page"' : '') + '>' +
    icon(t[2]) + t[1] + (t[0] === 'exc' && waiting ? '<span class="dot">' + waiting + '</span>' : '') + '</button>').join('');
}
function go(screen, p, replace) {
  if (replace) S.stack.pop();
  S.stack.push({ s: screen, p: p || {} });
  render(true);
}
function back() { if (S.stack.length > 1) { S.stack.pop(); render(true); } }
function tab(t) {
  S.tab = t;
  const root = { home: ['home'], rec: cadets().length === 1 ? ['rec', { idx: cadets()[0].index }] : ['recPick'], exc: ['exc'], co: ['co'], more: ['more'] }[t];
  S.stack = [{ s: root[0], p: root[1] || {} }];
  render(true);
}
function cur() { return S.stack[S.stack.length - 1] || { s: 'home', p: {} }; }

async function render(top) {
  const c = cur(), fn = SCREENS[c.s] || SCREENS.home;
  nav();
  document.body.classList.remove('has-foot');
  const old = document.getElementById('foot'); if (old) old.remove();
  try { if (tg && tg.BackButton) { S.stack.length > 1 ? tg.BackButton.show() : tg.BackButton.hide(); } } catch (e) {}
  const v = $('#view');
  const out = fn(c.p);
  if (out && typeof out.then === 'function') {
    v.innerHTML = '<div class="wrap"><div class="skel"></div><div class="skel"></div></div>';
    try { v.innerHTML = await out; } catch (e) { v.innerHTML = errorView(e); }
  } else v.innerHTML = out;
  if (top) window.scrollTo(0, 0);
  const f = document.getElementById('foot'); if (f) document.body.classList.add('has-foot');
}
function errorView(e) {
  if (e && e.code === 'auth') return '<div class="wrap"><div class="card pad"><h2>Open from the bot</h2><p class="muted">' + esc(e.message) + '</p></div></div>';
  return '<div class="wrap"><div class="card pad err-box"><h3>Could not load this</h3><p class="muted small">' + esc(e && e.message || e) + '</p><button class="btn" type="button" data-act="retry">Try again</button></div></div>';
}

// ── screens ────────────────────────────────────────────────────────────────
const SCREENS = {};

SCREENS.home = function () {
  const b = S.boot, cs = cadets();
  let h = '<div class="wrap"><div class="row between" style="align-items:baseline"><h1>' + (cs.length > 1 ? 'Your cadets' : cs.length ? 'Your cadet' : 'Welcome') + '</h1>' +
    '<span class="tiny muted">' + (S.bootErr ? 'Offline copy' : 'Up to date') + '</span></div>';
  if (!cs.length) {
    h += '<div class="card pad"><p style="margin:0 0 10px">Add your cadet with their index number to see their attendance, records and messages.</p>' + addForm() + '</div>';
    if (b && b.flags.recruit) h += '<button type="button" class="action" data-act="go" data-s="recruit">' + icon('user') + 'Register a new recruit</button>';
    return h + '</div>';
  }
  cs.forEach((c, i) => {
    const y = c.year || {};
    h += '<button type="button" class="card pad" style="text-align:left;display:flex;flex-direction:column;gap:10px;width:100%;cursor:pointer;color:var(--tp)" data-act="go" data-s="rec" data-idx="' + esc(c.index) + '">' +
      '<div class="row"><span class="avatar' + (i % 2 ? ' alt' : '') + '">' + initial(c.name) + '</span><div class="grow"><div style="font-weight:700;font-size:16px">' + esc(c.name) + '</div>' +
      '<div class="small muted">' + esc([c.rank, c.band === 'Band' ? 'Band' : '', c.platoon].filter(Boolean).join(' · ')) + ' · <span class="mono">' + esc(c.index) + '</span></div></div>' +
      (y.marked ? '<div style="text-align:right"><div class="big ' + rateCls(y.rate) + '">' + y.rate + '%</div><div class="tiny muted">attendance ' + (b.year) + '</div></div>' : '') + '</div>' +
      (c.waiting ? '<div class="strip warn"><b class="c-warn">Waiting</b><span class="muted">' + c.waiting + ' excuse' + (c.waiting > 1 ? 's' : '') + ' not decided yet</span></div>' : '') +
      (c.next ? '<div class="strip"><b>Next</b><span class="muted">' + day(c.next.date) + ' · ' + esc(c.next.name) + (c.next.start ? ' · ' + time(c.next) : '') + '</span></div>' : '') +
      '</button>';
  });
  h += '<div class="actions">' +
    '<button type="button" class="action primary" data-act="tab" data-t="exc">' + icon('exc') + 'Send an excuse</button>' +
    '<button type="button" class="action" data-act="tab" data-t="co">' + icon('co') + 'Calendar</button>' +
    (b.flags.camps ? '<button type="button" class="action" data-act="go" data-s="camps">' + icon('camp') + 'Camp sign-up</button>' : '') +
    (b.flags.promo ? '<button type="button" class="action" data-act="go" data-s="promo">' + icon('star') + 'Apply for promotion</button>' : '') +
    '<button type="button" class="action" data-act="go" data-s="msgs">' + icon('msg') + 'Messages</button>' +
    '</div>';
  const n = (b.notices || [])[0];
  if (n) h += '<button type="button" class="card pad" style="text-align:left;width:100%;cursor:pointer;color:var(--tp)" data-act="go" data-s="msgs"><div class="row between"><b>Latest message</b><span class="tiny muted">' + when(n.at) + '</span></div>' +
    '<div class="small muted notice" style="margin-top:4px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">' + esc(n.text) + '</div></button>';
  return h + '</div>';
};

function addForm() {
  const m = S.more.lookup;
  if (m) return '<div class="card pad" style="background:var(--paper-2);border:0"><div style="font-weight:700">' + esc(m.name) + '</div><div class="small muted">' + esc([m.rank, m.platoon, m.cls ? 'Class ' + m.cls : ''].filter(Boolean).join(' · ')) + ' · <span class="mono">' + esc(m.index) + '</span></div>' +
    '<p class="small" style="margin:8px 0">Is this your cadet?</p><div class="seg"><button type="button" class="btn primary" data-act="addYes">Yes, add</button><button type="button" class="btn" data-act="addNo">No</button></div></div>';
  return '<form class="row" data-form="lookup"><label class="grow"><span class="hide">Index number</span><input class="in mono" name="idx" inputmode="numeric" pattern="[0-9]*" placeholder="Index number" autocomplete="off" required></label><button class="btn primary" type="submit">Find</button></form>';
}

SCREENS.recPick = function () {
  return '<div class="wrap"><h1>Records</h1><div class="card list">' + cadets().map(c => '<button type="button" class="li" data-act="go" data-s="rec" data-idx="' + esc(c.index) + '"><span class="avatar">' + initial(c.name) + '</span><span class="grow"><span class="t">' + esc(c.name) + '</span><br><span class="s">' + esc(c.rank) + '</span></span>' + chev + '</button>').join('') +
    (cadets().length ? '' : '<div class="empty">Add a cadet first, under More.</div>') + '</div></div>';
};

const REC_TABS = [['att', 'Attendance'], ['tests', 'Tests'], ['ranks', 'Ranks'], ['train', 'Training'], ['events', 'Events'], ['camps', 'Camps'], ['disc', 'Discipline'], ['pts', 'Points'], ['certs', 'Certificates']];
SCREENS.rec = function (p) {
  const idx = String(p.idx), c = cadetOf(idx);
  if (!c) return SCREENS.recPick();
  const d = S.rec[idx] || cacheGet('rec_' + idx);
  if (!d || !d._fresh) {
    if (d) { S.rec[idx] = d; loadRec(idx, true).then(() => { if (cur().s === 'rec' && cur().p.idx === idx) render(); }).catch(() => {}); }
    else return loadRec(idx).then(() => SCREENS.rec(p));
  }
  const t = S.recTab[idx] || p.tab || 'att';
  let h = '<div class="wrap"><div class="top"><span class="avatar">' + initial(c.name) + '</span><div class="grow"><h1 style="font-size:22px">' + esc(c.name) + '</h1>' +
    '<div class="small muted">' + esc([c.rank, c.platoon].filter(Boolean).join(' · ')) + ' · <span class="mono">' + esc(idx) + '</span></div></div></div>';
  if (cadets().length > 1) h += '<div class="pills">' + cadets().map(x => '<button type="button" class="chip' + (x.index === idx ? ' on' : '') + '" data-act="go" data-s="rec" data-idx="' + esc(x.index) + '" data-replace="1">' + esc(first(x.name)) + '</button>').join('') + '</div>';
  const tabs = REC_TABS.filter(x => x[0] !== 'pts' || d.points);
  h += '<div class="tabs" role="tablist">' + tabs.map(x => '<button type="button" role="tab" aria-selected="' + (x[0] === t) + '" class="tab' + (x[0] === t ? ' on' : '') + '" data-act="recTab" data-idx="' + esc(idx) + '" data-t="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>';
  h += (REC[t] || REC.att)(d, idx);
  return h + '</div>';
};

const REC = {};
REC.att = function (d, idx) {
  const years = [...new Set(d.attendance.map(r => String(r.d).slice(0, 4)))].sort().reverse();
  const curY = String(S.boot ? S.boot.year : new Date().getFullYear());
  if (years.indexOf(curY) < 0) years.unshift(curY);
  const y = S.recYear[idx] || curY;
  const rows = y === 'all' ? d.attendance : d.attendance.filter(r => String(r.d).slice(0, 4) === y);
  const t = { Present: 0, Late: 0, Excused: 0, Absent: 0 }; rows.forEach(r => { if (t[r.s] != null) t[r.s]++; });
  const n = t.Present + t.Late + t.Excused + t.Absent;
  const rate = n ? Math.round((t.Present + t.Excused) / n * 100) : 0;   // same rule as the portal
  let h = '<div class="pills">' + years.map(x => '<button type="button" class="chip' + (x === y ? ' on' : '') + '" data-act="recYear" data-idx="' + esc(idx) + '" data-y="' + x + '">' + x + '</button>').join('') +
    (years.length > 1 ? '<button type="button" class="chip' + (y === 'all' ? ' on' : '') + '" data-act="recYear" data-idx="' + esc(idx) + '" data-y="all">All years</button>' : '') + '</div>';
  if (!n) return h + '<div class="card empty">No attendance recorded for ' + (y === 'all' ? 'any year' : y) + ' yet.</div>';
  const w = k => (t[k] / n * 100).toFixed(1) + '%';
  h += '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="row between" style="align-items:baseline"><b>Attendance ' + (y === 'all' ? 'all years' : y) + '</b><span class="big ' + rateCls(rate) + '">' + rate + '%</span></div>' +
    '<div class="bar" aria-hidden="true"><span class="b-ok" style="width:' + w('Present') + '"></span><span class="b-late" style="width:' + w('Late') + '"></span><span class="b-exc" style="width:' + w('Excused') + '"></span><span class="b-err" style="width:' + w('Absent') + '"></span></div>' +
    '<div class="stats"><div><b class="c-ok">' + t.Present + '</b>Present</div><div><b class="c-late">' + t.Late + '</b>Late</div><div><b class="c-exc">' + t.Excused + '</b>Excused</div><div><b class="c-err">' + t.Absent + '</b>Absent</div></div>' +
    '<div class="tiny muted">Present and excused count towards the rate; late does not. ' + n + ' session' + (n > 1 ? 's' : '') + ' marked.</div></div>';
  const lim = S.more['attLim_' + idx] || 40;
  let m = '', out = '';
  rows.slice(0, lim).forEach(r => {
    const dd = pd(r.d), mk = dd ? MONTHS[dd.getMonth()] + ' ' + dd.getFullYear() : '';
    if (mk !== m) { out += '<div class="month">' + esc(mk) + '</div>'; m = mk; }
    out += '<div class="li" style="min-height:44px"><span class="grow"><span class="t" style="font-weight:500">' + esc(r.n) + '</span><br><span class="s">' + day(r.d) + '</span></span>' + pill(ST[r.s], r.s) + '</div>';
  });
  h += '<div class="card">' + out + (rows.length > lim ? '<button type="button" class="li" data-act="attMore" data-idx="' + esc(idx) + '"><span class="t c-ok">Show ' + Math.min(40, rows.length - lim) + ' more</span></button>' : '') + '</div>';
  return h;
};
REC.tests = function (d) {
  if (!d.tests.length) return '<div class="card empty">No test results yet. PT Tests and other tests show here once marked.</div>';
  return '<div class="card list">' + d.tests.map(a => {
    const res = a.mark === 'Absent' ? pill('err', 'Absent · 0%') : a.mark ? pill('', a.mark) : a.complete || a.pct != null ? '<span class="mono" style="font-size:16px">' + esc(a.pct) + '%</span>' : pill('', 'Not marked yet');
    return '<div class="li"><span class="grow"><span class="t">' + esc((a.series ? a.series + ' · ' : '') + a.name) + '</span><br><span class="s">' + dayY(a.date) + (a.max ? ' · ' + esc(a.total) + '/' + esc(a.max) : '') + '</span></span>' +
      '<span style="text-align:right">' + res + (a.passed === true ? '<br>' + pill('ok', 'Passed') : a.passed === false && a.mark !== 'Absent' ? '<br>' + pill('warn', 'Not passed yet') : '') + '</span></div>';
  }).join('') + '</div>';
};
REC.ranks = function (d) {
  const c = d.cadet;
  let h = '<div class="card pad"><div class="row between"><span class="muted">Rank now</span><b>' + esc(c.rank || '—') + '</b></div>' +
    (c.promoted ? '<div class="row between small" style="margin-top:6px"><span class="muted">Since</span><span>' + dayY(c.promoted) + '</span></div>' : '') +
    (c.enlisted ? '<div class="row between small" style="margin-top:6px"><span class="muted">Enlisted</span><span>' + dayY(c.enlisted) + '</span></div>' : '') +
    '<div class="row between small" style="margin-top:6px"><span class="muted">Sworn in</span><span>' + (c.sworn ? dayY(c.sworn) : 'Not recorded') + '</span></div></div>';
  if (!d.ranks.length) return h + '<div class="card empty">No promotions recorded yet.</div>';
  return h + '<div class="sect"><h2>Promotions</h2></div><div class="card list">' + d.ranks.map(r => '<div class="li"><span class="grow"><span class="t">' + esc(r.to) + '</span><br><span class="s">' + (r.from ? 'from ' + esc(r.from) : '') + (r.decision ? ' · promoted by decision' : '') + '</span></span><span class="small muted">' + dayY(r.date) + '</span></div>').join('') + '</div>' +
    (d.awards && d.awards.length ? '<div class="sect"><h2>Awards</h2></div><div class="card list">' + d.awards.map(a => '<div class="li"><span class="grow t">' + esc(a.award) + '</span><span class="mono small">' + a.year + '</span></div>').join('') + '</div>' : '');
};
REC.train = function (d) {
  const T = d.training || { modules: [] };
  if (!T.modules.length) return '<div class="card empty">No training modules are set up for this track yet.</div>';
  const done = T.modules.filter(m => m.complete).length;
  let h = '<div class="card pad"><b>' + done + ' of ' + T.modules.length + '</b> modules done <span class="muted small">· ' + esc(T.track) + ' track</span></div><div class="card list">' +
    T.modules.map(m => '<div class="li"><span class="grow"><span class="t"' + (m.current ? ' style="color:var(--primary)"' : '') + '>' + esc(m.name) + (m.camp ? ' <span class="pill">Camp</span>' : '') + '</span><br><span class="s">' + (m.complete ? 'Complete' : m.current ? 'Working on this now' : m.go ? m.go + ' lessons passed' : 'Not started') + '</span></span><span class="mono small">' + m.go + '/' + m.total + '</span></div>').join('') + '</div>';
  if (T.lessons.length) {
    const cm = T.modules.find(m => m.current);
    h += '<div class="sect"><h2>' + esc(cm ? cm.name : 'Lessons') + '</h2></div><div class="card list">' + T.lessons.map(l => {
      const k = l.status === 'GO' ? ['ok', 'Passed'] : l.status === 'NO-GO' ? ['err', 'Not yet'] : l.status === 'IN PROGRESS' ? ['warn', 'In progress'] : ['', 'To do'];
      return '<div class="li"><span class="grow"><span class="t" style="font-weight:500">' + esc(l.topic || l.code) + '</span><br><span class="s">' + esc(l.subject) + '</span></span>' + pill(k[0], k[1]) + '</div>';
    }).join('') + '</div>';
  }
  return h;
};
REC.events = function (d) {
  if (!d.events.length) return '<div class="card empty">No events recorded yet.</div>';
  return '<div class="card pad"><b>' + d.events.length + '</b> event' + (d.events.length > 1 ? 's' : '') + ' taken part in</div><div class="card list">' + d.events.map(e => '<div class="li"><span class="grow"><span class="t" style="font-weight:500">' + esc(e.name) + '</span><br><span class="s">' + dayY(e.date) + (e.cat ? ' · ' + esc(e.cat) : '') + '</span></span></div>').join('') + '</div>';
};
REC.camps = function (d) {
  if (!d.camps.length) return '<div class="card empty">Not signed up for any camps yet.</div>';
  return '<div class="card list">' + d.camps.map(c => { const s = CAMPST[c.status] || ['', c.status];
    return '<div class="li"><span class="grow"><span class="t">' + esc(c.name) + '</span><br><span class="s">' + range(c.start, c.end) + (c.loc ? ' · ' + esc(c.loc) : '') + (c.outside ? ' · outside camp' : '') + '</span></span>' + pill(s[0], s[1]) + '</div>'; }).join('') + '</div>';
};
REC.disc = function (d) {
  const D = d.discipline;
  return '<div class="card pad row between"><span>Discipline score</span><span class="big ' + (D.score >= 90 ? 'c-ok' : D.score >= 70 ? 'c-warn' : 'c-err') + '">' + D.score + '<span class="small muted">/100</span></span></div>' +
    (D.rows.length ? '<div class="card list">' + D.rows.map(r => '<div class="li"><span class="grow"><span class="t">' + esc(r.cat) + '</span><br><span class="s">' + dayY(r.date) + (r.desc ? ' · ' + esc(r.desc) : '') + '</span></span>' + (r.pts ? '<span class="mono c-err">−' + r.pts + '</span>' : '') + '</div>').join('') + '</div>' : '<div class="card empty">No discipline records. Well done.</div>');
};
REC.pts = function (d) {
  const P = d.points;
  if (!P || P.total == null) return '<div class="card empty">No points score yet this year.</div>';
  return '<div class="card pad row between"><span>Points ' + P.year + (P.final ? ' (final)' : ' so far') + '</span><span class="big">' + P.total + '<span class="small muted">/100</span></span></div>' +
    '<div class="card list">' + P.areas.map(a => '<div class="li"><span class="grow">' + esc(a.name) + '</span><span class="mono">' + (a.v == null ? '—' : a.v) + '</span></div>').join('') + '</div>' +
    (P.commendations.length ? '<div class="sect"><h2>Commendations</h2></div><div class="card list">' + P.commendations.map(c => '<div class="li"><span class="grow"><span class="t">' + esc(c.trait) + '</span>' + (c.note ? '<br><span class="s">' + esc(c.note) + '</span>' : '') + '</span><span class="small muted">' + day(c.date) + '</span></div>').join('') + '</div>' : '') +
    '<div class="tiny muted">Each area is out of 100.</div>';
};
REC.certs = function (d) {
  if (!d.certificates.length) return '<div class="card empty">No certificates yet. They appear here as soon as the Cadets Company makes them.</div>';
  return '<div class="card list">' + d.certificates.map(c => '<div class="li"><span class="grow"><span class="t">' + esc(c.label) + '</span><br><span class="s">' + (c.date ? dayY(c.date) : '') + '</span></span><button type="button" class="btn" style="min-height:44px" data-act="cert" data-no="' + esc(c.certNo) + '">Send PDF</button></div>').join('') + '</div>' +
    '<div class="tiny muted">The PDF arrives in your chat with the bot.</div>';
};

SCREENS.exc = function (p) {
  const b = S.boot, cs = cadets(), E = S.exc;
  if (!cs.length) return '<div class="wrap"><h1>Excuses</h1><div class="card empty">Add a cadet first, under More.</div></div>';
  if (!E.idx || !cadetOf(E.idx)) E.idx = cs[0].index;
  const ups = b.upcoming.filter(s => s.cadets.indexOf(E.idx) >= 0);
  const done = {}; b.excuses.forEach(x => { if (x.idx === E.idx && x.status !== 'Rejected') done[x.sid] = x.status; });
  let h = '<div class="wrap"><h1>Send an excuse</h1>';
  if (cs.length > 1) h += '<div class="seg">' + cs.map(c => '<button type="button" class="chip' + (c.index === E.idx ? ' on' : '') + '" data-act="excWho" data-idx="' + esc(c.index) + '" aria-pressed="' + (c.index === E.idx) + '">' + esc(first(c.name)) + '</button>').join('') + '</div>';
  h += '<fieldset style="border:0;margin:0;padding:0"><legend class="small muted" style="padding:0;margin-bottom:6px">Which sessions? Tick all that apply.</legend><div class="card list">';
  if (!ups.length) h += '<div class="empty">No sessions coming up for ' + esc(first(cadetOf(E.idx).name)) + '.</div>';
  ups.forEach(s => {
    const past = s.date < today(), st = done[s.sid];
    h += '<label class="check"' + (st ? ' style="opacity:.6"' : '') + '><input type="checkbox" data-act="excSid" value="' + esc(s.sid) + '"' + (E.sids[s.sid] ? ' checked' : '') + (st ? ' disabled' : '') + '>' +
      '<span class="grow"><b>' + day(s.date) + '</b> · ' + esc(s.name) + '<br><span class="small muted">' + (time(s) || '') + (past ? ' · already held' : '') + '</span></span>' + (st ? pill(EXST[st][0], st === 'Pending' ? 'Sent' : EXST[st][1]) : '') + '</label>';
  });
  h += '</div></fieldset>';
  const R = ['Sick', 'Travelling', 'Family event', 'School event', 'Other'];
  h += '<fieldset style="border:0;margin:0;padding:0"><legend class="small muted" style="padding:0;margin-bottom:6px">Reason</legend><div class="pills" style="flex-wrap:wrap">' +
    R.map(r => '<button type="button" class="chip' + (E.reason === r ? ' on' : '') + '" data-act="excReason" data-r="' + r + '" aria-pressed="' + (E.reason === r) + '">' + r + '</button>').join('') + '</div></fieldset>' +
    '<label class="f">Note for the instructors <span class="h">' + (E.reason === 'Other' ? 'Please say what the reason is.' : 'Optional') + '</span><textarea class="in" data-act="excNote" maxlength="400" rows="3">' + esc(E.note) + '</textarea></label>';
  const n = Object.keys(E.sids).filter(k => E.sids[k]).length;
  h += '<div id="foot" class="sticky-foot"><button type="button" class="btn primary" data-act="excSend"' + (n && E.reason ? '' : ' disabled') + '>' + (n ? 'Send excuse for ' + n + ' session' + (n > 1 ? 's' : '') : 'Tick a session to excuse') + '</button></div>';
  const mine = b.excuses;
  h += '<div class="sect"><h2>Your excuses</h2></div>' + (mine.length ? '<div class="card list">' + mine.slice(0, 30).map(x => { const s = EXST[x.status] || ['', x.status];
    return '<div class="li"><span class="grow"><span class="t">' + esc(first(x.name)) + ' · ' + esc(x.session) + '</span><br><span class="s">' + day(x.date) + ' · “' + esc(x.reason) + '”' + (x.note ? '<br>Note: ' + esc(x.note) : '') + '</span></span>' + pill(s[0], s[1]) + '</div>'; }).join('') + '</div>' : '<div class="card empty">No excuses sent yet.</div>');
  return h + '<p class="tiny muted">You get a message in the chat when an excuse is decided.</p></div>';
};

SCREENS.co = function () {
  if (!S.company) return api('company').then(d => { S.company = d; return SCREENS.co(); });
  const C = S.company, b = S.boot;
  const items = [];
  b.upcoming.filter(s => s.date >= today()).forEach(s => items.push({ d: s.date, t: s.name, s: (time(s) ? time(s) + ' · ' : '') + s.cadets.map(i => first((cadetOf(i) || {}).name)).join(', ') + (s.kit ? ' · ' + s.kit : '') }));
  C.events.forEach(e => items.push({ d: e.date, t: e.name, s: (e.end && e.end !== e.date ? 'Until ' + dayY(e.end) + ' · ' : '') + (e.type || 'Event'), ev: 1 }));
  C.camps.forEach(c => items.push({ d: c.start, t: c.name, s: range(c.start, c.end) + (c.loc ? ' · ' + c.loc : '') + (c.open ? ' · sign-up open until ' + dayY(c.deadline) : ''), camp: c.open }));
  items.sort((a, b2) => String(a.d).localeCompare(String(b2.d)));
  let h = '<div class="wrap"><h1>Coming up</h1><div class="card">';
  if (!items.length) h += '<div class="empty">Nothing scheduled yet.</div>';
  let m = '';
  items.slice(0, 30).forEach(it => {
    const d = pd(it.d), mk = d ? MONTHS[d.getMonth()] + ' ' + d.getFullYear() : '';
    if (mk !== m) { h += '<div class="month">' + esc(mk) + '</div>'; m = mk; }
    h += '<div class="li"><div class="dt"><div class="w">' + (d ? DAYS[d.getDay()] : '') + '</div><div class="d">' + (d ? d.getDate() : '') + '</div></div><span class="grow"><span class="t">' + esc(it.t) + (it.ev ? ' ' + pill('exc', 'Event') : '') + '</span><br><span class="s">' + esc(it.s) + '</span></span>' +
      (it.camp ? '<button type="button" class="btn" style="min-height:44px" data-act="go" data-s="camps">Sign up</button>' : '') + '</div>';
  });
  h += '</div><div class="tiny muted">Your cadets\' sessions for the next six weeks, and company events and camps.</div>';
  const ns = (b.notices || []).slice(0, 3);
  h += '<div class="sect"><h2>Messages</h2><a href="#" data-act="go" data-s="msgs" class="small">See all</a></div>' + (ns.length ? '<div class="card list">' + ns.map(noticeLi).join('') + '</div>' : '<div class="card empty">No messages yet.</div>');
  const st = C.strength || {};
  if (st.total) h += '<div class="sect"><h2>' + esc(C.name || 'The company') + '</h2></div><div class="card pad"><div class="stats"><div><b>' + st.total + '</b>Members</div><div><b>' + (st.cadets || 0) + '</b>Cadets</div><div><b>' + (st.band || 0) + '</b>Band</div><div><b>' + (C.avg || 0) + '%</b>Attendance</div></div></div>' +
    '<div class="card list">' + Object.keys(C.platoons || {}).map(k => '<div class="li" style="min-height:44px"><span class="grow">' + esc(k) + ' platoon</span><span class="mono">' + C.platoons[k].total + '</span></div>').join('') + '</div>';
  return h + '</div>';
};
function noticeLi(n) { return '<div class="li" style="align-items:flex-start"><span class="grow"><span class="s">' + when(n.at) + (n.media ? ' · with an attachment, see the chat' : '') + '</span><div class="notice small" style="margin-top:2px">' + esc(n.text) + '</div></span></div>'; }

SCREENS.msgs = function () {
  if (!S.notices) return api('notices').then(d => { S.notices = d; return SCREENS.msgs(); });
  return '<div class="wrap"><h1>Messages</h1>' + (S.notices.length ? '<div class="card list">' + S.notices.map(noticeLi).join('') + '</div>' : '<div class="card empty">No messages yet. Notices from the company are kept here.</div>') + '</div>';
};

SCREENS.more = function () {
  const b = S.boot, cs = cadets();
  let h = '<div class="wrap"><h1>More</h1><div class="sect"><h2>My cadets</h2></div><div class="card list">' +
    cs.map(c => '<div class="li"><span class="avatar">' + initial(c.name) + '</span><span class="grow"><span class="t">' + esc(c.name) + '</span><br><span class="s mono">' + esc(c.index) + '</span></span><button type="button" class="btn danger" style="min-height:44px" data-act="remove" data-idx="' + esc(c.index) + '">Remove</button></div>').join('') +
    '<div class="pad">' + (S.more.adding || !cs.length ? addForm() : '<button type="button" class="btn block" data-act="adding">' + icon('plus') + 'Add a cadet</button>') + '</div></div>';
  h += '<div class="card list">' +
    (b.flags.camps ? '<button type="button" class="li" data-act="go" data-s="camps">' + icon('camp') + '<span class="grow t">Camp sign-up</span>' + chev + '</button>' : '') +
    (b.flags.promo ? '<button type="button" class="li" data-act="go" data-s="promo">' + icon('star') + '<span class="grow t">Apply for promotion</span>' + chev + '</button>' : '') +
    '<button type="button" class="li" data-act="go" data-s="msgs">' + icon('msg') + '<span class="grow t">Messages</span>' + chev + '</button>' +
    (b.flags.recruit ? '<button type="button" class="li" data-act="go" data-s="recruit">' + icon('user') + '<span class="grow t">Register a new recruit</span>' + chev + '</button>' : '') +
    (b.flags.site ? '<a class="li" href="' + esc(b.flags.site) + '" data-act="ext">' + icon('link') + '<span class="grow t">' + esc(b.flags.siteLabel || 'Website') + '</span>' + chev + '</a>' : '') +
    '</div>';
  h += '<div class="card pad"><div class="small muted">Signed in through Telegram as <b>' + esc(b.me.name || 'you') + '</b>. Messages from the company still arrive in the chat.</div>' +
    '<button type="button" class="btn danger block" style="margin-top:10px" data-act="delAcc">Delete my account</button></div>';
  return h + '</div>';
};

SCREENS.camps = function () {
  if (!S.camps) return api('camps').then(d => { S.camps = d; return SCREENS.camps(); });
  const C = S.camps;
  let h = '<div class="wrap"><h1>Camp sign-up</h1>';
  if (!C.open.length) h += '<div class="card empty">No camps are open for sign-up right now.</div>';
  C.open.forEach(c => {
    h += '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div><h2>' + esc(c.name) + '</h2><div class="small muted">' + range(c.start, c.end) + (c.loc ? ' · ' + esc(c.loc) : '') + (c.level ? ' · ' + esc(c.level) + ' level' : '') + '</div>' +
      (c.deadline ? '<div class="small c-warn" style="font-weight:600;margin-top:4px">Sign-up closes ' + dayY(c.deadline) + '</div>' : '') + '</div>';
    c.cadets.forEach(x => {
      const k = cadetOf(x.idx); if (!k) return;
      const s = CAMPST[x.status];
      const on = x.status === 'Pending' || x.status === 'Approved';
      h += '<div style="border-top:1px solid var(--paper-2);padding-top:10px;display:flex;flex-direction:column;gap:8px"><div class="row between"><b class="grow">' + esc(k.name) + '</b>' +
        (on ? pill(s[0], s[1]) : '<button type="button" class="btn primary" style="min-height:44px" data-act="go" data-s="campForm" data-camp="' + esc(c.campID) + '" data-idx="' + esc(x.idx) + '">Sign up</button>') + '</div>' +
        (on ? '<div class="row" style="flex-wrap:wrap">' + (x.photo ? '' : '<span class="small c-warn grow">No photo yet</span><button type="button" class="btn" style="min-height:44px" data-act="campPhotoPick" data-en="' + esc(x.enrollmentID) + '">Add photo</button>') +
          (x.status === 'Pending' ? '<button type="button" class="btn danger" style="min-height:44px" data-act="campWithdraw" data-en="' + esc(x.enrollmentID) + '">Withdraw</button>' : '') + '</div>' : '') + '</div>';
    });
    h += '</div>';
  });
  return h + '<input type="file" accept="image/*" id="campPhotoFile" class="hide"></div>';
};
SCREENS.campForm = function (p) {
  const C = S.camps; if (!C) return SCREENS.camps();
  const camp = C.open.find(c => c.campID === p.camp), k = cadetOf(p.idx);
  if (!camp || !k) return SCREENS.camps();
  const L = C.last || {}, f = (n, label, hint, val, type) => '<label class="f">' + label + (hint ? ' <span class="h">' + hint + '</span>' : '') + '<input class="in" name="' + n + '" ' + (type ? 'type="' + type + '" inputmode="tel" ' : '') + 'value="' + esc(val || '') + '"' + (hint === 'Optional' || hint === 'Type None if there are none' ? '' : ' required') + ' maxlength="200"></label>';
  const consent = String(C.consent || '').replace(/\{cadetName\}/g, k.name).replace(/\{campName\}/g, camp.name);
  return '<div class="wrap"><div><h1 style="font-size:22px">' + esc(camp.name) + '</h1><div class="small muted">' + esc(k.name) + ' · ' + range(camp.start, camp.end) + '</div></div>' +
    '<form data-form="campEnroll" data-camp="' + esc(camp.campID) + '" data-idx="' + esc(k.index) + '" style="display:flex;flex-direction:column;gap:14px">' +
    '<div class="card pad" style="display:flex;flex-direction:column;gap:12px"><h3>Health</h3>' + f('medical', 'Medical conditions', 'Type None if there are none', 'None') + f('allergies', 'Allergies', 'Type None if there are none', 'None') + f('medications', 'Medications', 'Type None if there are none', 'None') + '</div>' +
    '<div class="card pad" style="display:flex;flex-direction:column;gap:12px"><h3>You</h3>' + f('parentName', 'Your full name', '', L.parentName) +
    '<label class="f">Relation to the cadet<select class="in" name="relation" required>' + ['Father', 'Mother', 'Guardian', 'Other'].map(r => '<option' + (L.relation === r ? ' selected' : '') + '>' + r + '</option>').join('') + '</select></label>' + f('parentPhone', 'Your phone', '', L.parentPhone, 'tel') + '</div>' +
    '<div class="card pad" style="display:flex;flex-direction:column;gap:12px"><h3>Emergency contact</h3>' + f('emergencyContactName', 'Name', '', L.emergencyContactName) + f('emergencyContactPhone', 'Phone', '', L.emergencyContactPhone, 'tel') + '</div>' +
    '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><h3>Photo of the cadet</h3><div class="small muted">A clear passport-style photo. You can add it later too.</div><div class="row"><img id="camp-prev" class="photo-prev hide" alt="Chosen photo"><label class="btn" style="min-height:44px">Choose photo<input type="file" accept="image/*" name="photo" class="hide" data-act="photoPrev"></label></div></div>' +
    '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><h3>Consent</h3><div class="consent">' + esc(consent) + '</div><label class="check" style="padding:6px 0"><input type="checkbox" name="consent" required><span>I am the parent or guardian of ' + esc(k.name) + ' and I give my consent.</span></label></div>' +
    '<div id="foot" class="sticky-foot"><button class="btn primary" type="submit">Send sign-up</button></div></form></div>';
};

SCREENS.promo = function () {
  if (!S.promo) return api('promo').then(d => { S.promo = d; return SCREENS.promo(); });
  const P = S.promo;
  let h = '<div class="wrap"><h1>Apply for promotion</h1>';
  if (!P.cycles.length) return h + '<div class="card empty">No promotion applications are open right now.</div></div>';
  P.cycles.forEach(cy => {
    h += '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><h2>' + esc(cy.name) + '</h2>';
    P.cadets.forEach(c => {
      h += '<div class="row between" style="border-top:1px solid var(--paper-2);padding-top:10px"><span class="grow"><b>' + esc(c.name) + '</b><br><span class="small muted">' + (c.next ? esc(c.rank) + ' → ' + esc(c.next) : esc(c.rank)) + '</span>' + (!c.eligible && c.reason ? '<br><span class="small c-warn">' + esc(c.reason) + '</span>' : '') + '</span>' +
        (c.applied[cy.id] ? pill('ok', 'Applied') : c.eligible ? '<button type="button" class="btn primary" style="min-height:44px" data-act="promoApply" data-cy="' + esc(cy.id) + '" data-idx="' + esc(c.idx) + '">Apply</button>' : '') + '</div>';
    });
    h += '</div>';
  });
  return h + '<p class="tiny muted">Applying registers interest. Selection is decided later by the Cadets Company.</p></div>';
};

SCREENS.recruit = function () {
  const seg = (n, opts) => '<div class="seg" role="radiogroup">' + opts.map((o, i) => '<label class="chip" style="display:flex;align-items:center;justify-content:center;gap:6px"><input type="radio" name="' + n + '" value="' + o + '"' + (i ? '' : ' required') + ' style="accent-color:var(--primary)">' + o + '</label>').join('') + '</div>';
  return '<div class="wrap"><h1>Register a new recruit</h1><form data-form="recruit" class="card pad" style="display:flex;flex-direction:column;gap:12px">' +
    '<label class="f">Student\'s full name<input class="in" name="name" required maxlength="100"></label>' +
    '<div class="f">Gender' + seg('sex', ['Male', 'Female']) + '</div>' +
    '<label class="f">Class<input class="in" name="cls" required maxlength="20" placeholder="for example 7A"></label>' +
    '<label class="f">School index number <span class="h">Optional</span><input class="in mono" name="index" inputmode="numeric" maxlength="10"></label>' +
    '<div class="f">Joining as' + seg('band', ['Cadet', 'Band']) + '</div>' +
    '<label class="f">Parent\'s phone<input class="in" name="phone" type="tel" required maxlength="30"></label>' +
    '<label class="f">ID card number <span class="h">Optional</span><input class="in" name="nid" maxlength="20"></label>' +
    '<div id="foot" class="sticky-foot"><button class="btn primary" type="submit">Send registration</button></div></form></div>';
};

// ── actions ────────────────────────────────────────────────────────────────
async function run(btn, fn) {
  if (S.busy) return; S.busy = true;
  const label = btn && btn.innerHTML; if (btn) { btn.disabled = true; btn.innerHTML = 'Sending…'; }
  try { await fn(); } catch (e) { buzz('error'); toast(e.message || 'Something went wrong.'); if (btn && document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = label; } }
  finally { S.busy = false; }
}
function resizePhoto(file) {
  return new Promise((res, rej) => {
    if (!file) return res(null);
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const m = 1200, s = Math.min(1, m / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res({ type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.85).split(',')[1] }); };
    img.onerror = () => rej(new Error('That file is not a picture we can read.'));
    img.src = url;
  });
}

const ACT = {
  tab: el => tab(el.dataset.t),
  go: el => { const d = el.dataset, p = {}; ['idx', 'camp', 'tab'].forEach(k => { if (d[k]) p[k] = d[k]; }); go(d.s, p, !!d.replace); },
  retry: () => { S.boot ? render() : start(); },
  recTab: el => { S.recTab[el.dataset.idx] = el.dataset.t; render(); },
  recYear: el => { S.recYear[el.dataset.idx] = el.dataset.y; render(); },
  attMore: el => { const k = 'attLim_' + el.dataset.idx; S.more[k] = (S.more[k] || 40) + 40; render(); },
  excWho: el => { S.exc.idx = el.dataset.idx; S.exc.sids = {}; render(); },
  excReason: el => { S.exc.reason = el.dataset.r; render(); },
  excSend: el => run(el, async () => {
    const E = S.exc, sids = Object.keys(E.sids).filter(k => E.sids[k]);
    if (E.reason === 'Other' && E.note.trim().length < 3) throw new Error('Please write the reason in the note.');
    const reason = E.reason + (E.note.trim() ? ': ' + E.note.trim() : '');
    const r = await api('sendExcuse', { idx: E.idx, sids: sids, reason: reason });
    S.boot.excuses = r.excuses; S.exc = { idx: E.idx, sids: {}, reason: '', note: '' };
    buzz(); toast(r.sent > 1 ? 'Excuse sent for ' + r.sent + ' sessions' : 'Excuse sent'); render(true);
  }),
  adding: () => { S.more.adding = 1; render(); },
  addNo: () => { S.more.lookup = null; render(); },
  addYes: el => run(el, async () => { await api('addCadet', { idx: S.more.lookup.index }); S.more = {}; await loadBoot(); buzz(); toast('Cadet added'); render(); }),
  remove: el => { const c = cadetOf(el.dataset.idx); confirmBox('Remove ' + (c ? c.name : 'this cadet') + ' from your account? You will stop getting messages about them.').then(ok => { if (ok) run(el, async () => { await api('removeCadet', { idx: el.dataset.idx }); await loadBoot(); toast('Removed'); render(); }); }); },
  delAcc: el => confirmBox('Delete your account and every cadet on it? You will stop getting messages. This cannot be undone.').then(ok => { if (ok) run(el, async () => { await api('deleteAccount'); try { localStorage.clear(); } catch (e) {} S.boot = { cadets: [], upcoming: [], excuses: [], notices: [], flags: S.boot.flags, me: S.boot.me, year: S.boot.year, today: S.boot.today }; toast('Account deleted'); tab('home'); }); }),
  cert: el => run(el, async () => { await api('cert', { certNo: el.dataset.no }); buzz(); toast('Sent to your chat'); el.disabled = false; el.innerHTML = 'Sent'; }),
  campWithdraw: el => confirmBox('Withdraw this camp sign-up?').then(ok => { if (ok) run(el, async () => { await api('campWithdraw', { enrollmentID: el.dataset.en }); S.camps = null; toast('Withdrawn'); render(); }); }),
  campPhotoPick: el => { const f = $('#campPhotoFile'); f.onchange = () => run(el, async () => { const p = await resizePhoto(f.files[0]); await api('campPhoto', { enrollmentID: el.dataset.en, photo: p }); S.camps = null; buzz(); toast('Photo added'); render(); }); f.click(); },
  promoApply: el => confirmBox('Send this promotion application?').then(ok => { if (ok) run(el, async () => { await api('promoApply', { cycleID: el.dataset.cy, idx: el.dataset.idx }); S.promo = null; buzz(); toast('Application sent'); render(); }); }),
  ext: (el, ev) => { ev.preventDefault(); try { tg.openLink(el.href); } catch (e) { window.open(el.href, '_blank'); } }
};
const FORMS = {
  lookup: (f, btn) => run(btn, async () => { S.more.lookup = await api('lookup', { idx: f.idx.value.trim() }); render(); }),
  campEnroll: (f, btn) => run(btn, async () => {
    const form = {}; ['medical', 'allergies', 'medications', 'parentName', 'relation', 'parentPhone', 'emergencyContactName', 'emergencyContactPhone'].forEach(k => form[k] = f[k].value);
    const photo = await resizePhoto(f.photo.files[0]);
    await api('campEnroll', { campID: f.dataset.camp, idx: f.dataset.idx, form: form, consent: f.consent.checked, photo: photo });
    S.camps = null; buzz(); toast('Sign-up sent'); back();
  }),
  recruit: (f, btn) => run(btn, async () => {
    const a = {}; ['name', 'cls', 'index', 'phone', 'nid'].forEach(k => a[k] = f[k].value); a.sex = (f.querySelector('[name=sex]:checked') || {}).value; a.band = (f.querySelector('[name=band]:checked') || {}).value;
    await api('recruit', a); buzz(); toast('Registration sent'); back();
  })
};
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'excSid' || a === 'photoPrev' || a === 'excNote') return;
  if (el.tagName === 'A' && a !== 'ext') ev.preventDefault();
  if (ACT[a]) ACT[a](el, ev);
});
document.addEventListener('change', ev => {
  const el = ev.target;
  if (el.dataset.act === 'excSid') { S.exc.sids[el.value] = el.checked; const n = Object.keys(S.exc.sids).filter(k => S.exc.sids[k]).length; const b = $('[data-act=excSend]');
    if (b) { b.disabled = !(n && S.exc.reason); b.textContent = n ? 'Send excuse for ' + n + ' session' + (n > 1 ? 's' : '') : 'Tick a session to excuse'; } }
  if (el.dataset.act === 'photoPrev' && el.files[0]) { const p = $('#camp-prev'); p.src = URL.createObjectURL(el.files[0]); p.classList.remove('hide'); }
});
document.addEventListener('input', ev => { if (ev.target.dataset.act === 'excNote') S.exc.note = ev.target.value; });
document.addEventListener('submit', ev => { const f = ev.target.closest('[data-form]'); if (!f) return; ev.preventDefault(); const fn = FORMS[f.dataset.form]; if (fn) fn(f, f.querySelector('[type=submit]') || document.querySelector('#foot [type=submit]')); });

// ── start ──────────────────────────────────────────────────────────────────
function theme() {
  const dark = tg && tg.colorScheme ? tg.colorScheme === 'dark' : (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', !!dark);
  try { const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); tg.setHeaderColor(bg); tg.setBackgroundColor(bg); if (tg.setBottomBarColor) tg.setBottomBarColor(bg); } catch (e) {}
}
function deepLink() {
  const s = START; if (!s) return;
  let m;
  if (s === 'exc' || s === 'excs') return tab('exc');
  if ((m = /^exc_(.+)_(\d+)$/.exec(s))) { S.exc.idx = m[2]; S.exc.sids = {}; S.exc.sids[m[1]] = true; return tab('exc'); }
  if ((m = /^(rec|tests)_(\d+)$/.exec(s)) && cadetOf(m[2])) { S.tab = 'rec'; S.recTab[m[2]] = m[1] === 'tests' ? 'tests' : 'att'; S.stack = [{ s: 'rec', p: { idx: m[2] } }]; return render(); }
  if (s === 'msg') { S.tab = 'co'; S.stack = [{ s: 'co', p: {} }, { s: 'msgs', p: {} }]; return render(); }
  if (s === 'camps') { S.tab = 'more'; S.stack = [{ s: 'more', p: {} }, { s: 'camps', p: {} }]; return render(); }
}
async function start() {
  theme();
  try { tg.ready(); tg.expand(); tg.onEvent('themeChanged', () => { theme(); }); tg.BackButton.onClick(back); } catch (e) {}
  if (!INIT) { $('#view').innerHTML = errorView({ code: 'auth', message: 'This app opens from the Ifthithaah Cadets bot in Telegram. Open the bot and tap Open app.' }); return; }
  S.stack = [{ s: 'home', p: {} }];
  const cached = cacheGet('boot');
  if (cached) { S.boot = cached; S.bootErr = { stale: 1 }; render(); deepLink(); }
  else $('#view').innerHTML = '<div class="wrap"><div class="skel"></div><div class="skel" style="height:80px"></div><div class="skel" style="height:140px"></div></div>';
  try { await loadBoot(!!cached); }
  catch (e) { $('#view').innerHTML = errorView(e); return; }
  const c = cur();
  if (!cached) { render(); deepLink(); }
  else if (['home', 'exc', 'more', 'co'].indexOf(c.s) >= 0) render();
  else nav();
}
start();
})();
