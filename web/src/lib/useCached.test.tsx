import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { clearCached, useCached } from './useCached'

function Show({ load }: { load: () => Promise<string> }) {
  const v = useCached('k', load, [])
  return <p>{v ?? 'loading'}</p>
}

afterEach(() => {
  cleanup()
  clearCached()
})

describe('useCached', () => {
  it('shows the last value at once when a screen opens again', async () => {
    const first = render(<Show load={async () => 'words'} />)
    expect(screen.getByText('loading')).toBeInTheDocument()
    expect(await screen.findByText('words')).toBeInTheDocument()
    first.unmount()
    let resolve!: (v: string) => void
    render(<Show load={() => new Promise((r) => (resolve = r))} />)
    expect(screen.getByText('words')).toBeInTheDocument() // no loading flash
    await act(async () => resolve('more words'))
    expect(screen.getByText('more words')).toBeInTheDocument()
  })
})
