import { Ionicons } from '@expo/vector-icons';
import { FEEDBACK_CATEGORIES, submitFeedbackSchema, type FeedbackCategory } from '@revo-fix/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { alert } from '../src/lib/alert';
import { Text, TextInput } from '../src/components/LocalizedText';
import { useSubmitFeedback } from '../src/hooks/useFeedback';
import { useLocale } from '../src/hooks/useLocale';
import { RoleGate } from '../src/components/RoleGate';

const CATEGORY_ICONS: Record<FeedbackCategory, keyof typeof Ionicons.glyphMap> = {
  bug: 'bug-outline',
  suggestion: 'bulb-outline',
  compliment: 'heart-outline',
  other: 'chatbox-ellipses-outline',
};

export default function Feedback() {
  return (
    <RoleGate allow="signedIn">
      <FeedbackScreen />
    </RoleGate>
  );
}

function FeedbackScreen() {
  const { t } = useLocale();
  const [category, setCategory] = useState<FeedbackCategory>('suggestion');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submitFeedback = useSubmitFeedback();

  const categoryLabel = (c: FeedbackCategory) =>
    c === 'bug'
      ? t('feedback.categoryBug')
      : c === 'suggestion'
        ? t('feedback.categorySuggestion')
        : c === 'compliment'
          ? t('feedback.categoryCompliment')
          : t('feedback.categoryOther');

  const handleSubmit = () => {
    const result = submitFeedbackSchema.safeParse({ category, message });
    if (!result.success) {
      setError(t(`validation.${result.error.issues[0].message}`));
      return;
    }
    setError(null);
    submitFeedback.mutate(result.data, {
      onSuccess: () => {
        alert(t('feedback.submittedTitle'), t('feedback.submittedMessage'), [
          { text: t('feedback.done'), onPress: () => router.back() },
        ]);
      },
      onError: (err) => alert(t('feedback.couldNotSubmit'), err.message),
    });
  };

  return (
    <ScrollView className="flex-1 bg-cream" contentContainerStyle={{ padding: 20 }}>
      <Text className="mb-6 text-sm text-gray-500">{t('feedback.subtitle')}</Text>

      <Text className="mb-2 text-sm font-semibold text-gray-700">{t('feedback.categoryLabel')}</Text>
      <View className="mb-5 flex-row flex-wrap gap-2">
        {FEEDBACK_CATEGORIES.map((c) => {
          const isSelected = category === c;
          return (
            <Pressable
              key={c}
              onPress={() => setCategory(c)}
              className={`flex-row items-center gap-1.5 rounded-full border px-4 py-2.5 ${
                isSelected ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
              }`}
            >
              <Ionicons name={CATEGORY_ICONS[c]} size={16} color={isSelected ? '#ffffff' : '#6b7280'} />
              <Text className={isSelected ? 'font-semibold text-white' : 'text-gray-700'}>{categoryLabel(c)}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text className="mb-1 text-sm font-semibold text-gray-700">{t('feedback.messageLabel')}</Text>
      <TextInput
        value={message}
        onChangeText={setMessage}
        multiline
        numberOfLines={6}
        placeholder={t('feedback.messagePlaceholder')}
        className="min-h-[140px] rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-base"
        textAlignVertical="top"
      />
      {error ? <Text className="mt-1 text-xs text-red-500">{error}</Text> : null}

      <Pressable
        onPress={handleSubmit}
        disabled={submitFeedback.isPending}
        className="mt-6 rounded-xl bg-brand-500 py-3 active:opacity-80 disabled:opacity-50"
      >
        <Text className="text-center text-base font-semibold text-white">
          {submitFeedback.isPending ? t('feedback.submitting') : t('feedback.submit')}
        </Text>
      </Pressable>
    </ScrollView>
  );
}
