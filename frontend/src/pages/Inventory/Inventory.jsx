import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { inventoryApi, isLowStock } from '../../api/inventoryApi';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { usePageMeta } from '../../hooks/usePageMeta';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import EmptyState from '../../components/EmptyState/EmptyState';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import Toast from '../../components/Toast/Toast';
import InventoryFormModal from './InventoryFormModal';
import { formatUZS } from '../../utils/formatters';
import styles from './Inventory.module.css';

// Stock can be fractional (0.5 l), so keep up to 2 decimals instead of rounding like money.
const formatNumber = (value) => Number(value || 0).toLocaleString('ru-RU', { maximumFractionDigits: 2 });

export default function Inventory() {
  const { t } = useTranslation();
  usePageMeta(t('nav.inventory'), t('inventory.subtitle'));
  const { hasRole } = useAuth();
  const canWrite = hasRole(['owner', 'administrator']);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [onlyLow, setOnlyLow] = useState(false);
  const [amounts, setAmounts] = useState({});
  const [adjustingId, setAdjustingId] = useState(null);
  const [form, setForm] = useState(null); // null = closed, {} = new item, item = edit
  const [deleting, setDeleting] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  const debouncedSearch = useDebounce(search, 250);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setItems(await inventoryApi.getAll());
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const showError = (err) => setToast({ open: true, type: 'error', title: t('inventory.failed'), message: err.message });

  const lowCount = useMemo(() => items.filter(isLowStock).length, [items]);

  const visible = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (onlyLow && !isLowStock(item)) return false;
      if (!q) return true;
      return [item.name, item.sku, item.supplier].some((v) => v && v.toLowerCase().includes(q));
    });
  }, [items, debouncedSearch, onlyLow]);

  const replaceItem = (updated) => setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));

  const handleSave = async (data) => {
    if (form?.id) {
      replaceItem(await inventoryApi.update(form.id, data));
    } else {
      const created = await inventoryApi.create(data);
      setItems((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
    }
    setForm(null);
    setToast({ open: true, type: 'success', title: t('inventory.saved'), message: data.name });
  };

  const amountOf = (item) => Number(amounts[item.id] ?? 1);

  const handleAdjust = async (item, direction) => {
    const delta = direction * amountOf(item);
    setAdjustingId(item.id);
    try {
      replaceItem(await inventoryApi.adjust(item.id, delta));
    } catch (err) {
      showError(err);
    } finally {
      setAdjustingId(null);
    }
  };

  const handleDelete = async () => {
    setDeletingBusy(true);
    try {
      await inventoryApi.remove(deleting.id);
      setItems((prev) => prev.filter((item) => item.id !== deleting.id));
      setToast({ open: true, type: 'success', title: t('inventory.deleted'), message: deleting.name });
      setDeleting(null);
    } catch (err) {
      showError(err);
    } finally {
      setDeletingBusy(false);
    }
  };

  const renderAdjust = (item) => {
    const amount = amountOf(item);
    const invalid = !(amount > 0);
    const busy = adjustingId === item.id;
    return (
      <div className={styles.adjust}>
        <button
          type="button"
          className={styles.stepBtn}
          onClick={() => handleAdjust(item, -1)}
          disabled={busy || invalid || amount > item.quantity}
          aria-label={t('inventory.removeStock', { name: item.name })}
        >
          <span className="material-symbols-outlined" aria-hidden="true">remove</span>
        </button>
        <input
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          className={styles.amountInput}
          value={amounts[item.id] ?? '1'}
          onChange={(e) => setAmounts((prev) => ({ ...prev, [item.id]: e.target.value }))}
          aria-label={t('inventory.amountFor', { name: item.name })}
        />
        <button
          type="button"
          className={styles.stepBtn}
          onClick={() => handleAdjust(item, 1)}
          disabled={busy || invalid}
          aria-label={t('inventory.addStock', { name: item.name })}
        >
          <span className="material-symbols-outlined" aria-hidden="true">add</span>
        </button>
      </div>
    );
  };

  const hasItems = items.length > 0;
  const filtered = Boolean(debouncedSearch.trim()) || onlyLow;

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>{t('nav.inventory')}</h1>
          <p className={styles.subtitle}>{t('inventory.summary', { total: items.length, low: lowCount })}</p>
        </div>
        {canWrite && (
          <button type="button" className={styles.addBtn} onClick={() => setForm({})}>
            <span className="material-symbols-outlined" aria-hidden="true">add</span>
            {t('inventory.addItem')}
          </button>
        )}
      </div>

      <div className={styles.toolbar}>
        <div className={styles.searchBox}>
          <span className={`material-symbols-outlined ${styles.searchIcon}`} aria-hidden="true">search</span>
          <input
            type="search"
            className={styles.searchInput}
            placeholder={t('inventory.searchPlaceholder')}
            aria-label={t('inventory.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button
          type="button"
          className={`${styles.pill} ${onlyLow ? styles.pillActive : ''}`}
          aria-pressed={onlyLow}
          onClick={() => setOnlyLow((v) => !v)}
        >
          {t('inventory.lowOnly')} ({lowCount})
        </button>
      </div>

      {loading ? (
        <SkeletonLoader type="table" count={6} />
      ) : loadError ? (
        <EmptyState isError description={loadError} onAction={load} />
      ) : !hasItems ? (
        <EmptyState
          icon="inventory_2"
          title={t('inventory.emptyTitle')}
          description={canWrite ? t('inventory.emptyHintWrite') : t('inventory.emptyHint')}
          actionLabel={canWrite ? t('inventory.addItem') : undefined}
          onAction={canWrite ? () => setForm({}) : undefined}
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="search_off"
          title={t('inventory.noMatchTitle')}
          description={filtered ? t('inventory.noMatchHint') : undefined}
          actionLabel={t('inventory.clearFilters')}
          onAction={() => {
            setSearch('');
            setOnlyLow(false);
          }}
        />
      ) : (
        <div className={styles.tableCard}>
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">{t('inventory.fields.name')}</th>
                  <th scope="col">{t('inventory.fields.category')}</th>
                  <th scope="col" className={styles.num}>{t('inventory.fields.quantity')}</th>
                  <th scope="col" className={styles.num}>{t('inventory.fields.minQuantity')}</th>
                  <th scope="col" className={styles.num}>{t('inventory.fields.costPrice')}</th>
                  {canWrite && <th scope="col">{t('inventory.adjust')}</th>}
                  {canWrite && <th scope="col"><span className={styles.srOnly}>{t('common.actions')}</span></th>}
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => {
                  const low = isLowStock(item);
                  return (
                    <tr key={item.id} className={low ? styles.lowRow : undefined}>
                      <td className={styles.nameCell}>
                        <div className={styles.itemName}>{item.name}</div>
                        <div className={styles.itemMeta}>
                          {[item.sku, item.supplier].filter(Boolean).join(' · ')}
                        </div>
                      </td>
                      <td data-label={t('inventory.fields.category')}>{t(`inventory.categories.${item.category}`, { defaultValue: item.category })}</td>
                      <td className={styles.num} data-label={t('inventory.fields.quantity')}>
                        <span className={low ? styles.lowQty : undefined}>
                          {formatNumber(item.quantity)} {t(`inventory.units.${item.unit}`, { defaultValue: item.unit })}
                        </span>
                        {low && <span className={styles.lowBadge}>{t('inventory.lowBadge')}</span>}
                      </td>
                      <td className={styles.num} data-label={t('inventory.fields.minQuantity')}>{formatNumber(item.minQuantity)}</td>
                      <td className={styles.num} data-label={t('inventory.fields.costPrice')}>{formatUZS(item.costPrice)}</td>
                      {canWrite && <td className={styles.adjustCell} data-label={t('inventory.adjust')}>{renderAdjust(item)}</td>}
                      {canWrite && (
                        <td className={styles.actionsCell}>
                          <div className={styles.rowActions}>
                            <button type="button" className={styles.iconBtn} onClick={() => setForm(item)} aria-label={t('inventory.editNamed', { name: item.name })}>
                              <span className="material-symbols-outlined" aria-hidden="true">edit</span>
                            </button>
                            <button type="button" className={`${styles.iconBtn} ${styles.iconDanger}`} onClick={() => setDeleting(item)} aria-label={t('inventory.deleteNamed', { name: item.name })}>
                              <span className="material-symbols-outlined" aria-hidden="true">delete</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {form && (
        <InventoryFormModal item={form.id ? form : null} onSave={handleSave} onClose={() => setForm(null)} />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title={t('inventory.deleteTitle')}
        message={t('inventory.deleteConfirm', { name: deleting?.name })}
        confirmText={t('common.delete')}
        loading={deletingBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />

      <Toast
        open={toast.open}
        type={toast.type}
        title={toast.title}
        message={toast.message}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
