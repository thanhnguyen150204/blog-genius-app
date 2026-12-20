import { lookup } from "node:dns";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { Agent } from "undici";
import { normalizeInputUrl } from "../../../shared/auditInput.js";

function publicAddress(address) {
  return ipaddr.process(address).range() === "unicast";
}

// Check addresses at connection time, including every redirect and linked resource.
const dispatcher = new Agent({
  connections: 6,
  connect: {
    lookup(host, options, callback) {
      lookup(host, { ...options, all: true }, (err, records) => {
        if (err) return callback(err);
        const addresses = records.filter(({ address }) => publicAddress(address));
        if (!addresses.length) return callback(new Error("Public addresses only"));
        if (options.all) return callback(null, addresses);
        callback(null, addresses[0].address, addresses[0].family);
      });
    },
  },
});

export function isPublicTarget(value) {
  const url = normalizeInputUrl(value);
  if (!url) return false;
  const host = new URL(url).hostname.replace(/^\[|\]$/g, "");
  return !isIP(host) || publicAddress(host);
}

export function scanTimeout(parent, timeoutMs) {
  const timeout = AbortSignal.timeout(timeoutMs);
  return parent ? AbortSignal.any([parent, timeout]) : timeout;
}

export async function auditFetch(url, options = {}) {
  const follow = options.redirect !== "manual";
  let target = url;
  for (let hop = 0; hop <= 5; hop++) {
    if (!isPublicTarget(target)) throw new Error("Invalid public URL");
    const response = await fetch(target, { ...options, dispatcher, redirect: "manual" });
    const location = response.headers.get("location");
    if (!follow || !location || ![301, 302, 303, 307, 308].includes(response.status)) {
      return response;
    }
    await response.body?.cancel();
    target = new URL(location, target).href;
  }
  throw new Error("Too many redirects");
}

export async function readAuditBody(response, maxBytes) {
  const chunks = [];
  let size = 0;
  if (!response.body) return Buffer.alloc(0);
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > maxBytes) throw new Error("Response exceeds scan size limit");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}
