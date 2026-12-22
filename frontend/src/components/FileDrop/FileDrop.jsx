import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './FileDrop.module.css';

const MB = 1024 * 1024;

const formatSize = (bytes) => (bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const fileIcon = (file) => {
  if (/^image\//.test(file.type)) return 'image';
  if (/\.pdf$/i.test(file.name)) return 'picture_as_pdf';
  if (/\.xlsx$/i.test(file.name)) return 'table_view';
  return 'description';
};

/** The browser applies `accept` only to the picker, so dropped files are checked here too. */
function matchesAccept(file, accept) {
  if (!accept) return true;
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  return accept.split(',').map((rule) => rule.trim().toLowerCase()).some((rule) => {
    if (rule.startsWith('.')) return name.endsWith(rule);
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

/** Drag-and-drop or click-to-pick file field that shows the chosen file. */
export default function FileDrop({ id, file, onChange, accept, maxSize, hint, labelledBy, disabled = false }) {
  const { t } = useTranslation();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const removeRef = useRef(null);
  // The input and the remove button swap places, so focus is moved to whichever is shown.
  const focusNext = useRef(null);

  useEffect(() => {
    const target = focusNext.current === 'remove' ? removeRef.current : focusNext.current === 'input' ? inputRef.current : null;
    focusNext.current = null;
    target?.focus();
  }, [file]);

  const pick = (picked) => {
    if (!picked) return;
    if (!matchesAccept(picked, accept)) {
      setError(t('common.fileDrop.wrongType'));
      return;
    }
    if (maxSize && picked.size > maxSize) {
      setError(t('common.fileDrop.tooLarge', { size: Math.round(maxSize / MB) }));
      return;
    }
    setError('');
    focusNext.current = 'remove';
    onChange(picked);
  };

  const handleRemove = () => {
    focusNext.current = 'input';
    onChange(null);
  };

  const handleInput = (e) => {
    pick(e.target.files?.[0]);
    // Clearing the value lets the same file be picked again after removing it.
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (!disabled) pick(e.dataTransfer.files?.[0]);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!disabled) setDragging(true);
  };

  const errorId = `${id}-error`;

  return (
    <div className={styles.wrapper} onDragOver={handleDragOver} onDragLeave={() => setDragging(false)} onDrop={handleDrop}>
      {file ? (
        <div className={styles.chosen}>
          <span className={`material-symbols-outlined ${styles.fileIcon}`} aria-hidden="true">{fileIcon(file)}</span>
          <div className={styles.fileText}>
            <span className={styles.fileName} title={file.name}>{file.name}</span>
            <span className={styles.fileSize}>{formatSize(file.size)}</span>
          </div>
          <button
            type="button"
            className={styles.removeBtn}
            ref={removeRef}
            onClick={handleRemove}
            disabled={disabled}
            aria-label={t('common.fileDrop.remove', { name: file.name })}
          >
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
        </div>
      ) : (
        <label
          htmlFor={id}
          className={`${styles.zone} ${dragging ? styles.zoneActive : ''} ${disabled ? styles.zoneDisabled : ''}`}
        >
          <span className={`material-symbols-outlined ${styles.zoneIcon}`} aria-hidden="true">upload_file</span>
          <span className={styles.prompt}>
            {t('common.fileDrop.prompt')} <span className={styles.browse}>{t('common.fileDrop.browse')}</span>
          </span>
          {hint && <span className={styles.hint}>{hint}</span>}
          <input
            id={id}
            ref={inputRef}
            type="file"
            className={styles.input}
            accept={accept}
            onChange={handleInput}
            disabled={disabled}
            aria-labelledby={labelledBy}
            aria-describedby={error ? errorId : undefined}
          />
        </label>
      )}
      {error && <p id={errorId} className={styles.error} role="alert">{error}</p>}
    </div>
  );
}
