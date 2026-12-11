/* ZIKEH STORE — إعلانات للزبائن.
   بيجيب الإعلانات الشغّالة من Supabase (جدول announcements) بطلب خفيف بالمفتاح العام،
   فبتبيّن حتى للي مش مسجّلين دخول. الإعلانات بتنحط بالعنصر #announce بالصفحة.
   الزبون بيقدر يسكّر إعلان، وما بيرجع يبيّن عندو (محفوظ بالمتصفح). */
(function () {
  const cfg = window.ZIKEH_AUTH || {};
  const box = document.getElementById('announce');
  if (!box || !cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.fetch) return;

  const KEY = 'zk_ann_closed';
  function closed() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; }
  }
  function close(id) {
    try { localStorage.setItem(KEY, JSON.stringify(closed().concat(id).slice(-50))); } catch (e) { /* ignore */ }
  }

  const url = cfg.supabaseUrl.replace(/\/$/, '') +
    '/rest/v1/announcements?select=id,body,tone,link,link_label&order=created_at.desc&limit=5';
  fetch(url, { headers: { apikey: cfg.supabaseAnonKey }, cache: 'no-store' })
    .then(r => (r.ok ? r.json() : []))
    .then(list => {
      const hide = closed();
      (Array.isArray(list) ? list : []).filter(a => a && a.body && !hide.includes(a.id)).forEach(a => {
        const el = document.createElement('div');
        el.className = 'ann ann-' + (['info', 'offer', 'alert'].includes(a.tone) ? a.tone : 'info');
        el.setAttribute('role', 'status');
        const txt = document.createElement('p');
        txt.textContent = a.body;
        el.appendChild(txt);
        if (a.link && /^https?:\/\//i.test(a.link)) {
          const go = document.createElement('a');
          go.className = 'ann-link';
          go.href = a.link;
          go.target = '_blank';
          go.rel = 'noopener';
          go.textContent = a.link_label || 'التفاصيل';
          el.appendChild(go);
        }
        const x = document.createElement('button');
        x.type = 'button';
        x.className = 'ann-x';
        x.setAttribute('aria-label', 'إغلاق الإعلان');
        x.textContent = '×';
        x.addEventListener('click', () => {
          close(a.id);
          el.remove();
          if (!box.children.length) box.hidden = true;
        });
        el.appendChild(x);
        box.appendChild(el);
      });
      box.hidden = !box.children.length;
    })
    .catch(() => { /* بلا إنترنت أو الجدول لسا مش معمول: ما منبيّن شي */ });
})();
