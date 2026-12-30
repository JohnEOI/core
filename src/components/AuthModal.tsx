import React, { useState } from 'react';
import { CheckCircle2, Download, Loader2, Upload, X } from 'lucide-react';
import { CloudSyncState, isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { CoreAppState, UserProfileMeta } from '../types/core';
import { exportStateBackupJson, parseStateBackupJson } from '../lib/storage';
import { exportBackupFileNativeOrWeb } from '../lib/nativeBridge';

interface AuthModalProps {
  open: boolean;
  state: CoreAppState;
  cloudSyncStatus: CloudSyncState;
  onClose: () => void;
  onAuthSuccess: (userId: string, meta: Partial<UserProfileMeta>) => void;
  onRestoreBackup: (restored: CoreAppState) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  state,
  cloudSyncStatus,
  onClose,
  onAuthSuccess,
  onRestoreBackup,
}) => {
  const { profile } = state;
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [name, setName] = useState(profile.name || '');
  const [university, setUniversity] = useState(profile.university || '');
  const [department, setDepartment] = useState(profile.department || '');
  const [email, setEmail] = useState(profile.email || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [backupNote, setBackupNote] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password.trim()) {
      setError('Enter both email and password.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      onAuthSuccess(`local_${Date.now()}`, {
        name: name.trim() || profile.name || 'Student',
        email: email.trim(),
        university: university.trim(),
        department: department.trim(),
      });
      onClose();
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (err) throw err;
        onAuthSuccess(data.user?.id || `pending_${Date.now()}`, {
          name: name.trim(),
          email: email.trim(),
          university: university.trim(),
          department: department.trim(),
        });
      } else {
        const { data, error: err } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (err) throw err;
        onAuthSuccess(data.user.id, { email: email.trim() });
      }
      onClose();
    } catch (err: any) {
      setError(
        err?.message ||
          'Cloud login failed (your Supabase free project may be paused after 7 days idle — Core still works 100% locally and with JSON Backup below).'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleExportBackup = async () => {
    setError('');
    setBackupNote('');
    try {
      const jsonStr = exportStateBackupJson(state);
      const msg = await exportBackupFileNativeOrWeb(jsonStr);
      setBackupNote(msg);
    } catch (err: any) {
      setError(err?.message || 'Could not export backup file.');
    }
  };

  const handleImportBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setBackupNote('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const restored = parseStateBackupJson(String(reader.result || ''));
        onRestoreBackup(restored);
        setBackupNote('Restored your full Core profile, AI Memory, Yearly Goals, and Timetable!');
      } catch (err: any) {
        setError(err?.message || 'Invalid backup file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 15, 15, 0.88)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0.85rem',
        zIndex: 100,
      }}
    >
      <div className="surface-card accent-border" style={{ width: '100%', maxWidth: 480, position: 'relative', maxHeight: '92vh', overflowY: 'auto', marginBottom: 0 }}>
        <button
          type="button"
          className="btn-ghost"
          onClick={onClose}
          aria-label="Close modal"
          style={{ position: 'absolute', top: '1rem', right: '1rem' }}
        >
          <X size={16} />
        </button>

        <span className="kicker">Cloud Sync & Offline Backup</span>
        <h2 style={{ marginBottom: '0.35rem' }}>{mode === 'signup' ? 'Sync Your Core Profile' : 'Log In to Core'}</h2>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.85rem' }}>
          {cloudSyncStatus === 'offline_or_paused'
            ? 'Cloud sync is currently offline or paused — your data is safely stored on this phone. Use JSON Backup below before uninstalling an APK.'
            : isSupabaseConfigured
              ? 'Syncs your profile, AI memory, yearly goals, timetable, and daily streaks to Supabase.'
              : 'Saving cleanly on this device. Use JSON Backup below to transfer across phones or APK reinstalls.'}
        </p>

        {/* 1-Tap Offline JSON Backup / Restore (Prevents APK reinstall data loss!) */}
        <div className="inset-panel" style={{ marginBottom: '1rem', borderColor: 'var(--border-forest)' }}>
          <span className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.35rem' }}>
            ZERO-LOSS APK BACKUP (WORKS 100% OFFLINE)
          </span>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.6rem' }}>
            Export once before uninstalling/updating your APK, then restore in 2 seconds with all goals, timetable, and AI memory intact.
          </p>
          <div className="grid-2">
            <button type="button" className="btn-secondary" onClick={handleExportBackup} style={{ fontSize: '0.8rem' }}>
              <Download size={14} /> Export Backup
            </button>
            <label className="btn-secondary" style={{ cursor: 'pointer', fontSize: '0.8rem' }}>
              <Upload size={14} /> Restore Backup
              <input type="file" accept="application/json,.json" onChange={handleImportBackupFile} style={{ display: 'none' }} />
            </label>
          </div>
          {backupNote && (
            <p className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--accent-lime)', marginTop: '0.5rem' }}>
              <CheckCircle2 size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              {backupNote}
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
          {mode === 'signup' && (
            <>
              <div>
                <label className="field-label" htmlFor="auth-name">First Name / Display Name</label>
                <input id="auth-name" className="input-field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., John" required />
              </div>
              <div className="grid-2">
                <div>
                  <label className="field-label" htmlFor="auth-uni">University</label>
                  <input id="auth-uni" className="input-field" value={university} onChange={(e) => setUniversity(e.target.value)} placeholder="e.g., FUTMinna" />
                </div>
                <div>
                  <label className="field-label" htmlFor="auth-dept">Department</label>
                  <input id="auth-dept" className="input-field" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="e.g., 400L Mechatronics" />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="field-label" htmlFor="auth-email">Email Address</label>
            <input id="auth-email" type="email" className="input-field" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>

          <div>
            <label className="field-label" htmlFor="auth-pass">Password</label>
            <input id="auth-pass" type="password" className="input-field" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
          </div>

          {error && <div className="error-banner">{error}</div>}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? (
              <>
                <Loader2 size={16} /> Authenticating...
              </>
            ) : mode === 'signup' ? (
              'Create & Sync Account'
            ) : (
              'Log In'
            )}
          </button>

          <button type="button" className="btn-ghost" onClick={() => setMode((m) => (m === 'signup' ? 'login' : 'signup'))}>
            {mode === 'signup' ? 'Already registered? Switch to Log In' : 'Need an account? Switch to Sign Up'}
          </button>
        </form>
      </div>
    </div>
  );
};
