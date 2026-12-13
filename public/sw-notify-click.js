/* El Coach App — Service Worker notification click & background Web Push handler */
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var notifData = (event.notification && event.notification.data) || {};
  var targetSection = notifData.section || 'overview';
  var targetUrl = notifData.url || '/?section=' + encodeURIComponent(targetSection);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if ('focus' in client) {
          return client.focus().then(function () {
            if (client && 'postMessage' in client) {
              client.postMessage({
                type: 'EL_COACH_NOTIFY_CLICK',
                section: targetSection,
                data: { url: targetUrl, section: targetSection },
              });
            }
            return client;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

self.addEventListener('push', function (event) {
  var payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch (e) {
      payload = { title: 'El Coach App', body: event.data.text() };
    }
  }

  var section = payload.section || 'overview';
  var title = payload.title || 'El Coach App';
  var isUrgent = Boolean(payload.urgent);

  var options = {
    body: payload.body || 'تحديث جديد في غرفة الثلاثي',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag || 'el_coach_' + section,
    renotify: true,
    silent: false,
    requireInteraction: isUrgent,
    vibrate: isUrgent ? [240, 120, 240, 120, 320] : [180, 90, 180],
    timestamp: Date.now(),
    dir: 'rtl',
    lang: 'ar',
    data: {
      url: payload.url || '/?section=' + encodeURIComponent(section),
      section: section,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('pushsubscriptionchange', function (event) {
  event.waitUntil(
    self.registration.pushManager
      .getSubscription()
      .then(function (existingSub) {
        if (existingSub) return existingSub;
        var appServerKey =
          event.oldSubscription &&
          event.oldSubscription.options &&
          event.oldSubscription.options.applicationServerKey;
        if (!appServerKey) return null;
        return self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey,
        });
      })
      .catch(function () {
        return null;
      })
  );
});
