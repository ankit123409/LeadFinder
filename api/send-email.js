const MAX_BODY_BYTES = 16 * 1024;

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

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ success: false, error: 'Method not allowed.' });
  }
  if (!request.headers['content-type']?.includes('application/json')) {
    return response.status(415).json({ success: false, error: 'Content-Type must be application/json.' });
  }

  const payload = request.body;
  if (Buffer.byteLength(typeof payload === 'string' ? payload : JSON.stringify(payload ?? null)) > MAX_BODY_BYTES) {
    return response.status(413).json({ success: false, error: 'Request body is too large.' });
  }

  const validationError = validateEmailRequest(payload);
  if (validationError) {
    return response.status(400).json({ success: false, error: validationError });
  }

  const { RESEND_API_KEY, EMAIL_FROM } = process.env;
  if (!RESEND_API_KEY || !EMAIL_FROM) {
    return response.status(503).json({
      success: false,
      error: 'Email is not configured. Set RESEND_API_KEY and EMAIL_FROM.'
    });
  }

  try {
    const providerResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: [payload.to],
        subject: payload.subject,
        text: payload.textContent
      })
    });
    const result = await providerResponse.json().catch(() => ({}));
    if (!providerResponse.ok) {
      console.error('Email provider returned an error:', providerResponse.status, result.message);
      return response.status(502).json({
        success: false,
        error: result.message || `Email provider returned HTTP ${providerResponse.status}.`
      });
    }
    return response.status(200).json({ success: true, messageId: result.id });
  } catch (error) {
    console.error('Email delivery failed:', error);
    return response.status(502).json({ success: false, error: 'Email delivery failed.' });
  }
}
