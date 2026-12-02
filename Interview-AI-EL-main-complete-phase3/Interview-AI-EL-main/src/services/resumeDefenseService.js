import { generateWithGemini, isGeminiConfigured } from './geminiClient.js';
import {
  extractResumeClaims,
  generateResumeDefenseReport,
  evaluateDefenseOffline,
  readDefenseOptions
} from './defenseEngine.js';

// Re-exported so existing server imports keep working. The browser imports defenseEngine.js directly.
export { extractResumeClaims, generateResumeDefenseReport, evaluateDefenseOffline };

/**
 * Evaluates a candidate's defense of a resume claim.
 * Non-answers are rejected without calling Gemini; real answers are graded by Gemini when it is
 * configured and available, otherwise by the capped offline estimate.
 */
export async function evaluateDefenseResponse(options = {}) {
  const { claimText, challengeText, targetRole } = readDefenseOptions(options);
  const cleanAns = readDefenseOptions(options).defenseText.trim();

  const offline = evaluateDefenseOffline(options);
  if (offline.status === 'struggled' && offline.score === 0) return offline; // not a real attempt

  // 2. Try Gemini evaluation if available
  if (isGeminiConfigured()) {
    try {
      const prompt = `
You are an expert technical interviewer cross-examining a candidate's resume claim.
Resume Claim: "${claimText}"
Role: ${targetRole}
Your Cross-Examination Challenge: "${challengeText}"
Candidate Defense Response: "${cleanAns}"

Evaluate whether the candidate defended their claim with technical depth, honesty, and concrete specifics.
Give no credit for generic statements, buzzwords, or text unrelated to the claim.
Return strictly valid JSON:
{
  "status": "defended" | "partially_defended" | "struggled",
  "score": 85, // 0 to 100
  "credibilityScore": 8.5, // 0.0 to 10.0
  "verdict": "One sentence summary verdict",
  "feedback": "Detailed evaluation of their defense",
  "coachingTip": "Actionable coaching on how to state this in an actual interview",
  "rubric": {
    "methodology": "Strong" | "Adequate" | "Weak",
    "ownership": "Clear Individual Ownership" | "Partial" | "Unclear",
    "metricsValidation": "Quantified & Verified" | "Needs Baseline" | "None",
    "tradeoffs": "Demonstrated" | "Implicit" | "None"
  },
  "strengths": ["string", "string"],
  "vulnerabilities": ["string"]
}
`;

      const { text } = await generateWithGemini({ prompt, json: true });
      const parsed = JSON.parse(text);
      const rawScore = Number.isFinite(Number(parsed?.score)) ? Number(parsed.score) : Number(parsed?.credibilityScore) * 10;
      if (parsed?.status && Number.isFinite(rawScore)) {
        const score = Math.max(0, Math.min(100, Math.round(rawScore)));
        return {
          status: parsed.status,
          score,
          credibilityScore: Math.round(score) / 10,
          verdict: parsed.verdict || 'Evaluation completed',
          feedback: parsed.feedback || '',
          coachingTip: parsed.coachingTip || '',
          rubric: parsed.rubric || {
            methodology: 'Not assessed',
            ownership: 'Not assessed',
            metricsValidation: 'Not assessed',
            tradeoffs: 'Not assessed'
          },
          strengths: parsed.strengths || [],
          vulnerabilities: parsed.vulnerabilities || [],
          source: 'gemini'
        };
      }
    } catch (err) {
      console.warn('Gemini defense evaluation unavailable, using the offline estimate:', err.code || err.message);
    }
  }

  return offline;
}
