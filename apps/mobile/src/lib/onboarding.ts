import AsyncStorage from '@react-native-async-storage/async-storage';

const ONBOARDING_KEY = 'kuu-onboarding-seen';

export async function hasSeenOnboarding(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(ONBOARDING_KEY)) === '1';
  } catch {
    // Storage unavailable — never trap someone behind the intro because of it.
    return true;
  }
}

export async function markOnboardingSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(ONBOARDING_KEY, '1');
  } catch {
    // Non-fatal: worst case the intro shows once more next launch.
  }
}
