/* ============================================================================
   UniMart — profile
   Tabs for listings / saved / settings, avatar upload, and inline editing.
   ========================================================================== */
(function () {
  'use strict';

  const { esc, money, timeAgo, initials, productCard, bindWishButtons, PLACEHOLDER_IMG } = window.UI;

  let user = null;
  let myListings = [];
  let listingFilter = '';

  /* ------------------------------------------------------------- rendering */
  function paintIdentity(u) {
    document.getElementById('ava').src = u.profileImage || PLACEHOLDER_IMG;
    document.getElementById('ava').alt = `${u.name || 'User'} profile photo`;
    document.getElementById('name').textContent = u.name || 'Unnamed student';
    document.getElementById('email').textContent = u.email || '';

    const roleBadge = document.getElementById('role-badge');
    roleBadge.textContent = u.role === 'admin' ? 'Administrator' : 'Student';
    roleBadge.className = 'badge ' + (u.role === 'admin' ? 'badge-admin' : 'badge-brand');

    document.getElementById('fact-college').textContent = u.college || 'No college set';
    document.getElementById('fact-dept').textContent = u.department || 'No department set';
    document.getElementById('fact-year').textContent = u.year || 'No year set';
    document.getElementById('fact-phone').textContent = u.phone || 'No phone set';

    if (u.role === 'admin') {
      document.getElementById('admin-link').classList.remove('hidden');
    }
  }

  function paintSettings(u) {
    document.getElementById('f-name').value = u.name || '';
    document.getElementById('f-phone').value = u.phone || '';
    document.getElementById('f-college').value = u.college || '';
    document.getElementById('f-dept').value = u.department || '';
    document.getElementById('f-year').value = u.year || '';
    document.getElementById('f-email').value = u.email || '';
  }

  function listingRow(p) {
    const sold = p.status === 'sold';
    const removed = p.status === 'removed';
    const badge = sold
      ? '<span class="badge badge-sold">Sold</span>'
      : removed
        ? '<span class="badge badge-removed">Removed</span>'
        : '<span class="badge badge-available">Live</span>';

    return `
      <div class="panel" data-listing="${esc(p._id)}" style="margin-bottom:12px;">
        <div class="panel-body" style="display:flex;gap:14px;align-items:center;">
          <img src="${esc(window.UI.productImage(p))}" alt="${esc(p.title)}"
               style="width:72px;height:72px;border-radius:var(--r-sm);object-fit:cover;border:1px solid var(--border);flex-shrink:0;">
          <div style="min-width:0;flex:1;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <a href="product-details.html?id=${encodeURIComponent(p._id)}"
                 style="font-weight:700;font-size:.9rem;color:var(--text);">${esc(p.title)}</a>
              ${badge}
            </div>
            <div class="text-xs text-muted" style="margin-top:4px;">
              ₹${money(p.price)} · ${esc(p.category)} · ${esc(p.condition)}
              ${p.createdAt ? ' · ' + timeAgo(p.createdAt) : ''}
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            ${!sold && !removed ? `<button class="btn btn-secondary btn-sm" data-sold="${esc(p._id)}">Mark sold</button>` : ''}
            <a href="sell-product.html?id=${encodeURIComponent(p._id)}" class="btn btn-secondary btn-sm">Edit</a>
            <button class="btn btn-outline-danger btn-sm" data-del="${esc(p._id)}">Delete</button>
          </div>
        </div>
      </div>`;
  }

  function paintListings() {
    const grid = document.getElementById('listings-grid');
    const loading = document.getElementById('listings-loading');
    const empty = document.getElementById('listings-empty');
    const summary = document.getElementById('listings-summary');

    loading.classList.add('hidden');

    const shown = listingFilter
      ? myListings.filter((p) => p.status === listingFilter)
      : myListings;

    if (!shown.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      summary.textContent = myListings.length
        ? `No ${listingFilter === 'sold' ? 'sold' : 'live'} listings.`
        : 'You have no listings yet.';
      return;
    }

    empty.classList.add('hidden');
    summary.textContent = `${shown.length} listing${shown.length === 1 ? '' : 's'}`;
    grid.className = '';
    grid.innerHTML = shown.map(listingRow).join('');

    grid.querySelectorAll('[data-del]').forEach((b) => {
      b.addEventListener('click', () => removeListing(b.getAttribute('data-del'), b));
    });
    grid.querySelectorAll('[data-sold]').forEach((b) => {
      b.addEventListener('click', () => markSold(b.getAttribute('data-sold'), b));
    });
  }

  /* ---------------------------------------------------------------- actions */
  async function removeListing(id, btn) {
    if (!window.confirm('Delete this listing permanently? This cannot be undone.')) return;
    btn.disabled = true;
    try {
      await window.API.products.remove(id);
      myListings = myListings.filter((p) => String(p._id) !== String(id));
      paintListings();
      showToast('Listing deleted', 'success');
    } catch (err) {
      btn.disabled = false;
      showToast(err.message || 'Could not delete that listing', 'danger');
    }
  }

  async function markSold(id, btn) {
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const fd = new FormData();
      fd.append('status', 'sold');
      await window.API.products.update(id, fd);
      const item = myListings.find((p) => String(p._id) === String(id));
      if (item) item.status = 'sold';
      paintListings();
      showToast('Marked as sold', 'success');
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Mark sold';
      showToast(err.message || 'Could not update that listing', 'danger');
    }
  }

  /* ------------------------------------------------------------------ loads */
  async function loadListings() {
    try {
      const uid = (user && (user._id || user.id)) || '';
      const res = await window.API.products.list({ sellerId: uid, limit: 100, includeAllStatuses: true });
      myListings = (res && res.data) || [];
    } catch (err) {
      myListings = [];
      showToast(err.message || 'Could not load your listings', 'danger');
    }
    paintListings();
  }

  async function loadSaved() {
    const loading = document.getElementById('saved-loading');
    const empty = document.getElementById('saved-empty');
    const grid = document.getElementById('saved-grid');

    try {
      const res = await window.API.wishlist.list();
      const items = ((res && res.data) || [])
        .map((w) => w.productId)
        .filter((p) => p && typeof p === 'object');

      loading.classList.add('hidden');

      if (!items.length) {
        empty.classList.remove('hidden');
        grid.innerHTML = '';
        return;
      }

      empty.classList.add('hidden');
      grid.innerHTML = items.map((p) => productCard(p, { wishlisted: true })).join('');
      bindWishButtons(grid, (id, nowSaved) => {
        if (!nowSaved) {
          const el = grid.querySelector(`[data-wish="${id}"]`);
          if (el) el.closest('.prod-card').remove();
          if (!grid.querySelector('.prod-card')) {
            empty.classList.remove('hidden');
          }
        }
      });
    } catch (err) {
      loading.classList.add('hidden');
      empty.classList.remove('hidden');
    }
  }

  /* ------------------------------------------------------------------ tabs */
  function wireTabs() {
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const name = tab.getAttribute('data-tab');
        tabs.forEach((t) => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.tab-pane').forEach((p) => {
          p.classList.toggle('active', p.id === `pane-${name}`);
        });
        // Reflect the tab in the URL so refreshes keep context.
        const url = new URL(window.location.href);
        url.searchParams.set('tab', name);
        window.history.replaceState({}, '', url);
      });
    });

    const wanted = new URLSearchParams(window.location.search).get('tab');
    if (wanted) {
      const t = document.querySelector(`.tab[data-tab="${wanted}"]`);
      if (t) t.click();
    }
  }

  /* -------------------------------------------------------------- settings */
  function wireSettings() {
    const form = document.getElementById('settings-form');
    const alertBox = document.getElementById('settings-alert');
    const saveBtn = document.getElementById('save-btn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      alertBox.classList.add('hidden');

      const payload = {
        name: document.getElementById('f-name').value.trim(),
        phone: document.getElementById('f-phone').value.trim(),
        college: document.getElementById('f-college').value.trim(),
        department: document.getElementById('f-dept').value.trim(),
        year: document.getElementById('f-year').value,
      };

      if (!payload.name) {
        alertBox.textContent = 'Your name cannot be empty.';
        alertBox.classList.remove('hidden');
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving…';

      try {
        const res = await window.API.auth.updateProfile(payload);
        if (!res || !res.success) throw new Error((res && res.message) || 'Update failed');

        user = res.data || { ...user, ...payload };
        if (user.id && !user._id) user._id = user.id;
        localStorage.setItem('unimart_user', JSON.stringify(user));

        paintIdentity(user);
        paintSettings(user);
        showToast('Profile updated', 'success');

        // Refresh the navbar so the avatar and name update everywhere.
        if (window.Navbar && typeof window.Navbar.render === 'function') window.Navbar.render();
      } catch (err) {
        alertBox.textContent = err.message || 'Could not save your changes.';
        alertBox.classList.remove('hidden');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save changes';
      }
    });

    document.getElementById('logout-btn').addEventListener('click', async () => {
      try { await window.API.auth.logout(); } catch { /* ignore */ }
      window.Session.clear();
      window.location.href = 'index.html';
    });
  }

  function wireAvatar() {
    const input = document.getElementById('ava-input');
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;

      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        showToast('Please choose a JPEG, PNG or WebP image', 'warning');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        showToast('That image is over 5 MB', 'warning');
        return;
      }

      const ava = document.getElementById('ava');
      const localUrl = URL.createObjectURL(file);
      ava.src = localUrl;

      try {
        const fd = new FormData();
        fd.append('profileImage', file);
        // Send the current fields so the update doesn't blank them out.
        fd.append('name', user.name || '');
        fd.append('college', user.college || '');
        fd.append('department', user.department || '');
        fd.append('year', user.year || '');
        if (user.phone) fd.append('phone', user.phone);

        const res = await window.API.auth.updateProfileImage(fd);
        if (!res || !res.success) throw new Error((res && res.message) || 'Upload failed');

        user = res.data || user;
        localStorage.setItem('unimart_user', JSON.stringify(user));
        paintIdentity(user);
        showToast('Photo updated', 'success');
        if (window.Navbar && typeof window.Navbar.render === 'function') window.Navbar.render();
      } catch (err) {
        ava.src = user.profileImage || PLACEHOLDER_IMG;
        showToast(err.message || 'Could not upload that photo', 'danger');
      } finally {
        URL.revokeObjectURL(localUrl);
        input.value = '';
      }
    });
  }

  /* ------------------------------------------------------------- bootstrap */
  async function boot() {
    if (!window.Session.isAuthed()) {
      window.UI.redirectToLogin('profile.html');
      return;
    }

    user = window.Session.user();
    if (user) {
      paintIdentity(user);
      paintSettings(user);
    }

    wireTabs();
    wireSettings();
    wireAvatar();

    document.querySelectorAll('#listing-filters .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#listing-filters .chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        listingFilter = chip.getAttribute('data-status') || '';
        paintListings();
      });
    });

    // Pull the freshest copy of the profile from the server.
    try {
      const res = await window.API.auth.profile();
      if (res && res.data) {
        user = res.data;
        if (user.id && !user._id) user._id = user.id;
        localStorage.setItem('unimart_user', JSON.stringify(user));
        paintIdentity(user);
        paintSettings(user);
      }
    } catch { /* keep the cached copy */ }

    await Promise.all([loadListings(), loadSaved()]);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
