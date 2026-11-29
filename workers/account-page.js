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
  var TAB_KEY = 'lw_account_tab_v1';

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
      '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5"/><path d="M4 19h16"/><path d="m7 15 3.2-3.6 3 2.2L20 7"/></svg>'
  };

  var TABS = [
    { id: 'profile', label: 'Profile', hint: 'Avatar, name & wallet' },
    { id: 'security', label: 'Security', hint: 'Sessions & password' },
    { id: 'activity', label: 'Activity', hint: 'Runs & watches' }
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

  var state = {
    data: null,
    tab: 'profile',
    loading: false,
    error: '',
    avatarId: 'mochi-circle',
    requestSeq: 0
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
    return String(value == null ? '' : value)
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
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
      recent_activity: Array.isArray(recentRaw) ? recentRaw : []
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

  function compactRecentFromState() {
    var s = LW.state || {};
    var items = [];
    var now = Date.now();

    JOB_LABELS.forEach(function (entry) {
      var job = s[entry[0]];
      if (!job || typeof job !== 'object') return;
      if (!job.job_id && !job.status) return;
      items.push({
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

    var subs = Array.isArray(s.subscriptions) ? s.subscriptions : [];
    subs.forEach(function (sub) {
      if (!sub || typeof sub !== 'object') return;
      var expiresMs = sub.expiresAt ? new Date(sub.expiresAt).getTime() : NaN;
      var active = Number.isFinite(expiresMs) ? expiresMs > now : false;
      items.push({
        title: 'Stock brief watch',
        detail: Array.isArray(sub.watchlist) ? sub.watchlist.join(' · ') : '',
        status: active ? 'active' : 'expired',
        at: sub.startedAt || sub.createdAt || sub.expiresAt || ''
      });
    });

    items.sort(function (a, b) {
      var am = a.at ? new Date(a.at).getTime() : 0;
      var bm = b.at ? new Date(b.at).getTime() : 0;
      return (Number.isFinite(bm) ? bm : 0) - (Number.isFinite(am) ? am : 0);
    });

    return items;
  }

  function activityItems(data) {
    var fromMe = Array.isArray(data.recent_activity) ? data.recent_activity : [];
    if (fromMe.length) {
      return fromMe
        .map(function (item) {
          if (typeof item === 'string') {
            return { title: item, detail: '', status: '', at: '' };
          }
          item = item || {};
          return {
            title:
              item.title ||
              item.label ||
              item.agent_name ||
              item.name ||
              item.action ||
              'Activity',
            detail: item.detail || item.description || item.message || '',
            status: item.status || item.state || '',
            at: item.at || item.timestamp || item.created_at || item.occurred_at || ''
          };
        })
        .slice(0, 8);
    }
    return compactRecentFromState().slice(0, 8);
  }

  function summaryStats(data) {
    var s = LW.state || {};
    var now = Date.now();
    var subs = Array.isArray(s.subscriptions) ? s.subscriptions : [];
    var activeSubs = subs.filter(function (sub) {
      return sub && sub.expiresAt && new Date(sub.expiresAt).getTime() > now;
    });

    var activeWatches =
      data.active_watches === null ? activeSubs.length : data.active_watches;
    var totalRuns =
      data.total_runs === null ? compactRecentFromState().length : data.total_runs;

    return {
      activeWatches: activeWatches,
      totalRuns: totalRuns,
      credits: data.credits
    };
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
      '        <strong>' +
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
      '    <div class="account-field-list">' +
      '      <div class="account-field-row"><span>Display Name</span><strong>' +
      esc(name) +
      '</strong></div>' +
      '      <div class="account-field-row"><span>Email</span><div class="account-field-inline"><strong>' +
      esc(data.email || '—') +
      '</strong>' +
      verifiedBadge(data, true) +
      '</div></div>' +
      '      <div class="account-field-row"><span>Sign-in Method</span><strong>' +
      esc(data.sign_in_method) +
      '</strong></div>' +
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

  function activityMarkup(data) {
    var stats = summaryStats(data);
    var items = activityItems(data);
    var list = items.length
      ? items.map(activityRowMarkup).join('')
      : '<div class="account-empty">' +
        '<strong>No recent activity yet</strong>' +
        '<p>Run your first worker and your activity history will appear here.</p>' +
        '<a class="btn btn-primary btn-sm" href="#agents">Explore AI Agents</a>' +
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
      '    <div><h3>Recent Activity</h3><p>Your latest LiteWork runs and watches.</p></div>' +
      '    <a class="btn btn-ghost btn-sm" href="#plans" id="accountOpenPlans">Open Full My Activity →</a>' +
      '  </div>' +
      '  <div class="account-activity-list">' +
      list +
      '  </div>' +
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
          : activityMarkup(data);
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

  function bind() {
    $$('[data-account-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setTab(btn.getAttribute('data-account-tab'));
      });
    });

    bindAvatar();
    bindSecurity();
  }

  /* --------------------------------------------------------------- loading */
  function handleSignedOut() {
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
