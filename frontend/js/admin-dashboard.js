/* ============================================================================
   UniMart — admin dashboard
   Stats, category breakdown, and tables for listings / members / tickets.
   ========================================================================== */
(function () {
  'use strict';

  const { esc, money, timeAgo, initials, debounce } = window.UI;

  let productsPage = 1;
  let productQuery = { q: '', status: '' };
  let productPages = 1;

  /* ---------------------------------------------------------------- badges */
  function statusBadge(s) {
    const map = { available: 'badge-available', sold: 'badge-sold', removed: 'badge-removed' };
    return `<span class="badge ${map[s] || 'badge-ghost'}">${esc(s)}</span>`;
  }

  function ticketStatusBadge(s) {
    const map = {
      Open: 'badge-open', 'In Progress': 'badge-in-progress',
      Resolved: 'badge-resolved', Closed: 'badge-closed',
    };
    return `<span class="badge ${map[s] || 'badge-ghost'}">${esc(s)}</span>`;
  }

  function priorityBadge(p) {
    const map = { High: 'badge-high', Medium: 'badge-medium', Low: 'badge-low' };
    return `<span class="badge ${map[p] || 'badge-ghost'}">${esc(p || 'Medium')}</span>`;
  }

  /* ----------------------------------------------------------------- stats */
  async function loadStats() {
    try {
      const res = await window.API.admin.stats();
      const d = (res && res.data) || {};

      document.getElementById('s-users').textContent = d.users ?? '—';
      document.getElementById('s-products').textContent = d.products ?? '—';
      document.getElementById('s-products-sub').textContent =
        `${d.available ?? 0} available · ${d.sold ?? 0} sold · ${d.removed ?? 0} removed`;
      document.getElementById('s-value').textContent = d.inventoryValue != null
        ? '₹' + money(d.inventoryValue)
        : '—';
      document.getElementById('s-tickets').textContent = d.openTickets ?? '—';
      document.getElementById('s-chats').textContent = d.chats ?? '—';

      paintCategories(d.byCategory || []);
    } catch (err) {
      showToast(err.message || 'Could not load stats', 'danger');
    }
  }

  function paintCategories(rows) {
    const host = document.getElementById('category-breakdown');
    if (!rows.length) {
      host.innerHTML = '<p class="text-sm text-muted">No listings yet.</p>';
      return;
    }

    const max = Math.max(...rows.map((r) => r.count), 1);

    host.innerHTML = rows.map((r) => {
      const pct = Math.round((r.count / max) * 100);
      return `
        <div style="margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;font-size:.83rem;margin-bottom:5px;">
            <span style="font-weight:600;">${esc(r.category || 'Other')}</span>
            <span class="text-muted">${r.count}</span>
          </div>
          <div style="height:7px;border-radius:99px;background:var(--surface-inset);overflow:hidden;">
            <div style="height:100%;width:${pct}%;border-radius:99px;background:linear-gradient(90deg,var(--brand-600),var(--brand-400));"></div>
          </div>
        </div>`;
    }).join('');
  }

  /* -------------------------------------------------------------- products */
  async function loadProducts() {
    const body = document.getElementById('products-body');
    body.innerHTML = '<tr><td colspan="6"><div class="loading-block"><div class="spinner"></div></div></td></tr>';

    try {
      const params = { page: productsPage, limit: 20 };
      if (productQuery.status) params.status = productQuery.status;

      const res = await window.API.admin.products(params);
      let items = (res && res.data) || [];

      // Client-side title filter (admin endpoint has no text search).
      if (productQuery.q) {
        const q = productQuery.q.toLowerCase();
        items = items.filter((p) => String(p.title || '').toLowerCase().includes(q));
      }

      const pg = (res && res.pagination) || {};
      productPages = pg.pages || 1;

      if (!items.length) {
        body.innerHTML = '<tr><td colspan="6" class="text-center text-muted" style="padding:26px;">No listings match.</td></tr>';
      } else {
        body.innerHTML = items.map((p) => {
          const seller = p.sellerId && typeof p.sellerId === 'object' ? p.sellerId : null;
          return `
            <tr>
              <td>
                <a href="product-details.html?id=${encodeURIComponent(p._id)}"
                   style="font-weight:600;color:var(--text);">${esc(p.title)}</a>
                <div class="text-xs text-muted">${esc(p.condition || '')}</div>
              </td>
              <td class="text-sm">${esc(seller ? seller.name : '—')}</td>
              <td class="text-sm">${esc(p.category || '—')}</td>
              <td class="text-sm" style="text-align:right;">₹${money(p.price)}</td>
              <td>${statusBadge(p.status)}</td>
              <td style="text-align:right;white-space:nowrap;">
                ${p.status !== 'removed'
                  ? `<button class="btn btn-outline-danger btn-sm" data-remove="${esc(p._id)}">Remove</button>`
                  : `<button class="btn btn-secondary btn-sm" data-restore="${esc(p._id)}">Restore</button>`}
              </td>
            </tr>`;
        }).join('');

        body.querySelectorAll('[data-remove]').forEach((b) => {
          b.addEventListener('click', () => setStatus(b.getAttribute('data-remove'), 'removed', b));
        });
        body.querySelectorAll('[data-restore]').forEach((b) => {
          b.addEventListener('click', () => setStatus(b.getAttribute('data-restore'), 'available', b));
        });
      }

      document.getElementById('p-label').textContent = `Page ${productsPage} of ${productPages}`;
      document.getElementById('p-prev').disabled = productsPage <= 1;
      document.getElementById('p-next').disabled = productsPage >= productPages;
    } catch (err) {
      body.innerHTML = `<tr><td colspan="6" class="text-center text-danger" style="padding:26px;">${esc(err.message || 'Failed to load')}</td></tr>`;
    }
  }

  async function setStatus(id, status, btn) {
    btn.disabled = true;
    try {
      await window.API.admin.setProductStatus(id, status);
      showToast(`Listing ${status === 'removed' ? 'removed' : 'restored'}`, 'success');
      await Promise.all([loadProducts(), loadStats()]);
    } catch (err) {
      btn.disabled = false;
      showToast(err.message || 'Could not update', 'danger');
    }
  }

  /* ----------------------------------------------------------------- users */
  async function loadUsers(q) {
    const body = document.getElementById('users-body');
    body.innerHTML = '<tr><td colspan="6"><div class="loading-block"><div class="spinner"></div></div></td></tr>';

    try {
      const res = await window.API.admin.users({ q: q || '', limit: 100 });
      const items = (res && res.data) || [];
      const total = (res && res.pagination && res.pagination.total) || items.length;

      document.getElementById('user-count').textContent =
        `${total} member${total === 1 ? '' : 's'}`;

      if (!items.length) {
        body.innerHTML = '<tr><td colspan="6" class="text-center text-muted" style="padding:26px;">No members match.</td></tr>';
        return;
      }

      body.innerHTML = items.map((u) => `
        <tr>
          <td style="font-weight:600;">${esc(u.name)}</td>
          <td class="text-sm">${esc(u.email)}</td>
          <td class="text-sm">${esc(u.college || '—')}</td>
          <td class="text-sm">${esc(u.year || '—')}</td>
          <td><span class="badge ${u.role === 'admin' ? 'badge-admin' : 'badge-ghost'}">${esc(u.role)}</span></td>
          <td class="text-xs text-muted">${esc(u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : '—')}</td>
        </tr>`).join('');
    } catch (err) {
      body.innerHTML = `<tr><td colspan="6" class="text-center text-danger" style="padding:26px;">${esc(err.message || 'Failed to load')}</td></tr>`;
    }
  }

  /* --------------------------------------------------------------- tickets */
  async function loadTickets() {
    const body = document.getElementById('tickets-body');
    body.innerHTML = '<tr><td colspan="6"><div class="loading-block"><div class="spinner"></div></div></td></tr>';

    try {
      const res = await window.API.tickets.all();
      const items = (res && res.data) || [];

      if (!items.length) {
        body.innerHTML = '<tr><td colspan="6" class="text-center text-muted" style="padding:26px;">No tickets.</td></tr>';
        return;
      }

      body.innerHTML = items.map((t) => {
        const user = t.user && typeof t.user === 'object' ? t.user : null;
        return `
          <tr>
            <td>
              <div style="font-weight:600;">${esc(t.title)}</div>
              <div class="text-xs text-muted">#${esc(String(t._id).slice(-6))} · ${esc(timeAgo(t.createdAt))}</div>
            </td>
            <td class="text-sm">
              ${esc(user ? user.name : '—')}
              <div class="text-xs text-muted">${esc(user ? user.email : '')}</div>
            </td>
            <td class="text-sm">${esc(t.category || '—')}</td>
            <td>${priorityBadge(t.priority)}</td>
            <td>${ticketStatusBadge(t.status)}</td>
            <td style="text-align:right;">
              <select class="input" data-ticket="${esc(t._id)}" style="width:auto;min-width:126px;font-size:.8rem;padding:6px 9px;">
                ${['Open', 'In Progress', 'Resolved', 'Closed'].map((s) =>
                  `<option value="${s}"${s === t.status ? ' selected' : ''}>${s}</option>`).join('')}
              </select>
            </td>
          </tr>`;
      }).join('');

      body.querySelectorAll('[data-ticket]').forEach((sel) => {
        sel.addEventListener('change', async () => {
          const id = sel.getAttribute('data-ticket');
          sel.disabled = true;
          try {
            await window.API.tickets.setStatus(id, sel.value);
            showToast('Ticket status updated', 'success');
            await Promise.all([loadTickets(), loadStats()]);
          } catch (err) {
            sel.disabled = false;
            showToast(err.message || 'Could not update ticket', 'danger');
          }
        });
      });
    } catch (err) {
      body.innerHTML = `<tr><td colspan="6" class="text-center text-danger" style="padding:26px;">${esc(err.message || 'Failed to load')}</td></tr>`;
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

  /* ------------------------------------------------------------------ boot */
  async function boot() {
    if (!window.Session.isAuthed()) {
      window.UI.redirectToLogin('admin-dashboard.html');
      return;
    }

    // Gate on the cached role first so non-admins never hit the API.
    if (!window.Session.isAdmin()) {
      document.querySelector('main').innerHTML = `
        <div class="empty" style="margin-top:60px;">
          <div class="empty-icon">🔒</div>
          <h3>Admins only</h3>
          <p>Your account doesn't have access to the dashboard.</p>
          <a href="marketplace.html" class="btn btn-primary btn-sm">Back to marketplace</a>
        </div>`;
      return;
    }

    wireTabs();

    const searchProducts = debounce(() => {
      productQuery.q = document.getElementById('product-search').value.trim();
      productsPage = 1;
      loadProducts();
    }, 320);

    document.getElementById('product-search').addEventListener('input', searchProducts);
    document.getElementById('product-status-filter').addEventListener('change', (e) => {
      productQuery.status = e.target.value;
      productsPage = 1;
      loadProducts();
    });
    document.getElementById('p-prev').addEventListener('click', () => {
      if (productsPage > 1) { productsPage -= 1; loadProducts(); }
    });
    document.getElementById('p-next').addEventListener('click', () => {
      if (productsPage < productPages) { productsPage += 1; loadProducts(); }
    });

    const searchUsers = debounce(() => loadUsers(document.getElementById('user-search').value.trim()), 320);
    document.getElementById('user-search').addEventListener('input', searchUsers);

    await Promise.all([loadStats(), loadProducts(), loadUsers('')]);
    loadTickets();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
