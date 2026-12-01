/* ============================================================================
   LiteWork — Account Settings page (#account / #view-account)
   ----------------------------------------------------------------------------
   Standalone module loaded after app.js. Uses window.__LW + window.CONFIG and
   renders a full page with a sticky Profile / Security / Activity sidebar.

   IMPORTANT: Active Sessions are read from GET /auth/me (active_sessions and
   last_login_at). This module never calls the old nonexistent
   /account/sessions endpoint, which caused "Failed to fetch".
   ========================================================================== */
(function () {
  'use strict';

  var LW = window.__LW;
  var CFG = window.CONFIG || {};
  if (!LW) return;

  var API_BASE = String(LW.API_BASE || CFG.API_BASE || '').replace(/\/+$/, '');
  var ME_URL = API_BASE + '/auth/me';
  var AVATAR_URL = API_BASE + '/account/avatar';
  var CHANGE_PASSWORD_URL =
    CFG.changePasswordUrl ||
    CFG.AUTH_CHANGE_PASSWORD_URL ||
    API_BASE + '/auth/change-password';
  var LOGOUT_ALL_URL =
    CFG.logoutAllUrl || CFG.AUTH_LOGOUT_ALL_URL || API_BASE + '/auth/logout-all';
  var UPDATE_PROFILE_URL = CFG.updateProfileUrl || API_BASE + '/account/profile';
  var HISTORY_URL = API_BASE + '/account/history';
  var TAB_KEY = 'lw_account_tab_v1';
  var ACTIVITY_PAGE_SIZE = 5;

  var AVATARS =
    LW.AVATARS && LW.AVATARS.length
      ? LW.AVATARS
      : [
          { id: 'mochi-circle', label: 'Mochi' },
          { id: 'boba-squircle', label: 'Boba' },
          { id: 'star-puff', label: 'Star Puff' },
          { id: 'hex-bot', label: 'Hex Bot' },
          { id: 'cloud-cat', label: 'Cloud Cat' }
        ];

  var PASSWORD_RULES = [
    { id: 'length', label: 'At least 8 characters', test: function (v) { return String(v).length >= 8; } },
    { id: 'upper', label: 'At least 1 uppercase letter (A-Z)', test: function (v) { return /[A-Z]/.test(String(v)); } },
    { id: 'lower', label: 'At least 1 lowercase letter (a-z)', test: function (v) { return /[a-z]/.test(String(v)); } },
    { id: 'number', label: 'At least 1 number (0-9)', test: function (v) { return /[0-9]/.test(String(v)); } }
  ];

  var TAB_ICONS = {
    profile:
      '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"/><path d="M5.2 20c.6-3.5 3.2-5.6 6.8-5.6s6.2 2.1 6.8 5.6"/></svg>',
    security:
      '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4.8 6v5.1c0 4.5 3 8.1 7.2 9.9 4.2-1.8 7.2-5.4 7.2-9.9V6L12 3Z"/><path d="m9 12 2.1 2.1L15.3 10"/></svg>',
    activity:
      '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5"/><path d="M4 19h16"/><path d="m7 15 3.2-3.6 3 2.2L20 7"/></svg>',
    billing:
      '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18"/><path d="M7 15h4"/></svg>'
  };

  var TABS = [
    { id: 'profile', label: 'Profile', hint: 'Avatar, name & wallet' },
    { id: 'security', label: 'Security', hint: 'Sessions & password' },
    { id: 'activity', label: 'Activity', hint: 'Runs & watches' },
    { id: 'billing', label: 'Billing', hint: 'Top-ups & USD receipts' }
  ];

  var JOB_LABELS = [
    ['scraperJob', 'B2B Lead Scraper'],
    ['invoiceJob', 'Invoice OCR'],
    ['enricherJob', 'Website & Email Lead Enricher'],
    ['reviewJob', 'Competitor Review Miner'],
    ['propertyJob', 'Property Deal Sniper'],
    ['trackerJob', 'Competitor Change Tracker'],
    ['watchdogJob', 'Website Watchdog'],
    ['dividendJob', 'Dividend & Ex-Date Radar']
  ];

  /* Exact history keys consumed by app.js renderHistory()/paintHistory().
     Keep aliases in the same order so Account → Activity matches My Activity. */
  var WORKER_HISTORY_KEYS = [
    {
      name: 'Stock Brief',
      keys: [
        'stock_brief',
        'stock_briefs',
        'subscriptions',
        'stock_subscriptions',
        'stock_history',
        'briefs',
        'stock'
      ]
    },
    {
      name: 'B2B Lead Scraper',
      keys: [
        'b2b_lead_scraper',
        'jobs',
        'scraper_jobs',
        'lead_jobs',
        'b2b',
        'b2b_jobs',
        'scrapes'
      ]
    },
    {
      name: 'Invoice OCR',
      keys: ['invoice_ocr', 'invoice_jobs', 'invoice_history', 'invoices', 'invoice']
    },
    {
      name: 'Website & Email Lead Enricher',
      keys: [
        'lead_enricher',
        'lead_enricher_jobs',
        'enricher_jobs',
        'enricher',
        'enrichment_jobs'
      ]
    },
    {
      name: 'Competitor Review Miner',
      keys: [
        'review_miner',
        'review_miner_jobs',
        'review_jobs',
        'review',
        'battlecards'
      ]
    },
    {
      name: 'Property Deal Sniper',
      keys: [
        'property_scout',
        'property_scout_jobs',
        'property_jobs',
        'property',
        'deals'
      ]
    },
    {
      name: 'Competitor Change Tracker',
      keys: [
        'competitor_tracker',
        'competitor_tracker_jobs',
        'competitor_trackers',
        'tracker_jobs',
        'tracker',
        'watches'
      ]
    },
    {
      name: 'Website Watchdog',
      keys: [
        'site_watchdog',
        'site_watchdogs',
        'website_watchdog',
        'watchdog_jobs',
        'watchdog'
      ]
    },
    {
      name: 'Dividend & Ex-Date Radar',
      keys: ['dividend_radar', 'dividend_radars', 'dividend_jobs', 'dividends']
    },
    { name: 'Gold Price & News Brief', keys: ['gold_tracker'] },
    { name: 'Audio-to-Intel', keys: ['audio_intel'] },
    { name: 'Packaging & Shelf QC', keys: ['packaging_qc'] },
    { name: 'Shopee Price Radar', keys: ['shopee_radar'] },
    {
      name: 'AI News Agent',
      keys: ['social_radar', 'social_radars', 'ai_news', 'ai_news_jobs']
    },
    {
      name: 'Smart Job & Freelance Gig Match Radar',
      keys: ['job_radar', 'job_radars', 'job_radar_jobs']
    }
  ];

  var state = {
    data: null,
    tab: 'profile',
    loading: false,
    error: '',
    avatarId: 'mochi-circle',
    requestSeq: 0,
    historyItems: [],
    historyLoading: false,
    historyError: '',
    historyLoaded: false,
    historyRequestSeq: 0,
    activityFilter: 'all',
    activityFrom: '',
    activityTo: '',
    activityPage: 1
  };

  /* ---------------------------------------------------------------- helpers */
  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function esc(value) {
    if (LW.escapeHtml) return LW.escapeHtml(String(value == null ? '' : value));
    var amp = String.fromCharCode(38);
    return String(value == null ? '' : value)
      .replace(/&/g, amp + 'amp;')
      .replace(/</g, amp + 'lt;')
      .replace(/>/g, amp + 'gt;')
      .replace(/"/g, amp + 'quot;');
  }

  function toast(message, tone) {
    if (LW.toast) LW.toast(message, tone || 'info');
  }

  function readJson(response) {
    try {
      return response.json().catch(function () {
        return null;
      });
    } catch (err) {
      return Promise.resolve(null);
    }
  }

  function toNumber(value) {
    if (value === null || value === undefined || value === '') return null;
    var n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  }

  function truthy(value) {
    return (
      value === true ||
      value === 1 ||
      String(value).toLowerCase() === 'true' ||
      String(value).toLowerCase() === 'verified' ||
      String(value) === '1'
    );
  }

  function normalizeAvatarId(id) {
    var raw = String(id || '');
    for (var i = 0; i < AVATARS.length; i += 1) {
      if (AVATARS[i].id === raw) return raw;
    }
    return AVATARS[0] ? AVATARS[0].id : 'mochi-circle';
  }

  function avatarMarkup(id, sizeClass) {
    var safe = normalizeAvatarId(id);
    if (LW.avatarMarkup) return LW.avatarMarkup(safe, sizeClass);
    var label = 'A';
    for (var i = 0; i < AVATARS.length; i += 1) {
      if (AVATARS[i].id === safe) label = String(AVATARS[i].label || 'A').charAt(0);
    }
    return '<span class="account-avatar-fallback">' + esc(label) + '</span>';
  }

  function formatDate(value) {
    if (!value) return '—';
    var date = new Date(value);
    if (isNaN(date.getTime())) return String(value);
    try {
      return date.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (err) {
      return date.toLocaleString();
    }
  }

  function requestError(response, body, fallback) {
    var err = new Error(fallback || 'Request failed');
    err.status = response ? response.status : 0;
    err.body = body || null;
    return err;
  }

  function friendlyError(err) {
    if (err && err.status === 401) {
      return 'Your session expired. Please log in again.';
    }
    if (err && (err.status === 404 || err.status === 405 || err.status === 501)) {
      return 'This account feature is not available yet.';
    }
    if (err && err.status === 429) {
      return 'Too many attempts. Please wait a moment and try again.';
    }
    if (err && err.name === 'AbortError') {
      return 'The request timed out. Check your connection and try again.';
    }
    var body = err && err.body ? err.body : {};
    var serverMessage =
      typeof body.error === 'string'
        ? body.error
        : typeof body.message === 'string'
        ? body.message
        : '';
    if (serverMessage) return serverMessage;
    if (err && err.message && err.message !== 'Failed to fetch') return err.message;
    return 'We could not reach the account service. Check your connection and try again.';
  }

  function setError(el, message) {
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
    el.style.display = message ? 'block' : 'none';
  }

  function deviceFingerprint() {
    try {
      return LW.getDeviceFingerprint ? LW.getDeviceFingerprint() : '';
    } catch (err) {
      return '';
    }
  }

  function readTab() {
    try {
      var saved = window.localStorage.getItem(TAB_KEY);
      for (var i = 0; i < TABS.length; i += 1) {
        if (TABS[i].id === saved) return saved;
      }
    } catch (err) {
      /* ignore */
    }
    return 'profile';
  }

  function saveTab(tab) {
    try {
      window.localStorage.setItem(TAB_KEY, tab);
    } catch (err) {
      /* ignore */
    }
  }

  /* ------------------------------------------------------------ data model */
  function normalizeMe(body) {
    var b = body && typeof body === 'object' ? body : {};
    var data = b.data && typeof b.data === 'object' ? b.data : {};
    var rawUser =
      b.user && typeof b.user === 'object'
        ? b.user
        : data.user && typeof data.user === 'object'
        ? data.user
        : {};
    var src = Object.assign({}, data, rawUser, b);

    function pick(keys) {
      for (var i = 0; i < keys.length; i += 1) {
        var value = src[keys[i]];
        if (value !== undefined && value !== null && value !== '') return value;
      }
      return undefined;
    }

    var credits = toNumber(pick(['remaining_credits', 'credits', 'balance', 'credit_balance']));
    if (credits === null) credits = toNumber(LW.credits);
    if (credits === null) credits = 0;

    var verifiedRaw = pick(['email_verified', 'emailVerified', 'verified', 'is_verified']);
    var emailVerified = verifiedRaw === undefined ? true : truthy(verifiedRaw);

    var providerRaw = pick([
      'provider',
      'auth_provider',
      'sign_in_method',
      'signInMethod',
      'auth_type',
      'login_method'
    ]);
    var provider = String(providerRaw || '').toLowerCase();

    var hasPasswordRaw = pick(['has_password', 'password_enabled', 'hasPassword']);
    var hasPassword =
      hasPasswordRaw === undefined ? !/google|oauth|sso/.test(provider) : truthy(hasPasswordRaw);

    var signInMethod =
      /google/i.test(provider) || hasPassword === false
        ? 'Google Sign-In'
        : 'Email & Password';

    var recentRaw = pick(['recent_activity', 'recentActivity', 'activity']);
    var runsRaw = pick([
      'runs',
      'executions',
      'activity_history',
      'activityHistory',
      'run_history',
      'history'
    ]);
    var billingRaw = pick([
      'billing_history',
      'billingHistory',
      'topup_history',
      'top_up_history',
      'topups',
      'top_ups',
      'payments',
      'orders'
    ]);

    return {
      id: String(pick(['id', 'user_id']) || ''),
      email: String(pick(['email']) || ''),
      name: String(pick(['name', 'display_name', 'full_name']) || ''),
      avatar_id: normalizeAvatarId(pick(['avatar_id', 'avatar'])),
      credits: credits,
      email_verified: emailVerified,
      has_password: hasPassword,
      sign_in_method: signInMethod,
      provider: providerRaw || '',
      active_sessions: toNumber(
        pick(['active_sessions', 'activeSessions', 'session_count', 'sessions_count'])
      ),
      last_login_at: pick(['last_login_at', 'last_login', 'lastLoginAt', 'last_sign_in_at']) || '',
      active_watches: toNumber(pick(['active_watches', 'activeWatches', 'active_watch_count'])),
      total_runs: toNumber(pick(['total_runs', 'totalRuns', 'runs_total'])),
      recent_activity: Array.isArray(recentRaw) ? recentRaw : [],
      runs: Array.isArray(runsRaw) ? runsRaw : [],
      billing_history: Array.isArray(billingRaw) ? billingRaw : []
    };
  }

  function displayName(data) {
    if (data.name) return data.name;
    if (LW.displayUserName && LW.user) return LW.displayUserName(LW.user);
    var email = String(data.email || '');
    return email ? email.split('@')[0] : 'Account';
  }

  function statusTone(status) {
    var s = String(status || '').toLowerCase();
    if (
      s === 'running' ||
      s === 'queued' ||
      s === 'starting' ||
      s === 'pending' ||
      s === 'active' ||
      s === 'processing'
    ) {
      return 'is-active';
    }
    if (s === 'completed' || s === 'complete' || s === 'success' || s === 'done') {
      return 'is-done';
    }
    if (s === 'failed' || s === 'error' || s === 'cancelled' || s === 'canceled') {
      return 'is-failed';
    }
    return 'is-neutral';
  }

  function statusLabel(status) {
    var s = String(status || '').replace(/_/g, ' ').trim();
    if (!s) return 'Activity';
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function parseDateMs(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    var ms = new Date(value).getTime();
    return Number.isFinite(ms) ? ms : null;
  }

  function startOfDayMs(date) {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      0,
      0,
      0,
      0
    ).getTime();
  }

  function endOfDayMs(date) {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      23,
      59,
      59,
      999
    ).getTime();
  }

  function compactRecentFromState() {
    var s = LW.state || {};
    var items = [];

    JOB_LABELS.forEach(function (entry) {
      var job = s[entry[0]];
      if (!job || typeof job !== 'object') return;
      if (!job.job_id && !job.status) return;
      items.push({
        id: job.job_id || job.run_id || '',
        display_id: job.job_id || job.run_id || '',
        worker_name: entry[1],
        title: entry[1],
        detail: job.file_name || job.url || job.website || job.email || '',
        status: job.status || job.state || 'queued',
        at:
          job.completed_at ||
          job.finished_at ||
          job.updated_at ||
          job.created_at ||
          job.started_at ||
          ''
      });
    });

    return items;
  }

  var WORKER_NAME_MAP = {
    stock: 'Stock Brief',
    stock_brief: 'Stock Brief',
    stock_briefs: 'Stock Brief',
    subscriptions: 'Stock Brief',
    b2b: 'B2B Lead Scraper',
    b2b_lead_scraper: 'B2B Lead Scraper',
    jobs: 'B2B Lead Scraper',
    scraper: 'B2B Lead Scraper',
    lead_scraper: 'B2B Lead Scraper',
    invoice: 'Invoice OCR',
    invoice_ocr: 'Invoice OCR',
    enricher: 'Website & Email Lead Enricher',
    lead_enricher: 'Website & Email Lead Enricher',
    enrichment: 'Website & Email Lead Enricher',
    review: 'Competitor Review Miner',
    review_miner: 'Competitor Review Miner',
    property: 'Property Deal Sniper',
    property_scout: 'Property Deal Sniper',
    tracker: 'Competitor Change Tracker',
    competitor_tracker: 'Competitor Change Tracker',
    watchdog: 'Website Watchdog',
    site_watchdog: 'Website Watchdog',
    dividend: 'Dividend & Ex-Date Radar',
    dividend_radar: 'Dividend & Ex-Date Radar',
    gold: 'Gold Price & News Brief',
    gold_tracker: 'Gold Price & News Brief',
    audio: 'Audio-to-Intel',
    audio_intel: 'Audio-to-Intel',
    packaging: 'Packaging & Shelf QC',
    packaging_qc: 'Packaging & Shelf QC',
    shopee: 'Shopee Price Radar',
    shopee_radar: 'Shopee Price Radar',
    ainews: 'AI News Agent',
    ai_news: 'AI News Agent',
    ai_news_agent: 'AI News Agent',
    social: 'AI News Agent',
    social_radar: 'AI News Agent',
    social_radars: 'AI News Agent',
    job: 'Smart Job & Freelance Gig Match Radar',
    job_radar: 'Smart Job & Freelance Gig Match Radar',
    job_radars: 'Smart Job & Freelance Gig Match Radar'
  };

  function stringValue(value) {
    if (Array.isArray(value)) return value.join(' · ');
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') return '';
    return String(value);
  }

  function canonicalWorkerName(raw, fallback) {
    var value = stringValue(raw || fallback || '');
    if (!value) return '';
    var key = value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return WORKER_NAME_MAP[key] || value;
  }

  function normalizeActivityRow(item, fallbackWorker) {
    if (typeof item === 'string') {
      return {
        id: '',
        display_id: '',
        worker_name: fallbackWorker || '',
        title: item,
        detail: '',
        subtitle: '',
        status: '',
        at: '',
        created_at: ''
      };
    }
    item = item || {};
    var worker = canonicalWorkerName(
      item.worker_name ||
        item.agent_name ||
        item.agent ||
        item.worker ||
        item.worker_id ||
        item.agent_id ||
        item.type ||
        item.kind,
      fallbackWorker
    );
    var displayId = stringValue(
      item.display_id || item.id || item.run_id || item.job_id || ''
    );
    var subtitle = stringValue(
      item.subtitle ||
        item.summary ||
        item.description ||
        item.detail ||
        item.message ||
        item.file_name ||
        item.url ||
        item.website ||
        item.tickers ||
        item.watchlist ||
        ''
    );
    var title =
      worker ||
      stringValue(item.title || item.label || item.name || item.action || 'LiteWork run');
    var at =
      item.created_at ||
      item.started_at ||
      item.updated_at ||
      item.completed_at ||
      item.timestamp ||
      item.at ||
      item.date ||
      '';

    var detailParts = [];
    if (displayId && displayId !== title && detailParts.indexOf(displayId) === -1) {
      detailParts.push(displayId);
    }
    if (subtitle && detailParts.indexOf(subtitle) === -1) detailParts.push(subtitle);

    return {
      id: displayId,
      display_id: displayId,
      worker_name: worker,
      title: title,
      detail: detailParts.join(' · '),
      subtitle: subtitle,
      status: stringValue(item.status || item.state || item.run_status || ''),
      at: at,
      created_at: at
    };
  }

  function activityKey(item) {
    if (item.display_id) {
      return 'd:' + String(item.worker_name || '') + '|' + String(item.display_id);
    }
    if (item.id) return 'i:' + String(item.id);
    return (
      's:' +
      String(item.worker_name || '') +
      '|' +
      String(item.title || '') +
      '|' +
      String(item.at || '') +
      '|' +
      String(item.detail || '')
    );
  }

  function dedupeAndSortActivity(items) {
    var seen = {};
    var unique = [];
    items.forEach(function (item) {
      if (!item) return;
      var key = activityKey(item);
      if (seen[key]) return;
      seen[key] = true;
      unique.push(item);
    });

    unique.sort(function (a, b) {
      var am = parseDateMs(a.at);
      var bm = parseDateMs(b.at);
      return (bm === null ? 0 : bm) - (am === null ? 0 : am);
    });

    return unique;
  }

  /* Mirrors app.js historySource(): unwrap { data: {...} } payloads. */
  function historySource(body) {
    if (
      body &&
      typeof body === 'object' &&
      body.data &&
      typeof body.data === 'object' &&
      !Array.isArray(body.data)
    ) {
      return body.data;
    }
    return body && typeof body === 'object' ? body : {};
  }

  /* Aggregate every exact array key that app.js paintHistory()/renderHistory()
     consumes for all 13 workers, plus combined history/records/runs/items. */
  function collectHistoryRuns(body) {
    var source = historySource(body);
    var groups = [];

    if (Array.isArray(body)) groups.push({ items: body, worker: '' });
    if (Array.isArray(source)) groups.push({ items: source, worker: '' });
    if (body && body.data && Array.isArray(body.data)) {
      groups.push({ items: body.data, worker: '' });
    }

    WORKER_HISTORY_KEYS.forEach(function (definition) {
      definition.keys.forEach(function (key) {
        if (Array.isArray(source[key])) {
          groups.push({ items: source[key], worker: definition.name });
        }
      });
    });

    ['history', 'records', 'runs', 'items'].forEach(function (key) {
      if (Array.isArray(source[key])) groups.push({ items: source[key], worker: '' });
    });

    var merged = [];
    groups.forEach(function (group) {
      group.items.forEach(function (item) {
        if (item) merged.push(normalizeActivityRow(item, group.worker));
      });
    });

    return dedupeAndSortActivity(merged);
  }

  /* Merge /auth/me recent+runs, the full /account/history payload, and local
     worker state. Pagination is applied later. */
  function activityItems(data) {
    var merged = [];

    function addRaw(list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (item) {
        if (item) merged.push(normalizeActivityRow(item));
      });
    }

    function addReady(list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (item) {
        if (item) merged.push(item);
      });
    }

    addRaw(data.recent_activity);
    addRaw(data.runs);
    addReady(state.historyItems);
    addRaw(compactRecentFromState());

    return dedupeAndSortActivity(merged);
  }

  function isActiveRun(item) {
    var s = String((item && item.status) || '').toLowerCase();
    if (/expired|completed|complete|ended|failed|error|cancelled|canceled|\bdone\b/.test(s)) {
      return false;
    }
    return /active|running|processing|queued|starting|pending|healthy|warning|\bdown\b|live|tracking|scheduled/.test(
      s
    );
  }

  function filterActivityByDate(items) {
    var mode = state.activityFilter;
    if (mode === 'all') return items.slice();

    var now = new Date();
    var nowMs = now.getTime();
    var fromMs = null;
    var toMs = null;

    if (mode === 'today') {
      fromMs = startOfDayMs(now);
      toMs = endOfDayMs(now);
    } else if (mode === '7') {
      fromMs = nowMs - 7 * 86400000;
      toMs = nowMs;
    } else if (mode === '30') {
      fromMs = nowMs - 30 * 86400000;
      toMs = nowMs;
    } else if (mode === 'custom') {
      if (state.activityFrom) {
        var from = new Date(state.activityFrom + 'T00:00:00');
        if (!isNaN(from.getTime())) fromMs = from.getTime();
      }
      if (state.activityTo) {
        var to = new Date(state.activityTo + 'T00:00:00');
        if (!isNaN(to.getTime())) toMs = endOfDayMs(to);
      }
    }

    if (fromMs === null && toMs === null) return items.slice();

    return items.filter(function (item) {
      var ms = parseDateMs(item.at);
      if (ms === null) return false;
      if (fromMs !== null && ms < fromMs) return false;
      if (toMs !== null && ms > toMs) return false;
      return true;
    });
  }

  function activityView(data) {
    var all = activityItems(data);
    var filtered = filterActivityByDate(all);
    var total = filtered.length;
    var totalPages = Math.max(1, Math.ceil(total / ACTIVITY_PAGE_SIZE));
    var page = Math.min(Math.max(1, Number(state.activityPage) || 1), totalPages);
    state.activityPage = page;

    var start = (page - 1) * ACTIVITY_PAGE_SIZE;
    var rows = filtered.slice(start, start + ACTIVITY_PAGE_SIZE);

    return {
      all: all,
      filtered: filtered,
      total: total,
      totalPages: totalPages,
      page: page,
      start: start,
      rows: rows,
      from: total ? start + 1 : 0,
      to: total ? start + rows.length : 0
    };
  }

  function summaryStats(data) {
    var merged = activityItems(data);
    var computedActive = merged.filter(isActiveRun).length;
    var fallbackActive =
      data.active_watches === null ? 0 : Number(data.active_watches) || 0;

    var totalRuns = merged.length;
    if (!state.historyLoaded && data.total_runs !== null) {
      totalRuns = Math.max(totalRuns, Number(data.total_runs) || 0);
    }

    return {
      activeWatches: computedActive > 0 ? computedActive : fallbackActive,
      totalRuns: totalRuns,
      credits: data.credits
    };
  }

  /* --------------------------------------------------------------- billing */
  function billingField(row, keys) {
    for (var i = 0; i < keys.length; i += 1) {
      var value = row[keys[i]];
      if (value !== undefined && value !== null && value !== '') return value;
    }
    return undefined;
  }

  function moneyNumber(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    var n = Number(String(value).replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? n : null;
  }

  function formatUsd(value, withSuffix) {
    var n = moneyNumber(value);
    var amount = n === null ? 0 : n;
    return '$' + amount.toFixed(2) + (withSuffix ? ' USD' : '');
  }

  function billingRows(data) {
    var source = Array.isArray(data.billing_history) ? data.billing_history : [];
    var rows = source
      .map(function (row) {
        row = row || {};
        var rawStatus = String(
          billingField(row, ['status', 'payment_status', 'state', 'paymentStatus']) || ''
        ).toLowerCase();
        var type = String(billingField(row, ['type', 'kind', 'category']) || '').toLowerCase();
        var isBonus =
          row.is_bonus === true ||
          row.bonus === true ||
          /bonus/.test(rawStatus) ||
          /bonus/.test(type);
        var isPending = /pending|processing|awaiting|unpaid/.test(rawStatus);
        var status = isBonus ? 'Bonus' : isPending ? 'Pending' : 'Paid';
        var tone = isBonus ? 'is-bonus' : isPending ? 'is-pending' : 'is-paid';
        var amount = moneyNumber(
          billingField(row, ['amount_usd', 'amount', 'total_usd', 'total', 'price', 'usd'])
        );
        var credits = toNumber(
          billingField(row, [
            'credits',
            'credits_granted',
            'credit_amount',
            'credits_added',
            'amount_credits'
          ])
        );
        var at =
          billingField(row, [
            'date',
            'paid_at',
            'created_at',
            'purchased_at',
            'processed_at',
            'timestamp'
          ]) || '';
        return {
          date: at,
          description:
            billingField(row, ['description', 'pack_name', 'pack', 'plan', 'title', 'name', 'product']) ||
            'Credit top-up',
          credits: credits === null ? 0 : credits,
          amount: amount,
          status: status,
          tone: tone
        };
      })
      .filter(function (row) {
        return !!row;
      });

    rows.sort(function (a, b) {
      var am = parseDateMs(a.date);
      var bm = parseDateMs(b.date);
      return (bm === null ? 0 : bm) - (am === null ? 0 : am);
    });

    return rows;
  }

  function billingTotal(rows) {
    var total = 0;
    rows.forEach(function (row) {
      if (row.status !== 'Pending' && typeof row.amount === 'number') {
        total += row.amount;
      }
    });
    return total;
  }

  /* -------------------------------------------------------------- markup */
  function verifiedBadge(data, compact) {
    var label = data.email_verified ? 'Verified' : 'Unverified';
    var cls = data.email_verified ? 'is-verified' : 'is-unverified';
    return (
      '<span class="account-badge ' +
      cls +
      (compact ? ' account-badge--compact' : '') +
      '">' +
      (data.email_verified ? '✓ ' : '! ') +
      esc(label) +
      '</span>'
    );
  }

  function tabButtonMarkup(tab) {
    var active = state.tab === tab.id;
    return (
      '<button type="button" class="account-tab' +
      (active ? ' is-active' : '') +
      '" role="tab" id="accountTab-' +
      tab.id +
      '" aria-controls="accountPanel-' +
      tab.id +
      '" aria-selected="' +
      (active ? 'true' : 'false') +
      '" data-account-tab="' +
      tab.id +
      '">' +
      '  <span class="account-tab-icon">' +
      TAB_ICONS[tab.id] +
      '</span>' +
      '  <span class="account-tab-copy">' +
      '    <strong>' +
      esc(tab.label) +
      '</strong>' +
      '    <span>' +
      esc(tab.hint) +
      '</span>' +
      '  </span>' +
      '</button>'
    );
  }

  function profileMarkup(data) {
    var name = displayName(data);
    var selectedId = state.avatarId;
    var avatarChoices = AVATARS.map(function (avatar) {
      var on = avatar.id === selectedId;
      return (
        '<button type="button" class="account-avatar-choice' +
        (on ? ' is-selected' : '') +
        '" data-account-avatar="' +
        esc(avatar.id) +
        '" aria-pressed="' +
        (on ? 'true' : 'false') +
        '">' +
        avatarMarkup(avatar.id, 'avatar--picker') +
        '<span>' +
        esc(avatar.label) +
        '</span>' +
        '</button>'
      );
    }).join('');

    return (
      '<div class="account-panel-head">' +
      '  <h2>Profile</h2>' +
      '  <p>Your public identity, sign-in method and live credit wallet.</p>' +
      '</div>' +
      '<div class="account-profile-grid">' +
      '  <section class="account-card account-profile-card">' +
      '    <div class="account-profile-hero">' +
      '      <div class="account-avatar-preview" id="accountAvatarPreview">' +
      avatarMarkup(selectedId, 'avatar--preview') +
      '      </div>' +
      '      <div class="account-profile-identity">' +
      '        <strong id="accountHeroName">' +
      esc(name) +
      '</strong>' +
      '        <span>' +
      esc(data.email || '—') +
      '</span>' +
      '        <div class="account-badge-row">' +
      verifiedBadge(data) +
      '<span class="account-badge is-neutral">' +
      esc(data.sign_in_method) +
      '</span>' +
      '        </div>' +
      '      </div>' +
      '    </div>' +
      '    <div class="account-field-list profile-summary-list">' +
      '      <div class="summary-row">' +
      '        <span class="summary-label">Display Name</span>' +
      '        <div class="summary-value" id="accountNameDisplay">' +
      '          <strong class="account-display-name" id="accountDisplayNameValue">' +
      esc(name) +
      '</strong>' +
      '        </div>' +
      '        <div class="summary-action" id="accountNameAction">' +
      '          <button type="button" class="account-inline-edit" id="accountNameEdit">Edit</button>' +
      '        </div>' +
      '        <div class="summary-value account-name-edit" id="accountNameEditor" hidden>' +
      '          <input type="text" id="accountNameInput" maxlength="60" autocomplete="name" aria-label="Display name" value="' +
      esc(name) +
      '" />' +
      '        </div>' +
      '        <div class="summary-action account-name-edit-actions" id="accountNameEditActions" hidden>' +
      '          <button type="button" class="btn btn-primary btn-sm" id="accountNameSave">Save</button>' +
      '          <button type="button" class="btn btn-ghost btn-sm" id="accountNameCancel">Cancel</button>' +
      '        </div>' +
      '      </div>' +
      '      <p class="form-error" id="accountNameError" role="alert" hidden></p>' +
      '      <div class="summary-row">' +
      '        <span class="summary-label">Email</span>' +
      '        <div class="summary-value summary-value--email">' +
      '          <strong>' +
      esc(data.email || '—') +
      '</strong>' +
      '        </div>' +
      '        <div class="summary-action">' +
      verifiedBadge(data, true) +
      '        </div>' +
      '      </div>' +
      '      <div class="summary-row">' +
      '        <span class="summary-label">Sign-in Method</span>' +
      '        <div class="summary-value"><strong>' +
      esc(data.sign_in_method) +
      '</strong></div>' +
      '      </div>' +
      '    </div>' +
      '  </section>' +

      '  <section class="account-card">' +
      '    <div class="account-card-head">' +
      '      <div><h3>Avatar</h3><p>Pick one of five animated badges — synced across devices.</p></div>' +
      '    </div>' +
      '    <div class="account-avatar-grid" id="accountAvatarGrid">' +
      avatarChoices +
      '    </div>' +
      '    <p class="form-error" id="accountAvatarError" role="alert" hidden></p>' +
      '    <div class="account-card-actions">' +
      '      <button type="button" class="btn btn-primary" id="accountAvatarSave">Save Avatar</button>' +
      '    </div>' +
      '  </section>' +
      '</div>' +

      '<section class="account-card account-wallet-card">' +
      '  <div class="account-wallet-copy">' +
      '    <span class="account-stat-label">Credit Balance</span>' +
      '    <strong class="account-wallet-value">' +
      esc(data.credits) +
      ' <small>credits</small></strong>' +
      '    <p>Credits never expire. Top up only when you need another run.</p>' +
      '  </div>' +
      '  <a class="btn btn-primary" href="#topup">Top Up Credits</a>' +
      '</section>'
    );
  }

  function passwordChecklistMarkup() {
    var items = PASSWORD_RULES.map(function (rule) {
      return (
        '<li class="is-bad" data-account-pw-rule="' +
        rule.id +
        '"><span class="pw-mark" aria-hidden="true">✗</span><span>' +
        esc(rule.label) +
        '</span></li>'
      );
    }).join('');
    return '<ul class="account-pw-checklist" id="accountPwChecklist" aria-live="polite">' + items + '</ul>';
  }

  function securityMarkup(data) {
    var sessionCount =
      data.active_sessions === null ? '—' : String(data.active_sessions);
    var lastLogin = data.last_login_at ? formatDate(data.last_login_at) : '—';

    var passwordCard = data.has_password
      ? '<form class="account-password-form" id="accountPasswordForm" novalidate>' +
        '  <label class="field"><span>Current password</span>' +
        '    <input type="password" id="accountCurrentPassword" autocomplete="current-password" placeholder="Your current password" required />' +
        '  </label>' +
        '  <label class="field"><span>New password</span>' +
        '    <input type="password" id="accountNewPassword" autocomplete="new-password" minlength="8" placeholder="At least 8 characters" required />' +
        '  </label>' +
        passwordChecklistMarkup() +
        '  <label class="field"><span>Confirm new password</span>' +
        '    <input type="password" id="accountConfirmPassword" autocomplete="new-password" placeholder="Repeat the new password" required />' +
        '  </label>' +
        '  <p class="form-error" id="accountPasswordError" role="alert" hidden></p>' +
        '  <div class="account-card-actions">' +
        '    <button type="submit" class="btn btn-primary" id="accountPasswordSubmit">Update Password</button>' +
        '  </div>' +
        '</form>'
      : '<div class="account-note">' +
        '<strong>Google account</strong>' +
        '<span>You sign in with Google — password login is not enabled on this account.</span>' +
        '</div>';

    return (
      '<div class="account-panel-head">' +
      '  <h2>Security</h2>' +
      '  <p>Sessions and password controls for your LiteWork account.</p>' +
      '</div>' +

      '<section class="account-card">' +
      '  <div class="account-card-head">' +
      '    <div><h3>Active Sessions</h3><p>Live session summary from your <code>/auth/me</code> profile.</p></div>' +
      '    <button type="button" class="btn btn-ghost btn-sm" id="accountRefreshSessions">Refresh</button>' +
      '  </div>' +
      '  <div class="account-session-grid">' +
      '    <div class="account-session-stat"><span>Active sessions</span><strong id="accountSessionCount">' +
      esc(sessionCount) +
      '</strong><small>Devices signed in</small></div>' +
      '    <div class="account-session-stat"><span>Last login</span><strong id="accountLastLogin">' +
      esc(lastLogin) +
      '</strong><small>Most recent sign-in</small></div>' +
      '  </div>' +
      '  <div class="account-inline-note">' +
      '    <span class="account-live-dot" aria-hidden="true"></span>' +
      '    <span>Session counts refresh directly from your account profile — no extra endpoint needed.</span>' +
      '  </div>' +
      '  <p class="form-error" id="accountLogoutError" role="alert" hidden></p>' +
      '  <div class="account-card-actions">' +
      '    <button type="button" class="btn btn-danger-outline btn-sm" id="accountLogoutAll">Log Out Other Devices</button>' +
      '  </div>' +
      '</section>' +

      '<section class="account-card">' +
      '  <div class="account-card-head">' +
      '    <div><h3>Change Password</h3><p>Use a strong password you do not reuse elsewhere.</p></div>' +
      '  </div>' +
      passwordCard +
      '</section>'
    );
  }

  function activityRowMarkup(item) {
    var tone = statusTone(item.status);
    return (
      '<div class="account-activity-row">' +
      '  <span class="account-activity-dot ' +
      tone +
      '" aria-hidden="true"></span>' +
      '  <div class="account-activity-copy">' +
      '    <strong>' +
      esc(item.title) +
      '</strong>' +
      (item.detail ? '<span>' + esc(item.detail) + '</span>' : '') +
      '  </div>' +
      '  <div class="account-activity-meta">' +
      (item.status
        ? '<span class="account-status ' + tone + '">' + esc(statusLabel(item.status)) + '</span>'
        : '') +
      (item.at ? '<span>' + esc(formatDate(item.at)) + '</span>' : '') +
      '  </div>' +
      '</div>'
    );
  }

  function activityFilterMarkup() {
    var presets = [
      ['all', 'All Dates'],
      ['today', 'Today'],
      ['7', 'Last 7 Days'],
      ['30', 'Last 30 Days']
    ];
    var pills = presets
      .map(function (preset) {
        var active = state.activityFilter === preset[0];
        return (
          '<button type="button" class="activity-filter-pill' +
          (active ? ' is-active' : '') +
          '" data-activity-filter="' +
          preset[0] +
          '" aria-pressed="' +
          (active ? 'true' : 'false') +
          '">' +
          esc(preset[1]) +
          '</button>'
        );
      })
      .join('');

    return (
      '<div class="activity-filter-bar">' +
      '  <div class="activity-filter-pills" role="group" aria-label="Filter activity by date">' +
      pills +
      '  </div>' +
      '  <div class="activity-date-range">' +
      '    <label><span>From</span><input type="date" id="accountActivityFrom" aria-label="From date" value="' +
      esc(state.activityFrom) +
      '" /></label>' +
      '    <label><span>To</span><input type="date" id="accountActivityTo" aria-label="To date" value="' +
      esc(state.activityTo) +
      '" /></label>' +
      '  </div>' +
      '</div>'
    );
  }

  function pageNumbers(current, total) {
    if (total <= 7) {
      var all = [];
      for (var i = 1; i <= total; i += 1) all.push(i);
      return all;
    }
    var pages = [1];
    var start = Math.max(2, current - 1);
    var end = Math.min(total - 1, current + 1);
    if (start > 2) pages.push('…');
    for (var p = start; p <= end; p += 1) pages.push(p);
    if (end < total - 1) pages.push('…');
    pages.push(total);
    return pages;
  }

  function activityPaginationMarkup(view) {
    var pageButtons = pageNumbers(view.page, view.totalPages)
      .map(function (page) {
        if (page === '…') {
          return '<span class="activity-page-ellipsis" aria-hidden="true">…</span>';
        }
        var active = page === view.page;
        return (
          '<button type="button" class="activity-page-btn' +
          (active ? ' is-active' : '') +
          '" data-activity-page="' +
          page +
          '" aria-current="' +
          (active ? 'page' : 'false') +
          '">' +
          page +
          '</button>'
        );
      })
      .join('');

    return (
      '<div class="activity-pagination">' +
      '  <span class="activity-pagination-summary">Showing ' +
      view.from +
      '–' +
      view.to +
      ' of ' +
      view.total +
      '</span>' +
      '  <span class="activity-pagination-divider" aria-hidden="true">|</span>' +
      '  <div class="activity-pagination-controls">' +
      '    <button type="button" class="activity-page-btn" data-activity-page="prev"' +
      (view.page <= 1 ? ' disabled' : '') +
      '>← Prev</button>' +
      pageButtons +
      '    <button type="button" class="activity-page-btn" data-activity-page="next"' +
      (view.page >= view.totalPages ? ' disabled' : '') +
      '>Next →</button>' +
      '  </div>' +
      '</div>'
    );
  }

  function activityMarkup(data) {
    var stats = summaryStats(data);
    var view = activityView(data);
    var list = view.rows.length
      ? view.rows.map(activityRowMarkup).join('')
      : '<div class="account-empty">' +
        (state.activityFilter === 'all'
          ? '<strong>No recent activity yet</strong>' +
            '<p>Run your first worker and your activity history will appear here.</p>' +
            '<a class="btn btn-primary btn-sm" href="#agents">Explore AI Agents</a>'
          : '<strong>No activity in this date range</strong>' +
            '<p>Try a wider range or switch back to All Dates.</p>') +
        '</div>';

    return (
      '<div class="account-panel-head">' +
      '  <h2>Activity</h2>' +
      '  <p>A quick overview of your watches, runs and remaining credits.</p>' +
      '</div>' +
      '<div class="account-stat-grid">' +
      '  <div class="account-stat-card"><span>Active Watches</span><strong>' +
      esc(stats.activeWatches) +
      '</strong><small>Live monitors</small></div>' +
      '  <div class="account-stat-card"><span>Total Runs</span><strong>' +
      esc(stats.totalRuns) +
      '</strong><small>Worker jobs</small></div>' +
      '  <div class="account-stat-card"><span>Credits Remaining</span><strong>' +
      esc(stats.credits) +
      '</strong><small>Ready to spend</small></div>' +
      '</div>' +
      '<section class="account-card">' +
      '  <div class="account-card-head">' +
      '    <div><h3>Recent Activity</h3><p>All executed runs, newest first.</p></div>' +
      '    <a class="btn btn-sm account-activity-open" href="#plans" id="accountOpenPlans">Open Full My Activity →</a>' +
      '  </div>' +
      activityFilterMarkup() +
      activityPaginationMarkup(view) +
      '  <div class="account-activity-list">' +
      list +
      '  </div>' +
      '</section>'
    );
  }

  function billingRowMarkup(row) {
    return (
      '<div class="billing-row" role="row">' +
      '  <span class="billing-cell billing-cell--date" role="cell" data-label="Date">' +
      esc(row.date ? formatDate(row.date) : '—') +
      '</span>' +
      '  <span class="billing-cell billing-cell--desc" role="cell" data-label="Description / Pack">' +
      esc(row.description) +
      '</span>' +
      '  <span class="billing-cell" role="cell" data-label="Credits">' +
      esc(row.credits) +
      '</span>' +
      '  <span class="billing-cell" role="cell" data-label="Amount (USD)">' +
      esc(formatUsd(row.amount)) +
      '</span>' +
      '  <span class="billing-cell" role="cell" data-label="Status">' +
      '<span class="account-status ' +
      row.tone +
      '">' +
      esc(row.status) +
      '</span></span>' +
      '</div>'
    );
  }

  function billingMarkup(data) {
    var rows = billingRows(data);
    var total = billingTotal(rows);

    var history = rows.length
      ? '<div class="billing-table" role="table" aria-label="Billing and top-up history">' +
        '  <div class="billing-row billing-row--head" role="row">' +
        '    <span role="columnheader">Date</span>' +
        '    <span role="columnheader">Description / Pack</span>' +
        '    <span role="columnheader">Credits</span>' +
        '    <span role="columnheader">Amount (USD)</span>' +
        '    <span role="columnheader">Status</span>' +
        '  </div>' +
        rows.map(billingRowMarkup).join('') +
        '</div>'
      : '<div class="account-empty account-billing-empty">' +
        '<strong>No paid top-ups yet.</strong>' +
        ' ' +
        '<p>Card & bank transfer billing is being finalized — your USD receipts and credit grants will appear here automatically.</p>' +
        '</div>';

    return (
      '<div class="account-panel-head">' +
      '  <h2>Billing</h2>' +
      '  <p>Top-ups and USD receipts for your LiteWork credit wallet.</p>' +
      '</div>' +
      '<div class="account-billing-summary">' +
      '  <div class="billing-summary-item">' +
      '    <span>Current Balance</span>' +
      '    <strong>' +
      esc(data.credits) +
      ' <small>Credits</small></strong>' +
      '  </div>' +
      '  <div class="billing-summary-item">' +
      '    <span>Total Top-Ups</span>' +
      '    <strong>' +
      esc(formatUsd(total, true)) +
      '</strong>' +
      '  </div>' +
      '  <a class="btn btn-primary account-billing-cta" href="#topup">Top Up Credits</a>' +
      '</div>' +
      '<section class="account-card">' +
      '  <div class="account-card-head">' +
      '    <div><h3>Billing & Top-Up History</h3><p>USD receipts and credit grants from your account.</p></div>' +
      '  </div>' +
      history +
      '</section>'
    );
  }

  function shellMarkup(data) {
    var panels = TABS.map(function (tab) {
      var body =
        tab.id === 'profile'
          ? profileMarkup(data)
          : tab.id === 'security'
          ? securityMarkup(data)
          : tab.id === 'activity'
          ? activityMarkup(data)
          : billingMarkup(data);
      return (
        '<div class="account-panel" id="accountPanel-' +
        tab.id +
        '" role="tabpanel" aria-labelledby="accountTab-' +
        tab.id +
        '" data-account-panel="' +
        tab.id +
        '"' +
        (state.tab === tab.id ? '' : ' hidden') +
        '>' +
        body +
        '</div>'
      );
    }).join('');

    return (
      '<div class="account-page-shell">' +
      '  <header class="account-page-head">' +
      '    <div>' +
      '      <span class="account-eyebrow">LiteWork account</span>' +
      '      <h1>Account Settings</h1>' +
      '      <p>Manage your profile, security and activity in one place.</p>' +
      '    </div>' +
      '    <a class="btn btn-ghost btn-sm account-home-link" href="#home">← Back to home</a>' +
      '  </header>' +
      '  <div class="account-layout">' +
      '    <nav class="account-sidebar" role="tablist" aria-label="Account settings sections">' +
      TABS.map(tabButtonMarkup).join('') +
      '    </nav>' +
      '    <div class="account-content" id="accountContent">' +
      panels +
      '    </div>' +
      '  </div>' +
      '</div>'
    );
  }

  function loadingMarkup() {
    return (
      '<div class="account-page-loading" id="accountPageLoading">' +
      '  <span class="account-spinner" aria-hidden="true"></span>' +
      '  <p>Loading your account…</p>' +
      '</div>'
    );
  }

  function errorMarkup() {
    return (
      '<div class="account-page-error">' +
      '  <h1>Account Settings</h1>' +
      '  <div class="account-card">' +
      '    <h3>We could not load your account</h3>' +
      '    <p>' +
      esc(state.error || 'Please try again in a moment.') +
      '</p>' +
      '    <button type="button" class="btn btn-primary" id="accountRetry">Try Again</button>' +
      '  </div>' +
      '</div>'
    );
  }

  /* ------------------------------------------------------------- rendering */
  function render() {
    var root = document.getElementById('accountPage');
    if (!root) return;

    if (!state.data) {
      root.innerHTML = state.error ? errorMarkup() : loadingMarkup();
      var retry = $('#accountRetry');
      if (retry) {
        retry.addEventListener('click', function () {
          state.error = '';
          state.loading = true;
          render();
          loadAccount({ initial: true });
        });
      }
      return;
    }

    root.innerHTML = shellMarkup(state.data);
    bind();
  }

  function setTab(tab) {
    var valid = false;
    for (var i = 0; i < TABS.length; i += 1) {
      if (TABS[i].id === tab) valid = true;
    }
    state.tab = valid ? tab : 'profile';
    saveTab(state.tab);

    $$('[data-account-tab]').forEach(function (btn) {
      var on = btn.getAttribute('data-account-tab') === state.tab;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    });

    $$('[data-account-panel]').forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-account-panel') !== state.tab;
    });
  }

  function updatePasswordChecklist(input) {
    if (!input) return false;
    var allGood = true;
    PASSWORD_RULES.forEach(function (rule) {
      var ok = rule.test(input.value);
      if (!ok) allGood = false;
      var item = $('[data-account-pw-rule="' + rule.id + '"]');
      if (!item) return;
      item.classList.toggle('is-good', ok);
      item.classList.toggle('is-bad', !ok);
      var mark = item.querySelector('.pw-mark');
      if (mark) mark.textContent = ok ? '✓' : '✗';
    });
    return allGood;
  }

  function applyDisplayName(name) {
    var next = String(name || '').trim();
    if (!next) return;
    if (state.data) state.data.name = next;
    if (LW.user) LW.user.name = next;
    var hero = $('#accountHeroName');
    if (hero) hero.textContent = next;
    var value = $('#accountDisplayNameValue');
    if (value) value.textContent = next;
    var navName = document.getElementById('navUserName');
    if (navName) navName.textContent = next;
  }

  function bindProfileName() {
    var edit = $('#accountNameEdit');
    var editAction = $('#accountNameAction');
    var display = $('#accountNameDisplay');
    var editor = $('#accountNameEditor');
    var editorActions = $('#accountNameEditActions');
    var input = $('#accountNameInput');
    var save = $('#accountNameSave');
    var cancel = $('#accountNameCancel');
    var errEl = $('#accountNameError');
    if (!edit || !display || !editor || !input || !save || !cancel) return;

    function closeEditor() {
      editor.hidden = true;
      display.hidden = false;
      if (editAction) editAction.hidden = false;
      if (editorActions) editorActions.hidden = true;
      setError(errEl, '');
    }

    function openEditor() {
      input.value = state.data ? state.data.name || '' : '';
      display.hidden = true;
      if (editAction) editAction.hidden = true;
      editor.hidden = false;
      if (editorActions) editorActions.hidden = false;
      setError(errEl, '');
      input.focus();
      input.select();
    }

    function submitName() {
      var name = String(input.value || '').trim();
      if (!name) {
        setError(errEl, 'Enter a display name.');
        input.focus();
        return;
      }
      if (name.length > 60) {
        setError(errEl, 'Display name must be 60 characters or fewer.');
        input.focus();
        return;
      }

      setError(errEl, '');
      save.disabled = true;
      cancel.disabled = true;
      save.textContent = 'Saving…';

      LW.apiFetch(UPDATE_PROFILE_URL, {
        method: 'POST',
        body: JSON.stringify({ name: name, display_name: name })
      })
        .then(function (response) {
          return readJson(response).then(function (body) {
            if (response.status === 401) {
              handleSignedOut();
              return;
            }
            if (!response.ok || (body && body.ok === false)) {
              throw requestError(
                response,
                body,
                'Could not update your display name.'
              );
            }

            var saved = name;
            if (body) {
              saved =
                body.name ||
                body.display_name ||
                (body.user && (body.user.name || body.user.display_name)) ||
                (body.data &&
                  (body.data.name ||
                    (body.data.user &&
                      (body.data.user.name || body.data.user.display_name)))) ||
                name;
            }

            applyDisplayName(saved);
            closeEditor();
            toast('Display name updated.', 'success');
          });
        })
        .catch(function (err) {
          setError($('#accountNameError'), friendlyError(err));
        })
        .then(function () {
          if (document.contains(save)) {
            save.disabled = false;
            cancel.disabled = false;
            save.textContent = 'Save';
          }
        });
    }

    edit.addEventListener('click', openEditor);
    cancel.addEventListener('click', closeEditor);
    save.addEventListener('click', submitName);
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        submitName();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeEditor();
      }
    });
  }

  function bindAvatar() {
    $$('[data-account-avatar]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = normalizeAvatarId(btn.getAttribute('data-account-avatar'));
        state.avatarId = id;
        var preview = $('#accountAvatarPreview');
        if (preview) preview.innerHTML = avatarMarkup(id, 'avatar--preview');
        $$('[data-account-avatar]').forEach(function (b) {
          var on = b.getAttribute('data-account-avatar') === id;
          b.classList.toggle('is-selected', on);
          b.setAttribute('aria-pressed', String(on));
        });
        setError($('#accountAvatarError'), '');
      });
    });

    var saveBtn = $('#accountAvatarSave');
    if (!saveBtn) return;

    saveBtn.addEventListener('click', function () {
      var errEl = $('#accountAvatarError');
      setError(errEl, '');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving…';

      LW.apiFetch(AVATAR_URL, {
        method: 'POST',
        body: JSON.stringify({ avatar_id: state.avatarId })
      })
        .then(function (response) {
          return readJson(response).then(function (body) {
            if (response.status === 401) {
              handleSignedOut();
              return;
            }
            if (!response.ok || (body && body.ok === false)) {
              throw requestError(response, body, 'Could not save your avatar.');
            }
            if (state.data) state.data.avatar_id = state.avatarId;
            if (LW.refreshSession) LW.refreshSession();
            toast('Avatar updated — it will follow you across devices.', 'success');
          });
        })
        .catch(function (err) {
          setError(errEl, friendlyError(err));
        })
        .then(function () {
          if (document.contains(saveBtn)) {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save Avatar';
          }
        });
    });
  }

  function bindSecurity() {
    var refreshBtn = $('#accountRefreshSessions');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', function () {
        refreshBtn.disabled = true;
        refreshBtn.textContent = 'Refreshing…';
        loadAccount({ silent: true }).then(function (ok) {
          if (!ok && document.contains(refreshBtn)) {
            refreshBtn.disabled = false;
            refreshBtn.textContent = 'Refresh';
          }
        });
      });
    }

    var logoutAll = $('#accountLogoutAll');
    if (logoutAll) {
      logoutAll.addEventListener('click', function () {
        if (
          !window.confirm(
            'Log out of every other device? Only this browser will stay signed in.'
          )
        ) {
          return;
        }

        var errEl = $('#accountLogoutError');
        setError(errEl, '');
        logoutAll.disabled = true;
        logoutAll.textContent = 'Signing out…';

        LW.apiFetch(LOGOUT_ALL_URL, {
          method: 'POST',
          body: JSON.stringify({
            device_fp: deviceFingerprint(),
            all_other_devices: true
          })
        })
          .then(function (response) {
            return readJson(response).then(function (body) {
              if (response.status === 401) {
                handleSignedOut();
                return;
              }
              if (!response.ok || (body && body.ok === false)) {
                throw requestError(response, body, 'Could not log out other devices.');
              }
              if (state.data) state.data.active_sessions = 1;
              toast('Logged out of all other devices.', 'success');
              loadAccount({ silent: true });
            });
          })
          .catch(function (err) {
            setError($('#accountLogoutError'), friendlyError(err));
          })
          .then(function () {
            if (document.contains(logoutAll)) {
              logoutAll.disabled = false;
              logoutAll.textContent = 'Log Out Other Devices';
            }
          });
      });
    }

    var newPw = $('#accountNewPassword');
    if (newPw) {
      newPw.addEventListener('input', function () {
        updatePasswordChecklist(newPw);
        setError($('#accountPasswordError'), '');
      });
      updatePasswordChecklist(newPw);
    }

    var form = $('#accountPasswordForm');
    if (!form) return;

    form.addEventListener('submit', function (event) {
      event.preventDefault();

      var currentEl = $('#accountCurrentPassword');
      var newEl = $('#accountNewPassword');
      var confirmEl = $('#accountConfirmPassword');
      var errEl = $('#accountPasswordError');
      var submit = $('#accountPasswordSubmit');

      var current = currentEl ? currentEl.value : '';
      var next = newEl ? newEl.value : '';
      var confirm = confirmEl ? confirmEl.value : '';

      if (!current) {
        setError(errEl, 'Enter your current password.');
        if (currentEl) currentEl.focus();
        return;
      }
      if (!updatePasswordChecklist(newEl)) {
        setError(errEl, 'Your new password must meet all 4 requirements.');
        if (newEl) newEl.focus();
        return;
      }
      if (next !== confirm) {
        setError(errEl, 'The new passwords do not match.');
        if (confirmEl) confirmEl.focus();
        return;
      }
      if (next === current) {
        setError(errEl, 'Choose a password different from your current one.');
        if (newEl) newEl.focus();
        return;
      }

      setError(errEl, '');
      if (submit) {
        submit.disabled = true;
        submit.textContent = 'Updating…';
      }

      LW.apiFetch(CHANGE_PASSWORD_URL, {
        method: 'POST',
        body: JSON.stringify({
          current_password: current,
          old_password: current,
          new_password: next,
          password: next,
          device_fp: deviceFingerprint()
        })
      })
        .then(function (response) {
          return readJson(response).then(function (body) {
            if (response.status === 401) {
              handleSignedOut();
              return;
            }
            if (!response.ok || (body && body.ok === false)) {
              throw requestError(response, body, 'Could not update your password.');
            }

            if (currentEl) currentEl.value = '';
            if (newEl) newEl.value = '';
            if (confirmEl) confirmEl.value = '';
            if (newEl) updatePasswordChecklist(newEl);
            if (state.data) state.data.has_password = true;
            toast('Password updated successfully.', 'success');
            loadAccount({ silent: true });
          });
        })
        .catch(function (err) {
          setError($('#accountPasswordError'), friendlyError(err));
        })
        .then(function () {
          if (document.contains(submit)) {
            submit.disabled = false;
            submit.textContent = 'Update Password';
          }
        });
    });
  }

  function bindBilling() {
    /* Billing is a read-only receipt view; its CTAs use normal hash routing. */
  }

  function bindActivity() {
    $$('[data-activity-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var next = btn.getAttribute('data-activity-filter');
        state.activityFilter = next;
        state.activityFrom = '';
        state.activityTo = '';
        state.activityPage = 1;
        render();
      });
    });

    var from = $('#accountActivityFrom');
    if (from) {
      from.addEventListener('change', function () {
        state.activityFrom = from.value || '';
        state.activityTo = state.activityTo || '';
        state.activityFilter =
          state.activityFrom || state.activityTo ? 'custom' : 'all';
        state.activityPage = 1;
        render();
      });
    }

    var to = $('#accountActivityTo');
    if (to) {
      to.addEventListener('change', function () {
        state.activityTo = to.value || '';
        state.activityFrom = state.activityFrom || '';
        state.activityFilter =
          state.activityFrom || state.activityTo ? 'custom' : 'all';
        state.activityPage = 1;
        render();
      });
    }

    $$('[data-activity-page]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.disabled || !state.data) return;
        var value = btn.getAttribute('data-activity-page');
        var view = activityView(state.data);
        var page = view.page;
        if (value === 'prev') page = Math.max(1, view.page - 1);
        else if (value === 'next') page = Math.min(view.totalPages, view.page + 1);
        else page = Number(value) || 1;
        state.activityPage = page;
        render();
      });
    });
  }

  function bind() {
    $$('[data-account-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setTab(btn.getAttribute('data-account-tab'));
      });
    });

    bindProfileName();
    bindAvatar();
    bindSecurity();
    bindActivity();
    bindBilling();
  }

  /* --------------------------------------------------------------- loading */
  function resetAccountData() {
    state.data = null;
    state.historyItems = [];
    state.historyLoaded = false;
    state.historyLoading = false;
    state.historyError = '';
    state.avatarId = 'mochi-circle';
    state.activityPage = 1;
    state.requestSeq += 1;
    state.historyRequestSeq += 1;
  }

  function loadHistory() {
    var seq = (state.historyRequestSeq += 1);
    state.historyLoading = true;
    state.historyError = '';
    if (state.data) render();

    return LW.apiFetch(HISTORY_URL, { method: 'GET' }, 25000)
      .then(function (response) {
        return readJson(response).then(function (body) {
          if (seq !== state.historyRequestSeq) return false;

          if (response.status === 401) {
            handleSignedOut();
            return false;
          }
          if (!response.ok || (body && body.ok === false)) {
            throw requestError(response, body, 'Could not load your run history.');
          }

          state.historyItems = collectHistoryRuns(body);
          state.historyLoaded = true;
          state.historyLoading = false;
          state.historyError = '';
          if (state.data) render();
          return true;
        });
      })
      .catch(function (err) {
        if (seq !== state.historyRequestSeq) return false;
        state.historyLoading = false;
        state.historyError = friendlyError(err);
        if (state.data) render();
        return false;
      });
  }

  function handleSignedOut() {
    resetAccountData();
    if (LW.navigate) LW.navigate('#home');
    window.setTimeout(function () {
      if (LW.openAuthModal) {
        LW.openAuthModal(
          'login',
          'Your session expired. Log in again to manage your account.'
        );
      }
    }, 180);
  }

  function loadAccount(options) {
    options = options || {};
    var seq = (state.requestSeq += 1);

    if (!state.data) {
      state.loading = true;
      state.error = '';
      render();
    }

    return LW.apiFetch(ME_URL, { method: 'GET' })
      .then(function (response) {
        return readJson(response).then(function (body) {
          if (seq !== state.requestSeq) return false;

          if (response.status === 401) {
            handleSignedOut();
            return false;
          }
          if (!response.ok || (body && body.ok === false)) {
            throw requestError(response, body, 'Could not refresh your account.');
          }

          var data = normalizeMe(body);
          state.data = data;
          state.avatarId = data.avatar_id;
          state.loading = false;
          state.error = '';

          if (LW.updateCreditsDisplay && typeof data.credits === 'number') {
            LW.updateCreditsDisplay(data.credits);
          }

          render();
          loadHistory();
          return true;
        });
      })
      .catch(function (err) {
        if (seq !== state.requestSeq) return false;
        state.loading = false;
        state.error = friendlyError(err);
        if (state.data) {
          /* Silent refresh failed — keep the current page usable and surface a
             short toast instead of replacing the whole account view. */
          toast(state.error, 'error');
        } else {
          render();
        }
        return false;
      });
  }

  function mount() {
    var root = document.getElementById('accountPage');
    if (!root) return;

    /* app.js's router and this module's boot hook can both call mount during
       the first paint. Keep the first request authoritative. */
    if (state.loading && !state.data) return;

    if (!LW.isLoggedIn() && !LW.getToken()) {
      resetAccountData();
      if (LW.navigate) LW.navigate('#home');
      window.setTimeout(function () {
        if (LW.openAuthModal) {
          LW.openAuthModal(
            'login',
            'Log in to manage your profile, security and activity.'
          );
        }
      }, 180);
      return;
    }

    state.tab = readTab();

    if (state.data) {
      state.avatarId = state.data.avatar_id;
      render();
      loadAccount({ silent: true });
      return;
    }

    state.loading = true;
    state.error = '';
    render();
    loadAccount({ initial: true });
  }

  window.LWAccountPage = {
    mount: mount,
    refresh: function () {
      return loadAccount({ silent: true });
    },
    get tab() {
      return state.tab;
    }
  };

  /* If the page is already on #account when this deferred module initialises
     (or the user clicks a footer link before the router settles), ensure the
     view is mounted. app.js remains the primary route owner. */
  function bootIfAccountRoute() {
    var hash = String(window.location.hash || '').replace(/^#\/?/, '').split('?')[0];
    if (hash.toLowerCase() === 'account') {
      window.setTimeout(mount, 0);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootIfAccountRoute);
  } else {
    bootIfAccountRoute();
  }
})();
