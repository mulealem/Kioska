const { onRequest } = require('firebase-functions/v2/https');
const logger = require('firebase-functions/logger');
const { defineSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');
const Stripe = require('stripe');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const STRIPE_SECRET_KEY = defineSecret('STRIPE_SECRET_KEY');
const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
const WEBHOOK_SECRET = defineSecret('WEBHOOK_SECRET');
const ELEVENLABS_API_KEY = defineSecret('ELEVENLABS_API_KEY');

// Single Gemini model used across all endpoints.
const GEMINI_MODEL = 'gemini-3-flash-preview';

admin.initializeApp();

function getElevenLabsApiKey() {
  let apiKey = '';
  try {
    apiKey = ELEVENLABS_API_KEY.value();
  } catch {
    apiKey = '';
  }

  apiKey = apiKey || process.env.ELEVENLABS_API_KEY || '';
  if (!apiKey) {
    throw new Error('Missing ELEVENLABS_API_KEY in function environment');
  }
  return apiKey;
}

exports.getElevenLabsSignedUrl = onRequest(
  {
    cors: true,
    secrets: [ELEVENLABS_API_KEY],
  },
  async (req, res) => {
    try {
      if (req.method !== 'GET') {
        res.status(405).send('Method not allowed');
        return;
      }

      const agentId = String(req.query.agentId || req.query.agent_id || process.env.ELEVENLABS_AGENT_ID || '').trim();
      if (!agentId) {
        res.status(400).send('Missing agentId');
        return;
      }

      const apiKey = getElevenLabsApiKey();
      const url = `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agentId)}`;

      const response = await fetch(url, {
        headers: {
          'xi-api-key': apiKey,
        },
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        logger.error('Failed to fetch ElevenLabs signed URL', { status: response.status, body: text });
        res.status(500).send('Failed to get signed URL');
        return;
      }

      const body = await response.json();
      const signedUrl = String(body?.signed_url || '').trim();
      if (!signedUrl) {
        res.status(500).send('Signed URL missing in response');
        return;
      }

      // Plain text response matches the docs example.
      res.status(200).send(signedUrl);
    } catch (error) {
      logger.error('getElevenLabsSignedUrl failed', error);
      res.status(500).send(error?.message || 'Internal error');
    }
  }
);

function getStripe() {
  let secret = '';
  try {
    secret = STRIPE_SECRET_KEY.value();
  } catch {
    secret = '';
  }

  if (!secret) {
    secret = process.env.STRIPE_SECRET_KEY || '';
  }

  if (!secret) {
    throw new Error('Missing STRIPE_SECRET_KEY in function environment');
  }
  return new Stripe(secret, { apiVersion: '2024-06-20' });
}

exports.createCheckoutSession = onRequest({ cors: true, secrets: [STRIPE_SECRET_KEY] }, async (req, res) => {
  try {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const { orderId, amount, currency = 'USD', items = [] } = req.body || {};
    if (!orderId || !amount) {
      res.status(400).json({ error: 'Missing orderId or amount' });
      return;
    }

    const origin = req.get('origin') || process.env.APP_ORIGIN || 'http://localhost:3000';
    const stripe = getStripe();

    const lineItems = Array.isArray(items) && items.length
      ? items.map((item) => ({
          quantity: Number(item.qty || 1),
          price_data: {
            currency: String(currency).toLowerCase(),
            unit_amount: Math.round(Number(item.price) * 100),
            product_data: {
              name: String(item.name || 'Item'),
            },
          },
        }))
      : [
          {
            quantity: 1,
            price_data: {
              currency: String(currency).toLowerCase(),
              unit_amount: Math.round(Number(amount) * 100),
              product_data: {
                name: `Order ${orderId}`,
              },
            },
          },
        ];

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: lineItems,
      success_url: `${origin}/?payment=success&orderId=${encodeURIComponent(orderId)}`,
      cancel_url: `${origin}/?payment=cancel&orderId=${encodeURIComponent(orderId)}`,
      metadata: {
        orderId: String(orderId),
      },
    });

    // Optional: record the session id for later verification/webhook usage
    try {
      await admin.firestore().collection('orders').doc(String(orderId)).set(
        {
          stripe: {
            checkoutSessionId: session.id,
          },
        },
        { merge: true }
      );
    } catch (e) {
      logger.warn('Failed to write Stripe session metadata to Firestore', e);
    }

    res.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    logger.error('createCheckoutSession failed', error);
    res.status(500).json({ error: error.message || 'Internal error' });
  }
});

function readHeader(req, headerName) {
  const raw = req.get(headerName);
  return typeof raw === 'string' ? raw : '';
}

function normalizeText(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function coerceJsonText(text) {
  if (!text) return '';
  const trimmed = String(text).trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  return (fenceMatch ? fenceMatch[1] : trimmed).trim();
}

async function findMenuItem({ itemId, foodName }) {
  const db = admin.firestore();

  if (itemId != null && String(itemId).trim() !== '') {
    const docSnap = await db.collection('menuItems').doc(String(itemId)).get();
    if (docSnap.exists) {
      return { id: docSnap.id, ...docSnap.data() };
    }
  }

  const queryName = normalizeText(foodName);
  if (!queryName) return null;

  // Small collection expected; scan and pick best match.
  const snap = await db.collection('menuItems').get();
  let best = null;
  let bestScore = 0;

  snap.forEach((d) => {
    const data = d.data() || {};
    const candidateName = normalizeText(data.name);
    if (!candidateName) return;

    let score = 0;
    if (candidateName === queryName) score = 3;
    else if (candidateName.includes(queryName) || queryName.includes(candidateName)) score = 2;
    else {
      const queryTokens = queryName.split(' ');
      const candidateTokens = new Set(candidateName.split(' '));
      const overlap = queryTokens.filter((t) => candidateTokens.has(t)).length;
      score = overlap > 0 ? 1 + overlap / Math.max(1, queryTokens.length) : 0;
    }

    if (score > bestScore) {
      bestScore = score;
      best = { id: d.id, ...data };
    }
  });

  return bestScore >= 1 ? best : null;
}

function assertWebhookAuthorized(req) {
  const expected = (() => {
    try {
      return WEBHOOK_SECRET.value();
    } catch {
      return '';
    }
  })() || process.env.WEBHOOK_SECRET || '';

  // If no secret configured, allow (useful for local dev). Recommended to set it.
  if (!expected) return;

  const provided =
    readHeader(req, 'x-webhook-secret') ||
    readHeader(req, 'x-api-key') ||
    readHeader(req, 'authorization').replace(/^Bearer\s+/i, '');

  if (!provided || provided !== expected) {
    const err = new Error('Unauthorized');
    err.statusCode = 401;
    throw err;
  }
}

function getGeminiClient() {
  const apiKey = getGeminiApiKey();
  return new GoogleGenerativeAI(apiKey);
}

function getGeminiApiKey() {
  let apiKey = '';
  try {
    apiKey = GEMINI_API_KEY.value();
  } catch {
    apiKey = '';
  }
  apiKey = apiKey || process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    throw new Error('Missing GEMINI_API_KEY in function environment');
  }
  return apiKey;
}

exports.foodHealthWebhook = onRequest(
  {
    cors: true,
    secrets: [GEMINI_API_KEY, WEBHOOK_SECRET],
  },
  async (req, res) => {
    try {
      if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
      }

      assertWebhookAuthorized(req);

      const body = req.body || {};
      // Accept a few common webhook shapes.
      const payload = body.tool_input || body.input || body.data || body;

      const question = String(payload.question || payload.query || payload.text || '').trim();
      const foodName = String(payload.foodName || payload.food || payload.itemName || payload.menuItem || '').trim();
      const itemId = payload.itemId || payload.item_id || payload.menuItemId || null;

      if (!question) {
        res.status(400).json({ error: 'Missing question' });
        return;
      }

      let menuItem = null;
      try {
        menuItem = await findMenuItem({ itemId, foodName });
      } catch (e) {
        logger.warn('Menu lookup failed; continuing without Firestore context', e);
        menuItem = null;
      }

      const genAI = getGeminiClient();
      const modelName = GEMINI_MODEL;
      const model = genAI.getGenerativeModel({ model: modelName });

      const contextBlock = menuItem
        ? {
            id: menuItem.id,
            name: menuItem.name,
            category: menuItem.category,
            description: menuItem.description,
            price: menuItem.price,
          }
        : null;

      const prompt = [
        'You are a careful, helpful food and nutrition assistant.',
        'The user is asking a health-related question about a food item.',
        'Important constraints:',
        '- Do NOT claim to diagnose or treat medical conditions.',
        '- If the user mentions severe symptoms, pregnancy, infants, allergies, diabetes, kidney disease, heart disease, or medications, advise consulting a clinician.',
        '- Use conservative language: "may", "can", "often"; if uncertain, say so.',
        '',
        `Food context (from the restaurant menu database, may be incomplete): ${contextBlock ? JSON.stringify(contextBlock) : 'unknown'}`,
        `Question: ${question}`,
        '',
        'Return ONLY valid JSON with this shape:',
        '{',
        '  "concern_level": "low" | "medium" | "high" | "unknown",',
        '  "concerns": string[],',
        '  "why": string,',
        '  "safer_alternatives": string[],',
        '  "practical_tips": string[],',
        '  "when_to_seek_medical_advice": string[],',
        '  "disclaimer": string',
        '}',
      ].join('\n');

      const result = await model.generateContent(prompt);
      const text = result?.response?.text?.() ? result.response.text() : '';

      let parsed;
      try {
        parsed = JSON.parse(coerceJsonText(text));
      } catch {
        parsed = {
          concern_level: 'unknown',
          concerns: [],
          why: coerceJsonText(text) || 'No response text available.',
          safer_alternatives: [],
          practical_tips: [],
          when_to_seek_medical_advice: [],
          disclaimer: 'This is general information, not medical advice.',
        };
      }

      res.json({
        ok: true,
        model: modelName,
        food: contextBlock || { name: foodName || null, id: itemId || null },
        question,
        answer: parsed,
      });
    } catch (error) {
      const status = Number(error?.statusCode) || 500;
      logger.error('foodHealthWebhook failed', error);
      res.status(status).json({ error: error?.message || 'Internal error' });
    }
  }
);

function safeJsonBody(req) {
  const body = req.body;
  if (!body || typeof body !== 'object') return {};
  return body;
}

function parseDataUrl(dataUrl) {
  const raw = String(dataUrl || '').trim();
  const match = raw.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  return {
    mimeType: String(match[1] || '').trim().toLowerCase(),
    base64: String(match[2] || '').replace(/\s+/g, ''),
  };
}

exports.askScreenQuestion = onRequest(
  {
    cors: true,
    secrets: [GEMINI_API_KEY],
  },
  async (req, res) => {
    try {
      if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
      }

      const body = safeJsonBody(req);
      const question = String(body.question || body.query || body.text || '').trim();

      const providedMimeType = String(body.mimeType || '').trim().toLowerCase();
      const providedBase64 = String(body.imageBase64 || body.image_base64 || '').replace(/\s+/g, '');
      const parsed = !providedBase64 && body.imageDataUrl ? parseDataUrl(body.imageDataUrl) : null;

      const mimeType = (providedMimeType || parsed?.mimeType || '').trim();
      const imageBase64 = (providedBase64 || parsed?.base64 || '').trim();

      if (!question) {
        res.status(400).json({ error: 'Missing question' });
        return;
      }
      if (!imageBase64) {
        res.status(400).json({ error: 'Missing imageBase64 (or imageDataUrl)' });
        return;
      }

      // Basic payload guardrails (base64 expansion ~4/3 of bytes). Keep conservative.
      if (imageBase64.length > 6_000_000) {
        res.status(413).json({ error: 'Image too large' });
        return;
      }

      const genAI = getGeminiClient();
      const modelName = GEMINI_MODEL;
      const model = genAI.getGenerativeModel({ model: modelName });

      const prompt = [
        'You are a helpful assistant that answers questions about a self-service food kiosk UI.',
        'You are given a screenshot of what the user sees on screen.',
        'Answer the user\'s question based ONLY on what is visible.',
        'If the user refers to an element (e.g., "gray thing in the top left"), describe what it most likely is and where it is.',
        'If you are not confident, say what you can see and what you\'re unsure about.',
        'Keep the answer short and practical.',
        '',
        `Question: ${question}`,
      ].join('\n');

      const result = await model.generateContent([
        { text: prompt },
        {
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: imageBase64,
          },
        },
      ]);

      const answerText = result?.response?.text?.() ? String(result.response.text()).trim() : '';

      res.json({
        ok: true,
        model: modelName,
        question,
        answer: answerText,
      });
    } catch (error) {
      const status = Number(error?.statusCode) || 500;
      logger.error('askScreenQuestion failed', error);
      res.status(status).json({ error: error?.message || 'Internal error' });
    }
  }
);
