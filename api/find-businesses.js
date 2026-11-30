const DEFAULT_BUSINESS_API_URL = 'https://leadfinderbackendgenretor.vercel.app/api/find-businesses';

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ success: false, error: 'Method not allowed.' });
  }

  const payload = request.body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return response.status(400).json({ success: false, error: 'Request body must be a JSON object.' });
  }

  const businessApiUrl = process.env.BUSINESS_API_URL || DEFAULT_BUSINESS_API_URL;
  try {
    const upstreamResponse = await fetch(businessApiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const responseText = await upstreamResponse.text();
    response.setHeader(
      'Content-Type',
      upstreamResponse.headers.get('content-type') || 'application/json; charset=utf-8'
    );
    return response.status(upstreamResponse.status).send(responseText);
  } catch (error) {
    console.error('Business search API request failed:', error);
    return response.status(502).json({
      success: false,
      error: 'Could not reach the business search service. Check BUSINESS_API_URL and try again.'
    });
  }
}
