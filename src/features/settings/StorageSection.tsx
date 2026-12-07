import { useCallback, useEffect, useState } from 'react'
import { getStorageInfo, requestPersistentStorage, type StorageInfo } from '../../data/storage'
import { formatBytes } from '../../domain/format'

export function StorageSection() {
  const [info, setInfo] = useState<StorageInfo | null>(null)
  const [failed, setFailed] = useState(false)

  const refresh = useCallback(async () => {
    try {
      setInfo(await getStorageInfo())
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    getStorageInfo().then(
      (i) => {
        if (!cancelled) setInfo(i)
      },
      () => {
        if (!cancelled) setFailed(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  async function protect() {
    try {
      await requestPersistentStorage()
    } catch {
      // refresh below shows the actual state
    }
    await refresh()
  }

  return (
    <section className="settings-section">
      <h2>Storage</h2>
      {failed ? (
        <p>Storage info unavailable</p>
      ) : !info ? (
        <p className="loading">Loading…</p>
      ) : (
        <>
          {info.usage !== null && (
            <p>
              {`Used: ${formatBytes(info.usage)}`}
              {info.quota !== null && ` of ${formatBytes(info.quota)}`}
            </p>
          )}
          <p>{`Videos: ${formatBytes(info.videoBytes)}`}</p>
          {info.persisted ? (
            <p>Storage is protected</p>
          ) : (
            <>
              <p>Storage may be cleared by iOS</p>
              <button type="button" className="btn" onClick={() => void protect()}>
                Protect storage
              </button>
            </>
          )}
        </>
      )}
    </section>
  )
}
