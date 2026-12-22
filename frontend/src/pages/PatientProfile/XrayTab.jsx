import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { medicalRecordsApi } from '../../api/medicalRecordsApi';
import { downloadBlob } from '../../utils/downloadHelper';
import EmptyState from '../../components/EmptyState/EmptyState';
import FileDrop from '../../components/FileDrop/FileDrop';
import styles from './PatientProfile.module.css';

const MAX_SIZE = 10 * 1024 * 1024;
const ACCEPT = '.jpg,.jpeg,.png,.webp,.pdf,.dcm';
const isImage = (file) => /^image\//.test(file.type || '');

/** Files need the session token, so they are fetched and shown through an object URL. */
function useFileUrl(file) {
  const [state, setState] = useState({ url: '', error: '' });
  useEffect(() => {
    if (!isImage(file)) return undefined;
    let url = '';
    let active = true;
    setState({ url: '', error: '' });
    medicalRecordsApi.getFile(file.recordId, file.id)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setState({ url, error: '' });
      })
      .catch((err) => { if (active) setState({ url: '', error: err.message }); });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file.recordId, file.id]);
  return state;
}

function FileCard({ file, onOpen }) {
  const { url, error } = useFileUrl(file);
  return (
    <button type="button" className={styles.xrayCard} style={{ textAlign: 'left' }} onClick={() => onOpen(file)}>
      <div className={styles.xrayThumb}>
        {url ? (
          <img src={url} alt={file.title} className={styles.xrayImgMock} />
        ) : (
          <span className="material-symbols-outlined" style={{ fontSize: '32px', color: 'var(--color-text-muted)' }} title={error}>
            {error ? 'broken_image' : isImage(file) ? 'hourglass_empty' : 'draft'}
          </span>
        )}
      </div>
      <div className={styles.xrayInfo}>
        <span className={styles.xrayTitle}>{file.title}</span>
        <div className={styles.xrayMeta}>
          <span>{file.doctor}</span>
          <span>{file.date}</span>
        </div>
      </div>
    </button>
  );
}

function Viewer({ file, onClose }) {
  const { t } = useTranslation();
  const { url, error } = useFileUrl(file);
  const [zoom, setZoom] = useState(1);
  const [invert, setInvert] = useState(false);
  return (
    <div className={styles.lightboxOverlay} onClick={onClose}>
      <div className={styles.lightboxCard} role="dialog" aria-modal="true" aria-label={file.title} onClick={(e) => e.stopPropagation()}>
        <div className={styles.lightboxHeader}>
          <div>
            <strong>{file.title}</strong>
            <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
              {[file.date, file.doctor].filter(Boolean).join(' • ')}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label={t('common.close')}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div
          className={styles.lightboxCanvas}
          style={{ background: '#070B12', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'auto', minHeight: '300px', color: '#fff' }}
        >
          {url ? (
            <img
              src={url}
              alt={file.title}
              style={{ maxHeight: '60vh', maxWidth: '92%', transform: `scale(${zoom})`, filter: invert ? 'invert(1)' : 'none' }}
            />
          ) : (
            <span>{error || t('common.loading')}</span>
          )}
        </div>
        <div className={styles.lightboxToolbar} style={{ gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className={styles.btnSecondary} onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
            {t('patientProfile.xrayTab.zoomOut')}
          </button>
          <button type="button" className={styles.btnSecondary} onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
            {t('patientProfile.xrayTab.zoomIn')} ({Math.round(zoom * 100)}%)
          </button>
          <button type="button" className={styles.btnSecondary} onClick={() => setInvert((v) => !v)}>
            {invert ? t('patientProfile.xrayTab.normalMode') : t('patientProfile.xrayTab.invertMode')}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function XrayTab({ files, canUpload, onUpload }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(null);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const autoTitle = useRef('');

  const handleOpen = async (item) => {
    if (isImage(item)) {
      setSelected(item);
      return;
    }
    setError('');
    try {
      downloadBlob(await medicalRecordsApi.getFile(item.recordId, item.id), item.name);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleFile = (picked) => {
    setFile(picked);
    setError('');
    // Suggest the file name as the title, but never overwrite a title the user typed.
    if (title.trim() && title !== autoTitle.current) return;
    autoTitle.current = picked ? picked.name.replace(/\.[^.]+$/, '') : '';
    setTitle(autoTitle.current);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      await onUpload(title.trim(), file);
      setTitle('');
      setFile(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.tabContentContainer}>
      <div className={styles.xrayHeader}>
        <h3 className={styles.cardTitle}>{t('patientProfile.xrayTab.title')}</h3>
        <p className={styles.cardSub}>{t('patientProfile.xrayTab.sub')}</p>
      </div>

      {canUpload && (
        <form onSubmit={handleSubmit} className={styles.uploadPanel}>
          <FileDrop
            id="xray-file"
            file={file}
            onChange={handleFile}
            accept={ACCEPT}
            maxSize={MAX_SIZE}
            hint={t('patientProfile.xrayTab.fileHint')}
            disabled={busy}
          />
          <div className={styles.uploadRow}>
            <input
              type="text"
              className={styles.selectInput}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('patientProfile.xrayTab.fileTitle')}
              aria-label={t('patientProfile.xrayTab.fileTitle')}
              required
            />
            <button type="submit" className={styles.btnPrimary} disabled={busy || !file}>
              <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: '18px' }}>upload</span>
              {busy ? t('common.loading') : t('patientProfile.xrayTab.uploadBtn')}
            </button>
          </div>
        </form>
      )}

      {error && <p role="alert" style={{ color: 'var(--color-danger-text)', fontSize: '13px' }}>{error}</p>}

      {files.length === 0 ? (
        <EmptyState
          icon="photo_library"
          title={t('patientProfile.xrayTab.empty')}
          description={t('patientProfile.xrayTab.emptyHint')}
        />
      ) : (
        <div className={styles.xrayGrid}>
          {files.map((item) => <FileCard key={item.id} file={item} onOpen={handleOpen} />)}
        </div>
      )}

      {selected && <Viewer file={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
