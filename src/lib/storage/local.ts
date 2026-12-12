import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StorageDriver } from "./index";

export class LocalStorage implements StorageDriver {
  private root: string;
  constructor(dir: string, private publicPrefix: string) {
    this.root = path.resolve(process.cwd(), dir);
  }
  private file(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) throw new Error("Invalid storage key");
    return full;
  }
  async put(key: string, data: Buffer) {
    const full = this.file(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data);
  }
  async get(key: string) {
    return readFile(this.file(key)).catch(() => null);
  }
  async delete(key: string) {
    await unlink(this.file(key)).catch(() => {});
  }
  url(key: string) {
    return `${this.publicPrefix}/${key}`;
  }
}
