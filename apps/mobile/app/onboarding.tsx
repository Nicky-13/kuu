import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { LanguageSwitch } from '../src/components/LanguageSwitch';
import { Text } from '../src/components/LocalizedText';
import { useContentWidth } from '../src/hooks/useContentWidth';
import { useLocale } from '../src/hooks/useLocale';
import { markOnboardingSeen } from '../src/lib/onboarding';

type IconName = keyof typeof Ionicons.glyphMap;

interface Bubble {
  icon: IconName;
  size: number;
  bg: string;
  fg: string;
  left: number;
  top: number;
}

interface Slide {
  titleKey: 'onboarding.slide1Title' | 'onboarding.slide2Title' | 'onboarding.slide3Title';
  bodyKey: 'onboarding.slide1Body' | 'onboarding.slide2Body' | 'onboarding.slide3Body';
  main: { icon: IconName; bg: string; fg: string };
  bubbles: Bubble[];
}

const SLIDES: Slide[] = [
  {
    titleKey: 'onboarding.slide1Title',
    bodyKey: 'onboarding.slide1Body',
    main: { icon: 'construct', bg: '#fef3c7', fg: '#d97706' },
    bubbles: [
      { icon: 'water', size: 64, bg: '#e0f2fe', fg: '#0284c7', left: 18, top: 24 },
      { icon: 'flash', size: 56, bg: '#fce7f3', fg: '#db2777', left: 196, top: 40 },
      { icon: 'snow', size: 60, bg: '#d1fae5', fg: '#059669', left: 200, top: 190 },
    ],
  },
  {
    titleKey: 'onboarding.slide2Title',
    bodyKey: 'onboarding.slide2Body',
    main: { icon: 'shield-checkmark', bg: '#e0e7ff', fg: '#4f46e5' },
    bubbles: [
      { icon: 'star', size: 60, bg: '#fef3c7', fg: '#d97706', left: 16, top: 30 },
      { icon: 'people', size: 56, bg: '#d1fae5', fg: '#059669', left: 200, top: 34 },
      { icon: 'id-card', size: 58, bg: '#e0f2fe', fg: '#0284c7', left: 24, top: 196 },
    ],
  },
  {
    titleKey: 'onboarding.slide3Title',
    bodyKey: 'onboarding.slide3Body',
    main: { icon: 'wallet', bg: '#d1fae5', fg: '#059669' },
    bubbles: [
      { icon: 'cash', size: 62, bg: '#fef3c7', fg: '#d97706', left: 16, top: 28 },
      { icon: 'phone-portrait', size: 56, bg: '#fce7f3', fg: '#db2777', left: 200, top: 36 },
      { icon: 'checkmark-circle', size: 60, bg: '#e0e7ff', fg: '#4f46e5', left: 196, top: 194 },
    ],
  },
];

export default function Onboarding() {
  const { t } = useLocale();
  const width = useContentWidth();
  const listRef = useRef<FlatList<Slide>>(null);
  const [index, setIndex] = useState(0);
  const isLast = index === SLIDES.length - 1;

  const finish = async () => {
    await markOnboardingSeen();
    router.replace('/(guest)');
  };

  const handleNext = () => {
    if (isLast) {
      finish();
      return;
    }
    const next = index + 1;
    listRef.current?.scrollToIndex({ index: next, animated: true });
    setIndex(next);
  };

  const handleScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  return (
    <View className="flex-1 bg-brand-700">
      <View className="flex-row items-center justify-between px-6 pt-16">
        <LanguageSwitch />
        {!isLast ? (
          <Pressable onPress={finish} hitSlop={10} className="active:opacity-70">
            <Text className="text-sm font-semibold text-brand-100">{t('onboarding.skip')}</Text>
          </Pressable>
        ) : (
          <View />
        )}
      </View>

      <FlatList
        ref={listRef}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(_, i) => String(i)}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={handleScrollEnd}
        renderItem={({ item }) => (
          <View style={{ width }} className="flex-1 items-center px-8">
            <View className="mt-6 rounded-[40px] bg-white shadow-lg shadow-brand-900" style={{ width: 290, height: 290 }}>
              <View
                style={{
                  position: 'absolute',
                  left: 95,
                  top: 95,
                  width: 100,
                  height: 100,
                  borderRadius: 50,
                  backgroundColor: item.main.bg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={item.main.icon} size={48} color={item.main.fg} />
              </View>
              {item.bubbles.map((bubble, i) => (
                <View
                  key={i}
                  style={{
                    position: 'absolute',
                    left: bubble.left,
                    top: bubble.top,
                    width: bubble.size,
                    height: bubble.size,
                    borderRadius: bubble.size / 2,
                    backgroundColor: bubble.bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name={bubble.icon} size={bubble.size * 0.45} color={bubble.fg} />
                </View>
              ))}
            </View>
            <Text className="mt-10 text-center text-2xl font-bold text-white">{t(item.titleKey)}</Text>
            <Text className="mt-3 text-center text-sm text-brand-100">{t(item.bodyKey)}</Text>
          </View>
        )}
      />

      <View className="items-center px-8 pb-12">
        <View className="mb-6 flex-row gap-2">
          {SLIDES.map((_, i) => (
            <View
              key={i}
              className={`h-2 rounded-full ${i === index ? 'bg-white' : 'bg-brand-400'}`}
              style={{ width: i === index ? 24 : 8 }}
            />
          ))}
        </View>
        <Pressable onPress={handleNext} className="w-full max-w-sm rounded-full bg-white py-3.5 active:opacity-90">
          <Text className="text-center text-base font-bold text-brand-700">
            {isLast ? t('onboarding.getStarted') : t('onboarding.next')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
