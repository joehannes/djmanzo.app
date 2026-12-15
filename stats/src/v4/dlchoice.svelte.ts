/**
 * Which system the visitor is downloading for, shared by the bar's system
 * menu and the main Download button: the bar sets it and calls the button to
 * attention (`pulse`), the button offers that system's files.
 */

import { osOf, systemOf, type System } from "./download";

/**
 * `pulse`: when the bar last called the main button to attention (`performance.now()`), 0 for never.
 * `downloaded`: when a file was last asked for (`performance.now()`), 0 for never: the page says "have fun".
 * `phone`: the visitor is on a phone or tablet, where djmanzo does not run: the button offers to send the link to a computer, not a file.
 */
export const choice = $state<{ os: System; pulse: number; downloaded: number; phone: boolean }>({ os: "mac", pulse: 0, downloaded: 0, phone: false });

let started = false;

/** The visitor's own system, once. */
export function start() {
  if (started) return;
  started = true;
  const os = osOf(navigator.userAgent);
  choice.os = systemOf(os);
  choice.phone = os === "phone";
}

/** Switch to `os` and call the main Download button to attention. */
export function chooseSystem(os: System) {
  choice.os = os;
  // Choosing a system is asking for its files, on a phone too.
  choice.phone = false;
  choice.pulse = performance.now();
}
