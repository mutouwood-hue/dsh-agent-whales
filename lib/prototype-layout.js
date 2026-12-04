/** Artboard geometry is stored with the component props so every renderer sees the same coordinates. */
export const PROTOTYPE_PAGE_WIDTH = { mobile: 390, desktop: 1024 };
export const FREE_LAYOUT = "free";
export const AUTO_LAYOUT = "auto";
export const MIN_LAYER_SIZE = 12;
const MAX_COORDINATE = 16000;

export function layerFrame(value) {
	if (!value || ![value.x, value.y, value.w, value.h].every(Number.isFinite)) return null;
	const bound = (number, minimum) => Math.round(Math.min(MAX_COORDINATE, Math.max(minimum, number)));
	return { x: bound(value.x, 0), y: bound(value.y, 0), w: bound(value.w, MIN_LAYER_SIZE), h: bound(value.h, MIN_LAYER_SIZE) };
}

const sizes = {
	Heading: [420, 40], Text: [560, 58], Button: [128, 38], Input: [320, 62], Textarea: [440, 104],
	Select: [260, 62], Checkbox: [220, 28], Switch: [210, 32], Badge: [116, 30], Alert: [540, 76],
	Upload: [430, 116], Table: [610, 184], Tabs: [310, 40], Stat: [240, 100], Navbar: [600, 54],
	Sidebar: [200, 210], Divider: [450, 24], Image: [320, 128], Card: [460, 224],
	Section: [540, 240], Columns: [540, 240], Dialog: [500, 310]
};

export function defaultLayerFrame(type, width, x, y) {
	const [w, h] = sizes[type] || [340, 152];
	return layerFrame({ x, y, w: Math.min(w, Math.max(160, width - x - 20)), h });
}

export function framesForLayers(items, width, inset = 0) {
	let y = inset;
	return (items || []).map((item) => {
		const frame = layerFrame(item?.props?.dshFrame) || defaultLayerFrame(item?.type, width, inset, y);
		y = Math.max(y, frame.y + frame.h + 14);
		return frame;
	});
}

export function childSlotWidth(type, width) {
	return Math.max(160, type === "Columns" ? (width - 16) / 2 : width - 24);
}

export function freePageSize(data, width) {
	return framesForLayers(data?.content, width, 24).reduce((size, rect) => ({
		width: Math.max(size.width, rect.x + rect.w + 20),
		height: Math.max(size.height, rect.y + rect.h + 28)
	}), { width, height: width === PROTOTYPE_PAGE_WIDTH.mobile ? 720 : 640 });
}
