This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## ClozeForge

ClozeForge turns medical study material into source-backed cloze cards for Ghana MDCG Stage 1. Review cards before accepting them, save corrections as gold examples, then export accepted notes for Anki.

## Run locally

Requirements: Node.js 20+ and npm.

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY` and/or `GEMINI_API_KEY` on the server.
3. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000).

Provider keys are read only by server-side routes and are never returned to the browser. Text documents are parsed locally; scanned PDF pages and selected slide/image content are sent to Gemini only when you explicitly select **Prepare & extract**. Review the scrubbed extracted text before generating; it is sent to the selected card-generation provider only when you choose **Generate cards**. Remove or crop patient identifiers from photos and slides before uploading. Original files and thumbnails are not stored.

Authentication and application data use Firebase: Firebase Authentication stores accounts and Cloud Firestore stores per-user sources, cards, gold examples, rules, and settings. Configure `.env.local` from `.env.example`, enable Email/Password authentication in Firebase Console, and create a Firestore database. Card generation supports Gemini and Anthropic; set `LLM_PROVIDER=gemini` or `anthropic` and configure the matching server key. No analytics are configured.

## Deploy to Cloudflare

1. Authenticate Wrangler: `npx wrangler login`.
2. Set Worker secrets: `npx wrangler secret put GEMINI_API_KEY --name cloze` and/or `npx wrangler secret put ANTHROPIC_API_KEY --name cloze`.
3. Set public Firebase browser variables in the Cloudflare build environment or Vite `.env.production`.
4. Cloudflare Pages/Workers build command: `npm run build:vinext`.
5. Cloudflare deploy command: `npm run deploy`.

For Git-connected Workers Builds, set the deploy command to `npm run deploy`; the script builds Vinext and deploys the generated Worker without invoking legacy `wrangler deploy` directly.

The local Cloudflare/Vinext preview is available at `http://localhost:3001`.

## Checks

- `npm run lint`
- `npm test`
- `npm run build`

## Review and export

Generated cards remain drafts until accepted. The workspace supports keyboard review (`A` accept, `R` reject, `E` edit, `J`/`K` navigate, `S` save as a gold example, and `Ctrl/Cmd+Enter` regenerate). The export view includes accepted cards selected by the user and creates a tab-separated Cloze import file with HTML-formatted Extra and tags in column three.

The app is a study aid, not a clinical reference. Verify guideline-specific claims and dosing against current Ghana guidance before relying on them.

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
