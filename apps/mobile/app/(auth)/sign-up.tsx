import { Ionicons } from '@expo/vector-icons';
import { SERVICE_CATEGORIES, signUpSchema, type ServiceCategoryId } from '@revo-fix/shared';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { LanguageSwitch } from '../../src/components/LanguageSwitch';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { TurnstileWidget } from '../../src/components/TurnstileWidget';
import { useLocale } from '../../src/hooks/useLocale';
import { supabase } from '../../src/lib/supabase';

const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY;

export default function SignUp() {
  const { t } = useLocale();
  const { redirectTo } = useLocalSearchParams<{ redirectTo?: string }>();
  const [role, setRole] = useState<'customer' | 'worker'>('customer');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const captchaBlocking = !!TURNSTILE_SITE_KEY && !captchaToken;

  const toggleSkill = (id: string) => {
    setSkills((current) => (current.includes(id) ? current.filter((s) => s !== id) : [...current, id]));
  };

  const handleSubmit = async () => {
    const result = signUpSchema.safeParse({
      fullName,
      phoneNumber,
      email,
      password,
      role,
    });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) fieldErrors[String(issue.path[0])] = t(`validation.${issue.message}`);
      setErrors(fieldErrors);
      return;
    }
    if (role === 'worker' && skills.length === 0) {
      setErrors((prev) => ({ ...prev, skills: t('validation.skillsRequired') }));
      return;
    }
    setErrors({});
    setIsSubmitting(true);

    const { fullName: name, phoneNumber: phone, email: mail, password: pass } = result.data;
    const { data, error } = await supabase.auth.signUp({
      email: mail,
      password: pass,
      options: {
        // skills ride along in the signup metadata: with email confirmation
        // on there is no session yet, so they can't be written to
        // worker_profiles here — verify-email saves them once the code is
        // accepted and the user is actually signed in.
        data: { full_name: name, phone_number: phone, role, ...(role === 'worker' ? { skills } : {}) },
        captchaToken: captchaToken ?? undefined,
      },
    });

    if (!error && data.session && data.user && role === 'worker') {
      // Only reachable if email confirmation is turned off in Supabase.
      await supabase.from('worker_profiles').update({ skills }).eq('id', data.user.id);
    }

    setIsSubmitting(false);
    // Turnstile tokens are single-use — remount to fetch a fresh one whether this succeeded or not.
    setCaptchaToken(null);
    setCaptchaKey((k) => k + 1);
    if (error) {
      // The signup trigger's only realistic failure is the unique phone
      // number, which Supabase reports as a generic database error.
      const isDuplicate = /database error saving new user|already registered/i.test(error.message);
      alert(t('auth.signUpFailed'), isDuplicate ? t('auth.accountMayExist') : error.message);
      return;
    }

    // supabase.auth.signUp() sends the signup-confirmation email itself
    // (Supabase project setting, no edge function/SMS provider involved).
    router.push({ pathname: '/(auth)/verify-email', params: { email: mail, redirectTo } });
  };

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
          <Text className="mb-1 text-3xl font-bold text-brand-700">{t('auth.createAccount')}</Text>
          <Text className="mb-6 text-base text-gray-500">{t('auth.createAccountSubtitle')}</Text>

          <Text className="mb-2 text-sm font-medium text-gray-700">{t('auth.iAmA')}</Text>
          <View className="mb-4 flex-row gap-2">
            {(['customer', 'worker'] as const).map((option) => {
              const isSelected = role === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => setRole(option)}
                  className={`flex-1 rounded-xl border py-3 ${
                    isSelected ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
                  }`}
                >
                  <Text
                    className={`text-center font-semibold ${isSelected ? 'text-white' : 'text-gray-700'}`}
                  >
                    {option === 'customer' ? t('auth.customer') : t('auth.technician')}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Field label={t('auth.fullName')} value={fullName} onChangeText={setFullName} error={errors.fullName} />
          <Field
            label={t('auth.phoneNumber')}
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            keyboardType="phone-pad"
            placeholder={t('auth.phoneNumberPlaceholder')}
            error={errors.phoneNumber}
          />
          <Field
            label={t('auth.email')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            error={errors.email}
          />
          <Field
            label={t('auth.password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            error={errors.password}
          />

          {role === 'worker' ? (
            <>
              <Text className="mb-2 mt-1 text-sm font-medium text-gray-700">{t('auth.skills')}</Text>
              <View className="mb-1 flex-row flex-wrap gap-2">
                {SERVICE_CATEGORIES.map((category) => {
                  const isSelected = skills.includes(category.id);
                  return (
                    <Pressable
                      key={category.id}
                      onPress={() => toggleSkill(category.id)}
                      className={`rounded-full border px-4 py-2.5 ${
                        isSelected ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
                      }`}
                    >
                      <Text className={isSelected ? 'font-semibold text-white' : 'text-gray-700'}>
                        {t(`serviceCategory.${category.id as ServiceCategoryId}`)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {errors.skills ? <Text className="mb-2 text-xs text-red-500">{errors.skills}</Text> : null}
            </>
          ) : null}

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
              {isSubmitting ? t('auth.creatingAccount') : t('auth.createAccountButton')}
            </Text>
          </Pressable>

          <View className="mt-6 flex-row justify-center">
            <Text className="text-gray-500">{t('auth.alreadyHaveAccount')}</Text>
            <Link
              href={redirectTo ? { pathname: '/(auth)/sign-in', params: { redirectTo } } : '/(auth)/sign-in'}
              className="font-semibold text-brand-600"
            >
              {t('auth.signInLink')}
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  error?: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'phone-pad' | 'email-address';
  autoCapitalize?: 'none' | 'sentences';
  placeholder?: string;
}) {
  return (
    <View className="mb-3">
      <Text className="mb-1 text-sm font-medium text-gray-700">{props.label}</Text>
      <TextInput
        value={props.value}
        onChangeText={props.onChangeText}
        secureTextEntry={props.secureTextEntry}
        keyboardType={props.keyboardType ?? 'default'}
        autoCapitalize={props.autoCapitalize ?? 'sentences'}
        placeholder={props.placeholder}
        className="rounded-2xl border border-gray-100 bg-white px-4 py-3 text-base shadow-sm shadow-gray-200"
      />
      {props.error ? <Text className="mt-1 text-xs text-red-500">{props.error}</Text> : null}
    </View>
  );
}
