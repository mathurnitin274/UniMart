/* ============================================================================
   UniMart — messaging
   Thread list on the left, conversation on the right. Supports deep links:
     chat.html?c=<chatId>          open a thread
     chat.html?productId=<id>      start (or resume) a chat about a listing
   ========================================================================== */
(function () {
  'use strict';

  const { esc, initials, money, clockTime, param } = window.UI;

  const threadList = document.getElementById('thread-list');
  const threadCount = document.getElementById('thread-count');
  const placeholder = document.getElementById('chat-placeholder');
  const activePane = document.getElementById('chat-active');
  const feed = document.getElementById('feed');
  const composerForm = document.getElementById('composer');
  const input = document.getElementById('input');
  const sendBtn = document.getElementById('send-btn');

  let chats = [];
  let current = null;        // active chat object
  let pollTimer = null;
  let lastMessageId = null;

  const me = () => window.Session.user();

  /* ---------------------------------------------------------------- utils */
  function partnerOf(chat) {
    const myId = String((me() || {})._id || '');
    const buyerId = String(chat.buyerId && (chat.buyerId._id || chat.buyerId));
    return buyerId === myId ? chat.sellerId : chat.buyerId;
  }

  function partnerName(chat) {
    const p = chat.partner || partnerOf(chat);
    return (p && p.name) || 'UniMart user';
  }

  function partnerAvatar(chat) {
    const p = chat.partner || partnerOf(chat);
    return (p && p.initials) || initials(p && p.name);
  }

  /* ------------------------------------------------------------ thread list */
  function renderThreads() {
    if (!chats.length) {
      threadList.innerHTML = `
        <div class="empty" style="padding:34px 18px;">
          <div class="empty-icon">💬</div>
          <h3 style="font-size:.95rem;">No conversations yet</h3>
          <p style="font-size:.83rem;">Message a seller from any listing to start one.</p>
        </div>`;
      threadCount.textContent = '';
      return;
    }

    threadList.innerHTML = chats.map((c) => {
      const preview = c.lastMessage ? c.lastMessage.message : 'No messages yet';
      const when = c.lastMessageAt ? clockTime(c.lastMessageAt) : '';
      const unread = Number(c.unread) > 0 ? `<span class="thread-unread">${c.unread}</span>` : '';
      const isActive = current && String(current._id) === String(c._id);
      return `
        <button class="thread${isActive ? ' active' : ''}" type="button" data-id="${esc(c._id)}">
          <div class="thread-ava">${esc(partnerAvatar(c))}</div>
          <div class="thread-body">
            <div class="thread-top">
              <span class="thread-name">${esc(partnerName(c))}</span>
              <span class="thread-time">${esc(when)}</span>
            </div>
            <div class="thread-preview">${esc(preview)}</div>
          </div>
          ${unread}
        </button>`;
    }).join('');

    threadCount.textContent = String(chats.length);

    threadList.querySelectorAll('.thread').forEach((btn) => {
      btn.addEventListener('click', () => openChat(btn.getAttribute('data-id')));
    });
  }

  /* ----------------------------------------------------------- conversation */
  function renderHead(chat) {
    document.getElementById('head-ava').textContent = partnerAvatar(chat);
    document.getElementById('head-name').textContent = partnerName(chat);

    const p = chat.productId && typeof chat.productId === 'object' ? chat.productId : null;
    const parts = [];
    if (p && p.title) parts.push(p.title);
    if (p && p.price != null) parts.push(`₹${money(p.price)}`);
    document.getElementById('head-sub').textContent = parts.join(' · ') || 'Conversation';

    const link = document.getElementById('head-product-link');
    if (p && p._id) {
      link.href = `product-details.html?id=${encodeURIComponent(p._id)}`;
      link.style.display = '';
    } else {
      link.style.display = 'none';
    }
  }

  function bubbleHTML(msg) {
    const myId = String((me() || {})._id || '');
    const senderId = String(msg.senderId && (msg.senderId._id || msg.senderId));
    const mine = senderId === myId;
    return `
      <div class="msg-row ${mine ? 'sent' : 'received'}" data-mid="${esc(msg._id)}">
        <div class="bubble">
          ${esc(msg.message)}
          <div class="bubble-time">${esc(clockTime(msg.createdAt))}</div>
        </div>
      </div>`;
  }

  function scrollToBottom() {
    feed.scrollTop = feed.scrollHeight;
  }

  async function loadMessages(chatId, { silent } = {}) {
    try {
      const res = await window.API.chat.messages(chatId, { limit: 100 });
      const msgs = (res && res.data) || [];

      const newest = msgs.length ? msgs[msgs.length - 1]._id : null;
      if (silent && newest === lastMessageId) return;   // nothing new

      lastMessageId = newest;

      if (!msgs.length) {
        feed.innerHTML = `
          <div class="empty" style="margin:auto;background:transparent;border:none;">
            <div class="empty-icon">👋</div>
            <h3 style="font-size:.95rem;">Say hello</h3>
            <p style="font-size:.83rem;">Ask if the item is still available and agree on a meeting spot.</p>
          </div>`;
      } else {
        feed.innerHTML = msgs.map(bubbleHTML).join('');
        scrollToBottom();
      }
    } catch (err) {
      if (!silent) showToast(err.message || 'Could not load messages', 'danger');
    }
  }

  async function openChat(chatId) {
    const chat = chats.find((c) => String(c._id) === String(chatId));
    if (!chat) return;

    current = chat;
    lastMessageId = null;

    placeholder.classList.add('hidden');
    activePane.classList.remove('hidden');
    renderHead(chat);
    renderThreads();          // refresh the active highlight

    feed.innerHTML = '<div class="loading-block" style="margin:auto;background:transparent;border:none;"><div class="spinner"></div></div>';
    await loadMessages(chatId);

    // Opening a thread clears its unread badge server-side.
    chat.unread = 0;
    renderThreads();

    startPolling(chatId);
    input.focus();

    const url = new URL(window.location.href);
    url.searchParams.set('c', chatId);
    window.history.replaceState({}, '', url);
  }

  function startPolling(chatId) {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (document.hidden) return;
      loadMessages(chatId, { silent: true });
    }, 4000);
  }

  /* --------------------------------------------------------------- sending */
  async function send() {
    const text = input.value.trim();
    if (!text || !current) return;

    input.value = '';
    input.style.height = 'auto';
    sendBtn.disabled = true;

    // Optimistic bubble so the UI feels instant.
    const temp = document.createElement('div');
    temp.className = 'msg-row sent';
    temp.innerHTML = `<div class="bubble">${esc(text)}<div class="bubble-time">sending…</div></div>`;
    const emptyState = feed.querySelector('.empty');
    if (emptyState) feed.innerHTML = '';
    feed.appendChild(temp);
    scrollToBottom();

    try {
      await window.API.chat.send(current._id, text);
      lastMessageId = null;                 // force a refresh
      await loadMessages(current._id);

      // Update the preview in the thread list.
      current.lastMessage = { message: text, createdAt: new Date().toISOString() };
      current.lastMessageAt = new Date().toISOString();
      chats.sort((a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0));
      renderThreads();
    } catch (err) {
      temp.remove();
      showToast(err.message || 'Message failed to send', 'danger');
      input.value = text;
    } finally {
      sendBtn.disabled = false;
      input.focus();
    }
  }

  /* ------------------------------------------------------------------ boot */
  async function boot() {
    if (!window.Session.isAuthed()) {
      window.UI.redirectToLogin();
      return;
    }

    // Deep link: start or resume a chat about a product.
    const productId = param('productId');
    if (productId) {
      try {
        const res = await window.API.chat.start(productId);
        const chat = res && res.data;
        if (chat && chat._id) {
          const url = new URL(window.location.href);
          url.searchParams.delete('productId');
          url.searchParams.set('c', chat._id);
          window.history.replaceState({}, '', url);
        }
      } catch (err) {
        showToast(err.message || 'Could not start that conversation', 'danger');
      }
    }

    try {
      const res = await window.API.chat.list();
      chats = (res && res.data) || [];
    } catch (err) {
      showToast(err.message || 'Could not load conversations', 'danger');
      chats = [];
    }

    renderThreads();

    const wanted = param('c');
    if (wanted && chats.some((c) => String(c._id) === String(wanted))) {
      openChat(wanted);
    } else if (chats.length && window.innerWidth > 820) {
      openChat(chats[0]._id);
    }
  }

  /* ---------------------------------------------------------------- events */
  if (composerForm) {
    composerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      send();
    });
  }

  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    });
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 118) + 'px';
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
