import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { accountKeys } from './account-series'
import { cardFrostValue, type AccountProfile, type AccountProfiles } from './types'

export const cardPresets = ['/cards/placeholder-daily.svg', '/cards/placeholder-backup.svg', '/cards/placeholder-savings.svg']
export function cardImage(profile: AccountProfile, index: number) {
  return profile.image || (profile.useDefaultArt === false ? null : cardPresets[index])
}

export async function imageThemeColor(source: string): Promise<string> {
  const image = new Image()
  image.src = source
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = 48; canvas.height = 28
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法读取卡面颜色')
  ctx.drawImage(image, 0, 0, 48, 28)
  const pixels = ctx.getImageData(0, 0, 48, 28).data
  const bins = new Map<string, { weight: number; r: number; g: number; b: number }>()
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
    const high = Math.max(r, g, b), low = Math.min(r, g, b)
    const brightness = (high + low) / 2
    const weight = (0.25 + (high - low) / 255) * (brightness < 18 || brightness > 240 ? 0.12 : 1)
    const key = [r, g, b].map(v => Math.floor(v / 32)).join(',')
    const bin = bins.get(key) || { weight: 0, r: 0, g: 0, b: 0 }
    bin.weight += weight; bin.r += r * weight; bin.g += g * weight; bin.b += b * weight
    bins.set(key, bin)
  }
  const best = [...bins.values()].sort((a, b) => b.weight - a.weight)[0]
  if (!best) throw new Error('卡面没有可识别的颜色')
  return '#' + [best.r, best.g, best.b].map(v => Math.round(v / best.weight).toString(16).padStart(2, '0')).join('')
}

export function AccountTheme({ profiles, frost, children }: { profiles: AccountProfiles; frost?: number; children: ReactNode }) {
  const [derived, setDerived] = useState<Record<string, string>>({})
  const sources = accountKeys.map((k, i) => profiles[k].themeColor ? null : cardImage(profiles[k], i))
  const signature = JSON.stringify(sources)
  useEffect(() => {
    let active = true
    const images = JSON.parse(signature) as (string | null)[]
    void Promise.all(images.map(src => src ? imageThemeColor(src).catch(() => '') : Promise.resolve('')))
      .then(colors => { if (active) setDerived(Object.fromEntries(images.flatMap((src, i) => src && colors[i] ? [[src, colors[i]]] : []))) })
    return () => { active = false }
  }, [signature])
  const style: Record<string, string> = {}
  accountKeys.forEach((k, i) => {
    const image = cardImage(profiles[k], i)
    const color = profiles[k].themeColor || (image && derived[image])
    if (color) style['--card-' + (i + 1)] = color
  })
  style['--card-frost'] = cardFrostValue(frost) + 'px'
  return <div className="account-theme" style={style as CSSProperties}>{children}</div>
}
