/**
 * @file pages/ScheduleCall.jsx
 * @description 전화 예약 페이지
 * 날짜/시간 선택 → DB + 로컬 저장 → 예약 시간에 전화 수신 UI 표시
 */

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Calendar, Clock, Trash2, Bell, AlertCircle, BellRing, CheckCircle } from 'lucide-react'
import { haptic } from '../utils/capacitor'
import { Capacitor } from '@capacitor/core'
import { scheduleCall, getScheduledCalls, cancelScheduledCall } from '../utils/api'
import { saveLocalSchedule, removeLocalSchedule } from '../services/callScheduleChecker'
import { webPushService } from '../services/webPushService'
import './ScheduleCall.css'

/**
 * 시간 옵션 생성 (30분 단위)
 */
function generateTimeOptions() {
  const options = []
  for (let hour = 6; hour <= 23; hour++) {
    for (let minute = 0; minute < 60; minute += 30) {
      const h = hour.toString().padStart(2, '0')
      const m = minute.toString().padStart(2, '0')
      options.push(`${h}:${m}`)
    }
  }
  return options
}

/**
 * 날짜를 한글로 포맷
 */
function formatDateKorean(date) {
  const d = new Date(date)
  const month = d.getMonth() + 1
  const day = d.getDate()
  const dayNames = ['일', '월', '화', '수', '목', '금', '토']
  const dayName = dayNames[d.getDay()]
  return `${month}월 ${day}일 (${dayName})`
}

/**
 * ISO 문자열에서 시간만 추출
 */
function formatTimeFromISO(isoString) {
  const d = new Date(isoString)
  const hours = d.getHours()
  const minutes = d.getMinutes().toString().padStart(2, '0')
  const ampm = hours >= 12 ? '오후' : '오전'
  const h = hours % 12 || 12
  return `${ampm} ${h}:${minutes}`
}

/**
 * 날짜와 시간을 ISO 문자열로 합치기
 */
function combineDateTime(date, time) {
  const d = new Date(date)
  const [hours, minutes] = time.split(':').map(Number)
  d.setHours(hours, minutes, 0, 0)
  return d
}

const TIME_OPTIONS = generateTimeOptions()

function ScheduleCall() {
  const navigate = useNavigate()
  const [selectedDate, setSelectedDate] = useState(() => {
    const now = new Date()
    return now.toISOString().split('T')[0]
  })
  const [selectedTime, setSelectedTime] = useState(() => {
    const now = new Date()
    const hours = now.getHours()
    const minutes = now.getMinutes() >= 30 ? '30' : '00'
    const nextHour = minutes === '00' ? hours + 1 : hours
    return `${nextHour.toString().padStart(2, '0')}:${minutes === '00' ? '30' : '00'}`
  })
  const [scheduledCalls, setScheduledCalls] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [pushPermission, setPushPermission] = useState('default') // 'granted' | 'denied' | 'default'
  const [isRequestingPush, setIsRequestingPush] = useState(false)

  // 웹 환경 확인
  const isWeb = !Capacitor.isNativePlatform()

  // 예약 목록 로드 + 푸시 권한 확인
  useEffect(() => {
    loadScheduledCalls()

    // 웹에서 푸시 권한 상태 확인
    if (isWeb && 'Notification' in window) {
      setPushPermission(Notification.permission)
    }
  }, [])

  const loadScheduledCalls = async () => {
    try {
      setIsLoading(true)
      const response = await getScheduledCalls()
      if (response.success && response.schedules) {
        setScheduledCalls(response.schedules)
      }
    } catch (err) {
      console.error('[ScheduleCall] Failed to load:', err)
    } finally {
      setIsLoading(false)
    }
  }

  // 푸시 알림 권한 요청
  const handleRequestPushPermission = async () => {
    haptic.medium()
    setIsRequestingPush(true)

    try {
      const success = await webPushService.requestPermissionAndRegister()

      if (success) {
        setPushPermission('granted')
        haptic.success()
        alert('알림이 활성화되었습니다!\n예약 시간에 푸시 알림을 받을 수 있어요.')
      } else {
        setPushPermission(Notification.permission)
        if (Notification.permission === 'denied') {
          alert('알림이 차단되었습니다.\n브라우저 설정에서 알림을 허용해주세요.')
        }
      }
    } catch (err) {
      console.error('[ScheduleCall] Push permission error:', err)
      haptic.error()
    } finally {
      setIsRequestingPush(false)
    }
  }

  // 테스트 알림 보내기
  const handleTestNotification = () => {
    haptic.light()
    const success = webPushService.showTestNotification()
    if (!success) {
      alert('알림 권한이 필요합니다.')
    }
  }

  // 예약 저장
  const handleSchedule = async () => {
    const scheduledAt = combineDateTime(selectedDate, selectedTime)
    const now = new Date()

    // 과거 시간 체크
    if (scheduledAt <= now) {
      haptic.error()
      alert('현재 시간 이후로 예약해주세요.')
      return
    }

    haptic.medium()
    setIsSaving(true)

    try {
      const response = await scheduleCall(scheduledAt.toISOString())

      if (response.success) {
        // 로컬 스토리지에도 저장 (탭 체크용)
        saveLocalSchedule({
          scheduleId: response.scheduleId,
          scheduledAt: response.scheduledAt
        })

        haptic.success()
        alert('예약되었습니다!\n예약 시간에 앱을 열어두세요.')

        // 목록 새로고침
        loadScheduledCalls()
      } else {
        haptic.error()
        alert('예약에 실패했습니다. 다시 시도해주세요.')
      }
    } catch (err) {
      console.error('[ScheduleCall] Save error:', err)
      haptic.error()
      alert('예약 중 오류가 발생했습니다.')
    } finally {
      setIsSaving(false)
    }
  }

  // 예약 취소
  const handleCancel = async (schedule) => {
    if (!window.confirm('이 예약을 취소하시겠어요?')) {
      return
    }

    haptic.medium()

    try {
      await cancelScheduledCall(schedule.scheduleId, schedule.scheduledAt)

      // 로컬에서도 삭제
      removeLocalSchedule(schedule.scheduleId)

      // 목록에서 제거
      setScheduledCalls(prev => prev.filter(s => s.scheduleId !== schedule.scheduleId))

      haptic.success()
    } catch (err) {
      console.error('[ScheduleCall] Cancel error:', err)
      haptic.error()
      alert('취소 중 오류가 발생했습니다.')
    }
  }

  return (
    <div className="schedule-call-page">
      {/* 헤더 */}
      <header className="page-header">
        <button className="back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} color="#111" />
        </button>
        <h1>전화 예약하기</h1>
      </header>

      {/* 웹 푸시 알림 설정 (웹에서만) */}
      {isWeb && (
        <div className={`push-permission-card ${pushPermission}`}>
          {pushPermission === 'granted' ? (
            <>
              <div className="push-status">
                <CheckCircle size={20} color="#22c55e" />
                <span>푸시 알림 활성화됨</span>
              </div>
              <button className="test-btn" onClick={handleTestNotification}>
                테스트 알림
              </button>
            </>
          ) : pushPermission === 'denied' ? (
            <>
              <div className="push-status denied">
                <AlertCircle size={20} color="#ef4444" />
                <span>알림이 차단됨</span>
              </div>
              <p className="push-hint">브라우저 설정에서 알림을 허용해주세요</p>
            </>
          ) : (
            <>
              <div className="push-info">
                <BellRing size={24} />
                <div>
                  <p className="push-title">푸시 알림 받기</p>
                  <p className="push-desc">예약 시간에 알림을 받으려면 활성화하세요</p>
                </div>
              </div>
              <button
                className="enable-push-btn"
                onClick={handleRequestPushPermission}
                disabled={isRequestingPush}
              >
                {isRequestingPush ? '활성화 중...' : '알림 활성화'}
              </button>
            </>
          )}
        </div>
      )}

      {/* 안내 메시지 */}
      <div className="info-banner">
        <AlertCircle size={18} />
        <span>{isWeb && pushPermission === 'granted'
          ? '예약 시간에 푸시 알림이 옵니다!'
          : '예약 시간에 앱을 열어두면 전화가 와요!'
        }</span>
      </div>

      {/* 날짜 선택 */}
      <div className="section">
        <label className="section-label">
          <Calendar size={18} />
          <span>날짜 선택</span>
        </label>
        <input
          type="date"
          className="date-input"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          min={new Date().toISOString().split('T')[0]}
        />
        <p className="selected-date">{formatDateKorean(selectedDate)}</p>
      </div>

      {/* 시간 선택 */}
      <div className="section">
        <label className="section-label">
          <Clock size={18} />
          <span>시간 선택</span>
        </label>
        <div className="time-grid">
          {TIME_OPTIONS.map(time => {
            const [h] = time.split(':')
            const hour = parseInt(h)
            const ampm = hour >= 12 ? '오후' : '오전'
            const displayHour = hour % 12 || 12
            const displayTime = `${ampm} ${displayHour}:${time.split(':')[1]}`

            return (
              <button
                key={time}
                className={`time-chip ${selectedTime === time ? 'active' : ''}`}
                onClick={() => {
                  haptic.light()
                  setSelectedTime(time)
                }}
              >
                {displayTime}
              </button>
            )
          })}
        </div>
      </div>

      {/* 예약 버튼 */}
      <div className="schedule-btn-wrapper">
        <button
          className="schedule-btn"
          onClick={handleSchedule}
          disabled={isSaving}
        >
          <Bell size={20} />
          <span>{isSaving ? '예약 중...' : '전화 예약하기'}</span>
        </button>
      </div>

      {/* 예약된 전화 목록 */}
      {scheduledCalls.length > 0 && (
        <div className="scheduled-list">
          <h2 className="list-title">예약된 전화</h2>
          {scheduledCalls.map(schedule => (
            <div key={schedule.scheduleId} className="scheduled-item">
              <div className="scheduled-info">
                <span className="scheduled-date">
                  {formatDateKorean(schedule.scheduledAt)}
                </span>
                <span className="scheduled-time">
                  {formatTimeFromISO(schedule.scheduledAt)}
                </span>
              </div>
              <button
                className="cancel-btn"
                onClick={() => handleCancel(schedule)}
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 로딩 */}
      {isLoading && (
        <p className="loading-text">불러오는 중...</p>
      )}
    </div>
  )
}

export default ScheduleCall
