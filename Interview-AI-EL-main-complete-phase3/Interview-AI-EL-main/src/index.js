import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import resumeRoutes from './routes/resume.js';
import statusRoutes from './routes/status.js';
import { connectDB, isDBConnected } from './db/mongo.js';
import { generalLimiter, aiLimiter } from './middleware/rateLimiter.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

// Connect to MongoDB before accepting requests so accounts always land in one place.
// If MongoDB is unreachable this gives up after ~3s and the server runs in local demo mode.
await connectDB();

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiters
app.use('/api', generalLimiter);
app.use('/api/resume/adaptive-question', aiLimiter);
app.use('/api/resume/evaluate-answer-llm', aiLimiter);
app.use('/api/resume/jd-questions', aiLimiter);
app.use('/api/resume/company-questions', aiLimiter);
app.use('/api/resume/defend-claim', aiLimiter);

// Health Check Endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ONLINE',
    service: 'Interview AI Core Engine',
    layer1Governance: 'ACTIVE (Bias & PII Shield)',
    layer2Governance: 'ACTIVE (Hallucination Checker)',
    database: isDBConnected() ? 'CONNECTED (MongoDB)' : 'OFFLINE / RESILIENT EDGE MODE',
    timestamp: new Date().toISOString()
  });
});

// API Routes
app.use('/api/status', statusRoutes);
app.use('/api/resume', resumeRoutes);

app.listen(PORT, () => {
  console.log(`Interview AI Backend Server running on http://localhost:${PORT}`);
});
