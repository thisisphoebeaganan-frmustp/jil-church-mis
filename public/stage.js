// Membership stage rules (M.I.S. Matters). All four are required for Member:
// accepted Christ, 60% attendance within 6 months, 14 weeks within 6 months, water baptized.
// "6 months" = this month plus the 5 before it. The 60% is of the weeks the group
// actually met (at least one person marked present) since the person first attended.
(function (root) {
  const WINDOW_MONTHS = 6, MIN_WEEKS = 14, MIN_RATE = 0.6;
  const monthNo = a => a.y * 12 + a.m;
  const key = a => `${a.y}-${a.m}-${a.w}`;
  const order = a => monthNo(a) * 10 + Number(a.w.slice(1));

  function evaluate(p, now = new Date()) {
    const thisMonth = now.getFullYear() * 12 + now.getMonth();
    const inWindow = a => monthNo(a) > thisMonth - WINDOW_MONTHS && monthNo(a) <= thisMonth;
    const attended = p.attended || [];
    const first = attended.length ? Math.min(...attended.map(order)) : null;
    const mine = new Set(attended.filter(inWindow).map(key));
    const met = new Set([...(p.held || []), ...attended]
      .filter(a => inWindow(a) && first !== null && order(a) >= first).map(key));
    const weeks = mine.size;
    const ratio = met.size ? weeks / met.size : 0;

    const missing = [];
    if (!p.accepted_christ) missing.push('accepted Christ');
    if (weeks < MIN_WEEKS) missing.push('14 weeks in 6 months');
    else if (ratio < MIN_RATE) missing.push('60% attendance');
    if (!p.water_baptized) missing.push('water baptism');

    let status;
    if (first === null) status = 'invite';
    else if (!missing.length) status = 'member';
    else status = Math.floor(first / 10) === thisMonth ? 'firsttimer' : 'attendee';
    return { status, weeks, rate: Math.round(ratio * 100), missing };
  }

  const api = { evaluate, MIN_WEEKS };
  if (typeof module !== 'undefined') module.exports = api; else root.Stage = api;
})(this);
