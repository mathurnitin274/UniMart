/* ============================================================================
   UniMart — registration
   Registers directly when OTP delivery is unavailable; shows the OTP modal
   only when the backend reports a code was actually sent.
   ========================================================================== */
(function () {
  'use strict';

  const { param } = window.UI;

  const form = document.getElementById('register-form');
  const alertBox = document.getElementById('register-alert');
  const submitBtn = document.getElementById('register-submit');
  const passwordInput = document.getElementById('password');
  const pwHint = document.getElementById('pw-hint');

  function nextUrl() {
    const target = param('redirect');
    if (target && !/^https?:\/\//i.test(target) && !target.startsWith('//')) return target;
    return 'marketplace.html';
  }

  function showError(message) {
    alertBox.textContent = message;
    alertBox.classList.remove('hidden');
    alertBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function clearError() {
    alertBox.classList.add('hidden');
    alertBox.textContent = '';
  }

  function setBusy(busy, label) {
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? label || 'Creating…' : 'Create account';
  }

  function readForm() {
    return {
      name: document.getElementById('name').value.trim(),
      email: document.getElementById('email').value.trim(),
      password: passwordInput.value,
      phone: document.getElementById('phone').value.trim(),
      college: document.getElementById('college').value.trim(),
      department: document.getElementById('department').value.trim(),
      year: document.getElementById('year').value,
    };
  }

  function validate(data) {
    if (!data.name) return 'Enter your full name.';
    if (!/^\S+@\S+\.\S+$/.test(data.email)) return 'Enter a valid email address.';
    if (data.password.length < 6) return 'Your password must be at least 6 characters.';
    if (!data.college) return 'Enter your college name.';
    if (!data.department) return 'Enter your department.';
    if (!data.year) return 'Select your year of study.';
    if (!document.getElementById('agree').checked)
      return 'Please accept the terms to continue.';
    return null;
  }

  function done(message) {
    showToast(message || 'Account created — welcome to UniMart!', 'success');
    setTimeout(() => {
      window.location.href = nextUrl();
    }, 480);
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearError();

      const data = readForm();
      const problem = validate(data);
      if (problem) {
        showError(problem);
        return;
      }

      setBusy(true);

      const payload = {
        name: data.name,
        email: data.email,
        password: data.password,
        college: data.college,
        department: data.department,
        year: data.year,
      };
      if (data.phone) payload.phone = data.phone;

      try {
        // Ask the server for a code. When email is not configured this returns
        // `delivered: false` and registration proceeds without an OTP.
        let otpRequired = true;
        try {
          const otpRes = await window.API.auth.sendOtp({ email: data.email });
          otpRequired = !!(otpRes && otpRes.delivered);
        } catch {
          otpRequired = false;
        }

        if (otpRequired) {
          setBusy(false);
          window.showOtpModal({
            target: data.phone || data.email,
            onVerify: async (code, close) => {
              const res = await window.API.auth.register({ ...payload, otp: code });
              if (res && res.success) {
                close();
                done();
              } else {
                throw new Error((res && res.message) || 'Registration failed');
              }
            },
            onResend: async () => {
              await window.API.auth.sendOtp({ email: data.email });
            },
          });
          return;
        }

        const res = await window.API.auth.register(payload);
        if (res && res.success) {
          done();
        } else {
          throw new Error((res && res.message) || 'Registration failed');
        }
      } catch (err) {
        setBusy(false);
        showError(err.message || 'Could not create your account.');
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
    });
  }

  if (passwordInput && pwHint) {
    passwordInput.addEventListener('input', () => {
      const len = passwordInput.value.length;
      if (!len) {
        pwHint.textContent = 'Use 6 or more characters.';
        pwHint.style.color = '';
      } else if (len < 6) {
        pwHint.textContent = `${6 - len} more character${6 - len === 1 ? '' : 's'} needed.`;
        pwHint.style.color = 'var(--danger)';
      } else {
        pwHint.textContent = 'Looks good.';
        pwHint.style.color = 'var(--success)';
      }
    });
  }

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
          Sign up with Google
        </button>
        <p class="text-xs text-muted" style="margin-top:7px;text-align:center;">
          Google Sign-In isn't configured on this server — register with your email above.
        </p>`;
      if (mockAllowed) {
        const note = host.querySelector('p');
        if (note) {
          note.innerHTML += ' <a href="#" id="google-mock">Use demo Google sign-up</a>';
          const mockLink = document.getElementById('google-mock');
          if (mockLink) {
            mockLink.addEventListener('click', async (e) => {
              e.preventDefault();
              setBusy(true, 'Creating account…');
              try {
                const r = await window.API.auth.googleLogin({
                  email: 'google.demo@college.edu',
                  name: 'Google Demo',
                });
                if (r && r.data && r.data.token) done('Account ready — welcome!');
                else throw new Error(r.message || 'Google sign-up failed');
              } catch (err) {
                setBusy(false);
                showError(err.message || 'Google sign-up failed.');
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

    if (!window.google || !window.google.accounts || !window.google.accounts.id) return;

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (response) => {
        setBusy(true, 'Verifying…');
        try {
          const res = await window.API.auth.googleLogin({ idToken: response.credential });
          if (res && res.data && res.data.token) done('Account ready — welcome!');
          else throw new Error(res.message || 'Google sign-up failed');
        } catch (err) {
          setBusy(false);
          showError(err.message || 'Google sign-up failed.');
        }
      },
    });

    window.google.accounts.id.renderButton(host, {
      theme: window.Theme.current() === 'dark' ? 'filled_black' : 'outline',
      size: 'large',
      width: Math.min(host.clientWidth || 360, 420),
      text: 'signup_with',
      shape: 'rectangular',
    });
  }

  function boot() {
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
