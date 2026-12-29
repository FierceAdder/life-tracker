import '@testing-library/jest-dom/vitest'

// jsdom has no modal dialogs. Focus and Escape are handled by Sheet itself, so opening and closing is enough.
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
}
