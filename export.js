/* =====================================================
   ЭКСПОРТ МАТЧА (из сводки): CSV (таблица), JSON (полный журнал).
   У каждого формата две кнопки: «Отправить» (системное окно
   «Поделиться», на iPhone нужен https; без него файл скачивается)
   и «Скачать» (всегда обычное скачивание файла).
   CSV читается как отчёт: шапка (команды, дата, дома/в гостях, лига),
   счёт по периодам, ниже таблица игроков. Заголовки столбцов
   всегда английские. Таблицу игроков считает Stats; матч должен быть
   открыт в Game (сводка делает это сама).
   ===================================================== */

const Exporter = {
  SEP: ';',    // для Excel и Numbers в Европе

  // Дата матча: 2026-11-05
  dateText(rec) {
    const d = new Date(rec.created);
    const p = n => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  },

  // Имя файла: Olimpija_vs_Zadar_2026-11-05
  baseName(rec) {
    const clean = s => String(s).trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
    const us = clean(Matchup.ourName(rec)) || 'team';
    const opp = clean(Home.oppOf(rec)) || 'opponent';
    return us + '_vs_' + opp + '_' + this.dateText(rec);
  },

  cell(v) {
    const s = String(v === null || v === undefined ? '' : v);
    return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  },

  // Q1..Q4, OT, OT2
  periodName(p) {
    const reg = Game.config.regularPeriods;
    return p <= reg ? 'Q' + p : 'OT' + (p - reg > 1 ? p - reg : '');
  },

  // ---------- CSV ----------
  csv(rec) {
    if (Game.id !== rec.id) Game.load(rec, true);
    const rows = Stats.compute();
    const starters = new Set(rec.startLineup || []);
    const us = Matchup.ourName(rec);
    const opp = Home.oppOf(rec);
    const lines = [];

    // Шапка
    lines.push(['Team', 'Opponent', 'Date', 'Venue', 'League']);
    lines.push([us, opp, this.dateText(rec), rec.venue === 'away' ? 'Away' : 'Home', (rec.league || '').trim()]);
    lines.push([]);

    // Счёт по периодам
    const periods = Matchup.periodList(rec);
    lines.push([''].concat(periods.map(p => this.periodName(p)), ['TOTAL']));
    [['us', us], ['opp', opp]].forEach(([team, name]) => {
      const pts = periods.map(p => Matchup.calc(rec.events.filter(e => e.period === p), team).pts);
      lines.push([name].concat(pts, [pts.reduce((a, b) => a + b, 0)]));
    });
    lines.push([]);

    // Игроки
    lines.push(['Num', 'Player', 'Starter', 'MIN', 'PTS', 'FTM', 'FTA', 'FT%', '2PM', '2PA', '2P%', '3PM', '3PA', '3P%',
      'DREB', 'OREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', 'PM', 'EFF']);
    const tot = { pts: 0, m1: 0, a1: 0, m2: 0, a2: 0, m3: 0, a3: 0, dreb: 0, oreb: 0, ast: 0, stl: 0, blk: 0, to: 0, foul: 0 };
    const pct = (m, a) => (a ? Stats.fmtPct(m, a) : '');
    const line = (num, name, starter, min, r, pm) => [num, name, starter, min,
      r.pts, r.m1, r.a1, pct(r.m1, r.a1), r.m2, r.a2, pct(r.m2, r.a2), r.m3, r.a3, pct(r.m3, r.a3),
      r.dreb, r.oreb, Stats.reb(r),
      r.ast, r.stl, r.blk, r.to, r.foul, pm, Stats.eff(r)];

    rows.forEach(r => {
      Object.keys(tot).forEach(k => { tot[k] += r[k]; });
      const p = Team.player(r.id);
      const name = p ? ((p.first || '') + ' ' + (p.last || '')).trim() : '?';
      lines.push(line(p ? p.num : '', name, starters.has(r.id) ? 1 : 0, Stats.fmtMin(r.min), r, r.pm));
    });
    lines.push(line('', 'TOTAL', '', '', tot, ''));

    return '\uFEFF' + lines.map(l => l.map(v => this.cell(v)).join(this.SEP)).join('\r\n') + '\r\n';
  },

  // ---------- JSON ----------
  json(rec) {
    return JSON.stringify({
      format: 'basketball-tracker-game',
      version: 1,
      exportedAt: new Date().toISOString(),
      game: rec
    }, null, 2);
  },

  // ---------- Отдать файл ----------
  // mode: 'share' (окно «Поделиться», если нет: скачать) или 'save' (скачать)
  async deliver(name, mime, content, mode) {
    const blob = new Blob([content], { type: mime });
    if (mode === 'share') {
      const file = new File([blob], name, { type: mime });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: name });
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') return;    // человек закрыл окно: ничего не делаем
        }
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  },

  // Шторка: у каждого формата кнопки «Отправить» и «Скачать»
  open(rec) {
    const base = this.baseName(rec);
    const list = mk('div', 'lang-list');
    const add = (nameKey, ext, mime, make) => {
      const row = mk('div', 'exp-row');
      row.appendChild(mk('div', 'exp-row__name', I18N.t(nameKey)));
      [['exportSend', 'share'], ['exportSave', 'save']].forEach(([key, mode]) => {
        const b = mk('button', 'btn', I18N.t(key));
        b.addEventListener('click', () => { Modal.close(); this.deliver(base + ext, mime, make(), mode); });
        row.appendChild(b);
      });
      list.appendChild(row);
    };
    add('exportPdf', '.pdf', 'application/pdf', () => Pdf.build(rec));
    add('exportCsv', '.csv', 'text/csv', () => this.csv(rec));
    add('exportJson', '.json', 'application/json', () => this.json(rec));
    Modal.open([mk('div', 'modal__title', I18N.t('exportTitle')), list], 'modal--sheet');
  }
};
