/* ============================================================================
   UniMart — listing detail page
   ========================================================================== */
(function () {
  'use strict';

  const { esc, money, timeAgo, initials, productCard, bindWishButtons, param } = window.UI;

  const loadingEl = document.getElementById('details-loading');
  const emptyEl = document.getElementById('details-empty');
  const viewEl = document.getElementById('details-view');

  const productId = param('id');
  let product = null;
  let wishlisted = false;

  function showLoading() {
    loadingEl.classList.remove('hidden');
    emptyEl.classList.add('hidden');
    viewEl.classList.add('hidden');
  }

  function showEmpty() {
    loadingEl.classList.add('hidden');
    emptyEl.classList.remove('hidden');
    viewEl.classList.add('hidden');
  }

  function showView() {
    loadingEl.classList.add('hidden');
    emptyEl.classList.add('hidden');
    viewEl.classList.remove('hidden');
  }

  /* ------------------------------------------------------------- render */
  function renderSpecs(p) {
    const rows = [];
    rows.push(['Condition', esc(p.condition || '—')]);
    rows.push(['Category', esc(p.category || '—')]);
    if (p.location) rows.push(['Location', esc(p.location)]);
    if (p.status) rows.push(['Status', esc(p.status === 'available' ? 'Available' : p.status)]);
    if (p.views != null) rows.push(['Views', String(p.views)]);
    if (p.createdAt) rows.push(['Listed', new Date(p.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })]);

    // Free-form specs stored on the listing.
    let extra = {};
    try {
      if (p.specifications && String(p.specifications).trim().startsWith('{')) {
        extra = JSON.parse(p.specifications);
      }
    } catch { extra = {}; }

    const skip = ['location', 'swap', 'details'];
    Object.keys(extra).forEach((k) => {
      if (skip.includes(k)) return;
      const v = extra[k];
      if (v === null || v === undefined || v === '' || v === false) return;
      rows.push([esc(k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())), esc(String(v))]);
    });

    document.getElementById('specs').innerHTML = rows
      .map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`)
      .join('');
  }

  function render() {
    const p = product;

    document.getElementById('crumb').textContent = p.title || 'Listing';
    document.title = `${p.title} — UniMart`;

    // Images
    const imgs = (p.images || []).map((i) => i.url || i).filter(Boolean);
    const main = document.getElementById('main-img');
    main.src = imgs.length ? imgs[0] : window.UI.PLACEHOLDER_IMG;
    main.alt = p.title || 'Listing photo';

    const thumbs = document.getElementById('thumbs');
    if (imgs.length > 1) {
      thumbs.innerHTML = imgs
        .map((src, i) => `<button class="pdp-thumb${i === 0 ? ' active' : ''}" type="button" data-src="${esc(src)}"><img src="${esc(src)}" alt="Photo ${i + 1}"></button>`)
        .join('');
      thumbs.querySelectorAll('.pdp-thumb').forEach((btn) => {
        btn.addEventListener('click', () => {
          main.src = btn.getAttribute('data-src');
          thumbs.querySelectorAll('.pdp-thumb').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
        });
      });
    } else {
      thumbs.innerHTML = '';
    }

    // Badges
    document.getElementById('badge-category').textContent = p.category || 'Other';
    const cond = document.getElementById('badge-condition');
    cond.textContent = p.condition || '—';
    cond.className = 'badge ' + window.UI.conditionClass(p.condition);
    if (p.status && p.status !== 'available') {
      document.getElementById('badge-sold').classList.remove('hidden');
      document.getElementById('badge-sold').textContent = p.status === 'sold' ? 'Sold' : 'Unavailable';
    }

    // Headline
    document.getElementById('product-title').textContent = p.title || 'Untitled listing';

    document.getElementById('product-price').innerHTML = p.price === 0
      ? '<span class="cur">Free</span>'
      : `<span class="cur">₹</span>${money(p.price)}`;

    document.getElementById('product-posted').textContent = p.createdAt
      ? `Listed ${timeAgo(p.createdAt)} · ${p.views || 0} view${p.views === 1 ? '' : 's'}`
      : '';

    // Seller
    const seller = p.sellerId && typeof p.sellerId === 'object' ? p.sellerId : null;
    document.getElementById('seller-ava').textContent = seller ? initials(seller.name) : '?';
    document.getElementById('seller-name').textContent = seller ? seller.name : 'UniMart seller';
    document.getElementById('seller-meta').textContent = seller
      ? [seller.college, seller.department, seller.year].filter(Boolean).join(' · ') || 'Student seller'
      : 'Student seller';

    // Specs + description
    renderSpecs(p);
    document.getElementById('product-description').textContent = p.description || 'No description provided.';

    // Report
    document.getElementById('report-link').href = `report-listing.html?id=${encodeURIComponent(p._id)}`;

    // Own listing? Hide the message button.
    const me = window.Session.user();
    const isMine = me && seller && String(seller._id) === String(me._id);
    const chatBtn = document.getElementById('chat-btn');
    if (isMine) {
      chatBtn.textContent = 'Edit listing';
      chatBtn.onclick = () => { window.location.href = `sell-product.html?id=${encodeURIComponent(p._id)}`; };
    } else if (p.status && p.status !== 'available') {
      chatBtn.textContent = 'No longer available';
      chatBtn.disabled = true;
    } else {
      chatBtn.onclick = startChat;
    }

    renderWish();
    showView();
    loadRelated();
  }

  function renderWish() {
    const btn = document.getElementById('wish-btn');
    const icon = document.getElementById('wish-icon');
    const label = document.getElementById('wish-label');
    btn.classList.toggle('active', wishlisted);
    icon.textContent = wishlisted ? '♥' : '♡';
    label.textContent = wishlisted ? 'Saved' : 'Save';
    btn.style.color = wishlisted ? 'var(--danger)' : '';
  }

  /* --------------------------------------------------------------- chat */
  async function startChat() {
    if (!window.Session.isAuthed()) {
      window.UI.redirectToLogin();
      return;
    }
    const btn = document.getElementById('chat-btn');
    btn.disabled = true;
    btn.textContent = 'Opening chat…';
    try {
      const res = await window.API.chat.start(product._id, product.sellerId && product.sellerId._id);
      const chat = res && res.data ? res.data : null;
      if (chat && chat._id) {
        window.location.href = `chat.html?c=${encodeURIComponent(chat._id)}`;
      } else {
        throw new Error((res && res.message) || 'Could not open chat');
      }
    } catch (err) {
      showToast(err.message || 'Could not open chat', 'danger');
      btn.disabled = false;
      btn.textContent = 'Message seller';
    }
  }

  /* ----------------------------------------------------------- wishlist */
  async function toggleWish() {
    if (!window.Session.isAuthed()) {
      window.UI.redirectToLogin();
      return;
    }
    const btn = document.getElementById('wish-btn');
    btn.disabled = true;
    try {
      if (wishlisted) await window.API.wishlist.remove(product._id);
      else await window.API.wishlist.add(product._id);
      wishlisted = !wishlisted;
      renderWish();
      showToast(wishlisted ? 'Saved to your wishlist' : 'Removed from wishlist', 'success');
    } catch (err) {
      showToast(err.message || 'Could not update wishlist', 'danger');
    } finally {
      btn.disabled = false;
    }
  }

  /* ------------------------------------------------------------ related */
  async function loadRelated() {
    if (!product || !product.category) return;
    try {
      const res = await window.API.products.list({ category: product.category, limit: 5 });
      const items = ((res && res.data) || []).filter((x) => String(x._id) !== String(product._id)).slice(0, 4);
      if (!items.length) return;
      document.getElementById('related-grid').innerHTML = items.map((x) => productCard(x)).join('');
      bindWishButtons(document.getElementById('related-grid'));
      document.getElementById('related-section').style.display = '';
    } catch { /* non-critical */ }
  }

  /* --------------------------------------------------------------- boot */
  async function boot() {
    if (!productId) {
      showToast('No listing specified', 'warning');
      setTimeout(() => { window.location.href = 'marketplace.html'; }, 900);
      return;
    }

    showLoading();

    try {
      const res = await window.API.products.get(productId);
      if (!res || !res.data) throw new Error('not found');
      product = res.data;
    } catch {
      showEmpty();
      return;
    }

    // Wishlist state
    if (window.Session.isAuthed()) {
      try {
        const res = await window.API.wishlist.ids();
        const ids = (res && res.data) || [];
        wishlisted = ids.some((id) => String(id) === String(productId));
      } catch { /* ignore */ }
    }

    document.getElementById('wish-btn').addEventListener('click', toggleWish);

    try {
      render();
    } catch (err) {
      console.error('Render failed:', err);
      showEmpty();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
