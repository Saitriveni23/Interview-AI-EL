# Interview AI EL — Adaptive Interview Preparation & Intelligence Platform 🚀

**Interview AI EL** is an end-to-end AI-powered career preparation platform designed to simulate realistic interviews, verify candidate resume claims, and provide continuous training loops toward interview readiness.

Powered by a **2-Layer Governance Architecture** (Privacy/Bias Redaction + Hallucination Checking), dynamic Gemini LLM integration, and fully deterministic offline fallbacks.

---

## 🌟 Core Feature Pillars

### 1. 🎭 Adaptive AI Interviewer
A dynamic interview simulator that adapts to answers instead of reciting static question scripts:
- **5 Interviewer Personas**:
  - `Friendly`: Supportive coach focused on encouraging candidates through constructive hints.
  - `Professional`: Standard benchmark evaluating communication, technical depth, and structured reasoning.
  - `Strict`: Demanding interviewer pressing for exact definitions, precision, and zero hand-waving.
  - `Senior Engineer`: Architecture and scale focus; challenges trade-offs, concurrency, and failure modes.
  - `High-Pressure`: Rapid stress testing that evaluates poise under intense scrutiny.
- **Dynamic Difficulty Adaptation**: Real-time escalation across 4 tiers (`Beginner` → `Intermediate` → `Advanced` → `Staff`).
- **Live Answer Quality Assessment**: Real-time classification of answers (`Strong & Detailed`, `Vague`, `Incomplete`, `Incorrect`).
- **Contextual Follow-Up Generation**: Automatically challenges technical decisions, presses for metrics, or requests trade-off justification.
- **🎙️ Voice & Real-Time Mode**: Web Speech API speech-to-text dictation, filler word counter (`um`, `uh`, `like`), pacing countdown timer, and text-to-speech question reading.
- **💻 In-Browser Code Sandbox**: Interactive execution sandbox for algorithmic and DSA challenges with multi-language selector and built-in unit tests.

---

### 2. 🛡️ Resume Defense & Cross-Examination
An AI system that interrogates bullet points written on candidate resumes:
- **Claim Extraction**: Extracts quantifiable percentage metrics, throughput numbers, team leadership, architecture decisions, and financial impacts.
- **Cross-Examination Interrogation**: Probes the baseline measurement, individual contribution, edge cases, and technical trade-offs.
- **Rubric-Based Defense Evaluation**: Scores defense responses across Methodology, Ownership, Metrics Validation, and Trade-off Awareness.
- **🔍 GitHub Project Verifier**: Scans public GitHub repositories to verify claimed projects, check commit recency, stars, and language distribution.
- **🏢 Company-Specific Defense**: Seven built-in style profiles (Google, Amazon, Microsoft, Meta, Apple, Netflix, Startup — general summaries, not official question lists) **plus a Custom option**: enter any company's name and a description and get questions written from exactly that text and from your own resume claims. See [Custom company defense](#-custom-company-defense).
- **📄 Zero-Dependency PDF Export**: One-click print-optimized PDF generation for the Resume Defense Verification Report.

---

### 3. 🧠 Interview Intelligence Dashboard & Training Loop
A longitudinal readiness tracking system that identifies weaknesses and closes skill gaps:
- **6-Axis Competency Radar**: SVG radar chart tracking `Technical Knowledge`, `Communication`, `Problem Solving`, `Coding`, `System Design`, and `Behavioral`.
- **Composite Readiness Score**: Weighted 0–100 score categorizing candidates into `Offer Ready`, `Competitive`, or `Developing`.
- **Targeted Practice Drills**: Automatically synthesized training drills focusing on lowest-scoring competencies and identified resume delta gaps.
- **📈 Week-over-Week Score Trends**: Multi-line SVG chart tracking readiness and communication scores across sessions.
- **🔥 Heatmap & Streak Tracking**: 12+ technical topic proficiency heatmap, practice streaks, and achievement badges.
- **⏪ Session Replay & Markdown Export**: Chronological replay of previous interview Q&As with full rubric scoring and Markdown download.

---

### 4. 🔗 Job Description Intelligence & Integrations
- **JD Importer**: paste text or upload a PDF / DOCX / RTF / TXT / MD job post. The text is validated (at least 15 words), parsed for role, company, required and preferred skills, the seniority it asks for, remote policy and salary, and shown with a clear "read N skills from M words" confirmation. Fields that are not in the text are shown as *not found*, never guessed.
- **Resume Match**: skills overlap with your analysed resume (required skills count double). With a target seniority set, the score is **80% skills + 20% seniority alignment**; without one it is skills only. The calculation is printed under the score.
- **Interview questions for the posting**: the **Generate questions** button sends the posting to Gemini (server-side) and shows progress, the model used, or a specific error (no key, invalid key, quota, server down). Only after a failure can you choose the generic offline question bank, which is labelled as *not written for this posting*.
- **CareerOps Studio**: scores a pasted posting against your resume (`1 + 4 × fit` on a 1–5 scale, with the breakdown), drafts a cover letter from the posting and your resume (visible `[placeholders]` instead of invented achievements), and lists "who to contact" only from names and emails written in the posting.
- **Export to Notion & Google Docs**: Generates formatted study plans and session summaries.
- **🏆 Leaderboard**: ranks real, signed-in accounts that opted in and have a completed, evaluated interview. Names are shown as "First L.". With no qualifying accounts it shows an empty state — never sample people.

---

---

## 🛡️ 2-Layer Governance Architecture

### Layer 1: Bias Filter & Privacy Shield (Demographic & PII Redaction)
Automatically redacts data points that could introduce non-merit discrimination or privacy exposure:
- **Demographic Information**: Skin colour / appearance, age, graduation year, gender/pronouns, native place, religion, caste, marital status.
- **Personally Identifiable Information (PII)**: Candidate name, email, phone number, address, social URLs.

### Layer 2: Hallucination & Factuality Checker
Cross-references candidate claims against uploaded resume text and validates technical accuracy.

---

## 💻 Tech Stack

- **Frontend**: React 19, Vite 8, Tailwind CSS, Lucide Icons, Web Speech API, Web Audio API
- **Backend**: Node.js (ESM), Express.js, Multer, `pdf-parse`, Mongoose
- **AI / LLM**: `@google/genai` (Gemini Flash & Pro) with deterministic offline fallback
- **Storage**: MongoDB when `MONGODB_URI` is set; otherwise a local file store in `.data/`; otherwise memory (see [Accounts and data](#-accounts-and-data))
- **Testing**: Node.js built-in test runner (`node --test`) — 217 automated tests

---

## 🛠️ Getting Started

### Prerequisites
- Node.js 18+ (tested on Node.js 20+)
- npm 9+

### 1. Clone & Install
```bash
git clone https://github.com/Saitriveni23/Interview-AI-EL.git
cd Interview-AI-EL
npm install
```

### 2. Configure Environment
Create a `.env` file in the project root (it is git-ignored; never commit it):
```env
PORT=5001
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=
AUTH_SECRET=a_long_random_string_of_at_least_16_characters
MONGODB_URI=mongodb://localhost:27017/interview-ai
DATA_DIR=
```

| Variable | Required? | What it does |
|---|---|---|
| `GEMINI_API_KEY` | For AI features | Enables Gemini-written interview questions, JD questions, company questions, answer evaluation and defense grading. Read only on the server; never sent to the browser. Without it, those features show a specific error, and where an offline estimate exists it is labelled as one. |
| `GEMINI_MODEL` | No | Your preferred model, tried first. Otherwise a built-in fallback chain is used. |
| `AUTH_SECRET` | **Yes in production** | Signs login tokens (16+ characters). On Vercel/production set it explicitly. In local development, if unset, a random secret is saved to `<DATA_DIR>/.auth-secret`. |
| `MONGODB_URI` | No | Stores accounts and progress in MongoDB. If unset or unreachable the app falls back to the local file store. |
| `DATA_DIR` | No | Folder for the local file store (default `./.data`; the system temp folder on Vercel, where it does not persist). |
| `PORT` | No | API port (default 5001). |

`GET /api/status` reports, without exposing any secret, whether Gemini is configured, where data is stored and whether the signing secret is persistent.

### 3. Run Automated Tests
```bash
npm test
# Runs 217 automated tests: the original suite plus accounts, extraction, seniority,
# CareerOps, JD importer, company-defense and video-analysis tests
```

### 4. Run Development Servers
```bash
# Terminal 1: Backend Server (runs on http://localhost:5001)
npm run server

# Terminal 2: Frontend Client (runs on http://localhost:3000)
npm run dev
```

### 5. Production Build
```bash
npm run build
# Compiles optimized client bundle into dist/ with code-splitting
```

---

## 👤 Accounts and data

- **Sign up / sign in** from the sidebar. Passwords are hashed with scrypt and a per-password salt; the plaintext is never stored or logged. A wrong password is rejected, and signing in with an unknown email does **not** create an account (create one explicitly). Accounts created by earlier versions (base64 credentials) can still sign in once and are upgraded to a real hash automatically.
- **Per-user isolation**: every document is stored under the signed-in user's id; the browser keys all saved data by identity too, so switching accounts never shows another person's resume, sessions or reports.
- **Storage**: MongoDB if `MONGODB_URI` connects, otherwise `./.data` files, otherwise memory. Signed-out use keeps data only in that browser.
- **Leaderboard**: built on the server from each account's own completed interviews. A row needs a real account, the "Show me on the leaderboard" setting left on (Settings → Preferences), and at least one completed, evaluated interview. Only "First L.", target role and score are shown.
  An interview graded by the offline estimate (used when Gemini is unavailable) still counts, but its row carries an **est.** badge and a footnote, because it only measures answer length and keywords.
  *Limitation:* scores are recorded by the client and synced to the server, so a determined user could tamper with their own score; it is a practice ranking, not a verified one.

## 📄 Supported upload formats (resume and job description)

| Format | Notes |
|---|---|
| PDF | Text-based PDFs only. Scans/images have no selectable text and are rejected with an explanation — **OCR is not supported**. Password-protected PDFs are rejected. |
| DOCX | Body text is read; DOCX is decoded in the browser or on the server. |
| RTF | Control words, fonts and colour tables are stripped. |
| TXT / MD | Read as UTF-8 (BOM and UTF-16 detected). |

Not supported: legacy `.doc` (save as DOCX or PDF), images, archives. Limits: 10 MB per file; a resume needs at least 30 words and a job description at least 15; text beyond 100,000 characters is truncated with a warning. After a file is read you see the word count and can review the extracted text before analysis. Analysis only ever uses text that was really read — no placeholder resume is invented. Pasting text works for every format.

## 🎯 Target seniority

Pick one of the five bands (Entry, Junior, Mid, Senior, Staff) or **Custom**: type a title ("Tech Lead") and/or years of experience. Years beat the title; a title that cannot be mapped is reported as *not used* instead of being guessed. The one setting is shared by the uploader, JD importer, CareerOps and the skills view, and is saved with your account.

## 🏢 Custom company defense

Resume Defense → **Company-Specific Defense** → **Custom**: enter the company name and a description (at least 8 words: what it does, values, tech, how it interviews) and optionally the role. Questions are written by Gemini from *that text* (and your resume claims, when a resume is analysed); the prompt forbids adding facts about the company. Missing name or description is explained inline. If Gemini is unavailable you get the reason, and may choose to build simpler questions offline from keywords in your description (labelled as such).

## 🧪 What is computed, what is an estimate

- Scores shown as *offline estimate* come from transparent heuristics (they cannot verify correctness and are capped).
- Skills are matched **by name** against a built-in list (plus phrases such as "experience with X"). A tool the list does not know is not seen in a posting or a resume, and matching does not judge how well you know a skill. Treat gap lists as a checklist to review, not a verdict.
- The video coach reads the camera with a rough pixel check (brightness and where face-coloured pixels sit); it is not gaze or posture tracking. Until the camera is on, and whenever no face-like region is found, its scores show "Not measured" instead of a number.
- "Not assessed" / "—" means there was nothing to score (no resume, no skills in the posting, no answered claim); no baseline number is substituted.
- Built-in role/company templates and the fictional example postings are labelled as examples and are never saved to history, the tracker or the leaderboard.

---

## 📁 Project Architecture

```
interview-ai/
├── api/                       # Vercel serverless entry point
├── dist/                      # Production client build
├── src/
│   ├── components/
│   │   ├── AnswerEvaluationCard.jsx  # Rubric scoring & evaluation display
│   │   ├── AuthModal.jsx             # User authentication modal
│   │   ├── CodeSandbox.jsx           # In-browser DSA code runner
│   │   ├── CompanyDefenseMode.jsx    # Built-in styles + custom company prep
│   │   ├── Dashboard.jsx             # Primary analytics & performance dashboard
│   │   ├── GitHubVerifier.jsx        # GitHub repository & claim verification
│   │   ├── Header.jsx                # Navigation header
│   │   ├── IntelligenceDashboard.jsx # 6-axis radar & training loop
│   │   ├── InterviewPanel.jsx        # Adaptive interview arena
│   │   ├── JDParserView.jsx          # JD importer: upload/paste, match, question generation
│   │   ├── CareerOpsStudio.jsx       # Job-fit scoring, cover letter, contacts
│   │   ├── SeniorityPicker.jsx       # Standard + custom seniority input
│   │   ├── LeaderboardView.jsx       # Real, opted-in accounts only
│   │   ├── NotionExport.jsx          # Study plan export templates
│   │   ├── RedactionViewer.jsx       # PII redaction audit view
│   │   ├── ResumeDefenseView.jsx     # Resume cross-examination simulator
│   │   ├── ResumeUploader.jsx        # PDF / DOCX / RTF / text resume ingestion
│   │   ├── SessionReplay.jsx         # Historical session replay
│   │   ├── Settings.jsx              # Application settings
│   │   ├── Sidebar.jsx               # Navigation drawer
│   │   ├── SkillParserView.jsx       # Skill gap matrix
│   │   ├── StreakTracker.jsx         # Daily practice streak & XP badges
│   │   └── VoiceInterviewMode.jsx    # Voice interview mode with filler detection
│   ├── data/                         # Company role presets & study materials
│   ├── db/
│   │   ├── mongo.js                  # MongoDB connection & state
│   │   └── store.js                  # Per-user store: MongoDB | local files | memory
│   ├── middleware/                   # IP-based rate limiter middleware
│   ├── routes/                       # Express API routes
│   └── services/                     # Business logic, LLM, redaction, defense & voice
├── test/
│   ├── suite.test.js                 # Original 114 tests (two updated to the honest behaviour)
│   ├── accounts.test.js              # Accounts, passwords, isolation, leaderboard rows
│   ├── extraction.test.js            # Upload formats and error states
│   ├── seniority.test.js             # Standard and custom seniority
│   ├── careerops.test.js             # Job-fit score, contacts, cover letter, gaps
│   ├── jd-importer.test.js           # JD parsing, match, Generate flow, LinkedIn parser
│   ├── company-defense.test.js       # Custom company validation and grounding
│   └── video-analysis.test.js        # Video coach reports "not measured" instead of default scores
├── vercel.json                       # Vercel deployment & rewrite config
└── vite.config.js                    # Vite bundler & manual chunk splitting
```

---

## 📜 License
MIT
