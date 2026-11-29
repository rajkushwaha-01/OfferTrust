const fs = require('fs');
const { z } = require('zod');
const { GoogleGenAI } = require('@google/genai');
const { env } = require('../config/env');
const {
  OFFER_SYSTEM_INSTRUCTION,
  buildExtractionPrompt,
} = require('../prompts/offerExtraction.prompt');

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

async function callModelOnce(client, modelName, base64Data, mimeType, retryHint = '') {
  const response = await client.models.generateContent({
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
  });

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
  try {
    const fileBuf = await fs.promises.readFile(filePath);
    base64Data = fileBuf.toString('base64');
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
        return {
          ok: true,
          status: attempt === 2 ? 'retried_success' : 'success',
          model: modelName,
          data: validated.data,
          error: '',
        };
      }
      lastError = validated.error.errors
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
