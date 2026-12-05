// Life group status, using the same formula as the church lists:
// 14 weeks attended = Member, 4 or more = Attendee, otherwise First Timer.
// Weeks are counted from September 2026. Members on the church list stay members.
(function (root) {
  const START = 2026 * 12 + 8; // September 2026 (months are 0-based)

  function evaluate({ attended = [], alreadyMember = false }) {
    const weeks = new Set(attended.filter(a => a.y * 12 + a.m >= START).map(a => `${a.y}-${a.m}-${a.w}`)).size;
    const status = alreadyMember || weeks >= 14 ? 'member' : weeks >= 4 ? 'attendee' : 'firsttimer';
    return { status, weeks, alreadyMember };
  }

  const api = { evaluate };
  if (typeof module !== 'undefined') module.exports = api; else root.Stage = api;
})(this);
