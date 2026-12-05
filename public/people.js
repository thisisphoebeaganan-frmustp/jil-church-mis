// People database for JIL Barra and JIL Alubijid.
// Counting rules: Category 1 = WSAM/LGAM + WSAM + LGAM; Category 2 = WSAM/LGAM + WSAM;
// LG members = WSAM/LGAM + LGAM; First timer = status FIRST TIMER. Delisted people are not counted.
(function (root) {
  const CHURCHES = ['Barra', 'Alubijid'];
  const CATEGORIES = ['MEN', 'WOMEN', 'YAN', 'KKB', 'CHILDREN'];
  const STATUSES = ['WSAM/LGAM', 'WSAM', 'LGAM', 'FIRST TIMER', 'ATTENDEE'];
  const IN = { c1: ['WSAM/LGAM', 'WSAM', 'LGAM'], c2: ['WSAM/LGAM', 'WSAM'], lg: ['WSAM/LGAM', 'LGAM'], ft: ['FIRST TIMER'], att: ['ATTENDEE'] };

  function age(birthday, now = new Date()) {
    if (!birthday) return null;
    const [y, m, d] = birthday.split('-').map(Number);
    const had = now.getMonth() + 1 > m || (now.getMonth() + 1 === m && now.getDate() >= d);
    return now.getFullYear() - y - (had ? 0 : 1);
  }
  // From birthday when known; otherwise the recorded category.
  function category(p, now) {
    const a = age(p.birthday, now);
    if (a === null) return p.category || null;
    if (a <= 12) return 'CHILDREN';
    if (a <= 24) return 'KKB';
    if (a <= 34) return 'YAN';
    return p.gender === 'M' ? 'MEN' : p.gender === 'F' ? 'WOMEN' : p.category || null;
  }
  // Sunday worship attendance, counted from the first Sunday of September 2026.
  const FIRST_SUNDAY = '2026-09-06';
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function sundays(now = new Date()) {
    const out = [], last = iso(now);
    for (const d = new Date(2026, 8, 6); iso(d) <= last; d.setDate(d.getDate() + 7)) out.push(iso(d));
    return out;
  }
  const fiscalYear = date => Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) >= 9 ? 0 : 1);
  // 14 Sundays = Member, 4 or more = Attendee, otherwise First Timer. Members already on the list stay members.
  function standing(p, count = 0) {
    if (IN.c1.includes(p.status) || count >= 14) return 'Member';
    return count >= 4 || p.status === 'ATTENDEE' ? 'Attendee' : 'First Timer';
  }

  // Attendance in one month ('2026-09'). A visit counts as a first timer's if the person
  // was still a first timer on that Sunday (their 1st to 3rd visit).
  function monthSummary(people, attendance, month, now) {
    const zero = () => ({ total: 0, first: 0 });
    const rows = Object.fromEntries(CATEGORIES.map(c => [c, zero()]));
    const total = zero(), byId = new Map(people.map(p => [p.id, p])), visits = {}, dates = new Set();
    for (const a of [...attendance].sort((x, y) => x.service_date.localeCompare(y.service_date))) {
      const p = byId.get(a.person_id);
      if (!p) continue;
      const n = visits[p.id] = (visits[p.id] || 0) + 1;
      if (!a.service_date.startsWith(month)) continue;
      dates.add(a.service_date);
      const start = p.status_from_attendance ? { status: 'FIRST TIMER' } : p;
      const first = standing(start, n) === 'First Timer' ? 1 : 0;
      for (const t of [rows[category(p, now)], total]) if (t) { t.total++; t.first += first; }
    }
    return { rows, total, sundays: dates.size };
  }

  // The status to move a person to once their Sundays reach 4 or 14. Nobody is moved down.
  function promotion(p, count) {
    if (IN.c1.includes(p.status)) return null;
    if (count >= 14) return p.lifegroup_name ? 'WSAM/LGAM' : 'WSAM';
    return count >= 4 && p.status === 'FIRST TIMER' ? 'ATTENDEE' : null;
  }

  // Each person's Sundays present in a month, divided by the Sundays in that month so far.
  function personAverages(people, attendance, month, now) {
    const held = sundays(now).filter(d => d.startsWith(month)), present = {};
    for (const a of attendance) if (held.includes(a.service_date)) present[a.person_id] = (present[a.person_id] || 0) + 1;
    const list = people.filter(p => present[p.id]).map(p => ({ person: p, present: present[p.id], average: present[p.id] / held.length }));
    const none = people.filter(p => !p.delisted_at && !present[p.id]).length;
    return { sundays: held.length, list, none };
  }

  function summary(people, now, counts = {}) {
    const zero = () => ({ c1: 0, c2: 0, lg: 0, ft: 0, att: 0 });
    const rows = Object.fromEntries(CATEGORIES.map(c => [c, zero()]));
    const total = zero();
    let other = 0;
    for (const p of people) {
      if (p.delisted_at) continue;
      const row = rows[category(p, now)];
      const n = counts[p.id] || 0;
      // Someone who reaches 14 Sundays counts as a worship service member.
      let status = p.status;
      if (!IN.c1.includes(status) && n >= 14) status = 'WSAM';
      else if (status === 'FIRST TIMER' && n >= 4) status = 'ATTENDEE';
      const keys = Object.keys(IN).filter(k => IN[k].includes(status));
      if (!row || !keys.length) { other++; continue; }
      for (const k of keys) { row[k]++; total[k]++; }
    }
    return { rows, total, other };
  }
  const api = { CHURCHES, CATEGORIES, STATUSES, age, category, summary, FIRST_SUNDAY, sundays, fiscalYear, standing, monthSummary, promotion, personAverages };
  if (typeof module !== 'undefined') module.exports = api; else root.People = api;
})(this);
