// Adapted from shadcn/ui's base-nova Button, Select, DropdownMenu and Dialog.
// Keep the registry composition and data-slot names, with DSH-scoped styles.
import React, { forwardRef, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { Toggle } from "@base-ui/react/toggle";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { Dialog } from "@base-ui/react/dialog";

export const Button = forwardRef(function Button({ className = "", ...props }, ref) {
	return <ButtonPrimitive ref={ref} type="button" data-slot="button" className={className} {...props} />;
});

export function Choice({ "aria-pressed": pressed, onClick, ...props }) {
	return <Toggle {...props} data-slot="toggle" pressed={pressed} onPressedChange={onClick} />;
}

// Fullscreen readers are in the browser top layer. An ordinary body portal
// would be painted behind them. Canvas popups must also escape scaled nodes.
function usePopupScope() {
	const trigger = useRef(null);
	const [scope, setScope] = useState({});
	function onOpenChange(open) {
		if (!open || !trigger.current) return;
		const element = trigger.current;
		const boundary = element.closest('dialog[open], [data-slot="dialog-popup"], [aria-modal="true"][role="dialog"]');
		const theme = getComputedStyle(element);
		setScope({ container: boundary || element.ownerDocument.body, style: {
			colorScheme: theme.colorScheme,
			"--whales-popup-font": theme.fontFamily,
			"--whales-popup-bg": theme.getPropertyValue("--daw-surface").trim() || theme.getPropertyValue("--dsw-alias-bg-elevated").trim() || "Canvas",
			"--whales-popup-text": theme.color,
			"--whales-popup-accent": theme.getPropertyValue("--daw-brand").trim() || "Highlight"
		} });
	}
	return { trigger, scope, onOpenChange };
}

const stop = event => event.stopPropagation();
const chevron = <span aria-hidden="true" className="daw-ui-chevron" />;

export function Select({ children, value, disabled, multiple = false, onChange, className = "", name, ...props }) {
	const { trigger, scope, onOpenChange } = usePopupScope();
	const items = React.Children.toArray(children).filter(React.isValidElement).map(({ props: option }) => ({
		value: String(option.value ?? option.children), label: option.children, disabled: option.disabled
	}));
	const selected = multiple ? (value || []).map(String) : String(value ?? "");
	const label = items.filter(item => multiple ? selected.includes(item.value) : selected === item.value).map(item => item.label).join(", ");
	function change(next) {
		if (next === null) return;
		// Call sites consume the same strings / selectedOptions as the native control.
		const target = { value: multiple ? next[0] || "" : next, selectedOptions: multiple ? next.map(value => ({ value })) : [] };
		onChange?.({ target, currentTarget: target });
	}
	return <SelectPrimitive.Root items={items} multiple={multiple} value={selected} name={name} disabled={disabled} modal={false} onValueChange={change} onOpenChange={onOpenChange}>
		<SelectPrimitive.Trigger {...props} ref={trigger} className={className + " daw-ui-trigger nodrag nopan"} data-slot="select-trigger">
			<SelectPrimitive.Value className="daw-ui-value">{label}</SelectPrimitive.Value>{chevron}
		</SelectPrimitive.Trigger>
		<SelectPrimitive.Portal container={scope.container}>
			<SelectPrimitive.Positioner alignItemWithTrigger={false} sideOffset={4} className="daw-ui-positioner" style={scope.style}>
				<SelectPrimitive.Popup data-slot="select-content" className="daw-ui-popup nodrag nopan nowheel" onPointerDown={stop} onWheel={stop} onClick={stop}>
					<SelectPrimitive.List>{items.map(item => <SelectPrimitive.Item key={item.value} value={item.value} disabled={item.disabled} className="daw-ui-item" data-slot="select-item">
						<SelectPrimitive.ItemText>{item.label}</SelectPrimitive.ItemText><SelectPrimitive.ItemIndicator aria-hidden="true">✓</SelectPrimitive.ItemIndicator>
					</SelectPrimitive.Item>)}</SelectPrimitive.List>
				</SelectPrimitive.Popup>
			</SelectPrimitive.Positioner>
		</SelectPrimitive.Portal>
	</SelectPrimitive.Root>;
}

export function ActionMenu({ label, options, disabled, onAction, compact = false }) {
	const { trigger, scope, onOpenChange } = usePopupScope();
	return <Menu.Root modal={false} onOpenChange={onOpenChange}>
		<Menu.Trigger ref={trigger} disabled={disabled} data-slot="dropdown-menu-trigger" aria-label={label} title={compact ? label : undefined} className={compact ? "daw-canvas-more" : "daw-ui-trigger daw-wb-select nodrag nopan"}>{compact ? "…" : <>{label}{chevron}</>}</Menu.Trigger>
		<Menu.Portal container={scope.container}>
			<Menu.Positioner side={compact ? "top" : "bottom"} sideOffset={4} align="end" className="daw-ui-positioner" style={scope.style}>
				<Menu.Popup aria-label={label} data-slot="dropdown-menu-content" className="daw-ui-popup nodrag nopan nowheel" onPointerDown={stop} onWheel={stop} onClick={stop}>
					{options.map(([value, text, disabled]) => <Menu.Item disabled={disabled} key={value} data-slot="dropdown-menu-item" className="daw-ui-item" onClick={() => onAction(value)}>{text}</Menu.Item>)}
				</Menu.Popup>
			</Menu.Positioner>
		</Menu.Portal>
	</Menu.Root>;
}

// Canvas triggers scale with React Flow. The popup uses the host overlay at reading size.
export function BoardPopover({ triggerContent, triggerClass, label, align, children, buttonRef }) {
	const { trigger, scope, onOpenChange } = usePopupScope();
	const [open, setOpen] = useState(false);
	return <Popover.Root open={open} modal={false} onOpenChange={next => { onOpenChange(next); setOpen(next); }}>
		<Popover.Trigger ref={node => { trigger.current = node; if (buttonRef) buttonRef.current = node; }} type="button" aria-label={label} title={label} className={triggerClass + " nodrag nopan"}>{triggerContent}</Popover.Trigger>
		<Popover.Portal container={scope.container}>
			<Popover.Positioner align={align} side="bottom" sideOffset={5} className="daw-ui-positioner" style={scope.style}>
				<Popover.Popup aria-label={label} className="daw-ui-popup daw-board-popup nodrag nopan nowheel" onPointerDown={stop} onClick={stop} onWheel={stop}>
					{children(() => setOpen(false))}
				</Popover.Popup>
			</Popover.Positioner>
		</Popover.Portal>
	</Popover.Root>;
}

export function ArtifactRail({ title, displayTitle = title, kind, description, details, moreLabel, quick, actions = [], extra, accessory, back, moreRef, nodeHeader = false, dragHandle = false }) {
	const info = <div className="daw-board-meta"><strong>{title}</strong>
		{description && <span>{description}</span>}{details}</div>;
	return <header className={nodeHeader ? "daw-board-rail daw-wb-node-head" : "daw-board-rail"} data-device={kind} data-design-head={dragHandle ? "1" : undefined}>
		<i className="daw-board-device" aria-hidden="true" />
		<BoardPopover triggerClass="daw-board-name" triggerContent={<span>{displayTitle}</span>} label={title} align="start">{() => info}</BoardPopover>
		{accessory}
		<span className="daw-board-drag" />
		{back && <Button className="daw-board-back nodrag nopan" aria-label={back.label} title={back.label} onClick={back.run}>←</Button>}
		{quick && <Button className="daw-board-quick nodrag nopan" aria-pressed={quick.pressed} onClick={quick.run}>{quick.label}</Button>}
		<BoardPopover triggerClass="daw-board-more" triggerContent="···" label={moreLabel} align="end" buttonRef={moreRef}>{close =>
			<>{info}<div className="daw-board-actions">{actions.filter(Boolean).map(item =>
				<Button key={item.label} aria-pressed={item.pressed} className="daw-board-action" onClick={() => { close(); item.run(); }}>{item.label}</Button>
			)}{extra}</div></>
		}</BoardPopover>
	</header>;
}

export function DialogSurface({ maskClass, panelProps, onClose, children }) {
	const [container, setContainer] = useState(null);
	const sidebar = !maskClass.includes("daw-wb-mask-canvas") && container?.closest('.daw-wb[data-narrow="true"]');
	// Preserve the original canvas positioning context and theme in both panes.
	return <><span ref={setContainer} style={{ display: "contents" }} />{container && <Dialog.Root open onOpenChange={open => { if (!open) onClose?.(); }}>
		<Dialog.Portal container={sidebar || container}>
			<div className={sidebar ? maskClass + " daw-wb-mask-canvas" : maskClass}>
				<Dialog.Backdrop className="daw-ui-dialog-backdrop" />
				<Dialog.Popup {...panelProps} data-slot="dialog-popup">{children}</Dialog.Popup>
			</div>
		</Dialog.Portal>
	</Dialog.Root>}</>;
}

// Keep top-layer documents outside clipped or transformed card toolbars.
export function FullscreenPortal({ children }) {
	return createPortal(children, document.body);
}
