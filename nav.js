// Shared Mobile Navigation Drawer & Responsive TOC Controller (apsislang.org)
(() => {
  const toggle = document.querySelector('.menu-toggle');
  const drawer = document.getElementById('nav-drawer');

  if (toggle && drawer && typeof drawer.showModal === 'function') {
    const syncExpanded = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
    };

    toggle.addEventListener('click', () => {
      if (drawer.open) {
        drawer.close();
      } else {
        drawer.showModal();
        syncExpanded(true);
      }
    });

    drawer.addEventListener('close', () => {
      syncExpanded(false);
    });

    // Backdrop click dismiss (clicks outside `.nav-drawer-sheet` hit `<dialog>` directly)
    drawer.addEventListener('click', (e) => {
      if (e.target === drawer) {
        drawer.close();
      }
    });

    // Close drawer automatically when activating any in-page or cross-page link
    drawer.querySelectorAll('a[href]').forEach((link) => {
      link.addEventListener('click', () => {
        if (drawer.open) drawer.close();
      });
    });

    // Close modal drawer if viewport expands back to desktop layout
    const desktopMq = window.matchMedia('(min-width: 921px)');
    desktopMq.addEventListener('change', (e) => {
      if (e.matches && drawer.open) {
        drawer.close();
      }
    });
  }

  // Tour page: keep `<details class="tour-toc">` expanded on desktop, collapsed by default on mobile
  const tourToc = document.querySelector('details.tour-toc');
  if (tourToc) {
    const tocMq = window.matchMedia('(min-width: 901px)');
    const syncToc = (isDesktop) => {
      tourToc.open = isDesktop;
    };
    syncToc(tocMq.matches);
    tocMq.addEventListener('change', (e) => syncToc(e.matches));
    tourToc.querySelectorAll('a[href^="#"]').forEach((a) => {
      a.addEventListener('click', () => {
        if (!tocMq.matches) tourToc.open = false;
      });
    });
  }

  // Auto-expand `<details id="...">` when targeted via URL hash (`#vscode`, `#rattle`, etc.)
  const openHashDetails = () => {
    if (!location.hash || location.hash.length <= 1) return;
    const target = document.getElementById(location.hash.slice(1));
    if (target && target.tagName === 'DETAILS') {
      target.open = true;
    }
  };
  openHashDetails();
  window.addEventListener('hashchange', openHashDetails);
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', () => {
      const id = a.getAttribute('href').slice(1);
      const target = id ? document.getElementById(id) : null;
      if (target && target.tagName === 'DETAILS') target.open = true;
    });
  });
})();
