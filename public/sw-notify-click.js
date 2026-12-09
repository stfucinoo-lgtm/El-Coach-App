/* El Coach App — Service Worker notification click & push handler */
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var targetUrl = (event.notification && event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if ('focus' in client) {
          return client.focus().then(function () {
            if (client && 'postMessage' in client && event.notification.data) {
              client.postMessage({ type: 'EL_COACH_NOTIFY_CLICK', data: event.notification.data });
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
  if (!event.data) return;
  var payload = {};
  try {
    payload = event.data.json();
  } catch (e) {
    payload = { title: 'El Coach App', body: event.data.text() };
  }
  var title = payload.title || 'El Coach App';
  var options = {
    body: payload.body || 'تحديث جديد في غرفة الثلاثي',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    dir: 'rtl',
    lang: 'ar',
    data: { url: payload.url || '/', section: payload.section || 'overview' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
