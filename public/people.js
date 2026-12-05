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
  function summary(people, now) {
    const zero = () => ({ c1: 0, c2: 0, lg: 0, ft: 0 });
    const rows = Object.fromEntries(CATEGORIES.map(c => [c, zero()]));
    const total = zero();
    let other = 0;
    for (const p of people) {
      if (p.delisted_at) continue;
      const row = rows[category(p, now)];
      const keys = Object.keys(IN).filter(k => IN[k].includes(p.status));
      if (!row || !keys.length) { other++; continue; }
      for (const k of keys) { row[k]++; total[k]++; }
    }
    return { rows, total, other };
  }
  const api = { CHURCHES, CATEGORIES, STATUSES, age, category, summary };
  if (typeof module !== 'undefined') module.exports = api; else root.People = api;
})(this);
