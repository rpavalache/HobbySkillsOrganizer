/** Must be called from a user gesture. Rethrows AbortError when the user cancels sharing. */
export async function saveFile(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] })
    return
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  try {
    a.click()
  } finally {
    a.remove()
    // Some browsers start the download asynchronously; revoking at once can cancel it.
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}
