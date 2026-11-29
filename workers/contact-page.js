/* ============================================================================
   LiteWork — Contact Us page (#contact / #view-contact)
   ----------------------------------------------------------------------------
   Standalone module loaded after app.js. Binds the static contact form, handles
   signed-in prefill, validation, character count, honeypot, POST submission and
   the success state. Uses window.__LW + window.CONFIG only.
   ========================================================================== */
(function () {
  'use strict';

  var LW = window.__LW;
  var CFG = window.CONFIG || {};
  if (!LW) return;

  var API_BASE = String(LW.API_BASE || CFG.API_BASE || '').replace(/\/+$/, '');
  var CONTACT_URL = CFG.contactUrl || API_BASE + '/contact';
  var MAX_MESSAGE = 2000;
  var bound = false;
  var busy = false;

  function $(selector) {
    return document.querySelector(selector);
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

  function setError(message) {
    var el = $('#contactError');
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
    el.style.display = message ? 'block' : 'none';
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
  }

  function currentTopic() {
    var checked = document.querySelector(
      'input[name="contact_topic"]:checked'
    );
    return checked ? checked.value : 'other';
  }

  function applyEmailLock(user) {
    var emailEl = $('#contactEmail');
    if (!emailEl) return;

    var signedIn = !!(
      user &&
      user.email &&
      typeof LW.isLoggedIn === 'function' &&
      LW.isLoggedIn()
    );

    if (signedIn) {
      emailEl.value = user.email;
      emailEl.disabled = true;
      emailEl.setAttribute('tabindex', '-1');
      emailEl.setAttribute('aria-label', 'Your email (locked to your account)');
      emailEl.classList.add('is-locked');
    } else {
      emailEl.disabled = false;
      emailEl.removeAttribute('tabindex');
      emailEl.removeAttribute('aria-label');
      emailEl.classList.remove('is-locked');
    }
  }

  function syncPrefill(force) {
    var user = LW.user;
    var nameEl = $('#contactName');
    var emailEl = $('#contactEmail');

    if (user) {
      var name =
        user.name ||
        (LW.displayUserName ? LW.displayUserName(user) : '') ||
        '';
      if (nameEl && (force || !nameEl.value.trim()) && name) {
        nameEl.value = name;
      }
      if (emailEl && user.email) emailEl.value = user.email;
    }

    applyEmailLock(user);
  }

  function setBusy(value) {
    busy = !!value;
    var submit = $('#contactSubmit');
    var label = submit ? submit.querySelector('.contact-submit-label') : null;
    if (!submit) return;
    submit.disabled = busy;
    submit.classList.toggle('is-busy', busy);
    submit.setAttribute('aria-busy', busy ? 'true' : 'false');
    if (label) label.textContent = busy ? 'Sending…' : 'Send Message →';
  }

  function friendlyError(err) {
    if (err && err.status === 429) {
      return 'Too many messages. Please wait a moment and try again.';
    }
    if (err && err.status === 404) {
      return 'The contact form is not available right now. Please email us directly.';
    }
    if (err && err.status >= 500) {
      return 'The contact service is busy right now. Please try again shortly.';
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
    return 'Could not send your message. Check your connection and try again.';
  }

  function showSuccess(email) {
    var form = $('#contactForm');
    var success = $('#contactSuccess');
    var emailEl = $('#contactSuccessEmail');
    if (emailEl) emailEl.textContent = email || 'your email';
    if (form) form.hidden = true;
    if (success) {
      success.hidden = false;
      success.setAttribute('tabindex', '-1');
      try {
        success.focus();
      } catch (err) {
        /* ignore */
      }
    }
  }

  function resetForm() {
    var form = $('#contactForm');
    var success = $('#contactSuccess');
    var message = $('#contactMessage');
    var counter = $('#contactCounter');
    if (form) form.reset();
    if (success) success.hidden = true;
    if (form) form.hidden = false;
    setError('');
    syncPrefill(true);
    if (counter) counter.textContent = '0 / ' + MAX_MESSAGE;
    if (message) message.value = '';
    setBusy(false);
    var nameEl = $('#contactName');
    if (nameEl) nameEl.focus();
  }

  function updateCounter() {
    var message = $('#contactMessage');
    var counter = $('#contactCounter');
    if (!message || !counter) return;
    counter.textContent = String(message.value.length) + ' / ' + MAX_MESSAGE;
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;

    var nameEl = $('#contactName');
    var emailEl = $('#contactEmail');
    var messageEl = $('#contactMessage');
    var honeypot = $('#contactWebsiteHp');

    var name = nameEl ? nameEl.value.trim() : '';
    var email = emailEl ? emailEl.value.trim() : '';
    var message = messageEl ? messageEl.value.trim() : '';

    setError('');

    /* Honeypot: bots fill the off-screen field. Pretend success silently. */
    if (honeypot && honeypot.value.trim()) {
      showSuccess(email);
      return;
    }

    if (!name) {
      setError('Enter your name.');
      if (nameEl) nameEl.focus();
      return;
    }
    if (!isValidEmail(email)) {
      setError('Enter a valid email address (e.g. you@example.com).');
      if (emailEl) emailEl.focus();
      return;
    }
    if (!message) {
      setError('Tell us a little about what you need.');
      if (messageEl) messageEl.focus();
      return;
    }
    if (message.length > MAX_MESSAGE) {
      setError('Message must be ' + MAX_MESSAGE + ' characters or fewer.');
      if (messageEl) messageEl.focus();
      return;
    }

    var payload = {
      topic: currentTopic(),
      name: name,
      email: email,
      message: message,
      website_hp: '',
      page: 'contact',
      submitted_at: new Date().toISOString()
    };

    var headers =
      typeof LW.authHeaders === 'function'
        ? LW.authHeaders({ 'Content-Type': 'application/json' })
        : { 'Content-Type': 'application/json' };

    setBusy(true);

    LW.apiFetch(CONTACT_URL, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload)
    })
      .then(function (response) {
        return readJson(response).then(function (body) {
          if (!response.ok || (body && body.ok === false)) {
            var err = new Error('Contact request failed');
            err.status = response.status;
            err.body = body;
            throw err;
          }
          showSuccess(email);
        });
      })
      .catch(function (err) {
        setError(friendlyError(err));
      })
      .then(function () {
        setBusy(false);
      });
  }

  function init() {
    var form = $('#contactForm');
    if (!form) return;

    if (!bound) {
      bound = true;

      var message = $('#contactMessage');
      if (message) {
        message.addEventListener('input', updateCounter);
        updateCounter();
      }

      form.addEventListener('submit', handleSubmit);

      var sendAnother = $('#contactSendAnother');
      if (sendAnother) sendAnother.addEventListener('click', resetForm);
    }

    syncPrefill(false);

    /* If the page is opened directly with a token, app.js may still be
       refreshing /auth/me. Retry prefill once it resolves. */
    if (!LW.user && LW.getToken && LW.getToken() && LW.refreshSession) {
      LW.refreshSession().then(function () {
        syncPrefill(false);
      });
    }
  }

  window.LWContactPage = {
    mount: init,
    reset: resetForm
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
