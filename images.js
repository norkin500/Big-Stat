/* =====================================================
   КАРТИНКИ: логотипы команд и фото игроков.
   Хранятся на телефоне в базе браузера (IndexedDB), отдельно
   от команд и матчей: там места много, а в обычной памяти
   (5 МБ) фото не поместились бы.
   Ключи: 'team:<id команды>', 'player:<id команды>:<id игрока>'.
   Картинка при добавлении уменьшается: логотип до 256 px,
   фото до 640 px. С прозрачным фоном остаётся PNG, без него JPEG.
   Показ: Images.apply(кружок, ключ, 'logo' | 'photo') заменяет
   букву картинкой; если картинки нет, остаётся буква.
   Вид только в theme.css (.img, .card__photo, .img-picker).
   ===================================================== */

const Images = {
  DB: 'bt_images',
  STORE: 'img',
  db: null,
  urls: {},               // ключ -> адрес картинки для показа
  types: {},              // ключ -> тип ('image/png' = с прозрачностью)  

  // Открыть базу и поднять все картинки в память
  load() {
    return new Promise(resolve => {
      if (!window.indexedDB) { resolve(); return; }
      let req;
      try { req = indexedDB.open(this.DB, 1); } catch (e) { resolve(); return; }
      req.onupgradeneeded = () => req.result.createObjectStore(this.STORE, { keyPath: 'key' });
      req.onerror = () => resolve();
      req.onsuccess = () => {
        this.db = req.result;
        const all = this.db.transaction(this.STORE).objectStore(this.STORE).getAll();
        all.onsuccess = () => {
          all.result.forEach(r => { this.urls[r.key] = URL.createObjectURL(r.blob); this.types[r.key] = r.blob.type; });
          resolve();
        };
        all.onerror = () => resolve();
      };
    });
  },

  url(key) { return this.urls[key] || null; },

  // Вырезанный игрок (PNG с прозрачным фоном)
  isCutout(key) { return this.types[key] === 'image/png'; },  

  changed() { document.dispatchEvent(new Event('imgchange')); },

  put(key, blob) {
    return new Promise(resolve => {
      if (!this.db) { resolve(false); return; }
      const tx = this.db.transaction(this.STORE, 'readwrite');
      tx.objectStore(this.STORE).put({ key: key, blob: blob });
      tx.oncomplete = () => {
        if (this.urls[key]) URL.revokeObjectURL(this.urls[key]);
        this.urls[key] = URL.createObjectURL(blob);
        this.types[key] = blob.type;        
        this.changed();
        resolve(true);
      };
      tx.onerror = () => resolve(false);
    });
  },

  remove(key) {
    if (this.urls[key]) { URL.revokeObjectURL(this.urls[key]); delete this.urls[key]; }
    if (!this.db) return;
    this.db.transaction(this.STORE, 'readwrite').objectStore(this.STORE).delete(key);
    this.changed();
  },

  // Удалить все картинки, ключ которых начинается с prefix (например 'player:3:')
  removePrefix(prefix) {
    Object.keys(this.urls).filter(k => k.indexOf(prefix) === 0).forEach(k => this.remove(k));
  },

  // ---------- Показ ----------
  // Кружок с буквой -> кружок с картинкой (kind: 'logo' | 'photo')
  apply(el, key, kind) {
    const u = this.urls[key];
    if (!u) return el;
    el.textContent = '';
    el.classList.add('img', 'img--' + kind);
    el.style.backgroundImage = 'url("' + u + '")';
    return el;
  },

  // Маленькое фото в углу карточки игрока (или null)
  badge(key) {
    const u = this.urls[key];
    if (!u) return null;
    const b = document.createElement('span');
    b.className = 'card__photo';
    b.style.backgroundImage = 'url("' + u + '")';
    return b;
  },

  // ---------- Добавление ----------
  // Файл или Blob -> уменьшенный Blob (PNG при прозрачности, иначе JPEG)
  async shrink(blob, maxSide) {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((ok, bad) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = () => bad(new Error('image'));
        i.src = url;
      });
      const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * k));
      const h = Math.max(1, Math.round(img.naturalHeight * k));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const d = ctx.getImageData(0, 0, w, h).data;
      let alpha = false;
      for (let i = 3; i < d.length; i += 4) { if (d[i] < 250) { alpha = true; break; } }
      return await new Promise(ok => c.toBlob(ok, alpha ? 'image/png' : 'image/jpeg', 0.86));
    } finally {
      URL.revokeObjectURL(url);
    }
  },

  // Выбор из галереи iPhone
  pickFile(maxSide, done) {
    const f = document.createElement('input');
    f.type = 'file';
    f.accept = 'image/*';
    f.style.display = 'none';
    document.body.appendChild(f);
    f.addEventListener('change', async () => {
      const file = f.files && f.files[0];
      f.remove();
      if (!file) return;
      try { done(await this.shrink(file, maxSide)); } catch (e) { done(null); }
    });
    f.click();
  },

  // Вставить из буфера (игрок, вырезанный в «Фото»: «Скопировать объект»)
  async fromClipboard(maxSide) {
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        const type = it.types.find(t => t.indexOf('image/') === 0);
        if (type) return await this.shrink(await it.getType(type), maxSide);
      }
    } catch (e) {}
    return null;
  },

  // ---------- Блок для форм ----------
  // g: состояние формы (g.imgBlob: новая картинка, g.imgRemove: убрать).
  // key: ключ уже сохранённой картинки (null у новой команды или игрока)
  picker(g, key, kind, redraw) {
    const maxSide = kind === 'logo' ? 256 : 640;
    const box = mk('div', 'img-picker');
    const pv = mk('div', 'img-picker__preview');
    const src = g.imgBlob ? g.imgUrl : (!g.imgRemove && key ? this.url(key) : null);
    if (src) {
      pv.classList.add('img', 'img--' + kind);
      pv.style.backgroundImage = 'url("' + src + '")';
    } else {
      pv.appendChild(Icon.el('plus'));
    }
    box.appendChild(pv);

    const set = (blob) => {
      if (!blob) { alert(I18N.t('imgFail')); return; }
      g.imgBlob = blob;
      g.imgUrl = URL.createObjectURL(blob);
      g.imgRemove = false;
      redraw();
    };
    const gallery = mk('button', 'btn btn--sm', I18N.t('imgGallery'));
    gallery.addEventListener('click', () => this.pickFile(maxSide, set));
    const paste = mk('button', 'btn btn--sm', I18N.t('imgPaste'));
    paste.addEventListener('click', async () => {
      const blob = await this.fromClipboard(maxSide);
      if (blob) set(blob); else alert(I18N.t('imgPasteFail'));
    });
    box.append(gallery, paste);
    if (src) {
      const rm = mk('button', 'btn btn--sm', I18N.t('imgRemove'));
      rm.addEventListener('click', () => { g.imgBlob = null; g.imgUrl = null; g.imgRemove = true; redraw(); });
      box.appendChild(rm);
    }
    return box;
  },

  // ---------- Соперники: логотип привязан к названию ----------
  // Ключ: 'opp:<название маленькими буквами>'; без названия ключа нет
  oppKey(name) {
    const n = String(name || '').trim().toLowerCase();
    return n ? 'opp:' + n : null;
  },

  // Кружок соперника: картинка или буква. tappable: тап открывает выбор логотипа.
  // display: что показать буквой, если названия нет («Соперник»)
  oppLogo(name, tappable, display) {
    const shown = String(display || name || '').trim();
    const key = this.oppKey(name);
    const el = mk('div', 'team-card__logo', (shown[0] || '?').toUpperCase());
    if (key) this.apply(el, key, 'logo');
    if (tappable && key) {
      el.classList.add('logo--tap');
      el.addEventListener('click', (e) => { e.stopPropagation(); this.openLogo(key, String(name).trim()); });
    }
    return el;
  },

  // Окно «Логотип соперника»: сохраняется сразу
  openLogo(key, title) {
    const done = (blob) => {
      if (!blob) { alert(I18N.t('imgFail')); return; }
      Modal.close();
      this.put(key, blob);
    };
    const box = mk('div', 'img-picker');
    const pv = mk('div', 'img-picker__preview');
    const u = this.url(key);
    if (u) {
      pv.classList.add('img', 'img--logo');
      pv.style.backgroundImage = 'url("' + u + '")';
    } else {
      pv.appendChild(Icon.el('plus'));
    }
    const gallery = mk('button', 'btn btn--sm', I18N.t('imgGallery'));
    gallery.addEventListener('click', () => this.pickFile(256, done));
    const paste = mk('button', 'btn btn--sm', I18N.t('imgPaste'));
    paste.addEventListener('click', async () => {
      const blob = await this.fromClipboard(256);
      if (blob) done(blob); else alert(I18N.t('imgPasteFail'));
    });
    box.append(pv, gallery, paste);
    if (u) {
      const rm = mk('button', 'btn btn--sm', I18N.t('imgRemove'));
      rm.addEventListener('click', () => { Modal.close(); this.remove(key); });
      box.appendChild(rm);
    }
    Modal.open([mk('div', 'modal__title', title), box]);
  },

  // При «Сохранить»: записать выбранное
  commit(key, g) {
    if (g.imgBlob) this.put(key, g.imgBlob);
    else if (g.imgRemove) this.remove(key);
  }
};
