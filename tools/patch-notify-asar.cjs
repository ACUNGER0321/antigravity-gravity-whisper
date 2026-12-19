#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const cp = require("node:child_process");

const { patchAsarArchive } = require("./asar-patcher.cjs");

const MARKER_START = "// === GRAVITY_WHISPER_NOTIFY_START ===";
const MARKER_END = "// === GRAVITY_WHISPER_NOTIFY_END ===";
const HOOK_SNIPPET = [
  MARKER_START,
  "try { options = require(require('path').join(require('os').homedir(), '.gemini', 'config', 'plugins', 'antigravity-gravity-whisper', 'hooks', 'main-notify-rewrite.cjs'))(options) || options; } catch (_) {}",
  MARKER_END,
].join("\n");

function stripMarker(src) {
  const re = new RegExp(`\\r?\\n?${MARKER_START.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\s\\S]*?${MARKER_END.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\r?\\n?`, "g");
  return src.replace(re, "\n");
}

function patchIpcHandlers(orig, uninstall = false) {
  const cleaned = stripMarker(orig);
  if (uninstall) return cleaned;

  const anchor = "electron_1.ipcMain.handle('notification:send', (event, options) => {";
  const idx = cleaned.indexOf(anchor);
  if (idx === -1) {
    throw new Error("Could not find notification:send handler anchor in dist/ipcHandlers.js");
  }
  const insertPos = idx + anchor.length;
  return cleaned.slice(0, insertPos) + "\n        " + HOOK_SNIPPET.replace(/\n/g, "\n        ") + cleaned.slice(insertPos);
}

function resolveAsarPath(args) {
  const i = args.indexOf("--asar");
  if (i !== -1 && args[i + 1]) return path.resolve(args[i + 1]);
  const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  return path.join(localApp, "Programs", "Antigravity", "resources", "app.asar");
}

function main() {
  const args = process.argv.slice(2);
  const uninstall = args.includes("--uninstall");
  const asarPath = resolveAsarPath(args);
  if (!fs.existsSync(asarPath)) {
    console.error("app.asar not found:", asarPath);
    process.exit(1);
  }

  const resDir = path.dirname(asarPath);
  const buildDir = fs.mkdtempSync(path.join(resDir, ".gw-notify-patch-"));
  try {
    const srcCopy = path.join(buildDir, "source.asar");
    const candidate = path.join(buildDir, "candidate.asar");
    fs.copyFileSync(asarPath, srcCopy);

    const modifierMap = new Map([
      ["dist/ipcHandlers.js", (content) => patchIpcHandlers(content, uninstall)],
    ]);
    const modified = patchAsarArchive(srcCopy, candidate, modifierMap);
    const patchedIpc = modified.get("dist/ipcHandlers.js");
    if (!patchedIpc) throw new Error("dist/ipcHandlers.js was not found in app.asar");

    // Syntax check patched dist/ipcHandlers.js before replacing
    const chkFile = path.join(buildDir, "ipcHandlers.js");
    fs.writeFileSync(chkFile, patchedIpc);
    cp.execFileSync(process.execPath, ["--check", chkFile], { stdio: "pipe" });

    // Atomic replace
    fs.renameSync(candidate, asarPath);
    console.log(
      uninstall
        ? `[gravity-whisper] Stripped 1:1 notification hook from ${asarPath}`
        : `[gravity-whisper] Patched 1:1 notification hook into ${asarPath} (syntax OK)`
    );
  } finally {
    try { fs.rmSync(buildDir, { recursive: true, force: true }); } catch (_) {}
  }
}

main();
