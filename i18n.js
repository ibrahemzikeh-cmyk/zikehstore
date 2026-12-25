/* ZIKEH STORE — لغات الموقع (عربي، English، Türkçe، Kurdî).
   - اللغة محفوظة بالمتصفح (zk_lang). العربي هو الأصل وما بيحتاج ملف.
   - الترجمات بملفات lang/<لغة>.js (بتنعمل من i18n/strings.json بـ tools/i18n.py)، والملف بينحمّل هون قبل باقي الصفحة.
   - T('نص عربي') بيرجّع الترجمة (أو النص نفسه إذا ما في ترجمة). T('... {0} ...', x) للجمل يلي فيها قيم.
   - نصوص الصفحة الثابتة بتترجم لحالها (نص، placeholder، title، aria-label، alt)،
     والعناصر يلي فيها data-i18n-html بتترجم كلها كقطعة وحدة (لأنها جملة فيها <b> أو روابط).
   - تبديل اللغة بيعيد تحميل الصفحة. */
(function () {
  const LANGS = {
    ar: { name: 'العربية', dir: 'rtl' },
    en: { name: 'English', dir: 'ltr' },
    tr: { name: 'Türkçe', dir: 'ltr' },
    ku: { name: 'Kurdî', dir: 'ltr' }
  };
  let lang = 'ar';
  try { lang = localStorage.getItem('zk_lang') || 'ar'; } catch (e) { /* ignore */ }
  try { const q = new URLSearchParams(location.search).get('lang'); if (q && LANGS[q]) { lang = q; localStorage.setItem('zk_lang', q); }} catch (e) { /* ignore */ }   // رابط ?lang= بيضل محفوظ
  if (!LANGS[lang]) lang = 'ar';

  const html = document.documentElement;
  html.lang = lang;
  html.dir = LANGS[lang].dir;
  html.classList.add('lang-' + lang);

  const dict = {};
  const rules = [];                     // [RegExp, بديل] للنصوص يلي فيها قيم من البيانات (مصدر: ...)
  const norm = s => String(s).replace(/\s+/g, ' ').trim();
  const AR = /[ء-ي]/;

  window.ZK_I18N_ADD = function (obj, rx) {
    Object.keys(obj || {}).forEach(k => { dict[norm(k)] = obj[k]; });
    (rx || []).forEach(r => { try { rules.push([new RegExp(r[0]), r[1]]); } catch (e) { /* ignore */ } });
  };

  if (lang !== 'ar') {
    const me = document.currentScript;
    const v = me && /[?&]v=([^&]+)/.exec(me.src);
    document.write('<script src="lang/' + lang + '.js' + (v ? '?v=' + v[1] : '') + '"><\/script>');
  }

  // ترجمة نص كامل (مع الحفاظ عالفراغات يلي قبلو وبعدو)
  function tr(s) {
    if (lang === 'ar' || s == null) return s;
    const str = String(s);
    if (!AR.test(str)) return str.replace(/،/g, ',');
    const key = norm(str);
    let out = dict[key];
    if (out == null) {
      for (const [re, rep] of rules) {
        if (re.test(key)) { out = key.replace(re, rep); break; }
      }
    }
    if (out == null) return str;
    const lead = /^\s*/.exec(str)[0], tail = /\s*$/.exec(str)[0];
    return lead + out + tail;
  }

  function T(s) {
    let out = tr(s);
    for (let i = 1; i < arguments.length; i++) out = String(out).split('{' + (i - 1) + '}').join(arguments[i]);
    return out;
  }
  T.lang = lang;
  T.langs = LANGS;
  T.dir = LANGS[lang].dir;

  // العدد مع الكلمة: عربي بالتمييز الصحيح، والباقي بصيغة المفرد والجمع
  const WORDS = {
    'جهاز': { en: ['device', 'devices'], tr: ['cihaz', 'cihaz'], ku: ['cîhaz', 'cîhaz'] },
    'شريحة': { en: ['chip', 'chips'], tr: ['çip', 'çip'], ku: ['çîp', 'çîp'] }
  };
  T.count = function (n, w) {
    if (lang === 'ar') {
      const f = { 'جهاز': ['جهاز', 'جهازان', 'أجهزة', 'جهازاً'], 'شريحة': ['شريحة', 'شريحتان', 'شرائح', 'شريحة'] }[w];
      const k = n % 100;
      return n === 1 ? f[0] + ' ' + (w === 'جهاز' ? 'واحد' : 'واحدة') : n === 2 ? f[1] : n + ' ' + ((k >= 3 && k <= 10) ? f[2] : f[3]);
    }
    const f = (WORDS[w] || {})[lang] || [w, w];
    return n + ' ' + (n === 1 ? f[0] : f[1]);
  };

  T.setLang = function (l) {
    if (!LANGS[l]) return;
    try { localStorage.setItem('zk_lang', l); } catch (e) { /* ignore */ }
    const u = new URL(location.href);
    u.searchParams.delete('lang');
    // location.replace لحالها ما بتعيد التحميل إذا الرابط فيه # (صفحة جهاز)، فمنعيد التحميل صراحة
    try { history.replaceState(history.state, '', u.toString()); } catch (e) { /* ignore */ }
    location.reload();
  };

  // زر اختيار اللغة: بينحط بأي عنصر عليه data-lang-slot
  function mountPicker(slot) {
    if (slot.querySelector('select')) return;
    const sel = document.createElement('select');
    sel.className = 'lang-pick';
    sel.setAttribute('aria-label', 'Language / اللغة');
    sel.setAttribute('data-no-i18n', '');
    Object.keys(LANGS).forEach(k => {
      const o = document.createElement('option');
      o.value = k; o.textContent = LANGS[k].name;
      if (k === lang) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', () => T.setLang(sel.value));
    slot.appendChild(sel);
  }

  // ---------- ترجمة نصوص الصفحة ----------
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, INPUT: 1, SELECT: 1 };

  function skip(el) { return !el || SKIP[el.nodeName] || (el.closest && el.closest('[data-no-i18n]')); }

  function translateTree(root) {
    if (lang === 'ar' || !root) return;
    if (root.nodeType === 3) { textNode(root); return; }
    if (root.nodeType !== 1 || skip(root)) return;
    if (root.hasAttribute('data-i18n-html')) htmlBlock(root);
    root.querySelectorAll('[data-i18n-html]').forEach(htmlBlock);
    attrs(root);
    root.querySelectorAll('*').forEach(attrs);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const list = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) list.push(n);
    list.forEach(textNode);
  }
  function textNode(n) {
    const v = n.nodeValue;
    if (!v || !/[؀-ۿ]/.test(v) || skip(n.parentElement)) return;
    const out = tr(v);
    if (out !== v) n.nodeValue = out;
  }
  function attrs(el) {   // خانات الكتابة منترجم الـ placeholder تبعها بس، مش يلي الزبون كتبو
    if (!el || el.nodeName === 'SCRIPT' || el.nodeName === 'STYLE' || (el.closest && el.closest('[data-no-i18n]'))) return;
    ATTRS.forEach(a => {
      const v = el.getAttribute && el.getAttribute(a);
      if (v && AR.test(v)) { const out = tr(v); if (out !== v) el.setAttribute(a, out); }
    });
  }
  function htmlBlock(el) {
    if (el.dataset.i18nDone) return;
    const key = norm(el.innerHTML);
    if (dict[key] != null) el.innerHTML = dict[key];
    el.dataset.i18nDone = '1';
  }

  T.translate = translateTree;
  window.T = T;

  function start() {
    document.querySelectorAll('[data-lang-slot]').forEach(mountPicker);
    if (lang === 'ar') return;
    const d = document.querySelector('meta[name="description"]');
    if (d) d.setAttribute('content', tr(d.getAttribute('content')));
    document.title = tr(document.title);
    translateTree(document.body);
    // أي شي بينضاف بعدين (نتائج، رسائل) بيترجم لحالو إذا نصو معروف
    new MutationObserver(muts => muts.forEach(m => {
      if (m.type === 'characterData') textNode(m.target);
      else if (m.type === 'attributes') attrs(m.target);
      else m.addedNodes.forEach(translateTree);
    })).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
