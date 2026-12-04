/* ============================================================================
   LiteWork — Worker #14 · AI News Agent (AIN-0001)
   ----------------------------------------------------------------------------
   Standalone vanilla JS module. Loaded with <script defer> AFTER app.js, so it
   never bloats app.js. It owns everything for the AIN-0001 worker:

     · window.openAiNewsModal()     — configuration modal (keywords + volume)
     · window.renderAiNewsResults() — full-page #view-ai-news-results
     · window.renderAiNewsHistory() — #plans "AI News Agent" pane + #historyAiNews

   app.js only: registers the #ai-news-results route, bumps the live-worker
   count and forwards the account-history payload (data.social_radar) to
   window.renderAiNewsHistory().

   UI contract (mirrors openStockModal() / gold-tracker.js):
     · canonical modal shell (.modal / #modalBody as the ONLY scroll container)
     · canonical credit bar (.calc-card.modal-calc) with Available / Cost /
       After Run in #0f172a high-contrast text
     · locked, disabled Delivery Email + .btn-activate
     · full-page results (2-column .job-card summary + status ring)
   ========================================================================== */
(function () {
  'use strict';

  var LW = window.__LW || {};
  var CFG = window.CONFIG || {};
  var API_BASE = String(CFG.API_BASE || LW.API_BASE || '').replace(/\/+$/, '');
  var TOKEN_KEY = CFG.AUTH_TOKEN_KEY || LW.TOKEN_KEY || 'aaas_token';
  var AGENT_ID = CFG.AI_NEWS_AGENT_ID || 'social-radar';
  var AGENT_NAME = CFG.AI_NEWS_AGENT_NAME || 'AI News Agent';
  var START_URL = CFG.aiNewsStartUrl || API_BASE + '/webhook/social-radar-start';
  var HISTORY_URL = API_BASE + '/account/history';
  var ME_URL = API_BASE + '/auth/me';

  var JOB_KEY = 'lw_ainews_job_v1';
  var JOBS_KEY = 'lw_ainews_jobs_v1';

  var TOTAL_DAYS = 5;
  var MIN_KEYWORDS = 1;
  var MAX_KEYWORDS = 6;

  /* Toggleable preset chips. Users may also add up to 6 of their own. */
  var PRESET_KEYWORDS = [
    'how to automate',
    'automate',
    'Claude',
    'Anthropic',
    'Codex',
    'Kimi',
    'Cowork',
    'LLM',
    'alternative',
    'broken'
  ];

  var PLANS = [
    {
      items: 3,
      credits: 5,
      label: '3 News Items / Day · 5 Days',
      note: '5 credits · 15 news items'
    },
    {
      items: 5,
      credits: 8,
      label: '5 News Items / Day · 5 Days',
      note: '8 credits · 25 news items'
    }
  ];

  var SOURCES = [
    { id: 'reddit', label: 'Reddit', badge: 'Reddit' },
    { id: 'hackernews', label: 'Hacker News', badge: 'Hacker News' },
    { id: 'youtube', label: 'YouTube', badge: 'YouTube' },
    { id: 'ai_news', label: 'AI News', badge: 'AI News' },
    { id: 'x_web', label: 'Public X / Web', badge: 'X / Web' }
  ];

  /* ============================ B. STATE ================================= */

  var selectedKeywords = ['Claude'];
  var itemsPerDay = 3; /* default: 3 news items / day = 5 credits */
  var selectedSources = SOURCES.map(function (source) {
    return source.id;
  });

  var availableCredits = null;
  var accountEmail = '';

  var aiNewsHistory = [];
  var historyLoaded = false;
  var historyLoading = false;
  var inFlight = false;
  var signInPoll = null;

  /* ============================ C. HELPERS =============================== */

  function $(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  function $$(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  var ENT_AMP = '&' + 'amp;';
  var ENT_LT = '&' + 'lt;';
  var ENT_GT = '&' + 'gt;';
  var ENT_QUOT = '&' + 'quot;';
  var ENT_APOS = '&' + '#39;';

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, ENT_AMP)
      .replace(/</g, ENT_LT)
      .replace(/>/g, ENT_GT)
      .replace(/"/g, ENT_QUOT)
      .replace(/'/g, ENT_APOS);
  }

  function num(value) {
    if (value === null || value === undefined || value === '') return null;
    var n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function pick(obj, keys) {
    if (!obj || typeof obj !== 'object') return null;
    for (var i = 0; i < keys.length; i += 1) {
      var raw = obj[keys[i]];
      if (raw === null || raw === undefined || raw === '') continue;
      return raw;
    }
    return null;
  }

  function pad4(value) {
    var s = String(value == null ? '' : value).replace(/\D/g, '');
    if (!s) s = '1';
    while (s.length < 4) s = '0' + s;
    return s.slice(-4);
  }

  function briefRef(job) {
    var raw = String((job && (job.display || job.display_id || job.id)) || '');
    var match = raw.match(/AIN[-\s]?0*(\d+)/i);
    if (match) return 'AIN-' + pad4(match[1]);
    if (/^\d+$/.test(raw)) return 'AIN-' + pad4(raw);
    var digits = raw.replace(/\D/g, '');
    if (digits) return 'AIN-' + pad4(digits.slice(-4));
    var sum = 0;
    for (var i = 0; i < raw.length; i += 1) {
      sum = (sum * 31 + raw.charCodeAt(i)) % 10000;
    }
    return 'AIN-' + pad4(String(1001 + (sum % 8999)));
  }

  function readToken() {
    if (LW && typeof LW.getToken === 'function') {
      try {
        var viaLw = LW.getToken();
        if (viaLw) return viaLw;
      } catch (err) {
        /* fall through to localStorage */
      }
    }
    try {
      return window.localStorage.getItem(TOKEN_KEY) || '';
    } catch (err) {
      return '';
    }
  }

  function readJSON(key) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function writeJSON(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* private mode — keep working in memory */
    }
  }

  function toast(message, tone) {
    if (LW && typeof LW.toast === 'function') {
      try {
        LW.toast(message, tone);
        return;
      } catch (err) {
        /* fall through to the local implementation */
      }
    }
    var root = $('#toastRoot');
    if (!root) return;
    var el = document.createElement('div');
    el.className = 'toast toast-' + (tone || 'info');
    el.innerHTML =
      '<span class="toast-dot" aria-hidden="true"></span><span>' + esc(message) + '</span>';
    root.appendChild(el);
    while (root.children.length > 3) root.removeChild(root.firstElementChild);
    window.setTimeout(function () {
      el.classList.add('is-out');
      window.setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 320);
    }, 3600);
  }

  function formatDate(value) {
    if (!value) return '—';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  function planFor(items) {
    var wanted = Number(items) || 3;
    for (var i = 0; i < PLANS.length; i += 1) {
      if (PLANS[i].items === wanted) return PLANS[i];
    }
    return PLANS[0];
  }

  function sourceById(id) {
    var key = String(id || '').toLowerCase().replace(/[\s-]+/g, '_');
    for (var i = 0; i < SOURCES.length; i += 1) {
      if (SOURCES[i].id === key) return SOURCES[i];
      if (SOURCES[i].label.toLowerCase() === String(id || '').toLowerCase()) return SOURCES[i];
    }
    if (key === 'hn' || key === 'hacker_news') return SOURCES[1];
    if (key === 'x' || key === 'twitter' || key === 'web') return SOURCES[4];
    if (key === 'ainews' || key === 'news') return SOURCES[3];
    return null;
  }

  function sourceLabel(id) {
    var found = sourceById(id);
    if (found) return found.badge;
    return String(id || 'Source');
  }

  function domCredits() {
    if (LW && LW.credits !== undefined && LW.credits !== null) {
      var viaState = num(LW.credits);
      if (viaState !== null && viaState >= 0) return viaState;
    }
    var el = $('[data-credit-count]');
    if (!el) return null;
    return num(String(el.textContent || '').replace(/[^\d.-]/g, ''));
  }

  function paintCredits(value) {
    if (value === null || value === undefined) return;
    if (LW && typeof LW.updateCreditsDisplay === 'function') {
      try {
        LW.updateCreditsDisplay(value);
      } catch (err) {
        /* keep painting the raw badges below */
      }
    }
    $$('[data-credit-count]').forEach(function (el) {
      el.textContent = String(value);
    });
    var available = $('#ainAvailable');
    if (available) available.textContent = value + ' Credits';
  }

  function creditsOf(body) {
    if (!body || typeof body !== 'object') return null;
    var data = body.data && typeof body.data === 'object' ? body.data : null;
    var user = body.user && typeof body.user === 'object' ? body.user : null;
    var candidates = [
      body.remaining_credits,
      body.credits,
      body.balance,
      body.credit_balance,
      user ? user.credits : null,
      user ? user.remaining_credits : null,
      data ? data.credits : null,
      data ? data.remaining_credits : null,
      data && data.user ? data.user.credits : null
    ];
    for (var i = 0; i < candidates.length; i += 1) {
      var n = num(candidates[i]);
      if (n !== null && n >= 0) return Math.floor(n);
    }
    return null;
  }

  function emailOf(body) {
    if (!body || typeof body !== 'object') return '';
    var data = body.data && typeof body.data === 'object' ? body.data : null;
    var user = body.user && typeof body.user === 'object' ? body.user : null;
    var email = pick(user, ['email']) || pick(data, ['email']) || pick(body, ['email']);
    if (!email && data && data.user) email = pick(data.user, ['email']);
    if (!email && LW && LW.user) email = pick(LW.user, ['email']);
    return String(email || '').trim();
  }

  function authHeaders() {
    return {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + readToken()
    };
  }

  /* ==================== D. MODAL — openAiNewsModal() ===================== */

  function openSignIn(message) {
    toast(message || 'Sign in to activate the AI News Agent.', 'warn');
    var trigger = $('[data-auth-open="login"]');
    if (trigger) {
      trigger.click();
    } else {
      window.location.hash = '#plans';
    }
  }

  function waitForToken(callback) {
    if (signInPoll) window.clearInterval(signInPoll);
    var tries = 0;
    signInPoll = window.setInterval(function () {
      tries += 1;
      if (readToken()) {
        window.clearInterval(signInPoll);
        signInPoll = null;
        callback();
      } else if (tries > 150) {
        window.clearInterval(signInPoll);
        signInPoll = null;
      }
    }, 600);
  }

  function keywordChipHtml(keyword) {
    var on = selectedKeywords.indexOf(keyword) !== -1;
    return (
      '<button type="button" class="gold-chip ain-chip' + (on ? ' is-active' : '') + '"' +
      ' data-ain-keyword="' + esc(keyword) + '" role="checkbox" aria-checked="' +
      (on ? 'true' : 'false') + '">' +
      '<span class="ain-chip-tick" aria-hidden="true">✓</span>' +
      '<span>' + esc(keyword) + '</span>' +
      '</button>'
    );
  }

  function sourceChipHtml(source) {
    var on = selectedSources.indexOf(source.id) !== -1;
    return (
      '<button type="button" class="gold-chip ain-chip ain-source-chip' + (on ? ' is-active' : '') + '"' +
      ' data-ain-source="' + source.id + '" role="checkbox" aria-checked="' +
      (on ? 'true' : 'false') + '">' +
      '<span class="ain-chip-tick" aria-hidden="true">✓</span>' +
      '<span>' + esc(source.label) + '</span>' +
      '</button>'
    );
  }

  function planHtml(plan) {
    var on = plan.items === itemsPerDay;
    return (
      '<button type="button" class="gold-duration ain-choice' + (on ? ' is-active' : '') + '"' +
      ' data-ain-plan="' + plan.items + '" role="radio" aria-checked="' +
      (on ? 'true' : 'false') + '">' +
      '<strong>' + esc(plan.label) + '</strong>' +
      '<span>' + esc(plan.note) + '</span>' +
      '</button>'
    );
  }

  function chipsInnerHtml() {
    var presets = PRESET_KEYWORDS.map(keywordChipHtml).join('');
    var extras = selectedKeywords
      .filter(function (keyword) {
        return PRESET_KEYWORDS.indexOf(keyword) === -1;
      })
      .map(keywordChipHtml)
      .join('');
    return presets + extras;
  }

  function modalHtml() {
    var plan = planFor(itemsPerDay);
    return (
      '<h2 class="modal-title" id="modalTitle">' + esc(AGENT_NAME) + '</h2>' +
      '<p class="modal-sub">Daily 5-day AI & automation news brief · 07:00 MYT · Reddit, Hacker News, YouTube, AI news & public X / web</p>' +
      '<div class="calc-card modal-calc calc-strip ain-calc"><div class="calc-grid">' +
      '<div class="calc-cell calc-cell-cost"><span class="calc-label">Cost</span>' +
      '<span class="calc-value" id="ainCost">' + plan.credits + ' Credits</span>' +
      '<span class="calc-sub" id="ainCostSub">' + plan.items + ' news / day · 5 days</span></div>' +
      '<div class="calc-cell"><span class="calc-label">Keywords</span>' +
      '<span class="calc-value" id="ainKeywordCount">' + selectedKeywords.length + ' / ' + MAX_KEYWORDS + '</span>' +
      '<span class="calc-sub">1–6 keywords</span></div>' +
      '<div class="calc-cell"><span class="calc-label">Duration</span>' +
      '<span class="calc-value">5 Days</span>' +
      '<span class="calc-sub">07:00 MYT daily</span></div>' +
      '<div class="calc-cell calc-cell-balance"><span class="calc-label">Your balance</span>' +
      '<span class="calc-value" id="ainAvailable">' +
      (availableCredits === null ? '—' : availableCredits) + ' Credits</span>' +
      '<span class="calc-sub" id="ainAfterRunNote">After this run: —</span></div>' +
      '</div></div>' +
      '<form class="ain-form" id="ainForm" novalidate>' +
      '<div class="modal-section"><h3>1. Keywords to track</h3>' +
      '<span class="fine">Pick 1–6 · presets or your own</span></div>' +
      '<div class="gold-chips ain-chips" id="ainChips" role="group" aria-label="News keywords">' +
      chipsInnerHtml() +
      '</div>' +
      '<div class="ain-custom-row">' +
      '<input type="text" id="ainCustomKeyword" maxlength="40" autocomplete="off" placeholder="Add your own keyword (e.g. MCP, Cursor, agents)" aria-label="Custom keyword" />' +
      '<button type="button" class="btn btn-ghost btn-sm" id="ainAddKeyword">+ Add</button>' +
      '</div>' +
      '<div class="modal-section"><h3>2. Daily news volume</h3>' +
      '<span class="fine">One brief every morning for 5 days</span></div>' +
      '<div class="gold-durations ain-plans" id="ainPlans" role="radiogroup" aria-label="Daily news count">' +
      PLANS.map(planHtml).join('') +
      '</div>' +
      '<div class="modal-section"><h3>3. Sources</h3>' +
      '<span class="fine">All five sources on by default</span></div>' +
      '<div class="gold-chips ain-chips ain-sources" id="ainSources" role="group" aria-label="News sources">' +
      SOURCES.map(sourceChipHtml).join('') +
      '</div>' +
      '<div class="field"><label for="ainEmail">Delivery email</label>' +
      '<input type="email" id="ainEmail" class="is-locked" value="' +
      esc(accountEmail || '') + '" placeholder="Loading your account email…" disabled tabindex="-1" />' +
      '</div>' +
      '<p class="gold-note">Instant Day-1 brief now + a fresh brief every morning at 7:00 AM MYT for 5 days.</p>' +
      '<div class="modal-actions">' +
      '<div class="scraper-modal-error" id="ainFormError" role="alert"></div>' +
      '<p class="scraper-shortfall" id="ainShortfall" hidden></p>' +
      '<button type="submit" class="btn btn-activate" id="ainStartBtn">Subscribe · AI News Agent</button>' +
      '<p class="fine">Credits are deducted immediately. Only public, indexable pages are read.</p>' +
      '</div>' +
      '</form>'
    );
  }

  function openAiNewsConfigModal() {
    var root = $('#modalRoot');
    var body = $('#modalBody');
    if (!root || !body) return;

    inFlight = false;
    if (availableCredits === null) availableCredits = domCredits();
    body.innerHTML = modalHtml();
    body.scrollTop = 0;
    root.hidden = false;
    document.body.classList.add('modal-open');

    var dialog = root.querySelector('.modal');
    if (dialog) {
      dialog.classList.add('modal-lg');
      window.requestAnimationFrame(function () {
        dialog.focus();
      });
    }

    bindModalEvents();
    syncModalState();
    loadAccount();
  }

  function bindModalEvents() {
    var chips = $('#ainChips');
    if (chips) {
      chips.addEventListener('click', function (event) {
        var chip = event.target && event.target.closest
          ? event.target.closest('[data-ain-keyword]')
          : null;
        if (!chip) return;
        toggleKeyword(chip.getAttribute('data-ain-keyword'));
      });
    }

    var sources = $('#ainSources');
    if (sources) {
      sources.addEventListener('click', function (event) {
        var chip = event.target && event.target.closest
          ? event.target.closest('[data-ain-source]')
          : null;
        if (!chip) return;
        toggleSource(chip.getAttribute('data-ain-source'));
      });
    }

    var plans = $('#ainPlans');
    if (plans) {
      plans.addEventListener('click', function (event) {
        var card = event.target && event.target.closest
          ? event.target.closest('[data-ain-plan]')
          : null;
        if (!card) return;
        itemsPerDay = Number(card.getAttribute('data-ain-plan')) === 5 ? 5 : 3;
        setFormError('');
        syncModalState();
      });
    }

    var addBtn = $('#ainAddKeyword');
    if (addBtn) addBtn.addEventListener('click', addCustomKeyword);

    var customInput = $('#ainCustomKeyword');
    if (customInput) {
      customInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          addCustomKeyword();
        }
      });
    }

    var form = $('#ainForm');
    if (form) form.addEventListener('submit', submitAiNews);
  }

  window.openAiNewsModal = function () {
    if (!readToken()) {
      openSignIn('Log in or sign up to activate the AI News Agent.');
      waitForToken(function () {
        window.openAiNewsModal();
      });
      return;
    }
    openAiNewsConfigModal();
  };

  function toggleKeyword(keyword) {
    var key = String(keyword || '').trim();
    if (!key) return;
    var index = selectedKeywords.indexOf(key);
    if (index !== -1) {
      if (selectedKeywords.length <= MIN_KEYWORDS) {
        setFormError('Keep at least one keyword selected.');
        return;
      }
      selectedKeywords.splice(index, 1);
    } else {
      if (selectedKeywords.length >= MAX_KEYWORDS) {
        setFormError('You can track up to ' + MAX_KEYWORDS + ' keywords per brief.');
        return;
      }
      selectedKeywords.push(key);
    }
    setFormError('');
    renderChips();
    syncModalState();
  }

  function toggleSource(id) {
    var key = String(id || '').trim();
    if (!key) return;
    var index = selectedSources.indexOf(key);
    if (index !== -1) {
      if (selectedSources.length === 1) {
        setFormError('Keep at least one source selected.');
        return;
      }
      selectedSources.splice(index, 1);
    } else {
      selectedSources.push(key);
    }
    setFormError('');
    renderChips();
    syncModalState();
  }

  /* Commit whatever is typed in the custom input (comma-separated). */
  function commitCustomKeywords() {
    var input = $('#ainCustomKeyword');
    if (!input) return 0;
    var raw = String(input.value || '').trim();
    if (!raw) return 0;

    var parts = raw
      .split(',')
      .map(function (part) {
        return String(part || '').trim().replace(/\s+/g, ' ');
      })
      .filter(function (part) {
        return !!part;
      });

    var added = 0;
    var blocked = false;
    parts.forEach(function (value) {
      if (selectedKeywords.length >= MAX_KEYWORDS) {
        blocked = true;
        return;
      }
      var exists = selectedKeywords.some(function (keyword) {
        return keyword.toLowerCase() === value.toLowerCase();
      });
      if (exists) return;
      selectedKeywords.push(value);
      added += 1;
    });

    input.value = '';
    if (blocked) {
      setFormError('You can track up to ' + MAX_KEYWORDS + ' keywords per brief.');
    } else {
      setFormError('');
    }
    if (added) {
      renderChips();
      syncModalState();
    }
    return added;
  }

  function addCustomKeyword() {
    commitCustomKeywords();
  }

  function renderChips() {
    var chips = $('#ainChips');
    if (chips) chips.innerHTML = chipsInnerHtml();
    var sources = $('#ainSources');
    if (sources) sources.innerHTML = SOURCES.map(sourceChipHtml).join('');
  }

  function setFormError(message) {
    var el = $('#ainFormError');
    if (el) el.textContent = message || '';
  }

  function setShortfall(message) {
    var el = $('#ainShortfall');
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
  }

  function syncModalState() {
    var plan = planFor(itemsPerDay);

    /* Keep the two volume cards and every chip in sync with state. */
    $$('[data-ain-plan]').forEach(function (card) {
      var on = Number(card.getAttribute('data-ain-plan')) === plan.items;
      card.classList.toggle('is-active', on);
      card.setAttribute('aria-checked', String(on));
    });
    $$('[data-ain-keyword]').forEach(function (chip) {
      var on = selectedKeywords.indexOf(chip.getAttribute('data-ain-keyword')) !== -1;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-checked', String(on));
    });
    $$('[data-ain-source]').forEach(function (chip) {
      var on = selectedSources.indexOf(chip.getAttribute('data-ain-source')) !== -1;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-checked', String(on));
    });

    var keywordCount = $('#ainKeywordCount');
    if (keywordCount) keywordCount.textContent = selectedKeywords.length + ' / ' + MAX_KEYWORDS;
    var cost = $('#ainCost');
    if (cost) cost.textContent = plan.credits + ' Credits';
    var costSub = $('#ainCostSub');
    if (costSub) costSub.textContent = plan.items + ' news / day · 5 days';
    var note = $('#ainAfterRunNote');
    if (note) {
      if (availableCredits === null) {
        note.textContent = 'After this run: —';
        note.classList.remove('is-short');
      } else if (availableCredits < plan.credits) {
        note.textContent = 'Insufficient — Top Up needed';
        note.classList.add('is-short');
      } else {
        note.textContent =
          'After this run: ' + Math.max(0, availableCredits - plan.credits) + ' Credits';
        note.classList.remove('is-short');
      }
    }

    if (availableCredits !== null) {
      var shortfall = plan.credits - availableCredits;
      setShortfall(
        shortfall > 0
          ? 'You need ' + shortfall + ' more credit' + (shortfall === 1 ? '' : 's') +
            ' for this brief. Top up credits to continue.'
          : ''
      );
    }
  }

  function closeAiNewsModal() {
    var root = $('#modalRoot');
    var body = $('#modalBody');
    if (root) root.hidden = true;
    if (body) body.innerHTML = '';
    document.body.classList.remove('modal-open');
  }

  function loadAccount() {
    var token = readToken();
    if (!token) return;
    fetch(ME_URL, { method: 'GET', headers: { Authorization: 'Bearer ' + token } })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (body) {
        var email = emailOf(body);
        if (email) {
          accountEmail = email;
          var input = $('#ainEmail');
          if (input) input.value = email;
        }
        var credits = creditsOf(body);
        if (credits !== null) {
          availableCredits = credits;
          paintCredits(credits);
          syncModalState();
        }
      })
      .catch(function () {
        /* offline / API unavailable — the modal stays usable */
      });
  }

  function submitAiNews(event) {
    event.preventDefault();
    if (inFlight) return;

    if (!readToken()) {
      closeAiNewsModal();
      openSignIn('Your session expired. Log in again to activate the AI News Agent.');
      return;
    }

    /* Auto-include any keyword still typed in the custom input. */
    commitCustomKeywords();

    if (selectedKeywords.length < MIN_KEYWORDS) {
      setFormError('Add at least one keyword (up to ' + MAX_KEYWORDS + ').');
      return;
    }
    if (!selectedSources.length) {
      setFormError('Select at least one source to continue.');
      return;
    }

    var plan = planFor(itemsPerDay);
    if (availableCredits !== null && availableCredits < plan.credits) {
      var shortfall = plan.credits - availableCredits;
      setFormError(
        'You need ' + shortfall + ' more credit' + (shortfall === 1 ? '' : 's') +
        ' for this brief. Top up credits to continue.'
      );
      return;
    }

    setFormError('');
    setShortfall('');
    inFlight = true;
    var button = $('#ainStartBtn');
    if (button) {
      button.disabled = true;
      button.classList.add('is-busy');
      button.textContent = 'Activating your AI News brief…';
    }

    fetch(START_URL, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        keywords: selectedKeywords.slice(),
        sources: selectedSources.slice(),
        items_per_day: itemsPerDay
      })
    })
      .then(function (response) {
        return response
          .json()
          .catch(function () {
            return {};
          })
          .then(function (body) {
            return { status: response.status, ok: response.ok, body: body || {} };
          });
      })
      .then(function (result) {
        if (result.status === 401) {
          inFlight = false;
          closeAiNewsModal();
          openSignIn('Your session expired. Log in again to activate the AI News Agent.');
          return null;
        }
        if (result.status === 402) {
          inFlight = false;
          closeAiNewsModal();
          toast('Not enough credits for this AI News brief. Top up to continue.', 'warn');
          window.location.hash = '#topup';
          return null;
        }
        if (!result.ok) {
          throw new Error(
            (result.body && (result.body.error || result.body.message)) ||
              'HTTP ' + result.status
          );
        }

        var payload = extractJob(result.body);
        var job = normalizeJob(payload, {
          keywords: selectedKeywords.slice(),
          sources: selectedSources.slice(),
          itemsPerDay: itemsPerDay,
          credits: plan.credits
        });
        rememberJob(job);

        var remaining = creditsOf(result.body);
        if (remaining !== null) {
          availableCredits = remaining;
          paintCredits(remaining);
        } else {
          var current = domCredits();
          if (current !== null) {
            availableCredits = Math.max(0, current - plan.credits);
            paintCredits(availableCredits);
          }
        }

        inFlight = false;
        closeAiNewsModal();
        toast('AI News Agent activated — your Day-1 brief is ready.', 'success');

        if (currentRoute() === 'ai-news-results') {
          renderAiNewsResults(job);
        } else {
          window.location.hash = '#ai-news-results';
        }
        return job;
      })
      .catch(function (err) {
        inFlight = false;
        if (button) {
          button.disabled = false;
          button.classList.remove('is-busy');
          button.textContent = 'Subscribe · AI News Agent';
        }
        setFormError(
          (err && err.message) ||
            'Could not activate the AI News Agent. Please try again in a moment.'
        );
        return null;
      });
  }

  /* ======================== E. JOB NORMALISATION ========================= */

  function extractJob(body) {
    if (!body || typeof body !== 'object') return {};
    var data = body.data && typeof body.data === 'object' ? body.data : null;
    if (data) {
      if (data.job && typeof data.job === 'object') return data.job;
      if (data.brief && typeof data.brief === 'object') return data.brief;
      if (data.run && typeof data.run === 'object') return data.run;
      if (Array.isArray(data.news) || Array.isArray(data.items)) return data;
    }
    return body;
  }

  function normalizeSources(raw) {
    var list = [];
    if (Array.isArray(raw)) {
      raw.forEach(function (item) {
        var id = typeof item === 'string' ? item : pick(item, ['id', 'source', 'name', 'code']);
        var found = sourceById(id);
        if (found && list.indexOf(found.id) === -1) list.push(found.id);
      });
    } else if (typeof raw === 'string') {
      raw.split(/[,\s/|]+/).forEach(function (part) {
        var found = sourceById(part);
        if (found && list.indexOf(found.id) === -1) list.push(found.id);
      });
    } else if (raw && typeof raw === 'object') {
      Object.keys(raw).forEach(function (key) {
        if (raw[key]) {
          var found = sourceById(key);
          if (found && list.indexOf(found.id) === -1) list.push(found.id);
        }
      });
    }
    return list;
  }

  function normalizeKeywordList(raw) {
    var list = [];
    if (Array.isArray(raw)) {
      raw.forEach(function (item) {
        var value = typeof item === 'string' ? item : pick(item, ['keyword', 'term', 'value', 'name']);
        var text = String(value || '').trim();
        if (text && list.indexOf(text) === -1 && list.length < MAX_KEYWORDS) list.push(text);
      });
    } else if (typeof raw === 'string') {
      raw.split(/[,|]+/).forEach(function (part) {
        var text = part.trim();
        if (text && list.indexOf(text) === -1 && list.length < MAX_KEYWORDS) list.push(text);
      });
    }
    return list;
  }

  function wordCount(text) {
    return String(text || '').trim().split(/\s+/).filter(Boolean).length;
  }

  function twoSentences(text) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    var parts = clean.match(/[^.!?]+[.!?]+/g);
    if (parts && parts.length) {
      return parts.slice(0, 2).join(' ').trim();
    }
    return clean;
  }

  function newsOf(jobRaw) {
    var candidates = [
      'news',
      'items',
      'articles',
      'stories',
      'briefs',
      'highlights',
      'results',
      'news_items',
      'headlines'
    ];
    var raw = null;
    for (var i = 0; i < candidates.length; i += 1) {
      if (Array.isArray(jobRaw[candidates[i]])) {
        raw = jobRaw[candidates[i]];
        break;
      }
    }
    if (!raw) {
      var data = jobRaw.data && typeof jobRaw.data === 'object' ? jobRaw.data : null;
      if (data) {
        for (var j = 0; j < candidates.length; j += 1) {
          if (Array.isArray(data[candidates[j]])) {
            raw = data[candidates[j]];
            break;
          }
        }
      }
    }
    if (!raw) return [];
    return raw
      .map(function (item) {
        if (!item || typeof item !== 'object') return null;
        var headline = pick(item, ['headline', 'title', 'name', 'story_title']);
        if (!headline) return null;
        var summaryRaw = String(
          pick(item, ['summary', 'description', 'snippet', 'excerpt', 'content', 'text']) || ''
        );
        var summary = twoSentences(summaryRaw);
        if (!summary || wordCount(summary) < 8) {
          summary = summary || 'Summary pending — open the source for the full story.';
        }
        return {
          platform: String(
            pick(item, ['platform', 'source', 'site', 'channel', 'publisher', 'subreddit']) ||
              'Web'
          ),
          category: String(
            pick(item, ['category', 'tag', 'topic', 'type', 'label']) || 'AI & Automation'
          ),
          headline: String(headline).trim(),
          summary: summary,
          takeaway: String(
            pick(item, ['takeaway', 'key_takeaway', 'insight', 'why_it_matters', 'so_what']) ||
              'Track this thread — it changes how teams automate the same workflow.'
          ).trim(),
          url: String(pick(item, ['url', 'link', 'source_url', 'href', 'permalink']) || '')
        };
      })
      .filter(function (item) {
        return !!item;
      })
      .slice(0, 5);
  }

  function normalizeJob(raw, fallback) {
    var jobRaw = raw && typeof raw === 'object' ? raw : {};
    var base = fallback || {};

    var keywords = normalizeKeywordList(
      pick(jobRaw, ['keywords', 'keyword', 'terms', 'search_terms'])
    );
    if (!keywords.length) keywords = (base.keywords || ['Claude']).slice();

    var sources = normalizeSources(pick(jobRaw, ['sources', 'channels', 'platforms']));
    if (!sources.length) {
      sources = (base.sources || SOURCES.map(function (s) { return s.id; })).slice();
    }

    var itemsPer = num(
      pick(jobRaw, ['items_per_day', 'news_per_day', 'itemsPerDay', 'daily_items', 'per_day'])
    );
    if (itemsPer === null) itemsPer = base.itemsPerDay || 3;
    itemsPer = itemsPer >= 5 ? 5 : 3;

    var duration = num(pick(jobRaw, ['duration_days', 'days', 'total_days', 'duration'])) || TOTAL_DAYS;
    if (duration <= 0) duration = TOTAL_DAYS;

    var credits =
      num(pick(jobRaw, ['credits_spent', 'creditsSpent', 'credits', 'credits_used'])) ||
      base.credits ||
      planFor(itemsPer).credits;

    var startedAt = String(
      pick(jobRaw, ['started_at', 'created_at', 'createdAt', 'date']) ||
        base.startedAt ||
        new Date().toISOString()
    );
    var expiresAt = String(
      pick(jobRaw, ['expires_at', 'expiresAt', 'end_date', 'active_until']) || ''
    );
    if (!expiresAt) {
      var expiry = new Date(startedAt || Date.now());
      if (!isNaN(expiry.getTime())) {
        expiry.setDate(expiry.getDate() + duration);
        expiresAt = expiry.toISOString();
      }
    }

    var statusRaw = String(pick(jobRaw, ['status', 'job_status', 'state']) || 'active').toLowerCase();
    var status =
      statusRaw === 'completed' || statusRaw === 'expired' || statusRaw === 'finished'
        ? 'completed'
        : 'active';

    /* Days already delivered: explicit field first, else elapsed calendar days. */
    var daysSent = num(pick(jobRaw, ['days_sent', 'days_delivered', 'delivered_days', 'day_index']));
    if (daysSent === null) {
      var started = new Date(startedAt);
      var elapsed = isNaN(started.getTime())
        ? 1
        : Math.floor((Date.now() - started.getTime()) / 86400000) + 1;
      daysSent = status === 'completed' ? duration : elapsed;
    }
    daysSent = Math.max(1, Math.min(duration, Math.round(daysSent)));

    return {
      id: String(
        pick(jobRaw, ['brief_id', 'display_id', 'displayId', 'public_id', 'job_id', 'id']) ||
          base.id ||
          ''
      ),
      display: String(
        pick(jobRaw, ['display_id', 'displayId', 'public_id', 'brief_id']) || base.display || ''
      ),
      keywords: keywords,
      sources: sources,
      itemsPerDay: itemsPer,
      durationDays: duration,
      daysSent: daysSent,
      status: status,
      credits: credits,
      startedAt: startedAt,
      expiresAt: expiresAt,
      news: newsOf(jobRaw)
    };
  }

  function readJobsCache() {
    var list = readJSON(JOBS_KEY);
    return Array.isArray(list) ? list : [];
  }

  function currentJob() {
    var stored = readJSON(JOB_KEY);
    if (stored && typeof stored === 'object') return stored;
    var list = readJobsCache();
    return list.length ? list[0] : null;
  }

  function rememberJob(job) {
    writeJSON(JOB_KEY, job);
    var list = readJobsCache().filter(function (item) {
      return !(item.id && job.id && item.id === job.id);
    });
    list.unshift(job);
    writeJSON(JOBS_KEY, list.slice(0, 20));
    aiNewsHistory = list;
    historyLoaded = true;
    paintHistoryCounts(list.length);
    renderHistoryPane(list);
  }

  /* ============= F. RESULTS — #view-ai-news-results ====================== */

  /* Canonical Lead Scraper ring: r=58 inside a 140×140 viewBox. */
  var RING_CIRCUMFERENCE = 2 * Math.PI * 58;

  function platformClass(platform) {
    var key = String(platform || '').toLowerCase();
    if (key.indexOf('reddit') !== -1) return 'is-reddit';
    if (key.indexOf('hacker') !== -1 || key.indexOf('hn') === 0) return 'is-hn';
    if (key.indexOf('youtube') !== -1) return 'is-youtube';
    if (key.indexOf('x') === 0 || key.indexOf('twitter') !== -1) return 'is-x';
    if (key.indexOf('news') !== -1) return 'is-news';
    return 'is-web';
  }

  function newsCardHtml(item) {
    var link = item.url
      ? '<a class="ain-source-link" href="' + esc(item.url) +
        '" target="_blank" rel="noopener noreferrer">Read Source ↗</a>'
      : '<span class="ain-source-missing">Source link pending</span>';
    return (
      '<article class="ain-news-card">' +
      '<div class="ain-news-top">' +
      '<span class="ain-platform ' + platformClass(item.platform) + '">' + esc(item.platform) + '</span>' +
      '<span class="ain-cat">' + esc(item.category) + '</span>' +
      '</div>' +
      '<h3 class="ain-news-headline">' + esc(item.headline) + '</h3>' +
      '<p class="ain-news-summary">' + esc(item.summary) + '</p>' +
      '<div class="ain-takeaway"><span>Key takeaway</span><p>' + esc(item.takeaway) + '</p></div>' +
      link +
      '</article>'
    );
  }

  function renderAiNewsResults(data) {
    var view = $('#view-ai-news-results');
    if (!view) return;

    var job = null;
    if (data && typeof data === 'object') {
      var incoming = data.id || data.display_id || data.display ? data : extractJob(data);
      job = normalizeJob(incoming);
    }
    if (!job || (!job.id && !job.news.length)) job = currentJob();

    var empty = $('#ainEmpty');
    var main = $('#ainMain');

    if (!job) {
      if (empty) empty.hidden = false;
      if (main) main.hidden = true;
      return;
    }
    if (empty) empty.hidden = true;
    if (main) main.hidden = false;

    var total = Number(job.durationDays) || TOTAL_DAYS;
    var daysSent = Math.max(1, Math.min(total, Number(job.daysSent) || 1));
    var active = job.status === 'active';
    var statusText = active
      ? 'Day ' + daysSent + ' of ' + total + ' · Active'
      : 'Completed · ' + formatDate(job.expiresAt);

    var headerId = $('#ainHeaderId');
    if (headerId) headerId.textContent = briefRef(job);
    var headerStatus = $('#ainHeaderStatus');
    if (headerStatus) {
      headerStatus.textContent = statusText;
      headerStatus.className = 'hist-badge ' + (active ? 'ok' : 'muted');
    }
    var headerSub = $('#ainHeaderSub');
    if (headerSub) {
      headerSub.textContent =
        job.itemsPerDay + ' news items per day for ' + total + ' days · ' +
        job.keywords.join(' · ');
    }

    /* --- Canonical dark-glass ring card (matches #view-scraper-results) */
    var percent = Math.max(4, Math.min(100, (daysSent / total) * 100));
    var ringFill = $('#ainRingFill');
    if (ringFill) {
      ringFill.setAttribute('stroke-dasharray', RING_CIRCUMFERENCE.toFixed(2));
      ringFill.setAttribute(
        'stroke-dashoffset',
        (RING_CIRCUMFERENCE - (RING_CIRCUMFERENCE * percent) / 100).toFixed(2)
      );
    }
    var ringCard = $('#ainRingCard');
    if (ringCard) ringCard.classList.toggle('is-complete', !active);
    var ringLabel = $('#ainRingLabel');
    if (ringLabel) ringLabel.textContent = 'Day ' + daysSent;
    var ringSub = $('#ainRingSub');
    if (ringSub) ringSub.textContent = 'of ' + total;

    var statusTitle = $('#ainStatusTitle');
    if (statusTitle) {
      statusTitle.textContent = active
        ? 'Active · Day ' + daysSent + ' of ' + total
        : 'Complete · ' + formatDate(job.expiresAt);
    }
    var ringNote = $('#ainRingNote');
    if (ringNote) {
      ringNote.textContent =
        briefRef(job) + ' · ' + job.itemsPerDay + ' news / day · 07:00 MYT';
    }

    /* --- Summary rows ---------------------------------------------- */
    var summary = $('#ainJobSummary');
    if (summary) {
      var keywordBadges = job.keywords
        .map(function (keyword) {
          return '<span class="gold-mini-badge">' + esc(keyword) + '</span>';
        })
        .join('');
      var sourceBadges = job.sources
        .map(function (id) {
          return '<span class="gold-mini-badge">' + esc(sourceLabel(id)) + '</span>';
        })
        .join('');
      summary.innerHTML =
        '<div class="summary-row"><dt>Brief ID</dt><dd><code>' + esc(briefRef(job)) + '</code></dd></div>' +
        '<div class="summary-row"><dt>Keywords</dt><dd>' + keywordBadges + '</dd></div>' +
        '<div class="summary-row"><dt>Sources</dt><dd>' + sourceBadges + '</dd></div>' +
        '<div class="summary-row"><dt>Schedule</dt><dd>Daily 07:00 AM MYT · 5 days</dd></div>' +
        '<div class="summary-row"><dt>News per day</dt><dd><strong>' +
        esc(job.itemsPerDay) + ' items</strong></dd></div>' +
        '<div class="summary-row"><dt>Active Until</dt><dd><strong>' +
        esc(formatDate(job.expiresAt)) + '</strong></dd></div>' +
        '<div class="summary-row"><dt>Credits Used</dt><dd><strong>' +
        esc(job.credits) + ' credit' + (Number(job.credits) === 1 ? '' : 's') +
        '</strong></dd></div>';
    }
    var meta = $('#ainJobMeta');
    if (meta) {
      meta.textContent =
        job.itemsPerDay + ' news items/day · ' + daysSent + ' / ' + total + ' days sent · ' +
        job.sources.length + ' source' + (job.sources.length === 1 ? '' : 's');
    }

    /* --- News cards ------------------------------------------------- */
    var grid = $('#ainNewsGrid');
    if (grid) {
      grid.innerHTML = job.news.length
        ? job.news.map(newsCardHtml).join('')
        : '<article class="ain-news-card ain-news-empty">' +
          '<h3 class="ain-news-headline">Your Day-1 brief is being generated</h3>' +
          '<p class="ain-news-summary">Grounded picks for ' + esc(job.keywords.join(', ')) +
          ' will appear here and in your 07:00 MYT email.</p>' +
          '</article>';
    }
    var newsPill = $('#ainNewsPill');
    if (newsPill) {
      newsPill.textContent = job.news.length + ' item' + (job.news.length === 1 ? '' : 's');
    }
  }

  window.renderAiNewsResults = renderAiNewsResults;

  /* ============ G. HISTORY — #plans / #historyAiNews ==================== */

  function extractJobs(body) {
    if (!body || typeof body !== 'object') return [];
    var source =
      body.data && typeof body.data === 'object' && !Array.isArray(body.data)
        ? body.data
        : body;
    var keys = ['social_radar', 'social_radars', 'ai_news', 'ai_news_jobs', 'social_news'];
    var list = [];
    for (var i = 0; i < keys.length; i += 1) {
      if (Array.isArray(source[keys[i]])) {
        list = source[keys[i]];
        break;
      }
    }
    if (!list.length && Array.isArray(body.social_radar)) list = body.social_radar;
    if (!list.length && Array.isArray(source.history)) {
      list = source.history.filter(function (item) {
        var kind = String(
          (item && (item.agent || item.agent_id || item.type || item.kind)) || ''
        ).toLowerCase();
        return kind.indexOf('news') !== -1 || kind.indexOf('social') !== -1;
      });
    }
    return list.map(function (item) {
      return normalizeJob(item);
    });
  }

  function paintHistoryCounts(count) {
    $$('[data-hist-count-label="ainews"]').forEach(function (el) {
      el.textContent = count + ' brief' + (count === 1 ? '' : 's');
    });
  }

  function renderHistoryCard(job) {
    var active = job.status === 'active';
    var total = Number(job.durationDays) || TOTAL_DAYS;
    var sent = Math.max(1, Math.min(total, Number(job.daysSent) || 1));
    var percent = Math.max(4, Math.min(100, (sent / total) * 100));
    var keywordPills = job.keywords
      .map(function (keyword) {
        return '<span class="gold-mini-badge">' + esc(keyword) + '</span>';
      })
      .join('');
    var key = job.id || briefRef(job);

    return (
      '<article class="hist-card">' +
      '<div class="hist-card-top">' +
      '<strong>AI News Agent</strong>' +
      '<span class="hist-id">' + esc(briefRef(job)) + '</span>' +
      '<span class="hist-badge ' + (active ? 'ok' : 'muted') + '">' +
      (active ? 'Active' : 'Completed') +
      '</span>' +
      '</div>' +
      '<p class="hist-sub">' + job.credits + ' credit' + (Number(job.credits) === 1 ? '' : 's') +
      ' · ' + job.itemsPerDay + ' news/day · 5 days · 07:00 MYT</p>' +
      '<div class="hist-trading">' +
      '<span class="hist-trading-label"><strong>' + sent + ' / ' + total + '</strong> days sent</span>' +
      '<span class="hist-badge ' + (active ? 'ok' : 'muted') + '">' +
      (active ? '07:00 MYT daily' : 'Ended ' + esc(formatDate(job.expiresAt))) +
      '</span>' +
      '</div>' +
      '<div class="watch-progress"><span style="width:' + percent + '%"></span></div>' +
      '<div class="gold-country-badges">' + keywordPills + '</div>' +
      '<dl class="hist-meta">' +
      '<div><dt>Sources</dt><dd>' +
      esc(job.sources.map(sourceLabel).join(' · ')) + '</dd></div>' +
      '<div><dt>News per day</dt><dd>' + job.itemsPerDay + '</dd></div>' +
      '<div><dt>Credits used</dt><dd>' + job.credits + '</dd></div>' +
      '<div><dt>Brief ID</dt><dd><code>' + esc(briefRef(job)) + '</code></dd></div>' +
      '</dl>' +
      '<div class="hist-actions">' +
      '<button type="button" class="btn btn-primary btn-sm" data-ain-view="' +
      esc(key) + '">View Brief</button>' +
      '</div>' +
      '</article>'
    );
  }

  function renderHistoryPane(jobs) {
    var pane = $('#historyAiNews');
    if (!pane) return;

    if (!readToken()) {
      pane.innerHTML =
        '<div class="hist-empty">' +
        '<p class="empty-note">Log in to view your AI News briefs.</p>' +
        '<button type="button" class="btn btn-primary btn-sm" data-history-login>Log in</button>' +
        '</div>';
      paintHistoryCounts(0);
      return;
    }

    if (!jobs.length) {
      pane.innerHTML =
        '<div class="hist-empty">' +
        '<p class="empty-note">No AI News briefs yet. Track Claude, Codex, Kimi, Cowork and LLM chatter across Reddit, Hacker News, YouTube and AI news.</p>' +
        '<button type="button" class="btn btn-primary btn-sm" data-open-ainews>Configure AI News Agent →</button>' +
        '</div>';
      paintHistoryCounts(0);
      return;
    }

    pane.innerHTML = '<div class="hist-list">' + jobs.map(renderHistoryCard).join('') + '</div>';
    paintHistoryCounts(jobs.length);
  }

  window.renderAiNewsHistory = function (body) {
    historyLoading = false;
    historyLoaded = true;

    if (body === null || body === undefined) {
      renderHistoryPane([]);
      return;
    }

    var jobs = extractJobs(body);
    var cached = readJobsCache();
    cached.forEach(function (job) {
      var duplicate = jobs.some(function (item) {
        return item.id && job.id && item.id === job.id;
      });
      if (!duplicate) jobs.push(job);
    });
    jobs.sort(function (a, b) {
      return new Date(b.startedAt || 0).getTime() - new Date(a.startedAt || 0).getTime();
    });

    aiNewsHistory = jobs;
    renderHistoryPane(jobs);
  };

  function fetchAiNewsHistory() {
    if (historyLoading || historyLoaded) return;
    var token = readToken();
    if (!token) {
      renderHistoryPane([]);
      return;
    }
    historyLoading = true;
    fetch(HISTORY_URL, { method: 'GET', headers: { Authorization: 'Bearer ' + token } })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (body) {
        window.renderAiNewsHistory(body);
      })
      .catch(function () {
        historyLoading = false;
        var pane = $('#historyAiNews');
        if (pane && !aiNewsHistory.length) {
          pane.innerHTML =
            '<div class="hist-empty">' +
            '<p class="empty-note">Could not load your AI News briefs right now. ' +
            '<button type="button" class="btn btn-ghost btn-sm" id="ainHistoryRetry">Try again</button></p>' +
            '</div>';
          var retry = $('#ainHistoryRetry');
          if (retry) {
            retry.addEventListener('click', function () {
              historyLoading = false;
              fetchAiNewsHistory();
            });
          }
        }
      });
  }

  function ensureHistory() {
    if (!readToken()) {
      renderHistoryPane([]);
      return;
    }
    if (historyLoaded) {
      renderHistoryPane(aiNewsHistory);
      return;
    }
    if (historyLoading) return;
    /* Give app.js' own /account/history fetch a moment to forward its payload. */
    window.setTimeout(function () {
      if (!historyLoaded) fetchAiNewsHistory();
    }, 600);
  }

  /* ======================= H. ROUTING & LISTENERS ======================== */

  function currentRoute() {
    return String(window.location.hash || '')
      .replace(/^#\/?/, '')
      .split('?')[0]
      .toLowerCase();
  }

  function onRoute() {
    var route = currentRoute();
    if (route === 'ai-news-results') renderAiNewsResults();
    if (route === 'plans') ensureHistory();
  }

  function findJobByKey(key) {
    var list = aiNewsHistory.length ? aiNewsHistory : readJobsCache();
    for (var i = 0; i < list.length; i += 1) {
      var job = list[i];
      if (job.id === key || briefRef(job) === key) return job;
    }
    var current = currentJob();
    if (current && (current.id === key || briefRef(current) === key)) return current;
    return null;
  }

  function onDocumentClick(event) {
    var target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    /* Guarded launcher for [data-open-ainews] buttons rendered by this module
       (history empty state). The #agents card CTA opens the modal inline. */
    var opener = target.closest('[data-open-ainews]');
    if (opener) {
      event.preventDefault();
      if (window.openAiNewsModal) window.openAiNewsModal();
      return;
    }

    var viewBtn = target.closest('[data-ain-view]');
    if (viewBtn) {
      var job = findJobByKey(viewBtn.getAttribute('data-ain-view'));
      if (job) {
        writeJSON(JOB_KEY, job);
        if (currentRoute() === 'ai-news-results') {
          renderAiNewsResults(job);
        } else {
          window.location.hash = '#ai-news-results';
        }
      }
      return;
    }

    var loginBtn = target.closest('[data-history-login]');
    if (loginBtn && loginBtn.closest('#historyAiNews')) {
      var trigger = $('[data-auth-open="login"]');
      if (trigger) trigger.click();
    }
  }

  function init() {
    document.addEventListener('click', onDocumentClick, false);
    window.addEventListener('hashchange', onRoute, false);
    paintHistoryCounts(readJobsCache().length);
    onRoute();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
