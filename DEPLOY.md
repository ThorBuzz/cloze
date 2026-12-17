# Cloudflare deployment

## Build and deploy

```powershell
npm run deploy
```

## Server secrets

Set the provider keys as Cloudflare secrets. Never commit a real key.

```powershell
npx wrangler secret put GEMINI_API_KEY --name cloze
npx wrangler secret put ANTHROPIC_API_KEY --name cloze
npx wrangler secret put FIREBASE_PROJECT_ID --name cloze
```

Set `LLM_PROVIDER` to `gemini` or `anthropic` as a build/runtime variable. Gemini is the default.

For local development, copy `.dev.vars.example` to `.dev.vars` and fill in only local placeholder values.

The `/api/health` endpoint reports only boolean key availability:

```json
{"GEMINI_API_KEY":true,"ANTHROPIC_API_KEY":false}
```
