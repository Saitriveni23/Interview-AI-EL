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
  File
} from 'lucide-react';
import {
  TOP_COMPANIES,
  POPULAR_ROLES,
  EXPERIENCE_LEVELS,
  getPresetJobDescription
} from '../data/companyRolePresets.js';
import { SkillExtractor } from '../services/skillExtractor.js';

const clientSkillExtractor = new SkillExtractor();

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

export default function ResumeUploader({ onParse, isLoading }) {
  // Restore draft from sessionStorage if available to prevent input loss
  const getDraft = () => {
    try {
      const raw = sessionStorage.getItem('interview-ai-uploader-draft');
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  };
  const draft = getDraft();

  const [activeTab, setActiveTab] = useState(draft?.activeTab || 'upload'); // 'upload' | 'text'
  const [file, setFile] = useState(null);
  const [resumeText, setResumeText] = useState(draft?.resumeText || '');
  const [isDragging, setIsDragging] = useState(false);
  const [fileSizeText, setFileSizeText] = useState('');
  const fileInputRef = useRef(null);

  // Target Interview Details
  const [companySelect, setCompanySelect] = useState(draft?.companySelect || 'Google');
  const [customCompany, setCustomCompany] = useState(draft?.customCompany || '');
  const [roleSelect, setRoleSelect] = useState(draft?.roleSelect || 'Full Stack Developer');
  const [customRole, setCustomRole] = useState(draft?.customRole || '');
  const [experienceLevel, setExperienceLevel] = useState(draft?.experienceLevel || 'Mid-Level (3-5 yrs)');
  const [showCustomJD, setShowCustomJD] = useState(draft?.showCustomJD || false);

  // LinkedIn Recruitment Import States
  const [linkedInModalOpen, setLinkedInModalOpen] = useState(false);
  const [linkedInRawText, setLinkedInRawText] = useState('');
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

  const [jobDescription, setJobDescription] = useState(() => {
    if (draft?.jobDescription) return draft.jobDescription;
    return getPresetJobDescription('Google', 'Full Stack Developer', 'Mid-Level (3-5 yrs)');
  });
  const [isCustomJD, setIsCustomJD] = useState(draft?.isCustomJD || false);

  // Auto-save form inputs to sessionStorage so no progress is lost on reload or tab switch
  useEffect(() => {
    try {
      sessionStorage.setItem('interview-ai-uploader-draft', JSON.stringify({
        activeTab,
        resumeText,
        companySelect,
        customCompany,
        roleSelect,
        customRole,
        experienceLevel,
        jobDescription,
        isCustomJD,
        showCustomJD
      }));
    } catch (_) {}
  }, [
    activeTab,
    resumeText,
    companySelect,
    customCompany,
    roleSelect,
    customRole,
    experienceLevel,
    jobDescription,
    isCustomJD,
    showCustomJD
  ]);

  // Sync Job Description when company, role, or seniority changes
  // Only auto-populate if the user has NOT provided a custom or imported LinkedIn description!
  useEffect(() => {
    if (!isCustomJD) {
      setJobDescription(
        getPresetJobDescription(effectiveCompany, effectiveRole, experienceLevel)
      );
    }
  }, [companySelect, customCompany, roleSelect, customRole, experienceLevel, isCustomJD]);

  // Live Pre-Analysis Preview of skills extracted from current job description
  const previewSkills = React.useMemo(() => {
    if (!jobDescription || !jobDescription.trim()) return [];
    return clientSkillExtractor.detectSkills(jobDescription);
  }, [jobDescription]);

  const handleJDFileUpload = async (e) => {
    const jdFile = e.target.files && e.target.files[0];
    if (!jdFile) return;

    if (jdFile.name.endsWith('.txt')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target.result || '';
        if (text.trim()) {
          setJobDescription(text);
          setIsCustomJD(true);
          setShowCustomJD(true);
        }
      };
      reader.readAsText(jdFile);
    } else {
      // PDF or binary text stream extraction
      try {
        const arrayBuffer = await jdFile.arrayBuffer();
        const textDecoder = new TextDecoder('utf-8', { fatal: false });
        const decoded = textDecoder.decode(arrayBuffer);
        const extracted = decoded.match(/[\x20-\x7E\t\r\n]{4,}/g)?.join(' ') || '';
        if (extracted.length > 30) {
          setJobDescription(extracted);
          setIsCustomJD(true);
          setShowCustomJD(true);
        } else {
          alert('Could not extract text from this file. Please paste the job text directly.');
        }
      } catch (err) {
        alert('Failed to read file: ' + err.message);
      }
    }
  };

  const processSelectedFile = async (selectedFile) => {
    if (!selectedFile) return;
    setFile(selectedFile);

    // Format readable file size
    const sizeKb = (selectedFile.size / 1024).toFixed(1);
    const sizeMb = (selectedFile.size / (1024 * 1024)).toFixed(2);
    setFileSizeText(selectedFile.size > 1024 * 1024 ? `${sizeMb} MB` : `${sizeKb} KB`);

    // If plain text file or markdown, read directly into resumeText
    if (
      selectedFile.type === 'text/plain' ||
      selectedFile.name.endsWith('.txt') ||
      selectedFile.name.endsWith('.md')
    ) {
      try {
        const text = await selectedFile.text();
        if (text && text.trim()) {
          setResumeText(text);
        }
      } catch (_) {}
    } else if (
      selectedFile.type === 'application/pdf' ||
      selectedFile.name.toLowerCase().endsWith('.pdf')
    ) {
      // Light client-side text extraction as backup
      try {
        const buffer = await selectedFile.arrayBuffer();
        const decoded = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
        const extracted = decoded.match(/[\x20-\x7E\t\r\n]{4,}/g)?.join(' ') || '';
        if (extracted && extracted.length > 50) {
          setResumeText(extracted);
        }
      } catch (_) {}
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
    setFile(null);
    setFileSizeText('');
  };

  const handleLoadSample = () => {
    setActiveTab('text');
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

  // Helper: infer role-based technical skills from job title (mirrors backend logic)
  const inferTitleSkills = (title) => {
    const t = (title || '').toLowerCase();
    if (/opentext|archive.?center|xecm|archiv/i.test(t))
      return ['OpenText', 'OpenText Archive Center', 'OpenText Content Server', 'OpenText xECM',
              'SAP ArchiveLink', 'SAP ECC', 'SAP S/4HANA', 'Records Management',
              'Compliance', 'Oracle', 'SQL Server', 'Linux', 'Storage Management', 'Agile'];
    if (/\bsap\b|s\/4hana|s4hana|abap|fiori/i.test(t))
      return ['SAP', 'SAP ECC', 'SAP S/4HANA', 'SAP HANA', 'SAP ArchiveLink', 'Oracle', 'SQL', 'Agile'];
    if (/front.?end|react|ui|ux|web developer/i.test(t))
      return ['HTML', 'CSS', 'JavaScript', 'TypeScript', 'React', 'REST API', 'Git', 'Agile'];
    if (/full.?stack/i.test(t))
      return ['JavaScript', 'TypeScript', 'React', 'Node.js', 'Express.js', 'REST API', 'SQL', 'MongoDB', 'Git', 'Docker', 'Agile'];
    if (/back.?end|node|api\s+developer|server.?side/i.test(t))
      return ['Node.js', 'Python', 'REST API', 'SQL', 'PostgreSQL', 'Docker', 'Git', 'Agile'];
    if (/devops|cloud|infrastructure|sre|platform/i.test(t))
      return ['Docker', 'Kubernetes', 'AWS', 'CI/CD', 'Linux', 'Git', 'Terraform'];
    if (/data scientist|machine learning|ml engineer|ai engineer/i.test(t))
      return ['Python', 'SQL', 'Machine Learning', 'Data Analysis', 'Git', 'NumPy', 'Pandas'];
    if (/android|ios|mobile/i.test(t))
      return ['Android', 'Kotlin', 'REST API', 'Git', 'Agile'];
    if (/software engineer|software developer|programmer|developer/i.test(t))
      return ['JavaScript', 'REST API', 'SQL', 'Git', 'Agile', 'System Design', 'OOP'];
    return [];
  };

  const handleApplyLinkedInJob = (job) => {
    setParsedJobTable(job);
    setCompanySelect('Custom Company');
    setCustomCompany(job.company);
    setRoleSelect('Custom Role');
    setCustomRole(job.title);
    setExperienceLevel(job.experienceLevel || 'Mid-Level');

    // Always merge: text-detected skills + title-inferred technical skills
    const titleSkills = inferTitleSkills(job.title);
    const allSkills = Array.from(new Set([...job.requiredSkills, ...titleSkills]));

    // Build a rich job description so the backend detectSkills() always finds them
    const skillKeywords = allSkills.join(', ');
    const enrichedDesc =
      `${job.title} at ${job.company}\n` +
      `Location: ${job.location}\n` +
      `Required Skills: ${skillKeywords}\n\n` +
      `Responsibilities:\n${job.responsibilities.map(r => `• ${r}`).join('\n')}\n\n` +
      `Full Recruitment Description:\n${job.rawJobDescription}\n\n` +
      `Technical Requirements: ${skillKeywords}`;

    setJobDescription(enrichedDesc);
    setIsCustomJD(true);
    setShowCustomJD(true);
    setLinkedInModalOpen(false);
  };

  const handleFetchLinkedInData = async () => {
    if (!linkedInRawText.trim()) {
      alert('Please paste the LinkedIn job recruitment text.');
      return;
    }

    try {
      const response = await fetch('/api/resume/parse-linkedin-job', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawJobText: linkedInRawText
        })
      });

      const data = await response.json();
      if (data.success && data.job) {
        // Always enrich requiredSkills by also running client-side detection
        // on the raw text — this catches cases where the backend returned few skills
        const clientDetected = clientSkillExtractor.detectSkills(linkedInRawText);
        const merged = Array.from(new Set([...data.job.requiredSkills, ...clientDetected]));
        handleApplyLinkedInJob({ ...data.job, requiredSkills: merged });
      } else {
        throw new Error(data.error || 'Unable to parse LinkedIn job post');
      }
    } catch (err) {
      // Client-side fallback: detect skills directly from the pasted text
      const lines = linkedInRawText.trim().split('\n').filter(Boolean);
      const title = lines[0] || 'Software Engineer';
      const company = lines[1] || 'Target Company';
      // Run real skill detection on the pasted text instead of hardcoded list
      const detectedSkills = clientSkillExtractor.detectSkills(linkedInRawText);
      const fallbackJob = {
        title,
        company,
        location: 'Remote / Hybrid',
        experienceLevel: 'Mid-Level',
        requiredSkills: detectedSkills.length > 0
          ? detectedSkills
          : ['JavaScript', 'REST API', 'SQL', 'Git', 'Node.js'],
        responsibilities: [
          `Build high-scale web products for ${company}.`,
          'Collaborate on REST API services and responsive user interfaces.',
          'Optimize query and frontend performance metrics.'
        ],
        rawJobDescription: linkedInRawText
      };
      handleApplyLinkedInJob(fallbackJob);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (activeTab === 'upload' && !file && !resumeText.trim()) {
      alert('Please select or drop a candidate resume file (PDF, DOCX, TXT), or switch to the Paste Text tab.');
      return;
    }
    if (activeTab === 'text' && !resumeText.trim()) {
      alert('Please enter or paste your resume text.');
      return;
    }

    const formData = new FormData();
    if (activeTab === 'upload' && file) {
      formData.append('resumeFile', file);
      // Also attach any extracted or candidate text as fallback
      if (resumeText && resumeText.trim()) {
        formData.append('resumeText', resumeText);
      }
    } else {
      formData.append('resumeText', resumeText);
    }

    formData.append('targetCompany', effectiveCompany);
    formData.append('targetRole', effectiveRole);
    formData.append('experienceLevel', experienceLevel);
    formData.append('jobDescription', jobDescription);
    formData.append('studyPlanMode', studyPlanMode);

    onParse(formData);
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
              <span>Load Sample (Google SDE)</span>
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
                      <td className="p-2 font-semibold text-white">{parsedJobTable.title}</td>
                      <td className="p-2 text-indigo-300">{parsedJobTable.company}</td>
                      <td className="p-2 text-slate-300">{parsedJobTable.location}</td>
                      <td className="p-2 text-slate-300">{parsedJobTable.experienceLevel}</td>
                      <td className="p-2">
                        <div className="flex flex-wrap gap-1">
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
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                {EXPERIENCE_LEVELS.map((lvl) => (
                  <option key={lvl.value} value={lvl.value}>
                    {lvl.label}
                  </option>
                ))}
              </select>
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
                      <span>📎 Upload JD File (.pdf, .txt)</span>
                      <input
                        type="file"
                        accept=".txt,.pdf"
                        onChange={handleJDFileUpload}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomJD(false);
                        setJobDescription(
                          getPresetJobDescription(effectiveCompany, effectiveRole, experienceLevel)
                        );
                      }}
                      className="text-slate-400 hover:text-rose-400 transition"
                      title="Reset back to standard company/role preset"
                    >
                      Reset to Default
                    </button>
                  </div>
                </div>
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
              2. Candidate Resume (PDF or Plain Text)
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
                Upload PDF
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
                accept=".pdf,.PDF,.docx,.doc,.txt,.rtf,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                onChange={handleFileChange}
                className="hidden"
                id="resume-file-input"
              />

              {file ? (
                <div className="space-y-3">
                  <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/30 mx-auto flex items-center justify-center text-emerald-400">
                    <FileCheck className="w-7 h-7" />
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold mb-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Resume Ready for Analysis & PII Redaction</span>
                    </div>
                    <p className="text-sm font-bold text-white flex items-center justify-center gap-2">
                      <span className="truncate max-w-md">{file.name}</span>
                      {fileSizeText && (
                        <span className="text-xs text-slate-400 font-normal">({fileSizeText})</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Click anywhere or drag & drop another file to replace • Layer 1 Privacy Shield active
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 transition"
                    >
                      Change File
                    </button>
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
                      Supports PDF, DOCX, TXT, RTF (Up to 10MB)
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Layer 1 Privacy Shield will automatically strip all PII and demographics
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                      className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Browse Files
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleLoadSample();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition"
                    >
                      Load Sample Resume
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
                  Load Sample (Google SWE)
                </button>
              </div>
              <textarea
                rows={7}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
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
            disabled={isLoading}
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
`Full Stack Engineer at Spotify
Location: New York, NY (Hybrid)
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
                    Paste Example Post
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={linkedInRawText}
                  onChange={(e) => setLinkedInRawText(e.target.value)}
                  placeholder="Paste the complete job post, title, company, requirements, and responsibilities from LinkedIn..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 font-mono placeholder-slate-500 focus:ring-2 focus:ring-blue-500 outline-none"
                />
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
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/20 transition flex items-center gap-1.5"
              >
                <Table className="w-3.5 h-3.5" />
                <span>Parse & Populate Job Table</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
