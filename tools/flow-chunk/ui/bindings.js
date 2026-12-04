// The host loads one shared controls chunk. Standalone previews also work in
// older hosts that only expose the original native elements.
export let controls = { Button: "button", Select: "select", ActionMenu: null };
export function setWhalesControls(library) {
	controls = library;
}
