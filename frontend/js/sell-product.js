/* ============================================================================
   UniMart — create / edit a listing
   Handles multi-image selection with previews, a live card preview,
   an AI description helper, and submit to POST/PUT /api/products.
   ========================================================================== */
(function () {
  'use strict';

  const { esc, money, conditionClass, param, PLACEHOLDER_IMG } = window.UI;

  const CATEGORIES = ['Electronics', 'Books', 'Furniture', 'Clothing', 'Sports', 'Accessories', 'Tickets', 'Other'];
  const CONDITIONS = ['New', 'Like New', 'Good', 'Fair'];
  const MAX_FILES = 5;

  const form = document.getElementById('sell-form');
  const alertBox = document.getElementById('sell-alert');
  const submitBtn = document.getElementById('submit-btn');
  const imageInput = document.getElementById('image-input');
  const dropzone = document.getElementById('dropzone');
  const strip = document.getElementById('preview-strip');

  // Preview elements
  const pvImg = document.getElementById('preview-img');
  const pvCat = document.getElementById('preview-cat');
  const pvTitle = document.getElementById('preview-title');
  const pvPrice = document.getElementById('preview-price');
  const pvCond = document.getElementById('preview-cond');
  const pvSeller = document.getElementById('preview-seller');

  let files = [];            // File objects, max 5
  let objectUrls = [];       // for revoking
  let editingId = param('id');   // present when editing an existing listing

  /* ------------------------------------------------------------- helpers */
  function showError(msg) {
    alertBox.textContent = msg;
    alertBox.classList.remove('hidden');
    alertBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function clearError() {
    alertBox.classList.add('hidden');
    alertBox.textContent = '';
  }

  function setBusy(busy, label) {
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? label || 'Publishing…' : (editingId ? 'Save changes' : 'Publish listing');
  }

  function money0(n) {
    return Number(n || 0).toLocaleString('en-IN');
  }

  /* --------------------------------------------------------------- selects */
  function fillSelect(el, values, placeholder) {
    el.innerHTML = `<option value="">${placeholder}</option>` +
      values.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  }
  fillSelect(document.getElementById('category'), CATEGORIES, 'Select a category');
  fillSelect(document.getElementById('condition'), CONDITIONS, 'Select condition');

  /* ---------------------------------------------------------- image picker */
  function renderStrip() {
    objectUrls.forEach((u) => URL.revokeObjectURL(u));
    objectUrls = [];

    strip.innerHTML = files.map((f, i) => {
      const url = URL.createObjectURL(f);
      objectUrls.push(url);
      return `
        <div class="thumb-item">
          <img src="${url}" alt="Photo ${i + 1}">
          <button type="button" class="thumb-remove" data-idx="${i}" aria-label="Remove photo">✕</button>
        </div>`;
    }).join('');

    strip.querySelectorAll('.thumb-remove').forEach((b) => {
      b.addEventListener('click', () => {
        files.splice(Number(b.getAttribute('data-idx')), 1);
        renderStrip();
        updatePreview();
      });
    });

    // Main preview follows the first photo.
    if (files.length) {
      pvImg.src = objectUrls[0];
    }
  }

  function addFiles(list) {
    const incoming = Array.from(list || []);
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];

    for (const f of incoming) {
      if (files.length >= MAX_FILES) {
        showToast(`You can add up to ${MAX_FILES} photos`, 'warning');
        break;
      }
      if (!allowed.includes(f.type)) {
        showToast(`${f.name} isn't a JPEG, PNG or WebP image`, 'warning');
        continue;
      }
      if (f.size > 5 * 1024 * 1024) {
        showToast(`${f.name} is over 5 MB`, 'warning');
        continue;
      }
      files.push(f);
    }
    renderStrip();
    updatePreview();
  }

  imageInput.addEventListener('change', (e) => {
    addFiles(e.target.files);
    imageInput.value = '';     // allow re-selecting the same file
  });

  // Drag & drop
  ['dragenter', 'dragover'].forEach((ev) => {
    dropzone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach((ev) => {
    dropzone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
    });
  });
  dropzone.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
  });

  /* -------------------------------------------------------- live preview */
  function updatePreview() {
    const title = document.getElementById('title').value.trim();
    const price = document.getElementById('price').value;
    const category = document.getElementById('category').value;
    const condition = document.getElementById('condition').value;

    pvTitle.textContent = title || 'Your title appears here';
    pvCat.textContent = category || 'Category';
    pvPrice.textContent = price ? money0(price) : '0';
    pvCond.textContent = condition || 'Condition';
    pvCond.className = 'badge ' + (condition ? conditionClass(condition) : 'badge-ghost');

    if (!files.length) pvImg.src = PLACEHOLDER_IMG;

    const me = window.Session.user();
    pvSeller.textContent = me ? me.name : 'You';
  }

  ['title', 'price', 'category', 'condition'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', updatePreview);
    if (el) el.addEventListener('change', updatePreview);
  });

  // Description counter
  const desc = document.getElementById('description');
  const descCount = document.getElementById('desc-count');
  desc.addEventListener('input', () => {
    descCount.textContent = String(desc.value.length);
  });

  /* ------------------------------------------------------------ AI helper */
  const aiBtn = document.getElementById('ai-btn');
  const aiBox = document.getElementById('ai-box');

  aiBtn.addEventListener('click', async () => {
    const title = document.getElementById('title').value.trim();
    const condition = document.getElementById('condition').value;
    if (!title) {
      showToast('Add a title first so the AI has something to work with', 'warning');
      document.getElementById('title').focus();
      return;
    }

    aiBtn.disabled = true;
    aiBtn.textContent = 'Thinking…';
    aiBox.classList.add('hidden');

    try {
      const res = await window.API.ai.generate({
        title,
        condition: condition || 'Good',
        usage: document.getElementById('specifications').value.trim(),
        specifications: document.getElementById('subcategory').value.trim(),
      });

      const d = (res && res.data) || {};
      aiBox.classList.remove('hidden');
      aiBox.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:12px;">
          ${d.description ? `
            <div>
              <div class="text-xs fw-700 text-muted" style="text-transform:uppercase;letter-spacing:.06em;margin-bottom:5px;">Suggested description</div>
              <p style="font-size:.875rem;line-height:1.6;">${esc(d.description)}</p>
              <button type="button" class="btn btn-secondary btn-sm" id="use-desc" style="margin-top:8px;">Use this</button>
            </div>` : ''}
          ${d.priceRange ? `
            <div>
              <div class="text-xs fw-700 text-muted" style="text-transform:uppercase;letter-spacing:.06em;margin-bottom:5px;">Suggested price</div>
              <p class="text-brand fw-700">${esc(d.priceRange)}</p>
            </div>` : ''}
          ${d.category ? `
            <div>
              <div class="text-xs fw-700 text-muted" style="text-transform:uppercase;letter-spacing:.06em;margin-bottom:5px;">Predicted category</div>
              <p style="font-size:.875rem;">${esc(d.category)}</p>
            </div>` : ''}
        </div>`;

      const useBtn = document.getElementById('use-desc');
      if (useBtn && d.description) {
        useBtn.addEventListener('click', () => {
          desc.value = d.description;
          descCount.textContent = String(desc.value.length);
          showToast('Description added — edit it to sound like you', 'success');
        });
      }
    } catch (err) {
      aiBox.classList.remove('hidden');
      aiBox.innerHTML = `<p class="text-sm text-danger">${esc(err.message || 'The AI helper is unavailable right now.')}</p>`;
    } finally {
      aiBtn.disabled = false;
      aiBtn.textContent = '✨ Suggest';
    }
  });

  /* ---------------------------------------------------------- validation */
  function validate() {
    if (!files.length && !editingId) return 'Add at least one photo of the item.';
    if (!document.getElementById('title').value.trim()) return 'Give your listing a title.';
    if (!document.getElementById('category').value) return 'Choose a category.';
    if (!document.getElementById('condition').value) return 'Choose the item condition.';
    const price = document.getElementById('price').value;
    if (price === '' || Number(price) < 0) return 'Enter a valid price.';
    if (!desc.value.trim()) return 'Add a short description.';
    return null;
  }

  /* --------------------------------------------------------------- submit */
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const problem = validate();
    if (problem) {
      showError(problem);
      return;
    }

    setBusy(true);

    const fd = new FormData();
    fd.append('title', document.getElementById('title').value.trim());
    fd.append('description', desc.value.trim());
    fd.append('category', document.getElementById('category').value);
    fd.append('condition', document.getElementById('condition').value);
    fd.append('price', document.getElementById('price').value);
    fd.append('subcategory', document.getElementById('subcategory').value.trim());
    fd.append('specifications', document.getElementById('specifications').value.trim());
    files.forEach((f) => fd.append('images', f));

    try {
      const res = editingId
        ? await window.API.products.update(editingId, fd)
        : await window.API.products.create(fd);

      if (!res || !res.success) {
        throw new Error((res && res.message) || 'Could not publish the listing');
      }

      const saved = res.data || {};
      showToast(editingId ? 'Listing updated' : 'Your listing is live', 'success');

      setTimeout(() => {
        window.location.href = saved._id
          ? `product-details.html?id=${encodeURIComponent(saved._id)}`
          : 'marketplace.html';
      }, 700);
    } catch (err) {
      setBusy(false);
      showError(err.message || 'Could not publish the listing.');
    }
  });

  /* -------------------------------------------------------- edit mode boot */
  async function loadForEdit() {
    try {
      const res = await window.API.products.get(editingId);
      const p = res && res.data;
      if (!p) throw new Error('Listing not found');

      const me = window.Session.user();
      const sellerId = p.sellerId && (p.sellerId._id || p.sellerId);
      if (me && sellerId && String(sellerId) !== String(me._id) && me.role !== 'admin') {
        showToast('You can only edit your own listings', 'danger');
        setTimeout(() => { window.location.href = 'marketplace.html'; }, 900);
        return;
      }

      document.getElementById('page-eyebrow').textContent = 'Editing';
      document.getElementById('page-title').textContent = 'Edit listing';
      document.getElementById('page-sub').textContent = 'Update the details and save.';
      submitBtn.textContent = 'Save changes';

      document.getElementById('title').value = p.title || '';
      document.getElementById('price').value = p.price ?? '';
      document.getElementById('category').value = p.category || '';
      document.getElementById('condition').value = p.condition || '';
      document.getElementById('subcategory').value = p.subcategory || '';
      document.getElementById('specifications').value = p.specifications || '';
      desc.value = p.description || '';
      descCount.textContent = String(desc.value.length);

      // Show existing remote images in the preview strip.
      const imgs = (p.images || []).map((i) => i.url || i).filter(Boolean);
      if (imgs.length) {
        strip.innerHTML = imgs.map((u, i) => `
          <div class="thumb-item">
            <img src="${esc(u)}" alt="Photo ${i + 1}">
          </div>`).join('');
        pvImg.src = imgs[0];
      }

      updatePreview();
    } catch (err) {
      showError(err.message || 'Could not load that listing.');
    }
  }

  /* ------------------------------------------------------------------ boot */
  function boot() {
    if (!window.Session.isAuthed()) {
      window.UI.redirectToLogin('sell-product.html' + (editingId ? '?id=' + editingId : ''));
      return;
    }
    pvImg.src = PLACEHOLDER_IMG;
    updatePreview();
    if (editingId) loadForEdit();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
