/* =====================================================
   СОХРАНЁННЫЕ МАТЧИ: список на телефоне (ключ bt_games).
   ===================================================== */

const Games = {
  key: 'bt_games',
  list: [],
  nextId: 1,

  load() {
    try {
      const s = localStorage.getItem(this.key);
      if (s) {
        const d = JSON.parse(s);
        this.list = d.list || [];
        this.nextId = d.nextId || 1;
      }
    } catch (e) {}
  },

  persist() {
    try {
      localStorage.setItem(this.key, JSON.stringify({ list: this.list, nextId: this.nextId }));
    } catch (e) {}
  },

  newId() { return this.nextId++; },

  get(id) { return this.list.find(r => r.id === id); },

  // Записать матч (копия, чтобы не зависеть от живой игры)
  put(rec) {
    rec = JSON.parse(JSON.stringify(rec));
    const i = this.list.findIndex(r => r.id === rec.id);
    if (i >= 0) this.list[i] = rec; else this.list.push(rec);
    this.persist();
  },

  // Последний незавершённый матч (с которым работали)
  lastLive() {
    let best = null;
    this.list.forEach(r => {
      if (r.status === 'live' && (!best || r.updated > best.updated)) best = r;
    });
    return best;
  },

  // Матчи команды, новые сверху
  byTeam(teamId, all) {
    const f = all ? null : LeagueFilter.test(teamId);        // выбранная лига (null: все матчи)
    return this.list.filter(r => r.teamId === teamId && (!f || f(r))).sort((a, b) => b.created - a.created);
  },

  remove(id) {
    this.list = this.list.filter(r => r.id !== id);
    this.persist();
  },

  // Счёт матча из журнала
  score(rec) {
    let us = 0, opp = 0;
    rec.events.forEach(e => {
      if (e.type === 'shot' && e.made) {
        if (e.team === 'us') us += e.pts; else opp += e.pts;
      }
    });
    return { us: us, opp: opp };
  },

  // Рекорд команды «победы-поражения» по завершённым матчам (venue: 'home' / 'away', без него все)
  record(teamId, venue, all) {
    let w = 0, l = 0;
    const f = all ? null : LeagueFilter.test(teamId);        // выбранная лига (null: все матчи)
    this.list.forEach(r => {
      if (r.teamId !== teamId || r.status !== 'done') return;
      if (f && !f(r)) return;
      if (venue && r.venue !== venue) return;
      const s = this.score(r);
      if (s.us > s.opp) w++; else if (s.us < s.opp) l++;
    });
    return w + '-' + l;
  },

  // Дата матча на языке приложения
  dateText(rec) {
    return new Date(rec.created).toLocaleDateString(I18N.current, { day: 'numeric', month: 'short', year: 'numeric' });
  }
};