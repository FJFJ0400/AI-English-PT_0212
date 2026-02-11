/**
 * @file pages/IncomingCall.jsx
 * @description 전화 수신 화면 - 실제 전화 오는 것처럼 보이는 UI
 * 전화벨 소리 + 진동 + 받기/거절 버튼
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Phone, PhoneOff } from 'lucide-react'
import { haptic } from '../utils/capacitor'
import { getFromStorage } from '../utils/helpers'
import { TUTORS, STORAGE_KEYS } from '../constants'
import { getPet } from '../utils/api'
import './IncomingCall.css'

/**
 * Web Audio API로 전화벨 소리 생성
 * 실제 전화벨처럼 "띠리리링~" 패턴
 */
function createRingtone(audioContext) {
  const oscillator = audioContext.createOscillator()
  const gainNode = audioContext.createGain()

  oscillator.connect(gainNode)
  gainNode.connect(audioContext.destination)

  // 전화벨 주파수 (440Hz + 480Hz 듀얼톤)
  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(440, audioContext.currentTime)

  // 볼륨 패턴: 울리고 → 멈추고 → 울리고
  gainNode.gain.setValueAtTime(0, audioContext.currentTime)

  return { oscillator, gainNode }
}

/**
 * 전화벨 패턴 재생 (2초 울림 + 3초 정지 반복)
 */
function playRingtonePattern(audioContext, oscillator, gainNode) {
  const now = audioContext.currentTime

  // 패턴: 0.5초 울림 → 0.1초 정지 → 0.5초 울림 → 0.1초 정지 → 0.5초 울림 → 3초 정지 (반복)
  for (let cycle = 0; cycle < 10; cycle++) {
    const cycleStart = now + cycle * 5 // 5초 주기

    // 첫 번째 울림
    gainNode.gain.setValueAtTime(0.3, cycleStart)
    gainNode.gain.setValueAtTime(0, cycleStart + 0.4)

    // 두 번째 울림
    gainNode.gain.setValueAtTime(0.3, cycleStart + 0.5)
    gainNode.gain.setValueAtTime(0, cycleStart + 0.9)

    // 세 번째 울림
    gainNode.gain.setValueAtTime(0.3, cycleStart + 1.0)
    gainNode.gain.setValueAtTime(0, cycleStart + 1.4)
  }
}

function IncomingCall() {
  const navigate = useNavigate()
  const location = useLocation()
  const [isRinging, setIsRinging] = useState(true)
  const [callDuration, setCallDuration] = useState(0)
  const [petData, setPetData] = useState(null)
  const audioContextRef = useRef(null)
  const oscillatorRef = useRef(null)

  // 현재 선택된 튜터 정보 가져오기
  const selectedTutorId = getFromStorage('selectedTutor', 'sophia')
  const tutor = TUTORS.find(t => t.id === selectedTutorId) || TUTORS[0]
  const tutorName = getFromStorage('tutorName', tutor.name)

  // 반려동물 정보 로드
  useEffect(() => {
    const loadPet = async () => {
      try {
        // 먼저 로컬 스토리지 확인 (빠른 로딩)
        const localPet = getFromStorage(STORAGE_KEYS.PET_CHARACTER, null)
        if (localPet?.image) {
          setPetData(localPet)
        }

        // 서버에서 최신 정보 가져오기
        const response = await getPet()
        if (response.success && response.pet?.imageUrl) {
          setPetData({
            image: response.pet.imageUrl,
            name: response.pet.name
          })
        }
      } catch (err) {
        console.log('[IncomingCall] Failed to load pet:', err)
      }
    }
    loadPet()
  }, [])

  // 전화벨 소리 시작
  const startRingtone = useCallback(() => {
    try {
      // AudioContext 생성
      const AudioContext = window.AudioContext || window.webkitAudioContext
      if (!AudioContext) return

      const audioContext = new AudioContext()
      audioContextRef.current = audioContext

      const { oscillator, gainNode } = createRingtone(audioContext)
      oscillatorRef.current = oscillator

      // 전화벨 패턴 재생
      playRingtonePattern(audioContext, oscillator, gainNode)
      oscillator.start()

      console.log('[IncomingCall] Ringtone started')
    } catch (err) {
      console.error('[IncomingCall] Failed to start ringtone:', err)
    }
  }, [])

  // 전화벨 소리 중지
  const stopRingtone = useCallback(() => {
    try {
      if (oscillatorRef.current) {
        oscillatorRef.current.stop()
        oscillatorRef.current = null
      }
      if (audioContextRef.current) {
        audioContextRef.current.close()
        audioContextRef.current = null
      }
      console.log('[IncomingCall] Ringtone stopped')
    } catch (err) {
      console.error('[IncomingCall] Failed to stop ringtone:', err)
    }
  }, [])

  // 전화벨 소리 재생 (사용자 상호작용 후 또는 자동)
  useEffect(() => {
    if (!isRinging) {
      stopRingtone()
      return
    }

    // 브라우저 정책: 사용자 상호작용 없이 소리 재생이 차단될 수 있음
    // 클릭/터치 이벤트 후 재생 시도
    const handleUserInteraction = () => {
      startRingtone()
      document.removeEventListener('click', handleUserInteraction)
      document.removeEventListener('touchstart', handleUserInteraction)
    }

    // 먼저 자동 재생 시도
    startRingtone()

    // 자동 재생 실패 시 사용자 상호작용 후 재생
    document.addEventListener('click', handleUserInteraction)
    document.addEventListener('touchstart', handleUserInteraction)

    return () => {
      stopRingtone()
      document.removeEventListener('click', handleUserInteraction)
      document.removeEventListener('touchstart', handleUserInteraction)
    }
  }, [isRinging, startRingtone, stopRingtone])

  // 진동 효과 (전화 벨 시뮬레이션)
  useEffect(() => {
    if (!isRinging) return

    const vibrateInterval = setInterval(() => {
      haptic.heavy()
    }, 1000)

    // 30초 후 자동 종료 (부재중)
    const timeout = setTimeout(() => {
      handleDecline()
    }, 30000)

    return () => {
      clearInterval(vibrateInterval)
      clearTimeout(timeout)
    }
  }, [isRinging])

  // 네이티브 브릿지 체크
  const isNativeIncomingCall = typeof window.AndroidBridge !== 'undefined'

  // 전화 받기
  const handleAnswer = () => {
    setIsRinging(false)
    haptic.success()

    // 네이티브 IncomingCallActivity에서 실행 중이면 브릿지 사용
    if (isNativeIncomingCall) {
      window.AndroidBridge.answerCall()
      return
    }

    // 전화 화면으로 이동
    navigate('/call', {
      state: {
        fromIncomingCall: true,
        tutorId: selectedTutorId
      }
    })
  }

  // 전화 거절
  const handleDecline = () => {
    setIsRinging(false)
    haptic.error()

    // 네이티브 IncomingCallActivity에서 실행 중이면 브릿지 사용
    if (isNativeIncomingCall) {
      window.AndroidBridge.declineCall()
      return
    }

    // 홈으로 이동
    navigate('/')
  }

  return (
    <div className="incoming-call">
      {/* 배경 그라데이션 애니메이션 */}
      <div className="incoming-call__background">
        <div className="incoming-call__pulse" />
        <div className="incoming-call__pulse incoming-call__pulse--delayed" />
      </div>

      {/* 발신자 정보 (반려동물 또는 튜터) */}
      <div className="incoming-call__info">
        <div className="incoming-call__avatar">
          <div className="incoming-call__avatar-ring" />
          {petData?.image ? (
            <img
              src={petData.image}
              alt={petData.name || '반려동물'}
              className="incoming-call__avatar-image"
            />
          ) : (
            <div className="incoming-call__avatar-inner">
              {tutorName.charAt(0).toUpperCase()}
            </div>
          )}
        </div>

        <h1 className="incoming-call__name">
          {petData?.name || tutorName}
        </h1>
        <p className="incoming-call__subtitle">
          {petData ? '반려동물이 전화했어요!' : 'AI English Tutor'}
        </p>
        <p className="incoming-call__status">
          {isRinging ? '전화가 왔어요...' : '연결 중...'}
        </p>
      </div>

      {/* 액션 버튼 */}
      <div className="incoming-call__actions">
        {/* 거절 버튼 */}
        <button
          className="incoming-call__button incoming-call__button--decline"
          onClick={handleDecline}
        >
          <PhoneOff size={32} />
          <span>거절</span>
        </button>

        {/* 받기 버튼 */}
        <button
          className="incoming-call__button incoming-call__button--answer"
          onClick={handleAnswer}
        >
          <Phone size={32} />
          <span>받기</span>
        </button>
      </div>

      {/* 슬라이드 힌트 */}
      <p className="incoming-call__hint">
        버튼을 눌러 전화를 받거나 거절하세요
      </p>
    </div>
  )
}

export default IncomingCall
