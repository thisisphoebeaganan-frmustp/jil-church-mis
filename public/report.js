// Church status report (JIL Barra monthly sheets + First Quarter). Pure calculations and the
// workbook filler, so the numbers can be tested without the screens.
// Every number comes from one of three places: the church database (membership, attendance),
// the Life Group records (LG attendance) or the "Report inputs" the admin types in.
(function (root) {
  const P = root.People || (typeof require !== 'undefined' ? require('./people.js') : null);
  const CATS = ['MEN', 'WOMEN', 'YAN', 'KKB', 'CHILDREN'];            // Men, Women, Y-AM, KKB/CYN, Children
  const AGES = ['SENIOR', 'ADULT', 'YOUTH', 'CHILDREN'];              // 60+, 35-59, 13-34, 1-12
  const C1 = ['WSAM/LGAM', 'WSAM', 'LGAM'], C2 = ['WSAM/LGAM', 'WSAM'], LGS = ['WSAM/LGAM', 'LGAM'];
  const MONTH_NAMES = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

  // ── Church Development Network ── (value kept on the person, cell = where the count goes)
  const NETWORKS = [
    { name: 'Worship Arts Network (WAN)', code: 'WAN', list: [
      ['WAN: JAM (Jesus Army of Musicians)', 'E116'], ['WAN: VIA (Voice in Adoration)', 'E117'],
      ['WAN: TEAM', 'E118'], ["WAN: Artist's Circle", 'E119']] },
    { name: 'Service Assistance Network (SAN)', code: 'SAN', list: [
      ['SAN: Ushering', 'E121'], ['SAN: SOS (Security of the Saints)', 'E122']] },
    { name: 'Creative Arts Network (CAN)', code: 'CAN', list: [
      ['CAN: Writers for Christ', 'J116'], ['CAN: Design', 'J117'], ['CAN: Program Management', 'J118'],
      ['CAN: Technical SPL', 'J119'], ['CAN: Audio, Video, Photo Documentation', 'J120']] },
    { name: 'Warriors Intercessors Network (WIN)', code: 'WIN', list: [['WIN: Prayerline', 'J123']] },
  ];
  const MINISTRIES = NETWORKS.flatMap(n => n.list.map(([label, cell]) => ({ label, cell, network: n.code })));
  const LEVELS = ['Head', 'Member', 'Aspirant'];

  // ── dates ──
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // Timestamps are stored in UTC; the church is in the Philippines (UTC+8).
  const localDate = ts => new Date(Date.parse(ts) + 8 * 3600e3).toISOString().slice(0, 10);
  const monthEnd = month => { const [y, m] = month.split('-').map(Number); return new Date(y, m, 0); };

  // Age groups used by the "new membership demographics" rows.
  function ageGroup(p, now) {
    const a = P.age(p.birthday, now);
    if (a === null) { const c = P.category(p, now); return c === 'CHILDREN' ? 'CHILDREN' : c === 'KKB' || c === 'YAN' ? 'YOUTH' : c ? 'ADULT' : null; }
    return a >= 60 ? 'SENIOR' : a >= 35 ? 'ADULT' : a >= 13 ? 'YOUTH' : 'CHILDREN';
  }
  // Standing at a past date. Statuses that attendance gave (4 or 14 Sundays) only count from that Sunday.
  function statusAt(p, count) {
    if (!p.status_from_attendance) return p.status;
    if (count >= 14) return C1.includes(p.status) ? p.status : (p.lifegroup_name ? 'WSAM/LGAM' : 'WSAM');
    return count >= 4 ? 'ATTENDEE' : 'FIRST TIMER';
  }

  // Everything the app can work out for one month. Returns {cells, notes, detail}.
  // ctx = { church, people, wsRows:[{person_id,service_date}], lgRows:[{category,church,year,month,week,present}], inputs:{month:{cell:number}} }
  function monthCalc(ctx, month) {
    const { church } = ctx, endD = monthEnd(month), end = iso(endD);
    const mine = ctx.people.filter(p => p.church === church), byId = new Map(mine.map(p => [p.id, p]));
    const dates = {};
    for (const r of ctx.wsRows) if (byId.has(r.person_id)) (dates[r.person_id] ||= []).push(r.service_date);
    for (const k in dates) dates[k].sort();
    const notes = [], cells = {}, detail = {};
    const put = (col, row0, keys, obj) => keys.forEach((k, i) => { cells[col + (row0 + i)] = obj[k] || 0; });

    // Membership at month end
    const c1 = {}, c2 = {}, a1 = {}, a2 = {}, lg = {};
    let noBirthday = 0, uncategorised = 0, delisted = 0;
    for (const p of mine) {
      if (p.delisted_at) { const d = localDate(p.delisted_at); if (d.startsWith(month)) delisted++; if (d <= end) continue; }
      const st = statusAt(p, (dates[p.id] || []).filter(x => x <= end).length);
      if (!C1.includes(st)) continue;
      const cat = P.category(p, endD), ag = ageGroup(p, endD);
      if (!cat) { uncategorised++; continue; }
      if (!p.birthday) noBirthday++;
      c1[cat] = (c1[cat] || 0) + 1; a1[ag] = (a1[ag] || 0) + 1;
      if (C2.includes(st)) { c2[cat] = (c2[cat] || 0) + 1; a2[ag] = (a2[ag] || 0) + 1; }
      if (LGS.includes(st)) lg[cat] = (lg[cat] || 0) + 1;
    }
    put('D', 16, CATS, c1); put('H', 17, AGES, a1); put('D', 24, CATS, c2); put('H', 25, AGES, a2);
    cells.E31 = delisted;
    CATS.forEach((k, i) => { cells[String.fromCharCode(68 + i) + 111] = lg[k] || 0; });
    if (noBirthday) notes.push(`${noBirthday} member(s) have no birthday, so their age group is guessed from their category.`);
    if (uncategorised) notes.push(`${uncategorised} member(s) have no category and were not counted.`);

    // Sunday worship: average present per recorded Sunday. A first timer's very first Sunday is counted
    // under First Timers, not Sunday attendance (the report adds the two together later).
    const days = [...new Set(ctx.wsRows.filter(r => byId.has(r.person_id) && r.service_date.startsWith(month)).map(r => r.service_date))].sort();
    const sum = {}, sumAge = {}, ft = {}, ftAge = {};
    for (const d of days) {
      for (const r of ctx.wsRows) {
        if (r.service_date !== d || !byId.has(r.person_id)) continue;
        const p = byId.get(r.person_id), cat = P.category(p, endD), ag = ageGroup(p, endD);
        if (!cat) continue;
        const isNew = (p.status === 'FIRST TIMER' || p.status_from_attendance) && dates[p.id][0] === d;
        if (isNew) { ft[cat] = (ft[cat] || 0) + 1; ftAge[ag] = (ftAge[ag] || 0) + 1; }
        else { sum[cat] = (sum[cat] || 0) + 1; sumAge[ag] = (sumAge[ag] || 0) + 1; }
      }
    }
    const avg = (o, k) => days.length ? Math.round((o[k] || 0) / days.length) : 0;
    CATS.forEach((k, i) => { cells['D' + (35 + i)] = avg(sum, k); cells['H' + (35 + i)] = ft[k] || 0; });
    AGES.forEach((k, i) => { cells['D' + (42 + i)] = avg(sumAge, k); cells['H' + (42 + i)] = ftAge[k] || 0; });
    cells.I9 = days.length;
    detail.sundays = days; detail.rawSunday = CATS.map(k => days.length ? (sum[k] || 0) / days.length : 0);
    if (!days.length) notes.push('No Sunday attendance has been recorded for this month.');

    // Life Group attendance: average present per recorded week
    const weeks = new Set(), present = {};
    const [yy, mm] = month.split('-').map(Number);
    for (const r of ctx.lgRows || []) {
      if (r.church !== church || r.year !== yy || r.month !== mm - 1) continue;
      if (r.present) { weeks.add(r.week); (present[r.category] ||= {}); present[r.category][r.week] = (present[r.category][r.week] || 0) + 1; }
    }
    CATS.forEach((k, i) => {
      const tot = Object.values(present[k] || {}).reduce((a, b) => a + b, 0);
      cells[String.fromCharCode(68 + i) + 112] = weeks.size ? Math.round(tot / weeks.size) : 0;
    });
    // Church Development Network: Heads + Members (Aspirants are not counted yet)
    for (const m of MINISTRIES) cells[m.cell] = mine.filter(p => !p.delisted_at && p.ministry === m.label && (p.membership_level === 'Head' || p.membership_level === 'Member')).length;
    const noLevel = mine.filter(p => !p.delisted_at && p.ministry && !p.membership_level).length;
    if (noLevel) notes.push(`${noLevel} person(s) are in a ministry but have no Membership Level, so they were not counted.`);

    // Typed-in numbers always win (they are also how an auto number gets corrected)
    const typed = (ctx.inputs && ctx.inputs[month]) || {};
    for (const k in typed) if (!k.startsWith('Q:') && typed[k] !== null && typed[k] !== undefined && typed[k] !== '') cells[k] = Number(typed[k]);
    return { cells, notes, detail };
  }

  // Typed-in fields (cell on the monthly sheet). Everything else on the sheet is worked out by the app.
  const F = (cell, label) => ({ cell, label });
  const CAT_LABELS = ['Men', 'Women', 'Y-AM', 'KKB/CYN', 'Children'];
  const AGE_LABELS = ['Senior (60+)', 'Adult (35–59)', 'Youth (13–34)', 'Children (1–12)'];
  const SECTIONS = [
    { title: 'Reached areas', fields: [F('D9', 'Barangays'), F('D10', 'Cities / Municipalities'), F('D11', 'Schools'), F('D12', 'Companies')] },
    { title: 'Worship services held', note: 'Main services are counted from the Sundays you recorded. Type a number to change it.', fields: [F('I9', 'Main services'), F('I10', 'Extension services'), F('I11', 'Other-day services')] },
    { title: 'First timers: where they came from', fields: [F('L35', 'Christian resident'), F('L36', 'Non-Christian resident'), F('L38', 'Christian non-resident'), F('L39', 'Non-Christian non-resident'), F('L40', 'JIL member from other church')] },
    { title: 'Other-day service attendance', fields: CAT_LABELS.map((l, i) => F('D' + (49 + i), l)) },
    { title: 'Other-day first timers', fields: CAT_LABELS.map((l, i) => F('H' + (49 + i), l)) },
    { title: 'Other-day attendance by age group', optional: true, fields: AGE_LABELS.map((l, i) => F('D' + (56 + i), l)) },
    { title: 'Other-day first timers by age group', optional: true, fields: AGE_LABELS.map((l, i) => F('H' + (56 + i), l)) },
    { title: 'Prayer meeting attendance', fields: CAT_LABELS.map((l, i) => F('D' + (63 + i), l)) },
    { title: 'Prayer meeting by age group', optional: true, fields: AGE_LABELS.map((l, i) => F('H' + (64 + i), l)) },
    { title: 'Evangelism, discipleship, baptism', fields: [F('D72', 'First timers in a Life Group'), F('D73', 'First timers in a crusade'), F('H72', 'Persons discipled'), F('L72', 'Persons baptized')] },
    { title: 'Visitation, follow-ups, counseling', fields: [F('D76', 'Visitations made'), F('D77', 'Persons visited'), F('H76', 'Calls & SMS'), F('H77', 'Letters & emails'), F('L76', 'Persons counseled')] },
    { title: 'Pastors and workers', fields: [F('D81', 'Full-time pastor / coordinator'), F('D82', 'Full-time staff'), F('H81', 'Non-full-time pastor / coordinator'), F('H82', 'Non-full-time staff'), F('D84', 'Volunteers')] },
    { title: 'Finances (₱)', money: true, fields: [F('D87', 'Tithes'), F('D88', 'Offering'), F('D90', 'Disbursements'), F('D91', 'Mission offering'), F('D92', 'Pledges'), F('D93', 'Number of pledgers'), F('D94', 'Actual number of tithers')] },
    { title: 'Pastoral services', fields: [F('J87', 'Child dedication'), F('J88', 'Weddings officiated'), F('J89', 'House dedication'), F('J90', 'Funeral services')] },
    ...[['Pre-Encounter', 98], ['Encounter', 99], ['Post-Encounter', 100], ['SOL 1', 101], ['SOL 2', 102], ['Re-Encounter', 103], ['SOL 3', 104]].map(([t, r]) =>
      ({ title: 'Graduates: ' + t, group: 'Life Development Trainings', fields: CAT_LABELS.map((l, i) => F(String.fromCharCode(68 + i) + r, l)) })),
    { title: 'Number of Life Groups', fields: [...CAT_LABELS.map((l, i) => F(String.fromCharCode(68 + i) + '108', l)), F('I108', 'Hetero')] },
    { title: 'Full-time Life Group leaders', fields: [...CAT_LABELS.map((l, i) => F(String.fromCharCode(68 + i) + '109', l)), F('I109', 'Hetero')] },
    { title: 'Life Group membership: hetero groups', fields: [F('I111', 'Hetero')] },
    { title: 'Life Group attendance: hetero groups', fields: [F('I112', 'Hetero')] },
  ];
  // Cells that sit on the quarter sheet, one column per month (I, J, K)
  const QUARTER_FIELDS = [
    ['Pastors', 95], ['Coordinators', 96], ['Other training 1', 87], ['Other training 2', 88], ['Other training 3', 89],
    ['iCare banner programs', 91], ['Multi-media office', 129], ['Facade dissemination', 131]];
  // Previous fiscal year and targets (CHURCH TARGET sheet)
  const TARGET_FIELDS = [
    ['B12', 'Membership Category 1'], ['B13', 'Membership Category 2'], ['B15', 'Sunday worship services'], ['B16', 'Other-day worship services'],
    ['B17', 'Extension worship services'], ['B18', 'Total worship services'], ['B19', 'Worship attendance'],
    ['B22', 'Life Groups'], ['B23', 'Life Group leaders'], ['B24', 'Life Group membership'], ['B25', 'Life Group attendance'],
    ['B28', 'Pre-Encounter graduates'], ['B29', 'Encounter graduates'], ['B30', 'Post-Encounter graduates'], ['B31', 'SOL 1 graduates'],
    ['B32', 'SOL 2 graduates'], ['B33', 'Re-Encounter graduates'], ['B34', 'SOL 3 graduates'], ['B36', 'Churches'], ['B39', 'Pastors and coordinators'],
    ['B41', 'Cities / towns reached'], ['B42', 'Barangays reached'], ['B44', 'Full-time workers'], ['B45', 'Non-full-time workers'],
    ['B46', 'Volunteers'], ['B47', 'Total workers'], ['B49', 'Tithes and offerings (₱)'], ['B50', 'Mission offerings (₱)'], ['B51', 'Tithers'],
    ['B52', 'Persons evangelized'], ['B53', 'Persons discipled'], ['B54', 'Persons water baptized'],
    ['C37', 'New churches to be planted (target)'], ['D41', 'Increase in cities / towns (target)'], ['D42', 'Increase in barangays (target)']];


  // ── Progress tracker ── CHURCH TARGET sheet formulas (column C = this fiscal year's annual target)
  function targetCalc(T) {
    const B = r => T['B' + r] || 0, n = k => T[k] || 0, C = {};
    C[12] = B(12) * 1.1;
    C[13] = C[12] * 0.8 < B(13) ? B(13) * 1.1 : C[12] * 0.8;
    C[19] = C[13] * 0.8;
    C[20] = (C[13] - B(13)) * 2;
    C[22] = C[12] / 10 < B(22) ? B(22) * 1.1 : C[12] / 10;
    C[23] = C[22];
    C[24] = C[22] * 7 < B(24) ? B(24) * 1.1 : C[22] * 7;
    C[25] = C[24] * 0.8 < B(25) ? B(25) * 1.1 : C[24] * 0.8;
    C[18] = B(18) + n('C37'); C[36] = B(36) + n('C37'); C[39] = C[36];
    C[41] = B(41) + n('D41'); C[42] = B(42) + n('D42');
    C[32] = C[23] - B(23); C[31] = C[32] * 1.1; C[30] = C[31] * 1.1; C[29] = C[30] * 1.1; C[28] = C[29] * 1.1;
    C[33] = C[32] * 0.8; C[34] = C[33] * 0.8;
    C[47] = C[13] * 0.25 < B(47) ? B(47) * 1.1 : C[13] * 0.25;
    C[49] = B(49) * 1.06; C[50] = B(50) * 1.06;
    C[51] = C[13] * 0.6 < B(51) ? B(51) * 1.1 : C[13] * 0.6;
    const d12 = C[12] - B(12);
    C[52] = d12 * 2; C[53] = d12 * 0.5; C[54] = C[53] * 0.5;
    return C;
  }
  const sumCells = (c, cs) => cs.reduce((a, k) => a + (c[k] || 0), 0);
  const rowSum = (c, r, col = ['D', 'E', 'F', 'G', 'H', 'I']) => sumCells(c, col.map(k => k + r));
  const range = (col, r, n = 5) => Array.from({ length: n }, (_, i) => col + (r + i));
  // [group, label, target row, how the year so far is worked out, kind, money]
  // last = latest month (as the quarter sheet does), sum = all months added, avg = average of the months
  const PROGRESS = [
    ['Membership', 'Category 1 members', 12, c => sumCells(c, range('D', 16)), 'last'],
    ['Membership', 'Category 2 members', 13, c => sumCells(c, range('D', 24)), 'last'],
    ['Worship', 'Worship & healing services', 18, c => (c.I9 || 0) + (c.I10 || 0) + (c.I11 || 0), 'last'],
    ['Worship', 'Worship attendance (average)', 19, c => sumCells(c, [...range('D', 35), ...range('D', 49)]), 'avg'],
    ['Worship', 'First timers', 20, c => sumCells(c, [...range('H', 35), ...range('H', 49)]), 'sum'],
    ['Life Groups', 'Life Groups', 22, c => rowSum(c, 108), 'last'],
    ['Life Groups', 'Life Group leaders', 23, c => rowSum(c, 109), 'last'],
    ['Life Groups', 'Life Group membership', 24, c => rowSum(c, 111), 'last'],
    ['Life Groups', 'Life Group attendance (average)', 25, c => rowSum(c, 112), 'avg'],
    ['Trainings', 'Pre-Encounter graduates', 28, c => rowSum(c, 98, ['D', 'E', 'F', 'G', 'H']), 'sum'],
    ['Trainings', 'Encounter graduates', 29, c => rowSum(c, 99, ['D', 'E', 'F', 'G', 'H']), 'sum'],
    ['Trainings', 'Post-Encounter graduates', 30, c => rowSum(c, 100, ['D', 'E', 'F', 'G', 'H']), 'sum'],
    ['Trainings', 'SOL 1 graduates', 31, c => rowSum(c, 101, ['D', 'E', 'F', 'G', 'H']), 'sum'],
    ['Trainings', 'SOL 2 graduates', 32, c => rowSum(c, 102, ['D', 'E', 'F', 'G', 'H']), 'sum'],
    ['Trainings', 'Re-Encounter graduates', 33, c => rowSum(c, 103, ['D', 'E', 'F', 'G', 'H']), 'sum'],
    ['Trainings', 'SOL 3 graduates', 34, c => rowSum(c, 104, ['D', 'E', 'F', 'G', 'H']), 'sum'],
    ['Leadership', 'Pastors and coordinators', 39, c => (c['Q:95'] || 0) + (c['Q:96'] || 0), 'last'],
    ['Leadership', 'Total workers', 47, c => sumCells(c, ['D81', 'D82', 'H81', 'H82', 'D84']), 'last'],
    ['Finances', 'Tithes and offerings (₱)', 49, c => (c.D87 || 0) + (c.D88 || 0), 'sum', true],
    ['Finances', 'Mission offerings (₱)', 50, c => c.D91 || 0, 'sum', true],
    ['Finances', 'Tithers (average)', 51, c => c.D94 || 0, 'avg'],
    ['Evangelism', 'Persons evangelized', 52, c => (c.D72 || 0) + (c.D73 || 0) + sumCells(c, [...range('H', 35), ...range('H', 49)]), 'sum'],
    ['Evangelism', 'Persons discipled', 53, c => c.H72 || 0, 'sum'],
    ['Evangelism', 'Persons water baptized', 54, c => c.L72 || 0, 'sum'],
    ['Reached areas', 'Cities / towns reached', 41, c => c.D10 || 0, 'last'],
    ['Reached areas', 'Barangays reached', 42, c => c.D9 || 0, 'last'],
  ];
  // Months that have any numbers (typed in or from Sunday records); the year so far is worked out from these.
  function progress(ctx, months) {
    const T = (ctx.inputs && ctx.inputs.TARGET) || {}, C = targetCalc(T), used = [], list = [];
    for (const m of months) {
      const mc = monthCalc(ctx, m), typed = (ctx.inputs && ctx.inputs[m]) || {};
      if (Object.keys(typed).length || mc.detail.sundays.length) { const cells = { ...mc.cells }; for (const k in typed) if (k.startsWith('Q:')) cells[k] = typed[k]; used.push({ m, cells }); }
    }
    for (const [group, label, row, fn, kind, money] of PROGRESS) {
      const vals = used.map(u => fn(u.cells));
      const done = !vals.length ? 0 : kind === 'sum' ? vals.reduce((a, b) => a + b, 0) : kind === 'avg' ? vals.reduce((a, b) => a + b, 0) / vals.length : vals[vals.length - 1];
      const last = T['B' + row], target = C[row] || 0;
      list.push({ group, label, row, money: !!money, last: last === undefined ? null : last, target, done,
        pct: target > 0 ? done / target * 100 : null, left: Math.max(target - done, 0) });
    }
    return { rows: list, months: used.map(u => u.m) };
  }

  const FIRST_QUARTER = ['2026-09', '2026-10', '2026-11'];
  const SHEETS = { '2026-09': 'SEPTEMBER ', '2026-10': 'OCTOBER', '2026-11': 'NOVEMBER' };

  // Keys of the flat "by month" table that goes with the report
  const KEYS = [
    ...['MEN', 'WOMEN', 'YAM', 'KKB', 'CHILDREN'].map((k, i) => ['CAT1_' + k, c => c['D' + (16 + i)]]),
    ...['MEN', 'WOMEN', 'YAM', 'KKB', 'CHILDREN'].map((k, i) => ['CAT2_' + k, c => c['D' + (24 + i)]]),
    ...['MEN', 'WOMEN', 'YAM', 'KKB', 'CHILDREN'].map((k, i) => ['SSA_' + k, c => c['D' + (35 + i)]]),
    ...['MEN', 'WOMEN', 'YAM', 'KKB', 'CHILDREN'].map((k, i) => ['SSAFT_' + k, c => c['H' + (35 + i)]]),
    ...['MEN', 'WOMEN', 'YAM', 'KKB', 'CHILDREN'].map((k, i) => ['OSA_' + k, c => c['D' + (49 + i)]]),
    ...['MEN', 'WOMEN', 'YAM', 'KKB', 'CHILDREN'].map((k, i) => ['OSAFT_' + k, c => c['H' + (49 + i)]]),
    ['Fulltime', c => (c.D81 || 0) + (c.D82 || 0)], ['Parttime', c => (c.H81 || 0) + (c.H82 || 0)], ['Volunteers', c => c.D84],
    ['LifeGroups', c => sum5(c, 108)], ['LifeGroupLeaders', c => sum5(c, 109)], ['LifeGroupMembership', c => sum5(c, 111)], ['LifeGroupAttendance', c => sum5(c, 112)],
    ['Tithes', c => c.D87], ['Offering', c => c.D88], ['Expenses', c => c.D90], ['Mission', c => c.D91], ['Pledges', c => c.D92], ['Tithers', c => c.D94],
    ['Evangelized', c => (c.D72 || 0) + (c.D73 || 0) + sum5(c, 35, 'H') + sum5(c, 49, 'H')], ['Discipled', c => c.H72], ['WaterBaptized', c => c.L72],
    ['PreEncounter', c => sum5(c, 98)], ['Encounter', c => sum5(c, 99)], ['PostEncounter', c => sum5(c, 100)], ['SOL1', c => sum5(c, 101)],
    ['SOL2', c => sum5(c, 102)], ['SOL3', c => sum5(c, 104)], ['ReEncounter', c => sum5(c, 103)],
    ['Barangays', c => c.D9], ['Cities', c => c.D10], ['Schools', c => c.D11], ['Companies', c => c.D12], ['Delisted', c => c.E31],
    ['ChristianResident', c => c.L35], ['NonChristianResident', c => c.L36], ['ChristianNonResident', c => c.L38], ['NonChristianNonResident', c => c.L39],
  ];
  function sum5(c, row, col) {
    if (col) return Array.from({ length: 5 }, (_, i) => c[col + (row + i)] || 0).reduce((a, b) => a + b, 0);
    return ['D', 'E', 'F', 'G', 'H', 'I'].reduce((a, k) => a + (c[k + row] || 0), 0);
  }

  // Fill the template. ExcelJS is passed in so this runs in the browser and in tests.
  async function buildQuarter(ExcelJS, templateBuffer, o) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(templateBuffer);
    const setNum = (ws, addr, v) => { if (v !== undefined && v !== null && !Number.isNaN(v)) ws.getCell(addr).value = Number(v); };
    const first = wb.getWorksheet(SHEETS[FIRST_QUARTER[0]]);
    first.getCell('A5').value = 'CHURCH : JIL ' + o.church.toUpperCase();
    first.getCell('G5').value = 'PASTOR / COORDINATOR: ' + (o.pastor || '');
    const hdr = { A5: first.getCell('A5').value, G5: first.getCell('G5').value };
    const q = wb.getWorksheet('CHURCH 1ST QUARTER'), t = wb.getWorksheet('CHURCH TARGET');
    t.getCell('A4').value = 'Church: ' + o.church.toUpperCase();
    FIRST_QUARTER.forEach((m, i) => {
      const ws = wb.getWorksheet(SHEETS[m]);
      ws.getCell('A3').value = ' FOR THE MONTH OF ' + MONTH_NAMES[Number(m.slice(5)) - 1];
      ws.getCell('A5').value = hdr.A5; ws.getCell('G5').value = hdr.G5;
      for (const [cell, v] of Object.entries(o.months[m].cells)) setNum(ws, cell, v);
      for (const [k, v] of Object.entries((o.inputs[m] || {}))) if (k.startsWith('Q:')) setNum(q, 'IJK'[i] + k.slice(2), v);
    });
    for (const [cell, v] of Object.entries(o.targets || {})) setNum(t, cell, v);

    // Extra sheet: the flat table, one column per month
    const ks = wb.addWorksheet('KEY DATA');
    ks.addRow([`JIL ${o.church}, Opol, Misamis Oriental`]).font = { bold: true };
    ks.addRow(['Key', 'September', 'October', 'November']).font = { bold: true };
    for (const [key, fn] of KEYS) ks.addRow([key, ...FIRST_QUARTER.map(m => Number(fn(o.months[m].cells)) || 0)]);
    ks.columns = [{ width: 26 }, { width: 14 }, { width: 14 }, { width: 14 }];

    // Extra sheet: who is in which ministry
    const ro = wb.addWorksheet('MINISTRY ROSTER');
    ro.addRow(['Church Development Network', 'Ministry', 'Membership Level', 'Surname', 'Name']).font = { bold: true };
    for (const r of o.roster || []) ro.addRow(r);
    ro.columns = [{ width: 36 }, { width: 38 }, { width: 18 }, { width: 22 }, { width: 22 }];
    // Drop the old stored results so every program works the formulas out again from the new numbers
    wb.eachSheet(ws => ws.eachRow(row => row.eachCell(cell => {
      const v = cell.value;
      if (v && typeof v === 'object' && (v.formula || v.sharedFormula)) cell.value = v.formula ? { formula: v.formula } : { sharedFormula: v.sharedFormula };
    })));
    wb.calcProperties = { fullCalcOnLoad: true };
    return wb.xlsx.writeBuffer();
  }

  const api = { CATS, AGES, NETWORKS, MINISTRIES, LEVELS, SECTIONS, QUARTER_FIELDS, TARGET_FIELDS, FIRST_QUARTER, SHEETS, KEYS, MONTH_NAMES,
    ageGroup, statusAt, monthCalc, buildQuarter, localDate, sum5, targetCalc, progress, PROGRESS };
  if (typeof module !== 'undefined') module.exports = api; else root.Report = api;
})(typeof self !== 'undefined' ? self : this);
