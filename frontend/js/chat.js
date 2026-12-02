/*
 * UniMart — Chat
 */
document.addEventListener("DOMContentLoaded", () => {
  if (!API.auth.isAuthenticated()) {
    showToast("Please login to view messages", "warning");
    setTimeout(() => { window.location.href = "login.html"; }, 800);
    return;
  }

  let chatList = [];
  let activeChat = null;
  let pollTimer = null;
  const currentUser = API.auth.getCurrentUser();

  const threadList = document.getElementById("thread-list-container");
  const loadingThreads = document.getElementById("threads-loading");
  const emptyThreads = document.getElementById("threads-empty");
  const messagesFeed = document.getElementById("messages-feed");
  const chatInput = document.getElementById("chat-input");
  const sendBtn = document.getElementById("send-msg-btn");
  const partnerNameEl = document.getElementById("chat-partner-name");
  const partnerAvatar = document.getElementById("chat-partner-avatar");
  const productTitleEl = document.getElementById("product-title");
  const productPriceEl = document.getElementById("product-price");
  const productImg = document.getElementById("product-img");

  const urlParams = new URLSearchParams(window.location.search);
  const preselectChatId = urlParams.get("chatId");

  async function loadChats() {
    loadingThreads.classList.remove("hidden");
    try {
      const res = await API.chat.getAll();
      if (res.success && res.data) {
        chatList = res.data;
        renderThreads();
        if (preselectChatId) {
          const found = chatList.find((c) => c._id === preselectChatId);
          if (found) selectChat(found);
        }
      }
    } catch (e) {
      console.error(e);
      emptyThreads.classList.remove("hidden");
    } finally {
      loadingThreads.classList.add("hidden");
    }
  }

  function renderThreads() {
    threadList.innerHTML = "";
    if (chatList.length === 0) {
      emptyThreads.classList.remove("hidden");
      return;
    }
    emptyThreads.classList.add("hidden");
    chatList.forEach((chat) => {
      const product = chat.productId || {};
      const buyer = chat.buyerId || {};
      const seller = chat.sellerId || {};
      const partner = buyer._id === currentUser._id ? seller : buyer;
      const preview = chat.lastMessage
        ? chat.lastMessage.message.trim().substring(0, 40)
        : "No messages yet";
      const lastTime = chat.lastMessageAt ? new Date(chat.lastMessageAt).toLocaleTimeString([], { hour: "2-dig", minute: "2-dig" }) : "";
      const isActive = activeChat?._id === chat._id;
      const img = partner.profileImage || "https://images.unsplash.com/photo-1531403009284-440f080d1e12?w=100&auto=format&fit=crop&q=60";
      const item = document.createElement("div");
      item.className = `chat-item${isActive ? " active" : ""}`;
      item.innerHTML = `
        <img class="chat-avatar" src="${img}" alt="">
        <div>
          <div class="chat-partner">${partner.name || "Unknown"}</div>
          <div class="chat-preview">${preview}</div>
          <div style="font-size:0.72rem;color:var(--text-muted);">${lastTime || ""}</div>
        </div>
      `;
      item.addEventListener("click", () => selectChat(chat));
      threadList.appendChild(item);
    });
  }

  async function selectChat(chat) {
    activeChat = chat;
    partnerNameEl.textContent = chat.buyerId?._id === currentUser._id ? chat.sellerId?.name : chat.buyerId?.name || "";
    partnerAvatar.src = (chat.buyerId?._id === currentUser._id ? chat.sellerId : chat.buyerId)?.profileImage || "https://images.unsplash.com/photo-1531403009284-440f080d1e12?w=100&auto=format&fit=crop&q=60";
    if (productTitleEl) productTitleEl.textContent = chat.productId?.title || "";
    if (productPriceEl) productPriceEl.textContent = `Rs. ${chat.productId?.price ? Number(chat.productId.price).toLocaleString("en-IN") : ""}`;
    if (productImg) productImg.src = (chat.productId?.images && chat.productId.images.length) ? chat.productId.images[0].url : "https://images.unsplash.com/photo-1531403009284-440f080d1e12?w=800&auto=format&fit=crop&q=60";
    await loadMessages();
  }

  async function loadMessages() {
    messagesFeed.innerHTML = `<div class="loading-overlay"><div class="loading-spinner"></div></div>`;
    try {
      const res = await API.chat.getMessages(activeChat._id);
      messagesFeed.innerHTML = "";
      (res.data || []).forEach((m) => {
        const day = m.createdAt ? new Date(m.createdAt).toLocaleDateString("en-IN") : "";
        const time = m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: "2-dig", minute: "2-dig" }) : "";
        const isSent = m.senderId?._id === currentUser._id;
        const div = document.createElement("div");
        div.className = `message ${isSent ? "sent" : "received"}`;
        div.innerHTML = `<div>${escapeHtml(m.message)}</div><div class="message-time">${time} ${day ? `<br><span class="text-small">${day}</span>` : ""}</div>`;
        messagesFeed.appendChild(div);
      });
      messagesFeed.scrollTop = messagesFeed.scrollHeight;
    } catch (e) {
      messagesFeed.innerHTML = `<div class="empty-state"><p>Failed to load messages</p></div>`;
    } finally {
      messagesFeed.querySelector(".loading-overlay")?.remove();
    }
  }

  async function sendMessage() {
    const text = chatInput.value.trim();
    if (!text || !activeChat) return;
    try {
      await API.chat.sendMessage(activeChat._id, text);
      chatInput.value = "";
      await loadMessages();
    } catch (err) {
      showToast(err.message, "danger");
    }
  }

  if (chatInput && sendBtn) {
    sendBtn.addEventListener("click", sendMessage);
    chatInput.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } });
  }

  if (preselectChatId) { /* selected via link */ }

  // Poll for new messages
  pollTimer = setInterval(async () => {
    if (activeChat) {
      try {
        const res = await API.chat.getMessages(activeChat._id);
        if (res.success && res.data && res.data.length > 0) {
          const last = res.data[res.data.length - 1];
          const lastSeen = localStorage.getItem(`unimart_chat_seen_${activeChat._id}`) || "0";
          if (new Date(last.createdAt).getTime() > new Date(lastSeen).getTime()) {
            localStorage.setItem(`unimart_chat_seen_${activeChat._id}`, last.createdAt);
            await loadMessages();
          }
        }
      } catch (e) { /* ignore */ }
    }
  }, 4000);

  window.addEventListener("beforeunload", () => { clearInterval(pollTimer); });

  loadChats();

  function escapeHtml(str) { return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }
});
