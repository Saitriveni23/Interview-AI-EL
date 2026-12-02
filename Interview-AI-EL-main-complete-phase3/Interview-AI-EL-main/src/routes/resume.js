import { Router } from 'express';
import multer from 'multer';
import { extractUploadedDocument, ExtractionError } from '../services/documentExtractor.js';
import { assertUsableText, normalizeText } from '../services/documentText.js';
import { ResumeRedactor } from '../services/redactor.js';
import { SkillExtractor } from '../services/skillExtractor.js';
import { LLMService } from '../services/llmService.js';
import { generateGeminiQuestions } from '../services/geminiService.js';
import { evaluateInterview } from '../services/interviewEvaluationService.js';
import { generateJdQuestions, JdQuestionInputError } from '../services/jdQuestionService.js';
import { generateCompanyQuestions, CompanyInputError } from '../services/companyQuestionService.js';
import { GeminiError } from '../services/geminiClient.js';
import { getPresetJobDescription } from '../data/companyRolePresets.js';
import { parseLinkedInJob, JobParseError } from '../services/linkedInService.js';
import { CandidateSession, LinkedInJob, InterviewEvaluation, isDBConnected } from '../db/mongo.js';
import accountRoutes from './account.js';
import {
  generateAdaptiveQuestion,
  generateContextualFollowUp,
  analyzeAnswerQuality,
  calculateNextDifficulty,
  INTERVIEW_PERSONALITIES,
  INTERVIEW_TYPES,
  DIFFICULTY_LEVELS
} from '../services/adaptiveInterviewerService.js';
import {
  extractResumeClaims,
  evaluateDefenseResponse,
  generateResumeDefenseReport
} from '../services/resumeDefenseService.js';
import {
  calculateIntelligenceMetrics,
  generateTargetedPracticeDrills
} from '../services/interviewIntelligenceService.js';
import { evaluateAnswerWithLLM } from '../services/llmScoringService.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024
  }
});

const redactor = new ResumeRedactor();
const skillExtractor = new SkillExtractor();
const llmService = new LLMService();

// ==========================================
// 0. ACCOUNTS, PER-USER PROGRESS, LEADERBOARD, SESSIONS
//    (/auth/*, /user/data, /leaderboard, /sessions/* live in ./account.js)
// ==========================================
router.use('/', accountRoutes);

// ==========================================
// 1. RESUME UPLOAD AND SKILL ANALYSIS
// ==========================================

/**
 * Runs multer for a single file and turns its errors (too large, unexpected field) into the
 * same JSON error shape as everything else, instead of Express's default HTML error page.
 */
function singleUpload(field) {
  const handler = upload.single(field);
  return (req, res, next) => {
    handler(req, res, (err) => {
      if (!err) return next();
      const tooLarge = err.code === 'LIMIT_FILE_SIZE';
      return res.status(tooLarge ? 413 : 400).json({
        success: false,
        code: tooLarge ? 'TOO_LARGE' : 'UPLOAD_ERROR',
        error: tooLarge ? 'This file is larger than the 10 MB limit.' : `The upload could not be read: ${err.message}`
      });
    });
  };
}

function sendExtractionError(res, err) {
  if (err instanceof ExtractionError) {
    return res.status(err.status || 422).json({ success: false, code: err.code, error: err.message });
  }
  console.error('Document extraction error:', err?.message || err);
  return res.status(500).json({ success: false, code: 'EXTRACTION_FAILED', error: 'The file could not be read. Try another file, or paste the text instead.' });
}

// Reads a resume (or, with ?kind=jd, a job-description) file and returns the text that will be
// analysed, so the user can check it before anything is generated from it.
router.post('/extract-text', singleUpload('resumeFile'), async (req, res) => {
  const isJd = req.query.kind === 'jd';
  if (!req.file) {
    return res.status(400).json({ success: false, code: 'NO_FILE', error: `Choose a ${isJd ? 'job description' : 'resume'} file to upload.` });
  }
  try {
    const result = await extractUploadedDocument(req.file, isJd ? { what: 'job description', minWords: 15 } : { what: 'resume' });
    return res.json({
      success: true,
      fileName: req.file.originalname,
      fileSize: req.file.size,
      format: result.format,
      words: result.words,
      chars: result.chars,
      truncated: result.truncated,
      warnings: result.warnings,
      text: result.text
    });
  } catch (err) {
    return sendExtractionError(res, err);
  }
});

router.post(
  '/parse-and-redact',
  singleUpload('resumeFile'),
  async (req, res) => {
    try {
      let rawText = typeof req.body.resumeText === 'string' ? req.body.resumeText : '';
      const targetCompany = (req.body.targetCompany || 'Target Tech Company').trim();
      const targetRole = (req.body.targetRole || 'Full Stack Developer').trim();
      // No silent default: if the user chose no seniority it stays empty and is reported as "not set".
      const experienceLevel = String(req.body.experienceLevel || '').trim();
      let jobDescription = req.body.jobDescription || '';

      // Analysis is based only on text that was really read from the resume. If a file was sent
      // with no text, it is extracted here; if neither yields text, the request fails clearly
      // (no placeholder resume is invented).
      if (req.file && !rawText.trim()) {
        try {
          rawText = (await extractUploadedDocument(req.file, { what: 'resume' })).text;
        } catch (err) {
          return sendExtractionError(res, err);
        }
      }
      try {
        assertUsableText(normalizeText(rawText), { what: 'resume text' });
      } catch (err) {
        return sendExtractionError(res, err);
      }
      rawText = normalizeText(rawText);

      // When no job description was supplied, fall back to the company/role preset, and say so.
      let jobDescriptionSource = 'provided';
      if (!jobDescription.trim()) {
        // The preset template needs some level to pick its skill list; this is labelled 'preset' for the UI.
        jobDescription = getPresetJobDescription(targetCompany, targetRole, experienceLevel || 'Mid-Level (3-5 yrs)');
        jobDescriptionSource = 'preset';
      }

      const redactionResult = redactor.redact(rawText);

      const candidateProfile = skillExtractor.extract(
        redactionResult.redactedText
      );

      const deltaAnalysis = skillExtractor.calculateDelta(
        candidateProfile.skills,
        jobDescription
      );

      const targetInfo = {
        company: targetCompany,
        role: targetRole,
        experienceLevel
      };

      // Generate personalized study plan targeting the company and role
      const planMode = req.body.studyPlanMode || 'gemini'; // 'gemini' | 'fixed'
      const studyPlan = await llmService.generateStudyPlan(
        candidateProfile,
        deltaAnalysis,
        4,
        10,
        targetInfo,
        planMode
      );

      // Asynchronously persist to MongoDB if connected
      const sessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      if (isDBConnected()) {
        try {
          await CandidateSession.create({
            sessionId,
            targetCompany,
            targetRole,
            experienceLevel: experienceLevel || 'Not specified',
            extractedSkills: candidateProfile.skills || [],
            matchingSkills: deltaAnalysis.matchingSkills || [],
            missingSkills: deltaAnalysis.missingSkills || [],
            matchPercentage: deltaAnalysis.matchPercentage,
            totalRedactions: redactionResult.stats?.totalRedactions || 0,
            redactionTypes: (redactionResult.auditLog || []).map(a => a.type),
            studyPlan
          });
        } catch (dbErr) {
          console.warn('MongoDB session save warning (non-blocking):', dbErr.message);
        }
      }

      return res.json({
        success: true,
        sessionId,
        dbStatus: isDBConnected() ? 'MongoDB Active' : 'Offline / Resilient Edge Mode',
        targetInfo,
        jobDescriptionSource,
        originalText: rawText,
        redactedText: redactionResult.redactedText,
        auditLog: redactionResult.auditLog,
        stats: redactionResult.stats,
        candidateProfile,
        deltaAnalysis: {
          ...deltaAnalysis,
          targetCompany,
          targetRole,
          experienceLevel
        },
        studyPlan,
        processedAt: new Date().toISOString()
      });

    } catch (error) {
      console.error('Resume processing error:', error);

      return res.status(500).json({
        success: false,
        error: 'Failed to process resume: ' + error.message
      });
    }
  }
);

// ==========================================
// 2. LINKEDIN JOB RECRUITMENT IMPORT & TABLE MATCHING
// ==========================================

router.post('/parse-linkedin-job', async (req, res) => {
  try {
    const { rawJobText, sourceUrl } = req.body;

    if (!rawJobText || !rawJobText.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Please paste a LinkedIn job recruitment post or text.'
      });
    }

    const jobData = parseLinkedInJob(rawJobText, sourceUrl);

    // Keep a copy only when the posting identified itself (the stored model requires both).
    if (isDBConnected() && jobData.title && jobData.company) {
      try {
        await LinkedInJob.create({
          jobId: jobData.jobId,
          title: jobData.title,
          company: jobData.company,
          location: jobData.location || undefined,
          experienceLevel: jobData.experienceLevel || undefined,
          sourceUrl: jobData.sourceUrl,
          rawJobDescription: jobData.rawJobDescription,
          requiredSkills: jobData.requiredSkills,
          responsibilities: jobData.responsibilities
        });
      } catch (dbErr) {
        console.warn('MongoDB job save warning (non-blocking):', dbErr.message);
      }
    }

    return res.json({
      success: true,
      job: jobData,
      dbStatus: isDBConnected() ? 'MongoDB Stored' : 'In-Memory / Edge Mode'
    });

  } catch (error) {
    if (error instanceof JobParseError) {
      return res.status(422).json({ success: false, code: error.code, error: error.message });
    }
    console.error('LinkedIn job parsing error:', error);
    return res.status(500).json({
      success: false,
      error: 'The job post could not be parsed. Paste the text into the job description box instead.'
    });
  }
});

// ==========================================
// 3. GENERATE PERSONALIZED STUDY PLAN
// ==========================================

router.post('/generate-study-plan', async (req, res) => {
  try {
    const {
      candidateProfile,
      deltaAnalysis,
      preferredStudyWeeks,
      weeklyStudyHours,
      targetInfo
    } = req.body;

    if (
      !candidateProfile ||
      !deltaAnalysis ||
      !Array.isArray(candidateProfile.skills) ||
      !Array.isArray(deltaAnalysis.missingSkills)
    ) {
      return res.status(400).json({
        success: false,
        error: 'Candidate profile or skill-gap analysis is missing.'
      });
    }

    const selectedWeeks = Number(preferredStudyWeeks);
    const hoursPerWeek = Number(weeklyStudyHours);

    if (
      !Number.isInteger(selectedWeeks) ||
      selectedWeeks < 1 ||
      selectedWeeks > 52
    ) {
      return res.status(400).json({
        success: false,
        error: 'Preparation duration must be between 1 and 52 weeks.'
      });
    }

    if (
      !Number.isFinite(hoursPerWeek) ||
      hoursPerWeek < 1 ||
      hoursPerWeek > 80
    ) {
      return res.status(400).json({
        success: false,
        error: 'Weekly study hours must be between 1 and 80.'
      });
    }

    const planMode = req.body.studyPlanMode || 'gemini'; // 'gemini' | 'fixed'
    const studyPlan = await llmService.generateStudyPlan(
      candidateProfile,
      deltaAnalysis,
      selectedWeeks,
      hoursPerWeek,
      targetInfo,
      planMode
    );

    return res.json({
      success: true,
      studyPlan
    });

  } catch (error) {
    console.error('Study plan generation error:', error);

    return res.status(500).json({
      success: false,
      error: 'Unable to generate study plan: ' + error.message
    });
  }
});

// ==========================================
// 3. LAYER 2: RESUME CLAIM VERIFICATION
// ==========================================

router.post('/verify-factuality', async (req, res) => {
  try {
    const { claim, redactedResumeText } = req.body;

    if (
      typeof claim !== 'string' ||
      !claim.trim() ||
      typeof redactedResumeText !== 'string' ||
      !redactedResumeText.trim()
    ) {
      return res.status(400).json({
        success: false,
        error: 'Missing claim or redactedResumeText parameters.'
      });
    }

    const verification = await llmService.verifyClaimAgainstResume(
      claim,
      redactedResumeText
    );

    return res.json({
      success: true,
      verification
    });

  } catch (error) {
    console.error('Factuality verification error:', error);

    return res.status(500).json({
      success: false,
      error: 'Factuality check failed: ' + error.message
    });
  }
});

// ==========================================
// 4. GEMINI INTERVIEW QUESTION GENERATION
// ==========================================

router.post('/generate-questions', async (req, res) => {
  try {
    const { skills } = req.body;

    if (!Array.isArray(skills) || skills.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Please provide candidate skills.'
      });
    }

    const questions = await generateGeminiQuestions(skills);

    return res.json({
      success: true,
      source: 'gemini',
      questions
    });

  } catch (error) {
    console.error('Gemini question generation error:', error?.message || error);

    // A missing key is a configuration state, not a server fault: say so (the client then uses its local bank).
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        success: false,
        code: 'NO_API_KEY',
        error: 'Gemini is not configured: GEMINI_API_KEY is missing from the server environment (.env).'
      });
    }
    return res.status(500).json({
      success: false,
      error: 'Unable to generate interview questions.'
    });
  }
});

// Questions written from one pasted job description (JD Importer). Needs GEMINI_API_KEY; when it is
// missing or Gemini fails, the response says exactly why so the UI can show it.
const GEMINI_HTTP_STATUS = { NO_API_KEY: 503, INVALID_KEY: 502, QUOTA: 429, MODEL_UNAVAILABLE: 502, BAD_RESPONSE: 502, NETWORK: 502, UNKNOWN: 502 };

router.post('/jd-questions', async (req, res) => {
  try {
    const result = await generateJdQuestions(req.body || {});
    return res.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof JdQuestionInputError) {
      return res.status(400).json({ success: false, code: error.code, error: error.message });
    }
    if (error instanceof GeminiError) {
      return res.status(GEMINI_HTTP_STATUS[error.code] || 502).json({ success: false, code: error.code, error: error.message });
    }
    console.error('JD question generation error:', error?.message || error);
    return res.status(500).json({ success: false, code: 'UNKNOWN', error: 'Questions could not be generated right now.' });
  }
});

router.post('/company-questions', async (req, res) => {
  try {
    const result = await generateCompanyQuestions(req.body || {});
    return res.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof CompanyInputError) {
      return res.status(400).json({ success: false, code: error.code, error: error.message, fields: error.fields });
    }
    if (error instanceof GeminiError) {
      return res.status(GEMINI_HTTP_STATUS[error.code] || 502).json({ success: false, code: error.code, error: error.message });
    }
    console.error('Company question generation error:', error?.message || error);
    return res.status(500).json({ success: false, code: 'UNKNOWN', error: 'Questions could not be generated right now.' });
  }
});

// ==========================================
// 5. AI INTERVIEW EVALUATION
// ==========================================

router.post('/evaluate-interview', async (req, res) => {
  try {
    const {
      answers,
      redactedResumeText = ''
    } = req.body;

    if (
      !Array.isArray(answers) ||
      answers.length === 0
    ) {
      return res.status(400).json({
        success: false,
        error: 'Interview answers are required.'
      });
    }

    const validAnswers = answers.every(
      item =>
        item &&
        typeof item.question === 'string' &&
        item.question.trim() &&
        typeof item.answer === 'string' &&
        item.answer.trim() &&
        [
          'Technical',
          'Behavioral',
          'Situational',
          'Resume-Based',
          'System Design',
          'HR'
        ].includes(
          item.category
        )
    );

    if (!validAnswers) {
      return res.status(400).json({
        success: false,
        error: 'Interview answers contain missing or invalid information.'
      });
    }

    const evaluation = await evaluateInterview({
      answers,
      redactedResumeText,
      llmService
    });

    // Save evaluation to MongoDB if connected
    if (isDBConnected() && evaluation?.overallScore != null) {
      try {
        await InterviewEvaluation.create({
          sessionId: req.body.sessionId || `eval_${Date.now()}`,
          overallScore: evaluation.overallScore,
          categoryScores: evaluation.categoryScores || {},
          questionEvaluations: evaluation.questionEvaluations || [],
          strengths: evaluation.strengths || [],
          improvementAreas: evaluation.improvementAreas || [],
          recommendations: evaluation.recommendations || [],
          source: evaluation.source || 'ai'
        });
      } catch (dbErr) {
        console.warn('MongoDB evaluation save warning (non-blocking):', dbErr.message);
      }
    }

    return res.json({
      success: true,
      evaluation,
      dbStatus: isDBConnected() ? 'MongoDB Saved' : 'In-Memory / Client Saved'
    });

  } catch (error) {
    console.error('Interview evaluation error:', error);

    return res.status(500).json({
      success: false,
      error: 'Unable to evaluate interview answers.'
    });
  }
});

// ==========================================
// 6. ADAPTIVE INTERVIEWER ENDPOINTS
// ==========================================

router.post('/adaptive-question', async (req, res) => {
  try {
    const {
      category = 'Technical',
      difficulty = 'Intermediate',
      personality = 'professional',
      previousQuestion = '',
      previousAnswer = '',
      candidateSkills = [],
      targetInfo = {},
      usedQuestions = []
    } = req.body;

    const result = await generateAdaptiveQuestion({
      category,
      currentDifficulty: difficulty,
      personality,
      previousQuestion,
      previousAnswer,
      candidateSkills,
      targetInfo,
      usedQuestions
    });

    return res.json({ success: true, ...result });
  } catch (error) {
    console.error('Adaptive question generation error:', error);
    return res.status(500).json({ success: false, error: 'Failed to generate adaptive question' });
  }
});

router.post('/adaptive-followup', async (req, res) => {
  try {
    const {
      question = '',
      answer = '',
      personality = 'professional',
      category = 'Technical'
    } = req.body;

    const followUp = await generateContextualFollowUp({
      question,
      answer,
      personality,
      category
    });

    const analysis = analyzeAnswerQuality(answer, question);
    const nextDifficulty = calculateNextDifficulty('Intermediate', analysis.quality);

    return res.json({
      success: true,
      followUp,
      analysis,
      nextDifficulty
    });
  } catch (error) {
    console.error('Follow-up generation error:', error);
    return res.status(500).json({ success: false, error: 'Failed to generate follow-up question' });
  }
});

// ==========================================
// 7. RESUME DEFENSE & CROSS-EXAMINATION
// ==========================================

router.post('/extract-claims', async (req, res) => {
  try {
    const { resumeText = '' } = req.body;
    const claims = extractResumeClaims(resumeText);
    return res.json({ success: true, claims });
  } catch (error) {
    console.error('Resume claims extraction error:', error);
    return res.status(500).json({ success: false, error: 'Failed to extract resume claims' });
  }
});

router.post('/defend-claim', async (req, res) => {
  try {
    const {
      claimText = '',
      challengeText = '',
      defenseText = '',
      targetRole = 'Software Engineer'
    } = req.body;

    const evaluation = await evaluateDefenseResponse({
      claimText,
      challengeText,
      defenseText,
      targetRole
    });

    return res.json({ success: true, evaluation });
  } catch (error) {
    console.error('Claim defense evaluation error:', error);
    return res.status(500).json({ success: false, error: 'Failed to evaluate defense' });
  }
});

router.post('/defense-report', (req, res) => {
  try {
    const { claims = [], targetInfo = {} } = req.body;
    const report = generateResumeDefenseReport(claims, targetInfo);
    return res.json({ success: true, report });
  } catch (error) {
    console.error('Defense report error:', error);
    return res.status(500).json({ success: false, error: 'Failed to generate defense report' });
  }
});

// ==========================================
// 8. INTERVIEW INTELLIGENCE DASHBOARD
// ==========================================

router.post('/intelligence-metrics', (req, res) => {
  try {
    const {
      sessions = [],
      interviewEvaluations = [],
      resumeDefenseReport = null,
      deltaAnalysis = null
    } = req.body;

    const metrics = calculateIntelligenceMetrics({
      sessions,
      interviewEvaluations,
      resumeDefenseReport,
      deltaAnalysis
    });

    const drills = generateTargetedPracticeDrills(metrics);

    return res.json({ success: true, metrics, drills });
  } catch (error) {
    console.error('Intelligence metrics calculation error:', error);
    return res.status(500).json({ success: false, error: 'Failed to calculate intelligence metrics' });
  }
});

// ==========================================
// 9. LLM ANSWER SCORING & EVALUATION
// ==========================================

router.post('/evaluate-answer-llm', async (req, res) => {
  try {
    const {
      question = '',
      answer = '',
      category = 'Technical',
      difficulty = 'Intermediate',
      personality = 'professional'
    } = req.body;

    const evaluation = await evaluateAnswerWithLLM({
      question,
      answer,
      category,
      difficulty,
      personality
    });

    return res.json({ success: true, evaluation });
  } catch (error) {
    console.error('LLM evaluation error:', error);
    return res.status(500).json({ success: false, error: 'Failed to evaluate answer with LLM' });
  }
});

export default router;