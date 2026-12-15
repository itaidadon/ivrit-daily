import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/** The Back / Next buttons of a full-screen flow, pinned to the bottom of the screen. Fixed content stays above iOS 26
 *  Safari's floating toolbar (content in the page flow scrolls under it, where taps go to the toolbar instead). A spacer
 *  of the bar's height keeps the end of the page clear of it. */
export default function ActionBar({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null)
  const [h, setH] = useState(96)
  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const measure = () => setH(el.offsetHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <>
      <div aria-hidden style={{ height: h }} className="shrink-0" />
      <div ref={bar} className="fixed inset-x-0 bottom-0 z-30 bg-cream/95 backdrop-blur" data-testid="action-bar">
        <div className="mx-auto w-full max-w-md px-6 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">{children}</div>
      </div>
    </>
  )
}
