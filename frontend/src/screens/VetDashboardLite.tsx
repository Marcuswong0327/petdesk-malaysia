import { useRef, useState } from 'react'
import { api, type InboxItem } from '../api/client'
import { colors } from '../theme'

/** Lightweight clinic dashboard kept for dual-surface prototype */
export function VetDashboardLite({
  inbox,
  onUpdateStatus,
  onToast,
  onBack,
}: {
  inbox: InboxItem[]
  onUpdateStatus: (id: number, status: InboxItem['status']) => void | Promise<void>
  onToast: (msg: string) => void
  onBack: () => void
}) {
  const [selected, setSelected] = useState<number | null>(inbox[0]?.id ?? null)
  const [docs, setDocs] = useState<{ id: number; name: string; size: string; status: string }[]>([])
  const fileRef = useRef<HTMLInputElement>(null)
  const item = inbox.find((i) => i.id === selected)

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', fontFamily: "'Nunito', sans-serif", padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, color: colors.header }}>Clinic Inbox</h1>
          <p style={{ margin: '4px 0 0', color: '#64748b' }}>Pre-arrival requests</p>
        </div>
        <button type="button" onClick={onBack} style={{ border: `1px solid ${colors.border}`, borderRadius: 10, padding: '8px 14px', background: '#fff', fontWeight: 700, cursor: 'pointer' }}>
          📱 Pet Parent App
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 16 }}>
        <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${colors.border}`, overflow: 'hidden' }}>
          {inbox.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => {
                setSelected(row.id)
                void api.fetchClinicDocs(row.id).then((d) => setDocs(d)).catch(() => setDocs([]))
              }}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                padding: 14,
                border: 'none',
                borderBottom: `1px solid ${colors.border}`,
                background: selected === row.id ? '#f5f3ff' : '#fff',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              <strong>{row.pet}</strong> · {row.owner}
              <div style={{ fontSize: 13, color: '#64748b' }}>{row.symptoms}</div>
            </button>
          ))}
        </div>
        {item && (
          <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${colors.border}`, padding: 16 }}>
            <h2 style={{ marginTop: 0 }}>{item.pet}</h2>
            <p style={{ color: '#475569', lineHeight: 1.5 }}>{item.full}</p>
            <div
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={async (e) => {
                e.preventDefault()
                const created = await api.uploadClinicDocs(item.id, e.dataTransfer.files)
                setDocs((d) => [...created, ...d])
                onToast('Files uploaded')
              }}
              style={{ border: '2px dashed #c4b5fd', borderRadius: 12, padding: 20, textAlign: 'center', cursor: 'pointer', margin: '12px 0' }}
            >
              Drop or click to upload docs
            </div>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              onChange={async (e) => {
                if (!e.target.files?.length) return
                const created = await api.uploadClinicDocs(item.id, e.target.files)
                setDocs((d) => [...created, ...d])
                onToast('Files uploaded')
                e.target.value = ''
              }}
            />
            {docs.map((d) => (
              <div key={d.id} style={{ fontSize: 13, padding: '6px 0' }}>
                📄 {d.name} · {d.status}
              </div>
            ))}
            <button
              type="button"
              onClick={async () => {
                await onUpdateStatus(item.id, 'confirmed')
                onToast('Confirmed')
              }}
              style={{ width: '100%', marginTop: 12, border: 'none', borderRadius: 10, padding: 12, background: colors.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}
            >
              Confirm Appointment
            </button>
            <button
              type="button"
              onClick={async () => {
                const updated = await api.sendClinicDocs(item.id)
                setDocs(updated)
                onToast('Documents sent')
              }}
              style={{ width: '100%', marginTop: 8, border: `1px solid ${colors.primary}`, borderRadius: 10, padding: 10, background: '#fff', color: colors.primary, fontWeight: 700, cursor: 'pointer' }}
            >
              Send Documents
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
