/* ============================================================================
   UniMart — report a listing
   The backend has no dedicated report endpoint, so a report is filed as a
   support ticket carrying the listing ID. This keeps one auditable workflow.
   ========================================================================== */
(function () {
  'use strict';

  const { param, esc } = window.UI;

  const form = document.getElementById('report-form');
  const alertBox = document.getElementById('report-alert');
  const submitBtn = document.getElementById('submit-btn');
  const titleInput = document.getElementById('listing-title');
  const hint = document.getElementById('listing-hint');

  const productId = param('id');
  let productTitle = '';

  /* --------------------------------------------------------------- prefill */
  async function loadListing() {
    if (!productId) {
      hint.textContent = 'No listing selected — you can still describe the problem below.';
      return;
    }

    try {
      const res = await window.API.products.get(productId);
      const p = res && res.data;
      if (p) {
        productTitle = p.title || '';
        titleInput.value = productTitle;
        hint.textContent = `${p.category || 'Listing'} · ₹${window.UI.money(p.price)}`;
      } else {
        throw new Error('not found');
      }
    } catch {
      titleInput.value = '';
      titleInput.placeholder = 'Listing could not be loaded';
      hint.textContent = 'We could not load that listing, but you can describe it below.';
    }
  }

  /* ---------------------------------------------------------------- submit */
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.classList.add('hidden');

    const reason = document.getElementById('reason').value;
    const details = document.getElementById('details').value.trim();

    if (!reason) {
      alertBox.textContent = 'Choose a reason for the report.';
      alertBox.classList.remove('hidden');
      return;
    }
    if (!details) {
      alertBox.textContent = 'Tell us what happened.';
      alertBox.classList.remove('hidden');
      return;
    }
    if (!document.getElementById('good-faith').checked) {
      alertBox.textContent = 'Please confirm the report is made in good faith.';
      alertBox.classList.remove('hidden');
      return;
    }

    if (!window.Session.isAuthed()) {
      window.UI.redirectToLogin(`report-listing.html${productId ? '?id=' + encodeURIComponent(productId) : ''}`);
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting…';

    const ticketTitle = productTitle
      ? `Listing report: ${productTitle}`
      : 'Listing report';

    const description = [
      `Reason: ${reason}`,
      productId ? `Listing: ${productTitle || '(untitled)'} — /product-details.html?id=${productId}` : 'Listing: not specified',
      '',
      details,
    ].join('\n');

    try {
      const res = await window.API.tickets.create({
        title: ticketTitle.slice(0, 200),
        description,
        category: 'Listing Dispute',
        priority: 'High',
      });

      if (!res || !res.success) throw new Error((res && res.message) || 'Could not submit the report');

      showToast('Report submitted — our team will review it', 'success');
      setTimeout(() => {
        window.location.href = 'tickets.html';
      }, 900);
    } catch (err) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit report';
      alertBox.textContent = err.message || 'Could not submit your report.';
      alertBox.classList.remove('hidden');
    }
  });

  /* ------------------------------------------------------------------ boot */
  function boot() {
    loadListing();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
