/**
 * Safe ArrayBuffer ownership & MessagePort transfer helpers.
 * Prevents detaching pooled Buffer.allocUnsafe slabs, offset views, or recorder-owned journal buffers.
 */

export function isTransferableExclusive(view: Uint8Array): boolean {
  if (typeof SharedArrayBuffer !== 'undefined' && view.buffer instanceof SharedArrayBuffer) {
    return false
  }
  return view.byteOffset === 0 && view.byteLength === view.buffer.byteLength
}

/**
 * Copies the exact visible slice [byteOffset .. byteOffset + byteLength) into a brand-new exact ArrayBuffer.
 */
export function cloneExactView(view: Uint8Array): Uint8Array {
  const copy = new Uint8Array(view.byteLength)
  copy.set(view)
  return copy
}

/**
 * Prepares bytes for MessagePort transfer:
 * - If sender still retains a reference (e.g. Jin journal), ALWAYS clones into a fresh exact buffer.
 * - If view is pooled/offset/shared, ALWAYS clones into a fresh exact buffer.
 * - Only transfers the original ArrayBuffer when sender relinquishes ownership AND view is exact/exclusive.
 */
export function prepareBridgeBytes(
  view: Uint8Array,
  retainedBySender: boolean,
): { readonly bytes: Uint8Array; readonly transferList: ArrayBuffer[] } {
  if (retainedBySender || !isTransferableExclusive(view)) {
    const cloned = cloneExactView(view)
    return {
      bytes: cloned,
      transferList: [cloned.buffer as ArrayBuffer],
    }
  }
  return {
    bytes: view,
    transferList: [view.buffer as ArrayBuffer],
  }
}
