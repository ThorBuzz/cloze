# ClozeForge

ClozeForge turns medical study material into source-backed cloze cards and lecture study guides for Ghana MDCG Stage 1. Review drafts, save examples and generation rules, organize cards into decks, and export accepted notes for Anki. Study guides organize a source into sections, takeaways, and editable AI-suggested high-yield marks; use kept highlights to make cards or a short quiz.

## Stack and structure

- React + JSX, built with Vite
- SCSS partials compiled through `src/styles/main.scss`
- Firebase Authentication and Cloud Firestore
- Cloudflare Worker API with Gemini and Anthropic generation providers

Sign-in is limited to the current browser tab session. Closing the tab ends the session, so you will need to sign in again when you return.

The app is kept intentionally small: `src/components` contains reusable interface pieces, `src/pages` contains screens, `src/backend` contains Worker routes, and `src/lib` holds shared Firebase, extraction, and card utilities.

## Run locally

Requirements: Node.js 20.19+ or 22.12+, and npm.

1. Install packages with `npm install`.
2. Copy `.env.example` to `.env.local` and set the public `VITE_FIREBASE_*` configuration for your Firebase project.
3. Copy `.dev.vars.example` to `.dev.vars` and set the server-side Gemini and/or Anthropic key. Do not put provider keys in `VITE_*` variables.
4. Enable Email/Password and Google sign-in in Firebase Authentication, and create a Cloud Firestore database.
5. Run `npm run dev` and open the URL printed by Vite (normally [http://localhost:5173](http://localhost:5173)).

Vite's Cloudflare plugin runs the Worker locally, so authenticated `/api` requests use the same backend routes as deployment. Text and office documents are prepared in the browser. Scanned pages and selected image content are sent to Gemini for extraction only after you confirm; remove identifiers from images before uploading. Text is scrubbed before card generation, and original files are not stored.

## Deploy to Cloudflare

1. Authenticate with `npx cf auth login`.
2. Configure Worker variables and secrets for `FIREBASE_PROJECT_ID`, `GEMINI_API_KEY`, and/or `ANTHROPIC_API_KEY`. Keep AI provider keys server-side.
3. Configure the public `VITE_FIREBASE_*` values in the Cloudflare build environment.
4. Run `npm run deploy` to build the Vite app and deploy the Cloudflare Worker and static assets.

The Vite build output and Worker entry point are configured in `cloudflare.config.ts`. `npm run build` creates the production build without deploying it.

## Checks

- `npm test`
- `npm run lint`
- `npm run check:tokens`
- `npm run build`

Generated cards remain drafts until accepted. Review card text, source quotes, and verification notes before exporting. High-yield marks and quizzes are study suggestions grounded in the uploaded source, not a guarantee of exam coverage or a clinical reference; verify guideline-specific claims and dosing against current Ghana guidance. Quiz attempts and scores are not saved.
