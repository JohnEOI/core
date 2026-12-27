import React, { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { UserProfileMeta } from '../types/core';

interface AuthModalProps {
  open: boolean;
  profile: UserProfileMeta;
  onClose: () => void;
  onAuthSuccess: (userId: string, meta: Partial<UserProfileMeta>) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, profile, onClose, onAuthSuccess }) => {
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [name, setName] = useState(profile.name || '');
  const [university, setUniversity] = useState(profile.university || '');
  const [department, setDepartment] = useState(profile.department || '');
  const [email, setEmail] = useState(profile.email || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password.trim()) {
      setError('Enter both email and password.');
      return;
    }

    // Local profile save if Supabase is not configured yet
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
      setError(err?.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 15, 15, 0.85)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        zIndex: 100,
      }}
    >
      <div className="surface-card accent-border" style={{ width: '100%', maxWidth: 460, position: 'relative' }}>
        <button
          type="button"
          className="btn-ghost"
          onClick={onClose}
          aria-label="Close modal"
          style={{ position: 'absolute', top: '1rem', right: '1rem' }}
        >
          <X size={16} />
        </button>

        <span className="kicker">Cross-Device Cloud Sync</span>
        <h2 style={{ marginBottom: '0.4rem' }}>{mode === 'signup' ? 'Save Your Core Profile' : 'Log In to Core'}</h2>
        <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
          {isSupabaseConfigured
            ? 'Syncs your 4 yearly goal pillars, timetable, and diagnostic across your phone and laptop.'
            : 'Supabase env vars not set yet—this will save your profile cleanly on this device until you connect Supabase.'}
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {mode === 'signup' && (
            <>
              <div>
                <label className="field-label" htmlFor="auth-name">
                  First Name / Display Name
                </label>
                <input id="auth-name" className="input-field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., John" required />
              </div>
              <div className="grid-2">
                <div>
                  <label className="field-label" htmlFor="auth-uni">
                    University
                  </label>
                  <input id="auth-uni" className="input-field" value={university} onChange={(e) => setUniversity(e.target.value)} placeholder="e.g., FUTMinna" />
                </div>
                <div>
                  <label className="field-label" htmlFor="auth-dept">
                    Department
                  </label>
                  <input id="auth-dept" className="input-field" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="e.g., Mechatronics" />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="field-label" htmlFor="auth-email">
              Email Address
            </label>
            <input id="auth-email" type="email" className="input-field" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>

          <div>
            <label className="field-label" htmlFor="auth-pass">
              Password
            </label>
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

          <button
            type="button"
            className="btn-ghost"
            onClick={() => setMode((m) => (m === 'signup' ? 'login' : 'signup'))}
          >
            {mode === 'signup' ? 'Already registered? Switch to Log In' : 'Need an account? Switch to Sign Up'}
          </button>
        </form>
      </div>
    </div>
  );
};
