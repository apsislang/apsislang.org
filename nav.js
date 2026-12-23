// Shared Mobile Navigation Drawer & Responsive TOC Controller (apsislang.org)
(() => {
  // Keep the current documentation or example URL when skipping navigation.
  document.querySelector('.skip-link')?.addEventListener('click', (event) => {
    const target = document.getElementById(event.currentTarget.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  });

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
    window.addEventListener('resize', () => {
      if (drawer.open && !toggle.getClientRects().length) {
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
    const chapters = Array.from(tourToc.querySelectorAll('a[href^="#"]'));
    const sections = chapters.map((a) => document.getElementById(a.hash.slice(1)));
    let current;
    let anchored;
    let desktop = tocMq.matches;
    const markChapter = () => {
      if (desktop !== tocMq.matches) {
        // Keep a chapter jump aligned when switching between the two layouts.
        desktop = tocMq.matches;
        syncToc(desktop);
        anchored?.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
      const offset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 80;
      const index = sections.findLastIndex((section) => section.getBoundingClientRect().top <= offset + 12);
      const next = chapters[Math.max(0, index)];
      anchored = next.hash === location.hash && sections[index]?.getBoundingClientRect().top >= offset - 12
        ? sections[index] : null;
      if (next === current) return;
      current?.removeAttribute('aria-current');
      next.setAttribute('aria-current', 'location');
      current = next;
    };
    markChapter();
    window.addEventListener('scroll', markChapter, { passive: true });
    window.addEventListener('resize', markChapter);
    chapters.forEach((a) => {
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
