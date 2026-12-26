export type DeviceProfile = 'mobile' | 'desktop';

interface NavigatorUADataLike {
  mobile?: boolean;
}

const MOBILE_UA_RE =
  /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini|HarmonyOS|OpenHarmony|Mobile|MicroMessenger|MQQBrowser/i;
const TABLET_UA_RE = /iPad|Tablet|PlayBook|Silk/i;

/**
 * Detect whether the current runtime should render the dedicated mobile
 * academic profile (`data-device="mobile"`) or desktop profile (`desktop`).
 *
 * Uses User-Agent Client Hints (`navigator.userAgentData.mobile`), classic UA
 * tokens (iPhone / Android / HarmonyOS / WeChat), and coarse-pointer / narrow
 * viewport fallback so both real phones and browser mobile emulation match.
 */
export function detectDeviceProfile(): DeviceProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'desktop';
  }

  const uaData = (navigator as Navigator & { userAgentData?: NavigatorUADataLike })
    .userAgentData;
  const ua = navigator.userAgent || '';
  const width = window.innerWidth || document.documentElement.clientWidth || 1024;
  const isCoarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  if (uaData?.mobile === true) {
    return 'mobile';
  }

  // Tablets in landscape (>= 820px) stay on desktop layout for spacious reading
  if (TABLET_UA_RE.test(ua) && width >= 820) {
    return 'desktop';
  }

  if (MOBILE_UA_RE.test(ua) && width < 900) {
    return 'mobile';
  }

  if (isCoarsePointer && width < 768) {
    return 'mobile';
  }

  if (width < 640) {
    return 'mobile';
  }

  return 'desktop';
}

export function applyDeviceProfileToDocument(profile: DeviceProfile): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-device', profile);
}
