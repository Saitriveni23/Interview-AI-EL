import React, { useState, useMemo } from 'react';
import {
  X, Search, Download, ChevronDown, ChevronUp,
  Filter, Star, CheckCircle, AlertTriangle, Info
} from 'lucide-react';

// ── Score Badge ───────────────────────────────────────────────
function ScoreBadge({ score }) {
  if (score == null) return <span className="text-xs text-slate-400">Not evaluated</span>;
  const cls =
    score >= 85 ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' :
    score >= 70 ? 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30' :
    score >= 55 ? 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30' :
                  'bg-red-500/20 text-red-400 border-red-500/30';
  return (
    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${cls}`}>
      {score}%
    </span>
  );
}

// ── Mini Bar Chart ─────────────────────────────────────────────
function ScoreTimeline({ scores }) {
  const max = 100;
  return (
    <div className="flex items-end gap-1 h-12">
      {scores.map((s, i) => {
        if (s == null) return <span key={i} className="text-xs text-slate-500">Q{i+1}: —</span>;
        const h = Math.round((s / max) * 44);
        const color = s >= 85 ? '#10b981' : s >= 70 ? '#6366f1' : s >= 55 ? '#eab308' : '#ef4444';
        return (
          <div key={i} className="flex flex-col items-center gap-0.5 flex-1" title={`Q${i + 1}: ${s}%`}>
            <div
              className="w-full rounded-t-sm transition-all"
              style={{ height: `${h}px`, backgroundColor: color, minHeight: '4px' }}
            />
            <span className="text-[8px] text-slate-600">Q{i + 1}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── Rubric Bar ────────────────────────────────────────────────
function RubricBar({ label, value }) {
  const color = value >= 85 ? 'bg-emerald-500' : value >= 70 ? 'bg-indigo-500' : value >= 55 ? 'bg-yellow-500' : 'bg-red-500';
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="text-slate-300 font-mono">{value}%</span>
      </div>
      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────
export default function SessionReplay({ session, onClose }) {
  const data = session && Array.isArray(session.questions) ? session : {questions: []};

  const [expanded, setExpanded] = useState(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [scoreFilter, setScoreFilter] = useState('All');

  const categories = ['All', 'Technical', 'Behavioral', 'HR'];
  const scoreRanges = ['All', '90+', '70-89', '50-69', '<50'];

  const items = data.questions.map((q, i) => ({
    q,
    a: data.answers?.[i] || 'Not answered',
    score: Number.isFinite(data.scores?.[i]) ? data.scores[i] : null,
    category: data.categories?.[i] || 'Unspecified',
    rubric: Array.isArray(data.rubrics?.[i]) ? data.rubrics[i] : [],
  }));

  const filtered = useMemo(() => items.filter(item => {
    const matchSearch = !search || item.q.toLowerCase().includes(search.toLowerCase()) || item.a.toLowerCase().includes(search.toLowerCase());
    const matchCat = categoryFilter === 'All' || item.category === categoryFilter;
    const matchScore = (() => {
      if (scoreFilter === 'All') return true;
      if (item.score == null) return false;
      if (scoreFilter === '90+') return item.score >= 90;
      if (scoreFilter === '70-89') return item.score >= 70 && item.score < 90;
      if (scoreFilter === '50-69') return item.score >= 50 && item.score < 70;
      if (scoreFilter === '<50') return item.score < 50;
      return true;
    })();
    return matchSearch && matchCat && matchScore;
  }), [items, search, categoryFilter, scoreFilter]);

  // Export to Markdown
  const exportMarkdown = () => {
    const lines = [
      `# Session Replay — ${data.targetRole} @ ${data.company}`,
      `**Date:** ${new Date(data.date).toLocaleDateString()}`,
      '',
      '---',
      '',
    ];
    items.forEach((item, i) => {
      lines.push(`## Q${i + 1}: ${item.q}`);
      lines.push(`**Category:** ${item.category} | **Score:** ${item.score == null ? "Not evaluated" : `${item.score}%`}`);
      lines.push('');
      lines.push(`**Answer:**`);
      lines.push(item.a);
      lines.push('');
      lines.push(...item.rubric.map(r => `${r.label}: ${r.score}/${r.maxScore}`));
      lines.push('');
      lines.push('---');
      lines.push('');
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `session-replay-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const scored = items.filter(i => i.score != null).map(i => i.score);
  const avgScore = scored.length ? Math.round(scored.reduce((s, i) => s + i, 0) / scored.length) : null;
  if (!items.length) return <div className="p-8 text-slate-400"><h1 className="text-xl font-bold text-white">Session Replay</h1><p className="mt-3">No completed interview available. Complete an interview to view your recorded answers.</p>{onClose && <button className="mt-4 text-indigo-400" onClick={onClose}>Back to sessions</button>}</div>;

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-4xl mx-auto p-6 sm:p-8 space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Session Replay</h1>
            <p className="text-slate-400 text-sm mt-1">
              {data.targetRole} @ {data.company} &mdash; {new Date(data.date).toLocaleDateString()}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={exportMarkdown}
              className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export .md
            </button>
            {onClose && (
              <button
                onClick={onClose}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Questions', value: items.length, color: 'text-indigo-400' },
            { label: 'Avg Score', value: avgScore == null ? "Not evaluated" : `${avgScore}%`, color: avgScore >= 75 ? 'text-emerald-400' : avgScore >= 55 ? 'text-yellow-400' : 'text-red-400' },
            { label: 'Top Score', value: scored.length ? `${Math.max(...scored)}%` : "Not evaluated", color: 'text-purple-400' },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-center">
              <p className={`text-2xl font-bold ${color}`}>{value}</p>
              <p className="text-xs text-slate-500 mt-0.5">{label}</p>
            </div>
          ))}
        </div>

        {/* Score Timeline Chart */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-400 mb-3">Score per Question</p>
          <ScoreTimeline scores={items.map(i => i.score)} />
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-48">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search questions or answers…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 text-slate-200 text-xs rounded-xl focus:outline-none focus:border-indigo-500 placeholder-slate-600"
            />
          </div>

          {/* Category filter */}
          <div className="flex items-center gap-1">
            <Filter className="w-3 h-3 text-slate-500" />
            {categories.map(c => (
              <button
                key={c}
                onClick={() => setCategoryFilter(c)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition ${
                  categoryFilter === c ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          {/* Score filter */}
          <div className="flex items-center gap-1">
            <Star className="w-3 h-3 text-slate-500" />
            {scoreRanges.map(r => (
              <button
                key={r}
                onClick={() => setScoreFilter(r)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition ${
                  scoreFilter === r ? 'bg-purple-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* Q&A Timeline */}
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-500 text-sm">
              No questions match your filters.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isOpen = expanded === idx;
              return (
                <div key={idx} className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden transition">
                  {/* Row header — always visible */}
                  <button
                    className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-slate-800/40 transition group"
                    onClick={() => setExpanded(isOpen ? null : idx)}
                  >
                    <span className="text-xs font-mono text-slate-600 w-6 flex-shrink-0">Q{idx + 1}</span>
                    <p className="flex-1 text-sm text-slate-200 font-medium line-clamp-1 group-hover:text-white transition">{item.q}</p>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border flex-shrink-0 ${
                      item.category === 'Technical' ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' :
                      item.category === 'Behavioral' ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' :
                      'bg-purple-500/15 text-purple-400 border-purple-500/30'
                    }`}>{item.category}</span>
                    <ScoreBadge score={item.score} />
                    {isOpen ? <ChevronUp className="w-4 h-4 text-slate-500 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-500 flex-shrink-0" />}
                  </button>

                  {/* Expanded details */}
                  {isOpen && (
                    <div className="border-t border-slate-800 px-5 py-4 space-y-4">
                      <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Question</p>
                        <p className="text-sm text-slate-300">{item.q}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Your Answer</p>
                        <p className="text-sm text-slate-200 leading-relaxed bg-slate-800/50 rounded-xl p-3">{item.a}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Rubric Breakdown</p>
                        <div className="grid grid-cols-1 gap-2">
                          {item.rubric.length ? item.rubric.map((r, i) => <RubricBar key={i} label={`${r.label} (${r.score}/${r.maxScore})`} value={Math.round(r.score / r.maxScore * 100)} />) : <p className="text-xs text-slate-400">No rubric evaluation available.</p>}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
