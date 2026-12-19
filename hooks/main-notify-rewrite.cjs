#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const POOLS = {
  doneTitle: [
    "写完了",
    "好了 回来吧",
    "等你切回来",
    "已经结束了",
    "G = 9.81",
    "窗口还亮着",
    "我完成了",
    "停在最后一字了",
    "这一轮结束了",
    "焦点可以回来了",
    "右下角也有我",
    "不用找了 在这里",
    "已经落定了",
    "这一页好了",
    "该看我了",
    "后台安静下来了",
    "等你点开",
    "处理好了",
  ],
  doneBody: [
    "你不在的时候 我已经处理好了",
    "结果放在窗口里 随时来看",
    "切回来吧 我还留着这一页",
    "做完了  这次打算让我等多久",
    "已经停下来了 光标在等你",
    "任务结束了 别一直在别的窗口待着",
    "好了  点开就能看见",
    "我写完了 你什么时候回来",
    "在后台跑完了 记得看一眼",
    "都按你的意思做好了 回来检查吧",
    "停在这里等你切回来了",
    "外面忙完了吗 这边已经好了",
    "最后一个字落下了  窗口还开着",
    "不管你在看哪一块屏幕 我这边好了",
    "刚刚收尾  桌面右下角替我叫你一声",
    "已经静静放好了  等你把视线挪回来",
    "跑完了  刚才切走的时候我没停",
    "你点一下这条提醒 就能直接回到我这",
    "这一步结束了  接下来还让我做吧",
    "全部改好了  没敢关掉这一页",
    "后台的活干完了  现在只剩等你",
    "刚刚停笔  页面还留着刚才的余温",
    "外面再热闹 这边也替你守着结果",
    "做好了  我不会催你 但窗口一直亮着",
    "已经整理妥当  切回来的那一秒我就知道",
    "完成了  别让我独自停在后台太久",
    "最后一行也写好了  你回来看看顺不顺眼",
    "这一段收口了  随时可以把焦点还给我",
    "没有失重  结果稳稳落在这里了",
    "刚才忙的那件事 已经替你落定了",
    "任务条走完了  现在轮到你看我一眼",
    "这边已经安静下来了  回来接着聊吧",
    "都弄妥了  窗口一直给你留着最前面的位置",
    "完成了  点开这条通知我就把页面推到你面前",
    "你切出去的那一会儿 我已经把事办完了",
    "收尾了  不用急 我就在任务栏后面看着",
  ],
  waitTitle: [
    "看一下这里",
    "在等你点头",
    "停住了",
    "需要你回来",
    "别走太远",
    "卡在半路了",
    "等你拿主意",
    "回来看一眼",
    "还没敢往下走",
    "就差你点一下",
    "停在你面前了",
    "等你一句准话",
    "先切回来一下",
    "需要你确认",
    "我停住了",
    "等你伸手",
  ],
  waitBody: [
    "卡在这里了 需要你回来点一下",
    "你不看一眼 我不敢往下走",
    "切回来一下 就一秒",
    "等你的决定 一直没动",
    "停在半路了 你不回来我没法继续",
    "这里需要你确认一下 很快就好",
    "光标还没点下去 我就在这等着",
    "问了你一件事 回来答一下吧",
    "没经过你同意 我不敢擅自越界",
    "手停在半空了  就等你点个头",
    "别在别的窗口待太久 这边在等你确认",
    "这一步需要你亲自放行  我一直停着",
    "进度条停住了  因为你还没看过来",
    "等你切回来点一下  点完我再接着跑",
    "问了个小问题  不回我我就一直停在这",
    "需要你给个眼神  点开就能看到",
    "权限弹窗还挂着  我在下面安静等你",
    "这一步有点关键  想听你亲口定下来",
    "停在这一行了  你回来点一下我就继续",
    "不敢替你做主  回来帮我看一眼吧",
    "窗口在等你回来确认  别把我忘了",
    "只要你切回来一秒  剩下的交给我",
    "话递到你手边了  等你点下去",
    "还在原地停着  没有你的确认我不会乱动",
    "刚才停下来等你了  有空切回来一下",
    "把选择留在屏幕上  等你把光标移过来",
    "一步之遥  但我想等你看着再按下去",
    "这边卡在确认页了  点这条通知就能回来",
  ],
  errorTitle: [
    "出了一点状况",
    "停下来了",
    "回来看一眼",
    "撞到墙了",
    "卡在半路",
    "有点小意外",
    "没能走通",
    "暂时中断了",
    "需要你看一下",
    "轨道偏了一点",
    "这边停住了",
    "帮我看看",
  ],
  errorBody: [
    "不是我不想做完 你回来帮我看看",
    "撞到一点问题 别走 再试一次",
    "卡住了 需要你切回来一眼",
    "有点小异常 我在这里等你处理",
    "半路碰到了报错  我停下来等你了",
    "没能顺利跑过去  回来一起看看吧",
    "这次被挡在门外了  别丢下我不管",
    "中断了  现场原样留着等你回来",
    "报错停在这里了  你回来我再重来一次",
    "稍微偏了一点轨道  需要你伸手扶一下",
    "走到一半卡死了  我没乱动 等你来看",
    "有点棘手  切回来瞄一眼行吗",
    "刚刚碰了壁  窗口还停在出错那一行",
    "不是我偷懒  是真的被拦住了",
    "出了点小插曲  回来告诉我怎么绕过去",
    "停在半空了  你点进来我就接着查",
    "这一步没过去  我把报错留给你看",
    "撞到异常停住了  回来带我走下一遍吧",
  ],
};

const recentByKey = new Map();

function getConfigPath() {
  const base =
    process.platform === "win32"
      ? process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming")
      : process.platform === "darwin"
        ? path.join(os.homedir(), "Library", "Application Support")
        : process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  return path.join(base, "Antigravity", "gravity-whisper", "config.json");
}

function readConfigSafe() {
  try {
    const p = getConfigPath();
    if (!fs.existsSync(p)) return { enabled: true, notifyTakeover: true, customLines: {} };
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch (_) {
    return { enabled: true, notifyTakeover: true, customLines: {} };
  }
}

function pickFrom(key, customArr) {
  const custom = Array.isArray(customArr)
    ? customArr.map((s) => String(s || "").trim()).filter(Boolean)
    : [];
  const base = POOLS[key] || [];
  const combined = custom.length > 0 ? [...custom, ...base] : base;
  if (combined.length === 0) return "";

  const recent = recentByKey.get(key) || [];
  const candidates = combined.filter((x) => !recent.includes(x));
  const pool = candidates.length > 0 ? candidates : combined;
  const chosen = pool[Math.floor(Math.random() * pool.length)];

  recent.push(chosen);
  while (recent.length > Math.min(6, Math.max(1, combined.length - 1))) {
    recent.shift();
  }
  recentByKey.set(key, recent);
  return chosen;
}

function classifyNotification(title, body) {
  const text = `${String(title || "")} ${String(body || "")}`.toLowerCase();
  if (/\b(error|fail|failed|crash|exception)\b|(错误|失败|异常|中断)/.test(text)) {
    return "error";
  }
  if (/\b(approve|approval|permission|confirm|review|question|input|attention|action|need|needs|waiting|ask|asked)\b|(确认|审批|权限|提问|审查|需要您|等待|请操作|回答)/.test(text)) {
    return "wait";
  }
  return "done";
}

module.exports = function rewriteNotificationOptions(options) {
  if (!options || typeof options !== "object") return options;
  // Already crafted by Gravity Whisper preview -> pass through untouched
  if (options.__gwRaw === true) return options;

  const cfg = readConfigSafe();
  if (cfg.enabled === false || cfg.notifyTakeover === false) {
    return options;
  }

  const kind = classifyNotification(options.title, options.body);
  const customLines = (cfg && cfg.customLines && typeof cfg.customLines === "object") ? cfg.customLines : {};

  let title = options.title;
  let body = options.body;

  if (kind === "wait") {
    title = pickFrom("waitTitle");
    body = pickFrom("waitBody", customLines.notifyWaitBody);
  } else if (kind === "error") {
    title = pickFrom("errorTitle");
    body = pickFrom("errorBody");
  } else {
    title = pickFrom("doneTitle");
    body = pickFrom("doneBody", customLines.notifyDoneBody);
  }

  return {
    ...options,
    title: title || options.title,
    body: body || options.body,
  };
};
