/* ZIKEH STORE — إعلانات للزبائن: شريط متحرك براس الصفحة.
   بيجيب الإعلانات الشغّالة من Supabase (جدول announcements) بطلب خفيف بالمفتاح العام،
   فبتبيّن حتى للي مش مسجّلين دخول. الشريط بيوقف لما الزبون يحط إصبعو أو الماوس عليه.
   زر × بيسكّر الإعلانات الحالية عند هالزبون، وما بترجع تبيّن إلا إذا انضاف إعلان جديد. */
(function () {
  // الترجمة (i18n.js). بالصفحات يلي ما فيها ترجمة (الإدارة) بيرجع النص متل ما هو
  const T = window.T || ((s, ...a) => a.reduce((o, v, i) => String(o).split('{' + i + '}').join(v), s));
  const cfg = window.ZIKEH_AUTH || {};
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.fetch) return;

  const KEY = 'zk_ann_closed';
  const RANK = { alert: 3, offer: 2, info: 1 };
  function closed() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; }
  }
  function remember(ids) {
    try { localStorage.setItem(KEY, JSON.stringify(closed().concat(ids).slice(-50))); } catch (e) { /* ignore */ }
  }

  function item(a) {
    const tone = RANK[a.tone] ? a.tone : 'info';
    const hasLink = a.link && /^https?:\/\//i.test(a.link);
    const el = document.createElement(hasLink ? 'a' : 'span');
    el.className = 'ann-item-t ann-' + tone;
    if (hasLink) { el.href = a.link; el.target = '_blank'; el.rel = 'noopener'; }
    el.textContent = String(a.body).replace(/\s*\n+\s*/g, ' — ');
    if (hasLink) {
      const b = document.createElement('b');
      b.className = 'ann-btn';
      b.textContent = a.link_label || T('التفاصيل');
      el.appendChild(b);
    }
    return el;
  }

  function show(list) {
    const bar = document.createElement('div');
    const top = list.reduce((m, a) => Math.max(m, RANK[a.tone] || 1), 1);
    bar.className = 'ann-bar ann-bar-' + (top === 3 ? 'alert' : top === 2 ? 'offer' : 'info');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', T('إعلانات'));

    const view = document.createElement('div');
    view.className = 'ann-view';
    const track = document.createElement('div');
    track.className = 'ann-track';
    // نسختين ورا بعض حتى الحركة تضل ماشية بلا ما تنقطع
    for (let copy = 0; copy < 2; copy++) {
      const group = document.createElement('div');
      group.className = 'ann-group';
      if (copy) group.setAttribute('aria-hidden', 'true');
      list.forEach(a => {
        const it = item(a);
        if (copy && it.tagName === 'A') it.tabIndex = -1;
        group.appendChild(it);
      });
      track.appendChild(group);
    }
    view.appendChild(track);
    bar.appendChild(view);

    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'ann-close';
    x.setAttribute('aria-label', T('إغلاق الإعلانات'));
    x.textContent = '×';
    x.addEventListener('click', () => { remember(list.map(a => a.id)); bar.remove(); });
    bar.appendChild(x);

    document.body.insertBefore(bar, document.body.firstChild);
    // السرعة ثابتة مهما كان طول النص (تقريباً 55 بكسل بالثانية)
    const w = track.firstChild.getBoundingClientRect().width || 600;
    track.style.animationDuration = Math.max(12, Math.round(w / 55)) + 's';
  }

  const url = cfg.supabaseUrl.replace(/\/$/, '') +
    '/rest/v1/announcements?select=id,body,tone,link,link_label&order=created_at.desc&limit=5';
  fetch(url, { headers: { apikey: cfg.supabaseAnonKey }, cache: 'no-store' })
    .then(r => (r.ok ? r.json() : []))
    .then(list => {
      const hide = closed();
      list = (Array.isArray(list) ? list : []).filter(a => a && a.body && !hide.includes(a.id));
      if (!list.length) return;
      if (document.body) show(list);
      else document.addEventListener('DOMContentLoaded', () => show(list));
    })
    .catch(() => { /* بلا إنترنت أو الجدول مش موجود: ما منبيّن شي */ });
})();
