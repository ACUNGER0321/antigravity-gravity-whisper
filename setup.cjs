#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const cp = require("node:child_process");

const REPO_ROOT = __dirname;
const PLUGIN_ID = "antigravity-gravity-whisper";
const CONFIG_DIR = process.env.ANTIGRAVITY_CONFIG_DIR
  ? path.resolve(process.env.ANTIGRAVITY_CONFIG_DIR)
  : path.join(os.homedir(), ".gemini", "config");
const PLUGIN_DST = path.join(CONFIG_DIR, "plugins", PLUGIN_ID);

const FILES_TO_COPY = [
  "plugin.json",
  "hooks.json",
  "README.md",
  "assets/logo.jpg",
  "assets/logo.svg",
  "hooks/inject-context.cjs",
  "hooks/main-notify-rewrite.cjs",
  "sidecars/gravity_panel/sidecar.json",
  "sidecars/gravity_panel/server.mjs",
  "sidecars/gravity_panel/client.js",
  "sidecars/gravity_panel/panel.html",
  "sidecars/gravity_panel/sensor.ps1",
  "tools/asar-patcher.cjs",
  "tools/patch-notify-asar.cjs",
];

function resolveNodeExecutable() {
  const execPath = process.execPath;
  if (execPath && /^node(\.exe)?$/i.test(path.basename(execPath)) && fs.existsSync(execPath)) {
    return execPath.replace(/\\/g, "/");
  }
  return "node";
}

function resolveAsarPath(explicitAsar) {
  if (explicitAsar && fs.existsSync(explicitAsar)) return path.resolve(explicitAsar);
  const candidates = [];
  if (process.platform === "win32") {
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    candidates.push(path.join(localApp, "Programs", "Antigravity", "resources", "app.asar"));
  } else if (process.platform === "darwin") {
    candidates.push("/Applications/Antigravity.app/Contents/Resources/app.asar");
  } else {
    candidates.push(
      "/opt/Antigravity/resources/app.asar",
      "/usr/share/antigravity/resources/app.asar",
      path.join(os.homedir(), ".local", "share", "antigravity", "resources", "app.asar")
    );
  }
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return "";
}

function copyPluginFiles() {
  fs.mkdirSync(PLUGIN_DST, { recursive: true });
  for (const rel of FILES_TO_COPY) {
    const src = path.join(REPO_ROOT, rel);
    const dst = path.join(PLUGIN_DST, rel);
    if (!fs.existsSync(src)) continue;
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }

  // Write the resolved node executable path into deployed sidecar.json
  const sidecarJsonPath = path.join(PLUGIN_DST, "sidecars", "gravity_panel", "sidecar.json");
  if (fs.existsSync(sidecarJsonPath)) {
    const sc = JSON.parse(fs.readFileSync(sidecarJsonPath, "utf8"));
    sc.command = resolveNodeExecutable();
    fs.writeFileSync(sidecarJsonPath, JSON.stringify(sc, null, 2) + "\n", "utf8");
  }
  console.log(`[gravity-whisper] Plugin files deployed to: ${PLUGIN_DST}`);
}

function ensureWindowsShortcuts() {
  if (process.platform !== "win32") return;
  const ps = [
    "$ws = New-Object -ComObject WScript.Shell",
    "$want = '--remote-debugging-port=0 --remote-debugging-address=127.0.0.1'",
    "foreach ($p in @(\"$env:USERPROFILE\\Desktop\\Antigravity.lnk\", \"$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\\Antigravity.lnk\")) {",
    "  if (Test-Path $p) {",
    "    $s = $ws.CreateShortcut($p)",
    "    if (-not ($s.Arguments -like '*--remote-debugging-port*')) {",
    "      $s.Arguments = $want",
    "      $s.Save()",
    "      Write-Output \"[gravity-whisper] Added loopback CDP flag to shortcut: $p\"",
    "    }",
    "  }",
    "}",
  ].join("\n");
  try {
    const out = cp.execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    if (out.trim()) console.log(out.trim());
  } catch (err) {
    console.warn("[gravity-whisper] Shortcut check skipped:", err.message);
  }
}

function runNotifyPatch(uninstall, asarPath) {
  if (!asarPath) {
    console.warn("[gravity-whisper] Antigravity app.asar not found; skipping 1:1 notification hook.");
    return;
  }
  const patcher = path.join(REPO_ROOT, "tools", "patch-notify-asar.cjs");
  const args = [patcher, "--asar", asarPath];
  if (uninstall) args.push("--uninstall");
  try {
    cp.execFileSync(process.execPath, args, { stdio: "inherit" });
  } catch (err) {
    console.error("[gravity-whisper] Could not patch app.asar (make sure Antigravity is closed first):", err.message);
    process.exitCode = 1;
  }
}

function main() {
  const args = process.argv.slice(2);
  const uninstall = args.includes("--uninstall");
  const skipNotify = args.includes("--no-notify");
  const asarIdx = args.indexOf("--asar");
  const explicitAsar = asarIdx !== -1 ? args[asarIdx + 1] : "";
  const asarPath = resolveAsarPath(explicitAsar);

  if (uninstall) {
    if (!skipNotify && asarPath) {
      runNotifyPatch(true, asarPath);
    }
    if (fs.existsSync(PLUGIN_DST)) {
      fs.rmSync(PLUGIN_DST, { recursive: true, force: true });
      console.log(`[gravity-whisper] Removed plugin directory: ${PLUGIN_DST}`);
    } else {
      console.log("[gravity-whisper] Plugin directory not present.");
    }
    console.log("[gravity-whisper] Uninstall complete. Restart Antigravity to finish.");
    return;
  }

  copyPluginFiles();
  ensureWindowsShortcuts();
  if (!skipNotify) {
    runNotifyPatch(false, asarPath);
  } else {
    console.log("[gravity-whisper] Skipped app.asar notification hook (--no-notify).");
  }
  console.log("[gravity-whisper] Installation complete! Launch Antigravity via its Desktop / Start Menu shortcut.");
}

main();
