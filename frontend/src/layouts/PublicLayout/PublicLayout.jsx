import React, { useState, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../hooks/useTheme';
import styles from './PublicLayout.module.css';
import Icon from '../../components/Icon/Icon';
import Logo from '../../components/Logo/Logo';
import { CONTACT_LINKS } from '../../config/contacts';

function useReveal(threshold = 0.08) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) { setVisible(true); obs.disconnect(); }
      },
      { threshold }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);

  return [ref, visible];
}

export default function PublicLayout() {
  const { t, i18n } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();

  const changeLanguage = (lang) => {
    i18n.changeLanguage(lang);
    try {
      localStorage.setItem('dentuz_lang', lang);
    } catch (e) {}
  };

  const [showScrollTop, setShowScrollTop] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const menuRef = useRef(null);
  const [footerRef, footerVisible] = useReveal(0.04);

  // Automatically scroll to top on page transition
  useEffect(() => {
    window.scrollTo(0, 0);
    setMenuOpen(false);
  }, [location.pathname]);

  // Mobile menu: focus moves into it on open, Esc closes it and hands focus back to the button.
  useEffect(() => {
    if (!menuOpen) return undefined;
    menuRef.current?.querySelector('a')?.focus();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    const handleScroll = () => setShowScrollTop(window.scrollY > 300);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

  return (
    <div className={styles.publicContainer}>

      {/* ── Sticky Header ── */}
      <header className={styles.stickyHeader}>
        <div className={styles.headerInner}>
          <Link
            to="/"
            className={styles.brandLogoLink}
            aria-label="DentUz - Bosh sahifaga qaytish"
            onClick={(e) => {
              if (window.location.pathname === '/') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
                if (window.location.hash) {
                  window.history.pushState(null, '', '/');
                }
              }
            }}
          >
            <Logo size={34} withText />
          </Link>

          <nav className={styles.navLinks} aria-label={t('homepage.nav.mainNav')}>
            <NavLink
              to="/about"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`}
            >
              {t('homepage.nav.about')}
            </NavLink>
            <NavLink
              to="/features"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`}
            >
              {t('homepage.nav.features')}
            </NavLink>
            <NavLink
              to="/pricing"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`}
            >
              {t('homepage.nav.pricing')}
            </NavLink>
            <NavLink
              to="/contact"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`}
            >
              {t('homepage.nav.contact')}
            </NavLink>
          </nav>

          <div className={styles.headerActions}>
            {/* Premium Pro Segmented Language Switcher */}
            <div className={styles.langSegment} role="group" aria-label="Language selector">
              <button
                type="button"
                className={`${styles.langOption} ${!i18n.language?.startsWith('en') ? styles.langOptionActive : ''}`}
                onClick={() => changeLanguage('uz')}
                title="O'zbekcha"
              >
                UZB
              </button>
              <button
                type="button"
                className={`${styles.langOption} ${i18n.language?.startsWith('en') ? styles.langOptionActive : ''}`}
                onClick={() => changeLanguage('en')}
                title="English"
              >
                ENG
              </button>
            </div>

            {/* Theme Toggle */}
            <button
              className={styles.themeToggleBtn}
              onClick={toggleTheme}
              title={theme === 'dark' ? t('topbar.switchToLight') : t('topbar.switchToDark')}
              type="button"
              aria-label="Toggle dark/light theme"
            >
              <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} size={20} />
              <span className={styles.themeLabelText}>
                {theme === 'dark' ? t('topbar.lightMode') : t('topbar.darkMode')}
              </span>
            </button>
            <Link to="/login" className={styles.loginLink}>{t('homepage.nav.login')}</Link>
            <Link to="/contact" className={styles.ctaBtn}>{t('homepage.nav.getStarted')}</Link>
            <button
              ref={menuButtonRef}
              type="button"
              className={styles.menuBtn}
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-controls="public-mobile-menu"
              aria-label={menuOpen ? t('homepage.nav.closeMenu') : t('homepage.nav.openMenu')}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav
            id="public-mobile-menu"
            ref={menuRef}
            className={styles.mobileMenu}
            aria-label={t('homepage.nav.mainNav')}
          >
            {[
              ['/about', 'homepage.nav.about'],
              ['/features', 'homepage.nav.features'],
              ['/pricing', 'homepage.nav.pricing'],
              ['/contact', 'homepage.nav.contact']
            ].map(([to, key]) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) => `${styles.mobileMenuLink} ${isActive ? styles.mobileMenuLinkActive : ''}`}
              >
                {t(key)}
              </NavLink>
            ))}
            <Link to="/login" className={styles.mobileMenuLink} onClick={() => setMenuOpen(false)}>
              {t('homepage.nav.login')}
            </Link>
            <Link to="/contact" className={styles.mobileMenuCta} onClick={() => setMenuOpen(false)}>
              {t('homepage.nav.getStarted')}
            </Link>
          </nav>
        )}
      </header>

      {/* ── Main Content with smooth page entrance animation ── */}
      <main key={location.pathname} className={styles.pageOutletWrapper}>
        <Outlet />
      </main>

      {/* ══════════════════════════════════════════
          APPLE-STYLE PREMIUM FOOTER
      ══════════════════════════════════════════ */}
      {/* ══════════════════════════════════════════
          GATEDENT & APPLE STYLE 5-COLUMN FOOTER
      ══════════════════════════════════════════ */}
      <footer
        ref={footerRef}
        className={styles.footer}
        aria-label="Sayt pastki qismi"
      >
        {/* Ambient background glow orbs */}
        <div className={styles.ambientGlowRight} aria-hidden="true" />
        <div className={styles.ambientGlowLeft} aria-hidden="true" />

        <div className={styles.footerInner}>

          {/* ── 5-Column Grid ── */}
          <div
            className={styles.footerGrid}
            style={{
              opacity: footerVisible ? 1 : 0,
              transform: footerVisible ? 'translateY(0)' : 'translateY(24px)',
              transition: 'opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1), transform 0.7s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
          >

            {/* Column 1: Brand & Social */}
            <div className={styles.brandCol}>
              <Link
                to="/"
                className={styles.brandLink}
                aria-label="DentUz bosh sahifasi"
                onClick={() => {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <Logo size={36} withText variant="onDark" />
              </Link>

              <p className={styles.brandTagline}>
                {t('homepage.footer.brandDesc')}
              </p>

            </div>

            {/* Column 2: Mahsulot */}
            <div className={styles.footerCol}>
              <h4 className={styles.colHeading}>{t('homepage.footer.product')}</h4>
              <ul className={styles.linkList}>
                <li><Link to="/features" className={styles.footerLink}>{t('homepage.nav.features')}</Link></li>
                <li><Link to="/pricing" className={styles.footerLink}>{t('homepage.nav.pricing')}</Link></li>
                <li><Link to="/pricing" className={styles.footerLink}>{t('homepage.footer.comparePlans')}</Link></li>
                <li><Link to="/features" className={styles.footerLink}>{t('homepage.footer.fdiOdontogram')}</Link></li>
                <li><Link to="/docs" className={styles.footerLink}>{t('homepage.footer.docs')}</Link></li>
              </ul>
            </div>

            {/* Column 3: Kompaniya */}
            <div className={styles.footerCol}>
              <h4 className={styles.colHeading}>{t('homepage.footer.company')}</h4>
              <ul className={styles.linkList}>
                <li><Link to="/about" className={styles.footerLink}>{t('homepage.footer.aboutUs')}</Link></li>
                <li>
                  <Link to="/advantages" className={styles.footerLink}>
                    Blog
                  </Link>
                </li>
                <li><Link to="/pricing" className={styles.footerLink}>{t('homepage.footer.faqs')}</Link></li>
              </ul>
            </div>

            {/* Column 4: Bog'lanish */}
            <div className={styles.footerCol}>
              <h4 className={styles.colHeading}>{t('homepage.footer.contact')}</h4>

              <ul className={styles.linkList}>
                {CONTACT_LINKS.map((c) => (
                  <li key={c.id}><a href={c.href} target="_blank" rel="noreferrer" className={styles.footerLink}>{c.text}</a></li>
                ))}
                <li><Link to="/contact" className={styles.footerLink}>{t('contact.requestLiveDemo')}</Link></li>
              </ul>
            </div>

          </div>{/* /footerGrid */}

          {/* ── Bottom Bar ── */}
          <div
            className={styles.bottomBar}
            style={{
              opacity: footerVisible ? 1 : 0,
              transition: 'opacity 0.7s ease 0.25s'
            }}
          >
            <p className={styles.copyrightText}>
              © 2025 - 2026 - DentUz. {t('homepage.footer.rights')}
            </p>
            <div className={styles.devCredit}>
              Made by <span className={styles.devCreditHighlight}>Shaxriyor</span>
            </div>
          </div>

        </div>
      </footer>

      {/* ── Scroll To Top ── */}
      <button
        className={`${styles.scrollTopBtn} ${showScrollTop ? styles.scrollTopBtnVisible : ''}`}
        onClick={scrollToTop}
        title={t('common.scrollToTop')}
        type="button"
        aria-label="Scroll to top"
      >
        <Icon name="arrow_upward" size={18} />
      </button>
    </div>
  );
}
