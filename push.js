/* ZIKEH STORE — إشعارات للزبائن: طلب التفعيل أول ما يفتح الموقع، وحفظ الجهاز بـ Supabase.
   - المتصفحات (خصوصاً سفاري وفايرفوكس) ما بتقبل طلب الإذن إلا بعد كبسة من الزبون، وإذا الزبون رفض
     مرة ما عاد فينا نسألو. لهيك منبيّن بطاقة صغيرة فيها زر «تفعيل»، وبعدها بيطلع طلب المتصفح.
   - «ليس الآن» ← منسألو من جديد بعد 3 أيام.
   - زر ثابت بأي عنصر عليه data-push-slot: الزبون بيشغّل الإشعارات أو بيطفّيها وقت ما بدو.
   - قبل ما تتركّب الإشعارات بـ Supabase (push.sql والدالة push) ما بيبيّن شي.
   - الإرسال من صفحة الإدارة (subs.html)، والاستقبال بـ sw.js. */
(function () {
  const T = window.T || ((s, ...a) => a.reduce((o, v, i) => String(o).split('{' + i + '}').join(v), s));
  const cfg = window.ZIKEH_AUTH || {};
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !/^https?:$/.test(location.protocol)) return;
  if (/(^|[?&])preview\b/.test(location.search)) return;

  const SNOOZE = 'zk_push_later', SYNC = 'zk_push_sync', OFF = 'zk_push_off';
  const DAY = 86400000;
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* ignore */ } };

  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const standalone = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  // الطلبات بالمفتاح العام. إذا الزبون مسجّل دخول منبعت رمزو كمان حتى ينربط الجهاز بحسابو
  async function rpc(name, args) {
    const headers = { apikey: cfg.supabaseAnonKey, 'Content-Type': 'application/json' };
    const A = window.ZikehAuth;
    if (name === 'push_subscribe' && A && A.hasStoredSession()) {
      try {
        const { data } = await (await A.client()).auth.getSession();
        if (data && data.session) headers.Authorization = 'Bearer ' + data.session.access_token;
      } catch (e) { /* منحفظو بلا حساب */ }
    }
    const r = await fetch(cfg.supabaseUrl.replace(/\/$/, '') + '/rest/v1/rpc/' + name,
      { method: 'POST', headers, body: JSON.stringify(args || {}), cache: 'no-store' });
    if (!r.ok) throw new Error(name + ' ' + r.status);
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }

  function keyBytes(s) {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(bin, c => c.charCodeAt(0));
  }
  const sameKey = (buf, bytes) => {
    const a = new Uint8Array(buf || 0);
    return a.length === bytes.length && a.every((x, i) => x === bytes[i]);
  };

  // بيشترك (أو بيستعمل الاشتراك الموجود) وبيحفظو بالقاعدة إذا تغيّر شي
  async function subscribe(publicKey, force) {
    await navigator.serviceWorker.register('sw.js');
    const reg = await navigator.serviceWorker.ready;
    const key = keyBytes(publicKey);
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options && sub.options.applicationServerKey && !sameKey(sub.options.applicationServerKey, key)) {
      await sub.unsubscribe();
      sub = null;
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = sub.toJSON();
    const logged = window.ZikehAuth && window.ZikehAuth.hasStoredSession() ? '1' : '0';
    const mark = [j.endpoint, T.lang || 'ar', logged, Math.floor(Date.now() / (30 * DAY))].join('|');
    if (!force && get(SYNC) === mark) return;
    await rpc('push_subscribe', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_lang: T.lang || 'ar' });
    set(SYNC, mark);
  }

  function card(title, text, yes, onYes) {
    document.querySelectorAll('.push-card').forEach(x => x.remove());
    const el = document.createElement('div');
    el.className = 'push-card';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', title);
    el.innerHTML = '<span class="push-ic" aria-hidden="true">🔔</span><div class="push-tx"><b></b><p></p></div><div class="push-acts"></div>';
    el.querySelector('b').textContent = title;
    const p = el.querySelector('p');
    p.textContent = text;
    const acts = el.querySelector('.push-acts');
    const btn = (label, cls, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = cls; b.textContent = label;
      b.addEventListener('click', fn);
      acts.appendChild(b);
      return b;
    };
    const later = () => { set(SNOOZE, String(Date.now())); el.remove(); };
    if (yes) {
      const y = btn(yes, 'push-yes', async () => {
        y.disabled = true;
        try { await onYes(el, p, acts); }
        catch (e) { p.textContent = T('تعذّر تفعيل الإشعارات. حاول مرة أخرى.'); y.disabled = false; }
      });
    }
    btn(yes ? T('ليس الآن') : T('حسناً'), 'push-no', later);
    document.body.appendChild(el);
    return el;
  }

  // تفعيل من البطاقة أو من الزر الثابت. بيرجّع true إذا الزبون وافق
  async function enable(publicKey) {
    const res = await Notification.requestPermission();
    if (res !== 'granted') return false;
    set(OFF, null);
    await subscribe(publicKey, true);
    paint();
    return true;
  }
  async function disable() {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) await sub.unsubscribe();   // السطر بالقاعدة بينمسح لحالو عند أول إرسال
    set(SYNC, null);
    set(OFF, '1');
    paint();
  }

  function ask(publicKey) {
    card(T('فعّل الإشعارات'), T('لتصلك العروض والقطع الجديدة من ZIKEH STORE فور نزولها.'), T('تفعيل الإشعارات'), async (el, p, acts) => {
      if (await enable(publicKey)) {
        p.textContent = T('تم تفعيل الإشعارات ✓');
        acts.remove();
        setTimeout(() => el.remove(), 2500);
      } else {
        set(SNOOZE, String(Date.now()));
        el.remove();
      }
    });
  }
  // متصفح ما بيدعم الإشعارات: منشرح للزبون شو يعمل
  function hint() {
    if (ios && !standalone) {
      card(T('لتصلك الإشعارات على الآيفون'),
        T('اضغط زر المشاركة في سفاري، ثم «إضافة إلى الشاشة الرئيسية»، وافتح الموقع من الأيقونة الجديدة.'));
    } else {
      card(T('هذا المتصفح لا يدعم الإشعارات'), T('افتح الموقع من متصفح Chrome ثم فعّل الإشعارات.'));
    }
  }

  // ---------- الزر الثابت ----------
  const buttons = [];
  const isOn = () => supported && Notification.permission === 'granted' && !get(OFF) && !!get(SYNC);
  function paint() {
    const on = isOn();
    buttons.forEach(b => {
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.textContent = on ? T('🔔 الإشعارات مفعّلة ✓') : T('🔔 تفعيل الإشعارات');
    });
  }
  function mountButtons(publicKey) {
    document.querySelectorAll('[data-push-slot]').forEach(slot => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'push-btn';
      b.addEventListener('click', async () => {
        if (!supported) return hint();
        if (Notification.permission === 'denied') {
          card(T('الإشعارات محظورة لهذا الموقع'), T('اضغط رمز القفل بجانب عنوان الموقع في المتصفح، ثم «الأذونات»، واسمح بالإشعارات.'));
          return;
        }
        b.disabled = true;
        try {
          if (isOn()) {
            if (confirm(T('هل تريد إيقاف الإشعارات؟'))) await disable();
          } else if (await enable(publicKey)) {
            document.querySelectorAll('.push-card').forEach(x => x.remove());
          }
        } catch (e) {
          card(T('تعذّر تفعيل الإشعارات. حاول مرة أخرى.'), T('تأكد من اتصالك بالإنترنت.'));
        }
        b.disabled = false;
      });
      slot.appendChild(b);
      buttons.push(b);
    });
    paint();
  }

  async function start() {
    const publicKey = await rpc('push_public_key');
    if (!publicKey) return;             // لسا ما تركّبت الإشعارات بـ Supabase
    mountButtons(publicKey);
    const snoozed = Date.now() - Number(get(SNOOZE) || 0) < 3 * DAY;
    if (!supported) {
      // آيفون: الإشعارات بتشتغل بس إذا الموقع مضاف للشاشة الرئيسية
      if (ios && !standalone && !snoozed) hint();
      return;
    }
    if (Notification.permission === 'denied' || get(OFF)) return;
    if (Notification.permission === 'granted') { await subscribe(publicKey); paint(); }
    else if (!snoozed) ask(publicKey);
  }

  const run = () => setTimeout(() => start().catch(() => { /* بلا إنترنت أو لسا ما تركّبت: ما منبيّن شي */ }), 1200);
  if (document.readyState !== 'loading') run();
  else document.addEventListener('DOMContentLoaded', run);
})();
