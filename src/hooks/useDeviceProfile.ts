import { useEffect, useState } from 'react';
import {
  applyDeviceProfileToDocument,
  detectDeviceProfile,
  type DeviceProfile,
} from '../utils/deviceProfile';

export function useDeviceProfile(): DeviceProfile {
  const [profile, setProfile] = useState<DeviceProfile>(() => detectDeviceProfile());

  useEffect(() => {
    const sync = () => {
      const next = detectDeviceProfile();
      setProfile(next);
      applyDeviceProfileToDocument(next);
    };

    sync();
    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('orientationchange', sync, { passive: true });
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
    };
  }, []);

  return profile;
}
