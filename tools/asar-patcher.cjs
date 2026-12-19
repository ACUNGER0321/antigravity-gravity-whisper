#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const crypto = require("node:crypto");

const INTEGRITY_BLOCK_SIZE = 4 * 1024 * 1024;

function computeIntegrity(buf) {
  const fullHash = crypto.createHash("sha256").update(buf).digest("hex");
  const blocks = [];
  if (buf.length === 0) {
    blocks.push(fullHash);
  } else {
    for (let offset = 0; offset < buf.length; offset += INTEGRITY_BLOCK_SIZE) {
      const end = Math.min(offset + INTEGRITY_BLOCK_SIZE, buf.length);
      blocks.push(crypto.createHash("sha256").update(buf.subarray(offset, end)).digest("hex"));
    }
  }
  return {
    algorithm: "SHA256",
    hash: fullHash,
    blockSize: INTEGRITY_BLOCK_SIZE,
    blocks,
  };
}

function readAsarLayout(asarPath) {
  const buf = fs.readFileSync(asarPath);
  if (buf.length < 16) {
    throw new Error("Invalid ASAR archive: file too small");
  }
  const headerPickleSize = buf.readUInt32LE(4);
  const jsonByteLength = buf.readUInt32LE(12);
  const dataOffset = 8 + headerPickleSize;
  if (16 + jsonByteLength > buf.length || dataOffset > buf.length) {
    throw new Error("Invalid ASAR archive: corrupted header sizes");
  }
  const header = JSON.parse(buf.subarray(16, 16 + jsonByteLength).toString("utf8"));
  return { buf, header, dataOffset };
}

function encodeAsarHeader(headerObj) {
  const jsonBuf = Buffer.from(JSON.stringify(headerObj), "utf8");
  const headerPayloadSize = (jsonBuf.length + 4 + 3) & ~3;
  const headerPickleSize = headerPayloadSize + 4;
  const padLen = headerPayloadSize - 4 - jsonBuf.length;

  const prefix = Buffer.alloc(16);
  prefix.writeUInt32LE(4, 0);
  prefix.writeUInt32LE(headerPickleSize, 4);
  prefix.writeUInt32LE(headerPayloadSize, 8);
  prefix.writeUInt32LE(jsonBuf.length, 12);

  return padLen > 0
    ? Buffer.concat([prefix, jsonBuf, Buffer.alloc(padLen)])
    : Buffer.concat([prefix, jsonBuf]);
}

function walkFiles(node, prefix, out) {
  if (!node || typeof node !== "object" || !node.files) return;
  for (const [name, child] of Object.entries(node.files)) {
    const rel = prefix ? `${prefix}/${name}` : name;
    if (child && child.files) {
      walkFiles(child, rel, out);
    } else if (child && child.offset !== undefined && !child.unpacked && !child.link) {
      out.push({ rel, node: child });
    }
  }
}

function patchAsarArchive(srcPath, dstPath, modifierMap) {
  const { buf, header, dataOffset } = readAsarLayout(srcPath);
  const entries = [];
  walkFiles(header, "", entries);

  const modified = new Map();
  const payloadChunks = [];
  let cursor = 0;

  for (const { rel, node } of entries) {
    const origOffset = Number(node.offset);
    const origSize = Number(node.size);
    let chunk = buf.subarray(dataOffset + origOffset, dataOffset + origOffset + origSize);

    if (modifierMap && modifierMap.has(rel)) {
      const fn = modifierMap.get(rel);
      const nextContent = fn(chunk.toString("utf8"), rel);
      chunk = Buffer.isBuffer(nextContent) ? nextContent : Buffer.from(String(nextContent), "utf8");
      modified.set(rel, chunk.toString("utf8"));
      if (node.integrity) {
        node.integrity = computeIntegrity(chunk);
      }
    }

    node.offset = String(cursor);
    node.size = chunk.length;
    payloadChunks.push(chunk);
    cursor += chunk.length;
  }

  const headerBuf = encodeAsarHeader(header);
  const fd = fs.openSync(dstPath, "w");
  try {
    fs.writeSync(fd, headerBuf);
    for (const chunk of payloadChunks) {
      if (chunk.length > 0) {
        fs.writeSync(fd, chunk);
      }
    }
  } finally {
    fs.closeSync(fd);
  }

  return modified;
}

module.exports = {
  readAsarLayout,
  patchAsarArchive,
};
