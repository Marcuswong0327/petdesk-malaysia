import { useEffect } from 'react'

type ToastProps = {
  message: string
  onClose: () => void
}

export function Toast({ message, onClose }: ToastProps) {
  useEffect(() => {
    const t = setTimeout(onClose, 2800)
    return () => clearTimeout(t)
  }, [message, onClose])

  return (
    <div
      className="toast-enter"
      style={{
        position: 'fixed',
        bottom: 24,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 2000,
        background: '#134e4a',
        color: '#fff',
        padding: '12px 20px',
        borderRadius: 12,
        fontWeight: 700,
        fontSize: 13,
        boxShadow: '0 8px 28px rgba(0,0,0,0.2)',
        maxWidth: '90vw',
        textAlign: 'center',
      }}
    >
      {message}
    </div>
  )
}
