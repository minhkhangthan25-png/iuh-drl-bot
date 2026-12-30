import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseDoanVienPage } from "./parser.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_PATH = path.join(__dirname, "state.json");
const TARGET_URL = "https://doantn.iuh.edu.vn/doanvien.html";
const LOGIN_URL = "https://doantn.iuh.edu.vn/login.html";

const DEFAULT_STATE = {
  initialized: false,
  seenIds: [],
  notifiedSessionExpired: false
};

export function normalizeCookieHeader(rawCookie) {
  const trimmed = (rawCookie || "").trim();
  if (!trimmed) return "";
  // Nếu người dùng chỉ dán giá trị PHPSESSID (không có dấu '='), tự thêm tiền tố PHPSESSID=
  if (!trimmed.includes("=")) {
    return `PHPSESSID=${trimmed}`;
  }
  return trimmed;
}

function loadState() {
  try {
    const raw = fs.readFileSync(STATE_PATH, "utf8");
    return { ...DEFAULT_STATE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveStateIfChanged(prevState, nextState) {
  const prevJson = JSON.stringify(prevState, null, 2) + "\n";
  const nextJson = JSON.stringify(nextState, null, 2) + "\n";
  if (prevJson !== nextJson) {
    fs.writeFileSync(STATE_PATH, nextJson, "utf8");
    return true;
  }
  return false;
}

async function sendDiscordWebhook(webhookUrl, payload) {
  if (!webhookUrl) {
    throw new Error("Thiếu biến môi trường DISCORD_WEBHOOK_URL.");
  }
  const res = await fetch(webhookUrl.trim(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Discord Webhook lỗi HTTP ${res.status}: ${txt.slice(0, 150)}`);
  }
}

function buildActivityEmbed(activity) {
  return {
    title: `📢 ${activity.title}`,
    url: TARGET_URL,
    color: activity.isFull ? 0xf59e0b : 0x22c55e,
    fields: [
      {
        name: "Điểm tích luỹ",
        value: activity.pointsText ? `**+${activity.pointsText} điểm**` : "Chưa rõ",
        inline: true
      },
      {
        name: "Học kỳ",
        value: activity.semester || "Chưa rõ",
        inline: true
      },
      {
        name: "Hạn đăng ký",
        value: activity.deadline || "Chưa rõ",
        inline: true
      },
      {
        name: "Trạng thái",
        value: activity.slot ? `${activity.status} (${activity.slot})` : activity.status,
        inline: true
      }
    ],
    footer: { text: "IUH DRL Bot (24/7 GitHub Actions)" },
    timestamp: new Date().toISOString()
  };
}

export async function runCheck() {
  const rawCookie = process.env.IUH_COOKIE || "";
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL || "";
  const onlyWithPoints = (process.env.ONLY_WITH_POINTS ?? "true").toLowerCase() !== "false";
  const skipFull = (process.env.SKIP_FULL ?? "false").toLowerCase() === "true";
  const mentionText = (process.env.MENTION_TEXT || "").trim();

  const cookieHeader = normalizeCookieHeader(rawCookie);
  if (!cookieHeader) {
    throw new Error("Thiếu Secret IUH_COOKIE. Vui lòng thêm PHPSESSID vào GitHub Secrets.");
  }
  if (!webhookUrl) {
    throw new Error("Thiếu Secret DISCORD_WEBHOOK_URL.");
  }

  const prevState = loadState();

  const res = await fetch(TARGET_URL, {
    method: "GET",
    redirect: "follow",
    headers: {
      Cookie: cookieHeader,
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
      "Cache-Control": "no-cache"
    }
  });

  if (!res.ok) {
    throw new Error(`Không truy cập được doanvien.html (HTTP ${res.status})`);
  }

  const html = await res.text();
  const parsed = parseDoanVienPage(html, res.url || TARGET_URL);

  if (!parsed.loggedIn) {
    console.log("Phiên đăng nhập IUH đã hết hạn (cookie không còn hiệu lực).");
    if (!prevState.notifiedSessionExpired) {
      await sendDiscordWebhook(webhookUrl, {
        username: "IUH DRL Bot (24/7)",
        embeds: [
          {
            title: "⚠️ Phiên đăng nhập IUH (24/7) đã hết hạn",
            description:
              `Cookie \`IUH_COOKIE\` trên GitHub Actions đã hết hạn.\n\n` +
              `Hãy đăng nhập lại [doantn.iuh.edu.vn](${LOGIN_URL}), copy mã \`PHPSESSID\` mới rồi cập nhật vào **Settings → Secrets → Actions → IUH_COOKIE** trên GitHub để bot chạy tiếp nhé.`,
            color: 0xea580c,
            timestamp: new Date().toISOString()
          }
        ]
      });
    }

    const nextState = {
      ...prevState,
      notifiedSessionExpired: true
    };
    saveStateIfChanged(prevState, nextState);
    return;
  }

  const activities = parsed.activities;
  const seenSet = new Set(prevState.seenIds || []);
  let newlyNotified = [];

  if (!prevState.initialized) {
    for (const act of activities) {
      seenSet.add(act.id);
    }
    await sendDiscordWebhook(webhookUrl, {
      username: "IUH DRL Bot (24/7)",
      content: `✅ **Bot 24/7 (GitHub Actions) đã kích hoạt thành công!** Hiện ghi nhận **${activities.length} hoạt động** trên cổng IUH. Từ bây giờ mỗi khi có hoạt động mới, bot sẽ báo ngay tại đây.`
    });
    console.log(`Khởi tạo mốc nền thành công (${activities.length} hoạt động).`);
  } else {
    const candidates = activities.filter((act) => !seenSet.has(act.id));
    for (const act of candidates) {
      seenSet.add(act.id);
    }

    newlyNotified = candidates.filter((act) => {
      if (onlyWithPoints && (act.points === null || act.points <= 0)) return false;
      if (skipFull && act.isFull) return false;
      return true;
    });

    if (newlyNotified.length > 0) {
      const chunkSize = 10;
      for (let i = 0; i < newlyNotified.length; i += chunkSize) {
        const chunk = newlyNotified.slice(i, i + chunkSize);
        const prefix = mentionText ? `${mentionText} ` : "";
        const header = chunk.length === 1
          ? `${prefix}Có **1 hoạt động điểm rèn luyện mới** trên cổng IUH!`
          : `${prefix}Có **${chunk.length} hoạt động điểm rèn luyện mới** trên cổng IUH!`;

        await sendDiscordWebhook(webhookUrl, {
          username: "IUH DRL Bot (24/7)",
          content: header,
          embeds: chunk.map(buildActivityEmbed)
        });
      }
      console.log(`Đã gửi thông báo ${newlyNotified.length} hoạt động mới lên Discord.`);
    } else {
      console.log(`Đã kiểm tra (${activities.length} hoạt động hiện có), chưa có hoạt động mới.`);
    }
  }

  const nextState = {
    initialized: true,
    seenIds: Array.from(seenSet).slice(-500),
    notifiedSessionExpired: false
  };
  saveStateIfChanged(prevState, nextState);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runCheck().catch((err) => {
    console.error("Lỗi khi chạy kiểm tra:", err.message || err);
    process.exitCode = 1;
  });
}
