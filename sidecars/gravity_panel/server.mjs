import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VERSION = "1.7.0";
const BIND_HOST = "127.0.0.1";
const PORT = parseInt(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || process.env.PORT || "18961", 10) || 18961;
const AUTH_TOKEN = (
  process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN ||
  process.env.ANTIGRAVITY_SIDECAR_AUTH_TOKEN ||
  process.env.ANTIGRAVITY_SIDECAR_WEB_TOKEN ||
  ""
).trim();

const DATA_DIR = path.join(
  process.platform === "win32"
    ? process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming")
    : process.platform === "darwin"
      ? path.join(os.homedir(), "Library", "Application Support")
      : process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"),
  "Antigravity",
  "gravity-whisper"
);
const CONFIG_PATH = path.join(DATA_DIR, "config.json");
const SNAPSHOT_PATH = path.join(DATA_DIR, "activity-snapshot.json");
const NOTIFY_TRIGGER_PATH = path.join(DATA_DIR, "notify-trigger.json");
const CLIENT_JS_PATH = path.join(__dirname, "client.js");
const PANEL_HTML_PATH = path.join(__dirname, "panel.html");
const SENSOR_PS1_PATH = path.join(__dirname, "sensor.ps1");

const DEFAULT_PRIVACY_BLACKLIST = [
  "wechat", "weixin", "qq", "tim", "telegram", "discord", "feishu", "lark",
  "dingtalk", "slack", "whatsapp", "signal", "line",
  "1password", "bitwarden", "keepass", "lastpass", "enpass",
  "alipay", "支付宝", "银行", "bank", "支付", "密码", "password",
  "login", "sign in", "登录", "验证码", "incognito", "inprivate",
  "无痕", "隐私", "私密", "metamask", "wallet",
];

const DEFAULT_CONFIG = {
  enabled: true,
  intensity: "subtle",
  idleMinutes: 8,
  showBadge: true,
  sensorEnabled: true,
  chatContextEnabled: true,
  chatGravityToneEnabled: true,
  chatModelMemoryEnabled: true,
  notifyTakeover: true,
  sensorMinAwaySec: 15,
  privacyBlacklist: DEFAULT_PRIVACY_BLACKLIST,
  triggers: {
    welcomeGreeting: true,
    returnFromAway: true,
    modelSwitch: true,
    newSession: true,
    longIdle: true,
    nekoLink: true,
    buttonHover: true,
    menuOpen: true,
    draftErase: true,
    deepOrbit: true,
  },
  effects: {
    modelStage: true,
    rewriteReveal: true,
    vignettePulse: true,
    ghostCaret: true,
    gravityDust: true,
    gravityPull: true,
    titleFlicker: true,
  },
  customLines: {
    welcomeGreeting: [],
    notifyDoneBody: [],
    notifyWaitBody: [],
    returnOtherAI: [],
    returnVideo: [],
    modelSwitchAway: [],
    modelSwitchCritical: [],
    newSession: [],
    longIdle: [],
    nekoLink: [],
    hoverDelete: [],
    gravityBadge: [],
  },
};

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function normalizeConfig(raw) {
  const c = raw && typeof raw === "object" ? raw : {};
  const triggers = { ...DEFAULT_CONFIG.triggers, ...(c.triggers && typeof c.triggers === "object" ? c.triggers : {}) };
  const effects = { ...DEFAULT_CONFIG.effects, ...(c.effects && typeof c.effects === "object" ? c.effects : {}) };
  const customLines = { ...DEFAULT_CONFIG.customLines };
  if (c.customLines && typeof c.customLines === "object") {
    for (const [k, v] of Object.entries(c.customLines)) {
      if (Array.isArray(v)) {
        customLines[k] = v.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 30);
      }
    }
  }
  const privacyBlacklist = Array.isArray(c.privacyBlacklist)
    ? c.privacyBlacklist.map((s) => String(s || "").trim().toLowerCase()).filter(Boolean).slice(0, 120)
    : [...DEFAULT_PRIVACY_BLACKLIST];

  return {
    enabled: c.enabled !== false,
    intensity: ["subtle", "balanced", "clingy"].includes(c.intensity) ? c.intensity : "subtle",
    idleMinutes: Math.max(1, Math.min(120, Number(c.idleMinutes) || 8)),
    showBadge: c.showBadge !== false,
    sensorEnabled: c.sensorEnabled !== false,
    chatContextEnabled: c.chatContextEnabled !== false,
    chatGravityToneEnabled: c.chatGravityToneEnabled !== false,
    chatModelMemoryEnabled: c.chatModelMemoryEnabled !== false,
    notifyTakeover: c.notifyTakeover !== false,
    sensorMinAwaySec: Math.max(5, Math.min(600, Number(c.sensorMinAwaySec) || 15)),
    privacyBlacklist,
    triggers,
    effects,
    customLines,
  };
}

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return normalizeConfig(JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")));
    }
  } catch (_) {}
  return normalizeConfig(DEFAULT_CONFIG);
}

function saveConfig(next) {
  const normalized = normalizeConfig(next);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = CONFIG_PATH + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(normalized, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, CONFIG_PATH);
  return normalized;
}

function createEmptySnapshot() {
  return {
    date: todayKey(),
    firstSeenAt: Date.now(),
    updatedAt: Date.now(),
    isAgForeground: true,
    currentCategory: "antigravity",
    currentLabel: "Antigravity",
    totalsSecByCategory: {},
    topLabelsByCategory: {},
    lastReturn: null,
    currentMedia: null,
    modelActivity: {
      lastSwitch: null,
      lastHoverOther: null,
      todayAwayCount: 0,
      todaySwitchCount: 0,
    },
    privacySkippedTicks: 0,
  };
}

function loadSnapshot() {
  try {
    if (fs.existsSync(SNAPSHOT_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8"));
      if (parsed && parsed.date === todayKey()) {
        return { ...createEmptySnapshot(), ...parsed };
      }
    }
  } catch (_) {}
  return createEmptySnapshot();
}

function saveSnapshotAtomic(snap) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = SNAPSHOT_PATH + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(snap, null, 2) + "\n", "utf8");
    fs.renameSync(tmp, SNAPSHOT_PATH);
  } catch (_) {}
}

let currentConfig = loadConfig();
let activitySnapshot = loadSnapshot();
let lastCdpStatus = { connected: false, port: null, targetTitle: "", lastInjectedAt: 0, error: "" };

// ---- Foreground & Media Sensor State Machine ----
let sensorProc = null;
let sensorStdoutBuf = "";
let wasAgForeground = true;
let leftAgAt = 0;
let awayBuckets = new Map(); // category -> { sec, label }
let lastSnapshotFlushAt = 0;

function matchesPrivacyBlacklist(text) {
  const lower = String(text || "").toLowerCase();
  if (!lower) return false;
  for (const kw of currentConfig.privacyBlacklist || DEFAULT_PRIVACY_BLACKLIST) {
    if (kw && lower.includes(kw)) return true;
  }
  return false;
}

function sanitizeMediaTitle(rawTitle) {
  let t = String(rawTitle || "").trim();
  if (!t) return "";
  if (matchesPrivacyBlacklist(t)) return "";
  t = t.replace(/[_\-\s]+(?:哔哩哔哩|bilibili|YouTube|网易云音乐|QQ音乐|Spotify).*$/i, "").trim();
  if (t.length > 36) t = t.slice(0, 35) + "…";
  return t;
}

function classifyActivity(procName, rawTitle) {
  const proc = String(procName || "").toLowerCase();
  const title = String(rawTitle || "");
  const lowerTitle = title.toLowerCase();

  if (!proc) return { category: "idle", label: "" };
  if (proc === "antigravity") return { category: "antigravity", label: "Antigravity" };
  if (matchesPrivacyBlacklist(proc) || matchesPrivacyBlacklist(lowerTitle)) {
    return { category: "private", label: "" };
  }

  // Other AI tools / web chats
  const aiMatch = lowerTitle.match(/\b(chatgpt|claude|deepseek|kimi|perplexity|grok|poe|openai|anthropic|gemini)\b/) ||
    title.match(/(豆包|通义千问|元宝|文心一言)/);
  if (aiMatch || /^(cursor|windsurf)$/.test(proc)) {
    const labelMap = {
      chatgpt: "ChatGPT", claude: "Claude", deepseek: "DeepSeek", kimi: "Kimi",
      perplexity: "Perplexity", grok: "Grok", poe: "Poe", openai: "ChatGPT",
      anthropic: "Claude", gemini: "网页版 Gemini", cursor: "Cursor", windsurf: "Windsurf",
    };
    const key = (aiMatch ? aiMatch[1] : proc).toLowerCase();
    return { category: "otherAI", label: labelMap[key] || aiMatch?.[1] || "其他 AI" };
  }

  // Video / streaming
  if (/bilibili|哔哩哔哩/.test(lowerTitle)) return { category: "video", label: "B站" };
  if (/youtube/.test(lowerTitle)) return { category: "video", label: "YouTube" };
  if (/douyin|抖音/.test(lowerTitle)) return { category: "video", label: "抖音" };
  if (/twitch|netflix|iqiyi|爱奇艺|腾讯视频|优酷/.test(lowerTitle) || /^(potplayer|potplayermini64|vlc|mpv)$/.test(proc)) {
    return { category: "video", label: "视频" };
  }

  // Creative / video editing / design
  if (/jianying|capcut/.test(proc) || /剪映/.test(title)) return { category: "creative", label: "剪映" };
  if (/photoshop/.test(proc)) return { category: "creative", label: "Photoshop" };
  if (/premiere|afterfx/.test(proc)) return { category: "creative", label: "Pr/Ae" };
  if (/blender|figma|davinci|obs64/.test(proc)) return { category: "creative", label: proc === "obs64" ? "OBS" : proc };

  // Games
  if (
    /^(steam|steamwebhelper|epicgameslauncher|genshinimpact|yuanshen|starrail|zenlesszonezero|minecraft|leagueclient|valorant|wegame|client-win64-shipping)$/.test(proc) ||
    /(原神|星穹铁道|绝区零|鸣潮|英雄联盟|steam)/i.test(title)
  ) {
    return { category: "game", label: "游戏" };
  }

  // Coding / dev tools
  if (/^(code|code - insiders)$/.test(proc)) return { category: "coding", label: "VS Code" };
  if (/^(windowsterminal|wt|powershell|pwsh|cmd)$/.test(proc)) return { category: "coding", label: "终端" };
  if (/^(idea64|pycharm64|webstorm64|goland64|clion64|rider64|devenv|sublime_text|nvim)$/.test(proc)) {
    return { category: "coding", label: "代码编辑器" };
  }
  if (/github|gitlab|stackoverflow|localhost/.test(lowerTitle)) {
    return { category: "coding", label: "GitHub" };
  }

  // Reading / writing / docs
  if (/^(obsidian|notion|typora|logseq|winword|wps|excel|powerpnt|acrobat|sumatrapdf|foxitpdfreader)$/.test(proc)) {
    return { category: "reading", label: "文档" };
  }
  if (/知乎|掘金|csdn|wikipedia|文档|docs/.test(lowerTitle)) {
    return { category: "reading", label: "阅读" };
  }

  // Music
  if (/^(cloudmusic|qqmusic|spotify|foobar2000|kugou|kwmusic|applemusic)$/.test(proc)) {
    return { category: "music", label: "音乐" };
  }

  // Generic browsers
  if (/^(chrome|msedge|firefox|brave|arc|vivaldi|opera)$/.test(proc)) {
    return { category: "browser", label: "浏览器" };
  }

  if (/^(explorer|searchhost|shellexperiencehost|startmenuexperiencehost|applicationframehost|lockapp)$/.test(proc)) {
    return { category: "system", label: "桌面" };
  }

  return { category: "other", label: "其他应用" };
}

function handleSensorTick(tick) {
  if (!tick || typeof tick !== "object") return;
  const now = Date.now();
  if (activitySnapshot.date !== todayKey()) {
    activitySnapshot = createEmptySnapshot();
  }

  const isAg = Boolean(tick.isAg);
  const cls = classifyActivity(tick.proc, tick.title);

  // Update playing media (strictly when Playing & non-private)
  if (tick.media && tick.media.status === "Playing") {
    const cleanSong = sanitizeMediaTitle(tick.media.title);
    if (cleanSong) {
      activitySnapshot.currentMedia = {
        title: cleanSong,
        artist: String(tick.media.artist || "").trim().slice(0, 32),
        status: "Playing",
        updatedAt: now,
      };
    } else {
      activitySnapshot.currentMedia = null;
    }
  } else {
    activitySnapshot.currentMedia = null;
  }

  activitySnapshot.isAgForeground = isAg;
  activitySnapshot.updatedAt = now;

  if (cls.category === "private") {
    activitySnapshot.privacySkippedTicks = (activitySnapshot.privacySkippedTicks || 0) + 1;
    activitySnapshot.currentCategory = "private";
    activitySnapshot.currentLabel = "已屏蔽隐私窗口";
  } else {
    activitySnapshot.currentCategory = cls.category;
    activitySnapshot.currentLabel = cls.label;
    if (cls.category !== "antigravity" && cls.category !== "idle" && cls.category !== "system") {
      activitySnapshot.totalsSecByCategory[cls.category] = (activitySnapshot.totalsSecByCategory[cls.category] || 0) + 3;
      if (cls.label) activitySnapshot.topLabelsByCategory[cls.category] = cls.label;
    }
  }

  // Foreground state machine transitions
  if (wasAgForeground && !isAg) {
    // Just left Antigravity
    wasAgForeground = false;
    leftAgAt = now;
    awayBuckets = new Map();
  } else if (!wasAgForeground && !isAg) {
    // Still away from Antigravity
    if (cls.category !== "private" && cls.category !== "idle" && cls.category !== "system" && cls.category !== "antigravity") {
      const prev = awayBuckets.get(cls.category) || { sec: 0, label: cls.label };
      prev.sec += 3;
      if (cls.label) prev.label = cls.label;
      awayBuckets.set(cls.category, prev);
    }
  } else if (!wasAgForeground && isAg) {
    // Just returned to Antigravity!
    wasAgForeground = true;
    const awaySec = leftAgAt > 0 ? Math.round((now - leftAgAt) / 1000) : 0;
    let dominantCat = "generic";
    let dominantLabel = "";
    let bestSec = 0;
    for (const [cat, entry] of awayBuckets.entries()) {
      // Give slight priority to otherAI so switching back from ChatGPT/Claude is noticed!
      const score = cat === "otherAI" ? entry.sec * 2.5 : entry.sec;
      if (score > bestSec) {
        bestSec = score;
        dominantCat = cat;
        dominantLabel = entry.label;
      }
    }
    awayBuckets = new Map();
    leftAgAt = 0;

    if (awaySec >= currentConfig.sensorMinAwaySec) {
      const returnInfo = {
        ts: now,
        category: dominantCat,
        label: dominantLabel,
        awaySec,
        awayMin: Math.max(1, Math.round(awaySec / 60)),
        media: activitySnapshot.currentMedia,
      };
      activitySnapshot.lastReturn = returnInfo;
      saveSnapshotAtomic(activitySnapshot);
      lastSnapshotFlushAt = now;

      if (currentConfig.enabled && currentConfig.sensorEnabled && currentConfig.triggers.returnFromAway !== false) {
        void triggerReturnWhisper(returnInfo);
      }
    }
  }

  if (now - lastSnapshotFlushAt >= 15000) {
    lastSnapshotFlushAt = now;
    saveSnapshotAtomic(activitySnapshot);
  }
}

function startSensor() {
  if (process.platform !== "win32" || sensorProc || !currentConfig.sensorEnabled) return;
  if (!fs.existsSync(SENSOR_PS1_PATH)) return;
  try {
    sensorStdoutBuf = "";
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", SENSOR_PS1_PATH, "-IntervalMs", "3000"],
      { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }
    );
    sensorProc = child;
    child.stdout.on("data", (chunk) => {
      sensorStdoutBuf += chunk.toString("utf8");
      const lines = sensorStdoutBuf.split(/\r?\n/);
      sensorStdoutBuf = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          handleSensorTick(JSON.parse(trimmed));
        } catch (_) {}
      }
    });
    child.on("exit", () => {
      if (sensorProc === child) sensorProc = null;
      if (currentConfig.sensorEnabled) {
        const retry = setTimeout(startSensor, 8000);
        retry.unref();
      }
    });
  } catch (_) {
    sensorProc = null;
  }
}

function stopSensor() {
  if (!sensorProc) return;
  const p = sensorProc;
  sensorProc = null;
  try { p.kill(); } catch (_) {}
}

// ---- CDP Bridge ----
function findDevToolsPort() {
  const candidates = [];
  if (process.platform === "win32") {
    const appData = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
    candidates.push(path.join(appData, "Antigravity", "DevToolsActivePort"));
    candidates.push(path.join(appData, "antigravity", "DevToolsActivePort"));
  } else if (process.platform === "darwin") {
    candidates.push(path.join(os.homedir(), "Library", "Application Support", "Antigravity", "DevToolsActivePort"));
  } else {
    candidates.push(path.join(os.homedir(), ".config", "Antigravity", "DevToolsActivePort"));
  }
  for (const p of candidates) {
    try {
      if (!fs.existsSync(p)) continue;
      const firstLine = fs.readFileSync(p, "utf8").split(/\r?\n/)[0].trim();
      const port = parseInt(firstLine, 10);
      if (port > 0 && port < 65536) return port;
    } catch (_) {}
  }
  return 0;
}

async function fetchHubTargets(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2500) });
  if (!res.ok) throw new Error(`CDP /json/list HTTP ${res.status}`);
  const list = await res.json();
  if (!Array.isArray(list)) return [];
  return list.filter((t) => {
    if (!t || t.type !== "page" || !t.webSocketDebuggerUrl) return false;
    const url = String(t.url || "");
    if (!/^https?:\/\/(127\.0\.0\.1|localhost):\d+/i.test(url)) return false;
    if (url.includes("devtools://") || url.startsWith("plugin://")) return false;
    if (url.startsWith(`http://127.0.0.1:${PORT}/`) || url.startsWith(`http://localhost:${PORT}/`)) return false;
    return true;
  });
}

function cdpEval(wsUrl, expression, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const ws = new WebSocket(wsUrl);
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { ws.close(); } catch (_) {}
      reject(new Error("CDP eval timeout"));
    }, timeoutMs);

    ws.addEventListener("open", () => {
      ws.send(
        JSON.stringify({
          id: 1,
          method: "Runtime.evaluate",
          params: { expression, returnByValue: true, awaitPromise: false },
        })
      );
    });

    ws.addEventListener("message", (ev) => {
      try {
        const msg = JSON.parse(String(ev.data || ""));
        if (msg.id !== 1) return;
        settled = true;
        clearTimeout(timer);
        try { ws.close(); } catch (_) {}
        if (msg.result && msg.result.exceptionDetails) {
          reject(new Error(msg.result.exceptionDetails.text || "Runtime exception"));
        } else {
          resolve(msg.result && msg.result.result ? msg.result.result.value : null);
        }
      } catch (err) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          try { ws.close(); } catch (_) {}
          reject(err);
        }
      }
    });

    ws.addEventListener("error", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error("CDP WebSocket error"));
    });
  });
}

async function evalOnHub(expression) {
  const port = findDevToolsPort();
  if (!port) {
    lastCdpStatus = { ...lastCdpStatus, connected: false, port: null, error: "未检测到本地调试端口（请通过桌面快捷方式启动 Antigravity）" };
    return { ok: false, error: lastCdpStatus.error };
  }
  const targets = await fetchHubTargets(port);
  if (targets.length === 0) {
    lastCdpStatus = { ...lastCdpStatus, connected: false, port, error: "未找到 Antigravity 主窗口页面目标" };
    return { ok: false, error: lastCdpStatus.error };
  }
  const target = targets.find((t) => /antigravity/i.test(String(t.title || ""))) || targets[0];
  const value = await cdpEval(target.webSocketDebuggerUrl, expression);
  lastCdpStatus = {
    connected: true,
    port,
    targetTitle: String(target.title || ""),
    lastInjectedAt: lastCdpStatus.lastInjectedAt,
    error: "",
  };
  return { ok: true, value, target };
}

async function ensureInjected(force = false) {
  try {
    if (!force) {
      const check = await evalOnHub("window.__gravityWhisper ? window.__gravityWhisper.version : null");
      if (check.ok && check.value === VERSION) {
        return { ok: true, alreadyMounted: true };
      }
      if (!check.ok) return check;
    }
    const clientSource = fs.readFileSync(CLIENT_JS_PATH, "utf8");
    const expr = `(${clientSource})(${JSON.stringify(currentConfig)})`;
    const res = await evalOnHub(expr);
    if (res.ok) {
      lastCdpStatus.lastInjectedAt = Date.now();
    }
    return res;
  } catch (err) {
    lastCdpStatus = { ...lastCdpStatus, connected: false, error: err?.message || String(err) };
    return { ok: false, error: lastCdpStatus.error };
  }
}

async function triggerReturnWhisper(returnInfo) {
  try {
    const inj = await ensureInjected(false);
    if (!inj.ok) return;
    await evalOnHub(`window.__gravityWhisper && window.__gravityWhisper.onReturnFromAway(${JSON.stringify(returnInfo)})`);
  } catch (_) {}
}

let lastHandledNotifyTs = 0;
async function checkNotifyTriggerFile() {
  try {
    if (!fs.existsSync(NOTIFY_TRIGGER_PATH)) return;
    const raw = fs.readFileSync(NOTIFY_TRIGGER_PATH, "utf8");
    const data = JSON.parse(raw);
    const ts = Number(data && data.ts) || 0;
    if (!ts || ts <= lastHandledNotifyTs || Date.now() - ts > 60000) return;
    lastHandledNotifyTs = ts;
    try { fs.unlinkSync(NOTIFY_TRIGGER_PATH); } catch (_) {}
    if (!currentConfig.enabled || currentConfig.notifyTakeover === false) return;
    const inj = await ensureInjected(false);
    if (!inj.ok) return;
    await evalOnHub(
      `window.__gravityWhisper && window.__gravityWhisper.sendNativeNotification(${JSON.stringify({
        conversationId: data.conversationId || "",
      })})`
    );
  } catch (_) {}
}

async function pushConfigToHub(cfg) {
  const res = await ensureInjected(false);
  if (!res.ok) return res;
  return evalOnHub(`window.__gravityWhisper && window.__gravityWhisper.updateConfig(${JSON.stringify(cfg)})`);
}

async function syncModelTelemetryFromHub() {
  try {
    if (!currentConfig.enabled || currentConfig.chatModelMemoryEnabled === false) return;
    if (!lastCdpStatus.connected) return;
    const res = await evalOnHub("window.__gravityWhisper && window.__gravityWhisper.getModelTelemetry ? window.__gravityWhisper.getModelTelemetry() : null");
    if (!res || !res.ok || !res.value || typeof res.value !== "object") return;
    const tel = res.value;
    if (activitySnapshot.date !== todayKey()) {
      activitySnapshot = createEmptySnapshot();
    }
    const ma = activitySnapshot.modelActivity || {
      lastSwitch: null,
      lastHoverOther: null,
      todayAwayCount: 0,
      todaySwitchCount: 0,
    };
    let dirty = false;
    if (tel.lastSwitch && tel.lastSwitch.ts && (!ma.lastSwitch || tel.lastSwitch.ts > ma.lastSwitch.ts)) {
      ma.lastSwitch = tel.lastSwitch;
      ma.todaySwitchCount = (ma.todaySwitchCount || 0) + 1;
      if (tel.lastSwitch.kind === "away") {
        ma.todayAwayCount = (ma.todayAwayCount || 0) + 1;
      }
      dirty = true;
    }
    if (tel.lastHoverOther && tel.lastHoverOther.ts && (!ma.lastHoverOther || tel.lastHoverOther.ts > ma.lastHoverOther.ts)) {
      ma.lastHoverOther = tel.lastHoverOther;
      dirty = true;
    }
    if (dirty) {
      activitySnapshot.modelActivity = ma;
      activitySnapshot.updatedAt = Date.now();
      saveSnapshotAtomic(activitySnapshot);
    }
  } catch (_) {}
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 512 * 1024) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function checkAuth(req, urlObj) {
  if (!AUTH_TOKEN) return true;
  const headerTok = (req.headers["x-sidecar-token"] || "").toString().trim();
  const queryTok = (urlObj.searchParams.get("token") || "").trim();
  return headerTok === AUTH_TOKEN || queryTok === AUTH_TOKEN;
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || "/", `http://${BIND_HOST}:${PORT}`);
  const pathname = urlObj.pathname;

  if (pathname === "/health") {
    return sendJson(res, 200, { ok: true, version: VERSION, cdp: lastCdpStatus, sensorRunning: Boolean(sensorProc) });
  }

  if (pathname === "/logo.jpg") {
    try {
      const logoPath = path.join(__dirname, "..", "..", "assets", "logo.jpg");
      const img = fs.readFileSync(logoPath);
      res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600" });
      res.end(img);
    } catch (_) {
      res.writeHead(404);
      res.end();
    }
    return;
  }

  if (pathname === "/" || pathname === "/index.html") {
    try {
      const html = fs.readFileSync(PANEL_HTML_PATH, "utf8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(html);
    } catch (err) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Failed to load panel.html: " + err.message);
    }
    return;
  }

  if (pathname.startsWith("/api/")) {
    if (!checkAuth(req, urlObj)) {
      return sendJson(res, 401, { ok: false, error: "Unauthorized" });
    }

    if (pathname === "/api/state" && req.method === "GET") {
      await ensureInjected(false);
      await syncModelTelemetryFromHub();
      let stats = null;
      if (lastCdpStatus.connected) {
        const sRes = await evalOnHub("window.__gravityWhisper ? window.__gravityWhisper.getStats() : null").catch(() => null);
        if (sRes && sRes.ok) stats = sRes.value;
      }
      return sendJson(res, 200, {
        ok: true,
        version: VERSION,
        config: currentConfig,
        cdp: lastCdpStatus,
        stats,
        sensor: {
          running: Boolean(sensorProc),
          snapshot: activitySnapshot,
        },
      });
    }

    if (pathname === "/api/config" && req.method === "POST") {
      try {
        const body = await readJsonBody(req);
        currentConfig = saveConfig({ ...currentConfig, ...body });
        if (currentConfig.sensorEnabled) startSensor();
        else stopSensor();
        const pushRes = await pushConfigToHub(currentConfig);
        return sendJson(res, 200, { ok: true, config: currentConfig, synced: Boolean(pushRes && pushRes.ok), cdp: lastCdpStatus });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/clear-activity" && req.method === "POST") {
      activitySnapshot = createEmptySnapshot();
      saveSnapshotAtomic(activitySnapshot);
      return sendJson(res, 200, { ok: true, snapshot: activitySnapshot });
    }

    if (pathname === "/api/preview" && req.method === "POST") {
      try {
        const body = await readJsonBody(req);
        const kind = String(body.kind || "modelSwitchAway");
        const inj = await ensureInjected(false);
        if (!inj.ok) return sendJson(res, 200, { ok: false, error: inj.error, cdp: lastCdpStatus });
        const pRes = await evalOnHub(`window.__gravityWhisper && window.__gravityWhisper.preview(${JSON.stringify(kind)})`);
        return sendJson(res, 200, { ok: Boolean(pRes && pRes.ok), result: pRes?.value || null, cdp: lastCdpStatus });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/reinject" && req.method === "POST") {
      const resInj = await ensureInjected(true);
      return sendJson(res, 200, { ok: Boolean(resInj && resInj.ok), cdp: lastCdpStatus });
    }
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Not found");
});

server.listen(PORT, BIND_HOST, () => {
  console.log(`[gravity-whisper] v${VERSION} sidecar listening on http://${BIND_HOST}:${PORT}`);
  if (currentConfig.sensorEnabled) startSensor();
  void ensureInjected(false);
  // Fast cold-start retries so the initial launch greeting is caught immediately
  for (const delay of [800, 2000, 4000]) {
    const t = setTimeout(() => { void ensureInjected(false); }, delay);
    t.unref();
  }
  const timer = setInterval(() => {
    void ensureInjected(false).then(() => syncModelTelemetryFromHub());
  }, 5000);
  timer.unref();
  const notifyPoller = setInterval(() => {
    void checkNotifyTriggerFile();
  }, 1500);
  notifyPoller.unref();
});

const shutdown = () => {
  stopSensor();
  saveSnapshotAtomic(activitySnapshot);
  server.close(() => process.exit(0));
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
