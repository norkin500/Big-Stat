/* =====================================================
   ЛИГИ И ДАТА МАТЧА: общие помощники.
   Лига матча хранится в самом матче (rec.league, обычный текст).
   Лиги различаем без учёта регистра и пробелов по краям
   («Ю16» и «ю16» это одна лига); показывается написание из
   последнего матча. Список лиг команды собирается из её матчей
   и лиги команды по умолчанию (поле «Лига» в настройках команды).
   ===================================================== */

const League = {
  key(name) { return String(name || '').trim().toLowerCase(); },

  // Лиги команды: [{ key, name }]. extra: названия, добавленные вручную в «Новой игре»
  list(teamId, extra) {
    const out = [];
    const seen = new Set();
    const add = n => {
      const k = this.key(n);
      if (!k || seen.has(k)) return;
      seen.add(k);
      out.push({ key: k, name: String(n).trim() });
    };
    Games.list.filter(r => r.teamId === teamId).sort((a, b) => b.created - a.created).forEach(r => add(r.league));
    const team = Team.list.find(x => x.id === teamId);
    if (team) add(team.league);
    (extra || []).forEach(add);
    return out;
  },

  // Лига для новой игры: как в последнем матче команды, иначе лига команды по умолчанию
  defaultFor(teamId) {
    const last = Games.list.filter(r => r.teamId === teamId).sort((a, b) => b.created - a.created)[0];
    if (last && this.key(last.league)) return String(last.league).trim();
    const team = Team.list.find(x => x.id === teamId);
    return team ? (team.league || '').trim() : '';
  },

  // ---------- Дата ----------
  dateStr(d) {
    const p = n => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  },

  today() { return this.dateStr(new Date()); },

  // Дата из поля («2026-11-05») -> время создания матча.
  // Сегодня: сейчас. Другой день: полдень этого дня (порядок матчей считается по этому времени)
  createdFrom(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str || '');
    if (!m || str === this.today()) return Date.now();
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0).getTime();
  }
};
