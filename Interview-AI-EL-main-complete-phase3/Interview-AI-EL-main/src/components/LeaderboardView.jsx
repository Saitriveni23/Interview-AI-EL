import React, { useCallback, useEffect, useState } from 'react';
import { Trophy, Flame, Users, Search, RefreshCw, Lock, PlayCircle } from 'lucide-react';
import { authHeaders } from '../services/userStorage.js';
import { computeProgress } from '../services/progressService.js';

/**
 * Real leaderboard.
 *
 * Rows come from the server and are built from each opted-in account's own completed
 * interviews. A guest is never ranked, nobody is ranked before finishing an interview, and
 * there is no sample data: if nobody qualifies yet the page says so.
 */
export default function LeaderboardView({
  currentUser,
  sessions = [],
  settings = {},
  onChangeSettings,
  onOpenAuth,
  onStartInterview
}) {
  const [state, setState] = useState({ status: 'idle', entries: [], you: null, total: 0, error: '', storage: null });
  const [query, setQuery] = useState('');
  const signedIn = Boolean(currentUser);
  const progress = computeProgress(sessions);
  const visible = settings.leaderboardVisible !== false;

  const load = useCallback(async () => {
    if (!signedIn) return;
    setState((s) => ({ ...s, status: 'loading', error: '' }));
    try {
      const res = await fetch('/api/resume/leaderboard', { headers: authHeaders() });
      const body = await res.json().catch(() => ({}));
      if (res.status === 401) throw new Error('Your session expired. Please sign in again.');
      if (!res.ok || !body.success) throw new Error(body.error || `The leaderboard could not be loaded (${res.status}).`);
      setState({ status: 'ready', entries: body.entries || [], you: body.you || null, total: body.total || 0, error: '', storage: body.storage || null });
    } catch (err) {
      setState((s) => ({ ...s, status: 'error', error: err.message || 'The leaderboard could not be loaded.' }));
    }
  }, [signedIn]);

  // Reload when you sign in, and again after your own sessions change (your row is rebuilt server-side).
  useEffect(() => {
    if (!signedIn) return undefined;
    const t = setTimeout(load, sessions.length ? 1500 : 0); // allow the debounced upload to reach the server
    return () => clearTimeout(t);
  }, [signedIn, load, sessions.length, visible]);

  const needle = query.trim().toLowerCase();
  const rows = state.entries.filter((u) =>
    !needle || `${u.name} ${u.role} ${u.company}`.toLowerCase().includes(needle)
  );

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-5xl mx-auto p-4 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 bg-amber-500/20 border border-amber-500/30 rounded-xl text-amber-400">
                <Trophy className="w-5 h-5" />
              </span>
              <h1 className="text-2xl font-bold text-white tracking-tight">Readiness Leaderboard</h1>
            </div>
            <p className="text-slate-400 text-sm mt-2 max-w-2xl">
              Ranked by each person's recency-weighted score across their last completed interviews. Only signed-in members
              who opted in and have finished at least one interview appear, shown as first name and last initial.
            </p>
          </div>
          {signedIn && (
            <button type="button" onClick={load} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold transition self-start">
              <RefreshCw className={`w-3.5 h-3.5 ${state.status === 'loading' ? 'animate-spin' : ''}`} /> Refresh
            </button>
          )}
        </div>

        {!signedIn && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center space-y-3">
            <div className="w-12 h-12 bg-slate-800 rounded-2xl flex items-center justify-center mx-auto"><Lock className="w-6 h-6 text-slate-500" /></div>
            <h2 className="text-lg font-bold text-white">Sign in to see the leaderboard</h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Rankings are built from real accounts. Create an account, finish an interview, and you will appear here (you can opt out any time in Settings).
            </p>
            <button type="button" onClick={() => onOpenAuth && onOpenAuth('register')} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-xl transition">
              Create an account
            </button>
          </div>
        )}

        {signedIn && (
          <>
            {/* Your standing */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Your readiness</p>
                <p className="text-2xl font-bold text-white mt-1">{progress ? `${progress.readinessScore}%` : '—'}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Interviews done</p>
                <p className="text-2xl font-bold text-white mt-1">{progress ? progress.sessionsCompleted : 0}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold flex items-center gap-1"><Flame className="w-3 h-3 text-orange-400" />Streak</p>
                <p className="text-2xl font-bold text-white mt-1">{progress ? `${progress.streak}d` : '0d'}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Your rank</p>
                <p className="text-2xl font-bold text-white mt-1">{state.you ? `#${state.you.rank}` : '—'}</p>
              </div>
              <div className="col-span-2 md:col-span-4 text-xs text-slate-400 border-t border-slate-800 pt-3">
                {!progress && 'Finish an interview and generate its evaluation to be ranked.'}
                {progress && !visible && 'You have hidden yourself from the leaderboard, so others cannot see your score.'}
                {progress && visible && !state.you && state.status === 'ready' && 'Your row will appear once your latest results finish syncing — press Refresh in a moment.'}
                {progress && visible && state.you && 'You are listed on the leaderboard.'}
                {onChangeSettings && (
                  <button
                    type="button"
                    onClick={() => onChangeSettings({ leaderboardVisible: !visible })}
                    className="ml-3 text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
                  >
                    {visible ? 'Hide me from the leaderboard' : 'Show me on the leaderboard'}
                  </button>
                )}
              </div>
            </div>

            {state.error && (
              <div role="alert" className="bg-red-950/40 border border-red-500/40 text-red-300 text-sm rounded-xl p-4">{state.error}</div>
            )}

            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, role or company…"
                aria-label="Search the leaderboard"
                className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-600 focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            {state.status === 'loading' && state.entries.length === 0 && (
              <div className="text-center text-slate-500 text-sm py-10">Loading the leaderboard…</div>
            )}

            {state.status === 'ready' && state.entries.length === 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center space-y-3">
                <div className="w-12 h-12 bg-slate-800 rounded-2xl flex items-center justify-center mx-auto"><Users className="w-6 h-6 text-slate-500" /></div>
                <h2 className="text-lg font-bold text-white">Nobody is ranked yet</h2>
                <p className="text-sm text-slate-400 max-w-md mx-auto">
                  The leaderboard fills up as members complete interviews. Be the first.
                </p>
                {onStartInterview && (
                  <button type="button" onClick={onStartInterview} className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-xl transition">
                    <PlayCircle className="w-4 h-4" /> Start an interview
                  </button>
                )}
              </div>
            )}

            {rows.length > 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-sm min-w-[560px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-left">
                      {['#', 'Candidate', 'Target role', 'Readiness', 'Interviews', 'Streak'].map((h) => (
                        <th key={h} className="px-5 py-3.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((u) => (
                      <tr key={u.rank} className={`border-b border-slate-800/80 ${u.isCurrentUser ? 'bg-indigo-500/10' : ''}`}>
                        <td className="px-5 py-3.5 font-mono text-slate-400">{u.rank}</td>
                        <td className="px-5 py-3.5 text-white font-medium">{u.name}{u.isCurrentUser && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300">you</span>}</td>
                        <td className="px-5 py-3.5 text-slate-300">{u.role}{u.company && u.company !== 'Not specified' ? <span className="text-slate-500"> · {u.company}</span> : null}</td>
                        <td className="px-5 py-3.5 font-mono font-bold text-indigo-400">
                          {u.score}%
                          {(u.basis === 'estimate' || u.basis === 'mixed') && (
                            <span data-testid="estimate-badge" title={u.basis === 'estimate' ? 'Scored by the offline estimate (answer length and keywords), not by AI' : 'Some of these interviews were scored by the offline estimate, not by AI'} className="ml-1.5 text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">{u.basis === 'estimate' ? 'est.' : 'part est.'}</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-slate-300">{u.sessions}</td>
                        <td className="px-5 py-3.5 text-slate-300">{u.streak}d</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {rows.some((u) => u.basis === 'estimate' || u.basis === 'mixed') && (
              <p data-testid="estimate-note" className="text-[11px] text-amber-300/90">
                <strong>est.</strong> marks scores from interviews that were graded by the offline estimate (answer length and a few keywords) because the AI service was unavailable. They are rough and not comparable with AI-graded scores.
              </p>
            )}

            {state.storage?.demo && (
              <p className="text-[11px] text-slate-600">Accounts on this server are stored in demo mode ({state.storage.mode}); rankings reflect only accounts on this server.</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
