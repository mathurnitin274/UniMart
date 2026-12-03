/* ============================================================================
   UniMart — sign in
   Handles the direct-token path, the OTP path, and Google Sign-In.
   ========================================================================== */
(function () {
  'use strict';

  const { esc, param } = window.UI;

  const form = document.getElementById('login-form');
  const alertBox = document.getElementById('login-alert');
  const submitBtn = document.getElementById('login-submit');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');

  function nextUrl() {
    const target = param('redirect');
    // Only allow same-site relative redirects.
    if (target && !/^https?:\/\//i.test(target) && !target.startsWith('//')) return target;
    return 'marketplace.html';
  }

  function showError(message) {
    alertBox.textContent = message;
    alertBox.classList.remove('hidden');
  }

  function clearError() {
    alertBox.classList.add('hidden');
    alertBox.textContent = '';
  }

  function setBusy(busy, label) {
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? label || 'Signing in…' : 'Sign in';
  }

  function finishLogin(message) {
    clearError();
    showToast(message || 'Signed in successfully', 'success');
    setTimeout(() => {
      window.location.href = nextUrl();
    }, 420);
  }

  /* ------------------------------------------------------------ email login */
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearError();

      const email = emailInput.value.trim();
      const password = passwordInput.value;

      if (!email || !password) {
        showError('Enter both your email and password.');
        return;
      }
      if (!/^\S+@\S+\.\S+$/.test(email)) {
        showError('That email address does not look right.');
        return;
      }

      setBusy(true);

      try {
        const res = await window.API.auth.login(email, password);

        if (res.requiresOTP) {
          setBusy(false);
          window.showOtpModal({
            target: email,
            onVerify: async (code, close) => {
              const verify = await window.API.auth.verifyLoginOtp(email, code);
              if (verify && verify.data && verify.data.token) {
                close();
                finishLogin();
              } else {
                throw new Error(verify.message || 'That code was not accepted');
              }
            },
            onResend: async () => {
              await window.API.auth.login(email, password);
            },
          });
          return;
        }

        if (res && res.data && res.data.token) {
          finishLogin();
        } else {
          throw new Error(res.message || 'Sign in failed');
        }
      } catch (err) {
        setBusy(false);
        showError(err.message || 'Could not sign you in.');
      }
    });
  }

  /* -------------------------------------------------------- password toggle */
  const toggleBtn = document.getElementById('toggle-password');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const showing = passwordInput.type === 'text';
      passwordInput.type = showing ? 'password' : 'text';
      toggleBtn.textContent = showing ? '👁' : '🙈';
      toggleBtn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    });
  }

  /* ------------------------------------------------------------ demo fillers */
  function fill(email, password) {
    emailInput.value = email;
    passwordInput.value = password;
    clearError();
    emailInput.focus();
  }

  const fillStudent = document.getElementById('fill-student');
  const fillAdmin = document.getElementById('fill-admin');
  if (fillStudent) fillStudent.addEventListener('click', () => fill('priya@college.edu', 'secret123'));
  if (fillAdmin) fillAdmin.addEventListener('click', () => fill('admin@unimart.edu', 'admin123'));

  /* ------------------------------------------------------- Google Sign-In */
  async function initGoogle() {
    const host = document.getElementById('google-container');
    if (!host) return;

    let clientId = '';
    let mockAllowed = false;
    try {
      const res = await window.API.auth.googleClientId();
      clientId = (res && res.clientId) || '';
      mockAllowed = !!(res && res.mockAllowed);
    } catch {
      clientId = '';
    }

    if (!clientId) {
      host.innerHTML = `
        <button type="button" class="btn btn-secondary btn-block" id="google-fallback" disabled
                title="Set GOOGLE_CLIENT_ID in backend/.env to enable Google Sign-In">
          <span style="font-weight:800;letter-spacing:-0.02em;">
            <span style="color:#4285F4">G</span><span style="color:#EA4335">o</span><span style="color:#FBBC05">o</span><span style="color:#4285F4">g</span><span style="color:#34A853">l</span><span style="color:#EA4335">e</span>
          </span>
          Continue with Google
        </button>
        <p class="text-xs text-muted" style="margin-top:7px;text-align:center;">
          Google Sign-In isn't configured on this server — use your email and password above.
        </p>`;
      if (mockAllowed) {
        const note = host.querySelector('p');
        if (note) {
          note.innerHTML += ' <a href="#" id="google-mock">Use demo Google sign-in</a>';
          const mockLink = document.getElementById('google-mock');
          if (mockLink) {
            mockLink.addEventListener('click', async (e) => {
              e.preventDefault();
              setBusy(true, 'Signing in…');
              try {
                const r = await window.API.auth.googleLogin({
                  email: 'google.demo@college.edu',
                  name: 'Google Demo',
                });
                if (r && r.data && r.data.token) finishLogin('Signed in with demo Google');
                else throw new Error(r.message || 'Google sign-in failed');
              } catch (err) {
                setBusy(false);
                showError(err.message || 'Google sign-in failed.');
              }
            });
          }
        }
      }
      return;
    }

    if (!window.google || !window.google.accounts || !window.google.accounts.id) {
      await new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.onload = resolve;
        script.onerror = resolve;
        document.head.appendChild(script);
      });
    }

    if (!window.google || !window.google.accounts || !window.google.accounts.id) {
      host.innerHTML = '<p class="text-xs text-muted">Google Sign-In could not load.</p>';
      return;
    }

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (response) => {
        setBusy(true, 'Verifying…');
        try {
          const res = await window.API.auth.googleLogin({ idToken: response.credential });
          if (res && res.data && res.data.token) finishLogin('Signed in with Google');
          else throw new Error(res.message || 'Google sign-in failed');
        } catch (err) {
          setBusy(false);
          showError(err.message || 'Google sign-in failed.');
        }
      },
    });

    window.google.accounts.id.renderButton(host, {
      theme: window.Theme.current() === 'dark' ? 'filled_black' : 'outline',
      size: 'large',
      width: Math.min(host.clientWidth || 340, 380),
      text: 'continue_with',
      shape: 'rectangular',
    });
  }

  /* -------------------------------------------------------------------- boot */
  function boot() {
    // Already signed in? Bounce to the destination.
    if (window.Session.isAuthed() && !param('stay')) {
      window.location.replace(nextUrl());
      return;
    }
    initGoogle();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
