/**
 * @file AnswerHintPanel.jsx
 * @description 통화 중 다음 대답 힌트를 표시하는 패널 컴포넌트
 */

import { useState } from 'react'
import { Lightbulb, ChevronDown, ChevronUp, Volume2 } from 'lucide-react'
import { haptic } from '../utils/capacitor'
import { textToSpeech } from '../utils/api'
import './AnswerHintPanel.css'

function AnswerHintPanel({ hints = [], loading = false, visible = true, onToggle }) {
  const [minimized, setMinimized] = useState(false)
  const [playingIndex, setPlayingIndex] = useState(null)

  if (!visible || (hints.length === 0 && !loading)) {
    return null
  }

  const handleToggle = () => {
    haptic.selection()
    setMinimized(!minimized)
    if (onToggle) onToggle()
  }

  const handlePlayHint = async (hint, index) => {
    if (playingIndex !== null) return

    setPlayingIndex(index)
    haptic.light()

    try {
      const response = await textToSpeech(hint, {
        voice: 'default',
        speed: 0.9
      })

      if (response.audioUrl) {
        const audio = new Audio(response.audioUrl)
        audio.onended = () => setPlayingIndex(null)
        audio.onerror = () => setPlayingIndex(null)
        await audio.play()
      } else {
        setPlayingIndex(null)
      }
    } catch (err) {
      console.error('[AnswerHintPanel] TTS error:', err)
      setPlayingIndex(null)
    }
  }

  return (
    <div className={`hint-panel ${minimized ? 'minimized' : ''}`}>
      <div className="hint-header" onClick={handleToggle}>
        <div className="hint-title">
          <Lightbulb size={16} className="hint-icon" />
          <span>이렇게 대답해보세요</span>
        </div>
        {minimized ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </div>

      {!minimized && (
        <div className="hint-content">
          {loading ? (
            <div className="hint-loading">
              <div className="hint-loading-dots">
                <span></span>
                <span></span>
                <span></span>
              </div>
              <span className="hint-loading-text">힌트 생성 중...</span>
            </div>
          ) : (
            <ul className="hint-list">
              {hints.map((hint, index) => (
                <li key={index} className="hint-item">
                  <span className="hint-text">"{hint}"</span>
                  <button
                    className={`hint-play-btn ${playingIndex === index ? 'playing' : ''}`}
                    onClick={() => handlePlayHint(hint, index)}
                    disabled={playingIndex !== null}
                  >
                    <Volume2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

export default AnswerHintPanel
