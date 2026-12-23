import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'

type Placement = { left: number; width: number; top?: number; bottom?: number; maxHeight: number; side: 'top' | 'bottom' }
type Ref = { readonly current: HTMLElement | null }

function placementFor(anchor: HTMLElement, floating: HTMLElement | null, widthOption: number | undefined, estimateHeight: number, maxHeightOption?: number): Placement {
  const rect = anchor.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight
  const margin = 8, gap = 5
  const width = Math.max(80, Math.min(widthOption ?? rect.width, vw - margin * 2))
  const left = Math.max(margin, Math.min(rect.left, vw - width - margin))
  const below = vh - rect.bottom - margin - gap, above = rect.top - margin - gap
  const measured = floating?.offsetHeight || estimateHeight
  // Floating panels use fixed positioning in a body portal, so they never add to document height.
  const side: Placement['side'] = below >= measured || below >= above ? 'bottom' : 'top'
  const available = Math.max(90, side === 'bottom' ? below : above)
  const maxHeight = Math.min(available, maxHeightOption ?? available)
  return side === 'bottom' ? { left, width, top: rect.bottom + gap, maxHeight, side }
    : { left, width, bottom: vh - rect.top + gap, maxHeight, side }
}

function samePlacement(a: Placement, b: Placement) {
  return a.left === b.left && a.width === b.width && a.maxHeight === b.maxHeight && a.side === b.side
    && a.top === b.top && a.bottom === b.bottom
}

function useFloatingPosition(open: boolean, anchor: Ref, floating: Ref, widthOption: number | undefined, estimateHeight: number, maxHeightOption?: number) {
  const [position, setPosition] = useState<Placement | null>(null)
  const measure = useCallback(() => {
    const element = anchor.current
    if (!element) return
    const next = placementFor(element, floating.current, widthOption, estimateHeight, maxHeightOption)
    setPosition(previous => previous && samePlacement(previous, next) ? previous : next)
  }, [anchor, floating, widthOption, estimateHeight, maxHeightOption])
  useEffect(() => {
    if (!open) return
    const onScroll = (event: Event) => {
      if (floating.current?.contains(event.target as Node)) return
      measure()
    }
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', onScroll, true)
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', onScroll, true) }
  }, [open, measure, floating])
  return { position, measure }
}

export function Select<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void
}) {
  const id = useId(), root = useRef<HTMLSpanElement>(null), menu = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false), [active, setActive] = useState(0)
  const selected = options.findIndex(o => o.value === value)
  const estimateHeight = Math.min(240, options.length * 36 + 12)
  const { position, measure } = useFloatingPosition(open, root, menu, undefined, estimateHeight, 240)
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      const target = e.target as Node
      if (!root.current?.contains(target) && !menu.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  function openMenu() {
    setActive(Math.max(0, selected)); measure(); setOpen(true)
  }
  function choose(i: number) {
    if (options[i]) onChange(options[i].value)
    setOpen(false)
  }
  return <span className="select-root" ref={root} onBlur={e => {
    if (!open) return
    const next = e.relatedTarget as Node | null
    if (!e.currentTarget.contains(next) && !menu.current?.contains(next)) setOpen(false)
  }}>
    <button type="button" className="select-trigger" role="combobox" aria-label={label}
      aria-expanded={open} aria-controls={id} aria-haspopup="listbox"
      aria-activedescendant={open ? id + '-' + active : undefined}
      onClick={() => { if (open) setOpen(false); else openMenu() }}
      onKeyDown={e => {
        if (e.key === 'Escape') { if (open) { e.preventDefault(); e.stopPropagation(); setOpen(false) } }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          if (!open) openMenu()
          else setActive(i => Math.max(0, Math.min(options.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))))
        } else if (open && (e.key === 'Home' || e.key === 'End')) {
          e.preventDefault(); setActive(e.key === 'Home' ? 0 : options.length - 1)
        } else if (open && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); choose(active) }
      }}>
      {options[selected]?.label || '请选择'}<ChevronDown size={16} className={open ? 'select-chevron open' : 'select-chevron'} />
    </button>
    {open && position && createPortal(<span ref={menu} className="select-menu" id={id} role="listbox" aria-label={label} data-side={position.side}
      style={{ left: position.left, width: position.width, maxHeight: position.maxHeight, ...(position.side === 'top' ? { bottom: position.bottom } : { top: position.top }) }}>
      {options.map((o, i) => <span key={o.value} id={id + '-' + i} role="option" aria-selected={o.value === value}
        className={'select-option ' + (i === active ? 'active' : '')}
        onMouseDown={e => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => choose(i)}>
        {o.label}{o.value === value && <Check size={15} />}</span>)}
    </span>, document.body)}
  </span>
}

const cycleDays = Array.from({ length: 31 }, (_, i) => i + 1)
const calendarMonths = Array.from({ length: 12 }, (_, i) => i + 1)
const fallbackYear = new Date().getFullYear()

function useDismiss(open: boolean, setOpen: (open: boolean) => void) {
  const root = useRef<HTMLSpanElement>(null), popover = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => {
      const target = event.target as Node
      if (!root.current?.contains(target) && !popover.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open, setOpen])
  return { root, popover }
}

export function CycleDayPicker({ value, onChange, label = '每月收入日' }: {
  value: number; onChange: (value: number) => void; label?: string
}) {
  const id = useId(), trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false), { root, popover } = useDismiss(open, setOpen)
  const { position, measure } = useFloatingPosition(open, trigger, popover, 296, 316)
  function choose(day: number) {
    onChange(day); setOpen(false); trigger.current?.focus()
  }
  function close() {
    setOpen(false); trigger.current?.focus()
  }
  function toggle() {
    if (open) { setOpen(false); return }
    measure(); setOpen(true)
  }
  return <span className="picker-root" ref={root} onKeyDown={e => {
    if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
  }}>
    <button ref={trigger} type="button" className="picker-trigger" aria-label={`${label}：每月 ${value} 日`}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={toggle}>
      <Calendar size={16} className="picker-icon" aria-hidden="true" />
      <span className="picker-value">每月 {value} 日</span>
      <ChevronDown size={16} className={open ? 'select-chevron open' : 'select-chevron'} aria-hidden="true" />
    </button>
    {open && position && createPortal(<span ref={popover} className="picker-popover cycle-day-popover" id={id} role="dialog" aria-label="选择每月收入日" data-side={position.side}
      style={{ left: position.left, width: position.width, maxHeight: position.maxHeight, ...(position.side === 'top' ? { bottom: position.bottom } : { top: position.top }) }}>
      <span className="picker-title">每月收入日</span>
      <span className="picker-subtitle">选择每月固定入账的日期</span>
      <span className="cycle-day-grid" role="group" aria-label="选择每月几号">
        {cycleDays.map(day => <button key={day} type="button" aria-label={`每月 ${day} 日`} aria-pressed={day === value}
          className={'cycle-day' + (day === value ? ' selected' : '')} onClick={() => choose(day)}>{day}</button>)}
      </span>
      <span className="picker-note">短月按当月最后一天计算，例如 31 日在 2 月按 28 日或 29 日处理。</span>
    </span>, document.body)}
  </span>
}

function monthLabel(month: string) {
  const [year, value] = month.split('-')
  return `${year}年${Number(value)}月`
}

export function MonthPicker({ value, onChange, months, label = '筛选月份' }: {
  value: string; onChange: (value: string) => void; months: readonly string[]; label?: string
}) {
  const id = useId(), trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false), { root, popover } = useDismiss(open, setOpen)
  const { position, measure } = useFloatingPosition(open, trigger, popover, 296, 276)
  const available = new Set(months)
  const selectedYear = value ? Number(value.slice(0, 4)) : null
  const years = Array.from(new Set([...months.map(m => Number(m.slice(0, 4))), ...(selectedYear ? [selectedYear] : [])]))
    .filter(Number.isInteger).sort((a, b) => a - b)
  const latestYear = years.length ? years[years.length - 1] : fallbackYear
  const [calendarYear, setCalendarYear] = useState<number | null>(null)
  const year = calendarYear ?? selectedYear ?? latestYear
  const index = years.indexOf(year)
  const canGoBack = index > 0, canGoForward = index >= 0 && index < years.length - 1
  function toggle() {
    if (open) { setOpen(false); return }
    setCalendarYear(selectedYear ?? latestYear)
    measure(); setOpen(true)
  }
  function choose(month: string) {
    if (!available.has(month)) return
    onChange(month); setOpen(false); trigger.current?.focus()
  }
  function clear() {
    onChange(''); setOpen(false); trigger.current?.focus()
  }
  function close() {
    setOpen(false); trigger.current?.focus()
  }
  return <span className="picker-root" ref={root} onKeyDown={e => {
    if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
  }}>
    <button ref={trigger} type="button" className="picker-trigger" aria-label={`${label}：${value ? monthLabel(value) : '全部月份'}`}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={toggle}>
      <Calendar size={16} className="picker-icon" aria-hidden="true" />
      <span className={'picker-value' + (value ? '' : ' placeholder')}>{value ? monthLabel(value) : '全部月份'}</span>
      <ChevronDown size={16} className={open ? 'select-chevron open' : 'select-chevron'} aria-hidden="true" />
    </button>
    {open && position && createPortal(<span ref={popover} className="picker-popover month-popover" id={id} role="dialog" aria-label="选择筛选月份" data-side={position.side}
      style={{ left: position.left, width: position.width, maxHeight: position.maxHeight, ...(position.side === 'top' ? { bottom: position.bottom } : { top: position.top }) }}>
      <span className="picker-month-head">
        <button type="button" className="picker-nav" aria-label="上一年" disabled={!canGoBack} onClick={() => setCalendarYear(years[index - 1])}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <strong>{year}年</strong>
        <button type="button" className="picker-nav" aria-label="下一年" disabled={!canGoForward} onClick={() => setCalendarYear(years[index + 1])}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </span>
      <span className="month-grid" role="group" aria-label={`${year}年可选月份`}>
        {calendarMonths.map(month => {
          const key = `${year}-${String(month).padStart(2, '0')}`, enabled = available.has(key)
          return <button key={month} type="button" className={'month-cell' + (value === key ? ' selected' : '')} disabled={!enabled}
            aria-pressed={value === key} aria-label={`${year}年${month}月`} onClick={() => choose(key)}>{month}月</button>
        })}
      </span>
      <span className="picker-foot">
        <button type="button" className="picker-clear" disabled={!value} onClick={clear}>查看全部月份</button>
        <span>灰色月份暂无记录</span>
      </span>
    </span>, document.body)}
  </span>
}
