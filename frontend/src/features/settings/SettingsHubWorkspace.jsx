import { useState } from 'react'
import {
  ArrowLeft,
  Ban,
  EyeOff,
  Globe,
  Lock,
  LogOut,
  Monitor,
  Palette,
  Shield,
  User,
} from 'lucide-react'
import { getSocket } from '../../api.js'

export function SettingsHubWorkspace({
  currentUser,
  isOAuthUser,
  displayName,
  setDisplayName,
  bio,
  setBio,
  onSubmitProfile,
  profileSaving,
  profileError,
  profileSuccess,
  themeMode,
  onThemeChange,
  newPassword,
  setNewPassword,
  confirmNewPassword,
  setConfirmNewPassword,
  onSubmitPassword,
  securityLoading,
  securityError,
  securitySuccess,
  blockedUsers,
  onUnblockUser,
  hiddenChats,
  onUnhideChat,
  onOpenHiddenChat,
  appLang,
  onChangeLang,
  onRequestLogout,
  t,
}) {
  const [activeSection, setActiveSection] = useState('account')
  const [mobileView, setMobileView] = useState('list') // 'list' | 'detail'

  const sections = [
    { id: 'account', label: t.setAccount, icon: User },
    { id: 'appearance', label: t.setAppearance, icon: Palette },
    { id: 'security', label: t.setSecurity, icon: Lock },
    { id: 'privacy', label: t.setPrivacy, icon: Shield },
    { id: 'blocked', label: t.setBlocked, icon: Ban, count: blockedUsers.length },
    { id: 'hidden', label: t.setHidden, icon: EyeOff, count: hiddenChats.length },
    { id: 'language', label: t.setLanguage, icon: Globe },
    { id: 'session', label: t.setSession, icon: Monitor },
  ]

  const selectSection = (id) => {
    setActiveSection(id)
    setMobileView('detail')
  }

  const currentMeta = sections.find((s) => s.id === activeSection) || sections[0]
  const socketConnected = Boolean(getSocket()?.connected)

  return (
    <div
      className={`cc-workspace ${
        mobileView === 'detail' ? 'mobile-stacked-detail' : 'mobile-stacked-list'
      }`}
    >
      <aside className="cc-workspace-subnav">
        <div className="cc-workspace-subnav-header">
          <h1>{t.settingsTitle}</h1>
        </div>
        <div className="cc-subnav-list">
          {sections.map((sec) => {
            const Icon = sec.icon
            return (
              <button
                key={sec.id}
                type="button"
                className={`cc-subnav-item ${activeSection === sec.id ? 'active' : ''}`}
                onClick={() => selectSection(sec.id)}
              >
                <span className="cc-subnav-item-left">
                  <Icon size={18} strokeWidth={1.85} />
                  <span>{sec.label}</span>
                </span>
                {sec.count !== undefined && (
                  <span className="cc-count-chip">{sec.count}</span>
                )}
              </button>
            )
          })}
        </div>
      </aside>

      <main className="cc-workspace-detail">
        <div className="cc-mobile-back-bar">
          <button
            type="button"
            className="cc-btn cc-btn-secondary cc-btn-sm"
            onClick={() => setMobileView('list')}
          >
            <ArrowLeft size={16} strokeWidth={1.85} />
            <span>{t.settingsTitle}</span>
          </button>
        </div>

        <div className="cc-workspace-inner">
          <div className="cc-workspace-header">
            <h2>{currentMeta.label}</h2>
            <p>{t.settingsSub}</p>
          </div>

          {activeSection === 'account' && (
            <form className="cc-section-card" onSubmit={onSubmitProfile}>
              {profileError && <div className="cc-inline-alert error">{profileError}</div>}
              {profileSuccess && <div className="cc-inline-alert success">{profileSuccess}</div>}

              <div className="cc-form-grid">
                <div className="cc-field">
                  <label>{t.email}</label>
                  <input value={currentUser?.email || ''} disabled />
                </div>
                <div className="cc-field">
                  <label>{t.signInMethod}</label>
                  <input value={isOAuthUser ? 'Google OAuth' : 'Email / Password'} disabled />
                </div>
                <div className="cc-field">
                  <label htmlFor="cc-set-name">{t.displayName}</label>
                  <input
                    id="cc-set-name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    maxLength={50}
                    required
                  />
                </div>
                <div className="cc-field">
                  <label htmlFor="cc-set-bio">{t.bio}</label>
                  <input
                    id="cc-set-bio"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    maxLength={200}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="cc-btn cc-btn-primary" disabled={profileSaving}>
                  {profileSaving ? t.saving : t.save}
                </button>
              </div>
            </form>
          )}

          {activeSection === 'appearance' && (
            <div className="cc-section-card">
              <strong style={{ fontSize: 14 }}>{t.appearanceTheme}</strong>
              <div className="cc-choice-grid">
                <button
                  type="button"
                  className={`cc-choice-card ${themeMode === 'light' ? 'active' : ''}`}
                  onClick={() => onThemeChange('light')}
                >
                  <strong>{t.themeLight}</strong>
                  <span>{t.appearanceLightDesc}</span>
                </button>
                <button
                  type="button"
                  className={`cc-choice-card ${themeMode === 'dark' ? 'active' : ''}`}
                  onClick={() => onThemeChange('dark')}
                >
                  <strong>{t.themeDark}</strong>
                  <span>{t.appearanceDarkDesc}</span>
                </button>
                <button
                  type="button"
                  className={`cc-choice-card ${themeMode === 'system' ? 'active' : ''}`}
                  onClick={() => onThemeChange('system')}
                >
                  <strong>{t.themeSystem}</strong>
                  <span>{t.appearanceSystemDesc}</span>
                </button>
              </div>
            </div>
          )}

          {activeSection === 'security' && (
            isOAuthUser ? (
              <div className="cc-section-card">
                <div className="cc-info-note">{t.oauthPasswordNote}</div>
              </div>
            ) : (
              <form className="cc-section-card" onSubmit={onSubmitPassword}>
                {securityError && <div className="cc-inline-alert error">{securityError}</div>}
                {securitySuccess && <div className="cc-inline-alert success">{securitySuccess}</div>}

                <div className="cc-field">
                  <label htmlFor="cc-sec-pw1">{t.newPassword}</label>
                  <input
                    id="cc-sec-pw1"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={6}
                    autoComplete="new-password"
                    required
                  />
                </div>
                <div className="cc-field">
                  <label htmlFor="cc-sec-pw2">{t.confirmNewPassword}</label>
                  <input
                    id="cc-sec-pw2"
                    type="password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    minLength={6}
                    autoComplete="new-password"
                    required
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="submit"
                    className="cc-btn cc-btn-primary"
                    disabled={securityLoading || !newPassword || !confirmNewPassword}
                  >
                    {securityLoading ? t.saving : t.updatePassword}
                  </button>
                </div>
              </form>
            )
          )}

          {activeSection === 'privacy' && (
            <div className="cc-section-card">
              <div className="cc-info-note">{t.privacyPolicyNote}</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="cc-btn cc-btn-secondary cc-btn-sm"
                  onClick={() => selectSection('blocked')}
                >
                  <Ban size={14} strokeWidth={1.85} />
                  <span>
                    {t.setBlocked} ({blockedUsers.length})
                  </span>
                </button>
                <button
                  type="button"
                  className="cc-btn cc-btn-secondary cc-btn-sm"
                  onClick={() => selectSection('hidden')}
                >
                  <EyeOff size={14} strokeWidth={1.85} />
                  <span>
                    {t.setHidden} ({hiddenChats.length})
                  </span>
                </button>
              </div>
            </div>
          )}

          {activeSection === 'blocked' && (
            blockedUsers.length === 0 ? (
              <div className="cc-state-box">
                <h3>{t.noBlocked}</h3>
                <p>{t.noBlockedDesc}</p>
              </div>
            ) : (
              <div className="cc-entity-list">
                {blockedUsers.map((u) => {
                  const name = u.display_name || u.username || 'User'
                  return (
                    <div key={u.id} className="cc-entity-row">
                      <div className="cc-entity-left">
                        <div className="tg-avatar sm">
                          {u.avatar_url ? (
                            <img src={u.avatar_url} alt="" className="avatar-img" />
                          ) : (
                            name.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="cc-entity-meta">
                          <div className="cc-entity-name">{name}</div>
                          <div className="cc-entity-sub">@{u.username || 'user'}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="cc-btn cc-btn-secondary cc-btn-sm"
                        onClick={() => onUnblockUser(u)}
                      >
                        {t.unblock}
                      </button>
                    </div>
                  )
                })}
              </div>
            )
          )}

          {activeSection === 'hidden' && (
            hiddenChats.length === 0 ? (
              <div className="cc-state-box">
                <h3>{t.noHidden}</h3>
                <p>{t.noHiddenDesc}</p>
              </div>
            ) : (
              <div className="cc-entity-list">
                {hiddenChats.map((c) => {
                  const name = c.is_group ? c.name : c.display_name || c.username || 'User'
                  return (
                    <div key={c.id} className="cc-entity-row">
                      <div className="cc-entity-left">
                        <div className="tg-avatar sm">
                          {c.avatar_url ? (
                            <img src={c.avatar_url} alt="" className="avatar-img" />
                          ) : (
                            name.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="cc-entity-meta">
                          <div className="cc-entity-name">{name}</div>
                          <div className="cc-entity-sub">@{c.username || 'user'}</div>
                        </div>
                      </div>
                      <div className="cc-entity-actions">
                        <button
                          type="button"
                          className="cc-btn cc-btn-primary cc-btn-sm"
                          onClick={() => onOpenHiddenChat(c)}
                        >
                          {t.openChat}
                        </button>
                        <button
                          type="button"
                          className="cc-btn cc-btn-secondary cc-btn-sm"
                          onClick={() => onUnhideChat(c.id)}
                        >
                          {t.unhide}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          )}

          {activeSection === 'language' && (
            <div className="cc-section-card">
              <div className="cc-choice-grid two">
                <button
                  type="button"
                  className={`cc-choice-card ${appLang === 'vi' ? 'active' : ''}`}
                  onClick={() => onChangeLang('vi')}
                >
                  <strong>Tiếng Việt</strong>
                  <span>{t.langViDesc}</span>
                </button>
                <button
                  type="button"
                  className={`cc-choice-card ${appLang === 'en' ? 'active' : ''}`}
                  onClick={() => onChangeLang('en')}
                >
                  <strong>English</strong>
                  <span>{t.langEnDesc}</span>
                </button>
              </div>
            </div>
          )}

          {activeSection === 'session' && (
            <div className="cc-section-card">
              <div className="cc-entity-row" style={{ background: 'var(--cc-surface)' }}>
                <div className="cc-entity-left">
                  <Monitor size={20} strokeWidth={1.85} />
                  <div className="cc-entity-meta">
                    <div className="cc-entity-name">{t.currentSession}</div>
                    <div className="cc-entity-sub">
                      {currentUser?.email || `@${currentUser?.username}`} •{' '}
                      <span style={{ color: socketConnected ? 'var(--cc-success)' : 'var(--cc-text-muted)' }}>
                        {socketConnected ? t.socketConnected : t.socketDisconnected}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="cc-btn cc-btn-danger cc-btn-sm"
                  onClick={onRequestLogout}
                >
                  <LogOut size={15} strokeWidth={1.85} />
                  <span>{t.signOut}</span>
                </button>
              </div>
              <div className="cc-info-note">{t.sessionNote}</div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
