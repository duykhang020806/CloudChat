import { useEffect, useState } from 'react'
import { Camera, QrCode } from 'lucide-react'

export function ProfileWorkspace({
  currentUser,
  displayName,
  setDisplayName,
  bio,
  setBio,
  avatarUrl,
  gender,
  setGender,
  dobValue,
  onDobChange,
  onAvatarFileSelect,
  onSubmitProfile,
  profileSaving,
  profileError,
  profileSuccess,
  t,
}) {
  const [qrUrl, setQrUrl] = useState('')

  useEffect(() => {
    let cancelled = false
    if (!currentUser?.username) return
    import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(`cloudchat:user:${currentUser.username}`, {
          width: 280,
          margin: 2,
          color: { dark: '#111827', light: '#ffffff' },
        })
      )
      .then((url) => {
        if (!cancelled) setQrUrl(url)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [currentUser?.username])

  const shownAvatar = avatarUrl || currentUser?.avatar_url
  const shownName = displayName || currentUser?.display_name || currentUser?.username || 'User'

  return (
    <div className="cc-workspace">
      <main className="cc-workspace-detail">
        <div className="cc-workspace-inner" style={{ maxWidth: 920 }}>
          <div className="cc-workspace-header">
            <h2>{t.profileTitle}</h2>
            <p>{t.profileSub}</p>
          </div>

          <div className="cc-profile-grid">
            {/* Left preview & QR */}
            <div className="cc-section-card" style={{ alignItems: 'center', textAlign: 'center' }}>
              <div className="tg-avatar lg" style={{ width: 84, height: 84, fontSize: 28 }}>
                {shownAvatar ? (
                  <img src={shownAvatar} alt="" className="avatar-img" />
                ) : (
                  shownName.charAt(0).toUpperCase()
                )}
              </div>
              <strong style={{ fontSize: 16 }}>{shownName}</strong>
              <span className="cc-entity-sub">@{currentUser?.username || 'user'}</span>
              {bio && (
                <p className="cc-entity-sub" style={{ margin: 0, whiteSpace: 'normal' }}>
                  {bio}
                </p>
              )}

              <label className="cc-btn cc-btn-secondary cc-btn-sm" style={{ cursor: 'pointer' }}>
                <Camera size={15} strokeWidth={1.85} />
                <span>{t.changeAvatar}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={onAvatarFileSelect}
                  style={{ display: 'none' }}
                />
              </label>

              <div className="cc-qr-preview-box" style={{ marginTop: 6 }}>
                {qrUrl ? <img src={qrUrl} alt="Personal QR" /> : <QrCode size={42} />}
              </div>
            </div>

            {/* Right inline edit form */}
            <form className="cc-section-card" onSubmit={onSubmitProfile}>
              {profileError && <div className="cc-inline-alert error">{profileError}</div>}
              {profileSuccess && <div className="cc-inline-alert success">{profileSuccess}</div>}

              <div className="cc-form-grid">
                <div className="cc-field">
                  <label htmlFor="cc-pf-name">{t.displayName}</label>
                  <input
                    id="cc-pf-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    maxLength={50}
                    required
                  />
                </div>

                <div className="cc-field">
                  <label htmlFor="cc-pf-username">{t.username}</label>
                  <input
                    id="cc-pf-username"
                    type="text"
                    value={`@${currentUser?.username || ''}`}
                    disabled
                  />
                </div>

                <div className="cc-field full">
                  <label htmlFor="cc-pf-email">{t.email}</label>
                  <input
                    id="cc-pf-email"
                    type="email"
                    value={currentUser?.email || ''}
                    disabled
                  />
                </div>

                <div className="cc-field full">
                  <label htmlFor="cc-pf-bio">{t.bio}</label>
                  <textarea
                    id="cc-pf-bio"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    maxLength={200}
                  />
                </div>

                <div className="cc-field">
                  <label htmlFor="cc-pf-gender">{t.gender}</label>
                  <select
                    id="cc-pf-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                  >
                    <option value="nam">{t.male}</option>
                    <option value="nu">{t.female}</option>
                  </select>
                </div>

                <div className="cc-field">
                  <label htmlFor="cc-pf-dob">{t.dob}</label>
                  <input
                    id="cc-pf-dob"
                    type="date"
                    value={dobValue}
                    onChange={(e) => onDobChange(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="submit"
                  className="cc-btn cc-btn-primary"
                  disabled={profileSaving}
                >
                  {profileSaving ? t.saving : t.saveProfile}
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  )
}
