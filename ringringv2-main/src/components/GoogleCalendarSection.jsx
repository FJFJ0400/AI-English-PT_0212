/**
 * @file components/GoogleCalendarSection.jsx
 * @description 구글 캘린더 연동 섹션 (맞춤설정 페이지용)
 */

import { useState, useEffect } from 'react'
import { Calendar, Link2, Unlink, Loader2, Check, AlertCircle } from 'lucide-react'
import { haptic } from '../utils/capacitor'
import {
  initGoogleCalendar,
  connectGoogleCalendar,
  disconnectGoogleCalendar,
  isGoogleCalendarConnected,
} from '../utils/googleCalendar'
import './GoogleCalendarSection.css'

function GoogleCalendarSection({ onConnectionChange }) {
  const [isConnected, setIsConnected] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isInitializing, setIsInitializing] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  // 초기화 및 연결 상태 확인
  useEffect(() => {
    const init = async () => {
      setIsInitializing(true)
      try {
        await initGoogleCalendar()
        setIsConnected(isGoogleCalendarConnected())
      } catch (err) {
        console.error('[GoogleCalendar] Init error:', err)
      } finally {
        setIsInitializing(false)
      }
    }
    init()
  }, [])

  // 구글 캘린더 연결
  const handleConnect = async () => {
    setIsLoading(true)
    setError(null)
    setSuccess(null)
    haptic.medium()

    try {
      await connectGoogleCalendar()
      setIsConnected(true)
      setSuccess('구글 캘린더가 연결되었습니다!')
      haptic.success()

      // 부모 컴포넌트에 연결 상태 알림
      onConnectionChange?.(true)

      // 3초 후 성공 메시지 제거
      setTimeout(() => setSuccess(null), 3000)
    } catch (err) {
      console.error('[GoogleCalendar] Connect error:', err)
      setError(err.message || '연결 중 오류가 발생했습니다')
      haptic.error()
    } finally {
      setIsLoading(false)
    }
  }

  // 연결 해제
  const handleDisconnect = () => {
    haptic.medium()
    disconnectGoogleCalendar()
    setIsConnected(false)
    setSuccess('구글 캘린더 연결이 해제되었습니다')

    // 부모 컴포넌트에 연결 해제 알림
    onConnectionChange?.(false)

    setTimeout(() => setSuccess(null), 3000)
  }

  // Client ID 미설정 확인
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
  const isConfigured = !!clientId

  return (
    <section className="google-calendar-section">
      <div className="section-header-row">
        <h2 className="section-title">
          <Calendar size={14} style={{ marginRight: 4, verticalAlign: 'middle' }} />
          캘린더 연동
        </h2>
        {isConnected && (
          <span className="connected-badge">
            <Check size={12} />
            연결됨
          </span>
        )}
      </div>
      <p className="section-desc">
        학습 기록을 구글 캘린더에 자동으로 추가합니다.
      </p>

      <div className="calendar-content">
        {isInitializing ? (
          <div className="calendar-loading">
            <Loader2 size={20} className="spin" />
            <span>초기화 중...</span>
          </div>
        ) : !isConfigured ? (
          <div className="calendar-not-configured">
            <AlertCircle size={20} />
            <p>Google Calendar API가 설정되지 않았습니다.</p>
            <span className="config-hint">
              .env 파일에 VITE_GOOGLE_CLIENT_ID를 설정하세요.
            </span>
          </div>
        ) : isConnected ? (
          <div className="calendar-connected">
            <div className="google-icon">
              <svg viewBox="0 0 24 24" width="24" height="24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
            </div>
            <div className="connection-info">
              <span className="connection-status">Google Calendar 연결됨</span>
              <span className="connection-hint">학습 완료 시 자동으로 기록됩니다</span>
            </div>
            <button className="disconnect-btn" onClick={handleDisconnect}>
              <Unlink size={16} />
              연결 해제
            </button>
          </div>
        ) : (
          <button
            className="connect-btn"
            onClick={handleConnect}
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <Loader2 size={18} className="spin" />
                <span>연결 중...</span>
              </>
            ) : (
              <>
                <Link2 size={18} />
                <span>Google Calendar 연결하기</span>
              </>
            )}
          </button>
        )}

        {/* 성공 메시지 */}
        {success && (
          <div className="calendar-success">
            <Check size={16} />
            <span>{success}</span>
          </div>
        )}

        {/* 에러 메시지 */}
        {error && (
          <div className="calendar-error">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* 연결 시 기능 안내 */}
        {isConnected && (
          <div className="calendar-features">
            <h4>연동 기능</h4>
            <ul>
              <li>🌅 모닝 퀴즈 완료 → 캘린더에 기록</li>
              <li>📞 AI 수업 완료 → 캘린더에 기록</li>
              <li>💪 복습 완료 → 캘린더에 기록</li>
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}

export default GoogleCalendarSection
