/* =====================================================
   БОЛЬШОЕ ХРАНИЛИЩЕ (IndexedDB) для команд и матчей.
   При первом запуске копирует данные из маленького
   (localStorage) и проверяет копию. Старую копию не удаляет.
   Остальной код читает и пишет сразу (Store.get / Store.set),
   запись на телефон идёт следом. Не записалось: предупреждаем.
   ===================================================== */

const Store = {
  DB: 'bt_data',
  TABLE: 'kv',
  FLAG: 'bt_store',                  // отметка в localStorage: переезд был
  KEYS: ['bt_teams', 'bt_games'],
  db: null,
  big: false,                        // true: работаем с большим хранилищем
  data: {},
  warned: false,

  open() {
    return new Promise((ok, bad) => {
      const req = indexedDB.open(this.DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(this.TABLE);
      req.onerror = () => bad(req.error);
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = db.onversionchange = () => { db.close(); this.db = null; };
        this.db = db;
        ok();
      };
    });
  },

  read(key) {
    return new Promise((ok, bad) => {
      const req = this.db.transaction(this.TABLE).objectStore(this.TABLE).get(key);
      req.onsuccess = () => ok(req.result === undefined ? null : req.result);
      req.onerror = () => bad(req.error);
    });
  },

  // Записать ключи одной операцией. Значения берутся из памяти в момент записи,
  // поэтому повторная попытка не затрёт новое старым
  async put(keys, extra) {
    if (!this.db) await this.open();
    await new Promise((ok, bad) => {
      const tx = this.db.transaction(this.TABLE, 'readwrite');
      const st = tx.objectStore(this.TABLE);
      keys.forEach(k => { if (this.data[k] === null) st.delete(k); else st.put(this.data[k], k); });
      if (extra) st.put('1', extra);
      tx.oncomplete = () => ok();
      tx.onerror = tx.onabort = () => bad(tx.error);
      if (tx.commit) tx.commit();
    });
  },

  // Вторая попытка: iPhone иногда обрывает связь с хранилищем после сна
  write(keys) {
    return this.put(keys).catch(() => { this.db = null; return this.put(keys); });
  },

  // При запуске. false: данные переехали, но хранилище не открылось
  async load() {
    let moved = false;
    try {
      await this.open();
      moved = (await this.read('moved')) === '1';
      for (const k of this.KEYS) this.data[k] = moved ? await this.read(k) : localStorage.getItem(k);
      if (!moved) {                                  // переезд
        await this.put(this.KEYS);
        for (const k of this.KEYS) {
          if ((await this.read(k)) !== this.data[k]) throw new Error('copy');
        }
        await this.put([], 'moved');                 // отметка только после проверки
      }
      this.big = true;
      try { localStorage.setItem(this.FLAG, 'big'); } catch (e) {}
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      return true;
    } catch (e) {
      if (moved || localStorage.getItem(this.FLAG) === 'big') return false;   // старую копию не подсовываем
      this.KEYS.forEach(k => { this.data[k] = localStorage.getItem(k); });
      return true;
    }
  },

  get(key) { return this.data[key] === undefined ? null : this.data[key]; },

  set(key, value) {
    this.data[key] = value;
    if (!this.big) {
      try { localStorage.setItem(key, value); } catch (e) { this.warn(); }
      return;
    }
    this.write([key]).then(() => { this.warned = false; }, () => this.warn());
  },

  // Для восстановления из файла: заменить всё и дождаться записи
  async replace(values) {
    const old = Object.assign({}, this.data);
    Object.assign(this.data, values);
    try {
      if (this.big) await this.write(this.KEYS);
      else this.KEYS.forEach(k => { if (this.data[k] === null) localStorage.removeItem(k); else localStorage.setItem(k, this.data[k]); });
    } catch (e) {
      this.data = old;
      throw e;
    }
  },

  warn() {
    if (this.warned) return;
    this.warned = true;
    alert(I18N.t('storeFail'));
  }
};
