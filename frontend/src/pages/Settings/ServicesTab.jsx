import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { servicesApi, SERVICE_CATEGORIES } from '../../api/servicesApi';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import { formatUZS } from '../../utils/formatters';
import styles from './Settings.module.css';

const EMPTY_SERVICE = { category: 'therapy', name: '', duration: 30, price: '' };

export default function ServicesTab({ showToast }) {
  const { t } = useTranslation();
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [form, setForm] = useState(null); // has an id while an existing service is edited
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setServices(await servicesApi.getAll());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { id, ...fields } = form;
      const payload = { ...fields, name: fields.name.trim(), duration: Number(fields.duration), price: Number(fields.price) };
      const saved = id ? await servicesApi.update(id, payload) : await servicesApi.create(payload);
      setServices((prev) => (id ? prev.map((s) => (s.id === id ? saved : s)) : [...prev, saved]));
      setForm(null);
      showToast('success', t('settings.settingsSaved'), saved.name);
    } catch (err) {
      showToast('error', t('settings.notSaved'), err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    const service = deleting;
    setBusy(true);
    try {
      await servicesApi.delete(service.id);
      setServices((prev) => prev.filter((s) => s.id !== service.id));
      showToast('success', t('settings.deleted'), service.name);
    } catch (err) {
      showToast('error', t('settings.notRemoved'), err.message);
    } finally {
      setDeleting(null);
      setBusy(false);
    }
  };

  const query = search.trim().toLowerCase();
  const visible = services.filter((s) =>
    (category === 'all' || s.category === category) && s.name.toLowerCase().includes(query)
  );

  return (
    <div className={styles.tabContent}>
      <div className={styles.tabHeader}>
        <h2 className={styles.tabTitle}>{t('settings.servicesPricing')}</h2>
        <button type="button" className={styles.btnPrimary} onClick={() => setForm(EMPTY_SERVICE)}>
          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>add</span>
          {t('settings.addService')}
        </button>
      </div>

      <div className={styles.serviceFilterRow}>
        <div className={styles.catTabs}>
          {['all', ...SERVICE_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              className={`${styles.catTab} ${category === cat ? styles.catTabActive : ''}`}
              onClick={() => setCategory(cat)}
            >
              {t(`settings.categories.${cat}`)}
            </button>
          ))}
        </div>
        <div className={styles.searchBox} style={{ maxWidth: 240 }}>
          <span className={`material-symbols-outlined ${styles.searchIcon}`}>search</span>
          <input
            type="text"
            className={styles.searchInput}
            placeholder={t('settings.searchServices')}
            aria-label={t('settings.searchServices')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className={styles.card} style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 24 }}><SkeletonLoader type="table" count={5} /></div>
        ) : error ? (
          <div className={styles.emptyState} role="alert">
            <p>{error}</p>
            <button type="button" className={styles.btnOutline} onClick={load}>{t('common.retry')}</button>
          </div>
        ) : visible.length === 0 ? (
          <div className={styles.emptyState}><p>{t('settings.noServices')}</p></div>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={styles.staffTable}>
              <thead>
                <tr>
                  <th>{t('settings.serviceName')}</th>
                  <th>{t('settings.category')}</th>
                  <th>{t('settings.duration')}</th>
                  <th>{t('settings.price')}</th>
                  <th>{t('settings.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((svc) => (
                  <tr key={svc.id}>
                    <td style={{ fontWeight: 600 }}>{svc.name}</td>
                    <td><span className={styles.catBadge}>{t(`settings.categories.${svc.category}`)}</span></td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>{svc.duration} {t('settings.min')}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700 }}>{formatUZS(svc.price)}</td>
                    <td>
                      <div className={styles.actionBtns}>
                        <button
                          type="button"
                          className={styles.actionBtn}
                          aria-label={`${t('settings.editService')}: ${svc.name}`}
                          onClick={() => setForm({ id: svc.id, category: svc.category, name: svc.name, duration: svc.duration, price: String(svc.price) })}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit</span>
                        </button>
                        <button
                          type="button"
                          className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
                          aria-label={`${t('settings.deleteService')}: ${svc.name}`}
                          onClick={() => setDeleting(svc)}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {form && (
        <div className={styles.modalOverlay} onClick={() => setForm(null)}>
          <div className={styles.modalBox} role="dialog" aria-modal="true" aria-label={t('settings.serviceName_1')} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>{form.id ? t('settings.editService') : t('settings.addService')}</h3>
              <button type="button" className={styles.modalClose} aria-label={t('common.close')} onClick={() => setForm(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSave} className={styles.modalForm}>
              <div className={styles.formGroup}>
                <label className={styles.formLabel} htmlFor="service-name">{t('settings.serviceName_1')}</label>
                <input id="service-name" required className={styles.input} value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className={styles.formGroup}>
                <label className={styles.formLabel} htmlFor="service-category">{t('settings.category_1')}</label>
                <select id="service-category" className={styles.input} value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {SERVICE_CATEGORIES.map((cat) => <option key={cat} value={cat}>{t(`settings.categories.${cat}`)}</option>)}
                </select>
              </div>
              <div className={styles.formGrid2}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel} htmlFor="service-duration">{t('settings.durationMinutes')}</label>
                  <input id="service-duration" type="number" min="1" required className={styles.input} value={form.duration}
                    onChange={(e) => setForm({ ...form, duration: e.target.value })} />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel} htmlFor="service-price">{t('settings.priceUzs')}</label>
                  <input id="service-price" type="number" min="0" required className={styles.input} value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })} />
                </div>
              </div>
              <div className={styles.modalFooter}>
                <button type="button" className={styles.btnOutline} onClick={() => setForm(null)}>{t('settings.cancel')}</button>
                <button type="submit" className={styles.btnPrimary} disabled={busy}>{t('settings.save')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title={t('settings.deleteService')}
        message={t('settings.deleteServiceConfirm', { name: deleting?.name })}
        confirmText={t('common.delete')}
        cancelText={t('settings.cancel')}
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
