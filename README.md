# Business Leads Dashboard (React + Vite)

## Start
1. Ensure your API server is running on `http://localhost:8001`.
2. From this project directory run:
   ```bash
   npm install
   npm run dev
   ```
3. Open the Vite URL (usually http://localhost:5173).

## Email API
The per-business **Send email** button POSTs to `http://localhost:8001/api/send-email`:

```json
{
  "to": "recipient@example.com",
  "subject": "A website improvement idea",
  "textContent": "Hi there,\n\nI would be happy to share a few suggestions.\n\nRegards,\nAnkit"
}
```

The endpoint sends plain-text email through [Resend](https://resend.com/). Configure a Resend API key and a verified sender address, then start the API:

```bash
RESEND_API_KEY=re_xxxxxxxxx EMAIL_FROM="Ankit <hello@your-verified-domain.com>" npm run api
```

In another terminal, start the Vite app with `npm run dev`. The API listens on port `8001`. Set `PORT` to change the API port or `CORS_ORIGIN` to add comma-separated allowed browser origins. The API returns `{ "success": true, "messageId": "..." }` when the provider accepts the message; missing configuration, invalid input, and provider errors return a JSON error.

The business search UI also expects a separate service at `POST /api/find-businesses` with `{ city, category, maxResults, sendEmails }`. That search endpoint is not implemented by this email API.

## WhatsApp outreach
Business cards with a valid phone number show a green **WhatsApp** button. It opens a prefilled Click-to-Chat message in a new tab; review and send it manually in WhatsApp. No WhatsApp message is sent automatically. **Open next WhatsApp chat** opens one eligible lead per click, and the dashboard stores the **WhatsApp opened** status in browser localStorage.

Indian numbers are normalized to include country code `91` when the selected city or business address identifies India. Other local numbers are not assigned a guessed country code; include an international prefix (`+` or `00`) for those numbers.
# LeadFinder
