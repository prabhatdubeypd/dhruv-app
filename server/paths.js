import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";
/* Installed, his ears and voice live in the user's own folder. From the project, they live next to the code. */
export const MODELS = process.env.DHRUV_MODELS || fileURLToPath(new URL("../models", import.meta.url));
mkdirSync(MODELS, { recursive: true });
