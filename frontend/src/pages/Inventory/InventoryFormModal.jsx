import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../../components/Modal/Modal';
import { INVENTORY_CATEGORIES, INVENTORY_UNITS } from '../../api/inventoryApi';
import styles from './Inventory.module.css';

const toForm = (item) => ({
  name: item?.name ?? '',
  category: item?.category ?? 'consumable',
  sku: item?.sku ?? '',
  unit: item?.unit ?? 'dona',
  quantity: String(item?.quantity ?? 0),
  minQuantity: String(item?.minQuantity ?? 5),
  costPrice: String(item?.costPrice ?? 0),
  supplier: item?.supplier ?? '',
  expiryDate: item?.expiryDate ?? '',
  batchNumber: item?.batchNumber ?? ''
});

/** Create (no `item`) or edit (with `item`) an inventory record. `onSave` returns a promise that rejects with a readable message. */
export default function InventoryFormModal({ item, onSave, onClose }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(() => toForm(item));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // An item may carry a unit that is not in the standard list; keep it selectable.
  const units = INVENTORY_UNITS.includes(form.unit) ? INVENTORY_UNITS : [...INVENTORY_UNITS, form.unit];

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: form.name.trim(),
        category: form.category,
        sku: form.sku.trim() || null,
        unit: form.unit,
        // Stock of an existing item only changes through adjust, so concurrent adjustments are never overwritten.
        ...(item ? {} : { quantity: Number(form.quantity) }),
        minQuantity: Number(form.minQuantity),
        costPrice: Math.round(Number(form.costPrice)),
        supplier: form.supplier.trim() || null,
        expiryDate: form.expiryDate || null,
        batchNumber: form.batchNumber.trim() || null
      });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const field = (id, label, input) => (
    <div className={styles.formGroup}>
      <label htmlFor={`inv-${id}`} className={styles.formLabel}>{label}</label>
      {input}
    </div>
  );

  return (
    <Modal title={item ? t('inventory.editItem') : t('inventory.addItem')} onClose={onClose} busy={saving} wide>
      <form onSubmit={handleSubmit} className={styles.form}>
        <div className={styles.formGrid}>
          <div className={styles.formFull}>
            {field('name', `${t('inventory.fields.name')} *`, (
              <input id="inv-name" required maxLength={255} className={styles.input} value={form.name} onChange={set('name')} />
            ))}
          </div>
          {field('category', t('inventory.fields.category'), (
            <select id="inv-category" className={styles.input} value={form.category} onChange={set('category')}>
              {INVENTORY_CATEGORIES.map((c) => <option key={c} value={c}>{t(`inventory.categories.${c}`)}</option>)}
            </select>
          ))}
          {field('sku', t('inventory.fields.sku'), (
            <input id="inv-sku" maxLength={255} className={styles.input} value={form.sku} onChange={set('sku')} />
          ))}
          {!item && field('quantity', t('inventory.fields.quantity'), (
            <input id="inv-quantity" type="number" required min="0" max="99999999.99" step="any" inputMode="decimal" className={styles.input} value={form.quantity} onChange={set('quantity')} />
          ))}
          {field('unit', t('inventory.fields.unit'), (
            <select id="inv-unit" className={styles.input} value={form.unit} onChange={set('unit')}>
              {units.map((u) => <option key={u} value={u}>{t(`inventory.units.${u}`, { defaultValue: u })}</option>)}
            </select>
          ))}
          {field('minQuantity', t('inventory.fields.minQuantity'), (
            <input id="inv-minQuantity" type="number" required min="0" max="99999999.99" step="any" inputMode="decimal" className={styles.input} value={form.minQuantity} onChange={set('minQuantity')} />
          ))}
          {field('costPrice', t('inventory.fields.costPrice'), (
            <input id="inv-costPrice" type="number" required min="0" step="1" inputMode="numeric" className={styles.input} value={form.costPrice} onChange={set('costPrice')} />
          ))}
          {field('supplier', t('inventory.fields.supplier'), (
            <input id="inv-supplier" maxLength={255} className={styles.input} value={form.supplier} onChange={set('supplier')} />
          ))}
          {field('expiryDate', t('inventory.fields.expiryDate'), (
            <input id="inv-expiryDate" type="date" className={styles.input} value={form.expiryDate} onChange={set('expiryDate')} />
          ))}
          {field('batchNumber', t('inventory.fields.batchNumber'), (
            <input id="inv-batchNumber" maxLength={255} className={styles.input} value={form.batchNumber} onChange={set('batchNumber')} />
          ))}
        </div>

        <div aria-live="polite">
          {error && <p className={styles.formError} role="alert">{error}</p>}
        </div>

        <div className={styles.modalActions}>
          <button type="button" className={styles.cancelBtn} onClick={onClose} disabled={saving}>{t('common.cancel')}</button>
          <button type="submit" className={styles.saveBtn} disabled={saving}>
            {saving ? t('common.processing') : t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
