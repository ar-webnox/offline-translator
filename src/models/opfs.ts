/** Main-thread helpers over the Origin Private File System. Heavy writes happen in download.worker.ts. */
const ROOT = "models";

export const opfsSupported = (): boolean => typeof navigator !== "undefined" && !!navigator.storage?.getDirectory;

interface IterableDir { entries(): AsyncIterable<[string, FileSystemHandle]> }

async function root(create = true): Promise<FileSystemDirectoryHandle> {
  const base = await navigator.storage.getDirectory();
  return base.getDirectoryHandle(ROOT, { create });
}

async function dirBytes(dir: FileSystemDirectoryHandle): Promise<number> {
  let total = 0;
  for await (const [, h] of (dir as unknown as IterableDir).entries()) {
    if (h.kind === "file") total += (await (h as FileSystemFileHandle).getFile()).size;
    else total += await dirBytes(h as FileSystemDirectoryHandle);
  }
  return total;
}

export async function modelBytesOnDisk(): Promise<number> {
  if (!opfsSupported()) return 0;
  try { return await dirBytes(await root(false)); } catch { return 0; }
}

export async function listModelDirs(): Promise<string[]> {
  if (!opfsSupported()) return [];
  try {
    const out: string[] = [];
    for await (const [name, h] of (await root(false) as unknown as IterableDir).entries()) if (h.kind === "directory") out.push(name);
    return out;
  } catch { return []; }
}

/** A just-closed worker handle can still hold a lock for a moment, so removal retries briefly before giving up. */
export async function removeModelFiles(modelId: string): Promise<void> {
  if (!opfsSupported()) return;
  for (let attempt = 0; ; attempt++) {
    try { await (await root(false)).removeEntry(modelId, { recursive: true }); return; }
    catch (e) {
      const name = (e as DOMException).name;
      if (name === "NotFoundError") return;
      if (name !== "NoModificationAllowedError" || attempt >= 5) throw e;
      await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
    }
  }
}

export async function removeAllModelFiles(): Promise<void> {
  if (!opfsSupported()) return;
  for (let attempt = 0; ; attempt++) {
    try { await (await navigator.storage.getDirectory()).removeEntry(ROOT, { recursive: true }); return; }
    catch (e) {
      const name = (e as DOMException).name;
      if (name === "NotFoundError") return;
      if (name !== "NoModificationAllowedError" || attempt >= 5) throw e;
      await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
    }
  }
}

/** Engines receive model bytes through this function – they never touch storage or the network directly. */
export async function readModelFile(modelId: string, path: string): Promise<ArrayBuffer> {
  let dir = await (await root(false)).getDirectoryHandle(modelId);
  const parts = path.split("/");
  const name = parts.pop() as string;
  for (const p of parts) dir = await dir.getDirectoryHandle(p);
  return (await (await dir.getFileHandle(name)).getFile()).arrayBuffer();
}

/** Size of a stored model file or null when it is missing. Cheap check used before loading a model. */
export async function modelFileSize(modelId: string, path: string): Promise<number | null> {
  try {
    let dir = await (await root(false)).getDirectoryHandle(modelId);
    const parts = path.split("/");
    const name = parts.pop() as string;
    for (const p of parts) dir = await dir.getDirectoryHandle(p);
    return (await (await dir.getFileHandle(name)).getFile()).size;
  } catch { return null; }
}
