// People database for JIL Barra and JIL Alubijid.
// Counting rules: Category 1 = WSAM/LGAM + WSAM + LGAM; Category 2 = WSAM/LGAM + WSAM;
// LG members = WSAM/LGAM + LGAM; First timer = status FIRST TIMER. Delisted people are not counted.
(function (root) {
  const CHURCHES = ['Barra', 'Alubijid'];
  const CATEGORIES = ['MEN', 'WOMEN', 'YAN', 'KKB', 'CHILDREN'];
  const STATUSES = ['WSAM/LGAM', 'WSAM', 'LGAM', 'FIRST TIMER', 'ATTENDEE'];
  const IN = { c1: ['WSAM/LGAM', 'WSAM', 'LGAM'], c2: ['WSAM/LGAM', 'WSAM'], lg: ['WSAM/LGAM', 'LGAM'], ft: ['FIRST TIMER'] };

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

  function summary(people, now, counts = {}) {
    const zero = () => ({ c1: 0, c2: 0, lg: 0, ft: 0 });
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
  const api = { CHURCHES, CATEGORIES, STATUSES, age, category, summary, FIRST_SUNDAY, sundays, fiscalYear, standing };
  if (typeof module !== 'undefined') module.exports = api; else root.People = api;
})(this);
