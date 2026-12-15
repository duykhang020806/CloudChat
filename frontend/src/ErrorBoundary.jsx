import React from 'react'
import { AlertTriangle } from 'lucide-react'

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error in chat area:', error, errorInfo)
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
    if (this.props.onReset) {
      this.props.onReset()
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            padding: 32,
            textAlign: 'center',
            background: 'var(--cc-bg, #101116)',
            color: 'var(--cc-text, #F1F3FA)',
          }}
        >
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 12,
              background: 'var(--cc-danger-muted, rgba(239, 100, 97, 0.14))',
              color: 'var(--cc-danger, #EF6461)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 16,
            }}
          >
            <AlertTriangle size={24} strokeWidth={1.85} />
          </div>
          <h3 style={{ fontSize: 17, fontWeight: 600, marginBottom: 8 }}>
            Không thể tải cuộc trò chuyện này
          </h3>
          <p style={{ fontSize: 13.5, color: 'var(--cc-text-secondary, #949CAF)', maxWidth: 420, marginBottom: 20 }}>
            Đã xảy ra sự cố khi hiển thị tin nhắn. Bạn hãy bấm thử lại hoặc chọn một đoạn chat khác.
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="primary-button"
          >
            Thử lại
          </button>
        </div>
      )
    }

    return this.props.children
  }
}
export default ErrorBoundary
