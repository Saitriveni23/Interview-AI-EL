import { Router } from 'express';
import { ensureStoreReady } from '../db/store.js';
import { getAuthSecretInfo } from '../services/auth.js';
import { getModelChain, isGeminiConfigured } from '../services/geminiClient.js';

const router = Router();

/**
 * Honest, secret-free description of what this server can do right now.
 * The UI uses it to say plainly whether AI features and saved accounts are really available.
 */
router.get('/', async (_req, res) => {
  try {
    const store = await ensureStoreReady();
    const secret = getAuthSecretInfo();
    res.json({
      success: true,
      ai: { provider: 'gemini', configured: isGeminiConfigured(), models: getModelChain() },
      storage: store.status(),
      auth: { tokensSurviveRestart: secret.persistent },
      time: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Status unavailable.' });
  }
});

export default router;
