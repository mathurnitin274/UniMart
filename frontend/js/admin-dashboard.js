/*
 * UniMart — Admin Dashboard
 */
document.addEventListener("DOMContentLoaded", () => {
  const user = API.auth.getCurrentUser();
  const isAdmin = user && user.role === "admin";
  const unauthView = document.getElementById("admin-unauthorized");
  const adminContent = document.getElementById("admin-content");

  if (!isAdmin) {
    unauthView.style.display = "block";
    return;
  }

  adminContent.style.display = "block";
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabPanes = document.querySelectorAll(".tab-pane");
  tabBtns.forEach((b) => {
    b.addEventListener("click", () => {
      const target = b.getAttribute("data-target");
      tabBtns.forEach((x) => x.classList.remove("active"));
      tabPanes.forEach((p) => p.classList.remove("active"));
      b.classList.add("active");
      document.getElementById(target).classList.add("active");
      if (target === "products" || target === "users") loadTab(target);
    });
  });

  async function loadTab(tab) {
    const tbody = document.getElementById(tab === "products" ? "admin-products-table-body" : "admin-users-table-body");
    const loading = document.getElementById(tab === "products" ? "admin-products-loading" : "admin-users-loading");
    const empty = document.getElementById(tab === "products" ? "admin-products-empty" : "admin-users-empty");
    loading.classList.remove("hidden");
    tbody.innerHTML = "";
    try {
      if (tab === "products") {
        const res = await API.admin.getProducts();
        if (res.success && res.data) renderProducts(res.data);
        else throw new Error(res.message || "No products");
      } else {
        const res = await API.admin.getUsers();
        if (res.success && res.data) renderUsers(res.data);
        else throw new Error(res.message || "No users");
      }
    } catch (e) {
      console.error(e);
      document.getElementById(tab === "products" ? "admin-products-empty" : "admin-users-empty").classList.remove("hidden");
    } finally {
      loading.classList.add("hidden");
    }
  }

  function renderProducts(products) {
    const tbody = document.getElementById("admin-products-table-body");
    if (!products || !products.length) {
      document.getElementById("admin-products-empty").classList.remove("hidden");
      return;
    }
    tbody.innerHTML = products.map((p) => {
      const mainImg = p.images && p.images.length ? p.images[0].url : "https://images.unsplash.com/photo-1531403009284-440f080d1e12?w=100&auto=format&fit=crop&q=60";
      const isEditable = p.sellerId?._id === user._id;
      return `
        <tr data-id="${p._id}">
          <td><img src="${mainImg}" alt="" style="width:60px;height:45px;object-fit:cover;border-radius:6px;"></td>
          <td><div style="font-weight:700;">${escapeHtml(p.title)}</div><div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(p.category)}</div></td>
          <td style="font-weight:700;">Rs. ${Number(p.price).toLocaleString("en-IN")}</td>
          <td><span class="badge badge-${p.condition.toLowerCase().replace(" ", "-")}">${p.condition}</span></td>
          <td><span class="status-pill ${p.status}">${p.status}</span></td>
          <td>
            <select class="form-control" style="padding:5px 8px;font-size:0.8rem;" onchange="adminUpdateStatus('${p._id}', this)" ${!isEditable ? "disabled" : ""}>
              <option value="available" ${p.status === "available" ? "selected" : ""}>Available</option>
              <option value="sold" ${p.status === "sold" ? "selected" : ""}>Sold</option>
              <option value="removed" ${p.status === "removed" ? "selected" : ""}>Removed</option>
            </select>
          </td>
        </tr>
      `;
    }).join("");
  }

  function renderUsers(users) {
    const tbody = document.getElementById("admin-users-table-body");
    if (!users || !users.length) {
      document.getElementById("admin-users-empty").classList.remove("hidden");
      return;
    }
    tbody.innerHTML = users.map((u) => `
      <tr>
        <td class="avatar-col"><img src="${u.profileImage || 'https://images.unsplash.com/photo-1531403009284-440f080d1e12?w=100&auto=format&fit=crop&q=60'}" alt="" style="width:40px;height:40px;border-radius:50%;object-fit:cover;"></td>
        <td><strong>${escapeHtml(u.name)}</strong></td>
        <td>${escapeHtml(u.email)}</td>
        <td>${u.college || ""}</td>
        <td>${u.department || ""}</td>
        <td>${u.role === "admin" ? '<span style="color:var(--danger);font-weight:700;">Admin</span>' : "Student"}</td>
      </tr>
    `).join("");
  }

  (async () => {
    try {
      const [pr, ur] = await Promise.all([API.admin.getProducts(), API.admin.getUsers()]);
      renderProducts(pr.data || []);
      renderUsers(ur.data || []);
    } catch (e) { console.error(e); }
  })();

  window.adminUpdateStatus = async (id, sel) => {
    try {
      const res = await API.admin.updateProductStatus(id, sel.value);
      if (res.success) showToast("Status updated", "success");
      else showToast(res.message, "danger");
    } catch (err) { showToast(err.message, "danger"); }
  };

  function escapeHtml(str) { return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }
});
