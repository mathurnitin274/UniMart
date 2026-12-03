/* ============================================================================
   UniMart — wishlist / saved items
   ========================================================================== */
(function () {
  'use strict';

  const { esc, productCard, bindWishButtons, money } = window.UI;

  const grid = document.getElementById('wish-grid');
  const loading = document.getElementById('wish-loading');
  const empty = document.getElementById('wish-empty');
  const subtitle = document.getElementById('wish-subtitle');

  async function load() {
    if (!window.Session.isAuthed()) {
      window.UI.redirectToLogin('wishlist.html');
      return;
    }

    try {
      const res = await window.API.wishlist.list();
      // The endpoint may return populated products or bare ids depending on
      // build; normalise to a product array either way.
      const raw = (res && (res.data || res.wishlist || res.products)) || [];
      const items = raw
        .map((row) => (row && row.productId && typeof row.productId === 'object' ? row.productId : row))
        .filter((row) => row && (row._id || row.id));

      loading.classList.add('hidden');

      if (!items.length) {
        empty.classList.remove('hidden');
        subtitle.textContent = 'Items you keep an eye on will appear here.';
        return;
      }

      subtitle.textContent = `${items.length} saved item${items.length === 1 ? '' : 's'}.`;
      grid.innerHTML = items.map((p) => productCard(p, { wishlisted: true })).join('');

      const total = items.reduce((sum, p) => sum + (Number(p.price) || 0), 0);
      if (items.length > 1 && total > 0) {
        subtitle.textContent =
          `${items.length} saved items · ₹${money(total)} combined.`;
      }

      bindWishButtons(grid, (id, nowSaved) => {
        if (nowSaved) return;
        const card = grid.querySelector(`[data-wish="${CSS.escape(id)}"]`);
        const media = card && card.closest('.prod-card');
        if (media) {
          media.style.transition = 'opacity .25s, transform .25s';
          media.style.opacity = '0';
          media.style.transform = 'scale(.96)';
          setTimeout(() => {
            media.remove();
            if (!grid.querySelector('.prod-card')) {
              grid.innerHTML = '';
              empty.classList.remove('hidden');
              subtitle.textContent = 'Items you keep an eye on will appear here.';
            } else {
              const left = grid.querySelectorAll('.prod-card').length;
              subtitle.textContent = `${left} saved item${left === 1 ? '' : 's'}.`;
            }
          }, 250);
        }
      });
    } catch (err) {
      loading.classList.add('hidden');
      empty.classList.remove('hidden');
      empty.querySelector('h3').textContent = 'Could not load your wishlist';
      empty.querySelector('p').textContent = err.message || 'Please try again in a moment.';
    }
  }

  function boot() {
    load();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
