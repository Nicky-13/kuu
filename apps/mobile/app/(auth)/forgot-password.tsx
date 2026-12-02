import { Ionicons } from '@expo/vector-icons';
import { emailSchema, passwordSchema } from '@revo-fix/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { LanguageSwitch } from '../../src/components/LanguageSwitch';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { TurnstileWidget } from '../../src/components/TurnstileWidget';
import { useLocale } from '../../src/hooks/useLocale';
import { supabase } from '../../src/lib/supabase';

const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY;

const inputClass = 'mb-1 rounded-2xl border border-gray-100 bg-white px-4 py-3 text-base shadow-sm shadow-gray-200';

/**
 * Two steps on one screen: ask for the email and send a recovery code, then
 * take the code plus a new password. Uses the same emailed 6-digit code as
 * sign-up (verifyOtp type 'recovery'), so it needs the Supabase "Reset
 * Password" email template to include {{ .Token }}.
 */
export default function ForgotPassword() {
  const { t } = useLocale();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const captchaBlocking = step === 'email' && !!TURNSTILE_SITE_KEY && !captchaToken;

  const handleSendCode = async () => {
    const result = emailSchema.safeParse(email);
    if (!result.success) {
      setError(t('validation.emailInvalid'));
      return;
    }
    setError(null);
    setIsSubmitting(true);
    const { error: sendError } = await supabase.auth.resetPasswordForEmail(result.data, {
      captchaToken: captchaToken ?? undefined,
    });
    setIsSubmitting(false);
    // Turnstile tokens are single-use.
    setCaptchaToken(null);
    setCaptchaKey((k) => k + 1);
    if (sendError) {
      alert(t('auth.couldNotSendCode'), sendError.message);
      return;
    }
    setEmail(result.data);
    setStep('code');
  };

  const handleSavePassword = async () => {
    if (token.length !== 6) {
      setError(t('validation.otpCodeLength'));
      return;
    }
    const passwordResult = passwordSchema.safeParse(password);
    if (!passwordResult.success) {
      setError(t(`validation.${passwordResult.error.issues[0]?.message ?? 'passwordTooShort'}` as Parameters<typeof t>[0]));
      return;
    }
    setError(null);
    setIsSubmitting(true);
    const { error: verifyError } = await supabase.auth.verifyOtp({ email, token, type: 'recovery' });
    if (verifyError) {
      setIsSubmitting(false);
      setError(t('auth.invalidCode'));
      return;
    }
    const { error: updateError } = await supabase.auth.updateUser({ password: passwordResult.data });
    setIsSubmitting(false);
    if (updateError) {
      alert(t('auth.couldNotResetPassword'), updateError.message);
      return;
    }
    alert(t('auth.passwordUpdated'), t('auth.passwordUpdatedMessage'));
    router.replace('/');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-cream">
      <View className="flex-row items-center justify-between px-6 pt-16">
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/sign-in'))}
          className="-ml-2 flex-row items-center p-2 active:opacity-70"
        >
          <Ionicons name="chevron-back" size={22} color="#374151" />
          <Text className="text-sm text-gray-600">{t('common.back')}</Text>
        </Pressable>
        <LanguageSwitch />
      </View>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View className="w-full max-w-md flex-1 self-center justify-center px-6 pb-12 pt-4">
          <Text className="mb-1 text-3xl font-bold text-brand-700">{t('auth.resetPassword')}</Text>
          <Text className="mb-8 text-base text-gray-500">
            {step === 'email' ? t('auth.resetSubtitle') : t('auth.resetCodeSubtitle', { email })}
          </Text>

          {step === 'email' ? (
            <>
              <Text className="mb-1 text-sm font-medium text-gray-700">{t('auth.email')}</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder={t('auth.emailPlaceholder')}
                className={inputClass}
              />
            </>
          ) : (
            <>
              <TextInput
                value={token}
                onChangeText={(text) => setToken(text.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="123456"
                className="mb-4 rounded-2xl border border-gray-100 bg-white px-4 py-3 text-center text-2xl tracking-[8px] shadow-sm shadow-gray-200"
              />
              <Text className="mb-1 text-sm font-medium text-gray-700">{t('auth.newPassword')}</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder={t('auth.passwordPlaceholder')}
                className={inputClass}
              />
            </>
          )}
          {error ? <Text className="mb-2 text-xs text-red-500">{error}</Text> : null}

          {step === 'email' && TURNSTILE_SITE_KEY ? (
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
            onPress={step === 'email' ? handleSendCode : handleSavePassword}
            disabled={isSubmitting || captchaBlocking}
            className="mt-6 rounded-full bg-brand-500 py-3.5 shadow-md shadow-brand-700 active:opacity-80 disabled:opacity-50"
          >
            <Text className="text-center text-base font-semibold text-white">
              {step === 'email'
                ? isSubmitting
                  ? t('auth.sendingCode')
                  : t('auth.sendCode')
                : isSubmitting
                  ? t('auth.savingPassword')
                  : t('auth.saveNewPassword')}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
