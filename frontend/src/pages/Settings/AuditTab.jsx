import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { auditLogsApi } from '../../api/auditLogsApi';
import { useFormatters } from '../../hooks/useFormatters';
import { useDebounce } from '../../hooks/useDebounce';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import styles from './Settings.module.css';

export default function AuditTab() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatters();
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const query = useDebounce(search, 300);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await auditLogsApi.getAuditLogs({ page, limit: 15, search: query.trim() || undefined });
      setLogs(res.data || []);
      setTotalPages(res.totalPages || 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, query]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className={styles.tabContent}>
      <h2 className={styles.tabTitle}>{t('settings.auditLog')}</h2>
      <div className={styles.filterStrip}>
        <div className={styles.searchBox}>
          <span className={`material-symbols-outlined ${styles.searchIcon}`}>search</span>
          <input
            type="text"
            className={styles.searchInput}
            placeholder={t('settings.searchByUserEmail')}
            aria-label={t('settings.searchByUserEmail')}
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <button type="button" className={styles.btnOutline} onClick={load}>{t('settings.refresh')}</button>
      </div>
      <div className={styles.card} style={{ padding: 0, overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: 24 }}><SkeletonLoader type="table" count={5} /></div>
        ) : error ? (
          <div className={styles.emptyState} role="alert"><p>{error}</p></div>
        ) : logs.length === 0 ? (
          <div className={styles.emptyState}><p>{t('settings.noAuditLogEntries')}</p></div>
        ) : (
          <table className={styles.auditTable}>
            <thead>
              <tr>
                <th>{t('settings.timestamp')}</th>
                <th>{t('settings.user')}</th>
                <th>{t('settings.action')}</th>
                <th>{t('settings.resource')}</th>
                <th>{t('settings.ipAddress')}</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td>{formatDateTime(log.createdAt)}</td>
                  <td>{log.userEmail || t('settings.system')}</td>
                  <td><span className={styles.auditBadge}>{log.action}</span></td>
                  <td>{log.resource} {log.resourceId || ''}</td>
                  <td>{log.ip || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className={styles.paginationContainer}>
          <span>{t('common.pageOfTotal', { page, total: totalPages })}</span>
          <div className={styles.paginationActions}>
            <button type="button" className={styles.pageBtn} disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>{t('settings.previous')}</button>
            <button type="button" className={styles.pageBtn} disabled={page >= totalPages || loading} onClick={() => setPage(page + 1)}>{t('settings.next')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
