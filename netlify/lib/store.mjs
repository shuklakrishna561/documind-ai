import { getStore } from "@netlify/blobs";
import fs from "node:fs/promises";
import path from "node:path";

const DRIVER = process.env.STORE_DRIVER || (process.env.NETLIFY ? "blobs" : "fs");
const FS_ROOT = path.resolve(process.env.STORE_ROOT || "data/netlify-store");

let blobStorePromise = null;
function blobStore() {
  if (!blobStorePromise) {
    const siteID = process.env.NETLIFY_BLOBS_SITE_ID;
    const token = process.env.NETLIFY_BLOBS_TOKEN;
    blobStorePromise = Promise.resolve(
      siteID && token
        ? getStore({ name: "documind", siteID, token })
        : getStore("documind")
    );
  }
  return blobStorePromise;
}

function safePath(key) {
  const rel = key.replace(/^\/+/, "");
  if (rel.split("/").includes("..")) throw new Error("Invalid store key");
  return path.join(FS_ROOT, rel);
}

async function fsList(prefix) {
  const dir = path.join(FS_ROOT, prefix.replace(/\/$/, ""));
  const out = [];
  async function walk(current) {
    let entries;
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else out.push(path.relative(FS_ROOT, full).split(path.sep).join("/"));
    }
  }
  await walk(dir);
  return out.filter((key) => key.startsWith(prefix));
}

export const store = {
  async getJSON(key) {
    if (DRIVER === "blobs") {
      const s = await blobStore();
      return (await s.get(key, { type: "json" })) ?? null;
    }
    try {
      return JSON.parse(await fs.readFile(safePath(key), "utf8"));
    } catch {
      return null;
    }
  },

  async setJSON(key, value) {
    if (DRIVER === "blobs") {
      const s = await blobStore();
      return s.setJSON(key, value);
    }
    const file = safePath(key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(value), "utf8");
  },

  async getBuffer(key) {
    if (DRIVER === "blobs") {
      const s = await blobStore();
      const buf = await s.get(key, { type: "arrayBuffer" });
      return buf ? Buffer.from(buf) : null;
    }
    try {
      return await fs.readFile(safePath(key));
    } catch {
      return null;
    }
  },

  async setBuffer(key, buffer) {
    if (DRIVER === "blobs") {
      const s = await blobStore();
      return s.set(key, new Blob([buffer]));
    }
    const file = safePath(key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, buffer);
  },

  async delete(key) {
    if (DRIVER === "blobs") {
      const s = await blobStore();
      return s.delete(key);
    }
    try {
      await fs.unlink(safePath(key));
    } catch {
      // ignore missing
    }
  },

  async list(prefix) {
    if (DRIVER === "blobs") {
      const s = await blobStore();
      const { blobs } = await s.list({ prefix });
      return blobs.map((entry) => entry.key).filter((key) => key.startsWith(prefix));
    }
    return fsList(prefix);
  },
};
