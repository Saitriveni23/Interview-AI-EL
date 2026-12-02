import React, { useEffect, useRef, useState } from 'react';
import { User, Lock, Mail, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { saveAuth } from '../services/userStorage.js';

/**
 * Real sign-in / sign-up.
 *
 * Accounts are created and checked on the server. There is intentionally NO offline or
 * "any password works" fallback: if the server cannot be reached the form says so and
 * nothing is signed in.
 */
export default function AuthModal({ isOpen, onClose, onAuthSuccess, initialMode = 'login' }) {
  const [isLogin, setIsLogin] = useState(initialMode !== 'register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const firstField = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    setIsLogin(initialMode !== 'register');
    setError('');
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    const t = setTimeout(() => firstField.current?.focus(), 30);
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(t); };
  }, [isOpen, initialMode, onClose]);

  if (!isOpen) return null;

  const switchMode = () => {
    setIsLogin(!isLogin);
    setError('');
    setPassword('');
    setConfirm('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim();
    if (!isLogin) {
      if (name.trim().length < 2) return setError('Please enter your full name.');
      if (password.length < 8) return setError('Password must be at least 8 characters.');
      if (password !== confirm) return setError('The two passwords do not match.');
    }

    setLoading(true);
    try {
      const endpoint = isLogin ? '/api/resume/auth/login' : '/api/resume/auth/register';
      const body = isLogin ? { email: cleanEmail, password } : { name: name.trim(), email: cleanEmail, password };

      let response;
      try {
        response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
      } catch (_networkError) {
        throw new Error('Could not reach the server, so nobody was signed in. Check that the backend is running and try again.');
      }

      let data = null;
      try {
        data = await response.json();
      } catch (_) {
        throw new Error('The server sent an unexpected reply. Is the backend running?');
      }

      if (!response.ok || !data.success || !data.user || !data.token) {
        throw new Error(data?.error || 'Authentication failed. Please check your details.');
      }

      saveAuth({ user: data.user, token: data.token });
      setPassword('');
      setConfirm('');
      onAuthSuccess({ user: data.user, token: data.token, storage: data.storage, created: !isLogin });
      onClose();
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const inputClass = 'w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-600 focus:ring-2 focus:ring-indigo-500 outline-none';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl space-y-6 relative max-h-[95vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-5 right-5 text-slate-400 hover:text-white font-bold text-lg"
        >
          ✕
        </button>

        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-indigo-600/20 border border-indigo-500/40 rounded-2xl flex items-center justify-center mx-auto text-indigo-400">
            <User className="w-6 h-6" />
          </div>
          <h2 id="auth-title" className="text-2xl font-bold text-white">
            {isLogin ? 'Welcome Back' : 'Create Your Account'}
          </h2>
          <p className="text-xs text-slate-400">
            {isLogin
              ? 'Sign in to open your own sessions, scores and study progress.'
              : 'Your progress is saved to your account and follows you across devices.'}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-red-300 text-xs text-center" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {!isLogin && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-300 mb-1.5">Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  id="auth-name"
                  ref={!isLogin ? firstField : null}
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Alex Morgan"
                  className={inputClass}
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-300 mb-1.5">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                id="auth-email"
                ref={isLogin ? firstField : null}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="candidate@example.com"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-300 mb-1.5">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isLogin ? 'Your password' : 'At least 8 characters'}
                className={`${inputClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {!isLogin && (
            <div>
              <label htmlFor="auth-confirm" className="block text-xs font-semibold text-slate-300 mb-1.5">Confirm Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  id="auth-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Repeat your password"
                  className={inputClass}
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-600/30 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading ? (
              <span>{isLogin ? 'Signing in…' : 'Creating account…'}</span>
            ) : (
              <>
                <span>{isLogin ? 'Sign In' : 'Create Account'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </form>

        <div className="text-center border-t border-slate-800/80 pt-4 space-y-2">
          <button type="button" onClick={switchMode} className="text-xs text-indigo-400 hover:text-indigo-300 transition">
            {isLogin ? "Don't have an account? Create one" : 'Already have an account? Sign in'}
          </button>
          <p className="text-[11px] text-slate-500">
            You can keep using the app as a guest. Guest progress stays in this browser only and is not ranked.
          </p>
        </div>
      </div>
    </div>
  );
}
