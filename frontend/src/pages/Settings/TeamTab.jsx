import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { teamApi } from '../../api/teamApi';
import { useAuth } from '../../hooks/useAuth';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import { formatPhone, formatPhoneInput, normalizePhone } from '../../utils/formatters';
import styles from './Settings.module.css';

const STAFF_ROLES = ['doctor', 'nurse', 'receptionist', 'administrator', 'accountant'];
const EMPTY_MEMBER = { name: '', title: '', role: 'doctor', email: '', phone: '+998 ' };

export default function TeamTab({ showToast }) {
  const { t } = useTranslation();
  const { user, hasRole } = useAuth();
  const isOwner = hasRole('owner');
  const [team, setTeam] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [newMember, setNewMember] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [issued, setIssued] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setTeam(await teamApi.getTeam());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action, failTitle) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      showToast('error', failTitle, err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAdd = (e) => {
    e.preventDefault();
    run(async () => {
      const phone = normalizePhone(newMember.phone);
      const { member, temporaryPassword } = await teamApi.addMember({
        ...newMember,
        name: newMember.name.trim(),
        email: newMember.email.trim(),
        phone: phone.length > 5 ? phone : ''
      });
      setNewMember(null);
      if (temporaryPassword) setIssued({ member, password: temporaryPassword });
      showToast('success', t('settings.memberAdded'), member.name);
      await load();
    }, t('settings.notSaved'));
  };

  const handleRemove = () => run(async () => {
    const member = removing;
    setRemoving(null);
    await teamApi.removeMember(member.id);
    setTeam((prev) => prev.filter((m) => m.id !== member.id));
    showToast('success', t('settings.removed'), member.name);
  }, t('settings.notRemoved'));

  const handleReset = () => run(async () => {
    const member = resetting;
    setResetting(null);
    const res = await teamApi.resetPassword(member.id);
    setIssued({ member, password: res.temporaryPassword || res.data?.temporaryPassword });
  }, t('settings.failedToResetPassword'));

  const query = search.trim().toLowerCase();
  const visible = team.filter((m) =>
    [m.name, m.title, m.email].some((value) => (value || '').toLowerCase().includes(query))
  );

  return (
    <div className={styles.tabContent}>
      <div className={styles.tabHeader}>
        <h2 className={styles.tabTitle}>{t('settings.staffRoles')}</h2>
        {isOwner && (
          <button type="button" className={styles.btnPrimary} onClick={() => setNewMember(EMPTY_MEMBER)}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>person_add</span>
            {t('settings.addTeamMember')}
          </button>
        )}
      </div>

      <div className={styles.filterStrip}>
        <div className={styles.searchBox}>
          <span className={`material-symbols-outlined ${styles.searchIcon}`}>search</span>
          <input
            type="text"
            className={styles.searchInput}
            placeholder={t('settings.searchStaffByName')}
            aria-label={t('settings.searchStaffByName')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className={styles.chip}>
          <span>{t('settings.totalStaff')}</span>
          <strong>{team.length}</strong>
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
          <div className={styles.emptyState}><p>{t('settings.noStaffMembersFound')}</p></div>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={styles.staffTable}>
              <thead>
                <tr>
                  <th>{t('settings.member')}</th>
                  <th>{t('settings.role')}</th>
                  <th>{t('settings.contact')}</th>
                  <th>{t('settings.status')}</th>
                  <th>{t('settings.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((member) => {
                  const isSelf = member.id === user?.id;
                  return (
                    <tr key={member.id}>
                      <td>
                        <div className={styles.memberCell}>
                          <div className={styles.avatar} style={{ overflow: 'hidden', padding: 0 }}>
                            {member.avatarUrl ? (
                              <img src={member.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : member.initials}
                          </div>
                          <div>
                            <div className={styles.memberName}>{member.name}</div>
                            <div className={styles.memberTitle}>{member.title}</div>
                          </div>
                        </div>
                      </td>
                      <td><span className={styles.roleTag}>{t(`settings.roles.${member.role}`)}</span></td>
                      <td style={{ fontSize: 12, fontFamily: 'var(--font-mono)' }}>
                        <div>{member.email}</div>
                        <div style={{ color: 'var(--color-text-secondary)' }}>{member.phone ? formatPhone(member.phone) : ''}</div>
                      </td>
                      <td>
                        <span className={`${styles.statusBadge} ${member.isActive !== false ? styles.statusOnline : styles.statusOffline}`}>
                          {member.isActive !== false ? t('settings.active') : t('settings.inactive')}
                        </span>
                      </td>
                      <td>
                        {!isSelf && member.role !== 'owner' && (
                          <div className={styles.actionBtns}>
                            <button
                              type="button"
                              className={styles.actionBtn}
                              title={t('settings.issueTemporaryPassword')}
                              aria-label={`${t('settings.issueTemporaryPassword')}: ${member.name}`}
                              onClick={() => setResetting(member)}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>key</span>
                            </button>
                            {isOwner && (
                              <button
                                type="button"
                                className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
                                title={t('settings.removeMember')}
                                aria-label={`${t('settings.removeMember')}: ${member.name}`}
                                onClick={() => setRemoving(member)}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>person_remove</span>
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {newMember && (
        <div className={styles.modalOverlay} onClick={() => setNewMember(null)}>
          <div className={styles.modalBox} role="dialog" aria-modal="true" aria-label={t('settings.addTeamMember')} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>{t('settings.addTeamMember')}</h3>
              <button type="button" className={styles.modalClose} aria-label={t('common.close')} onClick={() => setNewMember(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAdd} className={styles.modalForm}>
              <div className={styles.formGrid2}>
                <div className={styles.formGroup} style={{ gridColumn: '1 / -1' }}>
                  <label className={styles.formLabel} htmlFor="member-name">{t('settings.fullName')}</label>
                  <input id="member-name" required className={styles.input} value={newMember.name}
                    onChange={(e) => setNewMember({ ...newMember, name: e.target.value })} />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel} htmlFor="member-title">{t('settings.specialization')}</label>
                  <input id="member-title" className={styles.input} value={newMember.title}
                    onChange={(e) => setNewMember({ ...newMember, title: e.target.value })} />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel} htmlFor="member-role">{t('settings.role_1')}</label>
                  <select id="member-role" className={styles.input} value={newMember.role}
                    onChange={(e) => setNewMember({ ...newMember, role: e.target.value })}>
                    {STAFF_ROLES.map((role) => <option key={role} value={role}>{t(`settings.roles.${role}`)}</option>)}
                  </select>
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel} htmlFor="member-phone">{t('settings.phone')}</label>
                  <input id="member-phone" type="tel" className={styles.input} value={newMember.phone}
                    onChange={(e) => setNewMember({ ...newMember, phone: formatPhoneInput(e.target.value) })} />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel} htmlFor="member-email">Email *</label>
                  <input id="member-email" type="email" required className={styles.input} value={newMember.email}
                    onChange={(e) => setNewMember({ ...newMember, email: e.target.value })} />
                </div>
              </div>
              <div className={styles.modalFooter}>
                <button type="button" className={styles.btnOutline} onClick={() => setNewMember(null)}>{t('settings.cancel')}</button>
                <button type="submit" className={styles.btnPrimary} disabled={busy}>{t('settings.add')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        title={t('settings.removeTeamMember')}
        message={t('settings.removeMemberConfirm', { name: removing?.name })}
        confirmText={t('settings.remove')}
        cancelText={t('settings.cancel')}
        loading={busy}
        onConfirm={handleRemove}
        onCancel={() => setRemoving(null)}
      />
      <ConfirmDialog
        open={Boolean(resetting)}
        title={t('settings.issueTemporaryPassword')}
        message={t('settings.resetPasswordConfirm', { name: resetting?.name })}
        confirmText={t('settings.generateIssue')}
        cancelText={t('settings.cancel')}
        isDanger={false}
        icon="info"
        loading={busy}
        onConfirm={handleReset}
        onCancel={() => setResetting(null)}
      />

      {issued && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalBox} style={{ maxWidth: 440 }} role="dialog" aria-modal="true" aria-label={t('settings.temporaryPasswordGenerated')}>
            <h3 className={styles.modalTitle}>{t('settings.temporaryPasswordGenerated')}</h3>
            <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
              {t('settings.temporaryPasswordHint', { name: issued.member.name })}
            </p>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <code style={{ fontSize: 16, fontWeight: 700 }}>{issued.password}</code>
              <button
                type="button"
                className={styles.btnOutline}
                onClick={() => navigator.clipboard.writeText(issued.password)
                  .then(() => showToast('success', t('settings.copied'), ''))
                  .catch((err) => showToast('error', t('settings.error'), err.message))}
              >
                {t('settings.copy')}
              </button>
            </div>
            <div className={styles.modalFooter}>
              <button type="button" className={styles.btnPrimary} onClick={() => setIssued(null)}>{t('settings.done')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
