import { useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Button({ variant = 'primary', size = 'default', className = '', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'outline' | 'ghost' | 'destructive'; size?: 'default' | 'sm' | 'icon' }) {
  return <button className={`ui-button button-${variant} button-${size} ${className}`} {...props} />
}
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className="ui-input" {...props} />
}
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={'ui-card ' + className}>{children}</section>
}
export function CardHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="card-header"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</div>
}
export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'success' | 'warning' }) {
  return <span className={'ui-badge badge-' + tone}>{children}</span>
}
export function Dialog({ open, onClose, title, description, children }: {
  open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (open && el && !el.open) el.showModal()
    if (!open && el?.open) el.close()
  }, [open])
  return <dialog ref={ref} className="ui-dialog" aria-label={title} onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="dialog-head"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      <Button type="button" variant="ghost" size="icon" aria-label="关闭" onClick={onClose}><X size={16} /></Button></div>
    <div className="dialog-body">{children}</div>
  </dialog>
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="ui-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}
export function Empty({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <div className="empty-state"><div className="empty-symbol">＋</div><h3>{title}</h3><p>{description}</p>{children}</div>
}
export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return <div className="ui-tabs" role="group">{options.map(o => <button key={o.value} type="button" aria-pressed={value === o.value}
    onClick={() => onChange(o.value)}>{o.label}</button>)}</div>
}
