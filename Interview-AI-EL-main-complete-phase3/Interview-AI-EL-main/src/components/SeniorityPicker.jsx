import React, { useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { EXPERIENCE_LEVELS } from '../data/companyRolePresets.js';
import { parseSeniority, CUSTOM_LEVEL_VALUE } from '../services/seniority.js';

/**
 * Target seniority / experience selector shared by CareerOps and the JD importer.
 *
 * `value` is the string stored by the app (a standard band such as "Senior (5-8 yrs)", or a custom
 * entry such as "Tech Lead (7 yrs)"); '' means "not set". `onChange` receives the same kind of
 * string. A short note shows how a custom entry was understood, or why it was not.
 */
export default function SeniorityPicker({ value = '', onChange, label = 'Target seniority', idPrefix = 'seniority' }) {
  const parsed = value ? parseSeniority(value) : null;
  const isStandard = Boolean(parsed && !parsed.custom);
  const [mode, setMode] = useState(!value ? '' : isStandard ? value : CUSTOM_LEVEL_VALUE);
  const [customLabel, setCustomLabel] = useState(parsed?.custom ? parsed.label.replace(/\s*\(\d+(?:\.\d)?\s*yrs\)\s*$/, '').replace(/^\d+(?:\.\d)?\s*yrs$/, '') : '');
  const [customYears, setCustomYears] = useState(parsed?.custom && parsed.years !== null ? String(parsed.years) : '');

  // The last value this picker itself reported. When the parent echoes it back we must not re-derive
  // the mode from it: choosing "Custom" before typing anything reports '' (not set yet), and
  // re-deriving would snap the dropdown back to "Not set" and hide the custom fields.
  const emitted = useRef(null);
  const emit = (v) => {
    if (v !== value) emitted.current = v;
    onChange?.(v);
  };

  // Follow changes made elsewhere (e.g. the resume form set a new target).
  useEffect(() => {
    if (emitted.current !== null && emitted.current === value) { emitted.current = null; return; }
    emitted.current = null;
    const p = value ? parseSeniority(value) : null;
    if (!value) { setMode(''); return; }
    if (p && !p.custom) { setMode(value); return; }
    setMode(CUSTOM_LEVEL_VALUE);
    if (p) {
      setCustomLabel(p.label.replace(/\s*\(\d+(?:\.\d)?\s*yrs\)\s*$/, '').replace(/^\d+(?:\.\d)?\s*yrs$/, ''));
      setCustomYears(p.years !== null ? String(p.years) : '');
    }
  }, [value]);

  const emitCustom = (l, y) => {
    const next = parseSeniority({ label: l, years: y });
    emit(next ? next.value : '');
  };

  const onSelect = (e) => {
    const v = e.target.value;
    setMode(v);
    if (v === CUSTOM_LEVEL_VALUE) emitCustom(customLabel, customYears);
    else emit(v);
  };

  const customParsed = mode === CUSTOM_LEVEL_VALUE ? parseSeniority({ label: customLabel, years: customYears }) : null;

  return (
    <div className="space-y-1.5" data-testid="seniority-picker">
      <label htmlFor={`${idPrefix}-select`} className="block text-[11px] font-semibold text-slate-300">{label}</label>
      <select
        id={`${idPrefix}-select`}
        value={mode}
        onChange={onSelect}
        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:ring-2 focus:ring-indigo-500 outline-none"
      >
        <option value="">Not set (seniority is not used in scoring)</option>
        {EXPERIENCE_LEVELS.map((lvl) => <option key={lvl.value} value={lvl.value}>{lvl.label}</option>)}
        <option value={CUSTOM_LEVEL_VALUE}>Custom (enter my own)…</option>
      </select>
      {mode === CUSTOM_LEVEL_VALUE && (
        <div className="space-y-1.5">
          <div className="grid grid-cols-5 gap-2">
            <input
              type="text"
              value={customLabel}
              onChange={(e) => { setCustomLabel(e.target.value); emitCustom(e.target.value, customYears); }}
              placeholder="Title (e.g. Tech Lead)"
              aria-label="Custom seniority title"
              className="col-span-3 bg-slate-950 border border-indigo-500/40 rounded-lg px-3 py-1.5 text-xs text-white focus:ring-2 focus:ring-indigo-500 outline-none"
            />
            <input
              type="number"
              min="0"
              max="40"
              step="0.5"
              value={customYears}
              onChange={(e) => { setCustomYears(e.target.value); emitCustom(customLabel, e.target.value); }}
              placeholder="Years"
              aria-label="Years of experience"
              className="col-span-2 bg-slate-950 border border-indigo-500/40 rounded-lg px-3 py-1.5 text-xs text-white focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
          <p className={`text-[11px] leading-snug flex items-start gap-1 ${customParsed && customParsed.rank !== null ? 'text-slate-400' : 'text-amber-400'}`}>
            <Info className="w-3 h-3 mt-0.5 flex-shrink-0" />
            <span>{customParsed ? customParsed.note : 'Enter a title, years of experience, or both. Years take priority over the title.'}</span>
          </p>
        </div>
      )}
    </div>
  );
}
