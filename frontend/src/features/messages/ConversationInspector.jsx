import { useState } from 'react'
import {
  ArrowLeft,
  Ban,
  Cloud,
  Download,
  ExternalLink,
  EyeOff,
  FileText,
  Pencil,
  Trash2,
  X,
} from 'lucide-react'

const TINT_PRESETS = [
  { id: 'default', label: 'Mặc định', color: 'var(--cc-bg)' },
  { id: 'midnight', label: 'Azure', color: '#296eb8' },
  { id: 'emerald', label: 'Forest', color: '#2e7d32' },
  { id: 'amber', label: 'Amber', color: '#b45309' },
]

export function ConversationInspector({
  activeChat,
  isBot,
  displayName,
  nicknameValue,
  onSaveNickname,
  mediaItems,
  fileItems,
  linkItems,
  onPreviewMedia,
  sanitizeSafeUrl,
  activeWallpaperId,
  onSelectWallpaper,
  isHidden,
  isFriend,
  isBlocked,
  onToggleHide,
  onClearHistory,
  onToggleBlock,
  onClose,
  t,
}) {
  const [activeTab, setActiveTab] = useState('media')
  const [editingNick, setEditingNick] = useState(false)
  const [nickDraft, setNickDraft] = useState(nicknameValue || '')

  if (!activeChat) return null

  const handleStartEditNick = () => {
    setNickDraft(nicknameValue || displayName || '')
    setEditingNick(true)
  }

  const handleSubmitNick = (e) => {
    e.preventDefault()
    onSaveNickname(activeChat.id, nickDraft.trim())
    setEditingNick(false)
  }

  return (
    <>
      <div className="tg-info-backdrop" onClick={onClose} />
      <aside className="tg-info-panel" aria-label={t.inspectorTitle}>
        <div className="tg-info-header">
          <div className="tg-info-header-title-wrap">
            <button
              type="button"
              className="tg-icon-btn tg-info-back-btn"
              onClick={onClose}
              title={t.back}
              aria-label={t.back}
            >
              <ArrowLeft size={19} strokeWidth={1.85} />
            </button>
            <h3>{t.inspectorTitle}</h3>
          </div>
          <button
            type="button"
            className="tg-icon-btn tg-info-close-btn"
            onClick={onClose}
            title={t.close}
            aria-label={t.close}
          >
            <X size={18} strokeWidth={1.85} />
          </button>
        </div>

        <div className="cc-inspector-body">
          {/* Profile Summary & Inline Nickname */}
          <div className="cc-inspector-profile">
            <div className="tg-avatar lg">
              {isBot ? (
                <div className="cc-bot-avatar-badge">
                  <Cloud size={30} strokeWidth={2} />
                </div>
              ) : activeChat.avatar_url ? (
                <img src={activeChat.avatar_url} alt="" className="avatar-img" />
              ) : (
                (displayName || 'U').charAt(0).toUpperCase()
              )}
            </div>

            <div className="cc-inspector-name-row">
              <strong>{displayName}</strong>
              {!isBot && (
                <button
                  type="button"
                  className="tg-icon-btn"
                  style={{ width: 28, height: 28 }}
                  onClick={handleStartEditNick}
                  title={t.nicknamePlaceholder}
                  aria-label={t.nicknamePlaceholder}
                >
                  <Pencil size={14} strokeWidth={1.85} />
                </button>
              )}
            </div>

            {activeChat.username && (
              <span className="cc-entity-sub">@{activeChat.username}</span>
            )}
            {activeChat.bio && (
              <p className="cc-entity-sub" style={{ margin: '2px 0 0', whiteSpace: 'normal' }}>
                {activeChat.bio}
              </p>
            )}

            {editingNick && (
              <form className="cc-inline-nick-form" onSubmit={handleSubmitNick}>
                <input
                  type="text"
                  value={nickDraft}
                  onChange={(e) => setNickDraft(e.target.value)}
                  placeholder={t.nicknamePlaceholder}
                  maxLength={50}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setEditingNick(false)
                  }}
                />
                <button type="submit" className="cc-btn cc-btn-primary cc-btn-sm">
                  {t.save}
                </button>
              </form>
            )}
          </div>

          {/* Structured Resource Tabs: Media / Documents / Links */}
          <div>
            <div className="cc-inspector-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'media'}
                className={`cc-inspector-tab ${activeTab === 'media' ? 'active' : ''}`}
                onClick={() => setActiveTab('media')}
              >
                {t.tabMedia} ({mediaItems.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'files'}
                className={`cc-inspector-tab ${activeTab === 'files' ? 'active' : ''}`}
                onClick={() => setActiveTab('files')}
              >
                {t.tabFiles} ({fileItems.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'links'}
                className={`cc-inspector-tab ${activeTab === 'links' ? 'active' : ''}`}
                onClick={() => setActiveTab('links')}
              >
                {t.tabLinks} ({linkItems.length})
              </button>
            </div>

            <div style={{ marginTop: 12 }}>
              {activeTab === 'media' && (
                mediaItems.length > 0 ? (
                  <div className="cc-inspector-media-grid">
                    {mediaItems.map((media, idx) => (
                      <button
                        key={media.id || idx}
                        type="button"
                        className="cc-inspector-media-tile"
                        onClick={() => onPreviewMedia(media.url)}
                        title={media.caption || t.tabMedia}
                      >
                        {media.isVideo ? (
                          <video src={media.url} muted playsInline />
                        ) : (
                          <img src={media.url} alt="" loading="lazy" />
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="cc-state-box">
                    <p>{t.noMedia}</p>
                  </div>
                )
              )}

              {activeTab === 'files' && (
                fileItems.length > 0 ? (
                  <div className="cc-entity-list">
                    {fileItems.map((file, idx) => (
                      <div key={file.id || idx} className="cc-inspector-doc-row">
                        <FileText size={16} strokeWidth={1.85} style={{ flexShrink: 0 }} />
                        <div className="cc-inspector-doc-info">
                          <div className="cc-inspector-doc-name">{file.name || file.fileName || 'Tệp đính kèm'}</div>
                          {(file.size || file.date || file.fileSizeLabel) && (
                            <div className="cc-inspector-doc-sub">
                              {file.fileSizeLabel || [file.size, file.date].filter(Boolean).join(' • ')}
                            </div>
                          )}
                        </div>
                        {file.url && (
                          <a
                            href={sanitizeSafeUrl(file.url)}
                            download={file.name || file.fileName || 'file'}
                            target="_blank"
                            rel="noreferrer"
                            className="cc-btn cc-btn-secondary cc-btn-sm"
                            aria-label="Download"
                          >
                            <Download size={14} strokeWidth={1.85} />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="cc-state-box">
                    <p>{t.noFiles}</p>
                  </div>
                )
              )}

              {activeTab === 'links' && (
                linkItems.length > 0 ? (
                  <div className="cc-entity-list">
                    {linkItems.map((link, idx) => (
                      <a
                        key={link.id || idx}
                        href={sanitizeSafeUrl(link.url)}
                        target="_blank"
                        rel="noreferrer"
                        className="cc-inspector-link-row"
                      >
                        <div className="cc-inspector-doc-info">
                          <div className="cc-inspector-doc-name">{link.title || link.domain || link.url}</div>
                          <div className="cc-inspector-doc-sub">{link.domain ? `${link.domain}${link.date ? ` • ${link.date}` : ''}` : link.url}</div>
                        </div>
                        <ExternalLink size={14} strokeWidth={1.85} style={{ flexShrink: 0 }} />
                      </a>
                    ))}
                  </div>
                ) : (
                  <div className="cc-state-box">
                    <p>{t.noLinks}</p>
                  </div>
                )
              )}
            </div>
          </div>

          {/* Inline Conversation Theme Swatches */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--cc-text-muted)', marginBottom: 8 }}>
              {t.wallpaperTitle}
            </div>
            <div className="cc-swatch-row">
              {TINT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`cc-swatch-btn ${activeWallpaperId === preset.id ? 'active' : ''}`}
                  style={{ background: preset.color }}
                  onClick={() => onSelectWallpaper(activeChat.id, preset.id)}
                  title={preset.label}
                  aria-label={preset.label}
                />
              ))}
            </div>
          </div>

          {/* Safety & Management Actions */}
          {!isBot && (
            <div className="cc-inspector-actions">
              <button
                type="button"
                className="cc-inspector-action-btn"
                onClick={(e) => onToggleHide(activeChat.id, e)}
              >
                <EyeOff size={16} strokeWidth={1.85} />
                <span>{isHidden ? t.unhideChat : t.hideChat}</span>
              </button>

              {isFriend && (
                <>
                  <button
                    type="button"
                    className="cc-inspector-action-btn danger"
                    onClick={() => onClearHistory(activeChat)}
                  >
                    <Trash2 size={16} strokeWidth={1.85} />
                    <span>{t.clearHistory}</span>
                  </button>
                  <button
                    type="button"
                    className="cc-inspector-action-btn danger"
                    onClick={() => onToggleBlock(activeChat)}
                  >
                    <Ban size={16} strokeWidth={1.85} />
                    <span>{isBlocked ? t.unblockUser : t.blockUser}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
