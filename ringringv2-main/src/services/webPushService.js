/**
 * @file services/webPushService.js
 * @description 웹 푸시 알림 서비스
 *
 * 웹 브라우저에서 Firebase Cloud Messaging을 통한 푸시 알림 처리
 * - Service Worker 등록
 * - FCM 토큰 발급 및 서버 등록
 * - 포그라운드 메시지 수신
 */

import { Capacitor } from '@capacitor/core'
import {
  initializeFirebase,
  requestNotificationPermission,
  onForegroundMessage
} from '../config/firebase'
import { registerFcmToken } from '../utils/api'
import { getFromStorage, setToStorage, getDeviceId } from '../utils/helpers'

/**
 * 웹 푸시 서비스 클래스
 */
class WebPushService {
  constructor() {
    this.isInitialized = false
    this.fcmToken = null
    this.serviceWorkerRegistration = null
  }

  /**
   * 웹 푸시 서비스 초기화
   * 네이티브 앱에서는 실행하지 않음
   */
  async initialize() {
    // 네이티브 앱에서는 Capacitor 푸시 사용
    if (Capacitor.isNativePlatform()) {
      console.log('[WebPush] Running on native platform, skipping web push')
      return false
    }

    if (this.isInitialized) {
      return true
    }

    // 브라우저 지원 확인
    if (!this.isSupported()) {
      console.log('[WebPush] Push notifications not supported in this browser')
      return false
    }

    try {
      // Firebase 초기화
      initializeFirebase()

      // Service Worker 등록
      await this.registerServiceWorker()

      // 포그라운드 메시지 리스너 설정
      this.setupForegroundListener()

      this.isInitialized = true
      console.log('[WebPush] Initialized successfully')
      return true
    } catch (error) {
      console.error('[WebPush] Initialization failed:', error)
      return false
    }
  }

  /**
   * 브라우저 지원 확인
   */
  isSupported() {
    return (
      'Notification' in window &&
      'serviceWorker' in navigator &&
      'PushManager' in window
    )
  }

  /**
   * Service Worker 등록
   */
  async registerServiceWorker() {
    try {
      const registration = await navigator.serviceWorker.register(
        '/firebase-messaging-sw.js',
        { scope: '/' }
      )

      this.serviceWorkerRegistration = registration
      console.log('[WebPush] Service Worker registered:', registration.scope)

      // SW 업데이트 확인
      registration.addEventListener('updatefound', () => {
        console.log('[WebPush] Service Worker update found')
      })

      return registration
    } catch (error) {
      console.error('[WebPush] Service Worker registration failed:', error)
      throw error
    }
  }

  /**
   * 푸시 알림 권한 요청 및 토큰 등록
   * @returns {Promise<boolean>} 성공 여부
   */
  async requestPermissionAndRegister() {
    if (!this.isInitialized) {
      await this.initialize()
    }

    try {
      // 이미 토큰이 있고 서버에 등록됨
      const savedToken = getFromStorage('webFcmToken', null)
      if (savedToken) {
        console.log('[WebPush] Using saved FCM token')
        this.fcmToken = savedToken
        return true
      }

      // FCM 토큰 요청
      const token = await requestNotificationPermission()

      if (!token) {
        console.log('[WebPush] Failed to get FCM token')
        return false
      }

      this.fcmToken = token
      setToStorage('webFcmToken', token)

      // 서버에 토큰 등록
      const deviceId = getDeviceId()
      await registerFcmToken(deviceId, token, 'web')

      console.log('[WebPush] FCM token registered with server')
      return true
    } catch (error) {
      console.error('[WebPush] Permission/registration failed:', error)
      return false
    }
  }

  /**
   * 포그라운드 메시지 리스너 설정
   */
  setupForegroundListener() {
    onForegroundMessage((payload) => {
      console.log('[WebPush] Foreground message:', payload)

      // 포그라운드에서도 알림 표시 (브라우저 Notification API 사용)
      if (Notification.permission === 'granted') {
        const title = payload.notification?.title || '📞 AI 영어 전화'
        const options = {
          body: payload.notification?.body || 'AI 튜터가 전화를 걸고 있습니다!',
          icon: '/vite.svg',
          tag: 'incoming-call',
          requireInteraction: true,
          data: payload.data
        }

        const notification = new Notification(title, options)

        notification.onclick = () => {
          window.focus()
          const url = payload.data?.url || '/incoming-call'
          if (window.location.pathname !== url) {
            window.location.href = url
          }
          notification.close()
        }
      }

      // 커스텀 이벤트 발생 (앱 내 처리용)
      window.dispatchEvent(
        new CustomEvent('web-push-received', { detail: payload })
      )
    })
  }

  /**
   * 알림 권한 상태 확인
   * @returns {'granted' | 'denied' | 'default'}
   */
  getPermissionStatus() {
    if (!('Notification' in window)) {
      return 'denied'
    }
    return Notification.permission
  }

  /**
   * FCM 토큰 가져오기
   */
  getToken() {
    return this.fcmToken || getFromStorage('webFcmToken', null)
  }

  /**
   * 토큰 삭제 (로그아웃 시)
   */
  async clearToken() {
    this.fcmToken = null
    setToStorage('webFcmToken', null)
    console.log('[WebPush] Token cleared')
  }

  /**
   * 테스트 알림 표시
   */
  showTestNotification() {
    if (Notification.permission !== 'granted') {
      console.log('[WebPush] Notification permission not granted')
      return false
    }

    const notification = new Notification('📞 테스트 알림', {
      body: 'AI 튜터가 전화를 걸고 있습니다!',
      icon: '/vite.svg',
      tag: 'test-notification',
      requireInteraction: true
    })

    notification.onclick = () => {
      window.focus()
      window.location.href = '/incoming-call'
      notification.close()
    }

    return true
  }
}

// 싱글톤 인스턴스
export const webPushService = new WebPushService()
export default webPushService
