/**
 * @file config/firebase.js
 * @description Firebase 웹 설정 및 초기화
 *
 * Firebase Console에서 웹 앱 추가 후 설정값을 업데이트하세요.
 * https://console.firebase.google.com/project/ai-english-call/settings/general/
 */

import { initializeApp } from 'firebase/app'
import { getMessaging, getToken, onMessage } from 'firebase/messaging'

// Firebase 웹 앱 설정
// TODO: Firebase Console에서 웹 앱 추가 후 실제 값으로 교체
const firebaseConfig = {
  apiKey: "AIzaSyBy-YfPyS1Ln5FOB6oG1oW67tYI25PbDO8",
  authDomain: "ai-english-call.firebaseapp.com",
  projectId: "ai-english-call",
  storageBucket: "ai-english-call.firebasestorage.app",
  messagingSenderId: "408302746123",
  appId: "1:408302746123:web:73785449f97c2ee0b0650e"
}

// VAPID 키 (Firebase Console > Cloud Messaging > Web Push certificates)
const VAPID_KEY = 'BHF_ITStxNnBNfcK_GLK9h64p7uFUqfeDBOwxT8T_6f0sZL8KyVAQPx2FFHh28IyIOchyRGQmVmYJzoaKJ1utKM'

let app = null
let messaging = null

/**
 * Firebase 초기화
 */
export function initializeFirebase() {
  if (app) return app

  try {
    app = initializeApp(firebaseConfig)
    console.log('[Firebase] Initialized successfully')
    return app
  } catch (error) {
    console.error('[Firebase] Initialization failed:', error)
    return null
  }
}

/**
 * Firebase Messaging 인스턴스 가져오기
 */
export function getMessagingInstance() {
  if (messaging) return messaging

  if (!app) {
    initializeFirebase()
  }

  try {
    messaging = getMessaging(app)
    return messaging
  } catch (error) {
    console.error('[Firebase] Messaging initialization failed:', error)
    return null
  }
}

/**
 * 푸시 알림 권한 요청 및 FCM 토큰 가져오기
 * @returns {Promise<string|null>} FCM 토큰 또는 null
 */
export async function requestNotificationPermission() {
  try {
    // 브라우저 알림 권한 확인
    if (!('Notification' in window)) {
      console.log('[Firebase] This browser does not support notifications')
      return null
    }

    // 권한 요청
    const permission = await Notification.requestPermission()

    if (permission !== 'granted') {
      console.log('[Firebase] Notification permission denied')
      return null
    }

    console.log('[Firebase] Notification permission granted')

    // Service Worker 등록 확인
    const registration = await navigator.serviceWorker.ready

    // FCM 토큰 가져오기
    const messagingInstance = getMessagingInstance()
    if (!messagingInstance) {
      throw new Error('Messaging not initialized')
    }

    const token = await getToken(messagingInstance, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration
    })

    if (token) {
      console.log('[Firebase] FCM Token:', token.substring(0, 20) + '...')
      return token
    } else {
      console.log('[Firebase] No registration token available')
      return null
    }
  } catch (error) {
    console.error('[Firebase] Error getting FCM token:', error)
    return null
  }
}

/**
 * 포그라운드 메시지 리스너 설정
 * @param {Function} callback - 메시지 수신 시 호출할 콜백
 */
export function onForegroundMessage(callback) {
  const messagingInstance = getMessagingInstance()
  if (!messagingInstance) return

  onMessage(messagingInstance, (payload) => {
    console.log('[Firebase] Foreground message received:', payload)
    callback(payload)
  })
}

export { VAPID_KEY }
