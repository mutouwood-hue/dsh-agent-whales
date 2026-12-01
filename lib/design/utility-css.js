import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

export const builtinDesignTheme = {
	extend: {
		colors: {
			border: "hsl(var(--border))",
			input: "hsl(var(--input))",
			ring: "hsl(var(--ring))",
			background: "hsl(var(--background))",
			foreground: "hsl(var(--foreground))",
			primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
			secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
			destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
			muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
			accent: { DEFAULT: "hsl(var(--accent))", foreground: "hsl(var(--accent-foreground))" },
			card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" }
		},
		borderRadius: { lg: "var(--radius)", md: "calc(var(--radius) - 2px)", sm: "calc(var(--radius) - 4px)" }
	}
};

const MAX_CODE_BYTES = 256 * 1024;
const MAX_CSS_BYTES = 96 * 1024;
const cache = new Map();
// Reuse a virtual input path so Tailwind discards its previous tracking context
// when the raw snapshot changes. No working-directory configuration is loaded.
const virtualStylesheet = fileURLToPath(new URL("./preview-utilities.css", import.meta.url));

async function compileUtilities(code, builtin) {
	const [{ default: postcss }, { default: tailwindcss }] = await Promise.all([import("postcss"), import("tailwindcss")]);
	const result = await postcss([tailwindcss({
		content: [{ raw: code, extension: "js" }],
		theme: builtin ? builtinDesignTheme : {},
		corePlugins: { preflight: false }
	})]).process("@tailwind utilities;", { from: virtualStylesheet });
	const css = result.css.trim();
	if (Buffer.byteLength(css, "utf8") > MAX_CSS_BYTES) return "";
	// An external component pack owns its selectors. Its styles and the
	// board's explicit CSS take precedence over these fallback utilities.
	return css && !builtin ? "@layer whales-preview-utilities {\n" + css + "\n}" : css;
}

export async function designUtilityCss(code, packId) {
	if (typeof code !== "string" || !/\bclassName\b/.test(code) || Buffer.byteLength(code, "utf8") > MAX_CODE_BYTES) return "";
	const builtin = !packId || packId === "shadcn";
	const key = createHash("sha256").update(String(builtin)).update(code).digest("hex");
	let pending = cache.get(key);
	if (pending) cache.delete(key);
	else pending = compileUtilities(code, builtin).catch(() => "");
	cache.set(key, pending);
	if (cache.size > 64) cache.delete(cache.keys().next().value);
	return pending;
}

/** Apply the same utility styles to saved and unsaved code without changing either source or snapshots. */
export async function withDesignUtilities(code, packId) {
	const css = await designUtilityCss(code, packId);
	// This field is already read by every design sandbox before author CSS.
	return css ? code + "\n;module.exports.__whalesProjectCss = " + JSON.stringify(css + "\n")
		+ " + (module.exports.__whalesProjectCss || '');\n" : code;
}
