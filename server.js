import { createServer } from 'node:http';

const PORT = Number(process.env.PORT || 8001);
const MAX_BODY_BYTES = 16 * 1024;
const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map(origin => origin.trim()) : [])
]);
const isViteOrigin = origin => /^http:\/\/(?:localhost|127\.0\.0\.1):51(?:7[3-9]|[89]\d)$/.test(origin);

function sendJson(response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(payload));
}

async function readJson(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
      const error = new Error('Request body is too large.');
      error.status = 413;
      throw error;
    }
  }

  try {
    return JSON.parse(body);
  } catch {
    const error = new Error('Request body must be valid JSON.');
    error.status = 400;
    throw error;
  }
}

function validateEmailRequest(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return 'Request body must be a JSON object.';
  }

  const { to, subject, textContent } = payload;
  if (typeof to !== 'string' || to.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return 'A valid recipient email address is required.';
  }
  if (typeof subject !== 'string' || !subject.trim() || subject.length > 998 || /[\r\n]/.test(subject)) {
    return 'A non-empty subject without line breaks is required (maximum 998 characters).';
  }
  if (typeof textContent !== 'string' || !textContent.trim() || textContent.length > 100_000) {
    return 'A non-empty textContent is required (maximum 100,000 characters).';
  }
  return null;
}

async function deliverEmail({ to, subject, textContent }) {
  const { RESEND_API_KEY, EMAIL_FROM } = process.env;
  if (!RESEND_API_KEY || !EMAIL_FROM) {
    const error = new Error('Email is not configured. Set RESEND_API_KEY and EMAIL_FROM.');
    error.status = 503;
    throw error;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, text: textContent })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.message || `Email provider returned HTTP ${response.status}.`);
    error.status = 502;
    throw error;
  }
  return result.id;
}

const server = createServer(async (request, response) => {
  const origin = request.headers.origin;
  if (origin && (allowedOrigins.has(origin) || isViteOrigin(origin))) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
  }
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    response.end();
    return;
  }
  if (request.method !== 'POST' || request.url !== '/api/send-email') {
    sendJson(response, 404, { success: false, error: 'Route not found.' });
    return;
  }
  if (!request.headers['content-type']?.includes('application/json')) {
    sendJson(response, 415, { success: false, error: 'Content-Type must be application/json.' });
    return;
  }

  try {
    const payload = await readJson(request);
    const validationError = validateEmailRequest(payload);
    if (validationError) {
      sendJson(response, 400, { success: false, error: validationError });
      return;
    }

    const messageId = await deliverEmail(payload);
    sendJson(response, 200, { success: true, messageId });
  } catch (error) {
    const status = error.status || 502;
    if (!error.status) console.error('Email delivery failed:', error);
    sendJson(response, status, { success: false, error: error.message || 'Email delivery failed.' });
  }
});

server.listen(PORT, () => {
  console.log(`Email API listening on http://localhost:${PORT}`);
});
