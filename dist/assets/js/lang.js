/**
 * Language preference saver.
 * Clicking a language switcher link stores the choice, so the root
 * redirect page respects it on the next visit instead of auto-detecting.
 */
(function () {
    'use strict';
  
    document.querySelectorAll('.lang-btn[data-lang]').forEach(function (el) {
      el.addEventListener('click', function () {
        var lang = el.getAttribute('data-lang');
        try {
          localStorage.setItem('site_lang', lang);
          console.log('[i18n] Language preference saved: ' + lang);
        } catch (e) {
          console.warn('[i18n] Could not save language preference:', e);
        }
        // Navigation itself is a normal link click — no preventDefault needed
      });
    });
  })();