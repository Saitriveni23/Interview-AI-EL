import React, { useState, useEffect, useRef } from 'react';
import {
  Upload,
  FileText,
  Sparkles,
  ShieldAlert,
  Building2,
  Briefcase,
  GraduationCap,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Table,
  Cpu,
  Wifi,
  WifiOff,
  Globe,
  Target,
  CheckCircle,
  X,
  FileCheck,
  File,
  AlertTriangle,
  Info
} from 'lucide-react';
import {
  TOP_COMPANIES,
  POPULAR_ROLES,
  EXPERIENCE_LEVELS,
  getPresetJobDescription
} from '../data/companyRolePresets.js';
import { SkillExtractor } from '../services/skillExtractor.js';
import { extractFile, ACCEPT_ATTRIBUTE, SUPPORTED_LABEL } from '../services/clientExtraction.js';
import { loadDraft, saveDraft } from '../services/uploaderDraft.js';
import { parseSeniority, CUSTOM_LEVEL_VALUE } from '../services/seniority.js';

const clientSkillExtractor = new SkillExtractor();

// A FICTIONAL resume used only when the user clicks "Load fictional sample". Results produced from it
// are labelled as sample data and are never saved to the account's sessions or the leaderboard.
const SAMPLE_SENSITIVE_RESUME = `JOHNATHAN DOE
Email: john.doe.privacy@example.com | Phone: +1 (555) 019-2834
Address: 742 Evergreen Terrace, Springfield, OR 97477
LinkedIn: https://linkedin.com/in/johnathan-doe-tech
Gender: Male (He/Him) | DOB: 14/05/1995 (Age: 29) | Native Place: Springfield, Oregon | Citizenship: US Citizen
Marital Status: Single | Religion: Non-denominational | Photo attached: Yes (Fair complexion, professional headshot)

SUMMARY
Experienced Full Stack Engineer (He/Him) with 5+ years of software development expertise. Born in Oregon, Johnathan specializes in building high-scale React web applications, Node.js backend microservices, PostgreSQL databases, Docker containers, and REST APIs.

PROFESSIONAL EXPERIENCE
Senior Software Developer | TechCorp Inc. (Springfield)
2021 - Present
- Led a team of 4 frontend engineers building React and TypeScript applications.
- Optimized PostgreSQL database query response times by 35%.
- Integrated Docker and CI/CD pipelines for automated cloud deployments.

Software Engineer | Innovate Software Ltd.
2019 - 2021
- Developed scalable Express.js and Node.js API endpoints.
- Designed responsive interfaces using Tailwind CSS and HTML5.

EDUCATION & CERTIFICATIONS
B.S. in Computer Science | Oregon State University (Graduated 2019)
Certifications: AWS Certified Developer (2022)`;

export default function ResumeUploader({ onParse, isLoading, seniority: sharedSeniority = '', onSeniorityChange }) {
  // Draft of the form (this tab + this account only) so a reload does not lose what was typed.
  const draft = React.useMemo(() => loadDraft(), []);

  const [activeTab, setActiveTab] = useState(draft?.activeTab || 'upload'); // 'upload' | 'text'
  const [file, setFile] = useState(null);
  const [resumeText, setResumeText] = useState(draft?.resumeText || ''); // text the user pasted
  const [fileText, setFileText] = useState('');                           // text read from the chosen file
  const [extraction, setExtraction] = useState({ status: 'idle' });       // idle | reading | ready | error
  const [submitError, setSubmitError] = useState('');
  const [isSample, setIsSample] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [fileSizeText, setFileSizeText] = useState('');
  const fileInputRef = useRef(null);
  const extractionRun = useRef(0);

  // Target Interview Details
  const [companySelect, setCompanySelect] = useState(draft?.companySelect || 'Google');
  const [customCompany, setCustomCompany] = useState(draft?.customCompany || '');
  const [roleSelect, setRoleSelect] = useState(draft?.roleSelect || 'Full Stack Developer');
  const [customRole, setCustomRole] = useState(draft?.customRole || '');
  // Start from the target seniority already chosen elsewhere in the app (e.g. CareerOps), if any.
  const shared = React.useMemo(() => (sharedSeniority ? parseSeniority(sharedSeniority) : null), []); // eslint-disable-line react-hooks/exhaustive-deps
  const sharedIsCustom = Boolean(shared && shared.custom);
  const [experienceLevel, setExperienceLevel] = useState(
    draft?.experienceLevel || (shared ? (sharedIsCustom ? CUSTOM_LEVEL_VALUE : shared.value) : 'Mid-Level (3-5 yrs)')
  );
  const [customLevelLabel, setCustomLevelLabel] = useState(
    draft?.customLevelLabel ?? (sharedIsCustom ? shared.label.replace(/\s*\(\d+(?:\.\d)?\s*yrs\)\s*$/, '').replace(/^\d+(?:\.\d)?\s*yrs$/, '') : '')
  );
  const [customLevelYears, setCustomLevelYears] = useState(
    draft?.customLevelYears ?? (sharedIsCustom && shared.years !== null ? String(shared.years) : '')
  );
  const [showCustomJD, setShowCustomJD] = useState(draft?.showCustomJD || false);
  const [jdFileState, setJdFileState] = useState({ status: 'idle' }); // idle | reading | ready | error

  // LinkedIn Recruitment Import States
  const [linkedInModalOpen, setLinkedInModalOpen] = useState(false);
  const [linkedInRawText, setLinkedInRawText] = useState('');
  const [linkedInError, setLinkedInError] = useState('');
  const [linkedInBusy, setLinkedInBusy] = useState(false);
  const [parsedJobTable, setParsedJobTable] = useState(null);

  // Study Plan Engine Preference: 'gemini' (Dynamic AI) vs 'fixed' (Curated Syllabus)
  const [studyPlanMode, setStudyPlanMode] = useState('gemini');

  // Network Offline Detection Status
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const effectiveCompany =
    companySelect === 'Custom Company'
      ? customCompany.trim() || 'Target Company'
      : companySelect;

  const effectiveRole =
    roleSelect === 'Custom Role'
      ? customRole.trim() || 'Software Engineer'
      : roleSelect;

  // Seniority: a standard band, or whatever the user typed. Parsed once so the preview below,
  // the job-description preset and the value sent to the server all agree.
  const isCustomLevel = experienceLevel === CUSTOM_LEVEL_VALUE;
  const seniority = isCustomLevel
    ? parseSeniority({ label: customLevelLabel, years: customLevelYears })
    : parseSeniority(experienceLevel);
  const effectiveLevelValue = seniority?.value || '';

  const [jobDescription, setJobDescription] = useState(() => {
    if (draft?.jobDescription) return draft.jobDescription;
    return getPresetJobDescription('Google', 'Full Stack Developer', 'Mid-Level (3-5 yrs)');
  });
  const [isCustomJD, setIsCustomJD] = useState(draft?.isCustomJD || false);

  // Auto-save form inputs (this tab, this account) so no progress is lost on reload or tab switch
  useEffect(() => {
    saveDraft({
      activeTab,
      resumeText,
      companySelect,
      customCompany,
      roleSelect,
      customRole,
      experienceLevel,
      customLevelLabel,
      customLevelYears,
      jobDescription,
      isCustomJD,
      showCustomJD
    });
  }, [
    activeTab,
    resumeText,
    companySelect,
    customCompany,
    roleSelect,
    customRole,
    experienceLevel,
    customLevelLabel,
    customLevelYears,
    jobDescription,
    isCustomJD,
    showCustomJD
  ]);

  // Sync Job Description when company, role, or seniority changes
  // Only auto-populate if the user has NOT provided a custom or imported LinkedIn description!
  useEffect(() => {
    if (!isCustomJD) {
      setJobDescription(
        getPresetJobDescription(effectiveCompany, effectiveRole, effectiveLevelValue || 'Mid-Level (3-5 yrs)')
      );
    }
  }, [companySelect, customCompany, roleSelect, customRole, effectiveLevelValue, isCustomJD]);

  // Live Pre-Analysis Preview of skills extracted from current job description
  const previewSkills = React.useMemo(() => {
    if (!jobDescription || !jobDescription.trim()) return [];
    return clientSkillExtractor.detectSkills(jobDescription);
  }, [jobDescription]);

  // Job-description file: read on the server (PDF) or in the browser (DOCX/RTF/TXT/MD) and shown in the editor.
  const handleJDFileUpload = async (e) => {
    const jdFile = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!jdFile) return;
    setJdFileState({ status: 'reading', name: jdFile.name });
    const result = await extractFile(jdFile, { kind: 'jd' });
    if (result.ok) {
      setJobDescription(result.text);
      setIsCustomJD(true);
      setShowCustomJD(true);
      setJdFileState({ status: 'ready', name: jdFile.name, words: result.words, warnings: result.warnings });
    } else {
      setJdFileState({ status: 'error', name: jdFile.name, error: result.error });
    }
  };

  // Resume file: read it NOW so the user sees exactly what will be analysed (or why it failed).
  const processSelectedFile = async (selectedFile) => {
    if (!selectedFile) return;
    const run = ++extractionRun.current;
    setSubmitError('');
    setIsSample(false);
    setFile(selectedFile);
    setFileText(''); // never keep text from a previous file

    const sizeKb = (selectedFile.size / 1024).toFixed(1);
    const sizeMb = (selectedFile.size / (1024 * 1024)).toFixed(2);
    setFileSizeText(selectedFile.size > 1024 * 1024 ? `${sizeMb} MB` : `${sizeKb} KB`);
    setExtraction({ status: 'reading', name: selectedFile.name });

    const result = await extractFile(selectedFile, { kind: 'resume' });
    if (run !== extractionRun.current) return; // a newer file was chosen meanwhile
    if (result.ok) {
      setFileText(result.text);
      setExtraction({ status: 'ready', name: selectedFile.name, words: result.words, format: result.format, via: result.via, warnings: result.warnings });
    } else {
      setExtraction({ status: 'error', name: selectedFile.name, code: result.code, error: result.error });
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      processSelectedFile(e.target.files[0]);
    }
    // Reset input value so re-selecting identical file works cleanly
    e.target.value = '';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleRemoveFile = (e) => {
    if (e) e.stopPropagation();
    extractionRun.current += 1;
    setFile(null);
    setFileText('');
    setFileSizeText('');
    setExtraction({ status: 'idle' });
    setSubmitError('');
  };

  const handleLoadSample = () => {
    setActiveTab('text');
    setIsSample(true);
    setSubmitError('');
    setResumeText(SAMPLE_SENSITIVE_RESUME);
    setCompanySelect('Google');
    setCustomCompany('');
    setRoleSelect('Full Stack Developer');
    setCustomRole('');
    setExperienceLevel('Mid-Level (3-5 yrs)');
    setJobDescription(
      getPresetJobDescription('Google', 'Full Stack Developer', 'Mid-Level (3-5 yrs)')
    );
    setIsCustomJD(false);
  };

  // Typing in the paste box means it is no longer the untouched sample.
  const handleResumeTextChange = (value) => {
    setResumeText(value);
    if (isSample) setIsSample(false);
    if (submitError) setSubmitError('');
  };

  // Applies a parsed job post. Only fields that were really found are filled in; the rest are
  // left for the user and flagged.
  const handleApplyLinkedInJob = (job) => {
    setParsedJobTable(job);
    if (job.company) { setCompanySelect('Custom Company'); setCustomCompany(job.company); }
    if (job.title) { setRoleSelect('Custom Role'); setCustomRole(job.title); }
    if (job.experienceLevel) {
      const parsed = parseSeniority(job.experienceLevel);
      if (parsed && parsed.rank !== null) {
        setExperienceLevel(CUSTOM_LEVEL_VALUE);
        setCustomLevelLabel('');
        setCustomLevelYears(parsed.years ?? '');
      }
    }
    // The imported text itself is the job description — nothing is added to it.
    setJobDescription(job.rawJobDescription);
    setIsCustomJD(true);
    setShowCustomJD(true);
    setLinkedInModalOpen(false);
    setLinkedInError('');
  };

  const handleFetchLinkedInData = async () => {
    setLinkedInError('');
    if (!linkedInRawText.trim()) {
      setLinkedInError('Paste the job post text first.');
      return;
    }
    setLinkedInBusy(true);
    try {
      let response;
      try {
        response = await fetch('/api/resume/parse-linkedin-job', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rawJobText: linkedInRawText })
        });
      } catch (_) {
        setLinkedInError('The server could not be reached, so the post could not be parsed. You can still use the text as the job description.');
        return;
      }
      const isJson = (response.headers.get('content-type') || '').includes('application/json');
      const data = isJson ? await response.json() : null;
      if (data?.success && data.job) {
        handleApplyLinkedInJob(data.job);
      } else {
        setLinkedInError(data?.error || 'The job post could not be parsed. You can still use the text as the job description.');
      }
    } finally {
      setLinkedInBusy(false);
    }
  };

  // Escape hatch when parsing fails: use the pasted text as-is, with nothing invented.
  const handleUseLinkedInTextAsJD = () => {
    if (!linkedInRawText.trim()) return;
    setJobDescription(linkedInRawText.trim());
    setIsCustomJD(true);
    setShowCustomJD(true);
    setParsedJobTable(null);
    setLinkedInModalOpen(false);
    setLinkedInError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    setSubmitError('');

    // The text that will be analysed is exactly what the user can see on screen.
    const activeText = activeTab === 'upload' ? fileText : resumeText;

    if (activeTab === 'upload') {
      if (!file) return setSubmitError('Choose a resume file (PDF, DOCX, RTF, TXT or MD), or switch to the Paste Text tab.');
      if (extraction.status === 'reading') return setSubmitError('Your file is still being read. Please wait a moment.');
      if (extraction.status === 'error') return setSubmitError(`This file could not be used: ${extraction.error} Choose another file or paste the text.`);
    }
    if (!activeText.trim()) {
      return setSubmitError(activeTab === 'upload'
        ? 'No text was read from the file. Choose another file or paste the text.'
        : 'Paste your resume text first.');
    }
    if (isCustomLevel && !seniority) {
      return setSubmitError('Enter a title or years of experience for your custom seniority, or choose a standard level.');
    }
    if (!jobDescription.trim()) {
      return setSubmitError('Add a job description, or choose a company and role so one can be prepared.');
    }

    const formData = new FormData();
    formData.append('resumeText', activeText);
    if (file && activeTab === 'upload') formData.append('resumeFileName', file.name);
    formData.append('targetCompany', effectiveCompany);
    formData.append('targetRole', effectiveRole);
    formData.append('experienceLevel', effectiveLevelValue);
    formData.append('jobDescription', jobDescription);
    formData.append('studyPlanMode', studyPlanMode);
    if (isSample && activeTab === 'text') formData.append('isSample', 'true');

    onSeniorityChange?.(effectiveLevelValue);
    const result = await onParse(formData);
    if (result && result.ok === false) setSubmitError(result.error || 'The analysis could not be completed.');
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
      {/* Top Banner & Stepper matching Screen 2 */}
      <div className="border-b border-slate-800 pb-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-white">Let's get started!</h2>
            <p className="text-sm text-slate-400 mt-1">
              Set your target role and upload your resume to begin your AI-powered analysis and personalized study plan.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLinkedInModalOpen(true)}
              className="flex items-center space-x-2 text-xs font-semibold px-4 py-2.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 transition whitespace-nowrap"
            >
              <Globe className="w-4 h-4 text-blue-400" />
              <span>Import from LinkedIn</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="flex items-center space-x-2 text-xs font-semibold px-4 py-2.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 transition whitespace-nowrap self-start sm:self-auto"
            >
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span>Load fictional sample</span>
            </button>
          </div>
        </div>

        {/* 3-Step Indicator */}
        <div className="flex items-center gap-3 pt-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">1</span>
            <span className="text-xs font-semibold text-white">Target Setup</span>
          </div>
          <div className="w-12 h-0.5 bg-slate-700" />
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-xs font-bold flex items-center justify-center">2</span>
            <span className="text-xs font-semibold text-slate-400">Resume Upload</span>
          </div>
          <div className="w-12 h-0.5 bg-slate-800" />
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-slate-800 text-slate-500 border border-slate-800 text-xs font-bold flex items-center justify-center">3</span>
            <span className="text-xs font-semibold text-slate-500">Review & Analyze</span>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* ================= STEP 1: TARGET COMPANY & ROLE ================= */}
        <div className="bg-slate-950/70 border border-indigo-500/30 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-2">
              <Building2 className="w-4 h-4" />
              1. Target Company & Interview Role
            </h3>

            <span className="text-[11px] text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-0.5 rounded-full font-medium">
              ✨ Pre-tuned benchmark requirements
            </span>
          </div>

          {/* Display LinkedIn Table if Imported */}
          {parsedJobTable && (
            <div className="bg-blue-950/30 border border-blue-500/40 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Table className="w-4 h-4 text-blue-400" />
                  <span className="text-xs font-bold text-blue-300">Imported LinkedIn Recruitment Table</span>
                </div>
                <button
                  type="button"
                  onClick={() => setParsedJobTable(null)}
                  className="text-[10px] text-slate-400 hover:text-white underline"
                >
                  Clear Table
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border border-slate-800 rounded-lg overflow-hidden">
                  <thead className="bg-slate-950 text-slate-400">
                    <tr>
                      <th className="p-2 border-b border-slate-800">Job Role</th>
                      <th className="p-2 border-b border-slate-800">Company</th>
                      <th className="p-2 border-b border-slate-800">Location</th>
                      <th className="p-2 border-b border-slate-800">Experience</th>
                      <th className="p-2 border-b border-slate-800">Required Skills</th>
                    </tr>
                  </thead>
                  <tbody className="bg-slate-900/60 divide-y divide-slate-800">
                    <tr>
                      <td className="p-2 font-semibold text-white">{parsedJobTable.title || <span className="text-amber-400 font-normal">Not found in the post</span>}</td>
                      <td className="p-2 text-indigo-300">{parsedJobTable.company || <span className="text-amber-400">Not found in the post</span>}</td>
                      <td className="p-2 text-slate-300">{parsedJobTable.location || <span className="text-slate-500">Not stated</span>}</td>
                      <td className="p-2 text-slate-300">{parsedJobTable.experienceLevel || <span className="text-slate-500">Not stated</span>}</td>
                      <td className="p-2">
                        <div className="flex flex-wrap gap-1">
                          {parsedJobTable.requiredSkills.length === 0 && (
                            <span className="text-amber-400 text-[10px]">No known skills were mentioned in the post</span>
                          )}
                          {parsedJobTable.requiredSkills.map(s => (
                            <span key={s} className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 text-[10px] font-mono">
                              {s}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Company Selection */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                Target Company
              </label>
              <select
                value={companySelect}
                onChange={(e) => setCompanySelect(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                {TOP_COMPANIES.map((comp) => (
                  <option key={comp} value={comp}>
                    {comp}
                  </option>
                ))}
              </select>

              {companySelect === 'Custom Company' && (
                <input
                  type="text"
                  value={customCompany}
                  onChange={(e) => setCustomCompany(e.target.value)}
                  placeholder="Enter company name (e.g. Stripe, Spotify)..."
                  className="mt-2 w-full bg-slate-900 border border-indigo-500/40 rounded-lg px-3 py-1.5 text-xs text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              )}
            </div>

            {/* Role Selection */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                Target Role / Title
              </label>
              <select
                value={roleSelect}
                onChange={(e) => setRoleSelect(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                {POPULAR_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>

              {roleSelect === 'Custom Role' && (
                <input
                  type="text"
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value)}
                  placeholder="Enter role title (e.g. Distributed Systems Engineer)..."
                  className="mt-2 w-full bg-slate-900 border border-indigo-500/40 rounded-lg px-3 py-1.5 text-xs text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              )}
            </div>

            {/* Experience Level */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
                Seniority / Experience Level
              </label>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
                aria-label="Seniority / experience level"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                {EXPERIENCE_LEVELS.map((lvl) => (
                  <option key={lvl.value} value={lvl.value}>
                    {lvl.label}
                  </option>
                ))}
                <option value={CUSTOM_LEVEL_VALUE}>Custom (enter my own)…</option>
              </select>

              {isCustomLevel && (
                <div className="mt-2 space-y-1.5">
                  <div className="grid grid-cols-5 gap-2">
                    <input
                      type="text"
                      value={customLevelLabel}
                      onChange={(e) => setCustomLevelLabel(e.target.value)}
                      placeholder="Title (e.g. Tech Lead)"
                      aria-label="Custom seniority title"
                      className="col-span-3 bg-slate-900 border border-indigo-500/40 rounded-lg px-3 py-1.5 text-xs text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                    <input
                      type="number"
                      min="0"
                      max="40"
                      step="0.5"
                      value={customLevelYears}
                      onChange={(e) => setCustomLevelYears(e.target.value)}
                      placeholder="Years"
                      aria-label="Years of experience"
                      className="col-span-2 bg-slate-900 border border-indigo-500/40 rounded-lg px-3 py-1.5 text-xs text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <p
                    data-testid="seniority-note"
                    className={`text-[11px] leading-snug flex items-start gap-1 ${seniority && seniority.rank !== null ? 'text-slate-400' : 'text-amber-400'}`}
                  >
                    <Info className="w-3 h-3 mt-0.5 flex-shrink-0" />
                    <span>{seniority ? seniority.note : 'Enter a title, years of experience, or both. Years take priority over the title.'}</span>
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Toggle to view/edit auto-generated job description */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowCustomJD(!showCustomJD)}
              className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1.5 font-medium transition"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>
                {showCustomJD
                  ? 'Hide Job Requirements Editor'
                  : 'Customize Job Description (Optional)'}
              </span>
              {showCustomJD ? (
                <ChevronUp className="w-3.5 h-3.5 ml-1" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 ml-1" />
              )}
            </button>

            {showCustomJD && (
              <div className="mt-3 space-y-1.5">
                <div className="flex flex-wrap justify-between items-center gap-2 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1.5">
                    {isCustomJD ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold text-[10px]">
                        ✓ Custom / Imported Job Active
                      </span>
                    ) : (
                      <span>Auto-populated requirements for {effectiveRole} at {effectiveCompany}:</span>
                    )}
                  </span>
                  <div className="flex items-center gap-3">
                    <label className="text-indigo-400 hover:text-indigo-300 cursor-pointer flex items-center gap-1 font-medium">
                      <span>📎 Upload JD file (PDF, DOCX, RTF, TXT, MD)</span>
                      <input
                        type="file"
                        accept={ACCEPT_ATTRIBUTE}
                        onChange={handleJDFileUpload}
                        className="hidden"
                        data-testid="jd-file-input"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomJD(false);
                        setJdFileState({ status: 'idle' });
                        setJobDescription(
                          getPresetJobDescription(effectiveCompany, effectiveRole, effectiveLevelValue || 'Mid-Level (3-5 yrs)')
                        );
                      }}
                      className="text-slate-400 hover:text-rose-400 transition"
                      title="Reset back to standard company/role preset"
                    >
                      Reset to Default
                    </button>
                  </div>
                </div>
                {jdFileState.status === 'reading' && (
                  <p className="text-[11px] text-indigo-300 flex items-center gap-1.5" role="status">
                    <span className="w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                    Reading {jdFileState.name}…
                  </p>
                )}
                {jdFileState.status === 'ready' && (
                  <p className="text-[11px] text-emerald-400" role="status">
                    ✓ Read {jdFileState.words} words from {jdFileState.name}. Review the text below before analysing.
                  </p>
                )}
                {jdFileState.status === 'error' && (
                  <p className="text-[11px] text-rose-300 flex items-start gap-1.5" role="alert">
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-px" />
                    <span>{jdFileState.name}: {jdFileState.error}</span>
                  </p>
                )}
                <textarea
                  rows={4}
                  value={jobDescription}
                  onChange={(e) => {
                    setJobDescription(e.target.value);
                    setIsCustomJD(true);
                  }}
                  placeholder="Paste target job requirements and tech stack here..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            )}
          </div>
          {/* Study Plan Engine Selection & Offline Status */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-800/80 mt-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                Study Plan Mode:
              </span>
              <div className="inline-flex rounded-lg p-0.5 bg-slate-950 border border-slate-800 text-[11px]">
                <button
                  type="button"
                  onClick={() => setStudyPlanMode('gemini')}
                  className={`px-3 py-1 rounded-md font-semibold transition ${
                    studyPlanMode === 'gemini'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  AI Dynamic (Gemini)
                </button>
                <button
                  type="button"
                  onClick={() => setStudyPlanMode('fixed')}
                  className={`px-3 py-1 rounded-md font-semibold transition ${
                    studyPlanMode === 'fixed'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Fixed Structured (Offline Ready)
                </button>
              </div>
            </div>

            {/* Offline Detection Indicator */}
            <div className="flex items-center gap-1.5 text-[11px] font-medium">
              {isOnline ? (
                <span className="text-emerald-400 flex items-center gap-1">
                  <Wifi className="w-3 h-3" />
                  <span>Cloud Active</span>
                </span>
              ) : (
                <span className="text-amber-400 flex items-center gap-1 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                  <WifiOff className="w-3 h-3" />
                  <span>Offline Mode (Local Engine Active)</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ================= STEP 2: RESUME INPUT ================= */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-400" />
              2. Candidate Resume ({SUPPORTED_LABEL})
            </h3>

            {/* Tab Switcher */}
            <div className="flex space-x-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`py-1 px-3 text-xs font-semibold rounded transition ${
                  activeTab === 'upload'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Upload className="w-3 h-3 inline mr-1" />
                Upload file
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('text')}
                className={`py-1 px-3 text-xs font-semibold rounded transition ${
                  activeTab === 'text'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileText className="w-3 h-3 inline mr-1" />
                Paste Text
              </button>
            </div>
          </div>

          {/* Upload / Text Area Input */}
          {activeTab === 'upload' ? (
            <div
              onDragOver={handleDragOver}
              onDragEnter={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-7 text-center transition cursor-pointer select-none ${
                isDragging
                  ? 'border-indigo-400 bg-indigo-950/40 ring-2 ring-indigo-500/50 scale-[1.005]'
                  : file
                  ? 'border-emerald-500/50 bg-emerald-950/10 hover:border-emerald-400/80'
                  : 'border-slate-700 hover:border-indigo-500/60 bg-slate-950/40 hover:bg-slate-950/70'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_ATTRIBUTE}
                onChange={handleFileChange}
                className="hidden"
                id="resume-file-input"
              />

              {file ? (
                <div className="space-y-3">
                  <div className={`w-14 h-14 rounded-full mx-auto flex items-center justify-center border ${
                    extraction.status === 'error'
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                      : extraction.status === 'reading'
                      ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  }`}>
                    {extraction.status === 'error' ? <AlertTriangle className="w-7 h-7" /> : extraction.status === 'reading' ? <div className="w-6 h-6 border-2 border-indigo-300 border-t-transparent rounded-full animate-spin" /> : <FileCheck className="w-7 h-7" />}
                  </div>
                  <div>
                    {extraction.status === 'reading' && (
                      <div role="status" data-testid="extraction-status" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-200 text-xs font-semibold mb-1.5">
                        <span>Reading your resume…</span>
                      </div>
                    )}
                    {extraction.status === 'ready' && (
                      <div role="status" data-testid="extraction-status" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold mb-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Read {extraction.words} words{extraction.format ? ` from ${extraction.format.toUpperCase()}` : ''} — check the text below</span>
                      </div>
                    )}
                    {extraction.status === 'error' && (
                      <div role="alert" data-testid="extraction-status" className="inline-block max-w-xl px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs font-medium mb-1.5 text-left">
                        {extraction.error}
                      </div>
                    )}
                    <p className="text-sm font-bold text-white flex items-center justify-center gap-2">
                      <span className="truncate max-w-md">{file.name}</span>
                      {fileSizeText && (
                        <span className="text-xs text-slate-400 font-normal">({fileSizeText})</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Click anywhere or drag & drop another file to replace
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-3 pt-1">
                    <label
                      htmlFor="resume-file-input"
                      onClick={(e) => e.stopPropagation()}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 transition cursor-pointer"
                    >
                      Change File
                    </label>
                    <button
                      type="button"
                      onClick={handleRemoveFile}
                      className="px-3.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-300 border border-rose-500/30 transition flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div
                    className={`w-14 h-14 rounded-full mx-auto flex items-center justify-center transition ${
                      isDragging
                        ? 'bg-indigo-600/20 border border-indigo-400 text-indigo-300 scale-110 animate-pulse'
                        : 'bg-indigo-600/10 border border-indigo-500/30 text-indigo-400'
                    }`}
                  >
                    <Upload className="w-7 h-7" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-200">
                      {isDragging ? (
                        <span className="text-indigo-400 font-bold">Release to drop resume file here</span>
                      ) : (
                        'Click to select or drag & drop candidate resume'
                      )}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Supports PDF, DOCX, RTF, TXT and MD (up to 10 MB)
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Text-based files only: scanned/image PDFs and legacy .doc files cannot be read. Personal details are redacted after reading.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <label
                      htmlFor="resume-file-input"
                      onClick={(e) => e.stopPropagation()}
                      className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Browse Files</span>
                    </label>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleLoadSample();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition"
                    >
                      Load fictional sample
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Direct Resume Text Input</span>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="text-indigo-400 hover:text-indigo-300 underline font-medium"
                >
                  Load fictional sample
                </button>
              </div>
              {isSample && (
                <p data-testid="sample-banner" className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-1.5 flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 mt-px flex-shrink-0" />
                  <span>This is a <strong>fictional sample resume</strong>, not yours. Results from it are marked as sample data and are not saved to your account or the leaderboard.</span>
                </p>
              )}
              <textarea
                rows={7}
                value={resumeText}
                onChange={(e) => handleResumeTextChange(e.target.value)}
                placeholder="Paste candidate resume raw text here (experience, skills, projects)..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-slate-200 font-mono focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
              />
              {resumeText.trim() && (
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {resumeText.trim().split(/\s+/).length} words ready for parsing
                  </span>
                  <button
                    type="button"
                    onClick={() => setResumeText('')}
                    className="text-slate-500 hover:text-rose-400"
                  >
                    Clear text
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {activeTab === 'upload' && extraction.status === 'ready' && (
          <div className="space-y-1.5" data-testid="extracted-text-panel">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Text read from <strong className="text-slate-200">{extraction.name}</strong>{extraction.via === 'browser' ? ' (in your browser)' : ''}. This is exactly what will be analysed; fix anything that was misread.</span>
              <span>{fileText.trim() ? fileText.trim().split(/\s+/).length : 0} words</span>
            </div>
            {(extraction.warnings || []).map((w, i) => (
              <p key={i} className="text-[11px] text-amber-300">{w}</p>
            ))}
            <textarea
              rows={8}
              value={fileText}
              onChange={(e) => setFileText(e.target.value)}
              aria-label="Text read from your resume"
              data-testid="extracted-text"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
        )}

        {/* ================= LIVE PRE-ANALYSIS CONFIRMATION CARD ================= */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-indigo-400" />
              <span className="text-xs font-bold text-white">
                Live Assessment Target: <span className="text-indigo-400">{effectiveRole}</span> <span className="text-slate-400 font-normal">at</span> <span className="text-white">{effectiveCompany}</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              {isCustomJD ? (
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold text-[10px]">
                  ✓ Custom / Imported Job Locked In
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 font-medium text-[10px]">
                  Standard Preset
                </span>
              )}
              <span className="text-[11px] font-mono text-emerald-400 font-bold bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded">
                {previewSkills.length} Requirements Detected
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {previewSkills.slice(0, 16).map((skill, i) => (
              <span
                key={i}
                className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-slate-300 text-[11px] font-mono"
              >
                {skill}
              </span>
            ))}
            {previewSkills.length > 16 && (
              <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-400 text-[11px]">
                +{previewSkills.length - 16} more
              </span>
            )}
            {previewSkills.length === 0 && (
              <span className="text-xs text-amber-400 italic">
                No technical skills detected yet. Type in or paste requirements in the editor above.
              </span>
            )}
          </div>
        </div>

        {/* Action Button */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
            <span>
              Target: <strong className="text-white">{effectiveRole}</strong> at <strong className="text-white">{effectiveCompany}</strong>
            </span>
          </div>

          <button
            type="submit"
            disabled={isLoading || extraction.status === 'reading'}
            className="w-full sm:w-auto flex items-center justify-center space-x-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm shadow-lg shadow-indigo-600/20 disabled:opacity-50 transition"
          >
            {isLoading ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Comparing Resume with {effectiveCompany} Bar...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Compare & Generate Role Study Plan</span>
              </>
            )}
          </button>
        </div>
        {submitError && (
          <div role="alert" data-testid="submit-error" className="flex items-start gap-2 text-sm text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-xl px-4 py-3">
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0 text-rose-400" />
            <span>{submitError}</span>
          </div>
        )}
      </form>

      {/* ================= LINKEDIN IMPORT MODAL ================= */}
      {linkedInModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Import Job Recruitment from LinkedIn</h3>
                  <p className="text-xs text-slate-400">Parse LinkedIn job details, extract required skills, and populate the match table</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLinkedInModalOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-semibold text-slate-300">
                    Paste LinkedIn Job Recruitment Post / Text:
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setLinkedInRawText(
`Full Stack Engineer at Example Corp (fictional)
Location: Sample City (Hybrid)
Experience: 3+ years of experience

About the role:
We are looking for a Full Stack Engineer to scale our creator ecosystem.
Key Requirements:
• 3+ years experience with React, TypeScript, and modern CSS
• Hands-on proficiency with Node.js, Express.js, and REST APIs
• Relational database experience with PostgreSQL or MongoDB
• Containerization experience with Docker and AWS cloud services
• Familiarity with Git, CI/CD, and agile engineering practices`
                      );
                    }}
                    className="text-[11px] text-blue-400 hover:underline"
                  >
                    Fill with a fictional example
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={linkedInRawText}
                  onChange={(e) => setLinkedInRawText(e.target.value)}
                  placeholder="Paste the complete job post, title, company, requirements, and responsibilities from LinkedIn..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 font-mono placeholder-slate-500 focus:ring-2 focus:ring-blue-500 outline-none"
                />
                <p className="text-[11px] text-slate-500 mt-1">Paste the text of the posting. A link alone cannot be opened by this app.</p>
                {linkedInError && (
                  <div role="alert" data-testid="linkedin-error" className="mt-2 text-xs text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2 flex flex-col gap-1.5">
                    <span>{linkedInError}</span>
                    {linkedInRawText.trim().length >= 60 && (
                      <button type="button" onClick={handleUseLinkedInTextAsJD} className="self-start text-[11px] font-semibold text-blue-300 underline">
                        Use this text as the job description
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setLinkedInModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleFetchLinkedInData}
                disabled={linkedInBusy}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/20 transition flex items-center gap-1.5 disabled:opacity-60"
              >
                <Table className="w-3.5 h-3.5" />
                <span>{linkedInBusy ? 'Reading post…' : 'Parse & Populate Job Table'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
