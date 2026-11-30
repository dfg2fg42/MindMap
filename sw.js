'use strict';

// MindMap 설치용 서비스 워커
// - 앱 화면 파일(index.html, manifest.json, 아이콘)만 CacheStorage에 보관합니다.
//   마인드맵 데이터(노드·메모·이미지)는 캐시하지 않고 기존처럼 브라우저 저장소(localStorage·IndexedDB)에 둡니다.
// - 항상 인터넷에서 먼저 받아오고(네트워크 우선), 인터넷이 끊겼을 때만 마지막으로 받아 둔 화면 파일을 씁니다.
//   그래서 새 버전을 올리면 다음 실행 때 바로 반영되고, 오프라인에서도 앱이 열립니다.
// - 이 앱이 만든 'mindmap-shell-' 캐시만 정리하며 다른 사이트의 캐시·저장소는 건드리지 않습니다.
var CACHE_NAME = 'mindmap-shell-v1';
var SHELL_FILES = ['./', './index.html', './manifest.json', './icons/icon-192.png', './icons/icon-512.png'];

function shellUrl(path) {
  return new URL(path, self.registration.scope).href;
}
var SHELL_URLS = SHELL_FILES.map(shellUrl);

self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function(cache) { return cache.addAll(SHELL_FILES); })
      .catch(function() { /* 첫 설치 때 일부 파일을 못 받아도 설치는 계속 */ })
      .then(function() { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.filter(function(key) {
        return key.indexOf('mindmap-shell-') === 0 && key !== CACHE_NAME;
      }).map(function(key) { return caches.delete(key); }));
    }).then(function() { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.href.indexOf(self.registration.scope) !== 0) return;

  var isNavigation = request.mode === 'navigate';
  var cleanUrl = url.origin + url.pathname;
  var isShell = isNavigation || SHELL_URLS.indexOf(cleanUrl) >= 0;
  if (!isShell) return; // 앱 화면 파일이 아니면 브라우저 기본 동작 그대로

  event.respondWith(
    fetch(request).then(function(response) {
      if (response && response.ok && response.type === 'basic') {
        var copy = response.clone();
        var key = isNavigation ? shellUrl('./index.html') : cleanUrl;
        caches.open(CACHE_NAME).then(function(cache) { cache.put(key, copy); });
      }
      return response;
    }).catch(function() {
      var key = isNavigation ? shellUrl('./index.html') : cleanUrl;
      return caches.match(key).then(function(hit) {
        return hit || caches.match(shellUrl('./')) .then(function(root) { return root || Response.error(); });
      });
    })
  );
});
