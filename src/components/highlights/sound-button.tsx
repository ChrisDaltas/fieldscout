import { Button, type ButtonProps } from '@/components/ui/button'

/** Drawn to the app icon set's 16×16 filled spec (`ui/icon.tsx`). */
const SPEAKER = 'M1.5 5.5H4L8 2v12l-4-3.5H1.5z'
const WAVES = 'M9.7 5.1l.9-1a5.2 5.2 0 0 1 0 7.8l-.9-1a3.9 3.9 0 0 0 0-5.8zM11.9 2.8l.9-1a8.3 8.3 0 0 1 0 12.4l-.9-1a7 7 0 0 0 0-10.4z'
const CROSS = 'M14.6 6.3l-.9-.9-1.7 1.7-1.7-1.7-.9.9L11.1 8l-1.7 1.7.9.9L12 8.9l1.7 1.7.9-.9L12.9 8z'

/** Mute / Unmute. With `label` it says so in words too. */
export function SoundButton({ muted, label = false, ...props }: { muted: boolean; label?: boolean } & Omit<ButtonProps, 'children'>) {
  const text = muted ? 'Unmute' : 'Mute'
  return (
    <Button aria-label={text} title={text} {...props}>
      <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d={SPEAKER} />
        <path d={muted ? CROSS : WAVES} />
      </svg>
      {label && text}
    </Button>
  )
}
