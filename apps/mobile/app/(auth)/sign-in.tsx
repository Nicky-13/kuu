import { Ionicons } from '@expo/vector-icons';
import { signInSchema } from '@revo-fix/shared';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { LanguageSwitch } from '../../src/components/LanguageSwitch';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocale } from '../../src/hooks/useLocale';

export default function SignIn() {
  const { signIn } = useAuth();
  const { t } = useLocale();
  const { redirectTo } = useLocalSearchParams<{ redirectTo?: string }>();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    const result = signInSchema.safeParse({ identifier, password });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) fieldErrors[String(issue.path[0])] = t(`validation.${issue.message}`);
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setIsSubmitting(true);
    const { error } = await signIn(result.data);
    setIsSubmitting(false);
    if (error) Alert.alert(t('auth.signInFailed'), error);
    else router.replace(redirectTo || '/');
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-white"
    >
      <View className="flex-row items-center justify-between px-6 pt-16">
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(guest)'))}
          className="-ml-2 flex-row items-center p-2 active:opacity-70"
        >
          <Ionicons name="chevron-back" size={22} color="#374151" />
          <Text className="text-sm text-gray-600">{t('common.back')}</Text>
        </Pressable>
        <LanguageSwitch />
      </View>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View className="flex-1 justify-center px-6 pb-12 pt-4">
          <Text className="mb-1 text-3xl font-bold text-brand-700">{t('auth.appName')}</Text>
          <Text className="mb-8 text-base text-gray-500">{t('auth.signInSubtitle')}</Text>

          <Text className="mb-1 text-sm font-medium text-gray-700">{t('auth.email')}</Text>
          <TextInput
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder={t('auth.emailPlaceholder')}
            className="mb-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-base"
          />
          {errors.identifier ? <Text className="mb-2 text-xs text-red-500">{errors.identifier}</Text> : null}

          <Text className="mb-1 mt-3 text-sm font-medium text-gray-700">{t('auth.password')}</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder={t('auth.passwordPlaceholder')}
            className="mb-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-base"
          />
          {errors.password ? <Text className="mb-2 text-xs text-red-500">{errors.password}</Text> : null}

          <Pressable
            onPress={handleSubmit}
            disabled={isSubmitting}
            className="mt-6 rounded-xl bg-brand-500 py-3 active:opacity-80 disabled:opacity-50"
          >
            <Text className="text-center text-base font-semibold text-white">
              {isSubmitting ? t('auth.signingIn') : t('auth.signIn')}
            </Text>
          </Pressable>

          <View className="mt-6 flex-row justify-center">
            <Text className="text-gray-500">{t('auth.noAccount')}</Text>
            <Link
              href={redirectTo ? { pathname: '/(auth)/sign-up', params: { redirectTo } } : '/(auth)/sign-up'}
              className="font-semibold text-brand-600"
            >
              {t('auth.signUpLink')}
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
