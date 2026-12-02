import express from 'express';
import cors from 'cors';
import resumeRoutes from '../src/routes/resume.js';
import statusRoutes from '../src/routes/status.js';
import { generalLimiter, aiLimiter } from '../src/middleware/rateLimiter.js';
import { connectDB } from '../src/db/mongo.js';

const app = express();

// Serverless instances start cold: connect to MongoDB (when configured) before handling the
// first request, once per instance. Without MongoDB, accounts only live in the instance's
// temp directory — fine for a demo, not for production (the UI says so).
let dbReady = null;
app.use(async (_req, _res, next) => {
  if (process.env.MONGODB_URI) {
    dbReady = dbReady || connectDB();
    await dbReady;
  }
  next();
});

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use('/api', generalLimiter);
app.use('/api/resume/adaptive-question', aiLimiter);
app.use('/api/resume/evaluate-answer-llm', aiLimiter);
app.use('/api/resume/jd-questions', aiLimiter);
app.use('/api/resume/company-questions', aiLimiter);
app.use('/api/resume/defend-claim', aiLimiter);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ONLINE',
    service: 'Interview AI Core Engine (Vercel Serverless)',
    timestamp: new Date().toISOString()
  });
});

app.use('/api/status', statusRoutes);
app.use('/api/resume', resumeRoutes);

export default app;

