/* ============================================================================
   UniMart — home page
   ========================================================================== */
(function () {
  'use strict';

  const { esc, money, productCard, bindWishButtons } = window.UI;

  const CATEGORY_META = {
    Electronics: { img: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=600&auto=format&fit=crop&q=70', label: 'Electronics' },
    Books:       { img: 'https://images.unsplash.com/photo-1495446815901-a7297e633e8d?w=600&auto=format&fit=crop&q=70', label: 'Textbooks' },
    Furniture:   { img: 'https://images.unsplash.com/photo-1517705008128-361805f42e86?w=600&auto=format&fit=crop&q=70', label: 'Dorm & furniture' },
    Clothing:    { img: 'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?w=600&auto=format&fit=crop&q=70', label: 'Clothing' },
    Sports:      { img: 'https://images.unsplash.com/photo-1517649763962-0c623066013b?w=600&auto=format&fit=crop&q=70', label: 'Sports & cycles' },
    Accessories: { img: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=600&auto=format&fit=crop&q=70', label: 'Accessories' },
    Tickets:     { img: 'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=600&auto=format&fit=crop&q=70', label: 'Tickets & passes' },
    Other:       { img: 'https://images.unsplash.com/photo-1452860606245-08befc0ff44b?w=600&auto=format&fit=crop&q=70', label: 'Other' },
  };

  let wishlisted = new Set();

  async function loadWishlist() {
    if (!window.Session.isAuthed()) return;
    try {
      const res = await window.API.wishlist.ids();
      wishlisted = new Set((res && res.data) || []);
    } catch {
      wishlisted = new Set();
    }
  }

  function renderCategories(counts) {
    const host = document.getElementById('category-grid');
    if (!host) return;

    const entries = Object.keys(CATEGORY_META)
      .map((key) => ({ key, ...CATEGORY_META[key], count: (counts && counts[key]) || 0 }))
      .filter((c) => c.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const list = entries.length
      ? entries
      : Object.keys(CATEGORY_META).slice(0, 4).map((key) => ({ key, ...CATEGORY_META[key], count: 0 }));

    host.innerHTML = list
      .map(
        (c) => `
        <a class="cat-tile" href="marketplace.html?category=${encodeURIComponent(c.key)}">
          <img src="${esc(c.img)}" alt="${esc(c.label)}" loading="lazy">
          <div class="cat-tile-body">
            <div>
              <div class="cat-tile-name">${esc(c.label)}</div>
              <div class="cat-tile-count">${c.count ? c.count + ' listing' + (c.count === 1 ? '' : 's') : 'Explore'}</div>
            </div>
            <span class="cat-tile-arrow">→</span>
          </div>
        </a>`
      )
      .join('');
  }

  function renderHeroTiles(products) {
    const host = document.getElementById('hero-collage');
    if (!host) return;

    if (!products.length) {
      host.innerHTML = '';
      return;
    }

    host.innerHTML = products
      .slice(0, 4)
      .map(
        (p) => `
        <a class="hero-tile" href="product-details.html?id=${encodeURIComponent(p._id)}">
          <img src="${esc(window.UI.productImage(p))}" alt="${esc(p.title)}" loading="lazy">
          <div class="hero-tile-cap">
            <div class="cat">${esc(p.category)}</div>
            <div class="ttl">${esc(p.title)}</div>
            <div class="prc">₹${money(p.price)}</div>
          </div>
        </a>`
      )
      .join('');
  }

  function renderFresh(products) {
    const host = document.getElementById('fresh-grid');
    if (!host) return;

    if (!products.length) {
      host.innerHTML = `
        <div class="empty" style="grid-column:1/-1">
          <div class="empty-icon">◇</div>
          <h3>No listings yet</h3>
          <p>Be the first to post something on your campus.</p>
          <a href="sell-product.html" class="btn btn-primary btn-sm">List an item</a>
        </div>`;
      return;
    }

    host.innerHTML = products
      .map((p) => productCard(p, { wishlisted: wishlisted.has(String(p._id)) }))
      .join('');

    bindWishButtons(host, (id, added) => {
      if (added) wishlisted.add(id);
      else wishlisted.delete(id);
    });
  }

  function setStat(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  async function boot() {
    await loadWishlist();

    // Fresh listings + category counts in parallel.
    const [listRes, catRes] = await Promise.allSettled([
      window.API.products.list({ limit: 8, sort: 'newest', status: 'available' }),
      window.API.products.categoryCounts(),
    ]);

    if (listRes.status === 'fulfilled' && listRes.value) {
      const products = listRes.value.data || [];
      const total = (listRes.value.pagination && listRes.value.pagination.total) || products.length;
      setStat('stat-listings', total.toLocaleString('en-IN'));
      renderHeroTiles(products);
      renderFresh(products);
    } else {
      bindWishButtons(document.getElementById('fresh-grid'));
      const host = document.getElementById('fresh-grid');
      if (host) {
        host.innerHTML = `
          <div class="empty" style="grid-column:1/-1">
            <div class="empty-icon">⚠</div>
            <h3>Couldn't load listings</h3>
            <p>${esc((listRes.reason && listRes.reason.message) || 'The server did not respond.')}</p>
            <button class="btn btn-secondary btn-sm" onclick="location.reload()">Try again</button>
          </div>`;
      }
    }

    if (catRes.status === 'fulfilled' && catRes.value) {
      renderCategories(catRes.value.data || {});
    } else {
      renderCategories({});
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
