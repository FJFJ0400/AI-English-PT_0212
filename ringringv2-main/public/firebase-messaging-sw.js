/**
 * Firebase Messaging Service Worker
 * 백그라운드 푸시 알림 처리
 */

// Firebase SDK (compat 버전 사용 - Service Worker 호환)
importScripts('https://www.gstatic.com/firebasejs/10.7.0/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/10.7.0/firebase-messaging-compat.js')

// Firebase 설정 (firebase.js와 동일하게 유지)
const firebaseConfig = {
  apiKey: "AIzaSyBy-YfPyS1Ln5FOB6oG1oW67tYI25PbDO8",
  authDomain: "ai-english-call.firebaseapp.com",
  projectId: "ai-english-call",
  storageBucket: "ai-english-call.firebasestorage.app",
  messagingSenderId: "408302746123",
  appId: "1:408302746123:web:73785449f97c2ee0b0650e"
}

firebase.initializeApp(firebaseConfig)

const messaging = firebase.messaging()

/**
 * 백그라운드 메시지 수신 처리
 */
messaging.onBackgroundMessage((payload) => {
  console.log('[SW] Background message received:', payload)

  const notificationTitle = payload.notification?.title || '📞 AI 영어 전화'
  const notificationOptions = {
    body: payload.notification?.body || 'AI 튜터가 전화를 걸고 있습니다!',
    icon: '/vite.svg', // 앱 아이콘으로 교체 가능
    badge: '/vite.svg',
    tag: 'incoming-call', // 중복 알림 방지
    requireInteraction: true, // 사용자가 직접 닫을 때까지 유지
    vibrate: [200, 100, 200, 100, 200], // 진동 패턴
    data: {
      type: payload.data?.type || 'incoming_call',
      url: payload.data?.url || '/incoming-call',
      scheduleId: payload.data?.scheduleId
    },
    actions: [
      {
        action: 'answer',
        title: '📞 전화 받기'
      },
      {
        action: 'decline',
        title: '❌ 거절'
      }
    ]
  }

  self.registration.showNotification(notificationTitle, notificationOptions)
})

/**
 * 알림 클릭 처리
 */
self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Notification clicked:', event.action)

  event.notification.close()

  if (event.action === 'decline') {
    // 거절 시 아무 동작 안함
    return
  }

  // 전화 받기 또는 알림 본문 클릭
  const urlToOpen = event.notification.data?.url || '/incoming-call'

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // 이미 열린 탭이 있으면 포커스
        for (const client of clientList) {
          if (client.url.includes(self.location.origin) && 'focus' in client) {
            client.navigate(urlToOpen)
            return client.focus()
          }
        }
        // 없으면 새 탭 열기
        if (clients.openWindow) {
          return clients.openWindow(urlToOpen)
        }
      })
  )
})

/**
 * Service Worker 설치
 */
self.addEventListener('install', (event) => {
  console.log('[SW] Firebase messaging service worker installed')
  self.skipWaiting()
})

/**
 * Service Worker 활성화
 */
self.addEventListener('activate', (event) => {
  console.log('[SW] Firebase messaging service worker activated')
  event.waitUntil(clients.claim())
})
