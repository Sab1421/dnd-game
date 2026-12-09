// ================================================================
// ☁️ CLOUDFLARE WORKER: РЕТРАНСЛЯТОР ДЛЯ TELEGRAM-БОТА И WEB PUSH
// Бесплатный тариф Cloudflare Workers: 100 000 запросов в день.
// Никаких npm-зависимостей — просто вставьте этот файл в Workers Dashboard!
//
// Переменные окружения (Settings → Variables and Secrets):
//   TG_BOT_TOKEN      — токен бота от @BotFather (необязательно, если нужен только Web Push)
//   VAPID_PUBLIC_KEY  — публичный VAPID-ключ (base64url, 65 байт, начинается на B...)
//   VAPID_PRIVATE_KEY — приватный VAPID-ключ (base64url, 32 байта)
//   VAPID_SUBJECT     — mailto:you@example.com или https://sab1421.github.io
// ================================================================

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function jsonResp(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS }
  });
}

function b64UrlEncode(bytes) {
  let bin = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64UrlDecode(str) {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  const b64 = (str + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

// Подпись VAPID JWT (ES256) через встроенный Web Crypto API
async function buildVapidAuthHeader(endpoint, subject, pubB64, privB64) {
  const url = new URL(endpoint);
  const aud = `${url.protocol}//${url.host}`;
  const pubBytes = b64UrlDecode(pubB64);
  if (pubBytes.length !== 65 || pubBytes[0] !== 4) {
    throw new Error("Invalid VAPID_PUBLIC_KEY (expected 65-byte uncompressed P-256 key)");
  }
  const x = b64UrlEncode(pubBytes.slice(1, 33));
  const y = b64UrlEncode(pubBytes.slice(33, 65));

  const jwk = { kty: "EC", crv: "P-256", x, y, d: privB64 };
  const key = await crypto.subtle.importKey(
    "jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]
  );

  const enc = new TextEncoder();
  const header = b64UrlEncode(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const payload = b64UrlEncode(enc.encode(JSON.stringify({ aud, exp, sub: subject || "mailto:admin@example.com" })));
  const unsigned = `${header}.${payload}`;

  const sigBuf = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    enc.encode(unsigned)
  );
  const jwt = `${unsigned}.${b64UrlEncode(new Uint8Array(sigBuf))}`;
  return `vapid t=${jwt}, k=${pubB64}`;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    // Проверка статуса воркера
    if (request.method === "GET") {
      return jsonResp({
        ok: true,
        telegramReady: Boolean(env.TG_BOT_TOKEN),
        webPushReady: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY)
      });
    }

    if (request.method !== "POST") {
      return jsonResp({ ok: false, error: "Method not allowed" }, 405);
    }

    let body = {};
    try { body = await request.json(); } catch (e) {
      return jsonResp({ ok: false, error: "Invalid JSON" }, 400);
    }

    // 1. Входящий вебхук от Telegram (если игрок нажал /start — бот подскажет его chat_id!)
    if (url.pathname === "/tg-webhook" && env.TG_BOT_TOKEN) {
      const msg = body.message;
      if (msg && msg.chat && msg.chat.id) {
        const chatId = msg.chat.id;
        const replyText =
          `🎲 Привет! Ваш Telegram Chat ID:\n\n<code>${chatId}</code>\n\n` +
          `Скопируйте это число и вставьте на сайте в разделе «🔔 Оповещения → 📡 Вне сайта → Telegram».`;
        await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text: replyText, parse_mode: "HTML" })
        });
      }
      return jsonResp({ ok: true });
    }

    // 2. Отправка уведомления в Telegram
    if (url.pathname === "/telegram") {
      if (!env.TG_BOT_TOKEN) return jsonResp({ ok: false, error: "TG_BOT_TOKEN not configured" }, 503);
      const chatId = String(body.chatId || "").trim();
      const title = String(body.title || "DnD Таверна").slice(0, 120);
      const text = String(body.body || "").slice(0, 500);
      const siteUrl = String(body.url || "").trim();
      if (!chatId) return jsonResp({ ok: false, error: "chatId required" }, 400);

      const safe = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      let msgHtml = `<b>${safe(title)}</b>\n${safe(text)}`;
      if (siteUrl && /^https?:\/\//i.test(siteUrl)) {
        msgHtml += `\n\n<a href="${safe(siteUrl)}">⚔️ Открыть сайт</a>`;
      }

      const tgRes = await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: msgHtml,
          parse_mode: "HTML",
          disable_web_page_preview: true
        })
      });
      const tgJson = await tgRes.json().catch(() => ({}));
      return jsonResp({ ok: tgRes.ok && tgJson.ok, status: tgRes.status });
    }

    // 3. Отправка фонового Web Push (пустой VAPID-пинг, контент sw.js берёт из Firebase)
    if (url.pathname === "/webpush") {
      if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
        return jsonResp({ ok: false, error: "VAPID keys not configured" }, 503);
      }
      const endpoint = String(body.endpoint || "").trim();
      if (!endpoint || !/^https:\/\//i.test(endpoint)) {
        return jsonResp({ ok: false, error: "Valid https endpoint required" }, 400);
      }
      try {
        const auth = await buildVapidAuthHeader(
          endpoint,
          env.VAPID_SUBJECT || "mailto:admin@example.com",
          env.VAPID_PUBLIC_KEY.trim(),
          env.VAPID_PRIVATE_KEY.trim()
        );
        const pushRes = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Authorization": auth,
            "TTL": "86400",
            "Urgency": "high",
            "Content-Length": "0"
          }
        });
        return jsonResp({ ok: pushRes.ok, status: pushRes.status });
      } catch (e) {
        return jsonResp({ ok: false, error: String(e.message || e) }, 500);
      }
    }

    return jsonResp({ ok: false, error: "Unknown route" }, 404);
  }
};
