import { useState } from 'react'
import {
  ArrowLeft,
  Ban,
  Inbox,
  MessageSquare,
  Search,
  Send,
  UserPlus,
  Users,
} from 'lucide-react'
import { authApi } from '../../api.js'
import { isSameId } from '../../messageHistory.js'

export function FriendCenterWorkspace({
  currentUser,
  friends,
  friendRequests,
  sentFriendRequests,
  getFriendName,
  onOpenChat,
  onBlockUser,
  onAcceptRequest,
  onRejectRequest,
  onCancelSentRequest,
  onSendFriendRequest,
  onRefreshRequests,
  activeTab = 'friends',
  onTabChange,
  t,
}) {
  const [mobileView, setMobileView] = useState('list') // 'list' | 'detail'
  const [friendFilter, setFriendFilter] = useState('')

  // Add Friend real search via GET /api/auth/search
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [sendingToId, setSendingToId] = useState('')

  const selectTab = (tabId) => {
    onTabChange?.(tabId)
    setMobileView('detail')
    if (tabId === 'incoming' || tabId === 'outgoing') {
      onRefreshRequests?.()
    }
  }

  const handleSearchUsers = async (e) => {
    e.preventDefault()
    const q = searchQuery.trim().replace(/^@/, '')
    if (!q) return
    setSearchLoading(true)
    setSearchError('')
    try {
      const res = await authApi.searchUsers(q)
      const list = Array.isArray(res?.users) ? res.users : Array.isArray(res) ? res : []
      setSearchResults(list.filter((u) => !isSameId(u.id, currentUser?.id)))
    } catch (err) {
      setSearchError(err.message || 'Không thể tìm kiếm người dùng')
    } finally {
      setSearchLoading(false)
    }
  }

  const handleSendReq = async (userId) => {
    setSendingToId(String(userId))
    try {
      await onSendFriendRequest(userId)
    } finally {
      setSendingToId('')
    }
  }

  const isAlreadyFriend = (uid) => friends.some((f) => isSameId(f.id, uid))
  const isAlreadySent = (uid) =>
    sentFriendRequests.some((r) => isSameId(r.friend_id || r.id, uid))

  const navItems = [
    { id: 'friends', label: t.fcFriends, icon: Users, count: friends.length },
    {
      id: 'incoming',
      label: t.fcIncoming,
      icon: Inbox,
      count: friendRequests.length,
      alert: friendRequests.length > 0,
    },
    { id: 'outgoing', label: t.fcOutgoing, icon: Send, count: sentFriendRequests.length },
    { id: 'add', label: t.fcAdd, icon: UserPlus },
  ]

  const currentTabMeta = navItems.find((n) => n.id === activeTab) || navItems[0]

  const filteredFriends = friends.filter((f) => {
    const q = friendFilter.trim().toLowerCase()
    if (!q) return true
    return (
      getFriendName(f).toLowerCase().includes(q) ||
      String(f.username || '').toLowerCase().includes(q)
    )
  })

  return (
    <div
      className={`cc-workspace ${
        mobileView === 'detail' ? 'mobile-stacked-detail' : 'mobile-stacked-list'
      }`}
    >
      <aside className="cc-workspace-subnav">
        <div className="cc-workspace-subnav-header">
          <h1>{t.friendCenter}</h1>
        </div>
        <div className="cc-subnav-list">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                className={`cc-subnav-item ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => selectTab(item.id)}
              >
                <span className="cc-subnav-item-left">
                  <Icon size={18} strokeWidth={1.85} />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className={`cc-count-chip ${item.alert ? 'alert' : ''}`}>
                    {item.count}
                  </span>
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
            <span>{t.friendCenter}</span>
          </button>
        </div>

        <div className="cc-workspace-inner">
          <div className="cc-workspace-header">
            <h2>{currentTabMeta.label}</h2>
            <p>{t.friendCenterSub}</p>
          </div>

          {activeTab === 'friends' && (
            <>
              <div className="cc-field">
                <input
                  type="search"
                  value={friendFilter}
                  onChange={(e) => setFriendFilter(e.target.value)}
                  placeholder={t.filterFriends}
                />
              </div>

              {filteredFriends.length === 0 ? (
                <div className="cc-state-box">
                  <h3>{t.noFriends}</h3>
                  <p>{t.noFriendsDesc}</p>
                  <button
                    type="button"
                    className="cc-btn cc-btn-primary cc-btn-sm"
                    onClick={() => selectTab('add')}
                  >
                    <UserPlus size={15} strokeWidth={1.85} />
                    <span>{t.fcAdd}</span>
                  </button>
                </div>
              ) : (
                <div className="cc-entity-list">
                  {filteredFriends.map((friend) => {
                    const name = getFriendName(friend)
                    return (
                      <div key={friend.id} className="cc-entity-row">
                        <div className="cc-entity-left">
                          <div className="tg-avatar sm">
                            {friend.avatar_url ? (
                              <img src={friend.avatar_url} alt="" className="avatar-img" />
                            ) : (
                              (name || 'U').charAt(0).toUpperCase()
                            )}
                          </div>
                          <div className="cc-entity-meta">
                            <div className="cc-entity-name">{name}</div>
                            <div className="cc-entity-sub">
                              @{friend.username} • {friend.is_online ? t.online : t.offline}
                            </div>
                          </div>
                        </div>
                        <div className="cc-entity-actions">
                          <button
                            type="button"
                            className="cc-btn cc-btn-primary cc-btn-sm"
                            onClick={() => onOpenChat(friend)}
                          >
                            <MessageSquare size={14} strokeWidth={1.85} />
                            <span>{t.messageBtn}</span>
                          </button>
                          <button
                            type="button"
                            className="cc-btn cc-btn-danger cc-btn-sm"
                            onClick={() => onBlockUser(friend)}
                          >
                            <Ban size={14} strokeWidth={1.85} />
                            <span>{t.blockUser}</span>
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'incoming' && (
            friendRequests.length === 0 ? (
              <div className="cc-state-box">
                <h3>{t.noIncoming}</h3>
                <p>{t.noIncomingDesc}</p>
              </div>
            ) : (
              <div className="cc-entity-list">
                {friendRequests.map((req) => {
                  const name = req.display_name || req.username || 'User'
                  return (
                    <div key={req.id} className="cc-entity-row">
                      <div className="cc-entity-left">
                        <div className="tg-avatar sm">
                          {req.avatar_url ? (
                            <img src={req.avatar_url} alt="" className="avatar-img" />
                          ) : (
                            name.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="cc-entity-meta">
                          <div className="cc-entity-name">{name}</div>
                          <div className="cc-entity-sub">
                            @{req.username}
                            {req.bio ? ` • ${req.bio}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="cc-entity-actions">
                        <button
                          type="button"
                          className="cc-btn cc-btn-primary cc-btn-sm"
                          onClick={() => onAcceptRequest(req.id)}
                        >
                          {t.accept}
                        </button>
                        <button
                          type="button"
                          className="cc-btn cc-btn-secondary cc-btn-sm"
                          onClick={() => onRejectRequest(req.id)}
                        >
                          {t.reject}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          )}

          {activeTab === 'outgoing' && (
            sentFriendRequests.length === 0 ? (
              <div className="cc-state-box">
                <h3>{t.noOutgoing}</h3>
                <p>{t.noOutgoingDesc}</p>
              </div>
            ) : (
              <div className="cc-entity-list">
                {sentFriendRequests.map((req) => {
                  const name = req.display_name || req.username || 'User'
                  return (
                    <div key={req.id} className="cc-entity-row">
                      <div className="cc-entity-left">
                        <div className="tg-avatar sm">
                          {req.avatar_url ? (
                            <img src={req.avatar_url} alt="" className="avatar-img" />
                          ) : (
                            name.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="cc-entity-meta">
                          <div className="cc-entity-name">{name}</div>
                          <div className="cc-entity-sub">
                            @{req.username} • {t.requestPending}
                          </div>
                        </div>
                      </div>
                      <div className="cc-entity-actions">
                        <button
                          type="button"
                          className="cc-btn cc-btn-secondary cc-btn-sm"
                          onClick={() => onCancelSentRequest(req.id)}
                        >
                          {t.revoke}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          )}

          {activeTab === 'add' && (
            <div className="cc-section-card">
              <form
                onSubmit={handleSearchUsers}
                style={{ display: 'flex', gap: 10, alignItems: 'center' }}
              >
                <div className="cc-field" style={{ flex: 1 }}>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.searchUserPlaceholder}
                  />
                </div>
                <button
                  type="submit"
                  className="cc-btn cc-btn-primary"
                  disabled={searchLoading || !searchQuery.trim()}
                >
                  <Search size={15} strokeWidth={1.85} />
                  <span>{searchLoading ? '...' : t.searchBtn}</span>
                </button>
              </form>

              {searchError && <div className="cc-inline-alert error">{searchError}</div>}

              {searchResults.length > 0 && (
                <div className="cc-entity-list">
                  {searchResults.map((user) => {
                    const name = user.display_name || user.username || 'User'
                    const already = isAlreadyFriend(user.id)
                    const sent = isAlreadySent(user.id)
                    return (
                      <div key={user.id} className="cc-entity-row">
                        <div className="cc-entity-left">
                          <div className="tg-avatar sm">
                            {user.avatar_url ? (
                              <img src={user.avatar_url} alt="" className="avatar-img" />
                            ) : (
                              name.charAt(0).toUpperCase()
                            )}
                          </div>
                          <div className="cc-entity-meta">
                            <div className="cc-entity-name">{name}</div>
                            <div className="cc-entity-sub">@{user.username}</div>
                          </div>
                        </div>
                        <div className="cc-entity-actions">
                          {already ? (
                            <button
                              type="button"
                              className="cc-btn cc-btn-secondary cc-btn-sm"
                              onClick={() => onOpenChat(user)}
                            >
                              {t.alreadyFriend}
                            </button>
                          ) : sent ? (
                            <span className="cc-count-chip">{t.requestPending}</span>
                          ) : (
                            <button
                              type="button"
                              className="cc-btn cc-btn-primary cc-btn-sm"
                              disabled={sendingToId === String(user.id)}
                              onClick={() => handleSendReq(user.id)}
                            >
                              <UserPlus size={14} strokeWidth={1.85} />
                              <span>{t.sendRequest}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
