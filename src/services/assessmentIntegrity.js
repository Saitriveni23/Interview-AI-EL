// Conservative rejection of explicit non-answers; semantic relevance requires an evaluator.
export function isNonAnswer(answer) {
  const text = String(answer ?? '').trim().toLowerCase();
  if (!text) return true;
  const normalized = text.replace(/[.!?,]+$/g, '').trim();
  if (/^(?:i (?:do not|don't|dont) know|(?:don't|dont) know|no idea|idk|skip|pass|n\/?a|nothing|whatever|hello|hi|test|random|nonsense|blah|asdf\w*|qwerty\w*|xyz|abc)$/.test(normalized)) return true;
  if (/^(.)\1{3,}$/.test(normalized) || /^(\w{2,8})\1{2,}$/.test(normalized)) return true;
  const words = normalized.split(/\s+/);
  return words.length >= 3 && new Set(words).size === 1;
}
export function zeroAnswer() {
  return {score: 0, grade: 'F', feedback: 'No meaningful answer was provided.', strengths: [], improvements: ['Answer the question directly with relevant evidence.'], detectedIssues: ['Non-answer'], rubric: {clarity: 0, depth: 0, accuracy: 0, relevance: 0}, source: 'validation'};
}
export function validateSingleEvaluation(parsed, answer) {
  const keys = ['clarity', 'depth', 'accuracy', 'relevance'];
  if (!keys.every(k => typeof parsed?.rubric?.[k] === 'number' && Number.isFinite(parsed.rubric[k]) && parsed.rubric[k] >= 0 && parsed.rubric[k] <= 100)) throw new Error('Invalid rubric');
  if (parsed.rubric.relevance === 0) return {...zeroAnswer(), feedback: 'The response does not address the question.', source: 'gemini'};
  const rubric = Object.fromEntries(keys.map(k => [k, Math.round(parsed.rubric[k])]));
  const score = rubric.accuracy === 0 ? 0 : Math.round(rubric.clarity*.2 + rubric.depth*.3 + rubric.accuracy*.3 + rubric.relevance*.2);
  const strengths = score > 0 && Array.isArray(parsed.strengths) ? parsed.strengths.filter(s => typeof s?.claim === 'string' && typeof s?.evidence === 'string' && s.evidence.trim().length >= 5 && answer.toLowerCase().includes(s.evidence.trim().toLowerCase())).map(s => `${s.claim} (Answer: “${s.evidence}”)`) : [];
  return {score, rubric, strengths, grade: score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F'};
}
