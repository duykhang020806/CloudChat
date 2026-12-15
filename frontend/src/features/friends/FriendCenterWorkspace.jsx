import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Ban,
  Camera,
  Download,
  Inbox,
  MessageSquare,
  QrCode,
  Search,
  Send,
  Upload,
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
  showToast,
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

  // QR Connect (client-side qrcode + jsqr -> GET /api/auth/search -> POST /api/friends/request)
  const [qrImageUrl, setQrImageUrl] = useState('')
  const [qrScanError, setQrScanError] = useState('')
  const [qrScannedUser, setQrScannedUser] = useState(null)
  const [qrBusy, setQrBusy] = useState(false)
  const [cameraActive, setCameraActive] = useState(false)
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const scanRafRef = useRef(0)

  // Generate personal QR card locally with qrcode library
  useEffect(() => {
    let cancelled = false
    if (activeTab !== 'qr' || !currentUser?.username) return
    import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(`cloudchat:user:${currentUser.username}`, {
          width: 320,
          margin: 2,
          color: { dark: '#111827', light: '#ffffff' },
        })
      )
      .then((url) => {
        if (!cancelled) setQrImageUrl(url)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [activeTab, currentUser?.username])

  // Stop camera stream on unmount
  const stopCameraTracks = () => {
    if (scanRafRef.current) {
      cancelAnimationFrame(scanRafRef.current)
      scanRafRef.current = 0
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop())
      streamRef.current = null
    }
  }

  const stopCamera = () => {
    stopCameraTracks()
    setCameraActive(false)
  }

  useEffect(() => {
    return () => stopCameraTracks()
  }, [])

  const selectTab = (tabId) => {
    if (tabId !== 'qr' && cameraActive) stopCamera()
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

  const resolveQrPayload = async (rawText) => {
    const clean = String(rawText || '').trim()
    const username = clean.replace(/^cloudchat:user:/i, '').replace(/^@/, '').trim()
    if (!username) {
      setQrScanError('Mã QR không chứa tên người dùng CloudChat hợp lệ')
      return
    }
    setQrBusy(true)
    setQrScanError('')
    try {
      const res = await authApi.searchUsers(username)
      const list = Array.isArray(res?.users) ? res.users : Array.isArray(res) ? res : []
      const matched =
        list.find((u) => String(u.username || '').toLowerCase() === username.toLowerCase()) ||
        list[0]
      if (!matched || isSameId(matched.id, currentUser?.id)) {
        setQrScanError(`Không tìm thấy tài khoản @${username}`)
        setQrScannedUser(null)
      } else {
        setQrScannedUser(matched)
      }
    } catch (err) {
      setQrScanError(err.message || 'Không thể tra cứu tài khoản từ mã QR')
    } finally {
      setQrBusy(false)
    }
  }

  const handleQrFileUpload = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setQrBusy(true)
    setQrScanError('')
    try {
      const [{ default: jsQR }, bitmap] = await Promise.all([
        import('jsqr'),
        createImageBitmap(file),
      ])
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const decoded = jsQR(imgData.data, imgData.width, imgData.height)
      if (!decoded?.data) {
        setQrScanError('Không đọc được mã QR từ ảnh đã chọn')
      } else {
        await resolveQrPayload(decoded.data)
      }
    } catch (err) {
      setQrScanError(err.message || 'Lỗi đọc ảnh mã QR')
    } finally {
      setQrBusy(false)
    }
  }

  const handleStartCamera = async () => {
    setQrScanError('')
    try {
      const [{ default: jsQR }, stream] = await Promise.all([
        import('jsqr'),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }),
      ])
      streamRef.current = stream
      setCameraActive(true)
      requestAnimationFrame(() => {
        if (!videoRef.current) return
        videoRef.current.srcObject = stream
        videoRef.current.play().catch(() => {})
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        const tick = () => {
          const video = videoRef.current
          if (!video || !streamRef.current) return
          if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            canvas.width = video.videoWidth
            canvas.height = video.videoHeight
            ctx.drawImage(video, 0, 0)
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
            const decoded = jsQR(imgData.data, imgData.width, imgData.height)
            if (decoded?.data) {
              stopCamera()
              resolveQrPayload(decoded.data)
              return
            }
          }
          scanRafRef.current = requestAnimationFrame(tick)
        }
        scanRafRef.current = requestAnimationFrame(tick)
      })
    } catch (err) {
      setQrScanError(err.message || 'Không thể mở camera trên thiết bị này')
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
    { id: 'qr', label: t.fcQr, icon: QrCode },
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

          {activeTab === 'qr' && (
            <div className="cc-profile-grid">
              <div className="cc-section-card" style={{ alignItems: 'center', textAlign: 'center' }}>
                <strong>{currentUser?.display_name || currentUser?.username}</strong>
                <span className="cc-entity-sub">@{currentUser?.username}</span>
                <div className="cc-qr-preview-box">
                  {qrImageUrl ? <img src={qrImageUrl} alt="CloudChat QR" /> : <QrCode size={48} />}
                </div>
                <p className="cc-entity-sub" style={{ margin: 0, whiteSpace: 'normal' }}>
                  {t.qrCardHint}
                </p>
                {qrImageUrl && (
                  <a
                    href={qrImageUrl}
                    download={`cloudchat-qr-${currentUser?.username || 'user'}.png`}
                    className="cc-btn cc-btn-secondary cc-btn-sm"
                    onClick={() => showToast?.('Đã tải thẻ mã QR')}
                  >
                    <Download size={14} strokeWidth={1.85} />
                    <span>{t.qrDownload}</span>
                  </a>
                )}
              </div>

              <div className="cc-section-card">
                <strong style={{ fontSize: 15 }}>{t.qrScanTitle}</strong>
                <p className="cc-entity-sub" style={{ margin: 0, whiteSpace: 'normal' }}>
                  {t.qrScanDesc}
                </p>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {!cameraActive ? (
                    <button
                      type="button"
                      className="cc-btn cc-btn-primary cc-btn-sm"
                      onClick={handleStartCamera}
                      disabled={qrBusy}
                    >
                      <Camera size={15} strokeWidth={1.85} />
                      <span>{t.qrCameraStart}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="cc-btn cc-btn-danger cc-btn-sm"
                      onClick={stopCamera}
                    >
                      <span>{t.qrCameraStop}</span>
                    </button>
                  )}

                  <label className="cc-btn cc-btn-secondary cc-btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={15} strokeWidth={1.85} />
                    <span>{t.qrUploadBtn}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrFileUpload}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>

                {cameraActive && (
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    style={{
                      width: '100%',
                      maxHeight: 240,
                      borderRadius: 10,
                      background: '#000',
                      objectFit: 'cover',
                    }}
                  />
                )}

                {qrScanError && <div className="cc-inline-alert error">{qrScanError}</div>}

                {qrScannedUser && (
                  <div className="cc-entity-row">
                    <div className="cc-entity-left">
                      <div className="tg-avatar sm">
                        {qrScannedUser.avatar_url ? (
                          <img src={qrScannedUser.avatar_url} alt="" className="avatar-img" />
                        ) : (
                          (qrScannedUser.display_name || qrScannedUser.username || 'U')
                            .charAt(0)
                            .toUpperCase()
                        )}
                      </div>
                      <div className="cc-entity-meta">
                        <div className="cc-entity-name">
                          {qrScannedUser.display_name || qrScannedUser.username}
                        </div>
                        <div className="cc-entity-sub">@{qrScannedUser.username}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="cc-btn cc-btn-primary cc-btn-sm"
                      disabled={isAlreadyFriend(qrScannedUser.id) || isAlreadySent(qrScannedUser.id)}
                      onClick={() => handleSendReq(qrScannedUser.id)}
                    >
                      {isAlreadyFriend(qrScannedUser.id)
                        ? t.alreadyFriend
                        : isAlreadySent(qrScannedUser.id)
                          ? t.requestPending
                          : t.sendRequest}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
