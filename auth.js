/* ZIKEH STORE — الحسابات (Supabase). بيستعمل الإعدادات من auth-config.js.
   - زر الهيدر (#accountBtn): «تسجيل الدخول» أو «حسابي» (بدون ما يحمّل مكتبة Supabase، حتى تضل الصفحة خفيفة).
   - ZikehAuth.client(): بيحمّل مكتبة Supabase مرة وحدة وبيرجع الـ client. */
(function () {
  // الترجمة (i18n.js). بالصفحات يلي ما فيها ترجمة (الإدارة) بيرجع النص متل ما هو
  const T = window.T || ((s, ...a) => a.reduce((o, v, i) => String(o).split('{' + i + '}').join(v), s));
  const cfg = window.ZIKEH_AUTH || {};
  const enabled = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  // مكتبة Supabase الرسمية (نسخة 2 ثابتة)
  const LIB = cfg.libUrl || 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
  const LIB_SRI = 'sha384-GFr3yTh5lJznCbZfpTtXnwboFsxqtTQoeTZCRHhE0579KrRmlCzen5AA8ohaB5ug';

  // الجلسة محفوظة بالمتصفح بمفتاح sb-<مشروع>-auth-token
  function hasStoredSession() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (/^sb-.*-auth-token$/.test(k) && localStorage.getItem(k)) return true;
      }
    } catch (e) { /* ignore */ }
    return false;
  }

  function mountHeaderButton() {
    const btn = document.getElementById('accountBtn');
    if (!btn) return;
    if (!enabled) { btn.hidden = true; return; }
    const inside = hasStoredSession();
    btn.href = inside ? 'account.html' : 'login.html';
    btn.querySelector('span').textContent = inside ? T('حسابي') : T('تسجيل الدخول');
    btn.title = inside ? T('حسابي') : T('تسجيل الدخول');
    btn.hidden = false;
  }

  let clientPromise = null;
  function client() {
    if (!enabled) return Promise.reject(new Error('not-configured'));
    if (clientPromise) return clientPromise;
    clientPromise = new Promise((resolve, reject) => {
      const make = () => resolve(window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' }
      }));
      if (window.supabase && window.supabase.createClient) return make();
      const s = document.createElement('script');
      s.src = LIB;
      if (!cfg.libUrl) { s.integrity = LIB_SRI; s.crossOrigin = 'anonymous'; }   // إذا حدا غيّر المكتبة بالمصدر، المتصفح بيرفضها
      s.onload = make;
      s.onerror = () => { clientPromise = null; reject(new Error('lib-load')); };
      document.head.appendChild(s);
    });
    return clientPromise;
  }

  // رسائل Supabase ← عربي
  function arError(err) {
    const m = String((err && (err.message || err.error_description || err)) || '').toLowerCase();
    if (m.includes('not-configured')) return T('لم تُربط الحسابات بالموقع بعد.');
    if (m.includes('lib-load') || m.includes('failed to fetch') || m.includes('network')) return T('لا يوجد اتصال بالإنترنت، أو لم يستجب الخادم. حاول مرة أخرى.');
    if (m.includes('invalid login')) return T('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
    if (m.includes('email not confirmed')) return T('يجب تأكيد بريدك الإلكتروني أولاً: افتح الرسالة التي وصلتك واضغط على الرابط.');
    if (m.includes('already registered') || m.includes('already been registered')) return T('يوجد حساب بهذا البريد الإلكتروني. سجّل الدخول، أو استخدم «نسيت كلمة المرور».');
    if (m.includes('password should be at least') || m.includes('password is too short')) return T('يجب أن تتكون كلمة المرور من 6 أحرف أو أكثر.');
    // خدمة الإيميل (SMTP) وقفت: غالباً كلمة مرور تطبيق Gmail انلغت لأن كلمة سر الحساب تغيّرت
    if (m.includes('error sending')) return T('تعذّر إرسال الرسالة إلى بريدك الآن بسبب عطل مؤقت لدينا. راسلنا عبر واتساب وسنساعدك.');
    if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) return T('طلبات كثيرة. انتظر قليلاً ثم حاول مرة أخرى.');
    if (m.includes('unable to validate email') || m.includes('invalid email') || m.includes('email address') && m.includes('invalid')) return T('البريد الإلكتروني غير صحيح.');
    if (m.includes('same password') || m.includes('different from the old')) return T('يجب أن تختلف كلمة المرور الجديدة عن القديمة.');
    if (m.includes('مسموح للأدمن') || m.includes('42501') || m.includes('permission denied')) return T('هذه العملية مسموحة للمشرف فقط.');
    if (m.includes('jwt') || m.includes('session')) return T('انتهت الجلسة. سجّل الدخول من جديد.');
    return T('حدث خطأ: ') + String((err && err.message) || err);
  }

  // حالة الاشتراك من تاريخ الانتهاء
  function subStatus(expires) {
    if (!expires) return { key: 'none', label: T('غير مشترك') };
    const end = new Date(expires);
    const days = Math.ceil((end - Date.now()) / 86400000);
    if (end <= new Date()) return { key: 'expired', label: T('منتهي'), end, days };
    return { key: days <= 7 ? 'soon' : 'active', label: T('سارٍ'), end, days };
  }

  // "يوم واحد" / "يومين" / "3 أيام" / "40 يوم"
  function daysText(n) {
    if (n <= 1) return T('يوم واحد');
    if (n === 2) return T('يومان');
    return n + (n <= 10 ? T(' أيام') : T(' يوماً'));
  }

  function fmtDate(d) {
    if (!d) return '';
    const x = new Date(d);
    return x.getFullYear() + '/' + String(x.getMonth() + 1).padStart(2, '0') + '/' + String(x.getDate()).padStart(2, '0');
  }

  function siteUrl(page) {
    const base = cfg.siteUrl || (location.origin + location.pathname.replace(/[^/]*$/, ''));
    return base.replace(/\/?$/, '/') + (page || '');
  }

  // ---------- الاستمرار بجوجل ----------
  // الزر بيبين لحالو أول ما ينفتح Google بـ Supabase (Authentication ← Sign In / Providers)
  const G_NEXT = 'zk_google_next';
  function googlePending() { try { return sessionStorage.getItem(G_NEXT) || ''; } catch (e) { return ''; } }
  function clearGoogle() { try { sessionStorage.removeItem(G_NEXT); } catch (e) { /* ignore */ } }
  function googleReady() {
    if (!enabled) return Promise.resolve(false);
    return fetch(cfg.supabaseUrl + '/auth/v1/settings', { headers: { apikey: cfg.supabaseAnonKey } })
      .then(r => r.json()).then(s => !!(s.external && s.external.google)).catch(() => false);
  }
  async function googleSignIn(next) {
    const sb = await client();
    try { sessionStorage.setItem(G_NEXT, next); } catch (e) { /* ignore */ }
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google',
      options: { redirectTo: siteUrl('login.html'), queryParams: { prompt: 'select_account' } } });
    if (error) { clearGoogle(); throw error; }
  }

  // رابط الإيميل (تأكيد الحساب / كلمة سر جديدة) إذا وصل على صفحة تانية (مثلاً الرئيسية):
  // منوديه عالصفحة الصح ومعو نفس المعلومات يلي بعد الـ #
  function routeAuthLink() {
    const h = location.hash;
    if (!enabled || !/(access_token=|error_description=|error_code=)/.test(h)) return false;
    // Cloudflare بيشيل ‎.html من العنوان (‎/login): منقارن بلاها، وإلا الصفحة بتضل تحوّل لحالها بلا نهاية
    const page = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '');
    // راجع من جوجل: صفحة الدخول بتكمّل لحالها (بترجّعو على الصفحة يلي كان بدو ياها)
    if (page === 'login' && googlePending()) return false;
    const target = /error/.test(h) || /type=recovery/.test(h) ? 'login.html' : 'account.html';
    if (page + '.html' === target) return false;
    location.replace(target + h);
    return true;
  }

  // إحصائيات: زيارة وحدة لكل جلسة، وفتحة كل جهاز مرة وحدة بالجلسة (جدول visits بـ Supabase)
  function track(kind, deviceId, deviceName) {
    if (!enabled || !hasStoredSession()) return;
    const key = 'zk_t_' + kind + '_' + (deviceId || '');
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch (e) { /* ignore */ }
    const row = kind === 'device' ? { kind, device_id: String(deviceId).slice(0, 120), device_name: String(deviceName || '').slice(0, 160) } : { kind };
    // بعد ما تخلص الصفحة تحميل، حتى ما تبطّئها
    setTimeout(() => { client().then(sb => sb.from('visits').insert(row)).catch(() => { /* مش ضروري */ }); }, 1500);
  }
  // بالصفحة الرئيسية بس (يلي فيها بيانات الأجهزة)
  function autoTrack() {
    if (!enabled || !window.PHONE_DATA || !hasStoredSession()) return;
    track('visit');
    const onHash = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const d = id && (window.PHONE_DATA.devices || []).find(x => x.id === id);
      if (d) track('device', d.id, (d.brand && !d.name.startsWith(d.brand) ? d.brand + ' ' : '') + d.name);
    };
    window.addEventListener('hashchange', onHash);
    onHash();
  }

  // ---------- حساب محظور (فتح صفحات فوق الحد الأسبوعي، أو من صفحة الإدارة) ----------
  // القفل الحقيقي بـ Supabase (get_page)؛ هون الشاشة يلي بيشوفها الزبون. العلامة المحفوظة بتبيّنها فوراً بالزيارة الجاية
  const BLK = 'zk_blocked';
  const blockedFlag = () => { try { return localStorage.getItem(BLK); } catch (e) { return null; } };
  function dropBlocked() {
    try { localStorage.removeItem(BLK); } catch (e) { /* ignore */ }
    const el = document.getElementById('zkBlocked');
    if (el) { el.remove(); document.documentElement.classList.remove('zk-blocked'); }
  }
  function showBlocked(no) {
    try {
      localStorage.setItem(BLK, no || blockedFlag() || '-');
      Object.keys(localStorage).filter(k => k.startsWith('zk_pg_')).forEach(k => localStorage.removeItem(k));   // الصفحات المحفوظة
    } catch (e) { /* ignore */ }
    no = no || blockedFlag();
    if (no === '-') no = '';
    let el = document.getElementById('zkBlocked');
    if (!el) {
      el = document.createElement('main');
      el.id = 'zkBlocked';
      el.className = 'blk';
      el.innerHTML = '<section class="blk-card" role="alert"><span class="blk-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg></span>' +
        '<h1></h1><p></p><small class="ltr"></small><a class="blk-wa" target="_blank" rel="noopener"></a><button type="button" class="blk-out"></button></section>';
      el.querySelector('h1').textContent = T('تم حظرك بسبب سرقة المعلومات');
      el.querySelector('p').textContent = T('لإعادة تفعيل حسابك، تواصل معنا عبر واتساب.');
      el.querySelector('a').textContent = T('تواصل عبر واتساب لإعادة التفعيل');
      el.querySelector('button').textContent = T('تسجيل الخروج');
      el.querySelector('button').addEventListener('click', async () => {
        try { const sb = await client(); await sb.auth.signOut(); } catch (e) { /* حتى بلا نت منطلع */ }
        try { Object.keys(localStorage).filter(k => /^sb-.*-auth-token$/.test(k)).forEach(k => localStorage.removeItem(k)); localStorage.removeItem(BLK); } catch (e) { /* ignore */ }
        location.replace('login.html');
      });
      document.body.appendChild(el);
      document.documentElement.classList.add('zk-blocked');
    }
    el.querySelector('small').textContent = no || '';
    // رسالة إلنا: بتضل عربي
    el.querySelector('a').href = 'https://wa.me/' + String(cfg.whatsapp || '').replace(/\D/g, '') + '?text=' +
      encodeURIComponent('مرحباً ZIKEH STORE، تم حظر حسابي وأريد إعادة تفعيله.' + (no ? '\nرقم الزبون: ' + no : ''));
  }
  async function checkBlocked() {
    const page = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '');
    if (!enabled || !/^(index|account)$/.test(page)) return;
    if (!hasStoredSession()) return dropBlocked();
    if (blockedFlag()) showBlocked();
    try {
      const sb = await client();
      const { data: { session } } = await sb.auth.getSession();
      if (!session) return;
      const { data: p } = await sb.from('profiles').select('blocked, customer_no').eq('id', session.user.id).maybeSingle();
      if (!p) return;
      if (p.blocked) showBlocked(p.customer_no);
      else if (blockedFlag()) { dropBlocked(); location.reload(); }   // تفعّل من جديد
    } catch (e) { /* بلا نت: منضل على آخر حالة معروفة */ }
  }

  window.ZikehAuth = { showBlocked, enabled, cfg, client, hasStoredSession, mountHeaderButton, arError, subStatus, fmtDate, daysText, siteUrl, track, googleReady, googleSignIn, googlePending, clearGoogle };
  if (!routeAuthLink()) {
    const start = () => { mountHeaderButton(); checkBlocked(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
    if (document.readyState === 'complete') autoTrack();
    else window.addEventListener('load', autoTrack);
  }
})();
