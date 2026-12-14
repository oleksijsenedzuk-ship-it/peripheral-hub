import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const devicesRoot = path.join(root, "devices");

async function collectJson(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectJson(fullPath));
    else if (entry.isFile() && entry.name.endsWith(".json")) files.push(fullPath);
  }
  return files;
}

const files = await collectJson(devicesRoot);
const errors = [];
const profileIds = new Set();
const usbIds = new Map();
let usbIdentityCount = 0;

for (const file of files) {
  const relativePath = path.relative(root, file).replaceAll(path.sep, "/");
  let profile;
  try {
    profile = JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    errors.push(`${relativePath}: invalid JSON (${error.message})`);
    continue;
  }

  const fail = (message) => errors.push(`${relativePath}: ${message}`);
  if (profile.schema_version !== 1) fail("schema_version must be 1");
  if (typeof profile.id !== "string" || !/^[a-z0-9][a-z0-9._-]{2,90}$/.test(profile.id)) {
    fail("id is missing or invalid");
  } else if (profileIds.has(profile.id)) {
    fail(`duplicate cartridge id: ${profile.id}`);
  } else {
    profileIds.add(profile.id);
  }

  if (!["mouse", "keyboard", "microphone", "headset", "wheel", "other"].includes(profile.category)) {
    fail("category is invalid");
  }
  if (!["sample_confirmed", "family_match", "candidate"].includes(profile.identification?.status)) {
    fail("identification.status must describe the confidence of the model match");
  }
  if (typeof profile.identification?.notes !== "string" || !profile.identification.notes.trim()) {
    fail("identification.notes must explain the evidence and limitations");
  }
  if (!["usb_hid", "usb_vendor", "bluetooth_hid"].includes(profile.match?.transport)) {
    fail("match.transport is invalid");
  }
  if (!Array.isArray(profile.match?.usb_ids) || profile.match.usb_ids.length === 0) {
    fail("match.usb_ids must contain at least one observed or documented ID");
  } else {
    for (const match of profile.match.usb_ids) {
      if (!/^0x[0-9A-Fa-f]{4}$/.test(match.vid ?? "") ||
          !/^0x[0-9A-Fa-f]{4}$/.test(match.pid ?? "")) {
        fail("each USB match needs a four-digit hexadecimal vid and pid");
        continue;
      }
      usbIdentityCount += 1;
      const key = `${match.vid.toUpperCase()}:${match.pid.toUpperCase()}`;
      const previous = usbIds.get(key);
      if (previous) fail(`USB ID ${key} is already assigned to ${previous}; resolve the ambiguity before adding another match`);
      else usbIds.set(key, profile.id);
      if (match.role !== undefined && (typeof match.role !== "string" || match.role.length > 160)) {
        fail(`USB ID ${key} has an invalid role label`);
      }
    }
  }

  if (!["template", "unverified", "verified"].includes(profile.protocol?.status)) {
    fail("protocol.status must be template, unverified, or verified");
  }
  if (profile.protocol?.status === "verified" && !profile.protocol.adapter) {
    fail("a verified protocol must name its Rust adapter");
  }
  if (!Array.isArray(profile.protocol?.sources) || profile.protocol.sources.length === 0) {
    fail("protocol.sources must include evidence or research references");
  }
}

if (errors.length) {
  console.error("Device catalog validation failed:");
  for (const error of errors) console.error(` - ${error}`);
  process.exitCode = 1;
} else {
  console.log(`Validated ${files.length} device cartridges and ${usbIdentityCount} USB identities.`);
}
