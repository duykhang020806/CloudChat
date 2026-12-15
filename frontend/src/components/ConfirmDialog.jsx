export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  danger = true,
  busy = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null

  return (
    <div className="modal-overlay" onClick={busy ? undefined : onCancel}>
      <div
        className="cc-confirm-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cc-confirm-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="cc-confirm-title">{title}</h3>
        <p>{description}</p>
        <div className="cc-confirm-actions">
          <button
            type="button"
            className="cc-btn cc-btn-secondary cc-btn-sm"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`cc-btn ${danger ? 'cc-btn-danger-solid' : 'cc-btn-primary'} cc-btn-sm`}
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
