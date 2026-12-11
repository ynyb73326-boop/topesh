"use client"

import { useEffect } from "react"

/**
 * Publishes the on-screen keyboard height as `--keyboard-inset` on <html>.
 *
 * iOS Safari (and PWAs) overlay the keyboard on top of the layout viewport, so `fixed`
 * bottom sheets end up hidden behind it. Bottom sheets offset themselves by this variable
 * so they always sit right above the keyboard. On browsers that resize the layout viewport
 * for the keyboard (Android Chrome) the computed value stays 0.
 */
export function KeyboardInsetSync() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const root = document.documentElement
    let frame = 0

    const update = () => {
      frame = 0
      const inset = Math.max(
        0,
        Math.round(window.innerHeight - viewport.height - viewport.offsetTop)
      )
      // Ignore tiny differences (browser chrome collapsing) - only a real keyboard counts.
      const value = inset > 80 ? inset : 0
      root.style.setProperty("--keyboard-inset", `${value}px`)
    }
    const schedule = () => {
      if (frame) return
      frame = window.requestAnimationFrame(update)
    }

    update()
    viewport.addEventListener("resize", schedule)
    viewport.addEventListener("scroll", schedule)
    window.addEventListener("orientationchange", schedule)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      viewport.removeEventListener("resize", schedule)
      viewport.removeEventListener("scroll", schedule)
      window.removeEventListener("orientationchange", schedule)
      root.style.removeProperty("--keyboard-inset")
    }
  }, [])

  return null
}
