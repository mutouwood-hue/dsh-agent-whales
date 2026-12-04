import { controls } from "../ui/bindings.js";
import React from "react";
import { jsx, jsxs } from "react/jsx-runtime";
import { FREE_LAYOUT, AUTO_LAYOUT, MIN_LAYER_SIZE, layerFrame, framesForLayers, freePageSize } from "../../../lib/prototype-layout.js";

const { useEffect, useRef, useState } = React;
const paletteType = "application/x-dsh-prototype-component";
const isComponentDrag = (event) => Array.from(event.dataTransfer?.types || []).includes(paletteType);

export function FreePalette({ components, onInsert }) {
	return jsx("div", { className: "daw-proto-palette", children: Object.entries(components).map(([type, spec]) =>
		jsxs(controls.Button, { type: "button", title: spec.label, draggable: true,
			onDragStart: (event) => { event.dataTransfer.setData(paletteType, type); event.dataTransfer.effectAllowed = "copy"; },
			onClick: () => onInsert(type), children: [jsx("span", { children: spec.label }), jsx("span", { "aria-hidden": true, children: "⠿" })] }, type)) });
}

function FrameField({ field, value, onChange }) {
	return jsxs("label", { children: [
		jsx("span", { children: field.toUpperCase() }),
		jsx("input", { type: "number", "aria-label": field.toUpperCase(), min: field === "w" || field === "h" ? MIN_LAYER_SIZE : 0,
			step: 1, defaultValue: value, onBlur: (event) => {
				const next = event.currentTarget.valueAsNumber;
				if (!Number.isFinite(next) || next === value) { event.currentTarget.value = value; return; }
				onChange(next);
			}, onKeyDown: (event) => { if (event.key === "Enter") event.currentTarget.blur(); } })
	] });
}

export function LayerParameters({ selection, zone, width, labels, onUpdate }) {
	if (!selection) return null;
	const { item, index, items, layout } = selection;
	const frame = layout === FREE_LAYOUT ? framesForLayers(items, width, zone === "root:default-zone" ? 24 : 0)[index] : null;
	const hasSlots = selection.hasSlots;
	return jsxs(React.Fragment, { children: [
		frame ? jsxs("section", { className: "daw-proto-geometry", "aria-label": labels.geometry, children: [
			jsx("strong", { children: labels.geometry }),
			jsx("div", { className: "daw-proto-coordinate-grid", children: ["x", "y", "w", "h"].map((field) =>
				jsx(FrameField, { field, value: frame[field], onChange: (value) => onUpdate(item.props.id, { dshFrame: layerFrame({ ...frame, [field]: value }) }) },
					item.props.id + ":" + field + ":" + frame[field])) })
		] }) : null,
		hasSlots ? jsxs("label", { className: "daw-proto-geometry", children: [
			jsx("strong", { children: labels.containerLayout }),
			jsx(controls.Select, { value: item.props.dshLayout === FREE_LAYOUT ? FREE_LAYOUT : AUTO_LAYOUT,
				onChange: (event) => onUpdate(item.props.id, { dshLayout: event.currentTarget.value }),
				children: [jsx("option", { value: FREE_LAYOUT, children: labels.free }), jsx("option", { value: AUTO_LAYOUT, children: labels.auto })] })
		] }) : null
	] });
}

const corners = { nw: [-1, -1], ne: [1, -1], sw: [-1, 1], se: [1, 1] };

function gestureFrame(gesture, event) {
	const dx = event.clientX - gesture.x;
	const dy = event.clientY - gesture.y;
	const rect = gesture.rect;
	const corner = corners[gesture.corner];
	if (!corner) return layerFrame({ ...rect, x: rect.x + dx, y: rect.y + dy });
	const left = corner[0] < 0 ? Math.max(0, Math.min(rect.x + dx, rect.x + rect.w - MIN_LAYER_SIZE)) : rect.x;
	const top = corner[1] < 0 ? Math.max(0, Math.min(rect.y + dy, rect.y + rect.h - MIN_LAYER_SIZE)) : rect.y;
	return layerFrame({
		x: left, y: top,
		w: corner[0] < 0 ? rect.x + rect.w - left : rect.w + dx,
		h: corner[1] < 0 ? rect.y + rect.h - top : rect.h + dy
	});
}

export function FreeCanvas({ Frame, pack, data, width, pageWidth, projectComponents, labels, selectedId, onSelect, onUpdate, onInsert }) {
	const viewport = useRef(null);
	const gesture = useRef(null);
	const [draft, setDraft] = useState(null);
	const [zoom, setZoom] = useState(null);
	const [viewWidth, setViewWidth] = useState(pageWidth);
	const size = freePageSize(data, pageWidth);
	const fit = Math.min(1, Math.max(0.12, (viewWidth - 44) / size.width));
	const scale = zoom ?? fit;

	useEffect(() => {
		const element = viewport.current;
		const measure = () => setViewWidth(element.clientWidth);
		measure();
		if (typeof ResizeObserver !== "function") return undefined;
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	function pointerDown(event, id, rect, corner) {
		if (event.button !== 0 || !event.isPrimary) return;
		event.preventDefault();
		event.stopPropagation();
		onSelect(id);
		if (!rect) return;
		if (event.currentTarget.setPointerCapture) event.currentTarget.setPointerCapture(event.pointerId);
		gesture.current = { id, rect, corner, pointer: event.pointerId, x: event.clientX, y: event.clientY };
	}
	function pointerMove(event) {
		const active = gesture.current;
		if (active?.pointer !== event.pointerId) return;
		event.stopPropagation();
		setDraft({ id: active.id, rect: gestureFrame(active, event) });
	}
	function pointerEnd(event, commit) {
		const active = gesture.current;
		if (active?.pointer !== event.pointerId) return;
		gesture.current = null;
		setDraft(null);
		if (!commit) return;
		const rect = gestureFrame(active, event);
		if (Object.keys(rect).some((key) => rect[key] !== active.rect[key])) onUpdate(active.id, { dshFrame: rect });
	}
	function dragOver(event) {
		if (!isComponentDrag(event)) return;
		event.preventDefault();
		event.stopPropagation();
		event.dataTransfer.dropEffect = "copy";
	}
	function drop(event, zone, layout) {
		if (!isComponentDrag(event)) return;
		event.preventDefault();
		event.stopPropagation();
		const bounds = event.currentTarget.getBoundingClientRect();
		const point = layout === FREE_LAYOUT ? { x: event.clientX - bounds.left, y: event.clientY - bounds.top, width: bounds.width } : null;
		onInsert(event.dataTransfer.getData(paletteType), zone, point);
	}
	const interaction = { selectedId, draft, labels, pointerDown, pointerMove, pointerEnd, dragOver, drop, clear: () => onSelect(null) };
	return jsxs("div", { className: "daw-proto-free", children: [
		jsx("div", { className: "daw-proto-free-viewport", ref: viewport, children:
			jsx("div", { className: "daw-proto-paper", children:
				jsx(Frame, { pack, data, width, scale, maxHeight: Infinity, projectComponents, interaction }) }) }),
		jsxs("div", { className: "daw-proto-free-view-controls", children: [
			jsx(controls.Button, { type: "button", title: labels.zoomOut, "aria-label": labels.zoomOut, disabled: scale <= .12,
				onClick: () => setZoom(Math.max(.12, scale - .1)), children: "−" }),
			jsx(controls.Button, { type: "button", title: labels.fit, onClick: () => setZoom(null), children: Math.round(scale * 100) + "%" }),
			jsx(controls.Button, { type: "button", title: labels.zoomIn, "aria-label": labels.zoomIn, disabled: scale >= 2,
				onClick: () => setZoom(Math.min(2, scale + .1)), children: "+" })
		] })
	] });
}
