const fs = require('fs');
const crypto = require('crypto');
const { z } = require('zod');
const { GoogleGenAI } = require('@google/genai');
const { env } = require('../config/env');
const {
  OFFER_SYSTEM_INSTRUCTION,
  buildExtractionPrompt,
} = require('../prompts/offerExtraction.prompt');

// In-memory cache keyed by SHA-256 of the file buffer
const geminiCache = new Map(); // key: sha256 hex, value: { data, model, status }
const geminiClientCacheScopes = new WeakMap();
let nextGeminiClientCacheScope = 1;
const CACHE_MAX_SIZE = 500;

const nullableNumber = z.preprocess((val) => {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.-]/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}, z.number().nonnegative().nullable());

const geminiExtractionSchema = z.object({
  companyName: z.string().catch('').default(''),
  jobRole: z.string().catch('').default(''),
  ctc: nullableNumber,
  fixedSalary: nullableNumber,
  variableSalary: nullableNumber,
  joiningDate: z.string().catch('').default(''),
  location: z.string().catch('').default(''),
  hrName: z.string().catch('').default(''),
  hrEmail: z.string().catch('').default(''),
  offerId: z.string().catch('').default(''),
  signatory: z.string().catch('').default(''),
  paymentOrDepositDemands: z.boolean().default(false),
  paymentDemandDetails: z.string().catch('').default(''),
  urgencyLanguageDetected: z.boolean().default(false),
  formattingAnomaliesDetected: z.boolean().default(false),
  missingCompanyInfo: z.boolean().default(false),
  promptInjectionDetected: z.boolean().default(false),
  aiFraudIndicators: z.array(z.string()).default([]),
  summary: z.string().catch('').default(''),
});

function cleanJsonResponse(rawText) {
  let text = String(rawText || '').trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    text = fenced[1].trim();
  }
  return text;
}

function getGeminiClient(clientOverride) {
  if (clientOverride) return clientOverride;
  const apiKey =
    process.env.GEMINI_API_KEY !== undefined
      ? process.env.GEMINI_API_KEY
      : env.GEMINI_API_KEY;
  if (!apiKey || apiKey.startsWith('replace_with_')) {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

function getGeminiCacheScope(clientOverride) {
  if (!clientOverride) return 'configured';
  if (!geminiClientCacheScopes.has(clientOverride)) {
    geminiClientCacheScopes.set(clientOverride, nextGeminiClientCacheScope);
    nextGeminiClientCacheScope += 1;
  }
  return `override-${geminiClientCacheScopes.get(clientOverride)}`;
}

async function callModelOnce(client, modelName, base64Data, mimeType, retryHint = '') {
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Gemini request timed out after 30s')), 30000)
  );

  const response = await Promise.race([
    client.models.generateContent({
      model: modelName,
      contents: [
        {
          role: 'user',
          parts: [
            { text: buildExtractionPrompt({ retryHint }) },
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
          ],
        },
      ],
      config: {
        systemInstruction: OFFER_SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    }),
    timeoutPromise,
  ]);

  const text =
    typeof response?.text === 'string'
      ? response.text
      : response?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return text;
}

/**
 * Extracts structured offer data and fraud signals from an uploaded PDF or image.
 * Retries once if JSON/Zod validation fails. Never throws on Gemini outages.
 */
async function extractOfferFromDocument(filePath, mimeType, clientOverride = null) {
  const modelName = process.env.GEMINI_MODEL || env.GEMINI_MODEL || 'gemini-2.5-flash';
  const client = getGeminiClient(clientOverride);

  if (!client) {
    return {
      ok: false,
      status: 'not_configured',
      model: modelName,
      data: null,
      error: 'GEMINI_API_KEY is not configured',
    };
  }

  let base64Data;
  let fileHash;
  let cacheKey;
  try {
    const fileBuf = await fs.promises.readFile(filePath);
    // Never log base64Data or rawText — document content must stay private
    base64Data = fileBuf.toString('base64');

    // Hash-based cache: skip Gemini call for identical file content
    fileHash = crypto.createHash('sha256').update(fileBuf).digest('hex');
    cacheKey = `${modelName}:${getGeminiCacheScope(clientOverride)}:${fileHash}`;
    if (geminiCache.has(cacheKey)) {
      const cached = geminiCache.get(cacheKey);
      return { ok: true, status: 'cache_hit', model: cached.model, data: cached.data, error: '' };
    }
  } catch (err) {
    return {
      ok: false,
      status: 'fallback_pending',
      model: modelName,
      data: null,
      error: `Unable to read uploaded document: ${err.message}`,
    };
  }

  let lastError = '';
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const rawText = await callModelOnce(
        client,
        modelName,
        base64Data,
        mimeType,
        attempt === 2
          ? `Previous output failed schema validation (${lastError}). Return strictly valid JSON with all required keys.`
          : ''
      );
      const parsedJson = JSON.parse(cleanJsonResponse(rawText));
      const validated = geminiExtractionSchema.safeParse(parsedJson);
      if (validated.success) {
        // Populate cache before returning
        if (cacheKey) {
          if (geminiCache.size >= CACHE_MAX_SIZE) {
            geminiCache.delete(geminiCache.keys().next().value);
          }
          geminiCache.set(cacheKey, { data: validated.data, model: modelName });
        }
        return {
          ok: true,
          status: attempt === 2 ? 'retried_success' : 'success',
          model: modelName,
          data: validated.data,
          error: '',
        };
      }
      lastError = validated.error.issues
        .map((e) => `${e.path.join('.')}: ${e.message}`)
        .join('; ');
    } catch (err) {
      lastError = err?.message || 'Gemini request failed';
    }
  }

  return {
    ok: false,
    status: 'fallback_pending',
    model: modelName,
    data: null,
    error: lastError,
  };
}

module.exports = {
  geminiExtractionSchema,
  extractOfferFromDocument,
};
