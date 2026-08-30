import { View } from 'react-native';
import { GuestSignInButton } from './GuestSignInButton';
import { LanguageSwitch } from './LanguageSwitch';

/** Stacked language toggle + sign-in button, shown in the header of every guest (signed-out) screen. */
export function GuestHeaderActions() {
  return (
    <View className="items-end gap-2">
      <LanguageSwitch />
      <GuestSignInButton />
    </View>
  );
}
