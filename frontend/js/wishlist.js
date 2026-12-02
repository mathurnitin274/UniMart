/*
 * UniMart — Wishlist
 */
document.addEventListener("DOMContentLoaded", () => {
  if (!API.auth.isAuthenticated()) {
    showToast("Please login to view your wishlist", "warning");
    setTimeout(() => { window.location.href = "login.html"; }, 800);
    return;
  }

  const grid = document.getElementById("wishlist-grid");
  const loading = document.getElementById("wishlist-loading");
  const empty = document.getElementById("wishlist-empty");

  async function loadWishlist() {
    grid.innerHTML = "";
    loading.classList.remove("hidden");
    empty.classList.add("hidden");
    try {
      const res = await API.wishlist.get();
      const items = (res.success ? res.data : []).filter((it) => it.productId?._id);
      if (!items.length) { empty.classList.remove("hidden"); grid.innerHTML = ""; loading.classList.add("hidden"); return; }
      grid.innerHTML = items.map((item) => {
        const prod = item.productId;
        const spec = (prod.specifications || "").startsWith("{") ? JSON.parse(prod.specifications) : {};
        const dorm = spec.dorm || "";
        const mainImg = prod.images && prod.images.length ? prod.images[0].url : "https://images.unsplash.com/photo-1531403009284-440f080d1e12?w=600&auto=format&fit=crop&q=60";
        return `
          <div class="product-card" id="wish-card-${prod._id}">
            <button class="wishlist-btn active" onclick="removeFromWishlist(${prod._id})">♡</button>
            <img class="product-card-img" src="${mainImg}" alt="">
            <div class="product-card-body">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <span class="badge badge-${prod.condition.toLowerCase().replace(" ", "-")}">${prod.condition}</span>
                <span class="badge badge-category" data-category="${prod.category}">${prod.category}</span>
              </div>
              <h4 class="product-card-title">${escapeHtml(prod.title)}</h4>
              <p class="product-card-price">Rs. ${Number(prod.price).toLocaleString("en-IN")}</p>
              ${dorm ? `<p class="text-small text-muted">📍 ${escapeHtml(dorm)}</p>` : ""}
            </div>
          </div>
        `;
      }).join("");
    } catch (e) {
      loading.classList.add("hidden");
      empty.classList.remove("hidden");
    }
  }

  window.removeFromWishlist = async (productId) => {
    if (!API.auth.isAuthenticated()) { showToast("Please login", "warning"); window.location.href = "login.html"; return; }
    try {
      const res = await API.wishlist.remove(productId);
      if (res.success) {
        showToast("Removed from wishlist", "success");
        const card = document.getElementById(`wish-card-${productId}`);
        if (card) card.remove();
      } else { throw new Error(res.message); }
    } catch (err) { showToast(err.message, "danger"); }
  };

  loadWishlist();
  function escapeHtml(str) { return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }
});
