import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import HebrewText from './HebrewText'

describe('HebrewText long press', () => {
  it('a hold practises the sentence and does not count as a tap; a quick tap still opens the word', () => {
    vi.useFakeTimers()
    const onTap = vi.fn()
    const onLongPress = vi.fn()
    render(<HebrewText text="שלום עולם" nikud script="print" onTap={onTap} onLongPress={onLongPress} />)
    const w = screen.getByText('עולם')
    fireEvent.pointerDown(w, { clientX: 5, clientY: 5 })
    act(() => void vi.advanceTimersByTime(600))
    fireEvent.pointerUp(w)
    fireEvent.click(w)
    expect(onLongPress).toHaveBeenCalledWith(1)
    expect(onTap).not.toHaveBeenCalled()
    fireEvent.pointerDown(w, { clientX: 5, clientY: 5 })
    act(() => void vi.advanceTimersByTime(100))
    fireEvent.pointerUp(w)
    fireEvent.click(w)
    expect(onTap).toHaveBeenCalledTimes(1)
    expect(onLongPress).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
