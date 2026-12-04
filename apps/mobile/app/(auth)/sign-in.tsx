import { Ionicons } from '@expo/vector-icons';
import { signInSchema } from '@revo-fix/shared';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { LanguageSwitch } from '../../src/components/LanguageSwitch';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { TurnstileWidget } from '../../src/components/TurnstileWidget';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocale } from '../../src/hooks/useLocale';
import { supabase } from '../../src/lib/supabase';

const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY;

export default function SignIn() {
  const { signIn } = useAuth();
  const { t } = useLocale();
  const { redirectTo } = useLocalSearchParams<{ redirectTo?: string }>();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);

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
    const { error } = await signIn(result.data, captchaToken ?? undefined);
    setIsSubmitting(false);
    // Turnstile tokens are single-use — remount to fetch a fresh one whether this succeeded or not.
    setCaptchaToken(null);
    setCaptchaKey((k) => k + 1);
    if (!error) {
      router.replace(redirectTo || '/');
      return;
    }
    // Signed up but never entered the emailed code (closed the app, lost the
    // screen): send a fresh code and take them back to the verify step
    // instead of dead-ending on a raw "Email not confirmed" error.
    const email = result.data.identifier;
    if (/not confirmed/i.test(error) && email.includes('@')) {
      await supabase.auth.resend({ type: 'signup', email });
      alert(t('auth.verifyEmailFirst'), t('auth.verifyEmailFirstMessage'));
      router.push({ pathname: '/(auth)/verify-email', params: { email, redirectTo } });
      return;
    }
    alert(t('auth.signInFailed'), error);
  };

  const captchaBlocking = !!TURNSTILE_SITE_KEY && !captchaToken;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-cream"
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
        <View className="w-full max-w-md flex-1 self-center justify-center px-6 pb-12 pt-4">
          <View className="mb-4 h-14 w-14 items-center justify-center rounded-2xl bg-brand-500 shadow-md shadow-brand-700">
            <Ionicons name="construct" size={26} color="#ffffff" />
          </View>
          <Text className="mb-1 text-3xl font-bold text-brand-700">{t('auth.appName')}</Text>
          <Text className="mb-8 text-base text-gray-500">{t('auth.signInSubtitle')}</Text>

          <Text className="mb-1 text-sm font-medium text-gray-700">{t('auth.email')}</Text>
          <TextInput
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder={t('auth.emailPlaceholder')}
            className="mb-1 rounded-2xl border border-gray-100 bg-white px-4 py-3 text-base shadow-sm shadow-gray-200"
          />
          {errors.identifier ? <Text className="mb-2 text-xs text-red-500">{errors.identifier}</Text> : null}

          <Text className="mb-1 mt-3 text-sm font-medium text-gray-700">{t('auth.password')}</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder={t('auth.passwordPlaceholder')}
            className="mb-1 rounded-2xl border border-gray-100 bg-white px-4 py-3 text-base shadow-sm shadow-gray-200"
          />
          {errors.password ? <Text className="mb-2 text-xs text-red-500">{errors.password}</Text> : null}

          <Link href="/(auth)/forgot-password" className="mt-2 self-end text-sm font-semibold text-brand-600">
            {t('auth.forgotPassword')}
          </Link>

          {TURNSTILE_SITE_KEY ? (
            <View className="mt-3 items-center">
              <TurnstileWidget
                key={captchaKey}
                siteKey={TURNSTILE_SITE_KEY}
                onVerify={setCaptchaToken}
                onExpire={() => setCaptchaToken(null)}
                onError={() => setCaptchaToken(null)}
              />
            </View>
          ) : null}

          <Pressable
            onPress={handleSubmit}
            disabled={isSubmitting || captchaBlocking}
            className="mt-6 rounded-full bg-brand-500 py-3.5 shadow-md shadow-brand-700 active:opacity-80 disabled:opacity-50"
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
