/** Opens a dialog without marking anything in it. The browser would focus the first
    field or button, and its outline looks as if that one were already chosen. */
export function openDialog(dialog: HTMLDialogElement) {
  dialog.showModal()
  dialog.tabIndex = -1
  dialog.focus()
}
