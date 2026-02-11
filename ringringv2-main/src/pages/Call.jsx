import { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Mic, MicOff, Volume2, VolumeX, Captions, X, Target } from 'lucide-react'
import { sendMessage, textToSpeech, textToSpeechWithCustomVoice, playAudioBase64, speechToText, startSession, endSession, generateSessionSummary, saveMessage, translateText, extractUserInfo, stopAllAudio, resetAudioAbort, analyzeConversation, getAnswerHints } from '../utils/api'
import { isGoogleCalendarConnected, getTodayEvents, initGoogleCalendar } from '../utils/googleCalendar'
import AnswerHintPanel from '../components/AnswerHintPanel'
import { haptic, configureStatusBar } from '../utils/capacitor'
import { learningStateService } from '../services/learningStateService'
import { TranscribeStreamingClient } from '../utils/transcribeStreaming'
import { useUserSettings } from '../context'

// ?먮쭑 ?ㅼ젙 ?듭뀡
const SUBTITLE_OPTIONS = [
  { id: 'all', label: '紐⑤몢 蹂닿린' },
  { id: 'english', label: '?곸뼱留?蹂닿린' },
  { id: 'translation', label: '踰덉뿭留?蹂닿린' },
  { id: 'off', label: '?먮쭑 ?꾧린' },
]

// Subtitle button labels by mode
const SUBTITLE_BUTTON_LABELS = {
  all: '모두 보기',
  english: '영어만',
  translation: '번역만',
  off: '자막 끄기'
}

// AI ?묐떟?먯꽌 ??吏?쒖뼱 ?쒓굅 (?? *in a friendly tone*)
const cleanSubtitleText = (text) => {
  if (!text) return ''
  return text
    .replace(/\*[^*]+\*\s*/g, '')
    .replace(/^\s+/, '')
    .trim()
}

function Call() {
  const navigate = useNavigate()
  const location = useLocation()

  // 而ㅼ뒪? ?쒕굹由ъ삤 (留욎땄 ????낅젰?먯꽌 ?꾨떖)
  const customScenario = location.state?.customScenario || null

  const [callTime, setCallTime] = useState(0)
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isProcessingSTT, setIsProcessingSTT] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [isSpeakerOn, setIsSpeakerOn] = useState(true)
  const [subtitleMode, setSubtitleMode] = useState('all')
  const [showSubtitleModal, setShowSubtitleModal] = useState(false)
  const [messages, setMessages] = useState([])
  const [interimTranscript, setInterimTranscript] = useState('')
  const [currentSubtitle, setCurrentSubtitle] = useState('')
  const [displayedSubtitle, setDisplayedSubtitle] = useState('') // ?쒖떆??  const [subtitleKey, setSubtitleKey] = useState(0) // ?좊땲硫붿씠???몃━嫄곗슜
  const [currentTranslation, setCurrentTranslation] = useState('')
  const [turnCount, setTurnCount] = useState(0)
  const [wordCount, setWordCount] = useState(0)
  const [showLearningGoal, setShowLearningGoal] = useState(true) // ?ㅻ뒛???숈뒿 紐⑺몴 ?쒖떆

  // ?ㅼ쓬 ????뚰듃 ?곹깭
  const [answerHints, setAnswerHints] = useState([])
  const [hintsLoading, setHintsLoading] = useState(false)
  const [showHintPanel, setShowHintPanel] = useState(true)
  const lastAiMessageRef = useRef('')

  // Refs for accurate cumulative tracking (fixes React state batching issue)
  const turnCountRef = useRef(0)
  const wordCountRef = useRef(0)
  const [sttMode, setSttMode] = useState('streaming') // 'streaming' | 'transcribe'
  const [userSpeaking, setUserSpeaking] = useState(false) // ?ъ슜?먭? 留먰븯??以묒씤吏
  const [streamingText, setStreamingText] = useState('') // ?ㅼ떆媛??ㅽ듃由щ컢 ?띿뒪??
  // ?몄뀡 愿由?(DynamoDB ??μ슜)
  const [sessionId] = useState(() => crypto.randomUUID())
  const sessionStartedRef = useRef(false)

  // 援ш? 罹섎┛???쇱젙 (AI 而⑦뀓?ㅽ듃??
  const calendarEventsRef = useRef([])

  const timerRef = useRef(null)
  const audioRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const audioChunksRef = useRef([])
  const silenceTimerRef = useRef(null)
  const streamRef = useRef(null)

  // VAD (Voice Activity Detection) refs
  const audioContextRef = useRef(null)
  const analyserRef = useRef(null)
  const vadIntervalRef = useRef(null)
  const lastSpeechTimeRef = useRef(Date.now())
  const isSpeakingUserRef = useRef(false) // ?ъ슜?먭? ?꾩옱 留먰븯怨??덈뒗吏

  // Streaming STT refs
  const streamingClientRef = useRef(null)
  const streamingStreamRef = useRef(null) // Streaming??蹂꾨룄 MediaStream
  const finalTranscriptRef = useRef('') // 理쒖쥌 ?뺤젙 ?띿뒪??  const silenceAfterSpeechTimerRef = useRef(null) // 留??앸궃 ??移⑤У ??대㉧

  // ?먮쭑 ?ㅽ듃由щ컢 ?④낵??refs
  const subtitleStreamRef = useRef(null)
  const subtitleWordsRef = useRef([])

  // Refs for closure-safe state access
  const isListeningRef = useRef(false)
  const isMutedRef = useRef(false)
  const isProcessingSTTRef = useRef(false)
  const sttModeRef = useRef('transcribe')
  const conversationStartedRef = useRef(false) // Prevent double start in StrictMode
  const audioInitializedRef = useRef(false) // Prevent double audio init in StrictMode
  const isEndingCallRef = useRef(false) // ?듯솕 醫낅즺 以??뚮옒洹?(???ㅻ뵒???ъ깮 諛⑹?)

  // Reset audio abort flag on mount
  useEffect(() => {
    resetAudioAbort()
    isEndingCallRef.current = false
  }, [])

  // Load tutor settings from context
  const { settings, tutorName, tutorInitial, tutorImage, gender } = useUserSettings()

  // Build contextual learning-goal banner text
  const getLearningGoalMessage = () => {
    const { correctionFocus, speechStructureGuide, speechStructureType } = settings

    if (speechStructureGuide) {
      if (speechStructureType === 'bpr') {
        return "Today's goal: practice a clear background-problem-request structure."
      }
      if (speechStructureType === 'star') {
        return "Today's goal: answer with the STAR structure."
      }
    }

    if (correctionFocus) {
      const focusMessages = {
        grammar: "Today's goal: focus on grammatical accuracy.",
        vocabulary: "Today's goal: use a wider range of vocabulary.",
        pronunciation: "Today's goal: focus on pronunciation and accent clarity.",
        fluency: "Today's goal: speak more fluently with fewer pauses."
      }
      return focusMessages[correctionFocus] || null
    }

    return null
  }

  const learningGoalMessage = getLearningGoalMessage()

  // ?ㅼ쓬 ????뚰듃 ?앹꽦 ?⑥닔
  const generateAnswerHints = async (aiMessage) => {
    // ?뚰듃 湲곕뒫??鍮꾪솢?깊솕?섏뼱 ?덉쑝硫??ㅽ궢 (easy ?쒖씠?꾨뒗 ?먮룞 ?쒖꽦??
    const hintsEnabled = settings.answerHintsEnabled || settings.difficulty === 'easy'
    if (!hintsEnabled) return

    // 媛숈? 硫붿떆吏?????以묐났 ?앹꽦 諛⑹?
    if (lastAiMessageRef.current === aiMessage) return
    lastAiMessageRef.current = aiMessage

    setHintsLoading(true)
    try {
      const result = await getAnswerHints(messages, aiMessage, settings)
      if (result.hints && result.hints.length > 0) {
        setAnswerHints(result.hints)
      }
    } catch (err) {
      console.error('[Call] Hint generation error:', err)
      setAnswerHints([])
    } finally {
      setHintsLoading(false)
    }
  }

  // AI ?묐떟 ?꾨즺 ???뚰듃 ?앹꽦
  useEffect(() => {
    if (!isSpeaking && lastAiMessageRef.current) {
      // ?뚰듃 湲곕뒫 ?쒖꽦???щ? ?뺤씤
      const hintsEnabled = settings.answerHintsEnabled || settings.difficulty === 'easy'
      if (hintsEnabled) {
        generateAnswerHints(lastAiMessageRef.current)
      }
    }
  }, [isSpeaking])

  // VAD ?ㅼ젙
  const VAD_THRESHOLD = 15 // ?뚯꽦 媛먯? ?꾧퀎媛?(0-255, ??쓣?섎줉 誘쇨컧)
  const SILENCE_DURATION = 3000 // 移⑤У?쇰줈 ?먮떒?섎뒗 ?쒓컙 (ms) - 3珥?(?곸뼱 ?숈뒿?먭? ?앷컖???쒓컙 異⑸텇???뺣낫)
  const MIN_SPEECH_DURATION = 500 // 理쒖냼 諛쒗솕 ?쒓컙 (ms) - ?덈Т 吏㏃? ?뚯쓬 臾댁떆
  const MAX_RECORDING_TIME = 60000 // 理쒕? ?뱀쓬 ?쒓컙 60珥?(?덉쟾?μ튂)
  const maxRecordingTimerRef = useRef(null)

  // Sync refs with state (for closure-safe access)
  useEffect(() => { isListeningRef.current = isListening }, [isListening])
  useEffect(() => { isMutedRef.current = isMuted }, [isMuted])
  useEffect(() => { isProcessingSTTRef.current = isProcessingSTT }, [isProcessingSTT])
  useEffect(() => { sttModeRef.current = sttMode }, [sttMode])

  // ??대㉧
  useEffect(() => {
    timerRef.current = setInterval(() => {
      setCallTime(prev => prev + 1)
    }, 1000)
    return () => clearInterval(timerRef.current)
  }, [])

  // ?섏씠吏 ?댄깉 ??紐⑤뱺 ?ㅻ뵒??媛뺤젣 以묒?
  useEffect(() => {
    return () => {
      // ?꾩뿭 ?ㅻ뵒??紐⑤몢 以묒? (媛??癒쇱? ?몄텧)
      stopAllAudio()
      console.log('[Audio] stopAllAudio called on unmount')

      // ElevenLabs/Polly ?ㅻ뵒??以묒? (濡쒖뺄 ref???뺣━)
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.currentTime = 0
        audioRef.current = null
        console.log('[Audio] Local audio ref stopped on unmount')
      }
      // Web Speech API 以묒?
      if ('speechSynthesis' in window) {
        speechSynthesis.cancel()
        console.log('[TTS] Speech synthesis cancelled on unmount')
      }
      // ?먮쭑 ?ㅽ듃由щ컢 以묒?
      if (subtitleStreamRef.current) {
        clearInterval(subtitleStreamRef.current)
        subtitleStreamRef.current = null
      }
    }
  }, [])

  // 留덉씠??諛??뚯꽦 ?몄떇 珥덇린??(StrictMode?먯꽌 以묐났 珥덇린??諛⑹?)
  useEffect(() => {
    if (audioInitializedRef.current) return
    audioInitializedRef.current = true
    initializeAudio()
    return () => {
      cleanupAudio()
    }
  }, [])

  const initializeAudio = async () => {
    // 留덉씠???ㅽ듃由?珥덇린??+ VAD ?ㅼ젙
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 16000,
        }
      })
      streamRef.current = stream
      console.log('[STT] Microphone stream initialized')

      // VAD??AudioContext 諛?Analyser ?ㅼ젙
      const audioContext = new (window.AudioContext || window.webkitAudioContext)()
      audioContextRef.current = audioContext

      const analyser = audioContext.createAnalyser()
      analyser.fftSize = 512
      analyser.smoothingTimeConstant = 0.5
      analyserRef.current = analyser

      const source = audioContext.createMediaStreamSource(stream)
      source.connect(analyser)

      console.log('[VAD] Audio analyser initialized')
    } catch (err) {
      console.error('[STT] Microphone access error:', err)
      setSttMode('transcribe') // 留덉씠???묎렐 ?ㅽ뙣 ??batch Transcribe濡??대갚
    }
  }

  const cleanupAudio = () => {
    // ?꾩뿭 ?ㅻ뵒??紐⑤몢 以묒? (媛??癒쇱?)
    stopAllAudio()

    // ElevenLabs/Polly ?ㅻ뵒??以묒? (濡쒖뺄 ref ?뺣━)
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
      audioRef.current = null
      console.log('[Audio] Audio element stopped in cleanup')
    }

    // TTS ?뚯꽦 以묒? (Web Speech API)
    if ('speechSynthesis' in window) {
      speechSynthesis.cancel()
    }

    // Streaming STT ?뺣━
    if (streamingClientRef.current) {
      streamingClientRef.current.stop()
      streamingClientRef.current = null
    }
    if (streamingStreamRef.current) {
      streamingStreamRef.current.getTracks().forEach(track => track.stop())
      streamingStreamRef.current = null
    }
    if (silenceAfterSpeechTimerRef.current) {
      clearTimeout(silenceAfterSpeechTimerRef.current)
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
    }
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
    }
    if (maxRecordingTimerRef.current) {
      clearTimeout(maxRecordingTimerRef.current)
    }
    // VAD ?뺣━
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current)
    }
    if (audioContextRef.current) {
      audioContextRef.current.close()
    }
  }

  // VAD 紐⑤땲?곕쭅 ?쒖옉
  const startVADMonitoring = () => {
    if (!analyserRef.current) {
      console.log('[VAD] Analyser not available')
      return
    }

    // 湲곗〈 VAD ?명꽣踰??뺣━
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current)
    }

    lastSpeechTimeRef.current = Date.now()
    isSpeakingUserRef.current = false
    let speechStartTime = null

    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount)

    vadIntervalRef.current = setInterval(() => {
      if (!isListeningRef.current || isProcessingSTTRef.current) {
        return
      }

      analyserRef.current.getByteFrequencyData(dataArray)

      // ?됯퇏 蹂쇰ⅷ 怨꾩궛
      let sum = 0
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i]
      }
      const average = sum / dataArray.length

      const now = Date.now()

      // ?뚯꽦 媛먯???(?꾧퀎媛?珥덇낵)
      if (average > VAD_THRESHOLD) {
        if (!isSpeakingUserRef.current) {
          console.log('[VAD] Speech started, level:', average.toFixed(1))
          speechStartTime = now
          setUserSpeaking(true) // UI ?낅뜲?댄듃
        }
        isSpeakingUserRef.current = true
        lastSpeechTimeRef.current = now
      } else {
        // ?뚯꽦 媛먯? ?덈맖
        const silenceTime = now - lastSpeechTimeRef.current

        // 異⑸텇??留먰븳 ??移⑤У??吏?띾릺硫??뱀쓬 以묒?
        if (isSpeakingUserRef.current && silenceTime > SILENCE_DURATION) {
          const speechDuration = speechStartTime ? (lastSpeechTimeRef.current - speechStartTime) : 0

          // 理쒖냼 諛쒗솕 ?쒓컙???섏뿀???뚮쭔 泥섎━
          if (speechDuration >= MIN_SPEECH_DURATION) {
            console.log('[VAD] Silence detected after', speechDuration, 'ms of speech. Stopping...')
            isSpeakingUserRef.current = false
            setUserSpeaking(false) // UI ?낅뜲?댄듃
            stopRecordingAndProcess()
          } else {
            // ?덈Т 吏㏃? ?뚯쓬? 臾댁떆?섍퀬 怨꾩냽 ?ｊ린
            console.log('[VAD] Short noise ignored, duration:', speechDuration, 'ms')
            isSpeakingUserRef.current = false
            setUserSpeaking(false) // UI ?낅뜲?댄듃
            lastSpeechTimeRef.current = now
          }
        }
      }
    }, 100) // 100ms留덈떎 泥댄겕

    console.log('[VAD] Monitoring started')
  }

  // VAD 紐⑤땲?곕쭅 以묒?
  const stopVADMonitoring = () => {
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current)
      vadIntervalRef.current = null
    }
    isSpeakingUserRef.current = false
    setUserSpeaking(false) // UI ?낅뜲?댄듃
    console.log('[VAD] Monitoring stopped')
  }

  // ============================================
  // Streaming STT ?⑥닔??  // ============================================

  // Streaming STT ?쒖옉
  const startStreamingSTT = async () => {
    if (streamingClientRef.current) {
      console.log('[Streaming] Already running, stopping first...')
      await stopStreamingSTT()
    }

    try {
      console.log('[Streaming] Starting...')
      finalTranscriptRef.current = ''
      setStreamingText('')
      setInterimTranscript('')

      // 留덉씠???ㅽ듃由??앹꽦
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      })
      streamingStreamRef.current = stream

      // Transcribe Streaming ?대씪?댁뼵???앹꽦
      const client = new TranscribeStreamingClient({
        language: 'en-US',
        sampleRate: 16000,
        onPartialTranscript: (text) => {
          // ?ㅼ떆媛?遺遺?寃곌낵 (UI ?낅뜲?댄듃)
          setStreamingText(text)
          setInterimTranscript(text)
          setUserSpeaking(true)

          // ?뚯꽦??媛먯??섎㈃ ??대㉧ 由ъ뀑
          lastSpeechTimeRef.current = Date.now()
          isSpeakingUserRef.current = true

          // 移⑤У ??대㉧ 由ъ뀑
          if (silenceAfterSpeechTimerRef.current) {
            clearTimeout(silenceAfterSpeechTimerRef.current)
          }
        },
        onTranscript: (text) => {
          // 理쒖쥌 ?뺤젙 寃곌낵 - ?댁쟾 ?띿뒪?몄뿉 異붽? (援먯껜 X)
          console.log('[Streaming] Final transcript:', text)
          if (text && text.trim()) {
            // ?댁쟾 ?띿뒪?멸? ?덉쑝硫?怨듬갚?쇰줈 ?곌껐
            if (finalTranscriptRef.current) {
              finalTranscriptRef.current += ' ' + text.trim()
            } else {
              finalTranscriptRef.current = text.trim()
            }
            console.log('[Streaming] Accumulated transcript:', finalTranscriptRef.current)

            // 理쒖쥌 寃곌낵媛 ?ㅻ㈃ ?좎떆 ??泥섎━ (異붽? 諛쒗솕 ?湲?
            if (silenceAfterSpeechTimerRef.current) {
              clearTimeout(silenceAfterSpeechTimerRef.current)
            }
            silenceAfterSpeechTimerRef.current = setTimeout(() => {
              if (finalTranscriptRef.current) {
                const finalText = finalTranscriptRef.current
                finalTranscriptRef.current = ''
                processStreamingResult(finalText)
              }
            }, 1500) // 1.5珥??湲???泥섎━ (??湲?諛쒗솕 ?湲?
          }
        },
        onError: (error) => {
          console.error('[Streaming] Error:', error)
          // ?ㅽ듃由щ컢 ?ㅽ뙣 ??batch 紐⑤뱶濡??대갚
          setSttMode('transcribe')
          stopStreamingSTT()
          startListening()
        },
        onClose: () => {
          console.log('[Streaming] Connection closed')
        },
        onOpen: () => {
          console.log('[Streaming] Connection opened')
          setIsListening(true)
        },
      })

      streamingClientRef.current = client
      await client.start(stream)

    } catch (error) {
      console.error('[Streaming] Start error:', error)
      // ?대갚: batch Transcribe 紐⑤뱶濡??꾪솚
      setSttMode('transcribe')
      startListening()
    }
  }

  // Streaming STT 以묒?
  const stopStreamingSTT = async () => {
    console.log('[Streaming] Stopping...')

    if (silenceAfterSpeechTimerRef.current) {
      clearTimeout(silenceAfterSpeechTimerRef.current)
      silenceAfterSpeechTimerRef.current = null
    }

    if (streamingClientRef.current) {
      streamingClientRef.current.stop()
      streamingClientRef.current = null
    }

    if (streamingStreamRef.current) {
      streamingStreamRef.current.getTracks().forEach(track => track.stop())
      streamingStreamRef.current = null
    }

    setIsListening(false)
    setUserSpeaking(false)
    setStreamingText('')
  }

  // Streaming 寃곌낵 泥섎━
  const processStreamingResult = async (text) => {
    if (!text || !text.trim()) {
      // ?띿뒪?멸? ?놁쑝硫??ㅼ떆 ?ｊ린
      startStreamingSTT()
      return
    }

    console.log('[Streaming] Processing result:', text)

    // ?ㅽ듃由щ컢 以묒?
    await stopStreamingSTT()

    // UI ?낅뜲?댄듃
    setInterimTranscript('')
    setStreamingText('')

    // ?ъ슜??諛쒗솕 泥섎━
    await handleUserSpeech(text)
  }

  // AWS Transcribe Batch濡?泥섎━
  const processWithTranscribe = async (audioBlob) => {
    setIsProcessingSTT(true)

    try {
      console.log('[STT] Sending audio to AWS Transcribe, size:', audioBlob.size)
      const result = await speechToText(audioBlob, 'en-US')

      // 泥섎━ ?꾨즺 - handleUserSpeech ?몄텧 ?꾩뿉 ?뚮옒洹??댁젣
      setIsProcessingSTT(false)
      setInterimTranscript('')

      if (result.transcript && result.transcript.trim()) {
        console.log('[STT] Transcribe result:', result.transcript)
        await handleUserSpeech(result.transcript.trim())
      } else {
        console.log('[STT] No transcript returned, restarting...')
        startListening()
      }
    } catch (err) {
      console.error('[STT] Transcribe error:', err)
      setIsProcessingSTT(false)
      setInterimTranscript('')
      // Transcribe ?ㅽ뙣 ??streaming 紐⑤뱶濡??ъ떆??      setSttMode('streaming')
      startListening()
    }
  }

  // ?뱀쓬 以묒? 諛?泥섎━
  const stopRecordingAndProcess = () => {
    console.log('[STT] stopRecordingAndProcess called')

    // VAD 紐⑤땲?곕쭅 以묒?
    stopVADMonitoring()

    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
    }
    if (maxRecordingTimerRef.current) {
      clearTimeout(maxRecordingTimerRef.current)
    }

    // MediaRecorder 以묒? ??onstop?먯꽌 泥섎━
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      console.log('[STT] Stopping MediaRecorder, chunks:', audioChunksRef.current.length)
      mediaRecorderRef.current.stop()
    } else {
      console.log('[STT] MediaRecorder not recording, state:', mediaRecorderRef.current?.state)
    }

    setIsListening(false)
  }

  // 踰덉뿭 媛?몄삤湲?(鍮꾨룞湲?
  const fetchTranslation = async (text) => {
    try {
      const result = await translateText(text)
      if (result.translation) {
        setCurrentTranslation(result.translation)
        console.log('[Translation] Fetched:', result.translation)
      }
    } catch (err) {
      console.error('[Translation] Error:', err)
      setCurrentTranslation('')
    }
  }

  // 泥??몄궗 ?쒖옉 (StrictMode?먯꽌 以묐났 ?ㅽ뻾 諛⑹?)
  useEffect(() => {
    if (conversationStartedRef.current) return
    conversationStartedRef.current = true
    startConversation()
  }, [])

  const startConversation = async () => {
    setIsLoading(true)
    try {
      // 0. 援ш? 罹섎┛???쇱젙 濡쒕뱶 (AI 而⑦뀓?ㅽ듃??
      try {
        await initGoogleCalendar()
        if (isGoogleCalendarConnected()) {
          const events = await getTodayEvents()
          calendarEventsRef.current = events
          console.log('[Calendar] Loaded', events.length, 'events for AI context')
        }
      } catch (calErr) {
        console.warn('[Calendar] Failed to load events:', calErr)
      }

      // 1. DynamoDB???몄뀡 ?쒖옉 湲곕줉
      if (!sessionStartedRef.current) {
        sessionStartedRef.current = true
        try {
          await startSession(sessionId, settings, tutorName)
          console.log('[DB] Session started:', sessionId)
        } catch (dbErr) {
          console.error('[DB] Failed to start session:', dbErr)
        }
      }

      // 2. AI ?묐떟 諛쏄린 (而ㅼ뒪? ?쒕굹由ъ삤 + 罹섎┛???쇱젙 ?ы븿)
      const callSettings = {
        ...settings,
        ...(customScenario && { customScenario }),
        ...(calendarEventsRef.current.length > 0 && { calendarEvents: calendarEventsRef.current })
      }
      const response = await sendMessage([], callSettings)

      const aiMessage = {
        role: 'assistant',
        content: response.message,
        speaker: 'ai'
      }
      setMessages([aiMessage])
      setCurrentSubtitle(response.message)

      // 3. 踰덉뿭 媛?몄삤湲?(鍮꾨룞湲? TTS 釉붾줈?뱁븯吏 ?딆쓬)
      fetchTranslation(response.message)

      // 4. Save first AI message to DynamoDB
      try {
        await saveMessage(sessionId, {
          role: 'assistant',
          content: response.message,
          turnNumber: 0
        })
        console.log('[DB] First AI message saved')
      } catch (dbErr) {
        console.error('[DB] Failed to save message:', dbErr)
      }

      // Hide learning-goal banner after initial response
      setTimeout(() => setShowLearningGoal(false), 3000)

      // Keep latest AI message for answer-hint generation
      lastAiMessageRef.current = response.message

      // API ?묐떟 ???듯솕 醫낅즺 泥댄겕
      if (isEndingCallRef.current) {
        console.log('[StartConversation] Call ended during API - skipping TTS')
        return
      }

      await speakText(response.message)
    } catch (err) {
      console.error('Start conversation error:', err)

      // ?먮윭 諛쒖깮 ?쒖뿉???듯솕 醫낅즺 泥댄겕
      if (isEndingCallRef.current) {
        return
      }

      const mockMessage = "Hello! This is " + tutorName + ". How are you doing today?"
      setMessages([{ speaker: 'ai', content: mockMessage }])
      setCurrentSubtitle(mockMessage)
      setTimeout(() => setShowLearningGoal(false), 3000)
      lastAiMessageRef.current = mockMessage
      await speakText(mockMessage)
    } finally {
      setIsLoading(false)
    }
  }

  // ?먮쭑 ?ㅽ듃由щ컢 ?④낵 (?⑥뼱 ?⑥쐞濡??먯뿰?ㅻ읇寃??섑???
  const showSubtitleWithFade = (text) => {
    const cleanedText = cleanSubtitleText(text)
    if (!cleanedText) return

    // ?댁쟾 ?ㅽ듃由щ컢 以묒?
    if (subtitleStreamRef.current) {
      clearInterval(subtitleStreamRef.current)
      subtitleStreamRef.current = null
    }

    // ?⑥뼱 ?⑥쐞濡?遺꾨━
    const words = cleanedText.split(' ')
    subtitleWordsRef.current = words
    let currentIndex = 0

    // 珥덇린 ?곹깭
    setDisplayedSubtitle('')
    setSubtitleKey(prev => prev + 1)

    // ?⑥뼱蹂??ㅽ듃由щ컢 (50ms 媛꾧꺽 = 珥덈떦 20?⑥뼱)
    subtitleStreamRef.current = setInterval(() => {
      currentIndex++
      if (currentIndex <= words.length) {
        setDisplayedSubtitle(words.slice(0, currentIndex).join(' '))
      } else {
        clearInterval(subtitleStreamRef.current)
        subtitleStreamRef.current = null
      }
    }, 60) // 60ms per word for natural reading speed
  }

  const speakText = async (text) => {
    // ?듯솕 醫낅즺 以묒씠硫??ъ깮?섏? ?딆쓬
    if (isEndingCallRef.current) {
      console.log('[TTS] Blocked - call is ending')
      return
    }

    // ?대? ?ъ깮 以묒씤 ?ㅻ뵒?ㅺ? ?덉쑝硫?癒쇱? ?뺤?
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
      audioRef.current = null
    }
    if ('speechSynthesis' in window) {
      speechSynthesis.cancel()
    }

    setIsSpeaking(true)
    setCurrentSubtitle(text)
    showSubtitleWithFade(text) // ?섏씠?쒖씤 ?④낵

    if (!isSpeakerOn) {
      setTimeout(() => {
        setIsSpeaking(false)
        startListening()
      }, 1000)
      return
    }

    try {
      let ttsResponse

      // 而ㅼ뒪? ?뚯꽦(voiceId)???덉쑝硫?ElevenLabs 而ㅼ뒪? TTS ?ъ슜
      if (settings.voiceId) {
        console.log('[TTS] Using custom voice:', settings.voiceId)
        ttsResponse = await textToSpeechWithCustomVoice(text, settings.voiceId, settings)
      } else {
        ttsResponse = await textToSpeech(text, settings)
      }

      // ?ㅻ뵒???ъ깮 ???쒕쾲 ??泥댄겕 (TTS ?붿껌 以??듯솕 醫낅즺 媛??
      if (isEndingCallRef.current) {
        console.log('[TTS] Audio blocked - call ended during TTS request')
        setIsSpeaking(false)
        return
      }

      if (ttsResponse.audio) {
        await playAudioBase64(ttsResponse.audio, audioRef)
      }

      // ?ъ깮 ?꾨즺 ?꾩뿉??泥댄겕
      if (isEndingCallRef.current) {
        setIsSpeaking(false)
        return
      }

      setIsSpeaking(false)
      startListening()
    } catch (err) {
      console.error('TTS error:', err)

      // ?먮윭 諛쒖깮 ?쒖뿉???듯솕 醫낅즺 泥댄겕
      if (isEndingCallRef.current) {
        setIsSpeaking(false)
        return
      }

      if ('speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.lang = 'en-US'
        utterance.rate = settings.speed === 'slow' ? 0.8 : settings.speed === 'fast' ? 1.2 : 1.0

        utterance.onend = () => {
          setIsSpeaking(false)
          if (!isEndingCallRef.current) {
            startListening()
          }
        }

        speechSynthesis.speak(utterance)
      } else {
        setIsSpeaking(false)
        startListening()
      }
    }
  }

  const startListening = () => {
    // ?듯솕 醫낅즺 以묒씠硫??쒖옉?섏? ?딆쓬
    if (isEndingCallRef.current) {
      console.log('[STT] startListening blocked - call is ending')
      return
    }
    if (isMutedRef.current || isProcessingSTTRef.current) {
      console.log('[STT] startListening blocked - muted:', isMutedRef.current, 'processing:', isProcessingSTTRef.current)
      return
    }

    console.log('[STT] startListening - mode:', sttModeRef.current)

    // Streaming 紐⑤뱶??寃쎌슦 蹂꾨룄 泥섎━
    if (sttModeRef.current === 'streaming') {
      startStreamingSTT()
      return
    }

    setIsListening(true)
    audioChunksRef.current = []

    // MediaRecorder ?덈줈 ?앹꽦 (?쒕쾲 stop??MediaRecorder???ъ궗??遺덇?)
    if (streamRef.current && sttModeRef.current === 'transcribe') {
      try {
        const mediaRecorder = new MediaRecorder(streamRef.current, {
          mimeType: 'audio/webm;codecs=opus'
        })
        mediaRecorderRef.current = mediaRecorder

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data)
          }
        }

        mediaRecorder.onstop = async () => {
          console.log('[STT] MediaRecorder stopped, chunks:', audioChunksRef.current.length)
          if (audioChunksRef.current.length > 0) {
            const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
            console.log('[STT] Audio blob size:', audioBlob.size, 'bytes')
            audioChunksRef.current = []

            if (sttModeRef.current === 'transcribe' && audioBlob.size > 1000) {
              console.log('[STT] Sending to Transcribe...')
              await processWithTranscribe(audioBlob)
            } else {
              console.log('[STT] Skipped - mode:', sttModeRef.current, 'size:', audioBlob.size)
              startListening()
            }
          } else {
            console.log('[STT] No audio chunks, restarting')
            startListening()
          }
        }

        mediaRecorder.start(500)
        console.log('[STT] MediaRecorder started (new instance)')
      } catch (err) {
        console.error('[STT] MediaRecorder create error:', err)
      }
    }

    // VAD 紐⑤땲?곕쭅 ?쒖옉 (?ㅼ떆媛??뚯꽦 媛먯?)
    startVADMonitoring()

    // 理쒕? ?뱀쓬 ?쒓컙 ?덉쟾?μ튂 (60珥?
    if (maxRecordingTimerRef.current) {
      clearTimeout(maxRecordingTimerRef.current)
    }
    maxRecordingTimerRef.current = setTimeout(() => {
      console.log('[STT] Max recording time (60s) reached, processing...')
      if (isListeningRef.current && !isProcessingSTTRef.current) {
        stopRecordingAndProcess()
      }
    }, MAX_RECORDING_TIME)
  }

  const stopListening = () => {
    // Streaming 紐⑤뱶??寃쎌슦
    if (sttModeRef.current === 'streaming') {
      stopStreamingSTT()
      return
    }

    // VAD 紐⑤땲?곕쭅 以묒?
    stopVADMonitoring()

    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
    }
    if (maxRecordingTimerRef.current) {
      clearTimeout(maxRecordingTimerRef.current)
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop()
      } catch (e) {}
    }

    setIsListening(false)
  }

  const toggleMute = () => {
    haptic.medium()
    if (isMuted) {
      setIsMuted(false)
      startListening()
    } else {
      setIsMuted(true)
      stopListening()
    }
  }

  const toggleSpeaker = () => {
    haptic.light()
    setIsSpeakerOn(!isSpeakerOn)
    if (isSpeakerOn) {
      if (audioRef.current) {
        audioRef.current.pause()
      }
      if ('speechSynthesis' in window) {
        speechSynthesis.cancel()
      }
    }
  }

  const handleUserSpeech = async (text) => {
    if (!text.trim()) return
    // ?듯솕 醫낅즺 以묒씠硫?泥섎━?섏? ?딆쓬
    if (isEndingCallRef.current) return

    // Use refs for accurate cumulative tracking (fixes React state batching issue)
    turnCountRef.current += 1
    const wordsInText = text.split(' ').filter(w => w.length > 0).length
    wordCountRef.current += wordsInText

    const newTurnCount = turnCountRef.current
    const newWordCount = wordCountRef.current

    console.log('[WordCount] Added', wordsInText, 'words, total:', newWordCount, 'turn:', newTurnCount)

    const userMessage = {
      role: 'user',
      content: text,
      speaker: 'user',
      turnNumber: newTurnCount,
      totalWords: newWordCount
    }

    const updatedMessages = [...messages, userMessage]
    setMessages(updatedMessages)
    setTurnCount(newTurnCount)
    setWordCount(newWordCount)
    setCurrentSubtitle(text)

    // Save user message to DynamoDB
    try {
      await saveMessage(sessionId, {
        role: 'user',
        content: text,
        turnNumber: newTurnCount
      })
      console.log('[DB] User message saved, turn:', newTurnCount)
    } catch (dbErr) {
      console.error('[DB] Failed to save user message:', dbErr)
    }

    stopListening()
    setIsLoading(true)

    try {
      const apiMessages = updatedMessages.map(m => ({
        role: m.role || (m.speaker === 'ai' ? 'assistant' : 'user'),
        content: m.content
      }))

      // 而ㅼ뒪? ?쒕굹由ъ삤 + 罹섎┛???쇱젙 ?ы븿
      const callSettings = {
        ...settings,
        ...(customScenario && { customScenario }),
        ...(calendarEventsRef.current.length > 0 && { calendarEvents: calendarEventsRef.current })
      }
      const response = await sendMessage(apiMessages, callSettings)

      const aiMessage = {
        role: 'assistant',
        content: response.message,
        speaker: 'ai'
      }

      setMessages(prev => [...prev, aiMessage])

      // 踰덉뿭 媛?몄삤湲?(鍮꾨룞湲? TTS 釉붾줈?뱁븯吏 ?딆쓬)
      fetchTranslation(response.message)

      // Save AI response to DynamoDB
      try {
        await saveMessage(sessionId, {
          role: 'assistant',
          content: response.message,
          turnNumber: newTurnCount
        })
        console.log('[DB] AI response saved, turn:', newTurnCount)
      } catch (dbErr) {
        console.error('[DB] Failed to save AI message:', dbErr)
      }

      // Keep latest AI message for answer-hint generation
      lastAiMessageRef.current = response.message

      // API ?묐떟 ???듯솕 醫낅즺 泥댄겕
      if (isEndingCallRef.current) {
        console.log('[Chat] Call ended during API request - skipping TTS')
        return
      }

      await speakText(response.message)
    } catch (err) {
      console.error('Chat error:', err)
      // ?먮윭 諛쒖깮 ?쒖뿉???듯솕 醫낅즺 泥댄겕
      if (!isEndingCallRef.current) {
        setTimeout(() => startListening(), 1000)
      }
    } finally {
      setIsLoading(false)
    }
  }

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  const handleEndCall = async () => {
    // 以묐났 ?몄텧 諛⑹?
    if (isEndingCallRef.current) return
    isEndingCallRef.current = true

    haptic.heavy() // ?듯솕 醫낅즺??媛뺥븳 ?낇떛
    clearInterval(timerRef.current)

    // 1. 紐⑤뱺 ?곹깭 ?뚮옒洹?癒쇱? 珥덇린??(???ㅻ뵒???ъ깮 諛⑹?)
    setIsSpeaking(false)
    setIsListening(false)
    setIsLoading(false)

    // 2. ?꾩뿭 ?ㅻ뵒??以묒? (api.js)
    stopAllAudio()

    // 3. 濡쒖뺄 ?ㅻ뵒??ref 以묒?
    if (audioRef.current) {
      try {
        audioRef.current.pause()
        audioRef.current.currentTime = 0
        audioRef.current.src = ''
        audioRef.current = null
      } catch (e) {
        console.warn('[EndCall] Audio ref cleanup error:', e)
      }
    }

    // 4. Web Speech API 以묒?
    if ('speechSynthesis' in window) {
      speechSynthesis.cancel()
    }

    // 5. ?먮쭑 ?ㅽ듃由щ컢 以묒?
    if (subtitleStreamRef.current) {
      clearInterval(subtitleStreamRef.current)
      subtitleStreamRef.current = null
    }

    // 6. 紐⑤뱺 audio ?쒓렇 媛뺤젣 以묒? (?덉쟾?μ튂)
    document.querySelectorAll('audio').forEach(audio => {
      try {
        audio.pause()
        audio.currentTime = 0
        audio.src = ''
      } catch (e) {}
    })

    // 7. cleanupAudio ?몄텧 (STT, VAD ???뺣━)
    cleanupAudio()

    // Use ref values for accurate counts (state may be stale due to batching)
    const finalTurnCount = turnCountRef.current
    const finalWordCount = wordCountRef.current
    console.log('[EndCall] Final counts - turns:', finalTurnCount, 'words:', finalWordCount)

    // DynamoDB 세션 종료 기록 + 요약은 비동기 분리
    try {
      const endResult = await endSession(
        sessionId,
        callTime,
        finalTurnCount,
        finalWordCount,
        messages,
        { deferSummary: true }
      )
      console.log('[DB] Session ended:', sessionId, 'summaryGenerated:', endResult.summaryGenerated, 'summaryDeferred:', endResult.summaryDeferred)

      if (endResult.summaryDeferred) {
        generateSessionSummary(sessionId, messages, callTime, finalTurnCount)
          .then(summaryResult => {
            console.log('[DB] Async summary generation done:', sessionId, summaryResult.summaryGenerated)
          })
          .catch(summaryErr => {
            console.error('[DB] Async summary generation failed:', summaryErr)
          })
      }
    } catch (dbErr) {
      console.error('[DB] Failed to end session:', dbErr)
    }

    // ??붿뿉???ъ슜???뺣낫 異붿텧 (鍮꾨룞湲?- 諛깃렇?쇱슫??泥섎━)
    if (messages.length >= 4) {
      extractUserInfo(messages)
        .then(res => {
          if (res.extracted && Object.keys(res.extracted).length > 0) {
            console.log('[Memory] Extracted user info:', Object.keys(res.extracted))
          }
        })
        .catch(err => console.error('[Memory] Extract error:', err))
    }

    // ?숈뒿 ?곹깭 ???(Zeigarnik Effect - ?곹깭 湲곕컲 ?뚮┝??
    try {
      // 吏㏃? ??붾뒗 以묐떒????붾줈 ???(3??誘몃쭔 ?먮뒗 1遺?誘몃쭔)
      if (finalTurnCount < 3 || callTime < 60) {
        const lastAiMessage = messages.filter(m => m.role === 'assistant').pop()
        learningStateService.saveInterruptedConversation({
          sessionId,
          topic: customScenario?.title || settings.topic || 'daily',
          lastMessage: lastAiMessage?.content?.substring(0, 100) || '',
          scenario: customScenario,
          turnCount: finalTurnCount
        })
        console.log('[LearningState] Interrupted conversation saved')
      }

      // AI 遺꾩꽍 寃곌낵?먯꽌 臾몃쾿 援먯젙/?쒗쁽 異붿텧 (鍮꾨룞湲?
      if (messages.length >= 4) {
        analyzeConversation(messages)
          .then(result => {
            // API ?묐떟: { analysis: {...}, success: true }
            const analysisData = result?.analysis
            if (analysisData) {
              // Save grammar corrections
              if (analysisData.grammar_corrections?.length > 0) {
                learningStateService.addGrammarCorrections(analysisData.grammar_corrections, sessionId)
                console.log('[LearningState] Grammar corrections saved:', analysisData.grammar_corrections.length)
              }
              // ?덈줈???쒗쁽 ???(suggested_words + advanced_words)
              const expressions = [
                ...(analysisData.vocabulary?.suggested_words || []),
                ...(analysisData.vocabulary?.advanced_words || [])
              ]
              if (expressions.length > 0) {
                learningStateService.addExpressions(
                  expressions.map(word => ({ phrase: word, sessionId })),
                  sessionId
                )
                console.log('[LearningState] Expressions saved:', expressions.length)
              }
            }
          })
          .catch(err => console.error('[LearningState] Analysis error:', err))
      }
    } catch (stateErr) {
      console.error('[LearningState] Save error:', stateErr)
    }

    const result = {
      duration: callTime,
      messages: messages,
      date: new Date().toISOString(),
      turnCount: finalTurnCount,
      wordCount: finalWordCount,
      tutorName,
      sessionId // ?몄뀡 ID 異붽?
    }
    localStorage.setItem('lastCallResult', JSON.stringify(result))

    const history = JSON.parse(localStorage.getItem('callHistory') || '[]')
    const now = new Date()
    history.unshift({
      id: Date.now(),
      sessionId, // ?몄뀡 ID 異붽?
      timestamp: now.toISOString(),
      date: now.toLocaleDateString('ko-KR'),
      fullDate: now.toLocaleString('ko-KR'),
      duration: formatTime(callTime),
      durationSeconds: callTime,
      words: finalWordCount,
      turnCount: finalTurnCount,
      tutorName
    })
    localStorage.setItem('callHistory', JSON.stringify(history.slice(0, 50)))

    navigate('/result')
  }

  const getSubtitleContent = () => {
    if (subtitleMode === 'off') return null
    if (subtitleMode === 'english') return displayedSubtitle || ''
    if (subtitleMode === 'translation') return currentTranslation || '(踰덉뿭 以鍮?以?..)'
    return displayedSubtitle || ''
  }

  const subtitleContent = getSubtitleContent()

  return (
    <div className="ringle-call">
      {/* Main Call Area */}
      <div className="call-main">
        {/* Tutor Avatar */}
        <div className="tutor-avatar">
          {tutorImage ? (
            <img src={tutorImage} alt={tutorName} className="tutor-avatar-img" />
          ) : (
            <span>{tutorInitial}</span>
          )}
        </div>

        {/* Tutor Name */}
        <h1 className="tutor-name">{tutorName}</h1>

        {/* ?ㅻ뒛???숈뒿 紐⑺몴 諛곕꼫 */}
        {showLearningGoal && learningGoalMessage && (
          <div className="learning-goal-banner">
            <Target size={16} />
            <span>{learningGoalMessage}</span>
          </div>
        )}

        {/* Call Timer */}
        <div className="call-timer">{formatTime(callTime)}</div>

        {/* Subtitle Display - ?섏씠?쒖씤 ?④낵 */}
        {subtitleMode !== 'off' && subtitleContent && (
          <div className="subtitle-display" key={subtitleKey}>
            <p className="subtitle-text">{subtitleContent}</p>
            {subtitleMode === 'all' && currentTranslation && (
              <p className="subtitle-translation">{currentTranslation}</p>
            )}
          </div>
        )}

        {/* Speaking Indicator */}
        {isSpeaking && (
          <div className="speaking-indicator">
            <div className="dot-wave">
              <span></span><span></span><span></span><span></span><span></span>
            </div>
          </div>
        )}

      </div>

      {/* ?ㅼ쓬 ????뚰듃 ?⑤꼸 */}
      {(settings.answerHintsEnabled || settings.difficulty === 'easy') && (
        <AnswerHintPanel
          hints={answerHints}
          loading={hintsLoading}
          visible={showHintPanel && !isSpeaking && !userSpeaking}
          onToggle={() => setShowHintPanel(!showHintPanel)}
        />
      )}

      {/* Bottom Controls */}
      <div className="call-controls">
        <div className="control-buttons">
          <button
            className={`control-btn ${isMuted ? 'active' : ''}`}
            onClick={toggleMute}
          >
            {isMuted ? <MicOff size={24} /> : <Mic size={24} />}
            <span>{isMuted ? 'Muted' : 'Mic On'}</span>
          </button>

          <button
            className={`control-btn ${!isSpeakerOn ? 'active' : ''}`}
            onClick={toggleSpeaker}
          >
            {isSpeakerOn ? <Volume2 size={24} /> : <VolumeX size={24} />}
            <span>{isSpeakerOn ? 'Speaker On' : 'Speaker Off'}</span>
          </button>

          <button
            className={`control-btn ${subtitleMode !== 'off' ? 'active' : ''}`}
            onClick={() => {
              haptic.light()
              setShowSubtitleModal(true)
            }}
          >
            <Captions size={24} />
            <span>{SUBTITLE_BUTTON_LABELS[subtitleMode]}</span>
          </button>
        </div>

        {/* End Call Button */}
        <button className="end-call-btn" onClick={handleEndCall}>
          <svg width="32" height="32" viewBox="0 0 24 24" fill="white">
            <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08c-.18-.17-.29-.42-.29-.7 0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28-.79-.74-1.69-1.36-2.67-1.85-.33-.16-.56-.5-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"/>
          </svg>
        </button>
      </div>

      {/* ?먮쭑 ?ㅼ젙 諛뷀??쒗듃 紐⑤떖 */}
      {showSubtitleModal && (
        <div className="modal-overlay" onClick={() => setShowSubtitleModal(false)}>
          <div className="subtitle-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>?먮쭑 ?ㅼ젙</h3>
              <button className="close-btn" onClick={() => setShowSubtitleModal(false)}>
                <X size={24} color="#9ca3af" />
              </button>
            </div>
            <div className="modal-options">
              {SUBTITLE_OPTIONS.map(option => (
                <button
                  key={option.id}
                  className={`option-item ${subtitleMode === option.id ? 'selected' : ''}`}
                  onClick={() => {
                    haptic.selection()
                    setSubtitleMode(option.id)
                    setShowSubtitleModal(false)
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <style>{`
        .ringle-call {
          min-height: 100vh;
          background: #111;
          display: flex;
          flex-direction: column;
        }

        .call-main {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 60px 20px 20px;
        }

        .tutor-avatar {
          width: 80px;
          height: 80px;
          background: #fff;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 16px;
          overflow: hidden;
          border: 3px solid rgba(255, 255, 255, 0.3);
        }

        .tutor-avatar span {
          font-size: 28px;
          font-weight: 600;
          color: #111;
        }

        .tutor-avatar-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .tutor-name {
          font-size: 28px;
          font-weight: 600;
          color: white;
          margin-bottom: 8px;
        }

        .call-timer {
          font-size: 18px;
          color: rgba(255, 255, 255, 0.6);
          font-variant-numeric: tabular-nums;
          margin-bottom: 24px;
        }

        /* ?ㅻ뒛???숈뒿 紐⑺몴 諛곕꼫 */
        .learning-goal-banner {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 14px 20px;
          background: linear-gradient(135deg, rgba(59, 130, 246, 0.25) 0%, rgba(139, 92, 246, 0.25) 100%);
          border: 1px solid rgba(139, 92, 246, 0.4);
          border-radius: 14px;
          margin-bottom: 16px;
          animation: goalFadeIn 0.5s ease-out, goalPulse 2s ease-in-out infinite;
        }

        .learning-goal-banner svg {
          color: #a78bfa;
          flex-shrink: 0;
        }

        .learning-goal-banner span {
          color: white;
          font-size: 15px;
          font-weight: 500;
          line-height: 1.4;
        }

        @keyframes goalFadeIn {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes goalPulse {
          0%, 100% {
            box-shadow: 0 0 0 0 rgba(139, 92, 246, 0.3);
          }
          50% {
            box-shadow: 0 0 0 8px rgba(139, 92, 246, 0);
          }
        }

        .subtitle-display {
          width: 100%;
          padding: 0 20px;
          text-align: left;
          min-height: 60px;
        }

        .subtitle-text {
          color: white;
          font-size: 22px;
          font-weight: 500;
          line-height: 1.5;
          margin-bottom: 8px;
          transition: opacity 0.1s ease;
        }

        .subtitle-translation {
          color: rgba(255, 255, 255, 0.6);
          font-size: 16px;
          line-height: 1.4;
          animation: translationFadeIn 0.4s ease-out both;
        }

        @keyframes translationFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        .speaking-indicator {
          margin-top: 24px;
        }

        .dot-wave {
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .dot-wave span {
          width: 8px;
          height: 8px;
          background: rgba(255, 255, 255, 0.4);
          border-radius: 50%;
          animation: dotWave 1.2s infinite ease-in-out;
        }

        .dot-wave span:nth-child(1) { animation-delay: 0s; }
        .dot-wave span:nth-child(2) { animation-delay: 0.1s; }
        .dot-wave span:nth-child(3) { animation-delay: 0.2s; }
        .dot-wave span:nth-child(4) { animation-delay: 0.3s; }
        .dot-wave span:nth-child(5) { animation-delay: 0.4s; }

        @keyframes dotWave {
          0%, 60%, 100% { opacity: 0.4; transform: scale(1); }
          30% { opacity: 1; transform: scale(1.2); }
        }

        .processing-indicator {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-top: 20px;
          padding: 12px 24px;
          background: rgba(255, 255, 255, 0.15);
          border-radius: 12px;
        }

        .processing-indicator span {
          color: white;
          font-size: 14px;
        }

        .spinner {
          width: 20px;
          height: 20px;
          border: 2px solid rgba(255, 255, 255, 0.3);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        }

        @keyframes spin {
          to { transform: rotate(360deg); }
        }

        .listening-indicator {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
          margin-top: 24px;
        }

        .pulse-ring {
          width: 60px;
          height: 60px;
          border: 3px solid rgba(34, 197, 94, 0.5);
          border-radius: 50%;
          animation: pulse 1.5s ease-out infinite;
        }

        @keyframes pulse {
          0% { transform: scale(0.8); opacity: 1; }
          100% { transform: scale(1.4); opacity: 0; }
        }

        .listening-indicator span {
          color: rgba(255, 255, 255, 0.6);
          font-size: 14px;
        }

        /* User Speaking Indicator */
        .user-speaking-indicator {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
          margin-top: 24px;
        }

        .user-speaking-indicator span {
          color: #22c55e;
          font-size: 14px;
          font-weight: 500;
        }

        .sound-waves {
          display: flex;
          align-items: center;
          gap: 4px;
          height: 40px;
        }

        .sound-waves span {
          width: 6px;
          background: #22c55e;
          border-radius: 3px;
          animation: soundWave 0.8s ease-in-out infinite;
        }

        .sound-waves span:nth-child(1) { height: 15px; animation-delay: 0s; }
        .sound-waves span:nth-child(2) { height: 25px; animation-delay: 0.1s; }
        .sound-waves span:nth-child(3) { height: 35px; animation-delay: 0.2s; }
        .sound-waves span:nth-child(4) { height: 25px; animation-delay: 0.3s; }
        .sound-waves span:nth-child(5) { height: 15px; animation-delay: 0.4s; }

        @keyframes soundWave {
          0%, 100% { transform: scaleY(1); }
          50% { transform: scaleY(1.5); }
        }

        .interim-transcript {
          margin-top: 20px;
          padding: 12px 20px;
          background: rgba(34, 197, 94, 0.2);
          border-radius: 12px;
          border: 1px solid rgba(34, 197, 94, 0.3);
          max-width: 90%;
        }

        .interim-transcript p {
          color: rgba(255, 255, 255, 0.9);
          font-size: 16px;
          text-align: center;
        }

        .call-controls {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 20px;
          padding-bottom: 40px;
          gap: 30px;
        }

        .control-buttons {
          display: flex;
          justify-content: center;
          gap: 60px;
        }

        .control-btn {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          background: none;
          color: rgba(255, 255, 255, 0.8);
          min-width: 60px;
        }

        .control-btn.active {
          color: #fff;
        }

        .control-btn span {
          font-size: 12px;
          white-space: nowrap;
        }

        .end-call-btn {
          width: 72px;
          height: 72px;
          background: #ef4444;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 20px rgba(239, 68, 68, 0.4);
        }

        .end-call-btn:active {
          transform: scale(0.95);
        }

        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.5);
          display: flex;
          align-items: flex-end;
          justify-content: center;
          z-index: 1000;
        }

        .subtitle-modal {
          background: white;
          border-radius: 24px 24px 0 0;
          width: 100%;
          max-width: 480px;
          padding: 24px 0;
          animation: slideUp 0.3s ease;
        }

        @keyframes slideUp {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }

        .subtitle-modal .modal-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 0 20px 16px;
          border-bottom: 1px solid #f3f4f6;
        }

        .subtitle-modal .modal-header h3 {
          font-size: 18px;
          font-weight: 600;
          color: #1f2937;
        }

        .subtitle-modal .close-btn {
          background: none;
          padding: 4px;
        }

        .modal-options {
          padding: 8px 0;
        }

        .modal-options .option-item {
          width: 100%;
          padding: 16px 20px;
          text-align: left;
          font-size: 16px;
          color: #374151;
          background: white;
          border: none;
          transition: background 0.2s;
        }

        .modal-options .option-item:hover {
          background: #f9fafb;
        }

        .modal-options .option-item.selected {
          background: #f5f5f5;
          color: #111;
          font-weight: 500;
        }
      `}</style>
    </div>
  )
}

export default Call
      // Keep latest AI message for answer-hint generation
