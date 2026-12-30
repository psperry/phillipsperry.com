/* MailerLite owns subscription, confirmation and unsubscribe. No addresses reach this site. */
(() => {
  const config = window.PHILLIP_NEWSLETTER || {};
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const preview = local && new URLSearchParams(location.search).get('newsletter-preview') === '1';
  if (!preview && !(config.enabled && config.configured)) return;
  const key = 'phillip-newsletter-dismissed-until';
  const sessionKey = 'phillip-newsletter-dismissed';
  // Local review only: reset the remembered dismissal without affecting visitors.
  if (local && new URLSearchParams(location.search).get('newsletter-reset') === '1') {
    try { localStorage.removeItem(key); } catch {}
    try { sessionStorage.removeItem(sessionKey); } catch {}
  }
  let dismissed = false, popup, article, inline, started, timer, shownThisArticle = false, activePath = '';
  const readStored = () => {
    try { return Date.now() < Number(localStorage.getItem(key)) || sessionStorage.getItem(sessionKey) === '1'; }
    catch { return false; }
  };
  const suppress = () => {
    dismissed = true;
    try { localStorage.setItem(key, String(Date.now() + (config.dismissalDays || 90) * 86400000)); } catch {}
    try { sessionStorage.setItem(sessionKey, '1'); } catch {}
  };
  function closePopup(remember = true) {
    if (remember) suppress();
    if (!popup) return;
    const focused = popup.contains(document.activeElement);
    popup.remove(); popup = null;
    // Focus only moves when a keyboard user was inside the dismissed panel.
    if (focused && article?.isConnected) {
      article.setAttribute('tabindex', '-1'); article.focus({preventScroll: true});
    }
  }
  function createCard(isPopup) {
    const card = document.createElement(isPopup ? 'aside' : 'section');
    card.className = 'newsletter-card ' + (isPopup ? 'newsletter-popup' : 'newsletter-inline');
    card.setAttribute('aria-label', 'New-post emails');
    const title = document.createElement('h2');
    title.textContent = 'Want an email when I post something new?'; card.append(title);
    if (isPopup) {
      const offer = document.createElement('p'); offer.className = 'newsletter-offer';
      offer.textContent = 'Plus, 25% off all merch—especially the imaginary kind.'; card.append(offer);
      const joke = document.createElement('p'); joke.className = 'newsletter-joke';
      joke.textContent = 'The discount is imaginary. The emails are real.'; card.append(joke);
    }
    if (isPopup) {
      const close = document.createElement('button'); close.type = 'button'; close.className = 'newsletter-close';
      close.setAttribute('aria-label', 'Dismiss email signup'); close.textContent = '×';
      close.addEventListener('click', () => closePopup()); card.prepend(close);
    }
    if (preview) {
      const form = document.createElement('form'); form.className = 'newsletter-preview';
      const id = isPopup ? 'newsletter-popup-email' : 'newsletter-inline-email';
      form.innerHTML = `<label for="${id}">Email address</label><input id="${id}" type="email" autocomplete="email" required><button type="submit">Email me new posts</button><p role="status">Local design preview — no signup is sent.</p>`;
      form.addEventListener('submit', e => { e.preventDefault(); form.querySelector('[role=status]').textContent = 'Preview only. Nothing was sent.'; closePopup(); });
      card.append(form);
    } else {
      const frame = document.createElement('iframe'); frame.className = 'newsletter-frame';
      frame.title = isPopup ? 'Sign up for new-post emails' : 'Article email signup';
      frame.src = '/newsletter-form.html'; frame.loading = isPopup ? 'eager' : 'lazy';
      card.append(frame);
    }
    const note = document.createElement('p'); note.textContent = 'Confirm your signup by email. Unsubscribe anytime.'; card.append(note);
    return card;
  }
  function check() {
    if (!article?.isConnected || !inline?.isConnected || document.hidden) return;
    if (popup && inline.getBoundingClientRect().top < window.innerHeight) { closePopup(false); return; }
    if (popup || shownThisArticle || dismissed || readStored()) return;
    if (Date.now() - started < (config.popupDelaySeconds ?? 15) * 1000) return;
    const start = article.getBoundingClientRect().top + window.scrollY;
    const end = inline.getBoundingClientRect().top + window.scrollY;
    const fraction = Math.max(0, (window.scrollY - start) / Math.max(1, end - start - window.innerHeight));
    // Don't show a popup when the permanent signup is already on screen.
    if (fraction < (config.popupReadFraction ?? .45) || inline.getBoundingClientRect().top < window.innerHeight) return;
    shownThisArticle = true; popup = createCard(true); document.body.append(popup);
    // Non-modal: never steal focus or block article reading.
  }
  function mount() {
    const path = location.pathname + location.hash;
    if (path === activePath && inline?.isConnected) return;
    activePath = path; clearInterval(timer); closePopup(false);
    inline?.remove(); inline = null; article = null;
    // Never attach to drafts, stats, merch, About, or unpublished static previews.
    if (/^\/(drafts|draft-|stats)/.test(location.pathname)) return;
    const hash = location.hash.replace(/^#/, '');
    if (location.pathname === '/' && (!hash || hash === '/')) {
      if (!document.querySelector('.about-band')) return;
      inline = createCard(false); inline.classList.add('newsletter-home');
      document.getElementById('main').append(inline);
      return;
    }
    const eligible = hash ? /^\/(note|project)\/[^/]+\/?$/.test(hash) : /^\/articles\/[^/]+\/?$/.test(location.pathname);
    if (!eligible) return;
    article = document.querySelector('main article.article'); if (!article) return;
    started = Date.now(); shownThisArticle = false; inline = createCard(false);
    article.insertBefore(inline, article.querySelector('.related'));
    if (local && new URLSearchParams(location.search).get('newsletter-popup') === '1') {
      shownThisArticle = true; popup = createCard(true); document.body.append(popup);
    }
    timer = setInterval(check, 1000);
  }
  window.addEventListener('scroll', check, {passive: true});
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && popup) { e.preventDefault(); closePopup(); } });
  window.addEventListener('message', e => {
    const frames = [...document.querySelectorAll('.newsletter-frame')];
    const frame = frames.find(f => f.contentWindow === e.source);
    if (!frame || e.origin !== location.origin) return;
    if (e.data?.type === 'newsletter-dismiss' && popup?.contains(frame)) { closePopup(); return; }
    if (e.data?.type !== 'newsletter-height') return;
    const height = Number(e.data.height); if (Number.isFinite(height)) frame.style.height = Math.max(160, Math.min(1400, height)) + 'px';
  });
  // The existing router replaces main's article on both hash and canonical navigation.
  const main = document.getElementById('main');
  if (main) new MutationObserver(mount).observe(main, {childList: true});
  window.addEventListener('hashchange', mount);
  window.addEventListener('pageshow', mount);
  mount();
})();
