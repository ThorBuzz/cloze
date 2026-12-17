import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "cloze",
		compatibilityDate: "2026-12-16",
		compatibilityFlags: ["nodejs_compat"],
		entrypoint: "src/backend/index.ts",
		assets: {
			htmlHandling: "none",
			notFoundHandling: "none",
			runWorkerFirst: ["/*"],
		},
		env: {
			ASSETS: bindings.assets(),
		},
	},
});
