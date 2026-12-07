// ==UserScript==
// @name         YouTube Auto Skip
// @namespace    youtube-viewer-assistant
// @version      2.0.7
// @description  Skips YouTube ads the moment Skip appears, plays ads faster until then, and skips sponsor reads (via SponsorBlock). Settings panel included.
// @match        *://www.youtube.com/*
// @match        *://m.youtube.com/*
// @match        *://music.youtube.com/*
// @match        *://youtube.com/*
// @run-at       document-start
// @grant        GM.xmlHttpRequest
// @connect      sponsor.ajay.app
// @homepageURL  https://github.com/buildsforgranted/youtube-auto-skip
// @contributionURL https://ko-fi.com/buildsforgranted
// @updateURL    https://raw.githubusercontent.com/buildsforgranted/youtube-auto-skip/main/youtube-auto-skip.user.js
// @downloadURL  https://raw.githubusercontent.com/buildsforgranted/youtube-auto-skip/main/youtube-auto-skip.user.js
// ==/UserScript==

(function () {
  'use strict';

  // ======================= Settings =======================
  // Defaults. Change them in the settings panel: tap the small "AS" button on YouTube,
  // or open youtube.com/#autoskip. Choices are saved on this device.
  const DEFAULTS = {
    adSpeed: 4,            // YouTube ads before Skip appears: 1, 2 or 4
    muteAds: true,         // mute YouTube ads
    sponsorAction: 'skip', // marked sections: 'skip', 'speed' or 'off'
    sponsorSpeed: 4,       // when sponsorAction is 'speed': 2 or 4
    muteSponsors: true,    // when sponsorAction is 'speed'
    categories: {          // which marked sections to handle
      sponsor: true,       // paid sponsor reads
      selfpromo: true,     // creator's own merch, Patreon, etc.
      interaction: true,   // "like and subscribe" reminders
      intro: true,         // intros
      outro: false,        // outros (off: skipping can jump to the next video)
    },
    showStatus: false,     // small status label for troubleshooting
    showButton: true,      // the small "AS" settings button
  };

  const STORE_KEY = 'youtube-auto-skip-settings';
  const VERSION = (typeof GM !== 'undefined' && GM && GM.info && GM.info.script && GM.info.script.version) || '2.0.7';
  const CATEGORY_LABELS = {
    sponsor: 'Sponsor reads',
    selfpromo: 'Self-promotion',
    interaction: 'Like & subscribe reminders',
    intro: 'Intros',
    outro: 'Outros',
  };

  function loadSettings() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) {}
    return {
      ...DEFAULTS,
      ...saved,
      categories: { ...DEFAULTS.categories, ...(saved.categories || {}) },
    };
  }

  function saveSettings() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {}
  }

  let S = loadSettings();

  // ======================= Status label =======================
  let badge = null;
  let statusBase = '';

  function detail() {
    const v = currentAdVideo() || mainVideo();
    if (!v) return ' | no video';
    const d = isFinite(v.duration) ? v.duration.toFixed(1) : '?';
    const state = v.ended ? 'ended' : v.paused ? 'paused' : v.seeking ? 'seeking' : 'playing';
    return ' | ' + (adPlayer() ? 'ad ' : 'video ') + v.currentTime.toFixed(1) + '/' + d + 's ' + state +
      ' r' + v.readyState + ' x' + v.playbackRate + (findSkipButton() ? ' skipBtn' : '');
  }

  // Troubleshooting log: only while the status label is on. Kept on this device
  // (last 400 lines) so ad breaks can be reviewed afterwards.
  const LOG_KEY = 'youtube-auto-skip-log';
  let lastLoggedText = '';
  let lastLoggedAt = 0;
  function debugLog(text) {
    if (!S.showStatus) return;
    const now = Date.now();
    if (text === lastLoggedText && now - lastLoggedAt < 1000) return; // at most once a second unless something changes
    lastLoggedText = text;
    lastLoggedAt = now;
    const line = text + detail();
    try {
      const log = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
      log.push(new Date().toTimeString().slice(0, 8) + ' ' + line);
      while (log.length > 400) log.shift();
      localStorage.setItem(LOG_KEY, JSON.stringify(log));
    } catch (e) {}
  }

  function setStatus(text) {
    statusBase = text;
    renderStatus();
    if (adPlayer() || /skipped|end card|fast-forward|end screen/.test(text)) debugLog(text);
  }

  function renderStatus() {
    if (!S.showStatus) { if (badge) { badge.remove(); badge = null; } return; }
    if (!document.body || !statusBase) return;
    if (!badge || !badge.isConnected) {
      badge = document.createElement('div');
      badge.style.cssText =
        'position:fixed;left:6px;bottom:6px;z-index:2147483646;padding:3px 7px;' +
        'font:11px -apple-system,sans-serif;color:#fff;background:rgba(0,0,0,.65);' +
        'border-radius:6px;pointer-events:none;';
      document.body.appendChild(badge);
    }
    const text = statusBase + detail();
    if (badge.textContent !== text) badge.textContent = text;
  }

  // ======================= Page helpers =======================
  const SKIP_SELECTORS = [
    '.ytp-skip-ad-button', '.ytp-ad-skip-button-modern', '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-slot button', '.ytp-ad-skip-button-container button',
    '.videoAdUiSkipButton', 'ytm-skip-ad-button button', 'ytm-skip-ad-button',
    '[class*="skip-ad"] button', '[class*="skip-button"]', '[id*="skip-button"]',
  ];

  function isVisible(el) {
    if (!el || el.closest('[hidden]')) return false;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function adPlayer() {
    return document.querySelector('.html5-video-player.ad-showing, .ad-showing, .ad-interrupting');
  }

  function currentAdVideo() {
    const p = adPlayer();
    return p ? (p.querySelector('video') || null) : null;
  }

  function mainVideo() {
    return document.querySelector('.html5-video-player video, video');
  }

  function looksLikeSkip(el) {
    const label = (el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '');
    return /\bskip\b/i.test(label) && label.length < 60;
  }

  function findSkipButton() {
    for (const sel of SKIP_SELECTORS) {
      for (const el of document.querySelectorAll(sel)) if (isVisible(el)) return el;
    }
    const player = document.querySelector('#movie_player, .html5-video-player, #player, ytm-player') || document;
    for (const el of player.querySelectorAll('button, [role="button"], .ytp-button')) {
      if (looksLikeSkip(el) && isVisible(el)) return el;
    }
    return null;
  }

  // Simulated tap on Skip. Kept harmless: if anything here fails (for example inside
  // Tampermonkey's sandbox), the skip logic below still runs.
  function tap(el) {
    try {
      const r = el.getBoundingClientRect();
      const opts = { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
      try { el.dispatchEvent(new PointerEvent('pointerdown', { ...opts, pointerType: 'touch', isPrimary: true })); } catch (e) {}
      try { el.dispatchEvent(new MouseEvent('mousedown', opts)); } catch (e) {}
      try { el.dispatchEvent(new PointerEvent('pointerup', { ...opts, pointerType: 'touch', isPrimary: true })); } catch (e) {}
      try { el.dispatchEvent(new MouseEvent('mouseup', opts)); } catch (e) {}
      el.click();
    } catch (e) {}
  }

  // ======================= YouTube ads =======================
  // When Skip appears: jump to just before the end (Safari loads only that bit).
  // If that stalls for 2s: jump within what's loaded and run the rest fast, chasing ahead.
  const FINISH_SPEED = 16;
  const CHECK_EVERY_MS = 200;

  let skips = 0;
  let lastSkip = 0;
  let inAd = false;
  let savedRate = 1;
  let savedMuted = false;
  let adVideoEl = null;
  let jumpedKey = null;
  let jumpedAt = 0;
  let fallback = false;
  let lastAdKey = null;
  let newAdAt = 0;
  let emptySince = 0;
  let endedSent = false;

  function adKey(v) {
    return (v.currentSrc || v.src || '') + '|' + Math.round((v.duration || 0) * 10);
  }

  function loadedUntil(v) {
    const t = v.currentTime;
    for (let i = 0; i < v.buffered.length; i++) {
      if (v.buffered.start(i) <= t + 0.25 && v.buffered.end(i) >= t) return v.buffered.end(i);
    }
    return t;
  }

  function jumpWithinLoaded(v) {
    const target = Math.min(v.duration - 0.3, loadedUntil(v) - 0.3);
    if (target > v.currentTime + 0.3) v.currentTime = target;
  }

  function finishing(v) { return jumpedKey !== null && adKey(v) === jumpedKey; }

  function adVideoDone(v) {
    return v.ended || (isFinite(v.duration) && v.duration - v.currentTime < 0.6);
  }

  function finishAd(v) {
    if (!v || !isFinite(v.duration) || v.duration <= 0) return false;
    const key = adKey(v);
    const now = Date.now();
    if (key !== jumpedKey) {
      jumpedKey = key;
      jumpedAt = now;
      fallback = false;
      v.currentTime = Math.max(0, v.duration - 0.5);
      v.play().catch(() => {});
      return true;
    }
    if (adVideoDone(v)) return false;
    // Desktop YouTube can undo the jump: if we're not near the end ~0.6s later, fast-forward instead.
    if (!fallback && now - jumpedAt > 600 && v.currentTime < v.duration - 1) {
      fallback = true;
      jumpWithinLoaded(v);
      v.play().catch(() => {});
    }
    if (!fallback && now - jumpedAt > 2000 && v.readyState < 3) {
      fallback = true;
      jumpWithinLoaded(v);
      v.play().catch(() => {});
    }
    if (fallback && loadedUntil(v) - v.currentTime > 1) jumpWithinLoaded(v);
    return false;
  }

  function startAd(v) {
    inAd = true;
    adVideoEl = v;
    // If a sponsor section was being sped up, remember the viewer's own settings, not ours.
    const rate = inSponsor ? sbSavedRate : v.playbackRate;
    const muted = inSponsor ? sbSavedMuted : v.muted;
    if (inSponsor) inSponsor = false;
    savedRate = (rate === S.adSpeed || rate === FINISH_SPEED) ? 1 : rate;
    savedMuted = muted;
  }

  function endAd() {
    inAd = false;
    jumpedKey = null;
    fallback = false;
    lastAdKey = null;
    emptySince = 0;
    const v = adVideoEl || mainVideo();
    adVideoEl = null;
    if (!v) return;
    if (v.playbackRate !== savedRate) v.playbackRate = savedRate;
    if (v.muted !== savedMuted) v.muted = savedMuted;
  }

  function adTick(v) {
    if (!inAd) startAd(v);

    // A new ad sometimes loads paused after the previous one finished; start it.
    const key = adKey(v);
    if (key !== lastAdKey) { lastAdKey = key; newAdAt = Date.now(); }
    if (v.paused && Date.now() - newAdAt < 4000) v.play().catch(() => {});

    const wantRate = finishing(v) && fallback ? FINISH_SPEED : S.adSpeed;
    if (v.playbackRate !== wantRate) v.playbackRate = wantRate;
    const wantMuted = S.muteAds ? true : savedMuted;
    if (v.muted !== wantMuted) v.muted = wantMuted;

    const btn = findSkipButton();
    if (!btn) {
      emptySince = 0;
      setStatus('Auto Skip: ad at ' + S.adSpeed + 'x, waiting for Skip…');
      return;
    }

    // A still "end card" ad (no video loaded, Skip showing): send an "ended" signal once.
    if (v.readyState === 0 && !isFinite(v.duration)) {
      if (!emptySince) { emptySince = Date.now(); endedSent = false; }
      if (!endedSent && Date.now() - emptySince > 1000) {
        endedSent = true;
        try { v.dispatchEvent(new Event('ended')); } catch (e) {}
        tap(btn.closest('button') || btn);
        setStatus('Auto Skip: end card, sent ended');
      } else if (endedSent) {
        setStatus('Auto Skip: end card, waiting on YouTube');
      }
      return;
    }
    emptySince = 0;

    const now = Date.now();
    if (now - lastSkip < 500) return;
    lastSkip = now;

    tap(btn.closest('button') || btn);
    if (finishAd(v)) {
      skips++;
      setStatus('Auto Skip: skipped (' + skips + ')');
    } else if (adVideoDone(v)) {
      setStatus('Auto Skip: ad over, YouTube end screen (' + skips + ')');
    } else if (fallback) {
      setStatus('Auto Skip: jump blocked or stalled, fast-forwarding (' + skips + ')');
    }
  }

  // ======================= Sections inside videos (SponsorBlock) =======================
  // Privacy: only the first 4 characters of a SHA-256 hash of the video ID are sent.
  const ALL_CATEGORIES = Object.keys(CATEGORY_LABELS);
  let sbVideo = null;
  let sbSegments = [];       // [{start, end, category}]
  let inSponsor = false;
  let sbSavedRate = 1;
  let sbSavedMuted = false;
  let sponsorSkips = 0;
  let lastSkipTarget = -1;

  function videoIdFromUrl() {
    try {
      const u = new URL(location.href);
      const v = u.searchParams.get('v');
      if (v) return v;
      const m = u.pathname.match(/^\/(?:live|embed)\/([\w-]{11})/);
      return m ? m[1] : null;
    } catch (e) { return null; }
  }

  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function httpGet(url) {
    if (typeof GM !== 'undefined' && GM && GM.xmlHttpRequest) {
      return new Promise((resolve, reject) => {
        GM.xmlHttpRequest({
          method: 'GET', url,
          onload: (r) => resolve({ status: r.status, text: r.responseText }),
          onerror: reject,
        });
      });
    }
    return fetch(url).then(async (r) => ({ status: r.status, text: await r.text() }));
  }

  // Fetches every category once; the settings decide which ones are used.
  async function loadSegments(id) {
    try {
      const prefix = (await sha256Hex(id)).slice(0, 4);
      const url = 'https://sponsor.ajay.app/api/skipSegments/' + prefix +
        '?categories=' + encodeURIComponent(JSON.stringify(ALL_CATEGORIES));
      const r = await httpGet(url);
      if (id !== sbVideo) return;
      if (r.status !== 200) { sbSegments = []; return; }
      const entry = JSON.parse(r.text).find((e) => e.videoID === id);
      sbSegments = entry
        ? entry.segments
            .filter((s) => !s.actionType || s.actionType === 'skip' || s.actionType === 'mute')
            .filter((s) => Array.isArray(s.segment) && s.segment[1] > s.segment[0])
            .map((s) => ({ start: s.segment[0], end: s.segment[1], category: s.category }))
        : [];
    } catch (e) {
      if (id === sbVideo) sbSegments = [];
    }
  }

  function activeSegments() {
    return sbSegments.filter((s) => S.categories[s.category]);
  }

  function leaveSponsor(v) {
    inSponsor = false;
    v = v || mainVideo();
    if (!v) return;
    if (v.playbackRate !== sbSavedRate) v.playbackRate = sbSavedRate;
    if (v.muted !== sbSavedMuted) v.muted = sbSavedMuted;
  }

  function sponsorTick() {
    const id = videoIdFromUrl();
    if (id !== sbVideo) {
      if (inSponsor) leaveSponsor();
      sbVideo = id;
      sbSegments = [];
      lastSkipTarget = -1;
      if (id) loadSegments(id);
    }
    const segs = activeSegments();
    if (S.sponsorAction === 'off' || !id || !segs.length) { if (inSponsor) leaveSponsor(); return; }
    const v = mainVideo();
    if (!v) return;
    const t = v.currentTime;

    if (S.sponsorAction === 'skip') {
      if (inSponsor) leaveSponsor(v);
      const seg = segs.find((s) => t >= s.start && t < s.end - 0.5);
      if (seg && seg.end !== lastSkipTarget) {
        lastSkipTarget = seg.end;
        v.currentTime = Math.min(seg.end, isFinite(v.duration) ? v.duration : seg.end);
        sponsorSkips++;
      } else if (!seg) {
        lastSkipTarget = -1;
      }
      return;
    }

    // 'speed'
    const inside = segs.some((s) => t >= s.start && t < s.end - 0.2);
    if (inside && !inSponsor) {
      inSponsor = true;
      sbSavedRate = v.playbackRate === S.sponsorSpeed ? 1 : v.playbackRate;
      sbSavedMuted = v.muted;
    }
    if (inside) {
      if (v.playbackRate !== S.sponsorSpeed) v.playbackRate = S.sponsorSpeed;
      const wantMuted = S.muteSponsors ? true : sbSavedMuted;
      if (v.muted !== wantMuted) v.muted = wantMuted;
    } else if (inSponsor) {
      leaveSponsor(v);
    }
  }

  // ======================= Main loop =======================
  function tick() {
    try { tickInner(); } catch (e) { console.warn('[YouTube Auto Skip]', e); }
  }

  function tickInner() {
    const v = currentAdVideo();
    if (v) { adTick(v); return; }
    if (inAd) endAd();
    sponsorTick();
    const n = activeSegments().length;
    setStatus(inSponsor
      ? 'Auto Skip: section at ' + S.sponsorSpeed + 'x'
      : 'Auto Skip: on' + (skips ? ' · skipped ' + skips : '') +
        (sponsorSkips ? ' · sections skipped ' + sponsorSkips : '') +
        (n ? ' · ' + n + ' marked' : ''));
    ensureButton();
  }

  // ======================= Settings panel =======================
  // Built with createElement only (YouTube blocks innerHTML).
  let button = null;
  let panel = null;

  function el(tag, style, text) {
    const e = document.createElement(tag);
    if (style) e.style.cssText = style;
    if (text != null) e.textContent = text;
    return e;
  }

  function ensureButton() {
    if (!S.showButton || !document.body) { if (button) { button.remove(); button = null; } return; }
    if (button && button.isConnected) return;
    button = el('button',
      'position:fixed;left:8px;bottom:72px;z-index:2147483646;width:34px;height:34px;border-radius:17px;' +
      'border:none;background:rgba(0,0,0,.45);color:#fff;font:600 11px -apple-system,sans-serif;' +
      'opacity:.6;padding:0;', 'AS');
    button.setAttribute('aria-label', 'YouTube Auto Skip settings');
    button.addEventListener('click', (e) => { e.stopPropagation(); openPanel(); });
    document.body.appendChild(button);
  }

  function row(labelText, control) {
    const r = el('div', 'display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid #eee;');
    r.appendChild(el('span', 'flex:1;', labelText));
    r.appendChild(control);
    return r;
  }

  function toggle(checked, onChange) {
    const c = el('input', 'width:22px;height:22px;');
    c.type = 'checkbox';
    c.checked = !!checked;
    c.addEventListener('change', () => onChange(c.checked));
    return c;
  }

  // A row of buttons; getCurrent() says which is selected.
  function choice(options, getCurrent, onChange) {
    const wrap = el('div', 'display:flex;gap:6px;');
    const painters = [];
    options.forEach(([value, label]) => {
      const b = el('button', '', label);
      const paint = () => {
        const on = String(getCurrent()) === String(value);
        b.style.cssText = 'padding:6px 10px;border-radius:8px;font:14px -apple-system,sans-serif;' +
          (on ? 'background:#c00;color:#fff;border:1px solid #c00;' : 'background:#fff;color:#222;border:1px solid #ccc;');
      };
      b.addEventListener('click', () => { onChange(value); painters.forEach((p) => p()); });
      painters.push(paint);
      wrap.appendChild(b);
    });
    painters.forEach((p) => p());
    return wrap;
  }

  function heading(text) {
    return el('div', 'font:600 13px -apple-system,sans-serif;color:#c00;text-transform:uppercase;letter-spacing:.04em;margin:16px 0 2px;', text);
  }

  function openPanel() {
    if (!document.body || (panel && panel.isConnected)) return;
    const set = (k, v) => { S[k] = v; saveSettings(); };

    panel = el('div', 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;');
    const sheet = el('div',
      'background:#fff;color:#222;width:100%;max-width:520px;max-height:78vh;max-height:78dvh;overflow:auto;' +
      '-webkit-overflow-scrolling:touch;border-radius:14px 14px 0 0;padding:20px 18px 28px;' +
      'padding-bottom:calc(28px + env(safe-area-inset-bottom));font:15px -apple-system,sans-serif;' +
      'line-height:1.3;box-sizing:border-box;');
    panel.addEventListener('click', (e) => { if (e.target === panel) closePanel(); });

    const top = el('div', 'display:flex;align-items:center;justify-content:space-between;');
    const title = el('div', 'font:600 18px -apple-system,sans-serif;', 'YouTube Auto Skip ');
    title.appendChild(el('span', 'font:400 13px -apple-system,sans-serif;color:#888;', 'v' + VERSION));
    const cup = el('a', 'margin-left:8px;font-size:16px;text-decoration:none;', '\u2615');
    cup.href = 'https://ko-fi.com/buildsforgranted';
    cup.target = '_blank';
    cup.rel = 'noopener';
    cup.title = 'Buy me a coffee on Ko-fi';
    cup.setAttribute('aria-label', 'Buy me a coffee on Ko-fi');
    title.appendChild(cup);
    top.appendChild(title);
    const done = el('button', 'padding:6px 14px;border-radius:8px;border:none;background:#222;color:#fff;font:15px -apple-system,sans-serif;', 'Done');
    done.addEventListener('click', closePanel);
    top.appendChild(done);
    sheet.appendChild(top);
    sheet.appendChild(el('div', 'color:#666;font-size:13px;margin-top:4px;', 'Ads always end the moment YouTube offers Skip.'));

    sheet.appendChild(heading('YouTube ads'));
    sheet.appendChild(row('Speed until Skip appears',
      choice([[1, '1x'], [2, '2x'], [4, '4x']], () => S.adSpeed, (v) => set('adSpeed', v))));
    sheet.appendChild(row('Mute ads', toggle(S.muteAds, (v) => set('muteAds', v))));

    sheet.appendChild(heading('Sections inside videos'));
    sheet.appendChild(el('div', 'color:#666;font-size:13px;', 'Marked by SponsorBlock users. Popular channels are usually covered.'));
    sheet.appendChild(row('What to do',
      choice([['skip', 'Skip'], ['speed', 'Speed up'], ['off', 'Off']], () => S.sponsorAction, (v) => set('sponsorAction', v))));
    sheet.appendChild(row('Speed (if speeding up)',
      choice([[2, '2x'], [4, '4x']], () => S.sponsorSpeed, (v) => set('sponsorSpeed', v))));
    sheet.appendChild(row('Mute (if speeding up)', toggle(S.muteSponsors, (v) => set('muteSponsors', v))));
    ALL_CATEGORIES.forEach((cat) => {
      sheet.appendChild(row(CATEGORY_LABELS[cat], toggle(S.categories[cat], (v) => {
        S.categories = { ...S.categories, [cat]: v };
        saveSettings();
      })));
    });

    sheet.appendChild(heading('Other'));
    sheet.appendChild(row('Show status label', toggle(S.showStatus, (v) => { set('showStatus', v); renderStatus(); })));
    sheet.appendChild(row('Show "AS" button', toggle(S.showButton, (v) => { set('showButton', v); ensureButton(); })));
    sheet.appendChild(el('div', 'color:#666;font-size:12px;margin-top:6px;',
      'Button hidden? Open youtube.com/#autoskip to get back here.'));

    const reset = el('button', 'margin-top:14px;padding:8px 12px;border-radius:8px;border:1px solid #ccc;background:#fff;color:#222;font:14px -apple-system,sans-serif;', 'Reset to defaults');
    reset.addEventListener('click', () => {
      S = JSON.parse(JSON.stringify(DEFAULTS));
      saveSettings();
      closePanel();
      openPanel();
    });
    sheet.appendChild(reset);

    const tip = el('a', 'display:block;margin-top:18px;color:#666;font-size:13px;text-decoration:none;', '\u2615 Enjoying this? Buy me a coffee on Ko-fi');
    tip.href = 'https://ko-fi.com/buildsforgranted';
    tip.target = '_blank';
    tip.rel = 'noopener';
    sheet.appendChild(tip);

    panel.appendChild(sheet);
    document.body.appendChild(panel);
  }

  function closePanel() {
    if (panel) { panel.remove(); panel = null; }
    ensureButton();
    renderStatus();
  }

  function checkHash() {
    if (/^#autoskip/i.test(location.hash) && document.body) {
      openPanel();
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    }
  }

  window.addEventListener('hashchange', checkHash);
  if (typeof GM !== 'undefined' && GM && GM.registerMenuCommand) {
    try { GM.registerMenuCommand('Settings', openPanel); } catch (e) {}
  }

  setInterval(tick, CHECK_EVERY_MS);
  setInterval(renderStatus, 500);
  setInterval(checkHash, 1000);
})();
