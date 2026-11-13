import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Lock, Mail } from 'lucide-react';

interface AdminPasswordRecoveryPageProps {
  mode: 'request' | 'reset';
}

export function AdminPasswordRecoveryPage({ mode }: AdminPasswordRecoveryPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const recoveryToken = new URLSearchParams(window.location.hash.slice(1)).get('access_token');
  const recoveryError = new URLSearchParams(window.location.search).get('error_code');

  const submitRecoveryRequest = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/auth/password-recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        throw new Error(result.error || 'Could not send the password reset email.');
      }
      setSuccess(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not send the password reset email.');
    } finally {
      setLoading(false);
    }
  };

  const submitNewPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!recoveryToken) {
      setError('This reset link is invalid or expired. Request a new reset email.');
      return;
    }
    if (password.length < 12) {
      setError('Choose a password with at least 12 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken: recoveryToken, password }),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        throw new Error(result.error || 'Could not reset the password.');
      }
      window.history.replaceState({}, '', '/admin/reset-password');
      setSuccess(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not reset the password.');
    } finally {
      setLoading(false);
    }
  };

  const title = mode === 'request' ? 'Reset your admin password' : 'Choose a new password';

  return (
    <main className="min-h-screen bg-[#FFF8EE] flex flex-col justify-center items-center px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-[#B58A42]/40 bg-[#FFF8EE] p-8 text-[#352D2F] shadow-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#F6DCE3] text-[#682D42]">
            {mode === 'request' ? <Mail className="h-7 w-7" /> : <Lock className="h-7 w-7" />}
          </div>
          <h1 className="font-serif text-2xl font-bold text-[#682D42]">Krishna Tracer</h1>
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-widest text-[#B58A42]">Store admin</span>
          <p className="mt-4 text-sm font-semibold">{title}</p>
        </div>

        {error && (
          <div role="alert" className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success ? (
          <div role="status" className="space-y-4 text-center">
            <div className="flex items-center justify-center gap-2 text-sm text-emerald-800">
              <CheckCircle2 className="h-5 w-5" />
              <span>
                {mode === 'request'
                  ? 'If that email belongs to an authorized admin, a reset link will be sent.'
                  : 'Your password has been updated. Sign in with your new password.'}
              </span>
            </div>
            <a href="/admin" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#682D42] px-5 text-sm font-semibold text-[#FFF8EE] hover:bg-[#4F1E30]">
              Return to admin sign in
            </a>
          </div>
        ) : mode === 'request' ? (
          <form onSubmit={submitRecoveryRequest} className="space-y-4">
            <label className="block text-xs font-semibold text-[#682D42]">
              Administrator email
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
                className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3.5 py-3 text-sm font-normal text-[#352D2F] focus:outline-none focus:ring-2 focus:ring-[#682D42]"
                placeholder="Administrator email"
              />
            </label>
            <button type="submit" disabled={loading} className="min-h-11 w-full rounded-lg bg-[#682D42] px-4 text-sm font-semibold text-[#FFF8EE] hover:bg-[#4F1E30] disabled:opacity-50">
              {loading ? 'Sending...' : 'Send reset link'}
            </button>
          </form>
        ) : recoveryToken ? (
          <form onSubmit={submitNewPassword} className="space-y-4">
            <label className="block text-xs font-semibold text-[#682D42]">
              New password
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                minLength={12}
                required
                className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3.5 py-3 text-sm font-normal text-[#352D2F] focus:outline-none focus:ring-2 focus:ring-[#682D42]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#682D42]">
              Confirm new password
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                minLength={12}
                required
                className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3.5 py-3 text-sm font-normal text-[#352D2F] focus:outline-none focus:ring-2 focus:ring-[#682D42]"
              />
            </label>
            <button type="submit" disabled={loading} className="min-h-11 w-full rounded-lg bg-[#682D42] px-4 text-sm font-semibold text-[#FFF8EE] hover:bg-[#4F1E30] disabled:opacity-50">
              {loading ? 'Updating...' : 'Update password'}
            </button>
          </form>
        ) : (
          <div className="space-y-4 text-center">
            <p className="text-sm text-[#352D2F]/75">
              {recoveryError
                ? 'This reset link has expired or could not be verified. Request a fresh email and use its link once.'
                : 'This reset link is missing or expired. Request a new one to continue.'}
            </p>
            <a href="/admin/forgot-password" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#682D42] px-5 text-sm font-semibold text-[#FFF8EE] hover:bg-[#4F1E30]">
              Request a new reset link
            </a>
          </div>
        )}

        <a href="/admin" className="mt-6 inline-flex min-h-10 items-center gap-2 text-xs font-medium text-[#B58A42] hover:text-[#682D42]">
          <ArrowLeft className="h-4 w-4" />
          Back to admin sign in
        </a>
      </section>
    </main>
  );
}
