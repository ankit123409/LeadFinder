# Business Leads Dashboard (React + Vite)

## Deploy to Vercel
1. Import this repository into Vercel and keep the project root set to the repository root. `npm run build` creates the `dist` output, and `vercel.json` configures client-side route fallback.
2. In Vercel project settings, add `RESEND_API_KEY` and `EMAIL_FROM` for the environments where you want email sending enabled. `EMAIL_FROM` must be a sender address verified with Resend. Redeploy after setting or changing environment variables.
3. Deploy. Email and business searches use this deployment's `/api/send-email` and `/api/find-businesses` serverless functions. The search function proxies to the separate search service server-to-server, avoiding browser CORS restrictions.

Business search is provided by a separate API service. By default, the proxy uses the existing hosted search endpoint. To use another service, set `BUSINESS_API_URL` to its full `/api/find-businesses` URL in Vercel. Redeploy after changing the value.

## Start
1. In one terminal, start the API server (configure Resend environment variables if you want to send email):
   ```bash
   RESEND_API_KEY=re_xxxxxxxxx EMAIL_FROM="Ankit <hello@your-verified-domain.com>" npm run api
   ```
2. In another terminal, run:
   ```bash
   npm install
   npm run dev
   ```
3. Open the Vite URL (usually http://localhost:5173).

## Email API
The per-business **Send email** button POSTs to `/api/send-email`. In local development, Vite proxies this request to the API server at `http://localhost:8001`.

```json
{
  "to": "recipient@example.com",
  "subject": "A website improvement idea",
  "textContent": "Hi there,\n\nI would be happy to share a few suggestions.\n\nRegards,\nAnkit"
}
```

The endpoint sends plain-text email through [Resend](https://resend.com/). The local API listens on port `8001`. Set `PORT` to change the API port or `CORS_ORIGIN` to add comma-separated allowed browser origins. The API returns `{ "success": true, "messageId": "..." }` when the provider accepts the message; missing configuration, invalid input, and provider errors return a JSON error.

The business search UI also expects a separate service at `POST /api/find-businesses` with `{ city, category, maxResults, sendEmails }`. That search endpoint is not implemented by this email API.

## WhatsApp outreach
Business cards with a valid phone number show a green **WhatsApp** button. It opens a prefilled Click-to-Chat message in a new tab; review and send it manually in WhatsApp. No WhatsApp message is sent automatically. **Open next WhatsApp chat** opens one eligible lead per click, and the dashboard stores the **WhatsApp opened** status in browser localStorage.

Indian numbers are normalized to include country code `91` when the selected city or business address identifies India. Other local numbers are not assigned a guessed country code; include an international prefix (`+` or `00`) for those numbers.
