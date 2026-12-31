import * as db from './db.js?v=3';
import { ADMIN_EMAILS } from './firebase-config.js';
import { DEFAULTS, CALENDAR, FIELDS, OPEN_FIELDS, LEVELS, RUBRIC } from './defaults.js?v=9';

/* ---------- yardımcılar ---------- */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let lang = 'tr'; try { lang = localStorage.getItem('gyp-lang') === 'en' ? 'en' : 'tr'; } catch {}
const L = (tr, en) => lang === 'en' ? (en || tr) : tr;
const app = $('#app');
const ADMIN_PAGE = document.body.dataset.page === 'admin';
let want = null;   // giriş ekranında seçilen kapı
let me = null, S = null, tab = '', dirty = false, view = null;   // me: {role, pid, name}
const ROLE = { admin: ['Admin', 'Admin'], student: ['Öğrenci', 'Student'], manager: ['Yönetici', 'Manager'], academic: ['Danışman', 'Academic Supervisor'], assistant: ['Asistan', 'Research Assistant'] };
const role = r => L(...(ROLE[r] || [r, r]));
let tt; function toast(m, err) { const e = $('#toast'); e.textContent = m; e.className = err ? 'err' : ''; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, err ? 7000 : 3000); }
function errText(e) {
  const c = String(e?.code || e?.message || e);
  if (/invalid-credential|user-not-found|wrong-password|invalid-email/.test(c)) return L('Giriş bilgisi hatalı.', 'Wrong sign-in details.');
  if (/operation-not-allowed/.test(c)) return L('Firebase Authentication içinde Email/Password girişi kapalı.', 'Email/Password sign-in is disabled in Firebase Authentication.');
  if (/user-disabled/.test(c)) return L('Bu hesap devre dışı.', 'This account is disabled.');
  if (/too-many/.test(c)) return L('Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.', 'Too many attempts. Try again later.');
  if (/permission|unauthorized/.test(c)) return L('Bu işlem için izin yok. Süre dolmuş, hafta puanlanmış veya güvenlik kuralları yayınlanmamış olabilir.', 'Not allowed. The deadline may have passed, the week may be graded, or the security rules may not be published.');
  if (/network|unavailable|offline/.test(c)) return L('Bağlantı kurulamadı. İnternetinizi kontrol edin.', 'Could not connect. Check your internet connection.');
  return L('İşlem tamamlanamadı: ', 'Something went wrong: ') + c;
}
async function run(fn, ok) {
  if (document.body.classList.contains('busy')) return;
  document.body.classList.add('busy');
  try { const r = await fn(); if (ok) toast(ok); return r === undefined ? true : r; }
  catch (e) { console.error(e); toast(errText(e), true); return false; }
  finally { document.body.classList.remove('busy'); }
}
const ms = x => x?.toMillis ? x.toMillis() : (typeof x === 'number' ? x : null);
const fmt = x => { const m = ms(x); return m ? new Intl.DateTimeFormat(L('tr-TR', 'en-GB'), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Istanbul' }).format(m) : ''; };
const DAY = 864e5;
const dOnly = m => new Intl.DateTimeFormat(L('tr-TR', 'en-GB'), { dateStyle: 'medium', timeZone: 'Europe/Istanbul' }).format(m);
const termDates = () => { const s = ms(S.startAt); return s ? dOnly(s) + (S.endAt ? ' – ' + dOnly(Date.parse(S.endAt + 'T12:00:00+03:00')) : '') : ''; };
const deadline = w => { const s = ms(S.startAt); return !s || w === 'close' ? null : s + 7 * DAY * Math.max(1, +w); };
const isLate = (w, r) => { const d = deadline(w); return !!(d && r?.status === 'submitted' && ms(r.submittedAt) >= d); };
const wName = w => w === '0' ? L('Açılış anketi', 'Opening questionnaire') : w === 'close' ? L('Kapanış anketi ve görüşme', 'Closing survey and interview') : w === 'disc' ? L('İş disiplini', 'Work discipline') : L(`${w}. hafta`, `Week ${w}`);
const weekIds = () => ['0', ...S.tasks.map(t => String(t.w)), 'close'];
/* Haftalar arasına vize haftasını yalnızca ad olarak koyar */
const withExam = (ids, row) => ids.map(w => (+w === S.examWeek + 1 ? `<div class="week exam"><b>${S.examWeek}</b><span>${L('Vize haftası', 'Midterm week')}</span></div>` : '') + row(w)).join('');
const task = w => S.tasks.find(t => String(t.w) === w);
const opts = (arr, sel, none) => `<option value="">${esc(none)}</option>` + arr.map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}${p.company ? ' – ' + esc(p.company) : ''}</option>`).join('');
const byName = (a, b) => (a.name || '').localeCompare(b.name || '', 'tr');
const rnd = (n, ch) => { let s = ''; while (s.length < n) { const v = crypto.getRandomValues(new Uint8Array(1))[0]; if (v < 256 - 256 % ch.length) s += ch[v % ch.length]; } return s; };
const newId = () => rnd(16, 'abcdefghijklmnopqrstuvwxyz0123456789');
const newCode = () => rnd(8, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
const by = () => ({ byPid: me.pid, byRole: me.role, byName: me.name });
const leaveOk = () => !dirty || confirm(L('Kaydedilmemiş değişiklikler var. Sayfadan çıkılsın mı?', 'You have unsaved changes. Leave this page?'));
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
app.addEventListener('input', e => { if (e.target.closest('[data-dirty]')) dirty = true; });

/* "- " ile başlayan satırlar liste olur */
function rich(s) {
  let out = '', ul = false;
  for (const l of String(s || '').split('\n')) {
    const li = l.match(/^\s*-\s+(.*)/);
    if (li) { out += (ul ? '' : '<ul>') + `<li>${esc(li[1])}</li>`; ul = true; }
    else { if (ul) { out += '</ul>'; ul = false; } if (l.trim()) out += `<p>${esc(l)}</p>`; }
  }
  return out + (ul ? '</ul>' : '');
}

/* ---------- oturum ---------- */
db.onUser(async u => {
  me = null; S = null; dirty = false; tab = ''; view = null;
  if (!u) return shell();
  const isAdmin = ADMIN_EMAILS.includes((u.email || '').toLowerCase());
  if (isAdmin !== ADMIN_PAGE) return location.replace(ADMIN_PAGE ? './' : 'admin/');
  try {
    if (isAdmin) me = { role: 'admin', pid: 'admin', name: 'Admin' };
    else {
      const a = await db.get('accounts/' + u.uid);
      if (!a) { await db.logout(); toast(L('Bu kod artık geçerli değil.', 'This code is no longer valid.'), true); return; }
      const door = want; want = null;
      if (door && !DOORS[door].roles.includes(a.role)) { const right = Object.values(DOORS).find(d => d.roles.includes(a.role)); await db.logout(); toast(L(`Bu kod bu giriş için değil. "${right.n[0]}" girişini kullanın.`, `This code is not for this sign-in. Use "${right.n[1]}".`), true); return; }
      const p = await db.get((a.role === 'student' ? 'students/' : 'people/') + a.pid);
      me = { role: a.role, pid: a.pid, name: p?.name || '' };
    }
    const s = await db.get('settings/main');
    const cal = { startAt: db.stamp(Date.parse(CALENDAR.start + 'T00:00:00+03:00')), endAt: CALENDAR.end };
    S = { ...structuredClone(DEFAULTS), ...cal, ...(s || {}) };
    if (me.role === 'admin' && !s) await db.write([['set', 'settings/main', { ...DEFAULTS, ...cal }]]);
    else if (me.role === 'admin') await upgrade(s, cal);
  } catch (e) { console.error(e); me = null; shell(); return blocked(u, e); }
  shell();
});
/* Eski sürümde açılmış ayar kaydını bir kez günceller; sonradan yapılan değişikliklere dokunmaz */
async function upgrade(s, cal) {
  const p = {};
  if (s.endAt === undefined) { p.startAt = s.startAt || cal.startAt; p.endAt = cal.endAt; }
  if (s.examWeek === undefined) {   // 8. hafta vize: 8 ve sonrası birer hafta kayar
    let t = s.tasks || DEFAULTS.tasks;
    if (t !== DEFAULTS.tasks) {
      if (t.length === 15 && t[14].t === '15. hafta görevi' && !t[14].x) t = t.slice(0, 14);
      t = t.map(k => k.w === 7 && k.t === 'Sınav haftası planı' ? DEFAULTS.tasks.find(x => x.w === 7) : k.w >= DEFAULTS.examWeek ? { ...k, w: k.w + 1 } : k);
    }
    p.tasks = t; p.examWeek = DEFAULTS.examWeek;
  }
  if (s.weights && s.weights.weeks === undefined) { const { open, close, disc } = s.weights; p.weights = { open, weeks: weekShare(s.weights), close, disc }; }
  if (Object.keys(p).length) { await db.write([['merge', 'settings/main', p]]); Object.assign(S, p); }
}
/* Giriş başarılı ama veritabanı okunamadı: nedeni ekranda kalsın */
function blocked(u, e) {
  const perm = /permission/.test(String(e?.code || e)), fs = 'https://console.firebase.google.com/project/shadow-aa4d1/firestore/databases/-default-/rules';
  app.innerHTML = `<div class="card login wide"><h1>${L('Giriş yapıldı, ama veritabanı açılmadı', 'Signed in, but the database could not be opened')}</h1><p>${L('E-posta ve şifre (veya kod) doğru.', 'Your sign-in details are correct.')} <b>${ADMIN_PAGE ? esc(u.email) : ''}</b></p>${ADMIN_PAGE && perm
    ? `<p>${L('Firestore güvenlik kuralları henüz yayınlanmamış veya eski. Yapılacaklar:', 'The Firestore security rules are not published yet or are out of date. To fix it:')}</p><p>1. <a href="https://raw.githubusercontent.com/EvlaMutlu/shadow/main/firestore.rules" target="_blank" rel="noopener">firestore.rules</a> ${L('sayfasındaki metnin tamamını kopyalayın.', '– copy the whole text.')}</p><p>2. <a href="${fs}" target="_blank" rel="noopener">Firestore → Rules</a> ${L('ekranındaki eski metni silip yapıştırın ve Publish düğmesine basın.', '– replace the old text and press Publish.')}</p><p>3. ${L('Bir dakika bekleyip Tekrar dene düğmesine basın.', 'Wait a minute, then press Try again.')}</p>`
    : `<p>${esc(errText(e))}</p>`}<p class="mut sm">${L('Hata kodu', 'Error code')}: ${esc(e?.code || e?.message || e)}</p><div class="row"><button class="btn" id="re">${L('Tekrar dene', 'Try again')}</button><button class="btn ghost" id="lo">${L('Çıkış', 'Sign out')}</button></div></div>`;
  $('#re').onclick = () => location.reload(); $('#lo').onclick = () => db.logout();
}
const TABS = {
  admin: [['students', 'Öğrenciler', 'Students'], ['managers', 'Yöneticiler', 'Managers'], ['academics', 'Danışmanlar', 'Academic supervisors'], ['tasks', 'Görevler', 'Tasks'], ['settings', 'Ayarlar', 'Settings'], ['stats', 'İstatistik', 'Statistics']],
  student: [['weeks', 'Görevlerim', 'My tasks'], ['result', 'Notum ve değerlendirme', 'My grade and evaluation'], ['stats', 'İstatistik', 'Statistics']],
  manager: [['shadows', 'Gölgelerim', 'My shadows'], ['stats', 'İstatistik', 'Statistics']],
  staff: [['mine', 'Öğrencilerim', 'My students'], ['stats', 'İstatistik', 'Statistics']]
};
const isStaff = () => ['academic', 'assistant'].includes(me?.role);
function shell() {
  document.documentElement.lang = lang;
  document.title = L('Gölge Yönetici Programı', 'Management Shadowing Program');
  $$('.langs button').forEach(b => { b.classList.toggle('on', b.dataset.lang === lang); b.setAttribute('aria-pressed', b.dataset.lang === lang); });
  $('#out').hidden = !me; $('#out').textContent = L('Çıkış', 'Sign out');
  $('#who').innerHTML = me ? `<b>${esc(me.name)}</b>${me.role === 'admin' ? esc(S.term) + (termDates() ? ', ' + termDates() : '') : esc(role(me.role))}` : '';
  const tabs = me ? TABS[isStaff() ? 'staff' : me.role] : [];
  if (me && !tabs.some(x => x[0] === tab)) tab = tabs[0][0];
  $('#tabs').innerHTML = tabs.map(([k, tr, en]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${L(tr, en)}</button>`).join('');
  if (!me) return loginPage();
  render();
}
let seq = 0;
async function render() {
  const n = ++seq; dirty = false;
  const V = { students: aStudents, managers: () => aPeople('manager'), academics: () => aPeople('academic'), tasks: aTasks, settings: aSettings, stats: vStats, weeks: vMyWeeks, result: vMyResult, shadows: vShadows, mine: vMine };
  app.innerHTML = `<p class="empty">${L('Yükleniyor…', 'Loading…')}</p>`;
  try { const f = view || V[tab]; const mount = await Promise.race([f(), new Promise((_, no) => setTimeout(() => no({ code: 'unavailable' }), 15000))]); if (n !== seq) return; app.innerHTML = mount.html; mount.bind?.(); }
  catch (e) { if (n !== seq) return; console.error(e); app.innerHTML = `<div class="card"><p>${esc(errText(e))}</p><button class="btn ghost" id="again">${L('Tekrar dene', 'Try again')}</button></div>`; $('#again').onclick = render; }
}
const go = v => { view = v; scrollTo(0, 0); return render(); };
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (!b || !leaveOk()) return; tab = b.dataset.tab; view = null; dirty = false; shell(); };
$('.langs').onclick = e => { const l = e.target.dataset.lang; if (!l || l === lang || !leaveOk()) return; lang = l; try { localStorage.setItem('gyp-lang', l); } catch {} shell(); };
$('#out').onclick = () => { if (leaveOk()) { dirty = false; db.logout(); } };

const DOORS = {
  student: { roles: ['student'], n: ['Öğrenci', 'Student'], d: ['Haftalık görevler, raporlar ve notlar', 'Weekly tasks, reports and grades'] },
  advisor: { roles: ['academic', 'assistant'], n: ['Danışman', 'Supervisor'], d: ['Akademik danışmanlar ve asistanlar', 'Academic supervisors and research assistants'] },
  manager: { roles: ['manager'], n: ['Yönetici', 'Manager'], d: ['Partner firma yöneticileri', 'Managers at partner companies'] }
};
function loginPage(door) {
  const title = L('Gölge Yönetici Programı', 'Management Shadowing Program');
  if (!ADMIN_PAGE && !door) {
    app.innerHTML = `<div class="login wide"><h1>${title}</h1><p class="mut">${L('Giriş türünüzü seçin.', 'Choose how you sign in.')}</p><div class="doors">${Object.entries(DOORS).map(([k, d]) => `<button class="door" data-d="${k}"><b>${L(...d.n)}</b><span>${L(...d.d)}</span></button>`).join('')}</div></div>`;
    $$('[data-d]').forEach(b => b.onclick = () => loginPage(b.dataset.d));
    return;
  }
  app.innerHTML = `<form class="card login"><h1>${ADMIN_PAGE ? L('Admin girişi', 'Admin sign-in') : L(`${DOORS[door].n[0]} girişi`, `${DOORS[door].n[1]} sign-in`)}</h1>` + (ADMIN_PAGE
    ? `<label for="em">${L('E-posta', 'Email')}</label><input id="em" type="email" autocomplete="username" required>
       <label for="pw">${L('Şifre', 'Password')}</label><input id="pw" type="password" autocomplete="current-password" required>`
    : `<p class="mut">${L('Size verilen 8 karakterlik kodu yazın.', 'Enter the 8-character code you were given.')}</p>
       <label for="cd">${L('Giriş kodu', 'Sign-in code')}</label><input id="cd" class="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" required>`)
    + `<div class="row mt"><button class="btn">${L('Giriş yap', 'Sign in')}</button>${ADMIN_PAGE ? `<button type="button" class="link sm" id="fp">${L('Şifremi unuttum', 'Forgot password')}</button>` : `<button type="button" class="link sm" id="sw">${L('Başka giriş türü', 'Other sign-in')}</button>`}</div><p class="note warn mt" id="er" role="alert" hidden></p></form>`;
  const fail = e => { const c = e?.code || String(e), x = $('#er'); if (!x) return; x.hidden = false; x.textContent = errText(e) + (ADMIN_PAGE ? ` (${c})` : ''); };
  $(ADMIN_PAGE ? '#em' : '#cd').focus();
  $('#sw')?.addEventListener('click', () => loginPage());
  $('#fp')?.addEventListener('click', () => { const m = $('#em').value.trim(); if (!m) return toast(L('Önce e-postanızı yazın.', 'Enter your email first.'), true); run(() => db.resetPw(m), L('Bu adresle bir hesap varsa yenileme e-postası gönderilir. Spam ve karantina klasörüne de bakın.', 'If an account exists for this address, a reset email is sent. Check spam and quarantine too.')); });
  $('form').onsubmit = e => { e.preventDefault(); $('#er').hidden = true; run(async () => { try {
    if (ADMIN_PAGE) {
      const m = $('#em').value.trim(); if (!ADMIN_EMAILS.includes(m.toLowerCase())) throw { code: 'invalid-credential' };
      return void await db.login(m, $('#pw').value);
    }
    const c = $('#cd').value.replace(/[\s-]/g, ''); if (!/^[A-Za-z0-9]{8}$/.test(c)) throw { code: 'invalid-credential' };
    want = door;
    try { await db.loginCode(c, door); } catch (x) { want = null; throw x; }
  } catch (x) { fail(x); throw x; } }); };
}

/* ---------- not hesabı ---------- */
const weekShare = W => W.weeks ?? W.week * W.best;   // haftalık raporların toplam payı (eski kayıt: adet x yüzde)
function gradeSummary(rep, gr) {
  const W = S.weights, all = weekShare(W), weeks = S.tasks.map(t => {
    const w = String(t.w), g = gr[w], late = isLate(w, rep[w]);
    return { w, g, late, pts: g && (!late || g.excuse) ? g.total * all / S.tasks.length / 100 : null };
  });
  const sum = weeks.reduce((a, x) => a + (x.pts || 0), 0);   // bütün raporlar sayılır; gönderilmeyen 0
  const one = (k, m) => gr[k] ? gr[k].total * m / 100 : null;
  const oLate = isLate('0', rep['0']) && gr['0'] && !gr['0'].excuse;
  const p = { open: oLate ? 0 : one('0', W.open), week: sum, close: one('close', W.close), disc: one('disc', W.disc) };
  return { weeks, p, max: { open: W.open, week: all, close: W.close, disc: W.disc }, total: (p.open || 0) + p.week + (p.close || 0) + (p.disc || 0) };
}
const n1 = x => x == null ? '–' : (Math.round(x * 10) / 10).toLocaleString(L('tr-TR', 'en-GB'));
function summaryHtml(d) {
  const s = gradeSummary(d.rep, d.gr), graded = s.weeks.filter(x => x.pts != null).length;
  const r = (n, k) => `<tr><td>${n}</td><td class="n">${n1(s.p[k])}</td><td class="n">${s.max[k]}</td></tr>`;
  return `<div class="card"><h2>${L('Dönem notu', 'Term grade')}</h2><div class="big">${n1(s.total)} <span class="sm mut">/ 100</span></div>
  <p class="mut sm">${L('Şu ana kadar puanlanan işlerin toplamı.', 'Total of the work graded so far.')}</p>
  <div class="tw"><table><thead><tr><th>${L('Bölüm', 'Part')}</th><th class="n">${L('Alınan', 'Earned')}</th><th class="n">${L('En fazla', 'Maximum')}</th></tr></thead><tbody>
  ${r(L('Açılış anketi', 'Opening questionnaire'), 'open')}${r(L(`Haftalık raporlar (nota katılan: ${graded} / ${S.tasks.length})`, `Weekly reports (counted: ${graded} / ${S.tasks.length})`), 'week')}${r(wName('close'), 'close')}${r(wName('disc'), 'disc')}</tbody></table></div></div>`;
}
const REQ = [['intN', 2, 'Şirket içi toplantı', 'Internal meetings'], ['extN', 2, 'Şirket dışı toplantı', 'External meetings'], ['ivN', 2, 'İş görüşmesi', 'Job interviews'], ['prN', 1, 'Sunum', 'Presentation']];
function reqHtml(rep) {
  return `<div class="card"><h2>${L('Program gereklilikleri', 'Programme requirements')}</h2><div class="prog">` + REQ.map(([k, n, tr, en]) => {
    const v = Object.values(rep).filter(r => r.status === 'submitted').reduce((a, r) => a + (+r.a?.[k] || 0), 0);
    return `<div>${L(tr, en)} <b>${v} / ${n}</b><div class="bar2"><i style="width:${Math.min(100, v / n * 100)}%"></i></div></div>`;
  }).join('') + '</div></div>';
}
function evalHtml(evs) {
  return `<div class="card"><h2>${L('Yönetici değerlendirmesi', 'Manager evaluation')}</h2>` + (evs.length ? evs.sort((a, b) => a.id < b.id ? -1 : 1).map(ev => {
    const p = S.periods[+ev.id.slice(1)];
    return `<h3>${esc(p ? L(p.t, p.en) : ev.id)}</h3><div class="tw"><table><tbody>${(ev.items || []).map(i => `<tr><td>${esc(L(i.t, i.en))}</td><td class="n"><b>${esc(i.v)}</b> / 5</td></tr>`).join('')}</tbody></table></div>${ev.comment ? `<p class="pre mt">${esc(ev.comment)}</p>` : ''}<p class="mut sm">${esc(ev.byName)}, ${fmt(ev.at)}</p>`;
  }).join('') : `<p class="mut">${L('Henüz değerlendirme girilmedi.', 'No evaluation yet.')}</p>`) + '</div>';
}

/* ---------- öğrenci dosyası (öğrenci, akademisyen, asistan ve admin ortak kullanır) ---------- */
async function loadStudent(sid) {
  const p = 'students/' + sid, [st, r, g, c, e] = await Promise.all([db.get(p), db.list(p + '/reports'), db.list(p + '/grades'), db.list(p + '/comments'), db.list(p + '/evals')]);
  const m = a => Object.fromEntries(a.map(x => [x.id, x]));
  return { st, rep: m(r), gr: m(g), com: c.sort((a, b) => ms(a.at) - ms(b.at)), ev: e };
}
function status(w, d) {
  const r = d.rep[w], g = d.gr[w], dl = deadline(w);
  const late = isLate(w, r) ? ` <span class="pill warn">${L('Geç', 'Late')}</span>` : '';
  if (g) return `<span class="pill ok">${g.total} / 100</span>${late}`;
  if (r?.status === 'submitted') return `<span class="pill info">${L('Gönderildi', 'Submitted')}</span>${late}`;
  if (dl && Date.now() >= dl) return `<span class="pill bad">${L('Süresi geçti', 'Overdue')}</span>`;
  if (r) return `<span class="pill warn">${L('Taslak', 'Draft')}</span>`;
  return `<span class="pill">${L('Bekliyor', 'To do')}</span>`;
}
async function vMyWeeks() {
  const d = await loadStudent(me.pid);
  const row = w => { const k = task(w), dl = deadline(w); return `<button class="week" data-w="${w}"><b>${w === 'close' ? '✓' : w}</b><span>${esc(k ? L(k.t, k.tEn) : wName(w))}${dl ? `<small>${L('Son teslim: ', 'Due: ')}${fmt(dl - 6e4)}</small>` : ''}</span><span class="st">${status(w, d)}</span></button>`; };
  const s = d.st;
  return { html: `<h1>${L('Haftalık görevlerim', 'My weekly tasks')}</h1>${termDates() ? `<p class="mut">${esc(S.term)}: ${termDates()}</p>` : ''}
    <div class="card sm g"><div><span class="mut">${role('manager')}</span><br>${esc(s.managerName || '–')}${s.company ? ', ' + esc(s.company) : ''}</div><div><span class="mut">${L('Departman', 'Department')}</span><br>${esc(s.gypDept || '–')}</div><div><span class="mut">${role('academic')}</span><br>${esc(s.academicName || '–')}</div><div><span class="mut">${role('assistant')}</span><br>${esc(s.assistantName || '–')}</div></div>
    ${reqHtml(d.rep)}<div class="weeks">${withExam(weekIds(), row)}</div>`,
    bind() { $$('.week[data-w]').forEach(b => b.onclick = () => go(() => vWeek(me.pid, b.dataset.w))); } };
}
async function vMyResult() { const d = await loadStudent(me.pid); return { html: `<h1>${L('Notum ve değerlendirme', 'My grade and evaluation')}</h1>${summaryHtml(d)}${evalHtml(d.ev)}` }; }

const fieldsOf = w => w === '0' ? OPEN_FIELDS : w === 'close' ? S.closeQs.map((q, i) => ['q' + i, q.t, q.en]) : FIELDS;
const fsize = b => b > 1e6 ? n1(b / 1048576) + ' MB' : Math.ceil(b / 1024) + ' KB';
const fileList = (fs, del) => `<div class="files">${(fs || []).map((f, i) => `<div class="file"><button type="button" class="link" data-open="${i}">${esc(f.name)}</button><span class="mut sm">${fsize(f.size)}</span>${del ? `<button type="button" class="btn bad sm" data-del="${i}">${L('Sil', 'Delete')}</button>` : ''}</div>`).join('') || `<p class="mut sm">${L('Dosya eklenmedi.', 'No files added.')}</p>`}</div>`;

async function vWeek(sid, w, onBehalf) {
  const d = await loadStudent(sid), r = d.rep[w], g = d.gr[w], self = me.role === 'student', dl = deadline(w), k = task(w);
  const fields = fieldsOf(w), sent = r?.status === 'submitted';
  const canEdit = w !== 'disc' && !g && fields.length > 0 && (self || onBehalf) && (!sent || onBehalf || !dl || Date.now() < dl);
  const canGrade = me.role !== 'student';
  const back = self ? null : () => vStudent(sid);
  let files = [...(r?.files || [])];
  const nav = self ? '' : `<div class="chips">${[...weekIds(), 'disc'].map(x => `<button class="chip ${d.gr[x] ? 'gr' : d.rep[x]?.status === 'submitted' ? 'sub' : ''} ${x === w ? 'on' : ''}" data-go="${x}">${x === '0' ? L('Açılış', 'Opening') : x === 'close' ? L('Kapanış', 'Closing') : x === 'disc' ? L('Disiplin', 'Discipline') : x}</button>`).join('')}</div>`;
  const form = () => `<form class="card" id="rf" data-dirty><h2>${onBehalf ? L(`${esc(d.st.name)} adına giriş`, `Entry on behalf of ${esc(d.st.name)}`) : L('Raporum', 'My report')}</h2>
    ${sent ? `<p class="note">${L('Rapor gönderildi. Değişiklik yaparsanız yeniden "Güncelle" düğmesine basın.', 'The report has been submitted. If you change it, press "Update" again.')}</p>` : ''}
    ${w !== '0' && w !== 'close' ? `<p class="note sm">${L('Fotoğrafta kişilerin yüzü görünüyorsa önce izin alın. Ticari sır niteliğindeki bilgileri paylaşmayın veya gizleyin.', 'Ask permission before adding photos that show faces. Leave out or mask commercially confidential information.')}</p>` : ''}
    ${fields.map(([f, tr, en, t]) => `<label for="f-${f}">${esc(L(tr, en))}</label>` + (t === 'n' ? `<input id="f-${f}" type="number" min="0" max="50" inputmode="numeric" value="${esc(r?.a?.[f] ?? 0)}">` : ['days', 'absent', 'absentWhy'].includes(f) ? `<input id="f-${f}" maxlength="500" value="${esc(r?.a?.[f])}">` : `<textarea id="f-${f}" maxlength="8000">${esc(r?.a?.[f])}</textarea>`)).join('')}
    <h3>${L('Kanıt dosyaları', 'Evidence files')}</h3><p class="mut sm">${L('Fotoğraf, PDF, PowerPoint, Word veya Excel. Dosya başına en fazla 20 MB.', 'Photos, PDF, PowerPoint, Word or Excel. Up to 20 MB per file.')}</p>
    <div id="fl">${fileList(files, true)}</div><label class="btn ghost sm" style="display:inline-block" for="up">${L('Dosya ekle', 'Add files')}</label><input id="up" type="file" multiple hidden accept="image/*,.pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx">
    <div class="row mt">${sent ? `<button class="btn">${L('Güncelle', 'Update')}</button>` : `<button class="btn">${L('Gönder', 'Submit')}</button><button type="button" class="btn ghost" id="dr">${L('Taslak kaydet', 'Save draft')}</button>`}</div></form>`;
  const read = () => `<div class="card"><h2>${L('Rapor', 'Report')}</h2>${sent ? `<p class="mut sm">${L('Gönderim: ', 'Submitted: ')}${fmt(r.submittedAt)}</p>${r.byRole === 'assistant' ? `<p class="note">${L('Bu raporu öğrenci adına asistan girdi: ', 'Entered on behalf of the student by the Research Assistant: ')}${esc(r.byName)}</p>` : ''}<dl class="qa">${fields.filter(([f]) => r.a?.[f] && r.a[f] !== '0').map(([f, tr, en]) => `<dt>${esc(L(tr, en))}</dt><dd>${esc(r.a[f])}</dd>`).join('')}</dl><h3>${L('Kanıt dosyaları', 'Evidence files')}</h3>${fileList(files)}` : `<p class="mut">${r ? L('Taslak hâlinde, henüz gönderilmedi.', 'Still a draft, not submitted yet.') : fields.length ? L('Henüz rapor yok.', 'No report yet.') : L('Kapanış anketinin soruları henüz eklenmedi.', 'The closing survey questions have not been added yet.')}</p>`}${me.role === 'assistant' && !g && fields.length ? `<button class="btn ghost mt" id="ob">${L('Öğrenci adına gir / düzelt', 'Enter / edit on behalf of student')}</button>` : ''}</div>`;
  const rub = w !== 'close' && w !== 'disc';
  const gradeForm = () => `<form class="card" id="gf" data-dirty><h2>${L('Puanlama', 'Grading')}</h2>${isLate(w, r) ? `<p class="note warn">${L('Rapor geç gönderildi. Mazeret işaretlenmezse puan dönem notuna katılmaz.', 'Submitted late. Unless excused, the score does not count towards the term grade.')}</p><label class="in"><input type="checkbox" id="ex" ${g?.excuse ? 'checked' : ''}> ${L('Mazereti kabul ediyorum, puan sayılsın', 'Accept the excuse and count the score')}</label>` : ''}
    ${rub ? `<table class="rub"><thead><tr><th>${L('Ölçüt', 'Category')}</th>${LEVELS.map(l => `<th>${L(...l)}</th>`).join('')}</tr></thead><tbody>${RUBRIC.map(([id, tr, en, pts]) => `<tr><td>${L(tr, en)}</td>${pts.map((p, i) => `<td><label title="${L(...LEVELS[i])}"><input type="radio" name="${id}" value="${p}" ${g?.levels?.[id] === p ? 'checked' : ''} required> ${p}</label></td>`).join('')}</tr>`).join('')}</tbody></table><p class="mt">${L('Toplam', 'Total')}: <b id="tot">${g?.total ?? '–'}</b> / 100</p>`
      : `<label for="tp">${L('Puan (0–100)', 'Score (0–100)')}</label><input id="tp" type="number" min="0" max="100" step="1" required value="${esc(g?.total)}">`}
    ${me.role === 'assistant' ? `<p class="note sm mt">${L('Puan, danışman adına sizin adınızla kaydedilir.', 'The score is saved on behalf of the supervisor, under your name.')}</p>` : ''}
    <div class="row mt"><button class="btn">${L('Puanı kaydet', 'Save score')}</button>${g ? `<button type="button" class="btn bad" id="gd">${L('Puanı sil', 'Delete score')}</button>` : ''}</div></form>`;
  const gradeView = g ? `<div class="card"><h2>${L('Puan', 'Score')}</h2><div class="big">${g.total} <span class="sm mut">/ 100</span></div>${g.levels ? `<table class="mt"><tbody>${RUBRIC.map(([id, tr, en, p]) => `<tr><td>${L(tr, en)}</td><td class="n">${g.levels[id]} / ${p[0]}</td></tr>`).join('')}</tbody></table>` : ''}${isLate(w, r) && !g.excuse ? `<p class="note warn mt">${L('Geç gönderildiği için dönem notuna katılmıyor.', 'Not counted towards the term grade because it was late.')}</p>` : ''}<p class="mut sm mt">${esc(g.byName)}${g.byRole === 'assistant' ? L(' (asistan tarafından girildi)', ' (entered by the assistant)') : ''}, ${fmt(g.at)}</p></div>` : '';
  const coms = d.com.filter(c => c.w === w);
  return {
    html: `<p><button class="link" id="bk">← ${self ? L('Görevlerim', 'My tasks') : esc(d.st.name)}</button></p>${nav}<h1>${wName(w)}${k ? ': ' + esc(L(k.t, k.tEn)) : ''}</h1>
      ${k ? `<div class="card"><h2>${L('Görev', 'Task')}</h2><div>${rich(L(k.x, k.xEn))}</div>${dl ? `<p class="mut sm">${L('Son teslim: ', 'Due: ')}${fmt(dl - 6e4)}</p>` : ''}</div>` : ''}
      ${w === 'disc' ? '' : canEdit ? form() : read()}${canGrade && !onBehalf ? gradeForm() : ''}${gradeView && self ? gradeView : !self && g ? `<p class="mut sm">${L('Puanı giren: ', 'Scored by: ')}${esc(g.byName)}${g.byRole === 'assistant' ? L(' (asistan)', ' (assistant)') : ''}, ${fmt(g.at)}</p>` : ''}
      <div class="card"><h2>${L('Yorumlar', 'Comments')}</h2>${coms.map(c => `<div class="msg ${c.byRole === 'student' ? '' : 'staff'}"><div class="sm"><b>${esc(c.byName)}</b> <span class="mut">${role(c.byRole)}, ${fmt(c.at)}</span>${c.byPid === me.pid ? ` <button class="link sm" data-cd="${c.id}">${L('sil', 'delete')}</button>` : ''}</div><div class="pre">${esc(c.text)}</div></div>`).join('') || `<p class="mut">${L('Henüz yorum yok.', 'No comments yet.')}</p>`}
      <form id="cf" data-dirty><label for="ct">${L('Yorum yaz', 'Write a comment')}</label><textarea id="ct" maxlength="8000" required></textarea><button class="btn mt">${L('Yorumu gönder', 'Post comment')}</button></form></div>`,
    bind() {
      const P = `students/${sid}/`, again = () => { dirty = false; return go(() => vWeek(sid, w, onBehalf)); };
      $('#bk').onclick = () => { if (leaveOk()) go(back); };
      $$('[data-go]').forEach(b => b.onclick = () => { if (leaveOk()) go(() => vWeek(sid, b.dataset.go)); });
      const on = $('.chip.on'); if (on) on.parentElement.scrollLeft = on.offsetLeft - 120;
      $('#ob')?.addEventListener('click', () => go(() => vWeek(sid, w, true)));
      const bindFiles = root => {
        $$('[data-open]', root).forEach(b => b.onclick = () => { const f = files[b.dataset.open], win = open('', '_blank'); run(async () => { try { const u = await db.fileUrl(f.path); if (win) win.location = u; else location.href = u; } catch (e) { win?.close(); throw e; } }); });
        $$('[data-del]', root).forEach(b => b.onclick = () => { if (!confirm(L('Dosya silinsin mi?', 'Delete this file?'))) return; const f = files[b.dataset.del]; run(async () => { const next = files.filter(x => x !== f); await save(sent ? 'submitted' : 'draft', next); files = next; redraw(); await db.removeFile(f.path).catch(console.error); }, L('Dosya silindi.', 'File deleted.')); });
      };
      const redraw = () => { $('#fl').innerHTML = fileList(files, true); bindFiles($('#fl')); };
      const collect = () => Object.fromEntries(fields.map(([f]) => [f, $('#f-' + f).value.trim()]));
      let stored = r;
      const save = async (st, fs = files) => {
        const was = stored?.status === 'submitted', data = { a: collect(), files: fs, status: st, submittedAt: was ? stored.submittedAt : st === 'submitted' ? db.now() : null, updatedAt: db.now(), ...by() };
        await db.write([['set', P + 'reports/' + w, data]]); stored = was ? stored : { ...data }; dirty = false;
      };
      bindFiles(app);
      if (canEdit) {
        $('#rf').onsubmit = e => { e.preventDefault(); if (!Object.entries(collect()).some(([k, v]) => v && !/N$/.test(k))) return toast(L('Göndermeden önce en az bir soruyu yanıtlayın.', 'Answer at least one question before submitting.'), true);
          run(() => save('submitted'), L('Rapor gönderildi.', 'Report submitted.')).then(ok => { if (ok) onBehalf ? go(() => vWeek(sid, w)) : again(); }); };
        $('#dr')?.addEventListener('click', () => run(() => save('draft'), L('Taslak kaydedildi.', 'Draft saved.')));
        $('#up').onchange = e => { const list = [...e.target.files]; e.target.value = ''; run(async () => {
          for (const f0 of list) {
            const f = await shrink(f0), type = f.type || mime(f0.name);
            if (!OKTYPE.test(type)) { toast(L('Desteklenmeyen dosya türü: ', 'Unsupported file type: ') + f0.name, true); continue; }
            if (f.size >= 20 * 1048576) { toast(L('20 MB sınırını aşıyor: ', 'Over the 20 MB limit: ') + f0.name, true); continue; }
            const path = `evidence/${sid}/${w}/${newId()}-${f.name.normalize('NFKD').replace(/[^\w.-]+/g, '_').slice(-60)}`;
            await db.upload(path, f, type);
            const next = [...files, { name: f.name, path, size: f.size, type }];
            await save(sent ? 'submitted' : 'draft', next); files = next; redraw();
          }
        }); };
      }
      const gf = $('#gf');
      if (gf) {
        const tot = () => RUBRIC.reduce((a, [id]) => a + +(gf.elements[id].value || 0), 0);
        if (rub) gf.onchange = () => $('#tot').textContent = tot();
        gf.onsubmit = e => { e.preventDefault();
          const data = { total: rub ? tot() : +$('#tp').value, excuse: !!$('#ex')?.checked, at: db.now(), ...by() };
          if (rub) data.levels = Object.fromEntries(RUBRIC.map(([id]) => [id, +gf.elements[id].value]));
          if (rub && r?.status !== 'submitted' && !confirm(L('Bu hafta gönderilmiş rapor yok. Yine de puan kaydedilsin mi? Öğrenci sonra rapor gönderemez.', 'No report was submitted for this week. Save the score anyway? The student will not be able to submit afterwards.'))) return;
          run(() => db.write([['set', P + 'grades/' + w, data]]), L('Puan kaydedildi.', 'Score saved.')).then(ok => ok && again()); };
        $('#gd')?.addEventListener('click', () => confirm(L('Puan silinsin mi?', 'Delete this score?')) && run(() => db.write([['del', P + 'grades/' + w]])).then(ok => ok && again()));
      }
      $('#cf').onsubmit = e => { e.preventDefault(); const text = $('#ct').value.trim(); if (!text) return;
        if (($('#rf') || $('#gf')) && dirtyForms() && !confirm(L('Bu sayfada kaydetmediğiniz başka değişiklikler var, yorum gönderilince kaybolur. Devam edilsin mi?', 'Other unsaved changes on this page will be lost when you post the comment. Continue?'))) return;
        run(() => db.write([['set', P + 'comments/' + newId(), { w, text, at: db.now(), ...by() }]]), L('Yorum gönderildi.', 'Comment posted.')).then(ok => ok && again()); };
      let other = false; ['#rf', '#gf'].forEach(s => $(s)?.addEventListener('input', () => other = true)); const dirtyForms = () => other && dirty;
      $$('[data-cd]').forEach(b => b.onclick = () => confirm(L('Yorum silinsin mi?', 'Delete this comment?')) && leaveOk() && run(() => db.write([['del', P + 'comments/' + b.dataset.cd]])).then(ok => ok && again()));
    }
  };
}
const OKTYPE = /^(image\/(jpeg|png|webp|gif|heic|heif)|application\/(pdf|msword|vnd\.ms-(powerpoint|excel)|vnd\.openxmlformats-officedocument\..+))$/;
const mime = n => ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf', doc: 'application/msword', ppt: 'application/vnd.ms-powerpoint', xls: 'application/vnd.ms-excel', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }[n.split('.').pop().toLowerCase()] || '');
/* Büyük fotoğrafları yüklemeden önce küçült */
async function shrink(f) {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 6e5) return f;
  try {
    const b = await createImageBitmap(f), k = Math.min(1, 2000 / Math.max(b.width, b.height)), c = document.createElement('canvas');
    c.width = b.width * k; c.height = b.height * k; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
    const o = await new Promise(r => c.toBlob(r, 'image/jpeg', .85));
    return o && o.size < f.size ? new File([o], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
  } catch { return f; }
}

/* ---------- akademisyen / asistan ---------- */
async function vMine() {
  const st = (await db.list('students', me.role === 'academic' ? 'academicId' : 'assistantId', me.pid)).sort(byName);
  const ds = await Promise.all(st.map(s => loadStudent(s.id)));
  return { html: `<h1>${L('Öğrencilerim', 'My students')}</h1>${ds.map(studentRow).join('') || `<div class="card empty">${L('Size henüz öğrenci atanmadı.', 'No students have been assigned to you yet.')}</div>`}`,
    bind() { $$('[data-s]').forEach(b => b.onclick = () => go(() => vStudent(b.dataset.s))); } };
}
function studentRow(d) {
  const wait = weekIds().filter(w => d.rep[w]?.status === 'submitted' && !d.gr[w]).length;
  return `<button class="week" style="grid-template-columns:1fr auto;margin-bottom:8px" data-s="${d.st.id}"><span><b>${esc(d.st.name)}</b><small>${esc([d.st.program, d.st.gypDept, d.st.company].filter(Boolean).join(' · '))}</small></span><span class="st" style="grid-column:auto">${wait ? `<span class="pill info">${L(`${wait} rapor puan bekliyor`, `${wait} to grade`)}</span>` : `<span class="pill">${L('Bekleyen yok', 'Nothing waiting')}</span>`}</span></button>`;
}
async function vStudent(sid) {
  const d = await loadStudent(sid), s = d.st;
  return { html: `<p><button class="link" id="bk">← ${L('Öğrenciler', 'Students')}</button></p><h1>${esc(s.name)}</h1>
    <div class="card sm g"><div><span class="mut">${L('Bölüm', 'Programme')}</span><br>${esc(s.program || '–')}</div><div><span class="mut">${role('manager')}</span><br>${esc(s.managerName || '–')}${s.company ? ', ' + esc(s.company) : ''}</div><div><span class="mut">${L('Departman', 'Department')}</span><br>${esc(s.gypDept || '–')}</div><div><span class="mut">${L('E-posta', 'Email')}</span><br>${esc(s.email || '–')}</div></div>
    ${reqHtml(d.rep)}<div class="weeks" style="margin-bottom:16px">${withExam([...weekIds(), 'disc'], w => `<button class="week" data-w="${w}"><b>${/^\d+$/.test(w) ? w : '✓'}</b><span>${esc(task(w) ? L(task(w).t, task(w).tEn) : wName(w))}</span><span class="st">${status(w, d)}</span></button>`)}</div>${summaryHtml(d)}${evalHtml(d.ev)}`,
    bind() { $('#bk').onclick = () => go(null); $$('.week[data-w]').forEach(b => b.onclick = () => go(() => vWeek(sid, b.dataset.w))); } };
}

/* ---------- manager ---------- */
async function vShadows() {
  const st = (await db.list('students', 'managerId', me.pid)).sort(byName), ev = await Promise.all(st.map(s => db.list(`students/${s.id}/evals`)));
  return { html: `<h1>${L('Gölgelerim', 'My shadows')}</h1>${st.map((s, i) => `<div class="card"><h2>${esc(s.name)}</h2><p class="mut">${esc([s.program, s.gypDept].filter(Boolean).join(' · '))}</p><div class="row">${S.periods.map((p, j) => { const has = ev[i].some(e => e.id === 'p' + j); return `<button class="btn ${has ? 'ghost' : ''}" data-s="${s.id}" data-p="${j}">${esc(L(p.t, p.en))}${has ? L(' (girildi)', ' (done)') : ''}</button>`; }).join('')}</div></div>`).join('') || `<div class="card empty">${L('Size henüz öğrenci atanmadı.', 'No students have been assigned to you yet.')}</div>`}`,
    bind() { $$('[data-s]').forEach(b => b.onclick = () => go(() => vEval(b.dataset.s, +b.dataset.p))); } };
}
async function vEval(sid, j) {
  const [s, ev] = await Promise.all([db.get('students/' + sid), db.get(`students/${sid}/evals/p${j}`)]), p = S.periods[j];
  const items = S.criteria, old = c => ev?.items?.find(i => i.t === c.t)?.v;
  return { html: `<p><button class="link" id="bk">← ${L('Gölgelerim', 'My shadows')}</button></p><h1>${esc(s.name)}: ${esc(L(p.t, p.en))}</h1><form class="card" id="ef" data-dirty><p class="mut">${L('1 = çok zayıf, 5 = çok iyi. Öğrenci ve danışmanı bu değerlendirmeyi görür.', '1 = very weak, 5 = very good. The student and the supervisor can see this evaluation.')}</p>
    <table class="rub"><tbody>${items.map((c, i) => `<tr><td>${esc(L(c.t, c.en))}</td>${[1, 2, 3, 4, 5].map(v => `<td><label><input type="radio" name="c${i}" value="${v}" ${old(c) === v ? 'checked' : ''} required> ${v}</label></td>`).join('')}</tr>`).join('')}</tbody></table>
    <label for="ec">${L('Yorumunuz', 'Your comments')}</label><textarea id="ec" maxlength="8000">${esc(ev?.comment)}</textarea><button class="btn mt">${L('Değerlendirmeyi kaydet', 'Save evaluation')}</button></form>`,
    bind() { $('#bk').onclick = () => leaveOk() && go(null); $('#ef').onsubmit = e => { e.preventDefault(); const f = e.target;
      run(() => db.write([['set', `students/${sid}/evals/p${j}`, { items: items.map((c, i) => ({ t: c.t, en: c.en || '', v: +f.elements['c' + i].value })), comment: $('#ec').value.trim(), at: db.now(), ...by() }]]), L('Değerlendirme kaydedildi.', 'Evaluation saved.')).then(ok => { if (ok) { dirty = false; go(null); } }); }; } };
}

/* ---------- admin: kişiler ---------- */
const KIND = {
  manager: { c: 'managerId', h: ['Yöneticiler', 'Managers'], add: ['Yeni yönetici ekle', 'Add a new manager'], btn: ['Yöneticiyi ekle', 'Add manager'], f: [['name', 'Ad soyad', 'Full name'], ['company', 'Firma', 'Company'], ['dept', 'Departman', 'Department'], ['email', 'E-posta', 'Email'], ['phone', 'Telefon', 'Phone']] },
  academic: { c: 'academicId', h: ['Danışmanlar', 'Academic supervisors'], add: ['Yeni danışman ekle', 'Add a new academic supervisor'], btn: ['Danışmanı ekle', 'Add supervisor'], f: [['name', 'Ad soyad', 'Full name'], ['dept', 'Bölüm', 'Department'], ['email', 'E-posta', 'Email'], ['phone', 'Telefon', 'Phone']] }
};
const inputs = (f, v = {}) => `<div class="g">${f.map(([k, tr, en]) => `<div><label for="i-${k}">${L(tr, en)}</label><input id="i-${k}" maxlength="200" ${k === 'name' ? 'required' : ''} ${k === 'email' ? 'type="email"' : ''} value="${esc(v[k])}"></div>`).join('')}</div>`;
const readIn = f => Object.fromEntries(f.map(([k]) => [k, $('#i-' + k).value.trim()]));
async function account(pid, r, extra) {   // yeni kod + hesap; extra: aynı anda yazılacak kayıtlar
  const code = newCode(), uid = await db.createAccount(code), old = await db.get('codes/' + pid);
  await db.write([...extra, ['set', 'accounts/' + uid, { pid, role: r }], ['set', 'codes/' + pid, { code, uid }], ...(old ? [['del', 'accounts/' + old.uid]] : [])]);
  return code;
}
const codeCell = (codes, id) => `<span class="code">${esc(codes[id]?.code || '–')}</span><br><button class="link sm" data-copy="${esc(codes[id]?.code || '')}">${L('Kopyala', 'Copy')}</button> <button class="link sm" data-nc="${id}">${L('Yenile', 'Renew')}</button>`;
function bindCodes(roleOf) {
  $$('[data-copy]').forEach(b => b.onclick = () => navigator.clipboard.writeText(b.dataset.copy).then(() => toast(L('Kod kopyalandı.', 'Code copied.')), () => toast(b.dataset.copy)));
  $$('[data-nc]').forEach(b => b.onclick = () => confirm(L('Yeni kod verilsin mi? Eski kod çalışmaz olur.', 'Issue a new code? The old one will stop working.')) && run(() => account(b.dataset.nc, typeof roleOf === 'function' ? roleOf(b.dataset.nc) : roleOf, []), L('Yeni kod hazır.', 'New code ready.')).then(ok => ok && render()));
}
const codeMap = async () => Object.fromEntries((await db.list('codes')).map(c => [c.id, c]));
async function aPeople(kind) {
  const K = KIND[kind], [all, st, codes] = await Promise.all([db.list('people', 'role', kind), db.list('students'), codeMap()]);
  all.sort(byName); st.sort(byName);
  return { html: `<h1>${L(...K.h)}</h1><form class="card" id="pf"><h2>${L(...K.add)}</h2>${inputs(K.f)}<button class="btn mt">${L(...K.btn)}</button></form>
    <div class="card tw">${all.length ? `<table><thead><tr><th>${L('Ad soyad', 'Name')}</th><th>${kind === 'manager' ? L('Firma ve departman', 'Company and department') : L('Bölüm', 'Department')}</th><th>${L('İletişim', 'Contact')}</th><th>${L('Atanan öğrenciler', 'Assigned students')}</th><th>${L('Giriş kodu', 'Code')}</th><th></th></tr></thead><tbody>${all.map(p => `<tr><td><b>${esc(p.name)}</b></td><td>${esc([p.company, p.dept].filter(Boolean).join(', '))}</td><td class="sm">${esc(p.email)}<br>${esc(p.phone)}</td>
      <td>${st.filter(s => s[K.c] === p.id).map(s => `<div class="row" style="flex-wrap:nowrap">${esc(s.name)} <button class="link sm" data-un="${s.id}" aria-label="${L('Atamayı kaldır', 'Unassign')}: ${esc(s.name)}">${L('kaldır', 'remove')}</button></div>`).join('')}<select data-as="${p.id}" aria-label="${L('Öğrenci ata', 'Assign student')}: ${esc(p.name)}" style="min-width:150px">${opts(st.filter(s => !s[K.c]), '', L('Öğrenci ata…', 'Assign student…'))}</select></td>
      <td>${codeCell(codes, p.id)}</td><td><button class="link sm" data-ed="${p.id}">${L('Düzenle', 'Edit')}</button><br><button class="link sm" data-rm="${p.id}">${L('Sil', 'Delete')}</button></td></tr>`).join('')}</tbody></table>` : `<p class="empty">${L('Henüz kimse eklenmedi. Yukarıdaki formu doldurup ekleyin; giriş kodu burada görünecek.', 'No one added yet. Fill in the form above; the sign-in code will appear here.')}</p>`}</div>`,
    bind() {
      bindCodes(kind);
      $('#pf').onsubmit = e => { e.preventDefault(); const v = readIn(K.f), id = newId(); run(() => account(id, kind, [['set', 'people/' + id, { ...v, role: kind }]]), L('Eklendi, giriş kodu listede.', 'Added. The code is in the list.')).then(ok => ok && render()); };
      $$('[data-as]').forEach(x => x.onchange = () => x.value && run(() => db.write([['merge', 'students/' + x.value, link(kind, all.find(p => p.id === x.dataset.as))]]), L('Atandı.', 'Assigned.')).then(ok => ok && render()));
      $$('[data-un]').forEach(b => b.onclick = () => run(() => db.write([['merge', 'students/' + b.dataset.un, link(kind, null)]]), L('Atama kaldırıldı.', 'Unassigned.')).then(ok => ok && render()));
      $$('[data-ed]').forEach(b => b.onclick = () => go(() => aEditPerson(kind, b.dataset.ed)));
      $$('[data-rm]').forEach(b => b.onclick = () => { const p = all.find(x => x.id === b.dataset.rm); if (!confirm(L(`${p.name} silinsin mi? Giriş kodu çalışmaz olur. Verdiği puan ve değerlendirmeler kalır.`, `Delete ${p.name}? The code will stop working. Their scores and evaluations are kept.`))) return;
        run(() => db.write([...st.filter(s => s[K.c] === p.id).map(s => ['merge', 'students/' + s.id, link(kind, null)]), ['del', 'people/' + p.id], ['del', 'codes/' + p.id], ...(codes[p.id] ? [['del', 'accounts/' + codes[p.id].uid]] : [])]), L('Silindi.', 'Deleted.')).then(ok => ok && render()); });
    } };
}
function link(kind, p) {
  if (kind === 'manager') return { managerId: p?.id || '', managerName: p?.name || '', company: p?.company || '' };
  return { [kind + 'Id']: p?.id || '', [kind + 'Name']: p?.name || '' };
}
async function aEditPerson(kind, id) {
  const K = KIND[kind], p = await db.get('people/' + id);
  return { html: `<p><button class="link" id="bk">← ${L(...K.h)}</button></p><form class="card" id="pf" data-dirty><h2>${esc(p.name)}</h2>${inputs(K.f, p)}<button class="btn mt">${L('Kaydet', 'Save')}</button></form>`,
    bind() { $('#bk').onclick = () => leaveOk() && go(null); $('#pf').onsubmit = e => { e.preventDefault(); const v = { ...readIn(K.f), role: kind };
      run(async () => { const st = await db.list('students', K.c, id); await db.write([['merge', 'people/' + id, v], ...st.map(s => ['merge', 'students/' + s.id, link(kind, { ...v, id })])]); }, L('Kaydedildi.', 'Saved.')).then(ok => { if (ok) { dirty = false; go(null); } }); }; } };
}

/* ---------- admin: öğrenciler ---------- */
const SF = [['name', 'Ad soyad', 'Full name'], ['no', 'Öğrenci no', 'Student no'], ['program', 'Bölüm', 'Programme'], ['email', 'E-posta', 'Email'], ['gypDept', 'Çalışacağı departman', 'Department at the company']];
const staffLists = async () => { const a = (await db.list('people')).sort(byName); return { manager: a.filter(p => p.role === 'manager'), academic: a.filter(p => p.role === 'academic'), assistant: a.filter(p => p.role === 'assistant') }; };
const studentForm = (P, s = {}) => inputs(SF, s) + `<div class="g">${['manager', 'academic', 'assistant'].map(k => `<div><label for="s-${k}">${role(k)}</label><select id="s-${k}">${opts(P[k], s[k + 'Id'], L('Seçilmedi', 'Not selected'))}</select></div>`).join('')}</div>`;
const readStudent = P => ({ ...readIn(SF), ...Object.assign({}, ...['manager', 'academic', 'assistant'].map(k => link(k, P[k].find(p => p.id === $('#s-' + k).value)))) });
async function dropStudent(s, codes) {
  const d = await loadStudent(s.id), p = `students/${s.id}/`;
  for (const r of Object.values(d.rep)) for (const f of r.files || []) await db.removeFile(f.path).catch(e => { if (!/object-not-found/.test(e.code)) throw e; });
  await db.write([...Object.keys(d.rep).map(k => ['del', p + 'reports/' + k]), ...Object.keys(d.gr).map(k => ['del', p + 'grades/' + k]), ...d.com.map(c => ['del', p + 'comments/' + c.id]), ...d.ev.map(c => ['del', p + 'evals/' + c.id]), ['del', 'students/' + s.id], ['del', 'codes/' + s.id], ...(codes[s.id] ? [['del', 'accounts/' + codes[s.id].uid]] : [])]);
}
/* Deneme kişileri: üç girişte de aynı kod çalışır (hesap adı koda giriş türü eklenerek türetilir) */
const DEMO = { student: 'demo-student', academic: 'demo-academic', manager: 'demo-manager', assistant: 'demo-assistant' };
async function makeDemo() {
  const code = newCode(), aCode = newCode(), N = { manager: 'Deneme Yönetici', academic: 'Deneme Danışman', assistant: 'Deneme Asistan' };
  const uid = { student: await db.createAccount(code, 'student'), academic: await db.createAccount(code, 'advisor'), manager: await db.createAccount(code, 'manager'), assistant: await db.createAccount(aCode) };
  const P = k => ({ id: DEMO[k], name: N[k], company: 'Deneme Otel' });
  await db.write([
    ...Object.keys(N).map(k => ['set', 'people/' + DEMO[k], { name: N[k], role: k, dept: '', email: '', phone: '', ...(k === 'manager' ? { company: 'Deneme Otel' } : {}), demo: true }]),
    ['set', 'students/' + DEMO.student, { name: 'Deneme Öğrenci', no: '', program: 'Gastronomi', email: '', gypDept: 'F&B', ...link('manager', P('manager')), ...link('academic', P('academic')), ...link('assistant', P('assistant')), demo: true }],
    ...Object.keys(DEMO).flatMap(k => [['set', 'accounts/' + uid[k], { pid: DEMO[k], role: k }], ['set', 'codes/' + DEMO[k], { code: k === 'assistant' ? aCode : code, uid: uid[k] }]])
  ]);
}
async function dropDemo(st, codes) {
  const own = Object.values(DEMO).slice(1), ids = { managerId: 'manager', academicId: 'academic', assistantId: 'assistant' };
  const unlink = st.filter(s => !s.demo).flatMap(s => Object.entries(ids).filter(([f]) => own.includes(s[f])).map(([, k]) => ['merge', 'students/' + s.id, link(k, null)]));
  const s = st.find(x => x.id === DEMO.student); if (s) await dropStudent(s, codes);
  await db.write([...unlink, ...own.flatMap(id => [['del', 'people/' + id], ['del', 'codes/' + id], ...(codes[id] ? [['del', 'accounts/' + codes[id].uid]] : [])])]);
}
const hasDemo = codes => Object.values(DEMO).some(id => codes[id]);
const demoCard = codes => `<div class="card"><h2>${L('Deneme kişileri', 'Test people')}</h2>${hasDemo(codes)
  ? `<p>${L('Öğrenci, Danışman ve Yönetici girişlerinin üçünde de bu kodu kullanın:', 'Use this code for all three sign-ins (Student, Supervisor, Manager):')} <b class="code">${esc(codes[DEMO.student]?.code || '–')}</b></p><p class="mut sm">${L('Asistan ekranı için Danışman girişinde: ', 'For the Research Assistant screen, under Supervisor: ')}<span class="code">${esc(codes[DEMO.assistant]?.code || '–')}</span></p><button class="btn bad" id="dx">${L('Deneme kişilerini sil', 'Delete test people')}</button>`
  : `<p>${L('Birbirine atanmış bir deneme öğrencisi, danışmanı, asistanı ve yöneticisi oluşturur. Üç girişte de aynı kod çalışır.', 'Creates a linked test student, supervisor, assistant and manager. The same code works for all three sign-ins.')}</p><button class="btn" id="dc">${L('Deneme kişilerini oluştur', 'Create test people')}</button>`}</div>`;
/* Asistanlar: ayrı sekme yok, öğrenciler sayfasından eklenir ve atanır */
const assistantCard = (as, st, codes) => `<div class="card"><h2>${L('Asistanlar', 'Assistants')}</h2>${as.length ? `<div class="tw"><table><thead><tr><th>${L('Ad soyad', 'Name')}</th><th>${L('Öğrencileri', 'Students')}</th><th>${L('Giriş kodu', 'Code')}</th><th></th></tr></thead><tbody>${as.map(a => `<tr><td><b>${esc(a.name)}</b></td><td>${st.filter(s => s.assistantId === a.id).map(s => esc(s.name)).join(', ') || '–'}</td><td>${codeCell(codes, a.id)}</td><td><button class="link sm" data-ra="${a.id}">${L('Sil', 'Delete')}</button></td></tr>`).join('')}</tbody></table></div>` : ''}
  <form id="af"><label for="an">${L('Asistan ekle (birden fazlaysa virgülle ayırın)', 'Add assistants (separate names with commas)')}</label><div class="row"><input id="an" required maxlength="500" style="flex:1;min-width:220px"><button class="btn">${L('Ekle', 'Add')}</button></div></form></div>`;
function bindAssistants(as, st, codes) {
  const low = x => x.toLocaleLowerCase('tr');
  $('#af').onsubmit = e => { e.preventDefault(); const have = new Set(as.map(a => low(a.name))), names = [];
    for (const n of $('#an').value.split(/[,;\n]/).map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean)) if (!have.has(low(n))) { have.add(low(n)); names.push(n); }
    if (!names.length) return toast(L('Bu asistanlar zaten ekli.', 'These assistants are already added.'), true);
    run(async () => { for (const name of names) { const id = newId(); await account(id, 'assistant', [['set', 'people/' + id, { name, role: 'assistant', dept: '', email: '', phone: '' }]]); } }, L('Asistanlar eklendi.', 'Assistants added.')).then(() => render()); };
  $$('[data-aa]').forEach(x => x.onchange = () => run(() => db.write([['merge', 'students/' + x.dataset.aa, link('assistant', as.find(a => a.id === x.value))]]), L('Asistan ataması kaydedildi.', 'Assistant assignment saved.')).then(() => render()));
  $$('[data-ra]').forEach(b => b.onclick = () => { const a = as.find(x => x.id === b.dataset.ra); if (!confirm(L(`${a.name} silinsin mi? Giriş kodu çalışmaz olur, öğrencilerinden kaldırılır. Verdiği puan ve yorumlar kalır.`, `Delete ${a.name}? The code will stop working and their students are unassigned. Their scores and comments are kept.`))) return;
    run(() => db.write([...st.filter(s => s.assistantId === a.id).map(s => ['merge', 'students/' + s.id, link('assistant', null)]), ['del', 'people/' + a.id], ['del', 'codes/' + a.id], ...(codes[a.id] ? [['del', 'accounts/' + codes[a.id].uid]] : [])]), L('Silindi.', 'Deleted.')).then(ok => ok && render()); });
}
async function aStudents() {
  const [st, P, codes] = await Promise.all([db.list('students'), staffLists(), codeMap()]); st.sort(byName);
  return { html: `<h1>${L('Öğrenciler', 'Students')}</h1>${demoCard(codes)}<form class="card" id="sf"><h2>${L('Yeni öğrenci', 'New student')}</h2>${studentForm(P)}<button class="btn mt">${L('Ekle', 'Add')}</button></form>
    <div class="card tw">${st.length ? `<table><thead><tr><th>${L('Öğrenci', 'Student')}</th><th>${role('manager')}</th><th>${role('academic')}</th><th>${role('assistant')}</th><th>${L('Giriş kodu', 'Code')}</th><th></th></tr></thead><tbody>${st.map(s => `<tr><td><button class="link" data-s="${s.id}"><b>${esc(s.name)}</b></button><br><span class="mut sm">${esc([s.no, s.program].filter(Boolean).join(' · '))}</span></td><td>${esc(s.managerName || '–')}<br><span class="mut sm">${esc([s.company, s.gypDept].filter(Boolean).join(', '))}</span></td><td>${esc(s.academicName || '–')}</td><td><select data-aa="${s.id}" aria-label="${L('Asistan', 'Assistant')}: ${esc(s.name)}" style="min-width:150px">${opts(P.assistant, s.assistantId, L('Seçilmedi', 'Not selected'))}</select></td><td>${codeCell(codes, s.id)}</td><td><button class="link sm" data-ed="${s.id}">${L('Düzenle', 'Edit')}</button><br><button class="link sm" data-rm="${s.id}">${L('Sil', 'Delete')}</button></td></tr>`).join('')}</tbody></table>` : `<p class="empty">${L('Henüz öğrenci yok.', 'No students yet.')}</p>`}</div>${assistantCard(P.assistant, st, codes)}`,
    bind() {
      bindCodes(id => P.assistant.some(a => a.id === id) ? 'assistant' : 'student'); bindAssistants(P.assistant, st, codes);
      $('#dc')?.addEventListener('click', () => run(makeDemo, L('Deneme kişileri hazır.', 'Test people are ready.')).then(ok => ok && render()));
      $('#dx')?.addEventListener('click', () => confirm(L('Deneme kişileri ve deneme raporları silinsin mi?', 'Delete the test people and their reports?')) && run(() => dropDemo(st, codes), L('Silindi.', 'Deleted.')).then(ok => ok && render()));
      $('#sf').onsubmit = e => { e.preventDefault(); const v = readStudent(P), id = newId(); run(() => account(id, 'student', [['set', 'students/' + id, v]]), L('Eklendi, giriş kodu listede.', 'Added. The code is in the list.')).then(ok => ok && render()); };
      $$('[data-s]').forEach(b => b.onclick = () => go(() => vStudent(b.dataset.s)));
      $$('[data-ed]').forEach(b => b.onclick = () => go(() => aEditStudent(b.dataset.ed)));
      $$('[data-rm]').forEach(b => b.onclick = () => { const s = st.find(x => x.id === b.dataset.rm); if (!confirm(L(`${s.name} silinsin mi? Raporları, dosyaları, puanları ve yorumları da kalıcı olarak silinir.`, `Delete ${s.name}? Their reports, files, scores and comments are permanently deleted too.`))) return;
        run(() => dropStudent(s, codes), L('Silindi.', 'Deleted.')).then(ok => ok && render()); });
    } };
}
async function aEditStudent(id) {
  const [s, P] = await Promise.all([db.get('students/' + id), staffLists()]);
  return { html: `<p><button class="link" id="bk">← ${L('Öğrenciler', 'Students')}</button></p><form class="card" id="sf" data-dirty><h2>${esc(s.name)}</h2>${studentForm(P, s)}<button class="btn mt">${L('Kaydet', 'Save')}</button></form>`,
    bind() { $('#bk').onclick = () => leaveOk() && go(null); $('#sf').onsubmit = e => { e.preventDefault(); const v = readStudent(P); run(() => db.write([['merge', 'students/' + id, v]]), L('Kaydedildi.', 'Saved.')).then(ok => { if (ok) { dirty = false; go(null); } }); }; } };
}

/* ---------- admin: görevler ve ayarlar ---------- */
async function saveSettings(patch) { await db.write([['merge', 'settings/main', patch]]); Object.assign(S, patch); }
async function aTasks() {
  return { html: `<h1>${L('Haftalık görevler', 'Weekly tasks')}</h1><form id="tf" data-dirty>${S.tasks.map(t => (t.w === S.examWeek + 1 ? `<div class="card"><h2 style="margin:0">${wName(String(S.examWeek))}: ${L('Vize haftası', 'Midterm week')}</h2></div>` : '') + `<fieldset class="card" data-w="${t.w}"><h2>${wName(String(t.w))}</h2><div class="g"><div><label>Başlık (TR)<input data-k="t" maxlength="200" required value="${esc(t.t)}"></label><label>Açıklama (TR)<textarea data-k="x" maxlength="3000">${esc(t.x)}</textarea></label></div><div><label>Title (EN)<input data-k="tEn" maxlength="200" value="${esc(t.tEn)}"></label><label>Description (EN)<textarea data-k="xEn" maxlength="3000">${esc(t.xEn)}</textarea></label></div></div></fieldset>`).join('')}
    <div class="row"><button class="btn">${L('Görevleri kaydet', 'Save tasks')}</button><button type="button" class="btn ghost" id="aw">${L('Hafta ekle', 'Add week')}</button>${S.tasks.length > 1 ? `<button type="button" class="btn bad" id="dw">${L('Son haftayı çıkar', 'Remove last week')}</button>` : ''}</div></form>`,
    bind() {
      const read = () => $$('fieldset').map(f => ({ w: +f.dataset.w, ...Object.fromEntries($$('[data-k]', f).map(i => [i.dataset.k, i.value.trim()])) }));
      const put = tasks => run(() => saveSettings({ tasks }), L('Görevler kaydedildi.', 'Tasks saved.')).then(ok => ok && render());
      $('#tf').onsubmit = e => { e.preventDefault(); put(read()); };
      $('#aw').onclick = () => { const t = read(), n = t[t.length - 1].w + 1; if (n > 19) return; put([...t, { w: n, t: `${n}. hafta görevi`, x: '', tEn: `Week ${n} task`, xEn: '' }]); };
      $('#dw')?.addEventListener('click', () => confirm(L('Son hafta listeden çıkarılsın mı? Gönderilmiş raporlar silinmez ama görünmez.', 'Remove the last week from the list? Submitted reports are kept but hidden.')) && put(read().slice(0, -1)));
    } };
}
const pairText = a => a.map(x => x.t + (x.en ? ' | ' + x.en : '')).join('\n');
const parsePairs = s => s.split('\n').map(l => l.split('|').map(x => x.trim())).filter(l => l[0]).map(([t, en]) => ({ t, en: en || '' }));
async function aSettings() {
  const W = { ...S.weights, weeks: weekShare(S.weights) }, d = ms(S.startAt) ? new Date(ms(S.startAt) + 3 * 36e5).toISOString().slice(0, 10) : '';
  const num = (k, tr, en) => `<div><label for="w-${k}">${L(tr, en)}</label><input id="w-${k}" type="number" min="0" max="100" step="any" required value="${W[k]}"></div>`;
  return { html: `<h1>${L('Ayarlar', 'Settings')}</h1><form id="xf" data-dirty><div class="card"><h2>${L('Dönem', 'Term')}</h2><div class="g"><div><label for="x-term">${L('Dönem adı', 'Term name')}</label><input id="x-term" required maxlength="60" value="${esc(S.term)}"></div><div><label for="x-start">${L('1. haftanın pazartesi günü', 'Monday of week 1')}</label><input id="x-start" type="date" value="${d}"></div><div><label for="x-end">${L('Son iş günü', 'Last working day')}</label><input id="x-end" type="date" value="${esc(S.endAt)}"></div></div><p class="mut sm mt">${L('Tarih girilince her haftanın son teslimi o haftanın pazar günü 23:59 olur. Boşsa süre sınırı yoktur.', 'Once set, each week is due on its Sunday at 23:59. If empty, there are no deadlines.')}</p></div>
    <div class="card"><h2>${L('Not dağılımı', 'Grade weights')}</h2><div class="g">${num('open', 'Açılış anketi %', 'Opening questionnaire %')}${num('weeks', 'Haftalık raporlar toplamı %', 'All weekly reports %')}${num('close', 'Kapanış anketi ve görüşme %', 'Closing survey and interview %')}${num('disc', 'İş disiplini %', 'Work discipline %')}</div><p class="mut sm mt">${L(`Bütün haftalık raporlar eşit sayılır: ${S.tasks.length} raporun her biri şu an %${n1(W.weeks / S.tasks.length)}. Gönderilmeyen rapor 0 sayılır.`, `All weekly reports count equally: each of the ${S.tasks.length} reports is now ${n1(W.weeks / S.tasks.length)}%. A missing report counts as 0.`)}</p></div>
    <div class="card"><h2>${L('Yönetici değerlendirme formu', 'Manager evaluation form')}</h2><p class="mut sm">${L('Her satıra bir madde: Türkçe | English', 'One item per line: Türkçe | English')}</p><label for="x-crit">${L('Ölçütler (1–5 puan)', 'Criteria (1–5)')}</label><textarea id="x-crit" rows="9" required>${esc(pairText(S.criteria))}</textarea><label for="x-per">${L('Değerlendirme dönemleri', 'Evaluation periods')}</label><textarea id="x-per" required>${esc(pairText(S.periods))}</textarea></div>
    <div class="card"><h2>${L('Kapanış anketi soruları', 'Closing survey questions')}</h2><textarea id="x-close" aria-label="${L('Kapanış anketi soruları', 'Closing survey questions')}" rows="6" placeholder="Türkçe | English">${esc(pairText(S.closeQs))}</textarea></div>
    <button class="btn">${L('Ayarları kaydet', 'Save settings')}</button></form>`,
    bind() {
      $('#xf').onsubmit = e => { e.preventDefault(); const v = $('#x-start').value, start = v ? Date.parse(v + 'T00:00:00+03:00') : null;
        if (v && new Date(v + 'T12:00:00Z').getUTCDay() !== 1) return toast(L('Başlangıç tarihi pazartesi olmalı.', 'The start date must be a Monday.'), true);
        if (v && $('#x-end').value && $('#x-end').value <= v) return toast(L('Bitiş tarihi başlangıçtan sonra olmalı.', 'The end date must be after the start.'), true);
        const w = Object.fromEntries(['open', 'weeks', 'close', 'disc'].map(k => [k, +$('#w-' + k).value])), sum = w.open + w.weeks + w.close + w.disc;
        if (Math.abs(sum - 100) > .01) return toast(L(`Not dağılımının toplamı 100 olmalı, şu an ${sum}.`, `The weights must add up to 100; they are ${sum}.`), true);
        run(() => saveSettings({ term: $('#x-term').value.trim(), startAt: start ? db.stamp(start) : null, endAt: $('#x-end').value || null, weights: w, criteria: parsePairs($('#x-crit').value), periods: parsePairs($('#x-per').value), closeQs: parsePairs($('#x-close').value) }), L('Ayarlar kaydedildi.', 'Settings saved.')).then(ok => ok && shell()); };
    } };
}

/* ---------- istatistik ---------- */
const importCard = () => `<div class="card"><h2>${L('Geçmiş yıl kayıtlarını yükle', 'Load past-year records')}</h2><p>${L('Öğrenci, firma ve yönetici listelerini içeren .json dosyasını seçin.', 'Choose the .json file with the student, company and manager lists.')}</p><label class="btn" style="display:inline-block" for="imp">${L('Dosya seç', 'Choose file')}</label><input id="imp" type="file" accept=".json,application/json" hidden></div>`;
function bindImport() {
  $('#imp')?.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    run(async () => { let j; try { j = JSON.parse(await f.text()); } catch { throw L('dosya okunamadı', 'could not read the file'); } if (j.kind !== 'gyp-content') throw L('bu bir kayıt dosyası değil', 'this is not a records file');
      const docs = Object.entries(j.docs).filter(([p]) => /^archive(Staff)?\/\d{4}$/.test(p)), years = docs.filter(([p]) => p.startsWith('archive/')).map(([p]) => p.slice(8)).join(', ');
      if (!confirm(L(`${years} yıllarının kayıtları bu dosyadakilerle değiştirilsin mi?`, `Replace the records for ${years} with those in this file?`))) return false;
      await db.write(docs.map(([p, d]) => ['set', p, d])); toast(L('Kayıtlar yüklendi.', 'Records loaded.')); }).then(ok => ok && render()); });
}
const bars = (rows, max = Math.max(1, ...rows.map(r => r[1]))) => `<div class="bars">${rows.map(([n, v]) => `<div><span>${esc(n)}</span><i style="width:${v / max * 100}%"></i><b>${v}</b></div>`).join('')}</div>`;
const tally = (rows, k) => { const m = {}; rows.forEach(r => { if (r[k]) m[r[k]] = (m[r[k]] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
async function vStats() {
  const seeStaff = isStaff() || me.role === 'admin';
  const [A, B] = await Promise.all([db.list('archive'), seeStaff ? db.list('archiveStaff') : []]); A.sort((a, b) => b.id - a.id);
  const later = Object.fromEntries(B.map(x => [x.id, x.after || {}])), count = y => y.students ?? (y.rows || []).length;
  const known = A.filter(y => count(y) > 0);
  let year = known.find(y => (y.rows || []).some(r => r.f))?.id || known[0]?.id || '';
  const admin = me.role === 'admin' ? `<div class="card"><h2>${L('Dönemi istatistiklere aktar', 'Add the term to statistics')}</h2><p>${L('Şu anki öğrenci, firma, departman, yönetici ve danışman eşleşmelerini seçtiğiniz yıla kaydeder.', 'Saves the current student, company, department, manager and academic assignments under the year you choose.')}</p><form class="row" id="ar"><input id="ay" type="number" min="2017" max="2100" required aria-label="${L('Yıl', 'Year')}" value="${(S.term.match(/20\d\d/) || [new Date().getFullYear()])[0]}" style="width:110px"><button class="btn ghost">${L('Aktar', 'Add')}</button></form></div>` : '';
  const detail = () => { const y = A.find(a => a.id === year); if (!y) return ''; const rows = y.rows || [], has = k => rows.some(r => r[k]), aft = later[year] || {}, showAfter = Object.keys(aft).length > 0;
    return `${y.note ? `<p>${esc(L(y.note, y.noteEn))}</p>` : ''}${has('f') ? `<h3>${L('Firmaya göre öğrenci', 'Students by company')}</h3>${bars(tally(rows, 'f'))}` : (y.firms || []).length ? `<p><b>${L('Partner firmalar: ', 'Partner companies: ')}</b>${esc(y.firms.join(', '))}</p>` : ''}${has('p') ? `<h3>${L('Bölüme göre öğrenci', 'Students by programme')}</h3>${bars(tally(rows, 'p'))}` : ''}${rows.length ? `<h3>${L('Öğrenciler', 'Students')}</h3><div class="tw"><table><thead><tr><th>${L('Ad soyad', 'Name')}</th>${has('p') ? `<th>${L('Bölüm', 'Programme')}</th>` : ''}${has('f') ? `<th>${L('Firma', 'Company')}</th>` : ''}${has('d') ? `<th>${L('Departman', 'Department')}</th>` : ''}${has('m') ? `<th>${role('manager')}</th>` : ''}${has('a') ? `<th>${L('Danışman', 'Supervisor')}</th>` : ''}${showAfter ? `<th>${L('Sonraki işi / kurumu', 'Later job / institution')}</th>` : ''}</tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.n)}</td>${has('p') ? `<td>${esc(r.p)}</td>` : ''}${has('f') ? `<td>${esc(r.f)}</td>` : ''}${has('d') ? `<td>${esc(r.d)}</td>` : ''}${has('m') ? `<td>${esc(r.m || '–')}</td>` : ''}${has('a') ? `<td>${esc(r.a)}</td>` : ''}${showAfter ? `<td>${esc(aft[r.n] || '')}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : ''}`; };
  const isAdm = me.role === 'admin', first = isAdm && !known.length;
  return { html: `<h1>${L('İstatistik', 'Statistics')}</h1>${first ? importCard() : ''}${known.length ? `<div class="card"><h2>${L('Yıllara göre öğrenci sayısı', 'Students by year')}</h2>${bars([...known].reverse().map(y => [y.id, count(y)]))}</div><div class="card"><label for="yr" style="margin-top:0">${L('Yıl', 'Year')}</label><select id="yr" style="max-width:160px">${known.map(y => `<option ${y.id === year ? 'selected' : ''}>${y.id}</option>`).join('')}</select><div id="yd">${detail()}</div></div>` : `<div class="card empty">${L('Henüz geçmiş yıl kaydı yok.', 'No past records yet.')}</div>`}${isAdm && !first ? importCard() : ''}${admin}`,
    bind() { bindImport(); $('#yr')?.addEventListener('change', e => { year = e.target.value; $('#yd').innerHTML = detail(); });
      $('#ar')?.addEventListener('submit', e => { e.preventDefault(); const y = $('#ay').value; if (A.some(a => a.id === y) && !confirm(L(`${y} kaydı zaten var. Üzerine yazılsın mı?`, `${y} already exists. Overwrite it?`))) return;
        run(async () => { const st = (await db.list('students')).filter(s => !s.demo).sort(byName); if (!st.length) throw L('kayıtlı öğrenci yok', 'there are no students'); await db.write([['set', 'archive/' + y, { rows: st.map(s => ({ n: s.name, p: s.program || '', f: s.company || '', d: s.gypDept || '', m: s.managerName || '', a: s.academicName || '' })) }]]); }, L('Aktarıldı.', 'Added.')).then(ok => ok && render()); }); } };
}
