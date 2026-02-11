/**
 * @file CallPreview.jsx
 * @description 통화 전 예습 페이지 - 주제별 핵심 표현, 어휘, 예시 대화 미리보기
 */

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Volume2, BookOpen, MessageCircle, Lightbulb, Play } from 'lucide-react'
import { PRECALL_PREVIEW_TOPICS, PRESETS } from '../constants'
import { useUserSettings } from '../context'
import { haptic } from '../utils/capacitor'
import { textToSpeech } from '../utils/api'
import './CallPreview.css'

function CallPreview() {
  const navigate = useNavigate()
  const { settings } = useUserSettings()
  const [playingIndex, setPlayingIndex] = useState(null)
  const [expandedSection, setExpandedSection] = useState('expressions')

  // 프리셋에서 주제 결정 (business, daily, travel, interview)
  const getTopicFromSettings = () => {
    // 프리셋이 있으면 프리셋 ID를 주제로 사용
    if (settings.preset) {
      const preset = PRESETS.find(p => p.id === settings.preset)
      if (preset && PRECALL_PREVIEW_TOPICS[preset.id]) {
        return preset.id
      }
    }
    // topic 설정이 있으면 사용
    if (settings.topic && PRECALL_PREVIEW_TOPICS[settings.topic]) {
      return settings.topic
    }
    // 기본값
    return 'daily'
  }

  const topic = getTopicFromSettings()
  const content = PRECALL_PREVIEW_TOPICS[topic] || PRECALL_PREVIEW_TOPICS.daily

  // TTS 재생
  const handlePlayPhrase = async (phrase, index) => {
    if (playingIndex !== null) return

    setPlayingIndex(index)
    haptic.light()

    try {
      const response = await textToSpeech(phrase, {
        voice: settings.voiceId || 'default',
        speed: settings.speed === 'slow' ? 0.8 : 1.0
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
      console.error('[CallPreview] TTS error:', err)
      setPlayingIndex(null)
    }
  }

  // 통화 시작
  const handleStartCall = () => {
    haptic.medium()
    navigate('/call')
  }

  // 건너뛰기 (홈으로)
  const handleSkip = () => {
    haptic.light()
    navigate('/')
  }

  // 뒤로가기
  const handleBack = () => {
    haptic.light()
    navigate(-1)
  }

  // 섹션 토글
  const toggleSection = (section) => {
    haptic.selection()
    setExpandedSection(expandedSection === section ? null : section)
  }

  return (
    <div className="call-preview">
      {/* Header */}
      <header className="preview-header">
        <button className="back-btn" onClick={handleBack}>
          <ArrowLeft size={24} />
        </button>
        <h1>{content.label} 예습</h1>
        <div className="header-spacer" />
      </header>

      {/* Main Content */}
      <main className="preview-content">
        {/* 핵심 표현 섹션 */}
        <section className={`preview-section ${expandedSection === 'expressions' ? 'expanded' : ''}`}>
          <div className="section-header" onClick={() => toggleSection('expressions')}>
            <div className="section-title-row">
              <BookOpen size={20} className="section-icon" />
              <h2>오늘의 핵심 표현</h2>
            </div>
            <span className="section-count">{content.expressions.length}개</span>
          </div>

          {expandedSection === 'expressions' && (
            <div className="section-content">
              {content.expressions.map((exp, index) => (
                <div key={index} className="expression-card">
                  <div className="expression-main">
                    <p className="phrase">"{exp.phrase}"</p>
                    <p className="translation">{exp.translation}</p>
                  </div>
                  <button
                    className={`play-btn ${playingIndex === index ? 'playing' : ''}`}
                    onClick={() => handlePlayPhrase(exp.phrase, index)}
                    disabled={playingIndex !== null}
                  >
                    <Volume2 size={18} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 어휘 섹션 */}
        <section className={`preview-section ${expandedSection === 'vocabulary' ? 'expanded' : ''}`}>
          <div className="section-header" onClick={() => toggleSection('vocabulary')}>
            <div className="section-title-row">
              <Lightbulb size={20} className="section-icon" />
              <h2>알아두면 좋은 단어</h2>
            </div>
            <span className="section-count">{content.vocabulary.length}개</span>
          </div>

          {expandedSection === 'vocabulary' && (
            <div className="section-content">
              <div className="vocab-grid">
                {content.vocabulary.map((vocab, index) => (
                  <div key={index} className="vocab-card">
                    <div className="vocab-header">
                      <span className="vocab-word">{vocab.word}</span>
                      <button
                        className="play-btn-small"
                        onClick={() => handlePlayPhrase(vocab.word, `vocab-${index}`)}
                        disabled={playingIndex !== null}
                      >
                        <Volume2 size={14} />
                      </button>
                    </div>
                    <span className="vocab-meaning">{vocab.meaning}</span>
                    {vocab.example && (
                      <p className="vocab-example">"{vocab.example}"</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 예시 대화 섹션 */}
        <section className={`preview-section ${expandedSection === 'dialogue' ? 'expanded' : ''}`}>
          <div className="section-header" onClick={() => toggleSection('dialogue')}>
            <div className="section-title-row">
              <MessageCircle size={20} className="section-icon" />
              <h2>예시 대화</h2>
            </div>
            <span className="section-count">{content.sampleDialogue.length}턴</span>
          </div>

          {expandedSection === 'dialogue' && (
            <div className="section-content">
              <div className="dialogue-container">
                {content.sampleDialogue.map((line, index) => (
                  <div key={index} className={`dialogue-line ${line.role}`}>
                    <span className="dialogue-role">
                      {line.role === 'tutor' ? '🎓 튜터' : '👤 나'}
                    </span>
                    <p className="dialogue-text">"{line.text}"</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 팁 섹션 */}
        {content.tips && content.tips.length > 0 && (
          <section className="tips-section">
            <h3>💡 오늘의 팁</h3>
            <ul className="tips-list">
              {content.tips.map((tip, index) => (
                <li key={index}>{tip}</li>
              ))}
            </ul>
          </section>
        )}
      </main>

      {/* Footer Buttons */}
      <footer className="preview-footer">
        <button className="skip-btn" onClick={handleSkip}>
          나중에 할게요
        </button>
        <button className="start-btn" onClick={handleStartCall}>
          <Play size={20} />
          <span>통화 시작하기</span>
        </button>
      </footer>
    </div>
  )
}

export default CallPreview
