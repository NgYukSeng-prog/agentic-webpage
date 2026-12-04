/* ============================================================================
   LiteWork — Worker #15 · Smart Job & Freelance Gig Match Radar (JOB-0001)
   ----------------------------------------------------------------------------
   Standalone vanilla JS module loaded with <script defer> AFTER app.js.
   Owns:
     · window.openJobRadarModal()     — configuration modal (CV + roles + plan)
     · window.renderJobRadarResults() — full-page #view-job-results
     · window.renderJobRadarHistory() — #plans #historyJobRadar pane
   ========================================================================== */
(function () {
  'use strict';

  var LW = window.__LW || {};
  var CFG = window.CONFIG || {};
  var API_BASE = String(CFG.API_BASE || LW.API_BASE || '').replace(/\/+$/, '');
  var TOKEN_KEY = CFG.AUTH_TOKEN_KEY || LW.TOKEN_KEY || 'aaas_token';
  var AGENT_ID = CFG.JOB_RADAR_AGENT_ID || 'job-radar';
  var AGENT_NAME = CFG.JOB_RADAR_AGENT_NAME || 'Smart Job & Freelance Gig Match Radar';
  var START_URL = CFG.jobRadarStartUrl || API_BASE + '/job-radar-start';
  var ME_URL = API_BASE + '/auth/me';

  var JOB_KEY = 'lw_job_radar_job_v1';
  var JOBS_KEY = 'lw_job_radar_jobs_v1';

  var TOTAL_DAYS = 5;
  var MIN_ROLES = 1;
  var MAX_ROLES = 5;
  var MAX_CV_BYTES = 5 * 1024 * 1024;

  var PRESET_ROLES = [
    'Software Engineer',
    'AI / Automation',
    'Data Analyst',
    'Digital Marketing',
    'UI/UX Design',
    'Sales / BD'
  ];

  var LOCATIONS = [
    'Remote',
    'Malaysia',
    'Singapore',
    'Malaysia & Singapore',
    'Global'
  ];

  var WORK_TYPES = [
    { id: 'both', label: 'Both' },
    { id: 'full_time', label: 'Full-Time' },
    { id: 'freelance', label: 'Freelance / Contract' }
  ];

  var PLANS = [
    {
      matches: 3,
      credits: 5,
      label: '3 Matches / Day · 5 Days',
      note: '5 credits · 15 tailored matches'
    },
    {
      matches: 5,
      credits: 8,
      label: '5 Matches / Day · 5 Days',
      note: '8 credits · 25 tailored matches'
    }
  ];

  /* ============================ STATE ==================================== */
  var cvMode = 'upload'; /* 'upload' | 'paste' */
  var cvFile = null;
  var cvText = '';
  var selectedRoles = ['Software Engineer'];
  var selectedLocation = 'Remote';
  var selectedWorkType = 'both';
  var matchesPerDay = 3;

  var availableCredits = null;
  var accountEmail = '';
  var jobRadarHistory = [];
  var inFlight = false;
  var signInPoll = null;

  /* ============================ HELPERS ================================== */
  function $(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  function $$(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad4(value) {
    var s = String(value == null ? '' : value).replace(/\D/g, '');
    if (!s) s = '1';
    while (s.length < 4) s = '0' + s;
    return s.slice(-4);
  }

  function jobRef(job) {
    var raw = String((job && (job.display_id || job.display || job.radar_id || job.job_id || job.id)) || '');
    var match = raw.match(/JOB[-\s]?0*(\d+)/i);
    if (match) return 'JOB-' + pad4(match[1]);
    if (/^\d+$/.test(raw)) return 'JOB-' + pad4(raw);
    var digits = raw.replace(/\D/g, '');
    if (digits) return 'JOB-' + pad4(digits.slice(-4));
    return 'JOB-0001';
  }

  function readToken() {
    var lw = window.__LW || LW;
    if (lw && typeof lw.getToken === 'function') {
      try {
        var tok = lw.getToken();
        if (tok) return tok;
      } catch (err) {
        /* fallback */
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
      /* ignore private-mode quota */
    }
  }

  function toast(message, tone) {
    var lw = window.__LW || LW;
    if (lw && typeof lw.toast === 'function') {
      try {
        lw.toast(message, tone);
        return;
      } catch (err) {
        /* fallback */
      }
    }
  }

  function domCredits() {
    var lw = window.__LW || LW;
    if (lw && typeof lw.credits === 'number' && Number.isFinite(lw.credits)) {
      return lw.credits;
    }
    var el = $('[data-credit-count]');
    if (!el) return null;
    var n = Number(String(el.textContent || '').replace(/[^\d.-]/g, ''));
    return Number.isFinite(n) ? n : null;
  }

  function planFor(count) {
    return Number(count) === 5 ? PLANS[1] : PLANS[0];
  }

  function workTypeLabel(id) {
    for (var i = 0; i < WORK_TYPES.length; i += 1) {
      if (WORK_TYPES[i].id === id) return WORK_TYPES[i].label;
    }
    return 'Both';
  }

  function formatDateMYT(iso) {
    if (!iso) return '—';
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso);
      return d.toLocaleDateString('en-MY', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
    } catch (err) {
      return String(iso);
    }
  }

  function extractRemaining(body) {
    if (!body || typeof body !== 'object') return null;
    var d = body.data && typeof body.data === 'object' ? body.data : body;
    var keys = ['remaining_credits', 'credits_remaining', 'credits', 'balance'];
    for (var i = 0; i < keys.length; i += 1) {
      var v = d[keys[i]];
      if (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))) {
        return Number(v);
      }
    }
    return null;
  }

  function loadAccount() {
    var lw = window.__LW || LW;
    if (lw && lw.user && lw.user.email) {
      accountEmail = String(lw.user.email).trim();
    }
    if (lw && typeof lw.credits === 'number') {
      availableCredits = lw.credits;
    }
    syncAccountFields();

    var token = readToken();
    if (!token || !ME_URL) return;
    fetch(ME_URL, {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token }
    })
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .then(function (body) {
        if (!body) return;
        var src = (body.user && typeof body.user === 'object')
          ? body.user
          : (body.data && body.data.user && typeof body.data.user === 'object')
          ? body.data.user
          : (body.data && typeof body.data === 'object')
          ? body.data
          : body;
        if (src.email) accountEmail = String(src.email).trim();
        var rem = extractRemaining(src);
        if (rem !== null) availableCredits = rem;
        syncAccountFields();
      })
      .catch(function () {
        /* keep cached values */
      });
  }

  function syncAccountFields() {
    var emailEl = $('#jrEmail');
    if (emailEl && accountEmail) emailEl.value = accountEmail;
    var balEl = $('#jrAvailable');
    if (balEl) {
      balEl.textContent = (availableCredits === null ? '—' : availableCredits) + ' Credits';
    }
    syncModalState();
  }

  /* ============================ MODAL UI ================================= */
  function roleChipHtml(role) {
    var on = selectedRoles.indexOf(role) !== -1;
    return (
      '<button type="button" class="gold-chip jr-chip' + (on ? ' is-active' : '') + '"' +
      ' data-jr-role="' + esc(role) + '" role="checkbox" aria-checked="' + String(on) + '">' +
      '<span class="jr-chip-check" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
      '<span>' + esc(role) + '</span>' +
      '</button>'
    );
  }

  function rolesInnerHtml() {
    var presets = PRESET_ROLES.map(roleChipHtml).join('');
    var extras = selectedRoles
      .filter(function (r) { return PRESET_ROLES.indexOf(r) === -1; })
      .map(roleChipHtml)
      .join('');
    return presets + extras;
  }

  function planCardHtml(plan) {
    var on = Number(matchesPerDay) === plan.matches;
    return (
      '<button type="button" class="gold-dur' + (on ? ' is-active' : '') + '"' +
      ' data-jr-plan="' + plan.matches + '" role="radio" aria-checked="' + String(on) + '">' +
      '<span class="gold-dur-top"><strong>' + esc(plan.label) + '</strong>' +
      '<span class="gold-dur-credits">' + plan.credits + ' Credits</span></span>' +
      '<span class="gold-dur-note">' + esc(plan.note) + '</span>' +
      '</button>'
    );
  }

  function modalHtml() {
    var plan = planFor(matchesPerDay);
    var fileLabel = cvFile
      ? esc(cvFile.name) + ' (' + Math.max(1, Math.round(cvFile.size / 1024)) + ' KB)'
      : '';

    return (
      '<div class="jr-modal-head">' +
      '<h2 class="modal-title" id="modalTitle">' + esc(AGENT_NAME) + '</h2>' +
      '<p class="modal-sub">Upload your CV once for 3 or 5 CV-scored remote, MY &amp; SG job &amp; freelance matches every morning at 07:30 MYT for 5 days.</p>' +
      '</div>' +

      /* Cost-First 4-Column Canonical Summary Strip */
      '<div class="calc-card modal-calc calc-strip jr-calc"><div class="calc-grid">' +
      '<div class="calc-cell calc-cell-cost"><span class="calc-label">Cost</span>' +
      '<span class="calc-value" id="jrCost">' + plan.credits + ' Credits</span>' +
      '<span class="calc-sub" id="jrCostSub">' + plan.matches + ' matches / day · 5 days</span></div>' +
      '<div class="calc-cell"><span class="calc-label">Roles</span>' +
      '<span class="calc-value" id="jrRoleCount">' + selectedRoles.length + ' / ' + MAX_ROLES + '</span>' +
      '<span class="calc-sub">1–5 keywords</span></div>' +
      '<div class="calc-cell"><span class="calc-label">Duration</span>' +
      '<span class="calc-value">5 Days</span>' +
      '<span class="calc-sub">07:30 MYT daily</span></div>' +
      '<div class="calc-cell calc-cell-balance"><span class="calc-label">Your balance</span>' +
      '<span class="calc-value" id="jrAvailable">' +
      (availableCredits === null ? '—' : availableCredits) + ' Credits</span>' +
      '<span class="calc-sub" id="jrAfterRunNote">After this run: —</span></div>' +
      '</div></div>' +

      '<form class="jr-form" id="jrForm" novalidate>' +

      /* Step 1: CV Input */
      '<div class="modal-section"><h3>1. Your CV or Skills Summary</h3>' +
      '<span class="fine">PDF / DOCX (max 5MB) or paste text</span></div>' +
      '<div class="jr-cv-tabs" role="tablist" aria-label="CV input method">' +
      '<button type="button" class="jr-cv-tab' + (cvMode === 'upload' ? ' is-active' : '') + '" data-jr-cv-tab="upload" role="tab" aria-selected="' + String(cvMode === 'upload') + '">Upload CV (.pdf / .docx)</button>' +
      '<button type="button" class="jr-cv-tab' + (cvMode === 'paste' ? ' is-active' : '') + '" data-jr-cv-tab="paste" role="tab" aria-selected="' + String(cvMode === 'paste') + '">Or paste CV / skills summary</button>' +
      '</div>' +

      '<div id="jrCvUploadPane"' + (cvMode === 'paste' ? ' hidden' : '') + '>' +
      '<div class="jr-dropzone" id="jrDropzone" tabindex="0" role="button" aria-label="Upload CV PDF or DOCX">' +
      '<input type="file" id="jrCvInput" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden />' +
      '<strong class="jr-drop-title">Drop your CV here or click to browse</strong>' +
      '<span class="jr-drop-sub">Supports .pdf and .docx · Max 5 MB</span>' +
      '</div>' +
      '<div class="jr-file-chip" id="jrFileChip"' + (cvFile ? '' : ' hidden') + '>' +
      '<span id="jrFileName">' + fileLabel + '</span>' +
      '<button type="button" class="rw-remove" id="jrClearFile" aria-label="Remove CV file">×</button>' +
      '</div>' +
      '</div>' +

      '<div id="jrCvPastePane"' + (cvMode === 'upload' ? ' hidden' : '') + '>' +
      '<div class="field">' +
      '<textarea id="jrCvText" class="jr-textarea" rows="5" placeholder="Paste your CV highlights, skills, years of experience, tech stack, or portfolio links…">' + esc(cvText) + '</textarea>' +
      '</div>' +
      '</div>' +

      /* Step 2: Target Role Keywords */
      '<div class="modal-section"><h3>2. Target Role Keywords (1–5)</h3>' +
      '<span class="fine">Pick presets or add your own</span></div>' +
      '<div class="gold-chips jr-chips" id="jrRoles" role="group" aria-label="Target role keywords">' +
      rolesInnerHtml() +
      '</div>' +
      '<div class="ain-custom-row">' +
      '<input type="text" id="jrCustomRole" maxlength="40" autocomplete="off" placeholder="Add custom role (e.g. Full-Stack, Product Manager)" aria-label="Custom role keyword" />' +
      '<button type="button" class="btn btn-ghost btn-sm" id="jrAddRole">+ Add</button>' +
      '</div>' +

      /* Step 3: Location & Work Type */
      '<div class="modal-section"><h3>3. Location &amp; Work Type</h3>' +
      '<span class="fine">Filter where and how you want to work</span></div>' +
      '<div class="jr-pill-group">' +
      '<span class="jr-pill-label">Location</span>' +
      '<div class="jr-pills" id="jrLocations" role="radiogroup" aria-label="Preferred location">' +
      LOCATIONS.map(function (loc) {
        var on = selectedLocation === loc;
        return '<button type="button" class="wdg-pill' + (on ? ' is-active' : '') + '" data-jr-location="' + esc(loc) + '" role="radio" aria-checked="' + String(on) + '">' + esc(loc) + '</button>';
      }).join('') +
      '</div>' +
      '</div>' +
      '<div class="jr-pill-group">' +
      '<span class="jr-pill-label">Work Type</span>' +
      '<div class="jr-pills" id="jrWorkTypes" role="radiogroup" aria-label="Work type">' +
      WORK_TYPES.map(function (wt) {
        var on = selectedWorkType === wt.id;
        return '<button type="button" class="wdg-pill' + (on ? ' is-active' : '') + '" data-jr-worktype="' + esc(wt.id) + '" role="radio" aria-checked="' + String(on) + '">' + esc(wt.label) + '</button>';
      }).join('') +
      '</div>' +
      '</div>' +

      /* Step 4: Daily Matches */
      '<div class="modal-section"><h3>4. Daily Matches</h3>' +
      '<span class="fine">Delivered every morning at 07:30 MYT for 5 days</span></div>' +
      '<div class="gold-durations jr-plans" id="jrPlans" role="radiogroup" aria-label="Daily match count">' +
      PLANS.map(planCardHtml).join('') +
      '</div>' +

      /* Locked Delivery Email */
      '<div class="field"><label for="jrEmail">Delivery email</label>' +
      '<input type="email" id="jrEmail" class="is-locked" value="' +
      esc(accountEmail || '') + '" placeholder="Loading your account email…" disabled tabindex="-1" />' +
      '</div>' +

      '<div class="modal-actions">' +
      '<div class="scraper-modal-error" id="jrFormError" role="alert"></div>' +
      '<p class="scraper-shortfall" id="jrShortfall" hidden></p>' +
      '<button type="submit" class="btn btn-activate" id="jrStartBtn">Activate 5-Day Job Radar · ' + plan.credits + ' Credits</button>' +
      '<p class="fine">Credits are deducted immediately. Instant Day-1 matches + 07:30 MYT daily briefs.</p>' +
      '</div>' +
      '</form>'
    );
  }

  function setFormError(msg) {
    var el = $('#jrFormError');
    if (el) el.textContent = msg || '';
  }

  function syncModalState() {
    var plan = planFor(matchesPerDay);
    var costEl = $('#jrCost');
    if (costEl) costEl.textContent = plan.credits + ' Credits';
    var costSubEl = $('#jrCostSub');
    if (costSubEl) costSubEl.textContent = plan.matches + ' matches / day · 5 days';
    var roleCountEl = $('#jrRoleCount');
    if (roleCountEl) roleCountEl.textContent = selectedRoles.length + ' / ' + MAX_ROLES;

    var noteEl = $('#jrAfterRunNote');
    if (noteEl) {
      if (availableCredits === null) {
        noteEl.textContent = 'After this run: —';
        noteEl.classList.remove('is-short');
      } else if (availableCredits < plan.credits) {
        noteEl.textContent = 'Insufficient — Top Up needed';
        noteEl.classList.add('is-short');
      } else {
        noteEl.textContent = 'After this run: ' + Math.max(0, availableCredits - plan.credits) + ' Credits';
        noteEl.classList.remove('is-short');
      }
    }

    var shortEl = $('#jrShortfall');
    if (shortEl) {
      if (availableCredits !== null && availableCredits < plan.credits) {
        var diff = plan.credits - availableCredits;
        shortEl.hidden = false;
        shortEl.textContent = 'You need ' + diff + ' more credit' + (diff === 1 ? '' : 's') + ' for this radar. Top up credits to continue.';
      } else {
        shortEl.hidden = true;
        shortEl.textContent = '';
      }
    }

    $$('[data-jr-plan]').forEach(function (card) {
      var on = Number(card.getAttribute('data-jr-plan')) === plan.matches;
      card.classList.toggle('is-active', on);
      card.setAttribute('aria-checked', String(on));
    });

    var btn = $('#jrStartBtn');
    if (btn) {
      btn.disabled = inFlight;
      btn.textContent = inFlight
        ? 'Matching Your CV…'
        : 'Activate 5-Day Job Radar · ' + plan.credits + ' Credits';
    }
  }

  function handleCvFile(file) {
    if (!file) return;
    var name = String(file.name || '').toLowerCase();
    if (!name.endsWith('.pdf') && !name.endsWith('.docx')) {
      setFormError('Please upload a .pdf or .docx CV file.');
      return;
    }
    if (file.size > MAX_CV_BYTES) {
      setFormError('CV file must be 5 MB or smaller.');
      return;
    }
    cvFile = file;
    setFormError('');
    var chip = $('#jrFileChip');
    var label = $('#jrFileName');
    if (label) label.textContent = file.name + ' (' + Math.max(1, Math.round(file.size / 1024)) + ' KB)';
    if (chip) chip.hidden = false;
  }

  function toggleRole(role) {
    var key = String(role || '').trim();
    if (!key) return;
    var idx = selectedRoles.indexOf(key);
    if (idx !== -1) {
      if (selectedRoles.length <= MIN_ROLES) {
        setFormError('Keep at least 1 target role keyword selected.');
        return;
      }
      selectedRoles.splice(idx, 1);
    } else {
      if (selectedRoles.length >= MAX_ROLES) {
        setFormError('Maximum ' + MAX_ROLES + ' target role keywords per radar.');
        return;
      }
      selectedRoles.push(key);
    }
    setFormError('');
    var wrap = $('#jrRoles');
    if (wrap) wrap.innerHTML = rolesInnerHtml();
    syncModalState();
  }

  /* Commit whatever is typed in the custom input (comma-separated). */
  function commitCustomRoles() {
    var input = $('#jrCustomRole');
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
    parts.forEach(function (val) {
      if (selectedRoles.length >= MAX_ROLES) {
        blocked = true;
        return;
      }
      var exists = selectedRoles.some(function (r) { return r.toLowerCase() === val.toLowerCase(); });
      if (exists) return;
      selectedRoles.push(val);
      added += 1;
    });

    input.value = '';
    if (blocked) {
      setFormError('Maximum ' + MAX_ROLES + ' target role keywords per radar.');
    } else {
      setFormError('');
    }
    if (added) {
      var wrap = $('#jrRoles');
      if (wrap) wrap.innerHTML = rolesInnerHtml();
      syncModalState();
    }
    return added;
  }

  function addCustomRole() {
    commitCustomRoles();
  }

  function bindModalEvents() {
    $$('[data-jr-cv-tab]').forEach(function (tab) {
      tab.addEventListener('click', function () {
        cvMode = tab.getAttribute('data-jr-cv-tab') === 'paste' ? 'paste' : 'upload';
        $$('[data-jr-cv-tab]').forEach(function (t) {
          var on = t.getAttribute('data-jr-cv-tab') === cvMode;
          t.classList.toggle('is-active', on);
          t.setAttribute('aria-selected', String(on));
        });
        var up = $('#jrCvUploadPane');
        var pa = $('#jrCvPastePane');
        if (up) up.hidden = cvMode !== 'upload';
        if (pa) pa.hidden = cvMode !== 'paste';
        setFormError('');
      });
    });

    var dz = $('#jrDropzone');
    var fileInput = $('#jrCvInput');
    if (dz && fileInput) {
      dz.addEventListener('click', function () { fileInput.click(); });
      dz.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          fileInput.click();
        }
      });
      dz.addEventListener('dragover', function (e) {
        e.preventDefault();
        dz.classList.add('is-dragover');
      });
      dz.addEventListener('dragleave', function () { dz.classList.remove('is-dragover'); });
      dz.addEventListener('drop', function (e) {
        e.preventDefault();
        dz.classList.remove('is-dragover');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleCvFile(e.dataTransfer.files[0]);
        }
      });
      fileInput.addEventListener('change', function () {
        if (fileInput.files && fileInput.files[0]) handleCvFile(fileInput.files[0]);
      });
    }

    var clearBtn = $('#jrClearFile');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        cvFile = null;
        if (fileInput) fileInput.value = '';
        var chip = $('#jrFileChip');
        if (chip) chip.hidden = true;
      });
    }

    var cvTextEl = $('#jrCvText');
    if (cvTextEl) {
      cvTextEl.addEventListener('input', function () {
        cvText = String(cvTextEl.value || '');
      });
    }

    var rolesWrap = $('#jrRoles');
    if (rolesWrap) {
      rolesWrap.addEventListener('click', function (e) {
        var chip = e.target && e.target.closest ? e.target.closest('[data-jr-role]') : null;
        if (chip) toggleRole(chip.getAttribute('data-jr-role'));
      });
    }

    var addRoleBtn = $('#jrAddRole');
    if (addRoleBtn) addRoleBtn.addEventListener('click', addCustomRole);

    var customRoleEl = $('#jrCustomRole');
    if (customRoleEl) {
      customRoleEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          addCustomRole();
        }
      });
    }

    var locWrap = $('#jrLocations');
    if (locWrap) {
      locWrap.addEventListener('click', function (e) {
        var pill = e.target && e.target.closest ? e.target.closest('[data-jr-location]') : null;
        if (!pill) return;
        selectedLocation = pill.getAttribute('data-jr-location') || 'Remote';
        $$('[data-jr-location]', locWrap).forEach(function (p) {
          var on = p === pill;
          p.classList.toggle('is-active', on);
          p.setAttribute('aria-checked', String(on));
        });
      });
    }

    var wtWrap = $('#jrWorkTypes');
    if (wtWrap) {
      wtWrap.addEventListener('click', function (e) {
        var pill = e.target && e.target.closest ? e.target.closest('[data-jr-worktype]') : null;
        if (!pill) return;
        selectedWorkType = pill.getAttribute('data-jr-worktype') || 'both';
        $$('[data-jr-worktype]', wtWrap).forEach(function (p) {
          var on = p === pill;
          p.classList.toggle('is-active', on);
          p.setAttribute('aria-checked', String(on));
        });
      });
    }

    var plansWrap = $('#jrPlans');
    if (plansWrap) {
      plansWrap.addEventListener('click', function (e) {
        var card = e.target && e.target.closest ? e.target.closest('[data-jr-plan]') : null;
        if (!card) return;
        matchesPerDay = Number(card.getAttribute('data-jr-plan')) === 5 ? 5 : 3;
        syncModalState();
      });
    }

    var form = $('#jrForm');
    if (form) form.addEventListener('submit', handleSubmit);
  }

  function openJobRadarConfigModal() {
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
      window.requestAnimationFrame(function () { dialog.focus(); });
    }

    bindModalEvents();
    syncModalState();
    loadAccount();
  }

  window.openJobRadarModal = function () {
    var lw = window.__LW || LW;
    var token = readToken();
    if (!token) {
      if (lw && typeof lw.openAuthModal === 'function') {
        lw.openAuthModal('login', 'Log in to configure Smart Job & Freelance Gig Match Radar.');
      }
      if (signInPoll) window.clearInterval(signInPoll);
      signInPoll = window.setInterval(function () {
        if (readToken()) {
          window.clearInterval(signInPoll);
          signInPoll = null;
          window.openJobRadarModal();
        }
      }, 600);
      return;
    }
    openJobRadarConfigModal();
  };

  /* ============================ SUBMIT =================================== */
  function normalizeMatches(raw) {
    var list = Array.isArray(raw) ? raw : [];
    return list
      .filter(function (item) { return item && typeof item === 'object'; })
      .map(function (m) {
        var scoreRaw = m.match_score != null ? m.match_score : (m.score != null ? m.score : m.fit_score);
        var score = Number.isFinite(Number(scoreRaw)) ? Math.round(Number(scoreRaw)) : 88;
        var why = Array.isArray(m.why_you_fit)
          ? m.why_you_fit
          : Array.isArray(m.reasons)
          ? m.reasons
          : m.why_you_fit
          ? [String(m.why_you_fit)]
          : [];
        return {
          score: score,
          title: String(m.role_title || m.title || m.role || 'Matched Role'),
          company: String(m.company || m.client || m.employer || 'Verified Employer'),
          location: String(m.location || selectedLocation || 'Remote'),
          workType: String(m.work_type || m.type || workTypeLabel(selectedWorkType)),
          salary: String(m.salary || m.compensation || m.budget || 'Competitive'),
          whyFit: why.map(String),
          skillTip: String(m.skill_to_mention || m.skill_tip || ''),
          intro: String(m.tailored_intro || m.intro_note || m.intro || ''),
          url: String(m.apply_url || m.url || m.link || '')
        };
      });
  }

  function handleSubmit(event) {
    event.preventDefault();
    var lw = window.__LW || LW;
    var token = readToken();
    if (!token) {
      if (lw && typeof lw.closeModal === 'function') lw.closeModal(false);
      window.openJobRadarModal();
      return;
    }

    var pasted = $('#jrCvText') ? String($('#jrCvText').value || '').trim() : cvText.trim();
    if (cvMode === 'upload' && !cvFile && !pasted) {
      setFormError('Upload your CV (.pdf / .docx) or switch to paste your CV summary.');
      return;
    }
    if (cvMode === 'paste' && pasted.length < 20) {
      setFormError('Please paste at least a short CV or skills summary (20+ characters).');
      return;
    }
    /* Auto-include any role still typed in the custom input. */
    commitCustomRoles();

    if (!selectedRoles.length) {
      setFormError('Select at least 1 target role keyword.');
      return;
    }

    var plan = planFor(matchesPerDay);
    if (availableCredits !== null && availableCredits < plan.credits) {
      if (lw && typeof lw.closeModal === 'function') lw.closeModal(false);
      toast('Not enough credits — top up to activate Job Radar.', 'warn');
      if (lw && typeof lw.openTopUpModal === 'function') lw.openTopUpModal();
      else window.location.hash = '#topup';
      return;
    }

    setFormError('');
    inFlight = true;
    syncModalState();

    var fd = new FormData();
    fd.append('agent_id', AGENT_ID);
    fd.append('email', accountEmail || '');
    fd.append('roles', JSON.stringify(selectedRoles));
    fd.append('role_keywords', selectedRoles.join(', '));
    fd.append('location', selectedLocation);
    fd.append('work_type', selectedWorkType);
    fd.append('matches_per_day', String(plan.matches));
    fd.append('duration_days', String(TOTAL_DAYS));
    fd.append('credits', String(plan.credits));
    fd.append('cv_mode', cvMode);
    if (cvMode === 'upload' && cvFile) {
      fd.append('cv_file', cvFile, cvFile.name);
    } else {
      fd.append('cv_text', pasted);
    }

    fetch(START_URL, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      body: fd
    })
      .then(function (response) {
        if (response.status === 401) {
          inFlight = false;
          if (lw && typeof lw.closeModal === 'function') lw.closeModal(false);
          if (lw && typeof lw.openAuthModal === 'function') {
            lw.openAuthModal('login', 'Your session expired. Log in again to activate Job Radar.');
          }
          return null;
        }
        return response
          .json()
          .catch(function () { return {}; })
          .then(function (body) {
            if (response.status === 402) {
              var rem402 = extractRemaining(body);
              if (rem402 !== null) {
                availableCredits = rem402;
                if (lw && typeof lw.updateCreditsDisplay === 'function') lw.updateCreditsDisplay(rem402);
              }
              inFlight = false;
              if (lw && typeof lw.closeModal === 'function') lw.closeModal(false);
              toast((body && (body.error || body.message)) || 'Insufficient credits — top up to continue.', 'warn');
              if (lw && typeof lw.openTopUpModal === 'function') lw.openTopUpModal();
              else window.location.hash = '#topup';
              return null;
            }
            if (!response.ok) {
              throw new Error((body && (body.error || body.message)) || 'HTTP ' + response.status);
            }
            return body || {};
          });
      })
      .then(function (body) {
        if (!body) return;
        var rem = extractRemaining(body);
        if (rem !== null) {
          availableCredits = rem;
          if (lw && typeof lw.updateCreditsDisplay === 'function') lw.updateCreditsDisplay(rem);
        }

        var outer = body.data && typeof body.data === 'object' ? body.data : body;
        var inner = outer.data && typeof outer.data === 'object' ? outer.data : {};
        var matchesRaw =
          outer.matches || outer.jobs || outer.results ||
          inner.matches || inner.jobs || inner.results || [];

        var jobRecord = {
          id: String(outer.radar_id || outer.job_id || outer.id || inner.radar_id || inner.id || 'job_' + Date.now()),
          display_id: jobRef(outer.display_id ? outer : inner),
          roles: selectedRoles.slice(),
          location: selectedLocation,
          work_type: selectedWorkType,
          matches_per_day: plan.matches,
          credits_spent: Number(outer.credits_spent || inner.credits_spent || plan.credits) || plan.credits,
          days_elapsed: 1,
          days_remaining: TOTAL_DAYS,
          total_days: TOTAL_DAYS,
          status: 'active',
          email: accountEmail || '',
          created_at: new Date().toISOString(),
          expires_at: String(outer.expires_at || inner.expires_at || new Date(Date.now() + TOTAL_DAYS * 86400000).toISOString()),
          matches: normalizeMatches(matchesRaw)
        };

        writeJSON(JOB_KEY, jobRecord);
        inFlight = false;
        if (lw && typeof lw.closeModal === 'function') lw.closeModal(false);
        toast('5-Day Job Radar active — Day 1 matches ready.', 'success');

        if (window.location.hash === '#job-results') {
          window.renderJobRadarResults(jobRecord);
        } else {
          window.location.hash = '#job-results';
        }
      })
      .catch(function (err) {
        inFlight = false;
        setFormError((err && err.message) || 'Could not activate Job Radar. Please try again.');
        syncModalState();
      });
  }

  /* ============================ RESULTS VIEW ============================= */
  function copyText(text, btn) {
    var done = function () {
      if (!btn) return;
      var orig = btn.textContent;
      btn.textContent = '✓ Copied!';
      btn.classList.add('is-copied');
      window.setTimeout(function () {
        btn.textContent = orig;
        btn.classList.remove('is-copied');
      }, 2000);
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        fallbackCopy(text, done);
      });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, cb) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      cb();
    } catch (err) {
      toast('Copy failed — please copy manually.', 'warn');
    }
  }

  window.renderJobRadarResults = function (data) {
    var empty = $('#jrEmpty');
    var main = $('#jrMain');
    if (!empty || !main) return;

    var job = data || readJSON(JOB_KEY);
    if (!job) {
      empty.hidden = false;
      main.hidden = true;
      return;
    }

    empty.hidden = true;
    main.hidden = false;

    var ref = jobRef(job);
    var dayNum = Math.max(1, Math.min(TOTAL_DAYS, Number(job.days_elapsed) || 1));
    var totalDays = Number(job.total_days) || TOTAL_DAYS;
    var matches = normalizeMatches(job.matches || []);
    var mpd = Number(job.matches_per_day) || 3;
    var rolesText = Array.isArray(job.roles) && job.roles.length ? job.roles.join(' · ') : '—';
    var isCompleted = String(job.status || '').toLowerCase() === 'completed' || Number(job.days_remaining) === 0;

    var headerId = $('#jrHeaderId');
    if (headerId) headerId.textContent = ref;
    var headerStatus = $('#jrHeaderStatus');
    if (headerStatus) {
      headerStatus.textContent = isCompleted ? 'Completed · 5 of 5' : 'Day ' + dayNum + ' of ' + totalDays + ' · Active';
      headerStatus.className = 'hist-badge ' + (isCompleted ? 'muted' : 'ok');
    }

    var ringCard = $('#jrRingCard');
    if (ringCard) ringCard.classList.add('is-complete');
    var ringFill = $('#jrRingFill');
    if (ringFill) {
      var circ = 364.42;
      ringFill.style.strokeDashoffset = String(Math.max(0, circ * (1 - dayNum / totalDays)));
    }
    var ringLabel = $('#jrRingLabel');
    if (ringLabel) ringLabel.textContent = 'Day ' + dayNum;
    var ringSub = $('#jrRingSub');
    if (ringSub) ringSub.textContent = 'of ' + totalDays;
    var statusTitle = $('#jrStatusTitle');
    if (statusTitle) statusTitle.textContent = isCompleted ? 'Completed · 5 of 5' : 'Active · Day ' + dayNum + ' of ' + totalDays;
    var ringNote = $('#jrRingNote');
    if (ringNote) ringNote.textContent = ref + ' · ' + mpd + ' matches / day · 07:30 MYT';

    var metaEl = $('#jrJobMeta');
    if (metaEl) metaEl.textContent = 'Reference ' + ref + ' · Active through ' + formatDateMYT(job.expires_at);

    var summary = $('#jrJobSummary');
    if (summary) {
      summary.innerHTML =
        '<div class="summary-row"><dt>Radar ID</dt><dd><code>' + esc(ref) + '</code></dd></div>' +
        '<div class="summary-row"><dt>Target Roles</dt><dd>' + esc(rolesText) + '</dd></div>' +
        '<div class="summary-row"><dt>Location</dt><dd>' + esc(job.location || 'Remote') + '</dd></div>' +
        '<div class="summary-row"><dt>Work Type</dt><dd>' + esc(workTypeLabel(job.work_type)) + '</dd></div>' +
        '<div class="summary-row"><dt>Daily Volume</dt><dd><strong>' + mpd + ' matches / day</strong> · ' + totalDays + ' days</dd></div>' +
        '<div class="summary-row"><dt>Credits Used</dt><dd><strong>' + (Number(job.credits_spent) || 5) + ' credits</strong></dd></div>' +
        '<div class="summary-row"><dt>Delivery Email</dt><dd>' + esc(job.email || accountEmail || '—') + '</dd></div>';
    }

    var pill = $('#jrMatchPill');
    if (pill) pill.textContent = matches.length + ' match' + (matches.length === 1 ? '' : 'es');

    var grid = $('#jrMatchGrid');
    if (!grid) return;
    if (!matches.length) {
      grid.innerHTML = '<p class="empty-note">Your first CV-scored matches will appear here and in your 07:30 MYT inbox.</p>';
      return;
    }

    grid.innerHTML = matches
      .map(function (m, idx) {
        var scoreTone = m.score >= 85 ? 'ok' : m.score >= 70 ? 'warn' : 'muted';
        var whyHtml = m.whyFit.length
          ? '<div class="jr-why"><strong>Why You Fit</strong><ul>' +
            m.whyFit.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') +
            '</ul></div>'
          : '';
        var skillHtml = m.skillTip
          ? '<p class="jr-skill-tip"><strong>Skill to Mention:</strong> ' + esc(m.skillTip) + '</p>'
          : '';
        var introHtml = m.intro
          ? '<div class="jr-intro-box">' +
            '<div class="jr-intro-head"><span>3-Line Tailored Intro</span>' +
            '<button type="button" class="btn btn-ghost btn-sm jr-copy-btn" data-jr-copy="' + idx + '">Copy Intro</button></div>' +
            '<p class="jr-intro-text">' + esc(m.intro) + '</p>' +
            '</div>'
          : '';
        var applyHtml = m.url
          ? '<a class="btn btn-primary btn-sm" href="' + esc(m.url) + '" target="_blank" rel="noopener noreferrer">Apply / View Role ↗</a>'
          : '';
        return (
          '<article class="jr-match-card">' +
          '<div class="jr-match-top">' +
          '<div><h3 class="jr-match-title">' + esc(m.title) + '</h3>' +
          '<p class="jr-match-sub">' + esc(m.company) + ' · ' + esc(m.location) + ' · ' + esc(m.workType) + '</p></div>' +
          '<span class="hist-badge ' + scoreTone + ' jr-score-pill">' + m.score + '% Match</span>' +
          '</div>' +
          '<div class="jr-salary-row"><span>Salary / Rate:</span> <strong>' + esc(m.salary) + '</strong></div>' +
          whyHtml +
          skillHtml +
          introHtml +
          (applyHtml ? '<div class="jr-match-foot">' + applyHtml + '</div>' : '') +
          '</article>'
        );
      })
      .join('');

    $$('[data-jr-copy]', grid).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-jr-copy'));
        var item = matches[i];
        if (item && item.intro) copyText(item.intro, btn);
      });
    });
  };

  /* ============================ HISTORY VIEW ============================= */
  function normalizeHistoryItem(raw) {
    var item = raw && typeof raw === 'object' ? raw : {};
    var rolesRaw = item.roles || item.role_keywords || item.keywords || [];
    var roles = Array.isArray(rolesRaw)
      ? rolesRaw.map(String)
      : typeof rolesRaw === 'string' && rolesRaw.trim()
      ? rolesRaw.split(',').map(function (s) { return s.trim(); }).filter(Boolean)
      : [];
    var daysRem = item.days_remaining != null ? Number(item.days_remaining) : (item.days_left != null ? Number(item.days_left) : TOTAL_DAYS);
    if (!Number.isFinite(daysRem)) daysRem = TOTAL_DAYS;
    daysRem = Math.max(0, Math.min(TOTAL_DAYS, Math.round(daysRem)));
    var st = String(item.status || (daysRem === 0 ? 'completed' : 'active')).toLowerCase();
    return {
      id: String(item.radar_id || item.job_id || item.id || ''),
      display_id: jobRef(item),
      roles: roles,
      location: String(item.location || 'Remote'),
      work_type: String(item.work_type || 'both'),
      matches_per_day: Number(item.matches_per_day) || 3,
      credits_spent: Number(item.credits_spent || item.credits) || 5,
      days_remaining: daysRem,
      days_elapsed: Math.max(1, TOTAL_DAYS - daysRem + 1),
      total_days: TOTAL_DAYS,
      status: st === 'completed' || st === 'expired' || daysRem === 0 ? 'completed' : 'active',
      created_at: String(item.created_at || item.started_at || ''),
      expires_at: String(item.expires_at || ''),
      email: String(item.email || accountEmail || ''),
      matches: normalizeMatches(item.matches || item.jobs || item.results || [])
    };
  }

  window.renderJobRadarHistory = function (payload) {
    var pane = $('#historyJobRadar');
    if (!pane) return;

    var src = payload && payload.data && typeof payload.data === 'object' ? payload.data : (payload || {});
    var rawList = Array.isArray(payload)
      ? payload
      : Array.isArray(src.job_radar)
      ? src.job_radar
      : Array.isArray(src.job_radars)
      ? src.job_radars
      : [];

    jobRadarHistory = rawList.map(normalizeHistoryItem);
    writeJSON(JOBS_KEY, jobRadarHistory);

    var count = jobRadarHistory.length;
    $$('[data-hist-count="job_radar"]').forEach(function (el) { el.textContent = String(count); });
    $$('[data-hist-count-label="job_radar"]').forEach(function (el) {
      el.textContent = count + ' radar' + (count === 1 ? '' : 's');
    });

    if (!count) {
      pane.innerHTML =
        '<div class="hist-empty">' +
        '<p class="empty-note">No job radars yet. Upload your CV once for 5 days of tailored remote/MY/SG matches.</p>' +
        '<button type="button" class="btn btn-primary btn-sm" data-open-jobradar>Configure Job Radar →</button>' +
        '</div>';
      $$('[data-open-jobradar]', pane).forEach(function (btn) {
        btn.addEventListener('click', function () { window.openJobRadarModal(); });
      });
      return;
    }

    pane.innerHTML =
      '<div class="hist-list">' +
      jobRadarHistory
        .map(function (job, idx) {
          var active = job.status === 'active';
          var pct = Math.max(5, Math.min(100, Math.round((job.days_remaining / TOTAL_DAYS) * 100)));
          var rolesStr = job.roles.length ? job.roles.join(' · ') : 'Matched Roles';
          return (
            '<article class="hist-card' + (active ? '' : ' is-expired') + '">' +
            '<div class="hist-card-top">' +
            '<strong>' + esc(AGENT_NAME) + '</strong>' +
            '<span class="hist-id">' + esc(job.display_id) + '</span>' +
            '<span class="hist-badge ' + (active ? 'ok' : 'muted') + '">' + (active ? 'Active' : 'Completed') + '</span>' +
            '</div>' +
            '<p class="hist-sub">' + esc(rolesStr) + ' · ' + esc(job.location) + ' · ' + job.matches_per_day + ' matches/day</p>' +
            '<div class="hist-trading">' +
            '<span class="hist-trading-label"><strong>' + job.days_remaining + ' / ' + TOTAL_DAYS + '</strong> days left</span>' +
            '<span class="hist-badge ok">' + job.matches.length + ' matches</span>' +
            '</div>' +
            '<div class="watch-progress"><span style="width:' + pct + '%"></span></div>' +
            '<dl class="hist-meta">' +
            '<div><dt>Location</dt><dd>' + esc(job.location) + '</dd></div>' +
            '<div><dt>Credits spent</dt><dd>' + job.credits_spent + ' credits</dd></div>' +
            '<div><dt>Radar ID</dt><dd><code>' + esc(job.display_id) + '</code></dd></div>' +
            '</dl>' +
            '<div class="hist-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" data-jr-view="' + idx + '">View Matches</button>' +
            '</div>' +
            '</article>'
          );
        })
        .join('') +
      '</div>';

    $$('[data-jr-view]', pane).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-jr-view'));
        var item = jobRadarHistory[i];
        if (!item) return;
        writeJSON(JOB_KEY, item);
        if (window.location.hash === '#job-results') {
          window.renderJobRadarResults(item);
        } else {
          window.location.hash = '#job-results';
        }
      });
    });
  };

  /* ============================ BOOTSTRAP ================================ */
  function bindCardCtas() {
    document.addEventListener('click', function (event) {
      var target = event.target && event.target.closest
        ? event.target.closest('[data-open-jobradar-card], [data-open-jobradar]')
        : null;
      if (!target) return;
      event.preventDefault();
      if (typeof window.openJobRadarModal === 'function') {
        window.openJobRadarModal();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindCardCtas);
  } else {
    bindCardCtas();
  }
})();
