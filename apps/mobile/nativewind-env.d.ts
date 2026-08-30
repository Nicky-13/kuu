/// <reference types="nativewind/types" />

import 'react-native';

// nativewind's own types augment View/Text/ScrollView/etc. with `className`,
// but not Pressable — even though its runtime cssInterop registration
// (react-native-css-interop) supports it. Add the missing type here.
declare module 'react-native' {
  interface PressableProps {
    className?: string;
  }
}
