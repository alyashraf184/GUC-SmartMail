import { cp, mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");
const extensionSource = resolve(root, "extension");
const extensionDist = resolve(root, "dist-extension");

await rm(extensionDist, { force: true, recursive: true });
await mkdir(extensionDist, { recursive: true });
await cp(dist, extensionDist, { recursive: true });
await cp(resolve(extensionSource, "manifest.json"), resolve(extensionDist, "manifest.json"));
await cp(resolve(extensionSource, "content.js"), resolve(extensionDist, "content.js"));

console.log(`Extension package ready: ${extensionDist}`);
