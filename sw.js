// ================================================================
// 📱 SERVICE WORKER ДЛЯ PWA И ФОНОВЫХ WEB PUSH УВЕДОМЛЕНИЙ (sw.js)
// Размещается в корне сайта рядом с index.html.
// Не кэширует JS-файлы агрессивно, чтобы ваши ?v= обновления всегда
// подгружались сразу!
// ================================================================
const FB_ROOT = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2";
const SW_META_CACHE = "dnd-sw-meta-v1";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Получаем текущий login от страницы и сохраняем в CacheStorage для фоновых push
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SET_USER_LOGIN" && typeof data.login === "string") {
    event.waitUntil(
      caches.open(SW_META_CACHE).then((cache) =>
        cache.put(
          new Request("/__dnd_sw_login__"),
          new Response(JSON.stringify({ login: data.login }), {
            headers: { "Content-Type": "application/json" }
          })
        )
      )
    );
  }
});

async function READ_SAVED_LOGIN() {
  try {
    const cache = await caches.open(SW_META_CACHE);
    const resp = await cache.match("/__dnd_sw_login__");
    if (!resp) return "";
    const obj = await resp.json();
    return obj && obj.login ? String(obj.login) : "";
  } catch (e) {
    return "";
  }
}

// Обработка фонового Web Push (срабатывает даже когда вкладка и браузер закрыты!)
self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let title = "🔔 DnD Таверна";
    let body = "У вас новое событие на сайте (личка, приглашение или ответ).";
    let url = "./index.html";
    let tag = "dnd_tavern_push";

    // 1. Если payload пришёл напрямую
    if (event.data) {
      try {
        const parsed = event.data.json();
        if (parsed.title) title = parsed.title;
        if (parsed.body) body = parsed.body;
        if (parsed.url) url = parsed.url;
        if (parsed.tag) tag = parsed.tag;
      } catch (e) {
        const txt = event.data.text();
        if (txt) body = txt;
      }
    } else {
      // 2. Пустой VAPID-триггер: подтягиваем свежее уведомление пользователя из Firebase
      const login = await READ_SAVED_LOGIN();
      if (login) {
        try {
          const r = await fetch(`${FB_ROOT}/user_push_latest/${encodeURIComponent(login)}.json`);
          if (r.ok) {
            const latest = await r.json();
            if (latest && latest.title) title = latest.title;
            if (latest && latest.body) body = latest.body;
            if (latest && latest.url) url = latest.url;
            if (latest && latest.tag) tag = latest.tag;
          }
        } catch (e) {}
      }
    }

    await self.registration.showNotification(title, {
      body,
      tag,
      renotify: true,
      data: { url },
      vibrate: [180, 80, 180]
    });
  })());
});

// Клик по системному уведомлению: фокусируем открытую вкладку или открываем сайт
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "./index.html";

  event.waitUntil((async () => {
    const allClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of allClients) {
      if ("focus" in client) {
        await client.focus();
        client.postMessage({ type: "OPEN_FROM_PUSH", url: targetUrl });
        return;
      }
    }
    if (self.clients.openWindow) {
      await self.clients.openWindow(targetUrl);
    }
  })());
});
