import { useCallback, useEffect, useState } from 'react'
import { getStorageInfo, requestPersistentStorage, type StorageInfo } from '../../data/storage'
import { formatBytes } from '../../domain/format'
import { HardDrive, ShieldAlert, ShieldCheck } from 'lucide-react'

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
    <section className="settings-section card">
      <div className="settings-section__head">
        <span className="settings-section__icon" aria-hidden="true">
          <HardDrive size={20} />
        </span>
        <h2>Storage</h2>
      </div>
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
          {info.quota !== null && info.usage !== null && info.quota > 0 && (
            <div className="progress progress--thin" aria-hidden="true">
              <div className="progress__fill" style={{ width: `${Math.min(100, (info.usage / info.quota) * 100)}%` }} />
            </div>
          )}
          {info.persisted ? (
            <p className="storage-state storage-state--ok">
              <ShieldCheck size={18} aria-hidden="true" />
              Storage is protected
            </p>
          ) : (
            <>
              <p className="storage-state storage-state--warn">
                <ShieldAlert size={18} aria-hidden="true" />
                Storage may be cleared by iOS
              </p>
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
