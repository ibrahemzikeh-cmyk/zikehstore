/* «افحص جهازك»: فحص الموبايل من المتصفح، خطوة خطوة، وبالآخر تقرير.
   كل شي بيضل بموبايل الزبون: الصوت والصورة والنتائج ما بينحفظوا وما بينبعتوا (إلا +1 للعدّاد اليومي).
   النتيجة: ok سليم، bad مشكلة، skip ما انفحص (رفض الإذن أو المتصفح ما بيدعمو) — skip مو عطل. */
(function () {
  const box = document.getElementById('ck');
  const LINK = 'https://zikehstore.pages.dev/check';
  const WA = 'https://wa.me/963935959558?text=';
  // ar: الاسم بالعربي دايماً، لرسالة الواتساب يلي بتوصل للمحل. parts: إلو قطع بالموقع
  const TESTS = [
    { id: 'touch', ar: 'اللمس', name: T('اللمس'), parts: true, run: touch },
    { id: 'screen', ar: 'ألوان الشاشة', name: T('ألوان الشاشة'), parts: true, run: screenColors },
    { id: 'speaker', ar: 'السماعة', name: T('السماعة'), run: speaker },
    { id: 'mic', ar: 'الميكروفون', name: T('الميكروفون'), run: mic },
    { id: 'front', ar: 'الكاميرا الأمامية', name: T('الكاميرا الأمامية'), run: s => camera(s, 'user') },
    { id: 'back', ar: 'الكاميرا الخلفية', name: T('الكاميرا الخلفية'), run: s => camera(s, 'environment') },
    { id: 'motion', ar: 'حساس الحركة', name: T('حساس الحركة'), run: motion },
    { id: 'vibrate', ar: 'الاهتزاز', name: T('الاهتزاز'), run: vibrate },
    { id: 'charge', ar: 'الشحن', name: T('الشحن'), parts: true, run: charge },
    { id: 'buttons', ar: 'الأزرار', name: T('الأزرار'), run: buttons }
  ];
  const results = {};
  // عدّاد اليوم لصاحب المحل: «بدأ» و«خلص» بس، بلا اسم جهاز ولا نتائج. مرة وحدة لكل فحص (إعادة فحص واحد ما بتنعدّ)
  const counted = {};
  function count(step) {
    const c = window.ZIKEH_AUTH || {};
    if (counted[step] || !c.supabaseUrl || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
    counted[step] = true;
    fetch(c.supabaseUrl + '/rest/v1/rpc/log_check', { method: 'POST', keepalive: true, headers: { apikey: c.supabaseAnonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ step }) })
      .catch(() => { /* مش ضروري */ });
  }
  let device = '', cleanups = [], token = 0;

  function el(tag, props, ...kids) {
    const n = Object.assign(document.createElement(tag), props || {});
    n.append(...kids.filter(k => k != null));
    return n;
  }
  const btn = (text, cls, onclick) => el('button', { type: 'button', className: 'btn ' + cls, textContent: text, onclick });
  const later = f => cleanups.push(f);
  function clean() { const c = cleanups; cleanups = []; c.forEach(f => { try { f(); } catch (e) { /* ignore */ } }); }
  function show(...kids) { box.replaceChildren(...kids.filter(k => k)); box.focus({ preventScroll: true }); window.scrollTo(0, 0); }

  // ملء الشاشة طول الاختبار (أندرويد واللابتوب). آيفون ما بيدعمو، فمنكمّل بلاه
  let covering = false, testing = false;
  async function goFull() {
    if (document.fullscreenElement || !document.documentElement.requestFullscreen) return;
    try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await new Promise(r => setTimeout(r, 350)); } catch (e) { /* ignore */ }
  }
  function setTesting(on) {
    testing = on;
    document.body.classList.toggle('ck-on', on);
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => { /* ignore */ });
  }
  // إذن الكاميرا ممكن يطلّع من ملء الشاشة: أول كبسة بعدها بترجّعو (بعد شغل الزر نفسه)
  box.addEventListener('click', () => { if (testing) goFull(); });
  // covering: لوح اللمس أو الألوان مغطّي الشاشة
  async function cover() {
    covering = true;
    try { history.pushState({ ck: 1 }, ''); } catch (e) { /* ignore */ }
    await goFull();
  }
  function uncover() { covering = false; }
  // السحب من طرف الشاشة وقت الفحص = «رجوع» بأندرويد: ما منخليه يطلّع الزبون من الصفحة
  window.addEventListener('popstate', () => { if (covering) history.pushState({ ck: 1 }, ''); });

  function intro() {
    clean();
    setTesting(false);
    const inp = el('input', { type: 'text', value: device, maxLength: 60, autocomplete: 'off', placeholder: T('مثال: Galaxy A12') });
    show(
      el('header', { className: 'auth-panel-head' }, el('h1', { textContent: T('افحص جهازك') }),
        el('p', { textContent: T('عشرة فحوصات سريعة من الموبايل نفسه، ثم تقرير بالنتيجة. مجاناً.') })),
      matchMedia('(pointer: coarse)').matches ? null : el('p', { className: 'auth-note warn', textContent: T('افتح هذه الصفحة من الموبايل الذي تريد فحصه، فالفحص يجري على الجهاز المفتوحة عليه.') }),
      el('ul', { className: 'ck-list' }, ...TESTS.map(t => el('li', { textContent: t.name }))),
      el('label', { className: 'ck-in' }, T('ما اسم جهازك؟ (اختياري)'), inp),
      btn(T('ابدأ الفحص'), 'primary', () => { device = inp.value.trim(); count('started'); step(0); }),
      el('p', { className: 'auth-note', textContent: T('سيطلب المتصفح إذن الكاميرا والميكروفون. الصوت والصورة يبقيان على جهازك، ولا نحفظهما ولا نرسلهما.') }));
  }

  // only: إعادة فحص واحد من التقرير
  function step(i, only) {
    clean();
    if (i >= TESTS.length) return report();
    setTesting(true);
    const t = TESTS[i], my = ++token;
    const body = el('div', { className: 'ck-acts' });
    const finish = (r, note) => {
      if (my !== token) return;
      token++;
      results[t.id] = { r, note: note || '' };
      if (only) { clean(); report(); } else step(i + 1);
    };
    show(
      el('div', { className: 'ck-bar' }, el('i', { style: 'width:' + Math.round(i / TESTS.length * 100) + '%' })),
      el('p', { className: 'ck-step', textContent: T('الفحص {0} من {1}', i + 1, TESTS.length) }),
      el('h2', { textContent: t.name }), body,
      btn(T('تخطَّ هذا الفحص'), 'ghost', () => finish('skip', T('تخطّيته'))));
    t.run({
      finish, body, live: () => my === token,
      say: s => body.append(el('p', { textContent: s })),
      ask(q, yes, no, badNote) {
        body.append(el('p', { textContent: q }), el('div', { className: 'ck-ans' },
          btn(yes, 'yes', () => finish('ok')), btn(no, 'no', () => finish('bad', badNote))));
      }
    });
  }

  // ---------- 1) اللمس ----------
  function touch(s) {
    s.say(T('مرّر إصبعك على الشاشة كلها حتى تصبح خضراء بالكامل، ولا تنسَ الأطراف والزوايا.'));
    s.body.append(btn(T('ابدأ'), 'primary', async () => {
      await cover();
      if (!s.live()) return uncover();
      const c = el('canvas', { className: 'ck-full' });
      const W = innerWidth, H = innerHeight, k = Math.min(devicePixelRatio || 1, 2);
      const cols = Math.max(6, Math.round(W / 46)), rows = Math.max(8, Math.round(H / 46)), cw = W / cols, ch = H / rows;
      const hit = new Uint8Array(cols * rows), last = {};
      let left = hit.length, idle = 0, pop = null;
      c.width = W * k; c.height = H * k;
      const x = c.getContext('2d');
      x.scale(k, k);
      const cell = (i, on) => { x.fillStyle = on ? '#1DA851' : '#0B1F3A'; x.fillRect(i % cols * cw + 1, Math.floor(i / cols) * ch + 1, cw - 2, ch - 2); };
      x.fillStyle = '#22324D'; x.fillRect(0, 0, W, H);
      hit.forEach((_, i) => cell(i, false));
      const end = f => { clearTimeout(idle); uncover(); c.remove(); if (pop) pop.remove(); window.removeEventListener('resize', turned); if (f) f(); };
      const wait = () => { clearTimeout(idle); idle = setTimeout(ask, 5000); };
      // دار الموبايل أو تغيّر مقاس الشاشة: الشبكة ما عادت مطابقة
      const turned = () => { if (Math.abs(innerWidth - W) > 60) end(() => { s.body.replaceChildren(); touch(s); }); };
      function mark(px, py) {
        const cx = Math.floor(px / cw), cy = Math.floor(py / ch), i = cy * cols + cx;
        if (cx < 0 || cy < 0 || cx >= cols || cy >= rows || hit[i]) return;
        hit[i] = 1; left--; cell(i, true);
      }
      function move(e) {
        const p = last[e.pointerId];
        if (!p || pop) return;
        (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(q => {
          // خط بين النقطتين، بس إذا قراب: القفزة الكبيرة يعني اللمس انقطع بالنص
          const d = Math.hypot(q.clientX - p.x, q.clientY - p.y), n = d < 130 ? Math.ceil(d / 12) : 0;
          for (let j = 1; j <= n; j++) mark(p.x + (q.clientX - p.x) * j / n, p.y + (q.clientY - p.y) * j / n);
          mark(q.clientX, q.clientY);
          p.x = q.clientX; p.y = q.clientY;
        });
        wait();
        if (!left) end(() => s.finish('ok'));
      }
      function ask() {
        if (pop) return;
        Object.keys(last).forEach(id => delete last[id]);
        const pct = Math.max(1, Math.round(left / hit.length * 100));
        pop = el('div', { className: 'ck-pop' },
          el('p', { textContent: T('بقي {0}% من الشاشة بلا لمس. هل مررت إصبعك هناك ولم تستجب؟', pct) }),
          btn(T('نعم، لم تستجب'), 'no', () => end(() => s.finish('bad', T('{0}% من الشاشة لا تستجيب', pct)))),
          btn(T('سأكمل اللمس'), 'primary', () => { pop.remove(); pop = null; wait(); }),
          btn(T('تخطَّ هذا الفحص'), 'ghost', () => end(() => s.finish('skip', T('تخطّيته')))));
        document.body.append(pop);
      }
      c.onpointerdown = e => { last[e.pointerId] = { x: e.clientX, y: e.clientY }; try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } move(e); };
      c.onpointermove = move;
      c.onpointerup = c.onpointercancel = e => { delete last[e.pointerId]; };
      c.oncontextmenu = e => e.preventDefault();
      c.addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
      window.addEventListener('resize', turned);
      later(() => end());
      document.body.append(c);
      wait();
    }));
  }

  // ---------- 2) ألوان الشاشة ----------
  function screenColors(s) {
    s.say(T('سنملأ الشاشة بخمسة ألوان. ارفع السطوع، وابحث عن نقاط أو خطوط أو بقع، ثم المس الشاشة للانتقال إلى اللون التالي.'));
    s.body.append(btn(T('ابدأ'), 'primary', async () => {
      await cover();
      if (!s.live()) return uncover();
      const colors = ['#FF0000', '#00FF00', '#0000FF', '#FFFFFF', '#000000'];
      let i = 0;
      const d = el('div', { className: 'ck-full' });
      d.style.background = colors[0];
      d.onclick = () => {
        if (++i < colors.length) { d.style.background = colors[i]; return; }
        d.remove(); uncover();
        s.body.replaceChildren();
        s.ask(T('كيف كانت الألوان؟'), T('صافية تماماً'), T('رأيت عيباً'), T('نقاط أو خطوط أو بقع على الشاشة'));
      };
      later(() => { d.remove(); uncover(); });
      document.body.append(d);
    }));
  }

  // ---------- 3) السماعة ----------
  function speaker(s) {
    s.say(T('ارفع الصوت، وألغِ الوضع الصامت، ثم شغّل النغمة.'));
    let ac = null, asked = false;
    later(() => { if (ac) ac.close(); });
    s.body.append(btn(T('شغّل النغمة'), 'primary', () => {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return s.finish('skip', T('المتصفح لا يدعم هذا الفحص'));
      if (!ac) ac = new AC();
      ac.resume();
      [262, 392, 523, 784, 1047, 1568, 2093].forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + .05 + i * .32;
        o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.6, t + .03); g.gain.linearRampToValueAtTime(0, t + .3);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .31);
      });
      if (!asked) { asked = true; s.ask(T('هل سمعت النغمات بوضوح؟'), T('نعم، بوضوح'), T('لا، أو الصوت مشوّش'), T('لا صوت أو صوت مشوّش')); }
    }));
  }

  // الإذن: الرفض مو عطل. ما في كاميرا/مايك = ممكن عطل، بس ما منجزم
  function mediaFail(s, e) {
    const n = e && e.name;
    s.finish('skip', n === 'NotAllowedError' || n === 'SecurityError' ? T('لم يُعطَ الإذن') : n === 'NotFoundError' || n === 'OverconstrainedError' ? T('لم يجدها المتصفح') : n === 'NotReadableError' ? T('مشغولة أو لا تعمل، أغلق التطبيقات الأخرى وأعد الفحص') : T('المتصفح لا يدعم هذا الفحص'));
  }
  const media = c => navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? navigator.mediaDevices.getUserMedia(c) : Promise.reject(new Error('no'));
  // بينطر الإذن، وإذا الزبون ترك الخطوة قبل ما يوافق منسكّر الكاميرا فوراً
  async function open(s, c) {
    const st = await media(c), stop = () => st.getTracks().forEach(t => t.stop());
    if (!s.live()) { stop(); return null; }
    later(stop);
    return { st, stop };
  }

  // ---------- 4) الميكروفون ----------
  function mic(s) {
    s.say(T('اضغط الزر وتكلّم أربع ثوانٍ، ثم استمع إلى التسجيل.'));
    const go = btn(T('سجّل'), 'primary', async () => {
      go.disabled = true;
      try {
        // الأصوات المعالجة بتخبّي ضعف المايك
        const m = await open(s, { audio: { noiseSuppression: false, autoGainControl: false, echoCancellation: false } });
        if (!m) return;
        const bar = el('i'), chunks = [], an = new (window.AudioContext || window.webkitAudioContext)();
        later(() => { if (an.state !== 'closed') an.close(); });
        s.body.replaceChildren(el('p', { textContent: T('تكلّم الآن…') }), el('div', { className: 'ck-meter' }, bar));
        an.resume();
        const a = an.createAnalyser(), buf = new Uint8Array(a.fftSize);
        an.createMediaStreamSource(m.st).connect(a);
        let peak = 0;
        const iv = setInterval(() => {
          a.getByteTimeDomainData(buf);
          let v = 0;
          for (const b of buf) v = Math.max(v, Math.abs(b - 128) / 128);
          peak = Math.max(peak, v);
          bar.style.width = Math.min(100, v * 160) + '%';
        }, 60);
        later(() => clearInterval(iv));
        const rec = new MediaRecorder(m.st);
        rec.ondataavailable = e => chunks.push(e.data);
        rec.onstop = () => {
          clearInterval(iv); m.stop(); if (an.state !== 'closed') an.close();
          if (!s.live()) return;
          const url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType }));
          later(() => URL.revokeObjectURL(url));
          s.body.replaceChildren(el('audio', { src: url, controls: true }));
          if (peak < .02) s.say(T('لم يلتقط الميكروفون أي صوت تقريباً.'));
          s.ask(T('هل تسمع صوتك بوضوح؟'), T('نعم، بوضوح'), T('لا، أو الصوت ضعيف'), T('لا يسجّل أو صوته ضعيف'));
        };
        rec.start();
        const to = setTimeout(() => rec.stop(), 4000);
        later(() => clearTimeout(to));
      } catch (e) { mediaFail(s, e); }
    });
    s.body.append(go);
  }

  // ---------- 5-6) الكاميرات ----------
  function camera(s, facing) {
    s.say(facing === 'user' ? T('سنفتح الكاميرا الأمامية. انظر إلى الصورة وحرّك الموبايل قليلاً.') : T('سنفتح الكاميرا الخلفية. وجّهها إلى شيء قريب ثم بعيد، وانتبه إلى وضوح الصورة.'));
    const go = btn(T('افتح الكاميرا'), 'primary', async () => {
      go.disabled = true;
      try {
        // في متصفحات ما بتقول جهة الكاميرا: منفتح الأقرب، ومنرفضها بس إذا قالت إنها الجهة التانية
        const m = await open(s, { video: { facingMode: { exact: facing } } })
          .catch(e => { if (e && e.name === 'OverconstrainedError') return open(s, { video: { facingMode: facing } }); throw e; });
        if (!m) return;
        const side = m.st.getVideoTracks()[0].getSettings().facingMode;
        if (side && side !== facing) return s.finish('skip', T('لم يجدها المتصفح'));
        const v = el('video', { autoplay: true, muted: true, playsInline: true, srcObject: m.st });
        v.setAttribute('playsinline', '');
        if (facing === 'user') v.style.transform = 'scaleX(-1)';
        s.body.replaceChildren(v);
        s.ask(T('هل الصورة واضحة وبلا بقع؟'), T('نعم، واضحة'), T('لا، فيها مشكلة'), T('صورة سوداء أو ضبابية أو فيها بقع'));
      } catch (e) { mediaFail(s, e); }
    });
    s.body.append(go);
  }

  // ---------- 7) حساس الحركة ----------
  function motion(s) {
    s.say(T('اضغط الزر، ثم أمِل الموبايل في كل الاتجاهات.'));
    const go = btn(T('ابدأ'), 'primary', async () => {
      go.disabled = true;
      const M = window.DeviceMotionEvent;
      try {
        if (!M) return s.finish('skip', T('المتصفح لا يدعم هذا الفحص'));
        if (M.requestPermission && await M.requestPermission() !== 'granted') return s.finish('skip', T('لم يُعطَ الإذن'));
      } catch (e) { return s.finish('skip', T('لم يُعطَ الإذن')); }
      if (!s.live()) return;
      const bar = el('i');
      s.body.append(el('div', { className: 'ck-meter' }, bar));
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      let any = false;
      const on = e => {
        const g = e.accelerationIncludingGravity;
        if (!g || g.x == null) return;
        any = true;
        [g.x, g.y, g.z].forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); });
        const r = hi.map((h, i) => h - lo[i]);
        bar.style.width = Math.round(r.reduce((a, v) => a + Math.min(1, v / 5), 0) / 3 * 100) + '%';
        if (r.every(v => v >= 5)) s.finish('ok');   // المحاور التلاتة تحركوا
      };
      window.addEventListener('devicemotion', on);
      later(() => window.removeEventListener('devicemotion', on));
      const to = setTimeout(() => {
        if (!s.live()) return;
        if (!any) return s.finish('skip', T('لم تصل أي قراءة من الحساس'));
        s.ask(T('أمِل الموبايل أكثر حتى يمتلئ الشريط. هل يتحرّك الشريط مع الموبايل؟'), T('نعم'), T('لا يتحرّك'), T('لا يستجيب للحركة'));
      }, 10000);
      later(() => clearTimeout(to));
    });
    s.body.append(go);
  }

  // ---------- 8) الاهتزاز ----------
  function vibrate(s) {
    if (!navigator.vibrate) {   // آيفون: المتصفح ما بيقدر يشغّلو
      s.say(T('المتصفح لا يستطيع تشغيل الاهتزاز على هذا الجهاز. جرّبه بنفسك: فعّل الوضع الصامت أو غيّر نغمة الرنين من الإعدادات.'));
    } else {
      s.say(T('اضغط الزر وأنت ممسك بالموبايل. تأكد أن الاهتزاز مفعّل في الإعدادات.'));
      s.body.append(btn(T('شغّل الاهتزاز'), 'primary', () => navigator.vibrate([400, 150, 400])));
    }
    s.ask(T('هل اهتزّ الموبايل؟'), T('نعم'), T('لا'), T('لا يهتزّ'));
  }

  // ---------- 9) الشحن ----------
  function charge(s) {
    s.say(T('وصّل الشاحن بالموبايل. إن كان موصولاً فافصله ثم أعد وصله.'));
    const info = el('p');
    s.body.append(info);
    if (navigator.getBattery) navigator.getBattery().then(b => {
      if (!s.live()) return;
      const upd = () => { info.textContent = T('مستوى البطارية: {0}%', Math.round(b.level * 100)) + ' · ' + (b.charging ? T('يشحن الآن') : T('لا يشحن الآن')); };
      ['chargingchange', 'levelchange'].forEach(n => { b.addEventListener(n, upd); later(() => b.removeEventListener(n, upd)); });
      upd();
    }).catch(() => { /* ignore */ });
    s.ask(T('هل بدأ الشحن وبقي ثابتاً عند تحريك الكبل قليلاً؟'), T('نعم'), T('لا، أو يتقطّع'), T('لا يشحن أو يتقطّع'));
  }

  // ---------- 10) الأزرار ----------
  function buttons(s) {
    s.say(T('جرّب زر رفع الصوت، وزر خفضه، وزر التشغيل.'));
    s.ask(T('هل تستجيب كلها من أول ضغطة؟'), T('نعم'), T('لا'), T('زر لا يستجيب جيداً'));
  }

  // ---------- صورة التقرير (للمشاركة) ----------
  async function reportImage(d) {
    const W = 1080, P = 48, IN = P + 48, ROW = 92, rtl = T.dir === 'rtl';
    const iso = s => '\u2068' + s + '\u2069';   // حتى الاسم الإنكليزي والتاريخ ما ينقلبوا جوّا العربي
    const F = (w, s) => w + ' ' + s + 'px "Readex Pro", "IBM Plex Sans Arabic", sans-serif';
    const foot = T('هذا فحص أولي يعتمد على إجاباتك. لا يكشف صحة البطارية ولا أعطال البورد والآيسيات ولا إن كانت القطع أصلية، ولا يغني عن فحص الفنّي.');
    const all = TESTS.map(t => t.name + results[t.id].note).join('') + foot + device + 'ZIKEH STORE 0123456789';
    const img = new Image();
    img.src = 'icons/icon-192.png';
    await Promise.race([Promise.all([img.decode().catch(() => { /* ignore */ })].concat([500, 600, 700].map(w => document.fonts.load(F(w, 30), all).catch(() => { /* ignore */ })))),
      new Promise(r => setTimeout(r, 4000))]);
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = W;
    const wrap = (s, max) => { const out = []; let l = ''; s.split(' ').forEach(w => { const n = l ? l + ' ' + w : w; if (l && x.measureText(n).width > max) { out.push(l); l = w; } else l = n; }); out.push(l); return out; };
    x.font = F(500, 26);
    const footL = wrap(foot, W - IN * 2), top = 210, rowsY = top + 400, cardH = 400 + TESTS.length * ROW + 40 + footL.length * 42 + 30;
    c.height = top + cardH + 190;
    const g = x.createLinearGradient(0, 0, 0, c.height);
    g.addColorStop(0, '#0A4A9A'); g.addColorStop(.4, '#062A57'); g.addColorStop(1, '#041B3A');
    x.fillStyle = g; x.fillRect(0, 0, W, c.height);
    const text = (s, px, y, font, color, align, max) => { x.direction = rtl ? 'rtl' : 'ltr'; x.font = font; x.fillStyle = color; x.textAlign = align || 'center'; x.fillText(s, px, y, max); };
    const box2 = (px, y, w, h, rad, color) => { x.fillStyle = color; x.beginPath(); if (x.roundRect) x.roundRect(px, y, w, h, rad); else x.rect(px, y, w, h); x.fill(); };
    // الماركة: الحروف لاتينية، فمنرسمها من الشمال لليمين دايماً
    x.direction = 'ltr'; x.font = F(700, 62); x.textAlign = 'left';
    const w1 = x.measureText('ZIKEH ').width, w2 = x.measureText('STORE').width, bx = (W - w1 - w2 - 140) / 2;
    x.fillStyle = '#FF4B5C'; x.fillText('ZIKEH ', bx, 128);
    x.fillStyle = '#fff'; x.fillText('STORE', bx + w1, 128);
    const lx = bx + w1 + w2 + 82;
    x.beginPath(); x.arc(lx, 106, 58, 0, 7); x.fill();
    if (img.naturalWidth) { x.save(); x.beginPath(); x.arc(lx, 106, 52, 0, 7); x.clip(); x.drawImage(img, lx - 52, 54, 104, 104); x.restore(); }
    box2(P, top, W - P * 2, cardH, 40, '#fff');
    text(T('تقرير فحص الجهاز'), W / 2, top + 92, F(700, 54), '#0B1F3A');
    text((device ? iso(device) + ' · ' : '') + iso(d.date), W / 2, top + 150, F(500, 34), '#56627A', 'center', W - IN * 2);
    const sw = (W - IN * 2 - 40) / 3;
    [['ok', d.ok, '#1D7A3E'], ['bad', d.bad, '#B3261E'], ['skip', d.skip, '#0B1F3A']].forEach(([k, a, col], i) => {
      const n = rtl ? 2 - i : i, sx = IN + n * (sw + 20);
      box2(sx, top + 190, sw, 160, 24, '#EEF2F8');
      text(String(a.length), sx + sw / 2, top + 270, F(700, 64), col);
      text(d.label[k], sx + sw / 2, top + 322, F(500, 30), '#0B1F3A', 'center', sw - 20);
    });
    const col = { ok: '#1D7A3E', bad: '#B3261E', skip: '#56627A' }, L = rtl ? W - IN : IN, R = rtl ? IN : W - IN, dir = rtl ? -1 : 1;
    TESTS.forEach((t, i) => {
      const r = results[t.id], y = rowsY + i * ROW, m = y + ROW / 2, ix = L + dir * 24;
      x.fillStyle = col[r.r]; x.beginPath(); x.arc(ix, m, 22, 0, 7); x.fill();
      x.strokeStyle = '#fff'; x.lineWidth = 5; x.lineCap = x.lineJoin = 'round'; x.beginPath();
      if (r.r === 'ok') { x.moveTo(ix - 9, m + 1); x.lineTo(ix - 2, m + 8); x.lineTo(ix + 10, m - 7); }
      else if (r.r === 'bad') { x.moveTo(ix - 8, m - 8); x.lineTo(ix + 8, m + 8); x.moveTo(ix + 8, m - 8); x.lineTo(ix - 8, m + 8); }
      else { x.moveTo(ix - 9, m); x.lineTo(ix + 9, m); }
      x.stroke();
      text(t.name, L + dir * 64, r.note ? m - 4 : m + 11, F(600, 33), '#0B1F3A', 'start', 560);
      if (r.note) text(r.note, L + dir * 64, m + 32, F(500, 25), '#56627A', 'start', 600);
      text(d.label[r.r], R, m + 11, F(600, 32), col[r.r], 'end', 260);
      x.fillStyle = '#D8DFEA'; x.fillRect(IN, y + ROW - 1, W - IN * 2, 2);
    });
    footL.forEach((l, i) => text(l, L, rowsY + TESTS.length * ROW + 58 + i * 42, F(500, 26), '#56627A', 'start'));
    const by = top + cardH + 44;
    box2(W / 2 - 360, by, 720, 92, 46, '#FFC83D');
    x.direction = 'ltr'; x.font = F(700, 40); x.fillStyle = '#041B3A'; x.textAlign = 'center';
    x.fillText(LINK.replace('https://', ''), W / 2, by + 60);
    return new Promise(res => c.toBlob(res, 'image/png'));
  }

  // ---------- التقرير ----------
  function report() {
    clean();
    setTesting(false);
    token++;
    const by = r => TESTS.filter(t => results[t.id] && results[t.id].r === r);
    const bad = by('bad'), ok = by('ok'), skip = by('skip');
    if (skip.length <= TESTS.length / 2) count('done');   // يلي تخطّى أغلب الفحوصات ما فحص جهازو
    const label = { ok: T('سليم'), bad: T('مشكلة'), skip: T('لم يُفحص') }, mark = { ok: '✅ ', bad: '❌ ', skip: '➖ ' };
    const date = new Date().toLocaleDateString('en-GB');
    const lines = () => [T('تقرير فحص الجهاز') + ' · ZIKEH STORE', (device ? device + ' · ' : '') + date, '']
      .concat(TESTS.map(t => mark[results[t.id].r] + t.name + ': ' + label[results[t.id].r] + (results[t.id].note ? ' (' + results[t.id].note + ')' : '')))
      .concat(['', LINK]).join('\n');
    const waText = 'مرحباً، فحصت جهازي من الموقع.\n' + (device ? 'الجهاز: ' + device + '\n' : '') + 'المشاكل: ' + bad.map(t => t.ar).join('، ');

    // الصورة بتنرسم من هلق: المشاركة لازم تصير فوراً مع الكبسة، وإلا المتصفح بيرفضها
    let file = null;
    const shareText = T('تقرير فحص الجهاز') + (device ? ' · ' + device : '') + '\n' + T('افحص جهازك مجاناً') + ': ' + LINK;
    const share = btn(T('شارك التقرير'), '', async () => {
      try {
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], text: shareText });
        if (file) {   // متصفح بلا مشاركة صور: منحفظ الصورة
          const url = URL.createObjectURL(file);
          el('a', { href: url, download: file.name }).click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          share.textContent = T('حُفظت صورة التقرير ✓');
          return;
        }
        if (navigator.share) return await navigator.share({ text: lines() });
        await navigator.clipboard.writeText(lines());
        share.textContent = T('نُسخ التقرير ✓');
      } catch (e) { /* الزبون سكّر نافذة المشاركة */ }
    });
    share.disabled = true;
    reportImage({ bad, ok, skip, label, date }).then(b => { file = b && new File([b], 'zikeh-report.png', { type: 'image/png' }); }).catch(() => { /* منشارك نص */ })
      .then(() => { share.disabled = false; });
    show(
      el('header', { className: 'auth-panel-head' }, el('h1', { textContent: T('تقرير فحص الجهاز') }),
        el('p', {}, device ? el('bdi', { textContent: device }) : null, device ? ' · ' : null, el('span', { className: 'ltr', textContent: date }))),
      el('div', { className: 'ck-sum' }, ...[['ok', ok], ['bad', bad], ['skip', skip]].map(([k, a]) => el('div', { className: k }, el('b', { textContent: a.length }), label[k]))),
      el('p', { className: 'auth-note' + (bad.length ? ' warn' : ''), textContent: bad.length ? T('وجدنا ما يحتاج إلى مراجعة. راسلنا لنساعدك في إيجاد القطعة أو الإصلاح.') : skip.length ? T('لا مشاكل في ما فُحص، لكن بعض الفحوصات لم تكتمل.') : T('كل الفحوصات سليمة.') }),
      el('ul', { className: 'ck-rows' }, ...TESTS.map((t, i) => {
        const r = results[t.id];
        return el('li', { className: r.r }, el('span', {}, t.name, r.note ? el('small', { textContent: r.note }) : null),
          el('b', { textContent: mark[r.r] + label[r.r] }), btn(T('أعد'), 'again', () => step(i, true)));
      })),
      el('div', { className: 'ck-acts' },
        bad.length ? el('a', { className: 'btn wa', href: WA + encodeURIComponent(waText), target: '_blank', rel: 'noopener', textContent: T('أرسل المشاكل لنا عبر واتساب') }) : null,
        bad.some(t => t.parts) ? btn(T('شاهد القطع المناسبة لجهازك'), 'primary', () => {
          try { if (device) sessionStorage.setItem('zk_q', device); } catch (e) { /* ignore */ }
          location.href = './';
        }) : null,
        share, btn(T('اطبع التقرير أو احفظه PDF'), '', () => window.print()),
        btn(T('فحص جهاز آخر'), 'ghost', () => { device = ''; TESTS.forEach(t => delete results[t.id]); delete counted.started; delete counted.done; intro(); })),
      el('p', { className: 'ck-step', textContent: T('هذا فحص أولي يعتمد على إجاباتك. لا يكشف صحة البطارية ولا أعطال البورد والآيسيات ولا إن كانت القطع أصلية، ولا يغني عن فحص الفنّي.') }));
  }

  window.addEventListener('pagehide', clean);
  intro();
})();
