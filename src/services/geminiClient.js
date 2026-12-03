import { GoogleGenAI } from '@google/genai';

export function configuredGeminiKeys() {
  return [...new Set(['GEMINI_API_KEY', ...Array.from({length: 9}, (_, i) => `GEMINI_API_KEY_${i + 2}`)].map(name => process.env[name]?.trim()).filter(Boolean))];
}

// Rotate only for credential failures; quota and service errors are not bypassed.
export function createGeminiClient() {
  return { models: { async generateContent(options) {
    const keys = configuredGeminiKeys();
    if (!keys.length) throw new Error('Gemini API key is not configured.');
    for (let i = 0; i < keys.length; i++) {
      try {
        const response = await new GoogleGenAI({apiKey: keys[i]}).models.generateContent(options);
        if (!response.text?.trim()) throw new Error('Gemini returned an empty response.');
        return response;
      } catch (error) {
        const message = String(error?.message || '');
        const credentialFailure = Number(error?.status) === 401 || /API_KEY_INVALID|API key not valid|API key expired|API_KEY_EXPIRED/i.test(message);
        if (!credentialFailure || i === keys.length - 1) throw error;
      }
    }
  } } };
}
