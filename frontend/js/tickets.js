/* ============================================================================
   UniMart — support tickets
   ========================================================================== */
(function () {
  'use strict';

  const { esc, timeAgo, initials, param } = window.UI;

  let tickets = [];
  let current = null;

  const listEl = document.getElementById('ticket-list');
  const placeholder = document.getElementById('ticket-placeholder');
  const newPanel = document.getElementById('new-ticket-panel');
  const detailPanel = document.getElementById('ticket-detail');

  /* --------------------------------------------------------------- status */
  function statusBadge(status) {
    const map = {
      Open: 'badge-open',
      'In Progress': 'badge-in-progress',
      Resolved: 'badge-resolved',
      Closed: 'badge-closed',
    };
    return `<span class="badge ${map[status] || 'badge-ghost'}">${esc(status)}</span>`;
  }

  function priorityBadge(p) {
    const map = { High: 'badge-high', Medium: 'badge-medium', Low: 'badge-low' };
    return `<span class="badge ${map[p] || 'badge-ghost'}">${esc(p || 'Medium')}</span>`;
  }

  /* ------------------------------------------------------------ list paint */
  function paintList() {
    if (!tickets.length) {
      listEl.innerHTML = `
        <div class="empty" style="padding:26px 16px;background:transparent;border:none;">
          <div class="empty-icon">🎫</div>
          <h3 style="font-size:.92rem;">No tickets yet</h3>
          <p style="font-size:.82rem;">Open one if something isn't working.</p>
        </div>`;
      return;
    }

    listEl.innerHTML = tickets.map((t) => {
      const active = current && String(current._id) === String(t._id);
      return `
        <button class="ticket-row${active ? ' active' : ''}" type="button" data-id="${esc(t._id)}">
          <div style="min-width:0;flex:1;">
            <div class="ticket-row-title">${esc(t.title)}</div>
            <div class="ticket-row-meta">
              <span>#${esc(String(t._id).slice(-6))}</span>
              <span>${esc(t.category || 'General')}</span>
              <span>${esc(timeAgo(t.createdAt))}</span>
            </div>
          </div>
          <div class="ticket-row-flags">
            ${statusBadge(t.status)}
          </div>
        </button>`;
    }).join('');

    listEl.querySelectorAll('.ticket-row').forEach((btn) => {
      btn.addEventListener('click', () => openTicket(btn.getAttribute('data-id')));
    });
  }

  /* --------------------------------------------------------- detail paint */
  function paintDetail(t) {
    document.getElementById('d-title').textContent = t.title;
    document.getElementById('d-meta').innerHTML =
      `#${esc(String(t._id).slice(-6))} · ${esc(t.category || 'General')} · opened ${esc(timeAgo(t.createdAt))}`;

    const statusEl = document.getElementById('d-status');
    statusEl.outerHTML = statusBadge(t.status).replace('<span ', '<span id="d-status" ');

    const thread = document.getElementById('d-thread');
    const rows = [];

    rows.push(`
      <div class="post post-student">
        <div class="post-head">
          <div class="thread-ava" style="width:32px;height:32px;font-size:.75rem;">${esc(initials((t.user && t.user.name) || 'You'))}</div>
          <div>
            <div class="post-body" style="font-weight:700;font-size:.85rem;">${esc((t.user && t.user.name) || 'You')}</div>
            <div class="post-time">${esc(timeAgo(t.createdAt))}</div>
          </div>
        </div>
        <div class="prose" style="font-size:.885rem;margin-top:8px;">${esc(t.description)}</div>
      </div>`);

    (t.responses || []).forEach((r) => {
      const isAdmin = r.senderRole === 'admin';
      rows.push(`
        <div class="post ${isAdmin ? 'post-admin' : 'post-student'}">
          <div class="post-head">
            <div class="thread-ava" style="width:32px;height:32px;font-size:.75rem;${isAdmin ? 'background:var(--accent-500);' : ''}">${esc(initials(r.senderName))}</div>
            <div>
              <div class="post-body" style="font-weight:700;font-size:.85rem;">
                ${esc(r.senderName)}
                ${isAdmin ? '<span class="badge badge-admin" style="margin-left:6px;font-size:.62rem;">Support</span>' : ''}
              </div>
              <div class="post-time">${esc(timeAgo(r.createdAt))}</div>
            </div>
          </div>
          <div class="prose" style="font-size:.885rem;margin-top:8px;">${esc(r.message)}</div>
        </div>`);
    });

    thread.innerHTML = rows.join('');

    // Closed tickets can't be replied to.
    const form = document.getElementById('reply-form');
    const canReply = t.status !== 'Closed';
    form.style.display = canReply ? '' : 'none';
    if (!canReply) {
      thread.insertAdjacentHTML('beforeend',
        '<p class="text-xs text-muted" style="margin-top:14px;">This ticket is closed. Open a new one if you still need help.</p>');
    }
  }

  /* ------------------------------------------------------------- open/close */
  function showOnly(el) {
    [placeholder, newPanel, detailPanel].forEach((p) => p.classList.add('hidden'));
    if (el) el.classList.remove('hidden');
  }

  function showNew() {
    current = null;
    paintList();
    showOnly(newPanel);
    document.getElementById('t-title').focus();
    document.getElementById('new-alert').classList.add('hidden');
  }

  async function openTicket(id) {
    const t = tickets.find((x) => String(x._id) === String(id));
    if (!t) return;

    current = t;
    paintList();
    showOnly(detailPanel);
    detailPanel.classList.remove('hidden');

    // Fetch the full record (with responses).
    try {
      const res = await window.API.tickets.get(id);
      if (res && res.data) {
        current = res.data;
        const idx = tickets.findIndex((x) => String(x._id) === String(id));
        if (idx >= 0) tickets[idx] = res.data;
      }
    } catch { /* fall back to the list copy */ }

    paintDetail(current);

    const url = new URL(window.location.href);
    url.searchParams.set('t', id);
    window.history.replaceState({}, '', url);
  }

  /* ------------------------------------------------------------ create flow */
  function wireCreate() {
    const form = document.getElementById('new-ticket-form');
    const alertBox = document.getElementById('new-alert');
    const submitBtn = document.getElementById('t-submit');

    [document.getElementById('new-ticket-btn'), document.getElementById('placeholder-new')]
      .forEach((b) => { if (b) b.addEventListener('click', showNew); });

    document.getElementById('t-cancel').addEventListener('click', () => {
      showOnly(tickets.length ? null : placeholder);
      if (!tickets.length) showOnly(placeholder);
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      alertBox.classList.add('hidden');

      const title = document.getElementById('t-title').value.trim();
      const description = document.getElementById('t-desc').value.trim();

      if (!title) { alertBox.textContent = 'Add a subject.'; alertBox.classList.remove('hidden'); return; }
      if (!description) { alertBox.textContent = 'Describe the problem.'; alertBox.classList.remove('hidden'); return; }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting…';

      try {
        const res = await window.API.tickets.create({
          title,
          description,
          category: document.getElementById('t-category').value,
          priority: document.getElementById('t-priority').value,
        });

        if (!res || !res.success) throw new Error((res && res.message) || 'Could not submit');

        form.reset();
        showToast('Ticket submitted — we\'ll be in touch', 'success');
        await loadTickets();
        if (res.data && res.data._id) openTicket(res.data._id);
      } catch (err) {
        alertBox.textContent = err.message || 'Could not submit your ticket.';
        alertBox.classList.remove('hidden');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit ticket';
      }
    });
  }

  /* ------------------------------------------------------------- reply flow */
  function wireReply() {
    const form = document.getElementById('reply-form');
    const btn = document.getElementById('reply-btn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('reply-input');
      const message = input.value.trim();
      if (!message || !current) return;

      btn.disabled = true;
      btn.textContent = 'Sending…';

      try {
        await window.API.tickets.reply(current._id, message);
        input.value = '';
        await openTicket(current._id);
        showToast('Reply sent', 'success');
      } catch (err) {
        showToast(err.message || 'Could not send that reply', 'danger');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Send reply';
      }
    });

    document.getElementById('d-close').addEventListener('click', () => {
      current = null;
      paintList();
      showOnly(tickets.length ? null : placeholder);
      if (!tickets.length) showOnly(placeholder);
      const url = new URL(window.location.href);
      url.searchParams.delete('t');
      window.history.replaceState({}, '', url);
    });
  }

  /* ------------------------------------------------------------------ load */
  async function loadTickets() {
    try {
      const res = await window.API.tickets.mine();
      tickets = (res && res.data) || [];
    } catch (err) {
      tickets = [];
      showToast(err.message || 'Could not load your tickets', 'danger');
    }
    paintList();
  }

  async function boot() {
    if (!window.Session.isAuthed()) {
      window.UI.redirectToLogin('tickets.html');
      return;
    }

    wireCreate();
    wireReply();
    await loadTickets();

    const wanted = param('t');
    if (wanted && tickets.some((t) => String(t._id) === String(wanted))) {
      openTicket(wanted);
    } else if (param('new') === '1') {
      showNew();
    } else if (tickets.length) {
      openTicket(tickets[0]._id);
    } else {
      showOnly(placeholder);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
