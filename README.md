# kioska

React (Vite) kiosk UI with ElevenLabs conversational voice integration and Gemini-powered LLM features (used by the ElevenLabs AI agent and other AI functionality), backed by Firebase (Firestore + Cloud Functions).

## Run locally

1) Install

```bash
npm install
```

2) Configure env

```bash
cp .env.example .env
```

Set at least:

```
VITE_ELEVENLABS_AGENT_ID=...
```

### ElevenLabs authentication

This project uses the ElevenLabs Agents React SDK (`@elevenlabs/react`).

- If your agent is **public** (authentication disabled in ElevenLabs), `VITE_ELEVENLABS_AGENT_ID` is enough.
- If your agent **requires authentication**, you must generate a **signed URL on the server** (do not put your ElevenLabs API key in the browser).

For authenticated agents:

1) Configure a server endpoint that returns a signed URL. This repo includes a Firebase Function `getElevenLabsSignedUrl`.

2) Set this in your `.env` for local dev:

```
VITE_ELEVENLABS_SIGNED_URL_FUNCTION_URL=http://127.0.0.1:5001/<projectId>/us-central1/getElevenLabsSignedUrl
```

For the hosted site on Firebase Hosting, the app defaults to calling `/api/elevenlabs/signed-url` (see Hosting rewrites in `firebase.json`).

3) Start

```bash
npm run dev
```

## Menu data (Firestore)

The app reads menu items from Firestore collection `menuItems`.

- If `menuItems` is empty, the UI shows an empty menu (no built-in demo/seed menu).
- Each document should include at least: `id`, `name`, `category`, `price` (optional: `description`, `image`).

## Cloud Functions (optional)

If deployed, the app can call Functions for:

- ElevenLabs signed URL (recommended if your agent requires auth): `getElevenLabsSignedUrl`
- Stripe Checkout: `createCheckoutSession`
- Gemini screen Q&A: `askScreenQuestion`
- Gemini food health webhook: `foodHealthWebhook`

### Required secrets (Functions)

#### Firebase client configuration (frontend)

The React app reads Firebase config from Vite env vars (these are client-side configuration values, not secrets).

Required for Firestore-backed menu/orders:

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

#### Firebase Functions secrets (server)

Some endpoints require server-side secrets. Configure them via Firebase Functions secrets (recommended) or server environment variables.

- `ELEVENLABS_API_KEY` (required for `getElevenLabsSignedUrl`)
- `STRIPE_SECRET_KEY` (Stripe Checkout)
- `GEMINI_API_KEY` (Gemini endpoints)
- `WEBHOOK_SECRET` (food health webhook auth)

#### Optional frontend function URLs

The UI can call deployed endpoints if you provide their URLs:

```
VITE_STRIPE_CHECKOUT_FUNCTION_URL=...
VITE_GEMINI_SCREEN_QA_FUNCTION_URL=...
```

On Firebase Hosting, ElevenLabs signed-url defaults to `/api/elevenlabs/signed-url` (via Hosting rewrites). For local dev, set:

```
VITE_ELEVENLABS_SIGNED_URL_FUNCTION_URL=http://127.0.0.1:5001/<projectId>/us-central1/getElevenLabsSignedUrl
```

### Gemini model

Cloud Functions use the Gemini model `gemini-3-flash-preview`.

## 🏗️ Project Structure

```
kioska/
├── functions/
│   ├── index.js              # Firebase Cloud Functions (ElevenLabs signed URL, Stripe, Gemini)
│   └── package.json
├── public/
│   └── images/
├── src/
│   ├── components/
│   │   ├── Cart.jsx           # Shopping cart component
│   │   ├── DevTools.jsx       # Optional debug/status panel
│   │   ├── Menu.jsx           # Menu display component
│   │   └── OrderHistory.jsx   # Past orders view
│   ├── lib/
│   │   └── firebase.js        # Firebase app + Firestore client
│   ├── App.jsx                # Main app with ElevenLabs integration
│   ├── main.jsx               # React entry point
│   └── index.css
├── firebase.json
├── index.html
├── package.json
├── tailwind.config.js
├── vite.config.js
└── README.md
```

## 🔑 Key Components

### Frontend

- [src/App.jsx](src/App.jsx): main kiosk UI + ElevenLabs session management + tool registration + Firestore reads/writes.
- [src/lib/firebase.js](src/lib/firebase.js): Firebase client initialization and Firestore export used by the UI.
- [src/components/Menu.jsx](src/components/Menu.jsx): menu browsing UI.
- [src/components/Cart.jsx](src/components/Cart.jsx): cart UI + totals.
- [src/components/OrderHistory.jsx](src/components/OrderHistory.jsx): order history list.
- [src/components/DevTools.jsx](src/components/DevTools.jsx): optional debug/status panel.

### Cloud Functions

- [functions/index.js](functions/index.js): Firebase HTTPS endpoints:
	- `getElevenLabsSignedUrl` (used by the frontend via `/api/elevenlabs/signed-url` Hosting rewrite)
	- `createCheckoutSession` (Stripe Checkout)
	- `askScreenQuestion` (Gemini screenshot Q&A)
	- `foodHealthWebhook` (Gemini food health webhook)


## 📦 Build for Production

```bash
npm run build
```

The built files will be in the `dist/` directory.

## 📚 Additional Resources

- [ElevenLabs Documentation](https://elevenlabs.io/docs)
- [ElevenLabs Conversational AI](https://elevenlabs.io/docs/conversational-ai/overview)
- [React Documentation](https://react.dev)
- [Vite Documentation](https://vitejs.dev)

## 📝 License

MIT License. See [LICENSE](LICENSE).

## 🤝 Contributing

Contributions, issues, and feature requests are welcome!

---

Built with ❤️ using React and ElevenLabs
