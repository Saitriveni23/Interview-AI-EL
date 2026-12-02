// Local replay storage, separated by the existing account identity. Server-side ownership is a separate integration task.
function replayKey() {
  const user = JSON.parse(localStorage.getItem('interview-ai-current-user') || 'null');
  const identity = user?.id || user?.email?.trim().toLowerCase();
  return identity ? `interview-ai-assessment-replay-v1:${identity}` : null;
}
export function readAssessmentReplay() {
  try { const key = replayKey(); return key ? JSON.parse(localStorage.getItem(key) || 'null') : null; } catch { return null; }
}
export function saveAssessmentReplay(evaluation, targetInfo, answers) {
  const key = replayKey();
  if (!key) return false;
  const rows = evaluation?.questionEvaluations || [];
  const valid = evaluation?.status === 'completed' && evaluation.source === 'gemini' && rows.length === answers.length && rows.every((r,i) => r.question === answers[i].question && r.answer === answers[i].answer && Number.isFinite(r.score) && r.score >= 0 && r.score <= 10);
  const record = {date: new Date().toISOString(), targetRole: targetInfo?.role || 'Practice interview', company: targetInfo?.company || 'Not specified', questions: answers.map(a => a.question), answers: answers.map(a => a.answer), categories: answers.map(a => a.category), scores: answers.map((_,i) => valid ? Math.round(rows[i].score*10) : null), rubrics: answers.map((_,i) => valid ? rows[i].rubricBreakdown : [])};
  localStorage.setItem(key, JSON.stringify(record));
  return true;
}
