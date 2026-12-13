import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// `pnpm admin-harness` → http://localhost:4781/?lang=ru
export default defineConfig({
	root: fileURLToPath(new URL(".", import.meta.url)),
	publicDir: fileURLToPath(new URL("../harness", import.meta.url)),
	server: { port: 4781, strictPort: true },
});
