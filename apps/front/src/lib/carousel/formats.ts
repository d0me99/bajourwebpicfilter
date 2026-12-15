// The social formats every slide tool offers: Instagram post 4:5 (the default), post 3:4 (the
// profile grid's shape since 2025), square, and story 9:16. One list, so the tools do not drift.

export type SocialFormatId = '45' | '34' | '11' | '916'

export interface SocialFormat {
  id: SocialFormatId
  label: string
  w: number
  h: number
}

export const SOCIAL_FORMATS: SocialFormat[] = [
  { id: '45', label: 'Post 4:5', w: 1080, h: 1350 },
  { id: '34', label: 'Post 3:4', w: 1080, h: 1440 },
  { id: '11', label: 'Quadrat 1:1', w: 1080, h: 1080 },
  { id: '916', label: 'Story 9:16', w: 1080, h: 1920 }
]

export function socialFormat(id: string | null | undefined): SocialFormat {
  return SOCIAL_FORMATS.find((f) => f.id === id) ?? (SOCIAL_FORMATS[0] as SocialFormat)
}

export interface Inset {
  top: number
  bottom: number
}

/**
 * Where text and logo must keep out: a story's top 250 px (progress bar, profile) and bottom
 * 340 px (reply field), scaled; nothing on a post. The background still fills the whole frame.
 */
export function formatInset(w: number, h: number): Inset {
  if (h / w < 1.7) return { top: 0, bottom: 0 }
  return { top: Math.round((250 / 1920) * h), bottom: Math.round((340 / 1920) * h) }
}

/** «-story» or «-quadrat» in a file name; nothing for the default 4:5. */
export function formatSuffix(id: SocialFormatId): string {
  return id === '45' ? '' : id === '916' ? '-story' : id === '11' ? '-quadrat' : '-3x4'
}
