import React, { useState } from 'react';
import { Moon, Bell, Trash2, Shield, Info, Sparkles, Check, Trophy } from 'lucide-react';
import * as store from '../services/userStorage.js';

function Toggle({ value, onChange }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      className={`w-11 h-6 rounded-full transition-colors relative flex-shrink-0 ${
        value ? 'bg-indigo-600' : 'bg-slate-700'
      }`}
    >
      <div
        className={`w-4 h-4 bg-white rounded-full absolute top-1 shadow transition-transform duration-200 ${
          value ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export default function Settings({ darkMode = true, onToggleDarkMode, currentUser, onOpenAuth, onLogout }) {
  const [activeTab, setActiveTab] = useState('preferences'); // 'profile' | 'preferences' | 'account'
  // Preferences belong to the signed-in person (or to this browser when signed out) — see userStorage.
  const saved = store.get('settings', {}) || {};
  const [notifications, setNotifications] = useState(saved.notifications ?? false);
  const [autoSave, setAutoSave] = useState(saved.autoSave ?? true);
  const [aiSuggestions, setAiSuggestions] = useState(saved.aiSuggestions ?? true);
  // Opt-out is the safe direction for a public ranking: only people who left this on are listed.
  const [leaderboardVisible, setLeaderboardVisible] = useState(saved.leaderboardVisible ?? true);

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [clearError, setClearError] = useState('');

  const handleSaveChanges = () => {
    store.set('settings', { notifications, autoSave, aiSuggestions, leaderboardVisible });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleClearData = async () => {
    if (!clearConfirm) {
      setClearConfirm(true);
      setTimeout(() => setClearConfirm(false), 4000);
      return;
    }
    setClearError('');
    const remote = await store.clearRemote();
    if (!remote.ok) {
      setClearError('Your saved data could not be erased from the server. Nothing was deleted; please try again.');
      return;
    }
    store.clearLocal();
    window.location.reload();
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-3xl mx-auto p-6 sm:p-8 space-y-6">

        {/* Page Title & Navigation Tabs */}
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Settings</h1>
            <p className="text-slate-400 text-sm mt-1">Manage your Interview AI profile, defaults, and app preferences</p>
          </div>

          <div className="flex space-x-2 border-b border-slate-800 pb-2">
            {[
              { id: 'profile', label: 'Profile' },
              { id: 'preferences', label: 'Preferences' },
              { id: 'account', label: 'Account & Data' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
                  activeTab === tab.id
                    ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                    : 'text-slate-400 hover:text-white bg-slate-900 border border-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* PROFILE TAB */}
        {activeTab === 'profile' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xl font-bold shadow-lg shadow-indigo-500/20">
                  {currentUser?.name ? currentUser.name.slice(0, 2).toUpperCase() : 'U'}
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-bold text-white">{currentUser?.name || 'Not signed in'}</h3>
                  <p className="text-xs text-slate-400">{currentUser ? (currentUser.headline || 'Interview candidate') : 'Sign in to save your progress to an account.'}</p>
                  <p className="text-xs text-indigo-400 mt-1">{currentUser?.email || ''}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-4 py-2 bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 rounded-xl text-xs font-semibold transition"
              >
                {currentUser ? 'Switch Account' : 'Sign In / Create Account'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-800">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">Full Name</label>
                <input
                  type="text"
                  readOnly
                  value={currentUser?.name || ''}
                  placeholder="Sign in to see your name"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white outline-none cursor-default"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">Email Address</label>
                <input
                  type="email"
                  readOnly
                  value={currentUser?.email || ''}
                  placeholder="Sign in to see your email"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white outline-none cursor-default"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500">These details come from your account. Editing the name or email is not available yet.</p>
            {currentUser && onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition"
              >
                Sign out
              </button>
            )}
          </div>
        )}

        {/* PREFERENCES TAB */}
        {activeTab === 'preferences' && (
          <div className="space-y-6">
            {/* Appearance & Interaction */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-1">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">Appearance & Interaction</h3>

              <div className="flex items-center justify-between py-3.5 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-indigo-500/10 border border-indigo-500/20 rounded-lg">
                    <Moon className="w-4 h-4 text-indigo-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">Dark Mode</p>
                    <p className="text-xs text-slate-400">Toggle dark or light theme throughout the application</p>
                  </div>
                </div>
                <Toggle value={darkMode} onChange={onToggleDarkMode || (() => {})} />
              </div>

              <div className="flex items-center justify-between py-3.5 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                    <Bell className="w-4 h-4 text-amber-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">Notifications</p>
                    <p className="text-xs text-slate-400">Session reminders and study progress updates</p>
                  </div>
                </div>
                <Toggle value={notifications} onChange={setNotifications} />
              </div>

              <div className="flex items-center justify-between py-3.5 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">Enable AI Suggestions</p>
                    <p className="text-xs text-slate-400">Automate curriculum gap recommendations and follow-up drills</p>
                  </div>
                </div>
                <Toggle value={aiSuggestions} onChange={setAiSuggestions} />
              </div>

              <div className="flex items-center justify-between py-3.5">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-indigo-500/10 border border-indigo-500/20 rounded-lg">
                    <Shield className="w-4 h-4 text-indigo-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">Auto-Save Sessions</p>
                    <p className="text-xs text-slate-400">Automatically save resume delta analyses and interview history</p>
                  </div>
                </div>
                <Toggle value={autoSave} onChange={setAutoSave} />
              </div>

              <div className="flex items-center justify-between py-3.5 border-t border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                    <Trophy className="w-4 h-4 text-amber-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">Show me on the leaderboard</p>
                    <p className="text-xs text-slate-400">
                      {currentUser
                        ? 'Others see only your first name, last initial, target role and score. Turn off to be removed.'
                        : 'Only signed-in accounts are ever listed.'}
                    </p>
                  </div>
                </div>
                <Toggle value={leaderboardVisible} onChange={setLeaderboardVisible} />
              </div>
            </div>

            {/* Save Changes Button */}
            <div className="flex items-center justify-end gap-3 pt-2">
              {savedSuccess && (
                <span className="text-xs text-emerald-400 flex items-center gap-1 font-semibold">
                  <Check className="w-3.5 h-3.5" />
                  Preferences Saved!
                </span>
              )}
              <button
                type="button"
                onClick={handleSaveChanges}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-indigo-600/20 transition"
              >
                Save Changes
              </button>
            </div>
          </div>
        )}

        {/* ACCOUNT & DATA TAB */}
        {activeTab === 'account' && (
          <div className="space-y-6">
            {/* Data & Privacy */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-1">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">Data & Privacy</h3>

              <div className="py-3.5">
                <button
                  type="button"
                  onClick={handleClearData}
                  className={`flex items-center gap-3 text-left w-full transition ${
                    clearConfirm ? 'text-red-400' : 'text-slate-400 hover:text-red-400'
                  }`}
                >
                  <div className="p-2 bg-red-500/10 border border-red-500/20 rounded-lg">
                    <Trash2 className="w-4 h-4 text-red-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">
                      {clearConfirm ? '⚠ Click again to confirm — this cannot be undone' : 'Clear All Saved Data'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {currentUser
                        ? 'Delete the sessions, reports and settings saved to your account and in this browser'
                        : 'Delete the sessions, reports and settings saved in this browser'}
                    </p>
                  </div>
                </button>
                {clearError && <p className="text-xs text-red-400 mt-2">{clearError}</p>}
              </div>
            </div>

            {/* About */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">About</h3>
              <div className="flex items-start gap-3">
                <div className="p-2 bg-slate-800 rounded-lg mt-0.5">
                  <Info className="w-4 h-4 text-slate-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-white">Interview AI Platform</p>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    AI-driven interview preparation platform with Layer 1 Privacy Protection (demographic bias redaction) and Layer 2 Consistency Governance (hallucination checking).
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
