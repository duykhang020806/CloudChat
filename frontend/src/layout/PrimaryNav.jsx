import { MessageSquare, Moon, Settings, Sun, User, Users } from 'lucide-react'

function getInitials(user) {
  const name = user?.display_name || user?.username || 'U'
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export function PrimaryRail({
  destination,
  onNavigate,
  currentUser,
  totalUnread,
  incomingRequestsCount,
  activeThemeResolved,
  onToggleTheme,
  t,
}) {
  return (
    <nav className="tg-folder-rail" aria-label="Điều hướng chính">
      <div className="cc-rail-brand" title="CloudChat" style={{ background: '#ffffff', overflow: 'hidden', padding: 2 }}>
        <img src="/app-icon.png" alt="CloudChat" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      </div>

      <button
        type="button"
        className={`tg-rail-btn ${destination === 'messages' ? 'active' : ''}`}
        onClick={() => onNavigate('messages')}
        title={`${t.navMessages} (Alt+1)`}
        aria-current={destination === 'messages' ? 'page' : undefined}
      >
        <MessageSquare size={20} strokeWidth={1.85} />
        <span>{t.navMessages}</span>
        {totalUnread > 0 && (
          <span className="tg-rail-badge">{totalUnread > 99 ? '99+' : totalUnread}</span>
        )}
      </button>

      <button
        type="button"
        className={`tg-rail-btn ${destination === 'friends' ? 'active' : ''}`}
        onClick={() => onNavigate('friends')}
        title={`${t.navFriends} (Alt+2)`}
        aria-current={destination === 'friends' ? 'page' : undefined}
      >
        <Users size={20} strokeWidth={1.85} />
        <span>{t.navFriends}</span>
        {incomingRequestsCount > 0 && (
          <span className="tg-rail-badge">{incomingRequestsCount}</span>
        )}
      </button>

      <button
        type="button"
        className={`tg-rail-btn ${destination === 'profile' ? 'active' : ''}`}
        onClick={() => onNavigate('profile')}
        title={`${t.navProfile} (Alt+3)`}
        aria-current={destination === 'profile' ? 'page' : undefined}
      >
        <span className="cc-rail-avatar">
          {currentUser?.avatar_url ? (
            <img src={currentUser.avatar_url} alt="" />
          ) : (
            getInitials(currentUser)
          )}
        </span>
        <span>{t.navProfile}</span>
      </button>

      <div className="tg-rail-spacer" />

      <button
        type="button"
        className="tg-rail-btn"
        onClick={onToggleTheme}
        title={activeThemeResolved === 'light' ? t.themeDark : t.themeLight}
      >
        {activeThemeResolved === 'light' ? (
          <Moon size={19} strokeWidth={1.85} />
        ) : (
          <Sun size={19} strokeWidth={1.85} />
        )}
        <span>{activeThemeResolved === 'light' ? t.themeDark : t.themeLight}</span>
      </button>

      <button
        type="button"
        className={`tg-rail-btn ${destination === 'settings' ? 'active' : ''}`}
        onClick={() => onNavigate('settings')}
        title={`${t.navSettings} (Alt+4)`}
        aria-current={destination === 'settings' ? 'page' : undefined}
      >
        <Settings size={19} strokeWidth={1.85} />
        <span>{t.navSettings}</span>
      </button>
    </nav>
  )
}

export function MobileBottomNav({
  destination,
  onNavigate,
  totalUnread,
  incomingRequestsCount,
  hiddenInThread,
  t,
}) {
  return (
    <nav
      className={`cc-mobile-bottom-nav ${hiddenInThread ? 'hidden-in-thread' : ''}`}
      aria-label="Điều hướng di động"
    >
      <button
        type="button"
        className={`cc-mobile-nav-btn ${destination === 'messages' ? 'active' : ''}`}
        onClick={() => onNavigate('messages')}
      >
        <MessageSquare size={20} strokeWidth={1.85} />
        <span>{t.navMessages}</span>
        {totalUnread > 0 && (
          <span className="tg-rail-badge">{totalUnread > 99 ? '99+' : totalUnread}</span>
        )}
      </button>

      <button
        type="button"
        className={`cc-mobile-nav-btn ${destination === 'friends' ? 'active' : ''}`}
        onClick={() => onNavigate('friends')}
      >
        <Users size={20} strokeWidth={1.85} />
        <span>{t.navFriends}</span>
        {incomingRequestsCount > 0 && (
          <span className="tg-rail-badge">{incomingRequestsCount}</span>
        )}
      </button>

      <button
        type="button"
        className={`cc-mobile-nav-btn ${destination === 'profile' ? 'active' : ''}`}
        onClick={() => onNavigate('profile')}
      >
        <User size={20} strokeWidth={1.85} />
        <span>{t.navProfile}</span>
      </button>

      <button
        type="button"
        className={`cc-mobile-nav-btn ${destination === 'settings' ? 'active' : ''}`}
        onClick={() => onNavigate('settings')}
      >
        <Settings size={20} strokeWidth={1.85} />
        <span>{t.navSettings}</span>
      </button>
    </nav>
  )
}
