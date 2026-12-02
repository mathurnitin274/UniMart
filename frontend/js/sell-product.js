/*
 * UniMart — Sell Product
 */
document.addEventListener("DOMContentLoaded", () => {
  if (!API.auth.isAuthenticated()) {
    showToast("Please login to sell products", "warning");
    setTimeout(() => { window.location.href = "login.html"; }, 800);
    return;
  }

  const sellForm = document.getElementById("sell-form");
  const categorySelect = document.getElementById("category");
  const subcategorySelect = document.getElementById("subcategory");
  const subcategoryWrapper = document.getElementById("subcategory-wrapper");
  const imageInput = document.getElementById("image-files");
  const previewGrid = document.getElementById("image-preview-grid");
  const aiGenBtn = document.getElementById("ai-generate-desc-btn");
  const aiPriceBtn = document.getElementById("ai-suggest-pricing-btn");
  const aiBox = document.getElementById("ai-suggestion-box");
  const submitBtn = sellForm ? sellForm.querySelector("button[type=submit]") : null;

  let selectedFiles = [];
  const MAX_IMAGES = 5;

  const SUBCATEGORIES = {
    Electronics: ["Laptops & Computers", "Mobile Phones & Tablets", "Audio & Headphones", "Cameras", "Other Electronics"],
    Books: ["Textbooks & Academic", "Exam Prep", "Fiction & Literature", "Other Books"],
    Furniture: ["Study Tables & Desks", "Chairs & Seating", "Beds & Mattresses", "Storage", "Other Furniture"],
    Clothing: ["Winter Wear & Hoodies", "T-Shirts & Shirts", "Shoes & Sneakers", "Other Clothing"],
    Sports: ["Fitness Equipment", "Bicycles", "Sports Gear & Rackets", "Other Sports"],
    Accessories: ["Bags & Backpacks", "Watches & Wearables", "Other Accessories"],
    Tickets: ["Train Ticket", "Bus Ticket", "Event Ticket", "Movie Ticket", "Other Ticket"],
    Other: ["Lab Coats & Drafters", "Miscellaneous"],
  };

  if (categorySelect && subcategoryWrapper && subcategorySelect) {
    categorySelect.addEventListener("change", () => {
      const list = SUBCATEGORIES[categorySelect.value];
      if (list && list.length) {
        subcategorySelect.innerHTML = '<option value="" disabled selected>Select subcategory</option>' + list.map((s) => `<option value="${s}">${s}</option>`).join("");
        subcategorySelect.required = true;
        subcategoryWrapper.style.display = "block";
      } else {
        subcategorySelect.innerHTML = '<option value="" disabled selected>Select subcategory</option>';
        subcategorySelect.required = false;
        subcategoryWrapper.style.display = "none";
      }
    });
  }

  if (imageInput && previewGrid) {
    imageInput.addEventListener("change", (e) => {
      const files = Array.from(e.target.files || []);
      const remaining = MAX_IMAGES - selectedFiles.length;
      const toAdd = files.slice(0, Math.max(0, remaining));
      selectedFiles = [...selectedFiles, ...toAdd];
      renderPreviews();
      e.target.value = "";
    });
  }

  function renderPreviews() {
    previewGrid.innerHTML = "";
    for (let i = 0; i < MAX_IMAGES; i++) {
      const card = document.createElement("div");
      card.className = "image-preview-card";
      if (selectedFiles[i]) {
        const img = document.createElement("img");
        img.src = selectedFiles[i].preview || URL.createObjectURL(selectedFiles[i]);
        img.alt = `Preview ${i + 1}`;
        card.appendChild(img);
        const rm = document.createElement("button");
        rm.className = "btn btn-secondary btn-sm remove-image-btn";
        rm.textContent = "×";
        rm.type = "button";
        rm.addEventListener("click", () => {
          selectedFiles.splice(i, 1);
          renderPreviews();
        });
        card.appendChild(rm);
      } else {
        card.textContent = `Slot ${i + 1}`;
      }
      previewGrid.appendChild(card);
    }
  }

  // AI description + price
  async function runAI(promptTitle) {
    try {
      const res = await API.ai.generateDescription({
        title: promptTitle,
        condition: document.getElementById("condition")?.value || "Good",
        usage: document.getElementById("usage")?.value || "",
        specifications: document.getElementById("specifications")?.value || "",
      });
      if (res.success && res.data) {
        const d = res.data.description || "";
        const price = res.data.priceRange || "";
        const cat = res.data.category || "";
        aiBox.classList.remove("hidden");
        aiBox.innerHTML = `<strong>Generated description:</strong><p class="text-small">${d}</p>` +
          `<strong>Price range:</strong><p class="text-primary">${price}</p>` +
          `<strong>Predicted category:</strong><p class="text-small">${cat}</p>`;
      } else { throw new Error(res.message || "AI failed"); }
    } catch (err) {
      aiBox.classList.remove("hidden");
      aiBox.innerHTML = `<p class="text-danger">${err.message}</p>`;
    }
  }

  if (aiGenBtn) aiGenBtn.addEventListener("click", () => runAI(document.getElementById("title")?.value || ""));
  if (aiPriceBtn) aiPriceBtn.addEventListener("click", () => runAI(document.getElementById("title")?.value || ""));

  // Form submit
  if (sellForm) {
    sellForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = document.getElementById("title").value.trim();
      const description = document.getElementById("description").value.trim();
      const category = document.getElementById("category").value;
      const price = document.getElementById("price").value.trim();
      const condition = document.getElementById("condition").value;
      const specifications = document.getElementById("specifications").value.trim();
      const subcategory = document.getElementById("subcategory").value;

      if (!title || !description || !price || !condition) {
        showToast("Please fill in all required fields", "warning");
        return;
      }

      const formData = new FormData();
      formData.append("title", title);
      formData.append("description", description);
      formData.append("category", category);
      formData.append("price", price);
      formData.append("condition", condition);
      formData.append("specifications", specifications);
      formData.append("subcategory", subcategory);
      selectedFiles.forEach((f) => formData.append("images", f));

      if (!submitBtn) return;
      submitBtn.disabled = true;
      submitBtn.textContent = "Listing...";

      try {
        const res = await API.products.create(formData);
        if (res.success) {
          showToast("Product listed successfully!", "success");
          setTimeout(() => { window.location.href = "marketplace.html"; }, 1000);
        } else { throw new Error(res.message || "Failed to list product"); }
      } catch (err) {
        showToast(err.message, "danger");
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "List My Item";
      }
    });
  }
});
