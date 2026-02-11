/**
 * @file utils/api.js
 * @description AWS Lambda API 통신 및 음성 처리 유틸리티
 *
 * 이 모듈은 다음 기능을 제공합니다:
 * - AI 채팅 (Claude via Bedrock)
 * - 텍스트 음성 변환 (TTS via Polly)
 * - 음성 텍스트 변환 (STT)
 * - 대화 분석
 *
 * 모든 API는 단일 Lambda 엔드포인트를 통해 action 파라미터로 구분됩니다.
 */

import { API_URL, FCM_API_URL, SPEEDS } from '../constants'
import { getTutorSettings } from './helpers'
import { cognitoService } from '../auth'

// ============================================
// API 액션 타입 정의
// ============================================

/**
 * API 액션 타입 상수
 * @constant {Object}
 */
const API_ACTIONS = {
  CHAT: 'chat',           // AI 대화
  TTS: 'tts',             // 텍스트 → 음성
  STT: 'stt',             // 음성 → 텍스트
  TRANSLATE: 'translate', // 번역
  ANALYZE: 'analyze',     // 대화 분석
}

// ============================================
// 내부 헬퍼 함수
// ============================================

/**
 * 인증 헤더를 가져오는 함수
 * Cognito 토큰이 있으면 Authorization 헤더에 포함
 *
 * @private
 * @returns {Promise<Object>} 인증 헤더 객체
 */
async function getAuthHeaders() {
  try {
    if (cognitoService.isAuthenticated()) {
      const accessToken = await cognitoService.getAccessToken()
      if (accessToken) {
        return {
          'Authorization': `Bearer ${accessToken}`,
        }
      }
    }
  } catch (error) {
    console.warn('[API] Failed to get auth token:', error)
  }
  return {}
}

/**
 * 현재 사용자 ID를 가져오는 함수
 * Cognito userId 필수 (로그인 필수 앱)
 *
 * @returns {string|null} Cognito userId
 */
export function getUserId() {
  return cognitoService.getUserIdFromToken()
}

/**
 * API 요청을 수행하는 공통 함수
 * 모든 API 호출에서 사용되는 중복 로직을 통합
 * 인증된 사용자의 경우 자동으로 Authorization 헤더 추가
 *
 * @private
 * @param {Object} body - 요청 본문
 * @param {string} actionName - 로깅용 액션 이름
 * @returns {Promise<Object>} API 응답 데이터
 * @throws {Error} API 요청 실패 시
 */
async function apiRequest(body, actionName) {
  try {
    const authHeaders = await getAuthHeaders()
    const userId = getUserId()

    // userId를 body에 추가 (로그인 필수)
    const requestBody = {
      ...body,
      userId,
    }

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify(requestBody),
    })

    // 인증 만료 시 처리
    if (response.status === 401) {
      console.warn('[API] Authentication expired')
      cognitoService.clearTokens()
      // 로그인 페이지로 리다이렉트는 컴포넌트에서 처리
    }

    if (!response.ok) {
      throw new Error(`${actionName} API error: ${response.status}`)
    }

    return await response.json()
  } catch (error) {
    console.error(`[API] ${actionName} Error:`, error)
    throw error
  }
}

/**
 * Blob을 Base64 문자열로 변환
 *
 * @private
 * @param {Blob} blob - 변환할 Blob 객체
 * @returns {Promise<string>} Base64 인코딩된 문자열
 */
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      // data:audio/webm;base64,XXXX 형식에서 base64 부분만 추출
      const base64 = reader.result.split(',')[1]
      resolve(base64)
    }
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

// ============================================
// AI 채팅 API
// ============================================

/**
 * AI 튜터에게 메시지를 보내고 응답 받기
 * AWS Bedrock의 Claude 모델을 사용
 *
 * @param {Array} messages - 대화 히스토리
 * @param {Object} messages[].role - 메시지 역할 ('user' | 'assistant')
 * @param {string} messages[].content - 메시지 내용
 * @param {Object} [settings] - 튜터 설정 (없으면 로컬스토리지에서 로드)
 * @returns {Promise<Object>} AI 응답
 * @returns {string} return.message - AI의 응답 메시지
 *
 * @example
 * const response = await sendMessage([
 *   { role: 'user', content: 'Hello!' }
 * ])
 * console.log(response.message) // "Hello! How are you today?"
 */
export async function sendMessage(messages, settings = null) {
  const currentSettings = settings || getTutorSettings()

  return apiRequest(
    {
      action: API_ACTIONS.CHAT,
      messages,
      settings: currentSettings,
    },
    'Chat'
  )
}

// ============================================
// 대화 분석 API
// ============================================

/**
 * 대화 내용을 AI로 분석
 * CAFP 점수, 필러워드, 문법 오류 등을 분석
 *
 * @param {Array} messages - 분석할 대화 메시지 배열
 * @param {Object} [settings] - 튜터 설정 (correctionFocus 등 포함)
 * @returns {Promise<Object>} 분석 결과
 * @returns {Object} return.analysis - 분석 데이터
 * @returns {Object} return.analysis.cafp_scores - CAFP 점수
 * @returns {Object} return.analysis.fillers - 필러워드 분석
 * @returns {Array} return.analysis.grammar_corrections - 문법 교정 목록
 * @returns {Object} return.analysis.vocabulary - 어휘 분석
 * @returns {string} return.analysis.overall_feedback - 종합 피드백
 *
 * @example
 * const result = await analyzeConversation(messages, settings)
 * console.log(result.analysis.cafp_scores.fluency) // 75
 */
export async function analyzeConversation(messages, settings = null) {
  const currentSettings = settings || getTutorSettings()

  return apiRequest(
    {
      action: API_ACTIONS.ANALYZE,
      messages,
      settings: currentSettings,
    },
    'Analyze'
  )
}

// ============================================
// 다음 대답 힌트 API
// ============================================

/**
 * 대화 맥락에 맞는 다음 대답 힌트 생성
 * AI 응답 후 사용자가 말할 수 있는 예시 문장 제공
 *
 * @param {Array} messages - 대화 히스토리
 * @param {string} aiMessage - 최근 AI 응답
 * @param {Object} [settings=null] - 튜터 설정 (난이도 등)
 * @returns {Promise<Object>} 힌트 결과
 * @returns {Array<string>} return.hints - 응답 힌트 배열 (3개)
 * @returns {boolean} return.success - 성공 여부
 *
 * @example
 * const result = await getAnswerHints(messages, "How was your weekend?", settings)
 * console.log(result.hints) // ["It was great!", "I stayed home.", "What about yours?"]
 */
export async function getAnswerHints(messages, aiMessage, settings = null) {
  const currentSettings = settings || getTutorSettings()

  return apiRequest(
    {
      action: 'generate_hints',
      messages: messages.slice(-4),  // 최근 4개 메시지만 전송
      aiMessage,
      settings: currentSettings,
    },
    'GenerateHints'
  )
}

// ============================================
// 번역 API
// ============================================

/**
 * 텍스트 번역 (AWS Translate)
 * 기본적으로 영어 → 한국어 번역
 *
 * @param {string} text - 번역할 텍스트
 * @param {string} [sourceLang='en'] - 원본 언어 코드
 * @param {string} [targetLang='ko'] - 대상 언어 코드
 * @returns {Promise<Object>} 번역 결과
 * @returns {string} return.translation - 번역된 텍스트
 * @returns {boolean} return.success - 성공 여부
 *
 * @example
 * const result = await translateText("Hello, how are you?")
 * console.log(result.translation) // "안녕하세요, 어떻게 지내세요?"
 */
export async function translateText(text, sourceLang = 'en', targetLang = 'ko') {
  return apiRequest(
    {
      action: API_ACTIONS.TRANSLATE,
      text,
      sourceLang,
      targetLang,
    },
    'Translate'
  )
}

// ============================================
// 음성 합성 (TTS) API
// ============================================

/**
 * 텍스트를 음성으로 변환 (AWS Polly)
 *
 * @param {string} text - 변환할 텍스트
 * @param {Object} [settings] - 튜터 설정 (음성, 속도 등)
 * @returns {Promise<Object>} TTS 응답
 * @returns {string} return.audio - Base64 인코딩된 오디오 데이터
 *
 * @example
 * const response = await textToSpeech("Hello, how are you?")
 * await playAudioBase64(response.audio)
 */
export async function textToSpeech(text, settings = null) {
  const currentSettings = settings || getTutorSettings()

  return apiRequest(
    {
      action: API_ACTIONS.TTS,
      text,
      settings: currentSettings,
    },
    'TTS'
  )
}

/**
 * Base64 인코딩된 오디오를 재생
 *
 * @param {string} base64Audio - Base64 인코딩된 오디오 데이터
 * @param {Object} [audioRef] - React ref 객체 (재생 중 오디오 참조 저장용)
 * @returns {Promise<void>} 재생 완료 시 resolve
 *
 * @example
 * // 기본 사용
 * await playAudioBase64(audioData)
 *
 * // ref와 함께 사용 (재생 중 정지 가능하도록)
 * const audioRef = useRef(null)
 * await playAudioBase64(audioData, audioRef)
 * // 정지: audioRef.current?.pause()
 */
// 전역 오디오 추적 (페이지 이탈 시 정지용)
let globalAudioElement = null
let audioAborted = false // 오디오 재생 차단 플래그

/**
 * 모든 오디오 강제 정지
 * 페이지 이탈 시 호출하여 재생 중인 모든 오디오를 중지
 */
export function stopAllAudio() {
  console.log('[Audio] stopAllAudio called')

  // 새 오디오 재생 차단
  audioAborted = true

  // 전역 오디오 정지
  if (globalAudioElement) {
    try {
      globalAudioElement.pause()
      globalAudioElement.currentTime = 0
      globalAudioElement.src = ''
      globalAudioElement = null
      console.log('[Audio] Global audio stopped')
    } catch (e) {
      console.warn('[Audio] Error stopping global audio:', e)
    }
  }

  // 브라우저 TTS 정지
  if ('speechSynthesis' in window) {
    speechSynthesis.cancel()
    console.log('[Audio] Speech synthesis cancelled')
  }

  // 모든 audio 태그 정지 (안전장치)
  try {
    document.querySelectorAll('audio').forEach(audio => {
      audio.pause()
      audio.currentTime = 0
      audio.src = ''
    })
  } catch (e) {
    console.warn('[Audio] Error stopping all audio elements:', e)
  }
}

/**
 * 오디오 재생 차단 해제 (새 통화 시작 시 호출)
 */
export function resetAudioAbort() {
  audioAborted = false
  console.log('[Audio] Audio abort reset')
}

export function playAudioBase64(base64Audio, audioRef = null) {
  return new Promise((resolve, reject) => {
    try {
      // 오디오 재생 차단 상태 체크
      if (audioAborted) {
        console.log('[Audio] playAudioBase64 blocked - audio aborted')
        resolve() // reject 대신 resolve로 정상 종료
        return
      }

      // 이전 오디오가 있으면 먼저 정지
      if (audioRef?.current) {
        audioRef.current.pause()
        audioRef.current.currentTime = 0
        audioRef.current = null
      }

      // 전역 오디오도 정지
      if (globalAudioElement) {
        globalAudioElement.pause()
        globalAudioElement = null
      }

      // 브라우저 TTS도 정지 (혹시 재생 중이면)
      if ('speechSynthesis' in window) {
        speechSynthesis.cancel()
      }

      const audio = new Audio(`data:audio/mpeg;base64,${base64Audio}`)

      // 전역 추적에 저장
      globalAudioElement = audio

      // audioRef가 제공되면 참조 저장 (정지 가능하도록)
      if (audioRef) {
        audioRef.current = audio
      }

      audio.onended = () => {
        globalAudioElement = null
        if (audioRef) audioRef.current = null
        resolve()
      }

      audio.onerror = (err) => {
        globalAudioElement = null
        if (audioRef) audioRef.current = null
        reject(err)
      }

      audio.play()
    } catch (error) {
      reject(error)
    }
  })
}

/**
 * 브라우저 내장 TTS를 사용한 폴백 음성 재생
 * AWS Polly 실패 시 사용
 *
 * @param {string} text - 읽을 텍스트
 * @param {Object} [settings] - 설정 객체
 * @param {string} [settings.speed] - 속도 ('slow' | 'normal' | 'fast')
 * @returns {Promise<void>} 재생 완료 시 resolve
 *
 * @example
 * await speakWithBrowserTTS("Hello!", { speed: 'slow' })
 */
export function speakWithBrowserTTS(text, settings = null) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) {
      console.warn('[TTS] Browser speech synthesis not supported')
      resolve() // 지원하지 않으면 조용히 완료
      return
    }

    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-US'

    // 속도 설정 적용
    const speedConfig = SPEEDS.find(s => s.id === settings?.speed)
    utterance.rate = speedConfig?.rate || 1.0

    utterance.onend = () => resolve()
    utterance.onerror = (err) => {
      console.error('[TTS] Browser TTS error:', err)
      resolve() // 에러가 나도 진행
    }

    speechSynthesis.speak(utterance)
  })
}

/**
 * TTS 재생 (Polly 우선, 실패 시 브라우저 TTS 폴백)
 *
 * @param {string} text - 읽을 텍스트
 * @param {Object} [settings] - 튜터 설정
 * @param {Object} [audioRef] - React ref 객체
 * @returns {Promise<void>} 재생 완료 시 resolve
 *
 * @example
 * await speakText("Hello!", settings, audioRef)
 */
export async function speakText(text, settings = null, audioRef = null) {
  const currentSettings = settings || getTutorSettings()

  try {
    const ttsResponse = await textToSpeech(text, currentSettings)

    if (ttsResponse.audio) {
      await playAudioBase64(ttsResponse.audio, audioRef)
    }
  } catch (err) {
    console.warn('[TTS] Polly failed, falling back to browser TTS:', err)
    await speakWithBrowserTTS(text, currentSettings)
  }
}

// ============================================
// 음성 인식 (STT) API
// ============================================

/**
 * 음성을 텍스트로 변환 (AWS Transcribe)
 * 현재는 Web Speech API를 주로 사용하므로 예비용
 *
 * @param {Blob} audioBlob - 오디오 데이터 Blob
 * @param {string} [language='en-US'] - 인식할 언어
 * @returns {Promise<Object>} STT 응답
 * @returns {string} return.transcript - 인식된 텍스트
 *
 * @example
 * const result = await speechToText(audioBlob)
 * console.log(result.transcript) // "Hello, how are you?"
 */
export async function speechToText(audioBlob, language = 'en-US') {
  // Blob을 Base64로 변환
  const base64Audio = await blobToBase64(audioBlob)

  return apiRequest(
    {
      action: API_ACTIONS.STT,
      audio: base64Audio,
      language,
    },
    'STT'
  )
}

// ============================================
// 사용자 설정 API
// ============================================

/**
 * 사용자 맞춤설정을 서버에 저장
 *
 * @param {Object} settings - 튜터 설정 객체
 * @returns {Promise<Object>} 저장 결과
 * @returns {boolean} return.success - 성공 여부
 * @returns {Object} return.settings - 저장된 설정
 * @returns {string} return.updatedAt - 업데이트 시간
 *
 * @example
 * const result = await saveSettingsToServer({
 *   tutorId: 'tutor-1',
 *   accent: 'uk',
 *   gender: 'male',
 *   speed: 'normal',
 *   level: 'intermediate'
 * })
 */
export async function saveSettingsToServer(settings) {
  return apiRequest(
    {
      action: 'save_settings',
      settings,
    },
    'SaveSettings'
  )
}

/**
 * 서버에서 사용자 맞춤설정 조회
 *
 * @returns {Promise<Object>} 설정 조회 결과
 * @returns {boolean} return.success - 성공 여부
 * @returns {Object} return.settings - 설정 객체 (없으면 null)
 * @returns {string} [return.updatedAt] - 마지막 업데이트 시간
 *
 * @example
 * const { success, settings } = await getSettingsFromServer()
 * if (success && settings) {
 *   console.log('Loaded saved settings:', settings)
 * }
 */
export async function getSettingsFromServer() {
  return apiRequest(
    {
      action: 'get_settings',
    },
    'GetSettings'
  )
}

// ============================================
// 세션 관리 API (DynamoDB 저장)
// ============================================

/**
 * 새 대화 세션 시작
 *
 * @param {string} sessionId - 세션 UUID
 * @param {Object} settings - 튜터 설정
 * @param {string} tutorName - 튜터 이름
 * @returns {Promise<Object>} 세션 시작 결과
 *
 * @example
 * const result = await startSession(sessionId, settings, 'Gwen')
 */
export async function startSession(sessionId, settings, tutorName) {
  return apiRequest(
    {
      action: 'start_session',
      sessionId,
      settings,
      tutorName,
    },
    'StartSession'
  )
}

/**
 * 대화 세션 종료
 *
 * @param {string} sessionId - 세션 UUID
 * @param {number} duration - 통화 시간 (초)
 * @param {number} turnCount - 대화 턴 수
 * @param {number} wordCount - 사용자 발화 단어 수
 * @param {Array} [messages] - 대화 메시지 배열 (세션 요약 생성용)
 * @returns {Promise<Object>} 세션 종료 결과 (summaryGenerated 포함)
 *
 * @example
 * const result = await endSession(sessionId, 300, 10, 150, messages)
 */
export async function endSession(sessionId, duration, turnCount, wordCount, messages = []) {
  return apiRequest(
    {
      action: 'end_session',
      sessionId,
      duration,
      turnCount,
      wordCount,
      messages,  // 세션 요약 생성용
    },
    'EndSession'
  )
}

/**
 * 대화 메시지 저장
 *
 * @param {string} sessionId - 세션 UUID
 * @param {Object} message - 메시지 객체
 * @param {string} message.role - 역할 ('user' | 'assistant')
 * @param {string} message.content - 메시지 내용
 * @param {number} [message.turnNumber] - 턴 번호
 * @returns {Promise<Object>} 메시지 저장 결과
 *
 * @example
 * await saveMessage(sessionId, {
 *   role: 'user',
 *   content: 'Hello!',
 *   turnNumber: 1
 * })
 */
export async function saveMessage(sessionId, message) {
  return apiRequest(
    {
      action: 'save_message',
      sessionId,
      message,
    },
    'SaveMessage'
  )
}

/**
 * 세션 목록 조회
 *
 * @param {number} [limit=10] - 조회 개수
 * @param {Object} [lastKey] - 페이지네이션 키
 * @returns {Promise<Object>} 세션 목록
 *
 * @example
 * const { sessions, hasMore } = await getSessions(10)
 */
export async function getSessions(limit = 10, lastKey = null) {
  return apiRequest(
    {
      action: 'get_sessions',
      limit,
      lastKey,
    },
    'GetSessions'
  )
}

/**
 * 세션 상세 조회 (메시지 포함)
 *
 * @param {string} sessionId - 세션 UUID
 * @returns {Promise<Object>} 세션 상세 및 메시지
 *
 * @example
 * const { session, messages } = await getSessionDetail(sessionId)
 */
export async function getSessionDetail(sessionId) {
  return apiRequest(
    {
      action: 'get_session_detail',
      sessionId,
    },
    'GetSessionDetail'
  )
}

/**
 * 세션 삭제
 *
 * @param {string} sessionId - 세션 UUID
 * @returns {Promise<Object>} 삭제 결과
 *
 * @example
 * await deleteSession(sessionId)
 */
export async function deleteSession(sessionId) {
  return apiRequest(
    {
      action: 'delete_session',
      sessionId,
    },
    'DeleteSession'
  )
}

/**
 * 최근 세션 요약 조회
 *
 * @param {number} [limit=5] - 조회할 요약 개수
 * @returns {Promise<Object>} 세션 요약 목록
 * @returns {Array} return.summaries - 요약 배열
 *
 * @example
 * const { summaries } = await getSessionSummaries(5)
 * // summaries[0] = { date, summary, learnedExpressions, topics, ... }
 */
export async function getSessionSummaries(limit = 5) {
  return apiRequest(
    {
      action: 'get_session_summaries',
      limit,
    },
    'GetSessionSummaries'
  )
}

// ============================================
// Transcribe Streaming API
// ============================================

/**
 * AWS Transcribe Streaming용 Presigned WebSocket URL 요청
 *
 * @param {string} [language='en-US'] - 인식할 언어
 * @param {number} [sampleRate=16000] - 오디오 샘플레이트
 * @returns {Promise<Object>} Presigned URL 응답
 * @returns {string} return.url - WebSocket URL
 * @returns {number} return.expiresIn - URL 만료 시간 (초)
 *
 * @example
 * const { url } = await getTranscribeStreamingUrl('en-US', 16000)
 * // Use url to connect WebSocket to AWS Transcribe Streaming
 */
export async function getTranscribeStreamingUrl(language = 'en-US', sampleRate = 16000) {
  return apiRequest(
    {
      action: 'get_transcribe_url',
      language,
      sampleRate,
    },
    'GetTranscribeUrl'
  )
}

// ============================================
// 오디오 녹음 저장 API
// ============================================

/**
 * 사용자 녹음 오디오를 S3에 업로드
 *
 * @param {Blob} audioBlob - 녹음된 오디오 Blob
 * @param {string} sessionId - 세션 ID
 * @param {number} practiceIndex - 연습 인덱스
 * @returns {Promise<Object>} 업로드 결과
 * @returns {string} return.audioUrl - S3 URL
 * @returns {string} return.audioKey - S3 key
 *
 * @example
 * const result = await uploadPracticeAudio(audioBlob, sessionId, 0)
 * console.log(result.audioUrl)
 */
export async function uploadPracticeAudio(audioBlob, sessionId, practiceIndex) {
  const base64Audio = await blobToBase64(audioBlob)

  return apiRequest(
    {
      action: 'upload_practice_audio',
      audio: base64Audio,
      sessionId,
      practiceIndex,
      timestamp: Date.now(),
    },
    'UploadPracticeAudio'
  )
}

/**
 * 연습 결과 저장 (메타데이터)
 *
 * @param {string} sessionId - 세션 ID
 * @param {Object} practiceData - 연습 데이터
 * @returns {Promise<Object>} 저장 결과
 */
export async function savePracticeResult(sessionId, practiceData) {
  return apiRequest(
    {
      action: 'save_practice_result',
      sessionId,
      practiceData,
    },
    'SavePracticeResult'
  )
}

// ============================================
// FCM 푸시 알림 API
// ============================================

/**
 * FCM API 요청 공통 함수
 * @private
 */
async function fcmApiRequest(body, actionName) {
  try {
    const response = await fetch(FCM_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      throw new Error(`${actionName} API error: ${response.status}`)
    }

    return await response.json()
  } catch (error) {
    console.error(`[FCM API] ${actionName} Error:`, error)
    throw error
  }
}

// ============================================
// 사용량 제한 API
// ============================================

/**
 * 사용량 제한 플랜별 설정
 * @constant {Object}
 */
export const USAGE_LIMITS = {
  free: {
    dailyChatCount: 3,
    dailyTtsCount: 10,
    dailyAnalyzeCount: 1,
    label: '무료',
  },
  basic: {
    dailyChatCount: 20,
    dailyTtsCount: 100,
    dailyAnalyzeCount: 5,
    label: '베이직',
  },
  premium: {
    dailyChatCount: -1, // -1 = 무제한
    dailyTtsCount: -1,
    dailyAnalyzeCount: -1,
    label: '프리미엄',
  },
}

/**
 * 사용자 사용량 조회
 *
 * @returns {Promise<Object>} 사용량 정보
 * @returns {string} return.plan - 현재 플랜 ('free' | 'basic' | 'premium')
 * @returns {number} return.chatCount - 오늘 대화 횟수
 * @returns {number} return.ttsCount - 오늘 TTS 횟수
 * @returns {number} return.analyzeCount - 오늘 분석 횟수
 * @returns {Object} return.limits - 플랜별 제한
 * @returns {string} return.resetTime - 초기화 시간 (KST 자정)
 *
 * @example
 * const usage = await getUsage()
 * console.log(usage.chatCount, usage.limits.dailyChatCount)
 */
export async function getUsage() {
  return apiRequest(
    {
      action: 'get_usage',
    },
    'GetUsage'
  )
}

/**
 * 사용량 증가 (API 호출 시 자동 처리되므로 직접 호출 불필요)
 *
 * @param {string} type - 사용 타입 ('chat' | 'tts' | 'analyze')
 * @returns {Promise<Object>} 업데이트된 사용량
 */
export async function incrementUsage(type) {
  return apiRequest(
    {
      action: 'increment_usage',
      usageType: type,
    },
    'IncrementUsage'
  )
}

/**
 * 사용량 제한 확인
 * API 호출 전에 제한 초과 여부 확인
 *
 * @param {string} type - 확인할 타입 ('chat' | 'tts' | 'analyze')
 * @returns {Promise<Object>} 제한 확인 결과
 * @returns {boolean} return.allowed - 사용 가능 여부
 * @returns {number} return.remaining - 남은 횟수 (-1이면 무제한)
 * @returns {string} return.plan - 현재 플랜
 * @returns {string} return.resetTime - 초기화 시간
 *
 * @example
 * const { allowed, remaining } = await checkUsageLimit('chat')
 * if (!allowed) {
 *   showUpgradeModal()
 * }
 */
export async function checkUsageLimit(type) {
  return apiRequest(
    {
      action: 'check_usage_limit',
      usageType: type,
    },
    'CheckUsageLimit'
  )
}

/**
 * 사용자 플랜 업그레이드 (결제 후 호출)
 *
 * @param {string} plan - 업그레이드할 플랜 ('basic' | 'premium')
 * @param {string} transactionId - 결제 트랜잭션 ID
 * @returns {Promise<Object>} 업그레이드 결과
 */
export async function upgradePlan(plan, transactionId) {
  return apiRequest(
    {
      action: 'upgrade_plan',
      plan,
      transactionId,
    },
    'UpgradePlan'
  )
}

// ============================================
// FCM 푸시 알림 API
// ============================================

/**
 * FCM 토큰을 서버에 등록
 * 푸시 알림을 받기 위해 필요
 *
 * @param {string} deviceId - 디바이스 UUID
 * @param {string} fcmToken - Firebase Cloud Messaging 토큰
 * @param {string} [platform='android'] - 플랫폼 ('android' | 'ios')
 * @returns {Promise<Object>} 등록 결과
 *
 * @example
 * await registerFcmToken(deviceId, fcmToken, 'android')
 */
export async function registerFcmToken(deviceId, fcmToken, platform = 'android') {
  return fcmApiRequest(
    {
      action: 'register_fcm_token',
      deviceId,
      fcmToken,
      platform,
    },
    'RegisterFcmToken'
  )
}

/**
 * 푸시 알림 전송 요청 (테스트용)
 *
 * @param {string} deviceId - 대상 디바이스 UUID
 * @param {string} title - 알림 제목
 * @param {string} body - 알림 내용
 * @param {Object} [data] - 추가 데이터
 * @returns {Promise<Object>} 전송 결과
 */
export async function sendPushNotification(deviceId, title, body, data = {}) {
  return fcmApiRequest(
    {
      action: 'send_push',
      deviceId,
      title,
      body,
      data,
    },
    'SendPush'
  )
}

// ============================================
// 펫 캐릭터 API
// ============================================

/**
 * 펫 이미지를 S3에 업로드
 *
 * @param {string} imageBase64 - Base64 인코딩된 이미지 데이터
 * @returns {Promise<Object>} 업로드 결과
 * @returns {boolean} return.success - 성공 여부
 * @returns {string} return.imageUrl - S3 이미지 URL
 * @returns {string} return.uploadedAt - 업로드 시간
 *
 * @example
 * const result = await uploadPetImage(base64Image)
 * console.log(result.imageUrl)
 */
export async function uploadPetImage(imageBase64) {
  return apiRequest(
    {
      action: 'upload_pet_image',
      image: imageBase64,
    },
    'UploadPetImage'
  )
}

/**
 * 펫 정보를 서버에 저장
 *
 * @param {string} petName - 펫 이름
 * @param {string} imageUrl - S3 이미지 URL
 * @returns {Promise<Object>} 저장 결과
 * @returns {boolean} return.success - 성공 여부
 * @returns {Object} return.pet - 저장된 펫 정보
 *
 * @example
 * const result = await savePet('멍멍이', imageUrl)
 */
export async function savePet(petName, imageUrl) {
  return apiRequest(
    {
      action: 'save_pet',
      petName,
      imageUrl,
    },
    'SavePet'
  )
}

/**
 * 서버에서 펫 정보 조회
 *
 * @returns {Promise<Object>} 펫 정보
 * @returns {boolean} return.success - 성공 여부
 * @returns {Object|null} return.pet - 펫 정보 (없으면 null)
 * @returns {string} return.pet.name - 펫 이름
 * @returns {string} return.pet.imageUrl - 이미지 URL
 * @returns {string} return.pet.updatedAt - 마지막 업데이트 시간
 *
 * @example
 * const { pet } = await getPet()
 * if (pet) {
 *   console.log(pet.name, pet.imageUrl)
 * }
 */
export async function getPet() {
  return apiRequest(
    {
      action: 'get_pet',
    },
    'GetPet'
  )
}

/**
 * 펫 정보 및 이미지 삭제
 *
 * @returns {Promise<Object>} 삭제 결과
 * @returns {boolean} return.success - 성공 여부
 * @returns {boolean} return.deleted - 삭제 여부
 *
 * @example
 * await deletePet()
 */
export async function deletePet() {
  return apiRequest(
    {
      action: 'delete_pet',
    },
    'DeletePet'
  )
}

// ============================================
// 커스텀 튜터 API
// ============================================

/**
 * 커스텀 튜터 정보를 서버에 저장
 *
 * @param {Object} tutorData - 튜터 데이터
 * @returns {Promise<Object>} 저장 결과
 */
export async function saveCustomTutor(tutorData) {
  return apiRequest(
    {
      action: 'save_custom_tutor',
      tutor: tutorData,
    },
    'SaveCustomTutor'
  )
}

/**
 * 서버에서 커스텀 튜터 정보 조회 (presigned URL 포함)
 *
 * @returns {Promise<Object>} 튜터 정보
 * @returns {boolean} return.success - 성공 여부
 * @returns {Object|null} return.tutor - 튜터 정보 (없으면 null)
 */
export async function getCustomTutor() {
  return apiRequest(
    {
      action: 'get_custom_tutor',
    },
    'GetCustomTutor'
  )
}

/**
 * 커스텀 튜터 정보 및 이미지 삭제
 *
 * @returns {Promise<Object>} 삭제 결과
 */
export async function deleteCustomTutor() {
  return apiRequest(
    {
      action: 'delete_custom_tutor',
    },
    'DeleteCustomTutor'
  )
}

// ============================================
// 음성 클로닝 API (ElevenLabs)
// ============================================

/**
 * 음성 클로닝 - 사용자 음성으로 AI 튜터 음성 생성
 *
 * @param {string} audioBase64 - Base64 인코딩된 오디오 데이터 (webm/mp3)
 * @param {string} voiceName - 음성 이름 (튜터 이름)
 * @returns {Promise<Object>} 클로닝 결과
 * @returns {boolean} return.success - 성공 여부
 * @returns {string} return.voiceId - 생성된 ElevenLabs Voice ID
 * @returns {string} return.voiceName - 음성 이름
 *
 * @example
 * const result = await cloneVoice(audioBase64, 'My Tutor')
 * console.log(result.voiceId) // 'abc123...'
 */
export async function cloneVoice(audioBase64, voiceName) {
  return apiRequest(
    {
      action: 'clone_voice',
      audio: audioBase64,
      voiceName,
    },
    'CloneVoice'
  )
}

/**
 * 클로닝된 음성으로 TTS 생성 (ElevenLabs)
 *
 * @param {string} text - 변환할 텍스트
 * @param {string} voiceId - ElevenLabs Voice ID
 * @param {Object} [settings] - 추가 설정
 * @returns {Promise<Object>} TTS 응답
 * @returns {string} return.audio - Base64 인코딩된 오디오
 *
 * @example
 * const response = await textToSpeechWithCustomVoice('Hello!', voiceId)
 * await playAudioBase64(response.audio)
 */
export async function textToSpeechWithCustomVoice(text, voiceId, settings = null) {
  const currentSettings = settings || getTutorSettings()

  return apiRequest(
    {
      action: 'tts_custom_voice',
      text,
      voiceId,
      settings: currentSettings,
    },
    'TTSCustomVoice'
  )
}

// ============================================
// 사용자 메모리 API (세션 간 기억)
// ============================================

/**
 * 사용자 메모리 조회
 * 이전 대화에서 기억한 사용자 정보 가져오기
 *
 * @returns {Promise<Object>} 메모리 정보
 * @returns {boolean} return.success - 성공 여부
 * @returns {Object} return.memory - 저장된 메모리 (이름, 직업, 취미 등)
 *
 * @example
 * const { memory } = await getUserMemory()
 * console.log(memory.name, memory.job)
 */
export async function getUserMemory() {
  return apiRequest(
    {
      action: 'get_user_memory',
    },
    'GetUserMemory'
  )
}

/**
 * 사용자 메모리 저장
 * 대화에서 알게 된 사용자 정보 저장
 *
 * @param {Object} memory - 저장할 메모리 객체
 * @param {string} [memory.name] - 사용자 이름
 * @param {string} [memory.job] - 직업
 * @param {string[]} [memory.hobbies] - 취미 목록
 * @returns {Promise<Object>} 저장 결과
 *
 * @example
 * await saveUserMemory({ name: 'John', job: 'Engineer' })
 */
export async function saveUserMemory(memory) {
  return apiRequest(
    {
      action: 'save_user_memory',
      memory,
    },
    'SaveUserMemory'
  )
}

/**
 * 대화에서 사용자 정보 추출
 * AI가 대화 내용을 분석하여 사용자 정보 자동 추출 및 저장
 *
 * @param {Array} messages - 대화 메시지 배열
 * @returns {Promise<Object>} 추출 결과
 * @returns {boolean} return.success - 성공 여부
 * @returns {Object} return.extracted - 추출된 정보
 *
 * @example
 * const { extracted } = await extractUserInfo(messages)
 * console.log(extracted) // { name: 'John', job: 'Engineer', hobbies: ['coding'] }
 */
export async function extractUserInfo(messages) {
  return apiRequest(
    {
      action: 'extract_user_info',
      messages,
    },
    'ExtractUserInfo'
  )
}

// ============================================
// 맞춤 대화 시나리오 API
// ============================================

/**
 * 맞춤 대화 시나리오 저장
 *
 * @param {Object} scenario - 시나리오 객체
 * @param {string} scenario.title - 시나리오 제목
 * @param {string} scenario.content - 시나리오 내용
 * @param {string} [scenario.category] - 카테고리 (business, travel, etc.)
 * @param {string} [scenarioId] - 기존 시나리오 수정 시 ID
 * @returns {Promise<Object>} 저장 결과
 *
 * @example
 * const result = await saveCustomScenario({
 *   title: '비즈니스 미팅',
 *   content: '해외 파트너사와 미팅...'
 * })
 */
export async function saveCustomScenario(scenario, scenarioId = null) {
  return apiRequest(
    {
      action: 'save_custom_scenario',
      scenario,
      scenarioId,
    },
    'SaveCustomScenario'
  )
}

/**
 * 맞춤 대화 시나리오 목록 조회
 *
 * @returns {Promise<Object>} 시나리오 목록
 * @returns {boolean} return.success - 성공 여부
 * @returns {Array} return.scenarios - 시나리오 배열
 * @returns {number} return.count - 시나리오 수
 *
 * @example
 * const { scenarios } = await getCustomScenarios()
 */
export async function getCustomScenarios() {
  return apiRequest(
    {
      action: 'get_custom_scenarios',
    },
    'GetCustomScenarios'
  )
}

/**
 * 맞춤 대화 시나리오 삭제
 *
 * @param {string} scenarioId - 삭제할 시나리오 ID
 * @returns {Promise<Object>} 삭제 결과
 *
 * @example
 * await deleteCustomScenario('scenario_123')
 */
export async function deleteCustomScenario(scenarioId) {
  return apiRequest(
    {
      action: 'delete_custom_scenario',
      scenarioId,
    },
    'DeleteCustomScenario'
  )
}

// ============================================
// 전화 예약 API
// ============================================

/**
 * 전화 예약
 * @param {string} scheduledAt - ISO 문자열 (예약 시간)
 * @returns {Promise<Object>} { success, scheduleId, scheduledAt }
 * @example
 * await scheduleCall('2024-12-25T14:00:00.000Z')
 */
export async function scheduleCall(scheduledAt) {
  return apiRequest(
    {
      action: 'schedule_call',
      scheduledAt,
    },
    'ScheduleCall'
  )
}

/**
 * 예약된 전화 목록 조회
 * @returns {Promise<Object>} { success, schedules: [] }
 * @example
 * const result = await getScheduledCalls()
 */
export async function getScheduledCalls() {
  return apiRequest(
    {
      action: 'get_scheduled_calls',
    },
    'GetScheduledCalls'
  )
}

/**
 * 전화 예약 취소
 * @param {string} scheduleId - 예약 ID
 * @param {string} scheduledAt - ISO 문자열 (예약 시간)
 * @returns {Promise<Object>} { success, cancelled }
 * @example
 * await cancelScheduledCall('schedule_123', '2024-12-25T14:00:00.000Z')
 */
export async function cancelScheduledCall(scheduleId, scheduledAt) {
  return apiRequest(
    {
      action: 'cancel_scheduled_call',
      scheduleId,
      scheduledAt,
    },
    'CancelScheduledCall'
  )
}

// ============================================
// 학습 상태 API (상태 기반 알림용)
// ============================================

/**
 * 학습 상태 저장 (Zeigarnik Effect 기반 알림용)
 * @param {Object} learningState - 학습 상태 객체
 * @param {Array} learningState.incompleteGrammar - 미완료 문법 교정
 * @param {Array} learningState.incompleteExpressions - 미복습 표현
 * @param {Array} learningState.interruptedConversations - 중단된 대화
 * @returns {Promise<Object>} { success }
 */
export async function saveLearningState(learningState) {
  return apiRequest(
    {
      action: 'save_learning_state',
      learningState,
    },
    'SaveLearningState'
  )
}

/**
 * 학습 상태 조회
 * @returns {Promise<Object>} { success, learningState }
 */
export async function getLearningState() {
  return apiRequest(
    {
      action: 'get_learning_state',
    },
    'GetLearningState'
  )
}
