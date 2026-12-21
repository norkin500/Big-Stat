/* =====================================================
   НАСТРОЙКИ И СОХРАНЕНИЕ ДАННЫХ.
   Экран «Настройки» (шестерёнка на главной): две кнопки.
   «Сохранить данные»: все команды, матчи и картинки одним файлом
   (.json), который отправляется в «Файлы» / iCloud или скачивается.
   «Восстановить данные»: возвращает всё из такого файла и ЗАМЕНЯЕТ
   текущие данные на телефоне (слияния нет: номера команд и матчей у
   каждого телефона свои).
   Восстановление безопасное: файл сначала проверяется, затем
   записываются команды и матчи, затем картинки (одной операцией);
   при любой ошибке старые данные возвращаются на место.
   После успеха страница перезагружается, чтобы всё прочиталось заново.
   ===================================================== */

const Backup = {
  FORMAT: 'basketball-tracker-backup',
  VERSION: 1,

  // ---------- Помощники ----------
  blobToB64(blob) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1] || '');
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    });
  },

  b64ToBlob(b64, type) {
    const bin = atob(b64);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: type || 'application/octet-stream' });
  },

  // Что сейчас на телефоне
  counts() { return { t: Team.list.length, g: Games.list.length }; },

  readImages() {
    return new Promise(res => {
      if (!Images.db) { res([]); return; }
      const r = Images.db.transaction(Images.STORE).objectStore(Images.STORE).getAll();
      r.onsuccess = () => res(r.result);
      r.onerror = () => res([]);
    });
  },

  // Заменить все картинки одной операцией (при ошибке ничего не меняется)
  replaceImages(list) {
    return new Promise((res, rej) => {
      if (!Images.db) { res(); return; }
      const tx = Images.db.transaction(Images.STORE, 'readwrite');
      const st = tx.objectStore(Images.STORE);
      st.clear();
      list.forEach(x => st.put({ key: x.key, blob: x.blob }));
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error || new Error('images'));
      tx.onabort = () => rej(tx.error || new Error('images'));
    });
  },

  // ---------- Экран «Настройки» ----------
  buildSettings() {
    const w = mk('div', 'menu');
    w.appendChild(Home.head(I18N.t('settingsTitle'), () => Home.show('home'), null));
    const box = mk('div', 'set');
    const save = mk('button', 'btn btn--big', I18N.t('dataSave'));
    save.addEventListener('click', () => this.openSave());
    const restore = mk('button', 'btn btn--big', I18N.t('dataRestore'));
    restore.addEventListener('click', () => this.pickFile());
    const c = this.counts();
    box.append(save, mk('p', 'set__hint', I18N.t('dataSaveHint')),
      restore, mk('p', 'set__hint', I18N.t('dataRestoreHint')),
      mk('p', 'set__now', I18N.t('dataNow', { t: c.t, g: c.g })));
    w.appendChild(box);
    return w;
  },

  // ---------- Сохранить ----------
  // Всё в одну строку JSON (картинки внутри, в base64)
  async collect() {
    const images = [];
    for (const rec of await this.readImages()) {
      images.push({ key: rec.key, type: rec.blob.type, data: await this.blobToB64(rec.blob) });
    }
    return JSON.stringify({
      format: this.FORMAT,
      version: this.VERSION,
      exportedAt: new Date().toISOString(),
      teams: { list: Team.list, nextTeamId: Team.nextTeamId },
      games: { list: Games.list, nextId: Games.nextId },
      images: images
    });
  },

  async openSave() {
    Modal.open([mk('div', 'modal__title', I18N.t('dataSave')), mk('p', 'hint', I18N.t('dataPreparing'))], 'modal--sheet');
    let text;
    try { text = await this.collect(); }
    catch (e) { Modal.close(); alert(I18N.t('dataFail')); return; }
    const name = 'basketball-tracker_' + League.today() + '.json';
    const mb = (text.length / 1048576).toLocaleString(I18N.current, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const list = mk('div', 'lang-list');
    const row = mk('div', 'exp-row');
    row.appendChild(mk('div', 'exp-row__name', '.json  ·  ' + mb + ' MB'));
    [['exportSend', 'share'], ['exportSave', 'save']].forEach(([key, mode]) => {
      const b = mk('button', 'btn', I18N.t(key));
      b.addEventListener('click', () => { Modal.close(); Exporter.deliver(name, 'application/json', text, mode); });
      row.appendChild(b);
    });
    list.appendChild(row);
    Modal.open([mk('div', 'modal__title', I18N.t('dataSave')), list], 'modal--sheet');
  },

  // ---------- Восстановить ----------
  pickFile() {
    const f = document.createElement('input');
    f.type = 'file';
    f.accept = '.json,application/json';
    f.style.display = 'none';
    document.body.appendChild(f);
    f.addEventListener('change', async () => {
      const file = f.files && f.files[0];
      f.remove();
      if (!file) return;
      let data = null;
      try { data = JSON.parse(await file.text()); } catch (e) {}
      this.confirm(data);
    });
    f.click();
  },

  // Файл нашего приложения? Возвращает ключ сообщения об ошибке или null
  check(d) {
    if (!d || d.format !== this.FORMAT) return 'dataBadFile';
    if (typeof d.version !== 'number' || d.version > this.VERSION) return 'dataNewer';
    const ok = d.teams && Array.isArray(d.teams.list) && d.games && Array.isArray(d.games.list) &&
      (d.images === undefined || Array.isArray(d.images)) &&
      d.teams.list.every(t => t && typeof t.id === 'number' && Array.isArray(t.players)) &&
      d.games.list.every(g => g && typeof g.id === 'number' && Array.isArray(g.events) && g.snapshot && Array.isArray(g.snapshot.players)) &&
      (d.images || []).every(im => im && typeof im.key === 'string' && typeof im.data === 'string');
    return ok ? null : 'dataBadFile';
  },

  confirm(d) {
    const err = this.check(d);
    if (err) { alert(I18N.t(err)); return; }
    const c = this.counts();
    const box = [
      mk('div', 'modal__title', I18N.t('dataReplaceTitle')),
      mk('p', 'hint', I18N.t('dataFileInfo', { t: d.teams.list.length, g: d.games.list.length })),
      mk('p', 'hint', I18N.t('dataNow', { t: c.t, g: c.g })),
      mk('p', 'hint', I18N.t('dataReplaceText'))
    ];
    const keep = mk('button', 'btn', I18N.t('dataSaveCurrent'));
    keep.addEventListener('click', () => { Modal.close(); this.openSave(); });
    const go = mk('button', 'btn btn--primary', I18N.t('dataReplace'));
    go.addEventListener('click', () => { Modal.close(); this.apply(d); });
    const no = mk('button', 'btn', I18N.t('cancel'));
    no.addEventListener('click', () => Modal.close());
    Modal.open(box.concat([keep, go, no]));
  },

  // Заменить данные (при ошибке всё возвращается как было)
  async apply(d) {
    const oldTeams = localStorage.getItem(Team.key);
    const oldGames = localStorage.getItem(Games.key);
    const rollback = () => {
      try {
        if (oldTeams === null) localStorage.removeItem(Team.key); else localStorage.setItem(Team.key, oldTeams);
        if (oldGames === null) localStorage.removeItem(Games.key); else localStorage.setItem(Games.key, oldGames);
      } catch (e) {}
    };
    try {
      const blobs = (d.images || []).map(im => ({ key: im.key, blob: this.b64ToBlob(im.data, im.type) }));
      localStorage.setItem(Team.key, JSON.stringify(d.teams));
      localStorage.setItem(Games.key, JSON.stringify(d.games));
      await this.replaceImages(blobs);
    } catch (e) {
      rollback();
      alert(I18N.t('dataFail'));
      return;
    }
    alert(I18N.t('dataDone'));
    location.reload();
  }
};
