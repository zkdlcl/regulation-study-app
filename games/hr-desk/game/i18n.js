// 한국어 기본 로케일 로더 (단독 정적 실행·Cloudflare Workers·ga verify 모두 호환)
(() => {
  const requested = new URLSearchParams(location.search).get('lang');
  const lang = requested && /^[a-z]{2}(?:-[A-Z]{2})?$/.test(requested) ? requested : 'ko';
  document.documentElement.lang = lang;

  const url = new URL(`i18n/${lang}.json`, document.currentScript.src);
  window.GAI18n = fetch(url)
    .then((response) => {
      if (!response.ok) throw new Error(`로케일 로드 실패 (${lang}): HTTP ${response.status}`);
      return response.json();
    })
    .then((table) => {
      function t(key, vars = {}) {
        if (!Object.hasOwn(table, key)) return key;
        return table[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
      }
      for (const el of document.querySelectorAll('[data-i18n]')) {
        el.textContent = t(el.dataset.i18n);
      }
      for (const el of document.querySelectorAll('[data-i18n-label]')) {
        el.setAttribute('aria-label', t(el.dataset.i18nLabel));
      }
      return t;
    });
})();
