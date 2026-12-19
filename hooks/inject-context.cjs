#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const EMPTY_RESULT = JSON.stringify({ injectSteps: [], terminationBehavior: "" });

const CAT_NAMES = {
  otherAI: "其他 AI",
  video: "视频",
  game: "游戏",
  creative: "剪辑/创作",
  coding: "编程",
  reading: "阅读/文档",
  music: "音乐",
  browser: "网页浏览",
  other: "其他应用",
};

function getDataDir() {
  const base =
    process.platform === "win32"
      ? process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming")
      : process.platform === "darwin"
        ? path.join(os.homedir(), "Library", "Application Support")
        : process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  return path.join(base, "Antigravity", "gravity-whisper");
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (_) {
    return null;
  }
}

function writeJsonAtomic(filePath, data) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
    fs.renameSync(tmp, filePath);
  } catch (_) {}
}

function fmtMins(sec) {
  const m = Math.round((Number(sec) || 0) / 60);
  return m >= 1 ? `${m} 分钟` : `${Math.round(Number(sec) || 0)} 秒`;
}

function main() {
  let rawStdin = "";
  try {
    rawStdin = fs.readFileSync(0, "utf8");
  } catch (_) {
    process.stdout.write(EMPTY_RESULT);
    return;
  }

  let input = {};
  try {
    input = rawStdin.trim() ? JSON.parse(rawStdin) : {};
  } catch (_) {
    process.stdout.write(EMPTY_RESULT);
    return;
  }

  // Only consider injecting at turn start (invocationNum === 0) to avoid repeating after tool calls
  if (typeof input.invocationNum === "number" && input.invocationNum !== 0) {
    process.stdout.write(EMPTY_RESULT);
    return;
  }

  const dataDir = getDataDir();
  const cfg = readJsonSafe(path.join(dataDir, "config.json")) || {
    enabled: true,
    intensity: "subtle",
    chatContextEnabled: true,
    chatGravityToneEnabled: true,
    chatModelMemoryEnabled: true,
  };
  if (cfg.enabled === false) {
    process.stdout.write(EMPTY_RESULT);
    return;
  }

  const contextOn = cfg.chatContextEnabled !== false;
  const toneOn = cfg.chatGravityToneEnabled !== false;
  const modelMemOn = cfg.chatModelMemoryEnabled !== false;
  const intensity = ["subtle", "balanced", "clingy"].includes(cfg.intensity) ? cfg.intensity : "subtle";

  if (!contextOn && !toneOn && !modelMemOn) {
    process.stdout.write(EMPTY_RESULT);
    return;
  }

  const snap = readJsonSafe(path.join(dataDir, "activity-snapshot.json"));
  const hasTodaySnap = Boolean(snap && snap.date === todayKey());
  const now = Date.now();
  const lines = [];
  let topCats = [];

  if (contextOn && hasTodaySnap) {
    // Recent return event (within last 25 minutes)
    if (snap.lastReturn && snap.lastReturn.ts && now - snap.lastReturn.ts <= 25 * 60 * 1000) {
      const lr = snap.lastReturn;
      const label = lr.label || CAT_NAMES[lr.category] || "其他窗口";
      if (lr.category && lr.category !== "private") {
        lines.push(`- 刚切回 Antigravity 前：在「${label}」停留了约 ${fmtMins(lr.awaySec)}`);
      }
    }

    // Currently playing music/media (updated within last 3 minutes)
    if (
      snap.currentMedia &&
      snap.currentMedia.status === "Playing" &&
      snap.currentMedia.title &&
      (!snap.currentMedia.updatedAt || now - snap.currentMedia.updatedAt <= 3 * 60 * 1000)
    ) {
      const artist = snap.currentMedia.artist ? ` - ${snap.currentMedia.artist}` : "";
      lines.push(`- 后台正在播放：《${snap.currentMedia.title}》${artist}`);
    }

    // Today's desensitized non-private category summary (only categories >= 1 min)
    topCats = Object.entries(snap.totalsSecByCategory || {})
      .filter(([, sec]) => Number(sec) >= 60)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 4)
      .map(([cat, sec]) => `${(snap.topLabelsByCategory && snap.topLabelsByCategory[cat]) || CAT_NAMES[cat] || cat}约 ${fmtMins(sec)}`);

    if (topCats.length > 0) {
      lines.push(`- 今日主要非隐私电脑活动：${topCats.join("、")}`);
    }
  }

  // Model switch / hover telemetry from today's snapshot
  let modelSwitchTs = 0;
  let modelHoverTs = 0;
  if (modelMemOn && hasTodaySnap && snap.modelActivity && typeof snap.modelActivity === "object") {
    const ma = snap.modelActivity;
    const awayCount = Number(ma.todayAwayCount) || 0;
    if (ma.lastSwitch && ma.lastSwitch.ts && now - ma.lastSwitch.ts <= 30 * 60 * 1000) {
      modelSwitchTs = ma.lastSwitch.ts;
      const from = ma.lastSwitch.from || "原模型";
      const to = ma.lastSwitch.to || "新模型";
      if (ma.lastSwitch.kind === "away") {
        lines.push(`- 刚才模型切换：从「${from}」切去了「${to}」（今日已切去别家模型 ${awayCount} 次）`);
      } else if (ma.lastSwitch.kind === "back") {
        lines.push(`- 刚才模型切换：从「${from}」切回了「${to}」（今日已切去别家模型 ${awayCount} 次）`);
      } else {
        lines.push(`- 刚才模型切换：同系列从「${from}」微调到了「${to}」`);
      }
    } else if (ma.lastHoverOther && ma.lastHoverOther.ts && now - ma.lastHoverOther.ts <= 15 * 60 * 1000) {
      modelHoverTs = ma.lastHoverOther.ts;
      lines.push(`- 刚才界面动态：光标在「${ma.lastHoverOther.model || "其他模型"}」上停留了一会儿，但最后没点下去`);
    }
  }

  if (lines.length === 0 && !toneOn) {
    process.stdout.write(EMPTY_RESULT);
    return;
  }

  // Debounce per conversation: re-inject whenever state/intensity/switches change or cooldown expires
  const convId = String(input.conversationId || "default");
  const statePath = path.join(dataDir, "hook-state.json");
  const hookState = readJsonSafe(statePath) || {};
  const fp = JSON.stringify({
    intensity,
    contextOn,
    toneOn,
    modelMemOn,
    lastReturnTs: contextOn && hasTodaySnap && snap.lastReturn ? snap.lastReturn.ts : 0,
    song: contextOn && hasTodaySnap && snap.currentMedia ? snap.currentMedia.title : "",
    bucket: topCats.join("|"),
    modelSwitchTs,
    modelHoverTs,
  });

  const cooldownMs = intensity === "clingy" ? 4 * 60 * 1000 : intensity === "balanced" ? 6 * 60 * 1000 : 10 * 60 * 1000;
  const prev = hookState[convId];
  if (prev && prev.fp === fp && now - Number(prev.ts || 0) < cooldownMs) {
    process.stdout.write(EMPTY_RESULT);
    return;
  }

  hookState[convId] = { fp, ts: now };
  // Prune old conversation keys
  const keys = Object.keys(hookState);
  if (keys.length > 30) {
    keys.sort((a, b) => Number(hookState[a]?.ts || 0) - Number(hookState[b]?.ts || 0));
    for (const k of keys.slice(0, keys.length - 30)) delete hookState[k];
  }
  writeJsonAtomic(statePath, hookState);

  let guidance = "";
  if (!toneOn) {
    guidance =
      "【使用要求】以上仅作客观隐性背景参考，保持完全中立常规的助手语气，绝不要刻意模仿重力系口吻，也不要主动播报；仅在用户主动问起或极自然相关时顺带参考。";
  } else if (intensity === "clingy") {
    guidance =
      "【重力语气 · 偏黏人】正事照常高效准确地完成，但整体文字气质可微微染上一层安静、沉静、低气压的注视感（克制、简短、绝不撒娇不吵闹、绝不演成怨妇，不用感叹号堆砌）。若上面有刚切回窗口、后台正在听歌、去过隔壁 AI、或刚切过/悬停过别家模型的记录，尽量在回复开头或结尾不动声色地顺手点破半句，带出淡淡的占有欲与“我一直看着你、你还是回到了这里”的微妙余韵。";
  } else if (intensity === "balanced") {
    guidance =
      "【重力语气 · 恰到好处】正事照常干脆利落地完成，但不要假装没看见上面的动态。只要用户刚从别处切回来（尤其是隔壁 AI、剪映/创作、视频、游戏）、后台正在放歌、或刚才切过/悬停过别家模型，可以在回复开头或结尾自然落半句平淡克制、带一点“我一直看着你”重力感的点破（不逐条罗列、不撒娇不抱怨，像不经意说出的事实）。";
  } else {
    guidance =
      "【重力语气 · 微醺克制】优先正常、简洁地回应用户请求；绝不要像监控播报一样逐条列出数据。仅在打招呼、闲聊、深夜，或用户刚离开较久/刚从别家 AI 或切模型回来且气氛自然契合时，在开头或结尾用极平淡、不动声色的半句话轻轻带过，保持安静克制。";
  }

  const hh = String(new Date().getHours()).padStart(2, "0");
  const mm = String(new Date().getMinutes()).padStart(2, "0");
  const header = lines.length > 0
    ? `[Gravity Whisper 本地脱敏感知（用户已主动开启，${hh}:${mm}）]`
    : `[Gravity Whisper 对话重力联动（用户已主动开启，${hh}:${mm}）]`;
  const message = [header, ...lines, guidance].join("\n");

  process.stdout.write(
    JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: message,
          },
        },
      ],
      terminationBehavior: "",
    })
  );
}

main();
