/* =====================================================
   ОТЧЁТ КОМАНДЫ (PDF, два листа A4).
   Лист 1: средние за игру, расширенная статистика, как набраны
   очки, карты (зоны и хит мэп). Лист 2: таблицы игроков.
   Действует выбранный фильтр лиг. Оформление как у других PDF
   (pdf.js, profilepdf.js), цифры считаются теми же функциями,
   что и на экране.
   ===================================================== */

const TeamPdf = {
  button(teamId) {
    const b = Icon.btn('btn btn--fixed', 'share');
    b.addEventListener('click', () => this.open(teamId));
    return b;
  },

  async open(teamId) {
    const logo = await ProfilePdf.loadImage(Images.url('team:' + teamId));
    const bytes = this.build(teamId, logo);
    const team = Team.list.find(t => t.id === teamId);
    const base = ProfilePdf.clean(team.name) + '_' + ProfilePdf.clean(LeagueFilter.name(teamId) || I18N.t('season'));
    const row = mk('div', 'exp-row');
    row.appendChild(mk('div', 'exp-row__name', I18N.t('exportPdf')));
    [['exportSend', 'share'], ['exportSave', 'save']].forEach(([key, mode]) => {
      const b = mk('button', 'btn', I18N.t(key));
      b.addEventListener('click', () => { Modal.close(); Exporter.deliver(base + '.pdf', 'application/pdf', bytes, mode); });
      row.appendChild(b);
    });
    const list = mk('div', 'lang-list');
    list.appendChild(row);
    Modal.open([mk('div', 'modal__title', I18N.t('exportTitle')), list], 'modal--sheet');
  },

  page() {
    const c = document.createElement('canvas');
    c.width = Math.round(Pdf.W * Pdf.SCALE);
    c.height = Math.round(Pdf.H * Pdf.SCALE);
    const ctx = c.getContext('2d');
    ctx.scale(Pdf.SCALE, Pdf.SCALE);
    const T = ProfilePdf.theme();
    ctx.fillStyle = T.bg;
    ctx.fillRect(0, 0, Pdf.W, Pdf.H);
    return { c: c, ctx: ctx, T: T };
  },

  header(ctx, T, teamId, games, logo) {
    if (logo) ProfilePdf.fit(ctx, logo, Pdf.W - Pdf.M - 44, Pdf.M, 44, 44, 'contain');
    const team = Team.list.find(t => t.id === teamId);
    Pdf.txt(ctx, T, team.name, Pdf.M, Pdf.M + 18, { size: T.fTitle, bold: true });
    const sub = [LeagueFilter.name(teamId) || I18N.t('season'), I18N.t('gamesCount', { n: games.length }),
      I18N.t('teamRecord') + ' ' + Games.record(teamId), I18N.t('venueHome') + ' ' + Games.record(teamId, 'home'),
      I18N.t('venueAway') + ' ' + Games.record(teamId, 'away')].join('  ·  ');
    Pdf.txt(ctx, T, sub, Pdf.M, Pdf.M + 34, { size: T.fSub, color: T.dim });
    return Pdf.M + 46;
  },

  // Простая таблица: первый столбец с названием, остальные по центру
  table(ctx, T, x, y, w, nameW, head, rows) {
    const cw = (w - nameW) / (head.length - 1);
    const put = (cells, yy, o) => cells.forEach((s, i) => {
      if (i === 0) Pdf.txt(ctx, T, s, x, yy, Object.assign({ maxW: nameW - 4 }, o));
      else Pdf.txt(ctx, T, s, x + nameW + cw * (i - 0.5), yy, Object.assign({ align: 'center' }, o));
    });
    put(head, y + 9, { size: T.fHead, color: T.dim });
    Pdf.hline(ctx, T, x, x + w, y + T.row, T.dim);
    rows.forEach((r, n) => {
      const top = y + T.row * (n + 1);
      put(r.cells, top + 9.5, { bold: r.bold });
      Pdf.hline(ctx, T, x, x + w, top + T.row);
    });
    return y + T.row * (rows.length + 1) + 8;
  },

  first(teamId, games, logo) {
    const p = this.page(), ctx = p.ctx, T = p.T, n = games.length;
    let y = this.header(ctx, T, teamId, games, logo);
    const events = [].concat(...games.map(r => r.events));
    const us = Matchup.calc(events, 'us'), opp = Matchup.calc(events, 'opp');
    const f = v => Matchup.fmt(v, n);
    const tile = (key, value, alt) => ({ label: I18N.t(key), value: value, alt: alt || '', color: '' });
    const shot = (key, m, a) => tile(key, f(m) + '-' + f(a), Stats.fmtPct(m, a));

    y = ProfilePdf.head(ctx, T, y, I18N.t('pfLast'));
    y = ProfilePdf.tiles(ctx, T, y, games.slice(0, 5).map(r => {      // новые слева
      const s = Games.score(r);
      return { label: Profile.shortDate(r) + '  ·  ' + Profile.oppTitle(r), value: s.us + ':' + s.opp, alt: '',
        color: s.us > s.opp ? T.us : (s.us < s.opp ? T.opp : '') };
    }));

    y = ProfilePdf.head(ctx, T, y, I18N.t('seasonAvg'));
    y = ProfilePdf.tiles(ctx, T, y, [
      tile('teamPts', f(us.pts)), tile('teamPtsOpp', f(opp.pts)),
      shot('tFg', us.m2 + us.m3, us.a2 + us.a3), shot('t2p', us.m2, us.a2), shot('tTp', us.m3, us.a3),
      shot('tFt', us.m1, us.a1), tile('tReb', f(us.oreb + us.dreb)), tile('tOreb', f(us.oreb)),
      tile('tDreb', f(us.dreb)), tile('tAst', f(us.ast)), tile('tStl', f(us.stl)), tile('tBlk', f(us.blk)),
      tile('tTo', f(us.to)), tile('tFoul', f(us.foul))
    ]);

    // Две таблицы рядом: расширенная статистика и источники очков
    y = ProfilePdf.head(ctx, T, y, I18N.t('advTitle'));
    const half = (Pdf.W - 2 * Pdf.M - 20) / 2;
    const names = [Matchup.ourName(games[0]), I18N.t('advOpps')];
    const d = Advanced.calc(games);
    const adv = Advanced.ROWS.map(r => ({ cells: [I18N.t(r.key), Advanced.fmt(d.us[r.k], r.kind, n), Advanced.fmt(d.opp[r.k], r.kind, n)] }));
    const sc = games.map(r => Scoring.calc(r));
    const avg = (team, k) => (sc.reduce((s, x) => s + x[team][k], 0) / n).toLocaleString(I18N.current, { maximumFractionDigits: 1 });
    const pts = [['scTo', 'to'], ['scSecond', 'second'], ['scFast', 'fast'], ['scPaint', 'paint'], ['scBench', 'bench']]
      .map(([key, k]) => ({ cells: [I18N.t(key), avg('us', k), k === 'bench' ? '-' : avg('opp', k)] }));
    const y1 = this.table(ctx, T, Pdf.M, y, half, half - 120, [''].concat(names), adv);
    this.table(ctx, T, Pdf.M + half + 20, y, half, half - 120, [''].concat(names), pts);

    // Два корта: точность по зонам и хит мэп наших бросков
    y = ProfilePdf.head(ctx, T, y1, I18N.t('mapTitle'));
    const all = Zones.allShots(teamId);
    const ours = all.filter(e => e.team === 'us');
    const w = Math.min(half, (Pdf.H - Pdf.M - y - 32) * Court.VW / Court.VH);
    const k = w / Court.VW, cy = y + 14, note = cy + w * Court.VH / Court.VW + 12;
    [I18N.t('mapZones'), I18N.t('mapHeat')].forEach((title, i) => {
      const x = Pdf.M + i * (half + 20) + (half - w) / 2;
      Pdf.txt(ctx, T, title, x, y + 9, { bold: true, maxW: w });
      if (i === 0) Pdf.court(ctx, T, x, cy, w, ours, all);
      else {
        ctx.drawImage(Zones.heatCanvas(ours), x + Court.M * k, cy + Court.M * k, Court.W * k, Court.H * k);
        Pdf.court(ctx, T, x, cy, w, []);
      }
    });
    Pdf.txt(ctx, T, I18N.t('zoneHint'), Pdf.M + half / 2, note, { size: 7, color: T.dim, align: 'center', maxW: half });
    const mid = Pdf.M + half * 1.5 + 20;
    Pdf.txt(ctx, T, I18N.t('heatLow'), mid - 40, note, { size: 7, color: T.dim, align: 'right' });
    const grad = ctx.createLinearGradient(mid - 36, 0, mid + 36, 0);
    for (let n = 0; n <= 6; n++) grad.addColorStop(n / 6, Pdf.v('--heat-' + n, '#888'));
    ctx.fillStyle = grad;
    ctx.fillRect(mid - 36, note - 6, 72, 7);
    Pdf.txt(ctx, T, I18N.t('heatHigh'), mid + 40, note, { size: 7, color: T.dim });
    return p.c;
  },

  second(teamId, games, logo) {
    const p = this.page(), ctx = p.ctx, T = p.T;
    let y = this.header(ctx, T, teamId, games, logo);
    const data = Season.collect(teamId);
    const rows = data.rows.filter(r => r.gp > 0);
    const name = r => '#' + r.info.num + ' ' + Team.shortName(r.info);
    const w = Pdf.W - 2 * Pdf.M;
    const loc = x => Season.loc(x, 1);

    y = ProfilePdf.head(ctx, T, y, I18N.t('seasonAvg'));
    const head = ['', I18N.t('seasonGp'), I18N.t('stMin'), I18N.t('stPts'), '1pt', '%', '2pt', '%', '3pt', '%',
      I18N.t('stReb'), I18N.t('stAst'), I18N.t('stStl'), I18N.t('stBlk'), I18N.t('stTo'), I18N.t('stFoul'),
      I18N.t('stPm'), I18N.t('stEff')];
    const cells = r => {
      const a = k => loc(r[k] / r.gp);
      return [String(r.gp), Stats.fmtMin(r.min / r.gp), a('pts'),
        a('m1') + '-' + a('a1'), Stats.fmtPct(r.m1, r.a1), a('m2') + '-' + a('a2'), Stats.fmtPct(r.m2, r.a2),
        a('m3') + '-' + a('a3'), Stats.fmtPct(r.m3, r.a3), loc((r.dreb + r.oreb) / r.gp),
        a('ast'), a('stl'), a('blk'), a('to'), a('foul'), (r.pm > 0 ? '+' : '') + a('pm'), loc(Stats.eff(r) / r.gp)];
    };
    const small = Object.assign({}, T, { fTable: 6.5, fHead: 6.5 });
    y = this.table(ctx, small, Pdf.M, y, w, 80, head, rows.map(r => ({ cells: [name(r)].concat(cells(r)) })));

    y = ProfilePdf.head(ctx, T, y, I18N.t('advTitle'));
    const advHead = ['', 'TS%', 'eFG%', 'USG%', 'AST%', 'AST/TO', 'TOV%', 'OREB%', 'DREB%', 'TRB%', I18N.t('pfDiff')];
    const adv = rows.map(r => {
      const d = PlayerAdv.collect(teamId, r.id);
      const m = PlayerAdv.metrics(d, r.id);
      const ok = d.onMs >= PlayerAdv.MIN_MS;
      const v = (x, kind) => (ok ? Advanced.fmt(x, kind, 1) : '-');
      const on = ok && d.offMs >= PlayerAdv.MIN_MS ? PlayerAdv.net(d.on) : null;
      const off = ok && d.offMs >= PlayerAdv.MIN_MS ? PlayerAdv.net(d.off) : null;
      const diff = on === null || off === null ? '-' : (on - off > 0 ? '+' : '') + loc(on - off);
      return { cells: [name(r), v(m.ts, 'pct'), v(m.efg, 'pct'), v(m.usg, 'pct'), v(m.ast, 'pct'), v(m.astTo, 'ratio'),
        v(m.tov, 'pct'), v(m.oreb, 'pct'), v(m.dreb, 'pct'), v(m.trb, 'pct'), diff] };
    });
    this.table(ctx, T, Pdf.M, y, w, 80, advHead, adv);
    return p.c;
  },

  // Холсты двух листов (отдельно от упаковки: так удобнее проверять)
  render(teamId, logo) {
    const games = Games.byTeam(teamId).filter(r => r.status === 'done');
    return [this.first(teamId, games, logo), this.second(teamId, games, logo)];
  },

  build(teamId, logo) {
    const q = Pdf.theme().quality;
    return this.pack(this.render(teamId, logo).map(c => ({
      jpeg: Uint8Array.from(atob(c.toDataURL('image/jpeg', q).split(',')[1]), ch => ch.charCodeAt(0)),
      w: c.width, h: c.height
    })));
  },

  // PDF из нескольких страниц-картинок
  pack(pages) {
    const enc = new TextEncoder(), parts = [], off = [];
    let len = 0;
    const put = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); len += b.length; };
    const obj = (n, body) => { off[n] = len; put(n + ' 0 obj\n' + body + '\nendobj\n'); };
    put('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + pages.map((p, i) => (3 + i * 3) + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>');
    pages.forEach((p, i) => {
      const n = 3 + i * 3;
      obj(n, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + Pdf.W + ' ' + Pdf.H +
        '] /Resources << /XObject << /Im0 ' + (n + 2) + ' 0 R >> >> /Contents ' + (n + 1) + ' 0 R >>');
      const content = 'q ' + Pdf.W + ' 0 0 ' + Pdf.H + ' 0 0 cm /Im0 Do Q';
      obj(n + 1, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
      off[n + 2] = len;
      put((n + 2) + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jpeg.length + ' >>\nstream\n');
      put(p.jpeg);
      put('\nendstream\nendobj\n');
    });
    const count = 3 + pages.length * 3, xref = len;
    let x = 'xref\n0 ' + count + '\n0000000000 65535 f \n';
    for (let i = 1; i < count; i++) x += String(off[i]).padStart(10, '0') + ' 00000 n \n';
    put(x + 'trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    const out = new Uint8Array(len);
    let pos = 0;
    parts.forEach(b => { out.set(b, pos); pos += b.length; });
    return out;
  }
};
