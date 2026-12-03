/* ============================================================================
   UniMart — shared client layer
   API wrapper, auth session, theme, toasts, OTP modal, UI helpers.
   Loaded by every page before its page script.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- config */

  /*
   * Hosted API used by any non-local deployment (Vercel, GitHub Pages, a
   * tunneled dev box). Override without a rebuild with
   *   <script>window.UNIMART_API_BASE = 'https://example.com/api';</script>
   * before this file, or a ?api= query parameter on any page.
   *
   * The local paths stay first so `localhost:5000` (Express serving the static
   * frontend) and `localhost:5500` (serve-frontend.js) keep talking to the
   * machine's own API instead of the hosted one.
   *
   * NOTE: this value is baked in at build time, so it must be https and must
   * still be reachable whenever the deployed site is used.
   */
  const HOSTED_API_BASE = 'https://tar-ship-environment-provides.trycloudflare.com/api';

  const API_BASE = (function () {
    const override = (function () {
      if (typeof window.UNIMART_API_BASE === 'string' && window.UNIMART_API_BASE) {
        return window.UNIMART_API_BASE;
      }
      try {
        const fromQuery = new URLSearchParams(window.location.search).get('api');
        if (fromQuery) return fromQuery.replace(/\/$/, '');
      } catch {
        /* URLSearchParams unavailable — fall through */
      }
      return '';
    })();
    if (override) return override.replace(/\/$/, '');

    // Served from the Express app → same origin, no host needed.
    if (window.location.protocol === 'file:') return 'http://localhost:5000/api';
    const { hostname, port, origin } = window.location;
    const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
    // Static server on 5500 talks to the API on 5000.
    if (isLocal && port === '5500') return 'http://localhost:5000/api';
    if (isLocal) return origin.replace(/\/$/, '') + '/api';
    return HOSTED_API_BASE;
  })();

  const TOKEN_KEY = 'unimart_token';
  const USER_KEY = 'unimart_user';
  const THEME_KEY = 'unimart_theme';

  const PLACEHOLDER_IMG =
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#f2ebde"/><g fill="none" stroke="#d4c6b1" stroke-width="2"><rect x="140" y="112" width="120" height="86" rx="8"/><circle cx="170" cy="140" r="11"/><path d="M150 190l34-30 26 24 18-16 22 22"/></g></svg>`
    );

  /* ----------------------------------------------------------------- utils */
  const qs = (sel, root) => (root || document).querySelector(sel);
  const qsa = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[c]);
  }

  function money(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '0';
    return n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  }

  function timeAgo(dateStr) {
    if (!dateStr) return '';
    const then = new Date(dateStr).getTime();
    if (Number.isNaN(then)) return '';
    const diff = Date.now() - then;
    const mins = Math.floor(diff / 60000);

    if (mins < 1) return 'just now';
    if (mins < 60) return mins + 'm ago';
    const hours = Math.floor(mins / 60);
    if (hours < 24) return hours + 'h ago';
    const days = Math.floor(hours / 24);
    if (days < 7) return days + 'd ago';
    if (days < 30) return Math.floor(days / 7) + 'w ago';
    return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  function clockTime(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  }

  function initials(name) {
    return String(name || '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.charAt(0))
      .join('')
      .toUpperCase() || '?';
  }

  function avatarHTML(user, cls) {
    const name = user && (user.name || '');
    if (user && user.profileImage) {
      return `<img class="${cls}" src="${esc(user.profileImage)}" alt="${esc(name)}" loading="lazy" onerror="this.style.display='none'">`;
    }
    return `<span class="${cls}">${esc(initials(name))}</span>`;
  }

  function productImage(product) {
    const first = product && product.images && product.images[0];
    return first && first.url ? first.url : PLACEHOLDER_IMG;
  }

  /*
   * Remote listing photos are Unsplash/Cloudinary URLs that can 404 or be
   * slow. Without this, a dead URL renders as raw alt text inside the card.
   * Swapping to the inline SVG placeholder keeps the layout and the price
   * readable no matter what the image does.
   */
  function installImageFallback() {
    const mark = (img) => {
      if (img.dataset.fallbackApplied) return;
      img.dataset.fallbackApplied = '1';
      img.removeAttribute('srcset');
      img.src = PLACEHOLDER_IMG;
      img.classList.add('img-fallback');
    };

    document.addEventListener(
      'error',
      (e) => {
        const el = e.target;
        if (el && el.tagName === 'IMG' && el.src !== PLACEHOLDER_IMG) mark(el);
      },
      true
    );

    // Images that already failed before this listener attached.
    qsa('img').forEach((img) => {
      if (img.complete && img.naturalWidth === 0) mark(img);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installImageFallback);
  } else {
    installImageFallback();
  }

  const conditionClass = (c) =>
    'badge-' + String(c || '').toLowerCase().replace(/\s+/g, '-');

  function debounce(fn, wait) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  function param(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  function redirectToLogin(nextUrl) {
    const target = nextUrl || window.location.pathname.split('/').pop() + window.location.search;
    window.location.href = 'login.html?redirect=' + encodeURIComponent(target);
  }

  /* ---------------------------------------------------------------- toasts */
  const TOAST_ICONS = { success: '✓', danger: '✕', warning: '!', info: 'i' };

  function showToast(message, type) {
    type = type || 'info';
    let stack = qs('.toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'toast-stack';
      stack.setAttribute('role', 'status');
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
    }

    const el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.innerHTML =
      `<span class="toast-icon">${TOAST_ICONS[type] || 'i'}</span>` +
      `<span class="toast-msg">${esc(message)}</span>` +
      `<button class="toast-close" aria-label="Dismiss">&times;</button>`;

    stack.appendChild(el);

    const dismiss = () => {
      if (el.classList.contains('leaving')) return;
      el.classList.add('leaving');
      setTimeout(() => el.remove(), 230);
    };

    el.querySelector('.toast-close').addEventListener('click', dismiss);
    setTimeout(dismiss, type === 'danger' ? 6000 : 3800);
  }

  /* ----------------------------------------------------------------- theme */
  const Theme = {
    init() {
      const saved = localStorage.getItem(THEME_KEY);
      const prefersDark =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      const theme = saved || (prefersDark ? 'dark' : 'light');
      document.documentElement.setAttribute('data-theme', theme);
      return theme;
    },
    current() {
      return document.documentElement.getAttribute('data-theme') || 'light';
    },
    set(theme) {
      document.documentElement.setAttribute('data-theme', theme);
      localStorage.setItem(THEME_KEY, theme);
      return theme;
    },
    toggle() {
      return Theme.set(Theme.current() === 'dark' ? 'light' : 'dark');
    },
  };
  Theme.init();

  /* ------------------------------------------------------------------ http */
  function buildQuery(params) {
    if (!params) return '';
    // Accept a pre-built string or a plain object; never iterate a string.
    if (typeof params === 'string') return params ? (params[0] === '?' ? params : '?' + params) : '';

    const usp = new URLSearchParams();
    Object.keys(params).forEach((key) => {
      const val = params[key];
      if (val === undefined || val === null || val === '') return;
      if (Array.isArray(val)) {
        val.forEach((v) => {
          if (v !== undefined && v !== null && v !== '') usp.append(key, v);
        });
      } else {
        usp.append(key, val);
      }
    });
    const str = usp.toString();
    return str ? '?' + str : '';
  }

  class ApiError extends Error {
    constructor(message, status, payload) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.payload = payload;
    }
  }

  async function request(endpoint, options) {
    const opts = options || {};
    const headers = Object.assign({}, opts.headers);
    const token = localStorage.getItem(TOKEN_KEY);

    const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData;
    if (opts.body !== undefined && !isForm && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) headers.Authorization = 'Bearer ' + token;

    let res;
    try {
      res = await fetch(API_BASE + endpoint, Object.assign({}, opts, { headers }));
    } catch (networkErr) {
      throw new ApiError(
        'Cannot reach the server. Make sure the backend is running on port 5000.',
        0,
        null
      );
    }

    let data = null;
    const text = await res.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { message: text.slice(0, 200) };
      }
    }
    data = data || {};

    if (res.status === 401 && token) {
      // Stale or revoked token — clear it so the UI does not loop.
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }

    if (!res.ok) {
      throw new ApiError(data.message || 'Request failed (' + res.status + ')', res.status, data);
    }

    return data;
  }

  /* --------------------------------------------------------------- session */
  const Session = {
    save(payload) {
      if (!payload || !payload.token) return null;
      localStorage.setItem(TOKEN_KEY, payload.token);
      if (payload.user) localStorage.setItem(USER_KEY, JSON.stringify(payload.user));
      return payload.user;
    },
    user() {
      try {
        const raw = localStorage.getItem(USER_KEY);
        if (!raw) return null;
        const u = JSON.parse(raw);
        if (u && u.id && !u._id) u._id = u.id;
        if (u && u._id && !u.id) u.id = u._id;
        return u;
      } catch {
        return null;
      }
    },
    token() {
      return localStorage.getItem(TOKEN_KEY);
    },
    isAuthed() {
      return !!localStorage.getItem(TOKEN_KEY);
    },
    isAdmin() {
      const u = Session.user();
      return !!u && u.role === 'admin';
    },
    clear() {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    },
    async refresh() {
      if (!Session.isAuthed()) return null;
      try {
        const res = await request('/auth/profile');
        if (res && res.data) {
          localStorage.setItem(USER_KEY, JSON.stringify(res.data));
          return res.data;
        }
      } catch (err) {
        if (err.status === 401) Session.clear();
      }
      return null;
    },
  };

  /* -------------------------------------------------------------------- API */
  const API = {
    base: API_BASE,
    ApiError,
    request,

    auth: {
      register: async (payload) => {
        const res = await request('/auth/register', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res.data && res.data.token) Session.save(res.data);
        return res;
      },
      login: async (email, password) => {
        const res = await request('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        if (res.data && res.data.token) Session.save(res.data);
        return res;
      },
      verifyLoginOtp: async (email, otp) => {
        const res = await request('/auth/login/verify', {
          method: 'POST',
          body: JSON.stringify({ email, otp }),
        });
        if (res.data && res.data.token) Session.save(res.data);
        return res;
      },
      googleLogin: async (payload) => {
        const res = await request('/auth/google', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res.data && res.data.token) Session.save(res.data);
        return res;
      },
      googleClientId: () => request('/auth/google/client-id'),
      sendOtp: (payload) =>
        request('/auth/otp/send', { method: 'POST', body: JSON.stringify(payload) }),
      profile: () => request('/auth/profile'),
      updateProfile: (payload) =>
        request('/auth/profile', { method: 'PUT', body: JSON.stringify(payload) }),
      updateProfileImage: (formData) =>
        request('/auth/profile', { method: 'PUT', body: formData }),
      logout: () =>
        request('/auth/logout', { method: 'POST' }).catch(() => ({ success: true })),
    },

    products: {
      list: (params) => request('/products' + buildQuery(params)),
      get: (id) => request('/products/' + encodeURIComponent(id)),
      create: (formData) => request('/products', { method: 'POST', body: formData }),
      update: (id, formData) =>
        request('/products/' + encodeURIComponent(id), { method: 'PUT', body: formData }),
      remove: (id) => request('/products/' + encodeURIComponent(id), { method: 'DELETE' }),
      categoryCounts: () => request('/products/meta/categories'),
    },

    wishlist: {
      list: () => request('/wishlist'),
      ids: () => request('/wishlist/ids'),
      add: (id) => request('/wishlist/' + encodeURIComponent(id), { method: 'POST' }),
      remove: (id) => request('/wishlist/' + encodeURIComponent(id), { method: 'DELETE' }),
    },

    chat: {
      list: () => request('/chat'),
      start: (productId, sellerId) =>
        request('/chat', {
          method: 'POST',
          body: JSON.stringify({ productId, sellerId }),
        }),
      messages: (chatId, params) =>
        request('/chat/' + encodeURIComponent(chatId) + '/messages' + buildQuery(params)),
      send: (chatId, message) =>
        request('/chat/message', {
          method: 'POST',
          body: JSON.stringify({ chatId, message }),
        }),
      unreadCount: () => request('/chat/unread/count'),
    },

    ai: {
      generate: (payload) =>
        request('/ai/generate', { method: 'POST', body: JSON.stringify(payload) }),
    },

    admin: {
      stats: () => request('/admin/stats'),
      users: (params) => request('/admin/users' + buildQuery(params)),
      products: (params) => request('/admin/products' + buildQuery(params)),
      setProductStatus: (id, status) =>
        request('/admin/products/' + encodeURIComponent(id) + '/status', {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }),
    },

    tickets: {
      create: (payload) =>
        request('/tickets', { method: 'POST', body: JSON.stringify(payload) }),
      mine: () => request('/tickets'),
      get: (id) => request('/tickets/' + encodeURIComponent(id)),
      reply: (id, message) =>
        request('/tickets/' + encodeURIComponent(id) + '/responses', {
          method: 'POST',
          body: JSON.stringify({ message }),
        }),
      all: () => request('/tickets/admin/all'),
      setStatus: (id, status) =>
        request('/tickets/' + encodeURIComponent(id) + '/status', {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }),
    },
  };

  /* ------------------------------------------------------------- OTP modal */
  function showOtpModal(opts) {
    const options = opts || {};
    const target = options.target || 'your email';
    const onVerify = options.onVerify;
    const onResend = options.onResend;
    const canResend = typeof onResend === 'function';

    const existing = qs('.modal-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="otp-title">
        <div class="modal-icon">✉</div>
        <h2 id="otp-title">Enter verification code</h2>
        <p class="modal-desc">We sent a 6-digit code to <strong>${esc(target)}</strong>.<br>It expires in 5 minutes.</p>
        <form id="otp-form" autocomplete="one-time-code">
          <div class="otp-row">
            ${Array.from({ length: 6 }, (_, i) =>
              `<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" aria-label="Digit ${i + 1}" data-idx="${i}">`
            ).join('')}
          </div>
          <div class="otp-actions">
            <button type="button" class="btn btn-secondary" data-act="cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" data-act="submit">Verify</button>
          </div>
        </form>
        ${canResend ? '<p class="otp-resend">Didn\'t get it? <button type="button" data-act="resend">Resend code</button></p>' : ''}
      </div>
    `;
    document.body.appendChild(backdrop);

    const inputs = qsa('.otp-row input', backdrop);
    const form = qs('#otp-form', backdrop);
    const submitBtn = qs('[data-act="submit"]', backdrop);
    const resendBtn = qs('[data-act="resend"]', backdrop);

    const close = () => {
      backdrop.classList.add('closing');
      setTimeout(() => backdrop.remove(), 180);
    };

    const readCode = () => inputs.map((i) => i.value).join('');

    const setBusy = (busy) => {
      submitBtn.disabled = busy;
      submitBtn.textContent = busy ? 'Verifying…' : 'Verify';
      inputs.forEach((i) => {
        i.disabled = busy;
      });
    };

    const submit = async () => {
      const code = readCode();
      if (code.length !== 6) {
        showToast('Enter all 6 digits', 'warning');
        const next = inputs.find((i) => !i.value) || inputs[5];
        next.focus();
        return;
      }
      setBusy(true);
      try {
        await onVerify(code, close);
      } catch (err) {
        showToast(err.message || 'Verification failed', 'danger');
        setBusy(false);
        inputs.forEach((i) => {
          i.value = '';
          i.classList.remove('filled');
        });
        inputs[0].focus();
      }
    };

    inputs.forEach((input, idx) => {
      input.addEventListener('input', () => {
        input.value = input.value.replace(/\D/g, '').slice(0, 1);
        input.classList.toggle('filled', !!input.value);
        if (input.value && idx < inputs.length - 1) inputs[idx + 1].focus();
        if (readCode().length === 6) submit();
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !input.value && idx > 0) {
          inputs[idx - 1].focus();
          inputs[idx - 1].value = '';
          inputs[idx - 1].classList.remove('filled');
        }
        if (e.key === 'ArrowLeft' && idx > 0) inputs[idx - 1].focus();
        if (e.key === 'ArrowRight' && idx < inputs.length - 1) inputs[idx + 1].focus();
      });

      input.addEventListener('paste', (e) => {
        e.preventDefault();
        const digits = (e.clipboardData || window.clipboardData)
          .getData('text')
          .replace(/\D/g, '')
          .slice(0, 6);
        if (!digits) return;
        digits.split('').forEach((d, i) => {
          if (inputs[i]) {
            inputs[i].value = d;
            inputs[i].classList.add('filled');
          }
        });
        const next = Math.min(digits.length, 5);
        inputs[next].focus();
        if (digits.length === 6) submit();
      });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submit();
    });

    qs('[data-act="cancel"]', backdrop).addEventListener('click', close);

    if (resendBtn) {
      resendBtn.addEventListener('click', async () => {
        resendBtn.disabled = true;
        resendBtn.textContent = 'Sending…';
        try {
          await onResend();
          showToast('A new code is on its way', 'success');
        } catch (err) {
          showToast(err.message || 'Could not resend the code', 'danger');
        } finally {
          resendBtn.disabled = false;
          resendBtn.textContent = 'Resend code';
        }
      });
    }

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });

    document.addEventListener('keydown', function onEsc(e) {
      if (e.key === 'Escape') {
        close();
        document.removeEventListener('keydown', onEsc);
      }
    });

    inputs[0].focus();
    return { close };
  }

  /* ------------------------------------------------------------- auth gate */
  function requireAuth(opts) {
    const options = opts || {};
    if (!Session.isAuthed()) {
      showToast('Please sign in to continue', 'warning');
      setTimeout(() => redirectToLogin(options.next), 500);
      return false;
    }
    if (options.admin && !Session.isAdmin()) {
      showToast('That area is for administrators only', 'danger');
      setTimeout(() => {
        window.location.href = 'marketplace.html';
      }, 900);
      return false;
    }
    return true;
  }

  /* ------------------------------------------------------- product card UI */
  function productCard(product, opts) {
    const options = opts || {};
    const id = product._id || product.id;
    const wished = options.wishlisted;
    const sold = product.status && product.status !== 'available';
    const seller = product.sellerId && typeof product.sellerId === 'object' ? product.sellerId : null;

    return `
      <a class="prod-card" href="product-details.html?id=${encodeURIComponent(id)}">
        <div class="prod-media">
          <img src="${esc(productImage(product))}" alt="${esc(product.title)}" loading="lazy">
          ${sold ? '<span class="prod-flag sold">Sold</span>' : ''}
          <button class="wish-btn${wished ? ' active' : ''}" type="button"
                  data-wish="${esc(id)}" aria-label="Save to wishlist"
                  aria-pressed="${wished ? 'true' : 'false'}">${wished ? '♥' : '♡'}</button>
        </div>
        <div class="prod-body">
          <span class="prod-cat">${esc(product.category || 'Other')}</span>
          <h3 class="prod-title">${esc(product.title)}</h3>
          <div class="prod-meta">
            <span class="prod-price"><span class="cur">₹</span>${money(product.price)}</span>
            <span class="badge ${conditionClass(product.condition)}">${esc(product.condition)}</span>
          </div>
          <div class="prod-foot">
            <span class="prod-seller">
              ${seller ? avatarHTML(seller, 'ava') : ''}
              <span>${esc(seller ? seller.name : 'UniMart seller')}</span>
            </span>
            <span>${timeAgo(product.createdAt)}</span>
          </div>
        </div>
      </a>
    `;
  }

  /* Bind wishlist heart buttons inside a container. */
  function bindWishButtons(root, onChange) {
    qsa('[data-wish]', root).forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (!Session.isAuthed()) {
          showToast('Sign in to save items', 'warning');
          setTimeout(() => redirectToLogin(), 600);
          return;
        }

        const id = btn.getAttribute('data-wish');
        const wasActive = btn.classList.contains('active');
        btn.disabled = true;

        try {
          if (wasActive) await API.wishlist.remove(id);
          else await API.wishlist.add(id);

          btn.classList.toggle('active');
          btn.textContent = wasActive ? '♡' : '♥';
          btn.setAttribute('aria-pressed', wasActive ? 'false' : 'true');
          showToast(wasActive ? 'Removed from wishlist' : 'Saved to wishlist', 'success');
          if (typeof onChange === 'function') onChange(id, !wasActive);
        } catch (err) {
          showToast(err.message, 'danger');
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  /* ------------------------------------------------------------- exports */
  window.API = API;
  window.Session = Session;
  window.Theme = Theme;
  window.UI = {
    esc, money, timeAgo, clockTime, initials, avatarHTML, productImage,
    conditionClass, debounce, param, redirectToLogin, productCard,
    bindWishButtons, PLACEHOLDER_IMG,
  };
  window.showToast = showToast;
  window.showOtpModal = showOtpModal;
  window.requireAuth = requireAuth;

  // Backwards-compatible aliases used by a few older page scripts.
  window.ThemeUtil = Theme;
  window.API.auth.getCurrentUser = Session.user;
  window.API.auth.isAuthenticated = Session.isAuthed;
  window.API.products.getAll = API.products.list;
  window.API.products.getOne = API.products.get;
  window.API.wishlist.get = API.wishlist.list;
  window.API.chat.getAll = API.chat.list;
  window.API.chat.getMessages = API.chat.messages;
  window.API.chat.sendMessage = API.chat.send;
  window.API.tickets.getMyTickets = API.tickets.mine;
  window.API.tickets.getDetails = API.tickets.get;
  window.API.tickets.addResponse = API.tickets.reply;
  window.API.tickets.adminGetAll = API.tickets.all;
  window.API.tickets.adminUpdateStatus = API.tickets.setStatus;
  window.API.admin.updateProductStatus = API.admin.setProductStatus;
  window.API.ai.generateDescription = API.ai.generate;
})();
