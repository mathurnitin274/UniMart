/*
 * UniMart — Profile
 */
document.addEventListener("DOMContentLoaded", () => {
  if (!API.auth.isAuthenticated()) {
    showToast("Please login to view profile", "warning");
    setTimeout(() => { window.location.href = "login.html"; }, 800);
    return;
  }

  const currentUser = API.auth.getCurrentUser();
  const tabs = { settings: true, listings: false, wishlist: false };

  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabPanes = document.querySelectorAll(".tab-pane");

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-target");
      tabBtns.forEach((b) => b.classList.remove("active"));
      tabPanes.forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(target).classList.add("active");
      if (target === "listings" || target === "wishlist") loadTab(target);
    });
  });

  function bindSidebar() {
    document.getElementById("profile-name").textContent = currentUser.name || "Student";
    document.getElementById("profile-email").textContent = currentUser.email || "";
    document.getElementById("profile-college").textContent = currentUser.college || "Not added";
    document.getElementById("profile-dept").textContent = currentUser.department || "Not added";
    document.getElementById("profile-year").textContent = currentUser.year || "Not added";
    document.getElementById("profile-phone").textContent = currentUser.phone || "Not added";
    const av = document.getElementById("profile-pic");
    if (currentUser.profileImage) av.src = currentUser.profileImage;
  }

  // Settings
  const settingsForm = document.getElementById("settings-form");
  if (settingsForm) {
    settingsForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = {
        name: document.getElementById("settings-name").value.trim(),
        phone: document.getElementById("settings-phone").value.trim(),
        college: document.getElementById("settings-college").value.trim(),
        department: document.getElementById("settings-dept").value.trim(),
        year: document.getElementById("settings-year").value,
      };
      const saveBtn = document.getElementById("save-settings-btn");
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving...";
      try {
        const res = await API.auth.updateProfile(payload);
        if (res.success) {
          showToast("Profile updated", "success");
          currentUser.name = payload.name;
          bindSidebar();
          setTimeout(() => { window.location.reload(); }, 600);
        } else { throw new Error(res.message); }
      } catch (err) {
        showToast(err.message, "danger");
      } finally { saveBtn.disabled = false; saveBtn.textContent = "Save Profile Changes"; }
    });
  }

  function loadTab(tab) {
    if (tab === "listings") loadMyListings();
    else if (tab === "wishlist") loadMyWishlist();
  }

  async function loadMyListings() {
    const list = document.getElementById("my-listings-container");
    const loading = document.getElementById("listings-loading");
    const empty = document.getElementById("listings-empty");
    loading.classList.remove("hidden");
    list.innerHTML = "";
    try {
      const res = await API.products.getAll({ sellerId: currentUser._id });
      if (res.success && res.data) {
        const products = res.data.filter((p) => p.sellerId?._id === currentUser._id);
        if (!products.length) { empty.classList.remove("hidden"); list.innerHTML = ""; return; }
        list.innerHTML = products.map((p) => `
          <a href="product-details.html?id=${p._id}" class="product-card listings-card">
            <img class="product-card-img" src="${p.images && p.images.length ? p.images[0].url : 'https://images.unsplash.com/photo-1531403009284-440f080d1e12?w=600&auto=format&fit=crop&q=60'}" alt="">
            <div class="product-card-body">
              <h4 class="product-card-title">${escapeHtml(p.title)}</h4>
              <p class="product-card-price">Rs. ${Number(p.price).toLocaleString("en-IN")}</p>
              <span class="badge badge-${p.condition.toLowerCase().replace(" ", "-")}">${p.condition}</span>
            </div>
          </a>
        `).join("");
      }
    } catch (e) { empty.classList.remove("hidden"); }
    finally { loading.classList.add("hidden"); }
  }

  async function loadMyWishlist() {
    const grid = document.getElementById("my-wishlist-grid");
    const loading = document.getElementById("wishlist-loading");
    const empty = document.getElementById("wishlist-empty");
    loading.classList.remove("hidden");
    grid.innerHTML = "";
    try {
      const res = await API.wishlist.get();
      if (res.success && res.data) {
        const items = res.data.filter((it) => it.productId?._id);
        if (!items.length) { empty.classList.remove("hidden"); grid.innerHTML = ""; return; }
        grid.innerHTML = items.map((item) => {
          const prod = item.productId;
          const dorm = (prod.specifications || "").startsWith("{") ? (JSON.parse(prod.specifications).dorm || "") : (prod.specifications || "");
          const mainImg = prod.images && prod.images.length ? prod.images[0].url : "https://images.unsplash.com/photo-1531403009284-440f080d1e12?w=600&auto=format&fit=crop&q=60";
          return `
            <a href="product-details.html?id=${prod._id}" class="product-card">
              <img class="product-card-img" src="${mainImg}" alt="">
              <div class="product-card-body">
                <span class="badge badge-${prod.condition.toLowerCase().replace(" ", "-")}">${prod.condition}</span>
                <h4 class="product-card-title">${escapeHtml(prod.title)}</h4>
                <p class="product-card-price">Rs. ${Number(prod.price).toLocaleString("en-IN")}</p>
                ${dorm ? `<p class="text-small text-muted">📍 ${escapeHtml(dorm)}</p>` : ""}
              </div>
            </a>
          `;
        }).join("");
      }
    } catch (e) { empty.classList.remove("hidden"); }
    finally { loading.classList.add("hidden"); }
  }

  function escapeHtml(str) { return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }

  bindSidebar();
  loadTab("settings");
});
