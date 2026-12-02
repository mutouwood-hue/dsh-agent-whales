import { createContext, destroyContext, domToPng } from "modern-screenshot";

// An opaque iframe cannot read a nested iframe's default styles. Copy the
// full computed styles instead, keeping capture inside the design sandbox.
class FullComputedStyles extends Map {
	has() { return true; }
	get() { return new Map(); }
}

globalThis.__whalesCapture = async (node, options) => {
	const context = await createContext(node, { ...options, type: "image/png" });
	context.defaultComputedStyles = new FullComputedStyles();
	try { return await domToPng(context); }
	finally { destroyContext(context); }
};
