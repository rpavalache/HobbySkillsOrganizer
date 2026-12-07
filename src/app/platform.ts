export function isIOS(ua: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/.test(ua)) return true
  return ua.includes('Macintosh') && maxTouchPoints > 1
}

export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  const mq =
    typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches
  return mq || nav.standalone === true
}

export function shouldShowInstallBanner(ios: boolean, standalone: boolean): boolean {
  return ios && !standalone
}
