/* ============================================================================
   UniMart — marketplace
   Search, category / condition / price / subcategory filters, sorting, paging.
   ========================================================================== */
(function () {
  'use strict';

  const { esc, productCard, bindWishButtons, debounce, param } = window.UI;

  const CATEGORIES = [
    'Electronics', 'Books', 'Furniture', 'Clothing',
    'Sports', 'Accessories', 'Tickets', 'Other',
  ];
  const CONDITIONS = ['New', 'Like New', 'Good', 'Fair'];

  const SUBCATEGORIES = {
    Electronics: ['Laptops & Computers', 'Mobile Phones & Tablets', 'Audio & Headphones', 'Cameras', 'Other Electronics'],
    Books: ['Textbooks & Academic', 'Exam Prep', 'Fiction & Literature', 'Other Books'],
    Furniture: ['Study Tables & Desks', 'Chairs & Seating', 'Beds & Mattresses', 'Storage', 'Other Furniture'],
    Clothing: ['Winter Wear & Hoodies', 'T-Shirts & Shirts', 'Shoes & Sneakers', 'Other Clothing'],
    Sports: ['Fitness Equipment', 'Bicycles', 'Sports Gear & Rackets', 'Other Sports'],
    Accessories: ['Bags & Backpacks', 'Watches & Wearables', 'Other Accessories'],
    Tickets: ['Train Ticket', 'Bus Ticket', 'Event Ticket', 'Movie Ticket', 'Other Ticket'],
    Other: ['Lab Coats & Drafters', 'Miscellaneous'],
  };

  const state = {
    q: '',
    categories: new Set(),
    conditions: new Set(),
    subcategory: '',
    minPrice: '',
    maxPrice: '',
    sort: 'newest',
    page: 1,
    limit: 12,
    totalPages: 1,
    total: 0,
  };

  let wishlisted = new Set();

  const el = {};
  function cacheEls() {
    el.grid = document.getElementById('results-grid');
    el.loading = document.getElementById('results-loading');
    el.empty = document.getElementById('results-empty');
    el.summary = document.getElementById('results-summary');
    el.pagination = document.getElementById('pagination');
    el.pageLabel = document.getElementById('page-label');
    el.prev = document.getElementById('prev-page');
    el.next = document.getElementById('next-page');
    el.catChips = document.getElementById('category-chips');
    el.condChips = document.getElementById('condition-chips');
    el.subSelect = document.getElementById('subcategory-select');
    el.minPrice = document.getElementById('min-price');
    el.maxPrice = document.getElementById('max-price');
    el.advanced = document.getElementById('advanced-filters');
    el.clearBtn = document.getElementById('clear-filters');
    el.pills = document.getElementById('active-filter-pills');
    el.title = document.getElementById('market-title');
    el.subtitle = document.getElementById('market-subtitle');
  }

  /* --------------------------------------------------------------- render UI */
  function renderCategoryChips() {
    el.catChips.innerHTML =
      `<button class="chip${state.categories.size === 0 ? ' active' : ''}" data-cat="">All</button>` +
      CATEGORIES.map(
        (c) =>
          `<button class="chip${state.categories.has(c) ? ' active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`
      ).join('');
  }

  function renderConditionChips() {
    el.condChips.innerHTML = CONDITIONS.map(
      (c) =>
        `<button class="chip${state.conditions.has(c) ? ' active' : ''}" data-cond="${esc(c)}">${esc(c)}</button>`
    ).join('');
  }

  function renderSubcategories() {
    const cats = Array.from(state.categories);
    let options = [];
    if (cats.length === 1) options = SUBCATEGORIES[cats[0]] || [];

    el.subSelect.innerHTML =
      '<option value="">All subcategories</option>' +
      options.map((s) => `<option value="${esc(s)}"${state.subcategory === s ? ' selected' : ''}>${esc(s)}</option>`).join('');

    el.subSelect.disabled = options.length === 0;
    if (!options.length) state.subcategory = '';
  }

  function renderActivePills() {
    const pills = [];
    if (state.q) pills.push({ type: 'q', label: `“${state.q}”` });
    state.categories.forEach((c) => pills.push({ type: 'cat', label: c, value: c }));
    state.conditions.forEach((c) => pills.push({ type: 'cond', label: c, value: c }));
    if (state.subcategory) pills.push({ type: 'subcat', label: state.subcategory, value: state.subcategory });
    if (state.minPrice) pills.push({ type: 'min', label: `≥ ₹${state.minPrice}`, value: state.minPrice });
    if (state.maxPrice) pills.push({ type: 'max', label: `≤ ₹${state.maxPrice}`, value: state.maxPrice });

    el.pills.innerHTML = pills
      .map(
        (p) =>
          `<button class="chip active" data-remove="${p.type}" data-value="${esc(p.value || '')}" title="Remove filter">${esc(p.label)} ✕</button>`
      )
      .join('');

    el.clearBtn.style.display = pills.length ? 'inline-flex' : 'none';
  }

  function renderHeading() {
    const cats = Array.from(state.categories);
    if (state.q) {
      el.title.textContent = `Results for “${state.q}”`;
      el.subtitle.textContent = 'Listings matching your search.';
    } else if (cats.length === 1) {
      el.title.textContent = cats[0];
      el.subtitle.textContent = `Everything currently available in ${cats[0].toLowerCase()}.`;
    } else {
      el.title.textContent = 'Everything on campus';
      el.subtitle.textContent = 'Browse what other students are selling right now.';
    }
  }

  function renderProducts(list) {
    el.grid.innerHTML = list
      .map((p) => productCard(p, { wishlisted: wishlisted.has(String(p._id)) }))
      .join('');

    bindWishButtons(el.grid, (id, added) => {
      if (added) wishlisted.add(id);
      else wishlisted.delete(id);
    });
  }

  function renderPagination() {
    if (state.totalPages <= 1) {
      el.pagination.style.display = 'none';
      return;
    }
    el.pagination.style.display = 'flex';
    el.pageLabel.textContent = `Page ${state.page} of ${state.totalPages}`;
    el.prev.disabled = state.page <= 1;
    el.next.disabled = state.page >= state.totalPages;
  }

  /* ------------------------------------------------------------------ fetch */
  async function fetchProducts() {
    el.loading.classList.remove('hidden');
    el.empty.classList.add('hidden');
    el.grid.innerHTML = '';

    const params = { page: state.page, limit: state.limit, sort: state.sort };
    if (state.q) params.q = state.q;
    if (state.categories.size) params.category = Array.from(state.categories);
    if (state.conditions.size) params.condition = Array.from(state.conditions);
    if (state.subcategory) params.subcategory = state.subcategory;
    if (state.minPrice) params.minPrice = state.minPrice;
    if (state.maxPrice) params.maxPrice = state.maxPrice;

    try {
      const res = await window.API.products.list(params);
      const list = (res && res.data) || [];
      const pg = (res && res.pagination) || {};

      state.total = pg.total || 0;
      state.totalPages = pg.pages || 1;

      el.summary.textContent = state.total
        ? `${state.total.toLocaleString('en-IN')} listing${state.total === 1 ? '' : 's'} found`
        : 'No listings found';

      if (!list.length) {
        el.grid.innerHTML = '';
        el.empty.classList.remove('hidden');
      } else {
        renderProducts(list);
      }

      renderPagination();
      syncURL();
    } catch (err) {
      el.grid.innerHTML = `
        <div class="empty" style="grid-column:1/-1">
          <div class="empty-icon">⚠</div>
          <h3>Couldn't load the marketplace</h3>
          <p>${esc(err.message)}</p>
          <button class="btn btn-secondary btn-sm" onclick="location.reload()">Try again</button>
        </div>`;
      el.summary.textContent = 'Error loading listings';
      el.pagination.style.display = 'none';
    } finally {
      el.loading.classList.add('hidden');
    }
  }

  function syncURL() {
    const usp = new URLSearchParams();
    if (state.q) usp.set('q', state.q);
    if (state.categories.size) usp.set('category', Array.from(state.categories).join(','));
    if (state.conditions.size) usp.set('condition', Array.from(state.conditions).join(','));
    if (state.subcategory) usp.set('subcategory', state.subcategory);
    if (state.minPrice) usp.set('minPrice', state.minPrice);
    if (state.maxPrice) usp.set('maxPrice', state.maxPrice);
    if (state.sort !== 'newest') usp.set('sort', state.sort);
    if (state.page > 1) usp.set('page', state.page);

    const qs = usp.toString();
    const url = window.location.pathname + (qs ? '?' + qs : '');
    window.history.replaceState(null, '', url);
  }

  function resetPageAndFetch() {
    state.page = 1;
    fetchProducts();
  }

  /* ------------------------------------------------------------------ wiring */
  function readURL() {
    state.q = param('q') || '';
    const cats = (param('category') || '').split(',').filter(Boolean);
    state.categories = new Set(cats.filter((c) => CATEGORIES.includes(c)));
    const conds = (param('condition') || '').split(',').filter(Boolean);
    state.conditions = new Set(conds.filter((c) => CONDITIONS.includes(c)));
    state.subcategory = param('subcategory') || '';
    state.minPrice = param('minPrice') || '';
    state.maxPrice = param('maxPrice') || '';
    state.sort = param('sort') || 'newest';
    state.page = Math.max(1, parseInt(param('page'), 10) || 1);

    el.minPrice.value = state.minPrice;
    el.maxPrice.value = state.maxPrice;
    document.getElementById('sort-select').value = state.sort;

    if (state.categories.size || state.conditions.size || state.minPrice || state.maxPrice) {
      el.advanced.classList.remove('hidden');
    }
  }

  function wire() {
    el.catChips.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      const cat = btn.getAttribute('data-cat');

      if (!cat) {
        state.categories.clear();
      } else if (state.categories.has(cat)) {
        state.categories.delete(cat);
      } else {
        state.categories.add(cat);
      }

      state.subcategory = '';
      renderCategoryChips();
      renderSubcategories();
      renderActivePills();
      renderHeading();
      resetPageAndFetch();
    });

    el.condChips.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cond]');
      if (!btn) return;
      const cond = btn.getAttribute('data-cond');
      if (state.conditions.has(cond)) state.conditions.delete(cond);
      else state.conditions.add(cond);
      renderConditionChips();
      renderActivePills();
      resetPageAndFetch();
    });

    el.subSelect.addEventListener('change', () => {
      state.subcategory = el.subSelect.value;
      renderActivePills();
      resetPageAndFetch();
    });

    document.getElementById('apply-filters').addEventListener('click', () => {
      state.minPrice = el.minPrice.value.trim();
      state.maxPrice = el.maxPrice.value.trim();
      renderActivePills();
      resetPageAndFetch();
    });

    [el.minPrice, el.maxPrice].forEach((input) => {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          document.getElementById('apply-filters').click();
        }
      });
    });

    document.getElementById('toggle-filters').addEventListener('click', (e) => {
      const hidden = el.advanced.classList.toggle('hidden');
      e.target.textContent = hidden ? 'More filters ▾' : 'Fewer filters ▴';
    });

    document.getElementById('reset-filters').addEventListener('click', () => {
      state.categories.clear();
      state.conditions.clear();
      state.subcategory = '';
      state.minPrice = '';
      state.maxPrice = '';
      el.minPrice.value = '';
      el.maxPrice.value = '';
      renderCategoryChips();
      renderConditionChips();
      renderSubcategories();
      renderActivePills();
      renderHeading();
      resetPageAndFetch();
    });

    el.clearBtn.addEventListener('click', () => {
      document.getElementById('reset-filters').click();
    });

    el.pills.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove]');
      if (!btn) return;
      const type = btn.getAttribute('data-remove');
      const value = btn.getAttribute('data-value');

      if (type === 'q') state.q = '';
      else if (type === 'cat') state.categories.delete(value);
      else if (type === 'cond') state.conditions.delete(value);
      else if (type === 'subcat') state.subcategory = '';
      else if (type === 'min') {
        state.minPrice = '';
        el.minPrice.value = '';
      } else if (type === 'max') {
        state.maxPrice = '';
        el.maxPrice.value = '';
      }

      renderCategoryChips();
      renderConditionChips();
      renderSubcategories();
      renderActivePills();
      renderHeading();
      resetPageAndFetch();
    });

    document.getElementById('sort-select').addEventListener('change', (e) => {
      state.sort = e.target.value;
      resetPageAndFetch();
    });

    el.prev.addEventListener('click', () => {
      if (state.page > 1) {
        state.page -= 1;
        fetchProducts();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    el.next.addEventListener('click', () => {
      if (state.page < state.totalPages) {
        state.page += 1;
        fetchProducts();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  /* -------------------------------------------------------------------- boot */
  async function boot() {
    cacheEls();

    if (window.Session.isAuthed()) {
      try {
        const res = await window.API.wishlist.ids();
        wishlisted = new Set((res && res.data) || []);
      } catch {
        wishlisted = new Set();
      }
    }

    readURL();
    renderCategoryChips();
    renderConditionChips();
    renderSubcategories();
    renderActivePills();
    renderHeading();
    wire();
    await fetchProducts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
