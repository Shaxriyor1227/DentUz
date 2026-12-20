import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import OrbitEcosystem from '../../components/OrbitEcosystem/OrbitEcosystem';
import Icon from '../../components/Icon/Icon';
import styles from './Advantages.module.css';

export default function Advantages() {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language === 'en';

  const ADVANTAGES_LIST = [
    {
      icon: 'lock',
      title: t('advantages.256BitBankingGrade'),
      desc: t('advantages.endToEndEncrypted'),
      tag: 'Security',
    },
    {
      icon: 'devices',
      title: t('advantages.universalCrossDeviceAccess'),
      desc: t('advantages.seamlessResponsivenessAcrossIpad'),
      tag: 'Multi-Device',
    },
    {
      icon: 'support_agent',
      title: t('advantages.247DedicatedSupport'),
      desc: t('advantages.ourClinicalOnboardingSpecialists'),
      tag: 'Support',
    },
  ];

  return (
    <main className={styles.advantagesPage} id="main-content">
      {/* ── Page Hero Header ── */}
      <section className={styles.heroSection}>
        <div className={styles.pageBadge}>
          <span>🛡️</span>
          <span>{t('advantages.clinicalAdvantagesTrust')}</span>
        </div>
        <h1 className={styles.pageTitle}>
          {t('advantages.engineeredForReliabilitySpeed')}
        </h1>
        <p className={styles.pageSubtitle}>
          {t('advantages.discoverWhyOver120')}
        </p>
      </section>

      {/* ── 2-Column GateDent Style Orbit Ecosystem Visual ── */}
      <section className={styles.orbitWrapper}>
        <OrbitEcosystem />
      </section>

      {/* ── Trust & Security Pillars ── */}
      <section className={styles.pillarsSection}>
        <div className={styles.pillarsHeader}>
          <span className={styles.pageBadge}>{t('advantages.trustCompliance')}</span>
          <h2 className={styles.pillarsTitle}>
            {t('advantages.builtForSeriousDental')}
          </h2>
        </div>

        <div className={styles.pillarsGrid}>
          {ADVANTAGES_LIST.map((item, idx) => (
            <div key={idx} className={styles.pillarCard}>
              <div className={styles.pillarCardTop}>
                <div className={styles.pillarIconBox}>
                  <Icon name={item.icon} size={24} />
                </div>
                <span className={styles.pillarTag}>{item.tag}</span>
              </div>
              <h3 className={styles.pillarTitle}>{item.title}</h3>
              <p className={styles.pillarDesc}>{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Bottom CTA ── */}
      <section className={styles.bottomCtaSection}>
        <div className={styles.bottomCtaCard}>
          <h2 className={styles.bottomCtaTitle}>
            {t('advantages.readyToElevateYour')}
          </h2>
          <p className={styles.bottomCtaSub}>
            {t('advantages.startYour14Day')}
          </p>
          <Link to="/contact" className={styles.ctaBannerBtn}>
            {t('homepage.hero.startFree')} →
          </Link>
        </div>
      </section>
    </main>
  );
}
