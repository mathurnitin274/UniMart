/* ============================================================================
   UniMart — header & footer injection
   Renders one consistent chrome across every page.
   ========================================================================== */
(function () {
  'use strict';

  const { esc, param } = window.UI;

  function currentPage() {
    return (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
  }

  function navItem(href, label, page, extraLeft) {
    const active = page === href ? ' active' : '';
    return `<a class="nav-link${active}" href="${href}">${extraLeft || ''}${label}</a>`;
  }

  async function buildHeader() {
    const page = currentPage();
    const user = window.Session.user();
    const authed = window.Session.isAuthed() && !!user;
    const isAdmin = authed && user.role === 'admin';
    const onSearchPage = page === 'marketplace.html';

    let unread = 0;
    if (authed) {
      try {
        const res = await window.API.chat.unreadCount();
        unread = (res && res.data && res.data.unread) || 0;
      } catch {
        unread = 0;
      }
    }

    const links = [
      { href: 'index.html', label: 'Home' },
      { href: 'marketplace.html', label: 'Marketplace' },
    ];
    if (authed) {
      links.push({ href: 'wishlist.html', label: 'Wishlist' });
      links.push({ href: 'chat.html', label: 'Messages', badge: unread });
      links.push({ href: 'sell-product.html', label: 'Sell' });
    }
    if (isAdmin) links.push({ href: 'admin-dashboard.html', label: 'Admin' });

    const navHTML = links
      .map((l) =>
        navItem(
          l.href,
          l.label,
          page,
          l.badge
            ? `<span class="nav-badge" data-unread="${l.badge}">${l.badge > 9 ? '9+' : l.badge}</span>`
            : ''
        )
      )
      .join('');

    let actionsHTML = '';
    if (authed) {
      actionsHTML = `
        <a href="sell-product.html" class="btn btn-primary btn-sm">＋ List item</a>
        <div class="user-menu" id="user-menu">
          <button class="user-trigger" id="user-trigger" aria-haspopup="true" aria-expanded="false">
            ${window.UI.avatarHTML(user, 'user-avatar')}
            <span class="user-trigger-name">${esc((user.name || 'Account').split(' ')[0])}</span>
            <span style="font-size:0.62rem;color:var(--text-faint)">▾</span>
          </button>
          <div class="dropdown" id="user-dropdown" role="menu">
            <div class="dropdown-header">
              <strong>${esc(user.name || 'Account')}</strong>
              <span>${esc(user.email || '')}</span>
            </div>
            <a class="dropdown-item" href="profile.html" role="menuitem"><span class="di-icon">◍</span> My profile</a>
            <a class="dropdown-item" href="profile.html?tab=listings" role="menuitem"><span class="di-icon">▤</span> My listings</a>
            <a class="dropdown-item" href="wishlist.html" role="menuitem"><span class="di-icon">♡</span> Wishlist</a>
            <a class="dropdown-item" href="chat.html" role="menuitem"><span class="di-icon">✉</span> Messages${
              unread ? ` <span class="nav-badge" style="margin-left:auto">${unread > 9 ? '9+' : unread}</span>` : ''
            }</a>
            <a class="dropdown-item" href="tickets.html" role="menuitem"><span class="di-icon">◈</span> Support tickets</a>
            ${isAdmin ? '<div class="dropdown-sep"></div><a class="dropdown-item" href="admin-dashboard.html" role="menuitem"><span class="di-icon">⚙</span> Admin dashboard</a>' : ''}
            <div class="dropdown-sep"></div>
            <button class="dropdown-item danger" id="logout-btn" role="menuitem"><span class="di-icon">⏻</span> Sign out</button>
          </div>
        </div>
      `;
    } else {
      actionsHTML = `
        <a href="login.html" class="btn btn-secondary btn-sm">Sign in</a>
        <a href="register.html" class="btn btn-primary btn-sm">Join</a>
      `;
    }

    const searchValue = onSearchPage ? esc(param('q') || '') : '';

    return `
      <div class="announcement" id="announcement">
        <span class="announcement-track">
          <span>✦ Free campus pickup</span>
          <span>✦ Verified student sellers only</span>
          <span>✦ AI price assistant</span>
          <span>✦ Zero listing fees</span>
        </span>
        <button class="announcement-close" id="announcement-close" aria-label="Dismiss announcement">&times;</button>
      </div>

      <header class="app-header">
        <a href="index.html" class="brand">
          <span class="brand-mark">U</span>
          <span class="brand-name">Uni<em>Mart</em></span>
        </a>

        <form class="header-search" id="header-search-form" role="search">
          <span class="search-icon" aria-hidden="true">⌕</span>
          <input type="search" id="header-search-input" name="q"
                 placeholder="Search textbooks, laptops, dorm gear…"
                 value="${searchValue}" aria-label="Search the marketplace">
          <button class="search-submit" type="submit" aria-label="Search">→</button>
        </form>

        <nav class="header-nav" id="header-nav">${navHTML}</nav>

        <div class="header-actions">
          <button class="icon-btn nav-toggle" id="nav-toggle" aria-label="Toggle menu" aria-expanded="false">☰</button>
          <button class="icon-btn" id="theme-toggle" aria-label="Toggle dark mode" title="Toggle theme"></button>
          ${actionsHTML}
        </div>
      </header>
    `;
  }

  function buildFooter() {
    const year = new Date().getFullYear();
    return `
      <footer class="site-footer">
        <div class="footer-top">
          <div>
            <a href="index.html" class="brand">
              <span class="brand-mark">U</span>
              <span class="brand-name">Uni<em>Mart</em></span>
            </a>
            <p class="footer-brand-copy">
              The student-run marketplace for campus life. Buy smart, sell fast, and keep
              good gear circulating instead of gathering dust.
            </p>
          </div>
          <div>
            <h4 class="footer-col-title">Shop</h4>
            <ul class="footer-links">
              <li><a href="marketplace.html">All listings</a></li>
              <li><a href="marketplace.html?category=Electronics">Electronics</a></li>
              <li><a href="marketplace.html?category=Books">Textbooks</a></li>
              <li><a href="marketplace.html?category=Furniture">Dorm &amp; furniture</a></li>
            </ul>
          </div>
          <div>
            <h4 class="footer-col-title">Sell</h4>
            <ul class="footer-links">
              <li><a href="sell-product.html">List an item</a></li>
              <li><a href="profile.html">My listings</a></li>
              <li><a href="help.html">Seller tips</a></li>
              <li><a href="report-listing.html">Report a listing</a></li>
            </ul>
          </div>
          <div>
            <h4 class="footer-col-title">Support</h4>
            <ul class="footer-links">
              <li><a href="help.html">Help centre</a></li>
              <li><a href="tickets.html">Contact support</a></li>
              <li><a href="terms.html">Terms &amp; privacy</a></li>
              <li><a href="help.html#safety">Safety centre</a></li>
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          <span>&copy; ${year} UniMart. Built for students, by students.</span>
          <span class="footer-badges">
            <span>🔒 Student verified</span>
            <span>♻️ Reuse first</span>
            <span>₹ No listing fees</span>
          </span>
        </div>
      </footer>
    `;
  }

  /* ------------------------------------------------------------- behaviour */
  function paintThemeButton() {
    const btn = document.getElementById('theme-toggle');
    if (!btn) return;
    const dark = window.Theme.current() === 'dark';
    btn.textContent = dark ? '☀' : '☾';
    btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  }

  function wire() {
    // Theme
    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) {
      paintThemeButton();
      themeBtn.addEventListener('click', () => {
        window.Theme.toggle();
        paintThemeButton();
      });
    } else {
      paintThemeButton();
    }

    // Announcement dismiss (remembered per session)
    const bar = document.getElementById('announcement');
    const closeAnnounce = document.getElementById('announcement-close');
    if (bar && closeAnnounce) {
      if (sessionStorage.getItem('unimart_announce_dismissed') === '1') bar.remove();
      else
        closeAnnounce.addEventListener('click', () => {
          bar.remove();
          sessionStorage.setItem('unimart_announce_dismissed', '1');
        });
    }

    // Mobile nav
    const toggle = document.getElementById('nav-toggle');
    const nav = document.getElementById('header-nav');
    if (toggle && nav) {
      toggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      document.addEventListener('click', (e) => {
        if (nav.classList.contains('open') && !nav.contains(e.target) && e.target !== toggle) {
          nav.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
        }
      });
    }

    // Header search
    const searchForm = document.getElementById('header-search-form');
    const searchInput = document.getElementById('header-search-input');
    if (searchForm) {
      searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const q = (searchInput.value || '').trim();
        window.location.href = 'marketplace.html' + (q ? '?q=' + encodeURIComponent(q) : '');
      });
    }

    // User dropdown
    const trigger = document.getElementById('user-trigger');
    const dropdown = document.getElementById('user-dropdown');
    if (trigger && dropdown) {
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = dropdown.classList.toggle('open');
        trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      document.addEventListener('click', (e) => {
        if (!dropdown.contains(e.target) && e.target !== trigger) {
          dropdown.classList.remove('open');
          trigger.setAttribute('aria-expanded', 'false');
        }
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          dropdown.classList.remove('open');
          trigger.setAttribute('aria-expanded', 'false');
        }
      });
    }

    // Logout
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        logoutBtn.disabled = true;
        await window.API.auth.logout();
        window.Session.clear();
        showToast('Signed out', 'success');
        setTimeout(() => {
          window.location.href = 'index.html';
        }, 420);
      });
    }
  }

  /* ------------------------------------------------------------------ boot */
  async function boot() {
    const headerHost = document.getElementById('navbar-placeholder');
    const footerHost = document.getElementById('footer-placeholder');

    if (headerHost) {
      headerHost.outerHTML = await buildHeader();
    }
    if (footerHost) {
      footerHost.outerHTML = buildFooter();
    }

    wire();

    // Revalidate the cached user in the background; repaint chrome if it moved.
    if (window.Session.isAuthed()) {
      const fresh = await window.Session.refresh();
      if (fresh && headerHost) {
        const cached = window.Session.user();
        if (!cached || cached.role !== fresh.role || cached.name !== fresh.name) {
          const host = document.getElementById('header-nav');
          if (host) window.location.reload();
        }
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
