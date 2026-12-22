import { Ionicons } from "@expo/vector-icons";
import { verifyEmailSchema } from "@revo-fix/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { alert } from "../../src/lib/alert";
import { Text, TextInput } from "../../src/components/LocalizedText";
import { TurnstileWidget } from "../../src/components/TurnstileWidget";
import { useAuth } from "../../src/hooks/useAuth";
import { useLocale } from "../../src/hooks/useLocale";
import { supabase } from "../../src/lib/supabase";

const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY;

export default function VerifyEmail() {
  const { t } = useLocale();
  const { refreshProfile } = useAuth();
  const { email: emailParam, redirectTo, sendCode } = useLocalSearchParams<{
    email?: string;
    redirectTo?: string;
    /** Set by sign-in when the account was never confirmed: email a fresh code on arrival. */
    sendCode?: string;
  }>();
  const [email] = useState(emailParam ?? "");
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const captchaBlocking = !!TURNSTILE_SITE_KEY && !captchaToken;
  const autoSent = useRef(false);

  const handleVerify = async () => {
    const result = verifyEmailSchema.safeParse({ email, token });
    if (!result.success) {
      const message = result.error.issues[0]?.message ?? "otpCodeLength";
      setError(t(`validation.${message}`));
      return;
    }
    setError(null);
    setIsSubmitting(true);
    const { data, error: verifyError } = await supabase.auth.verifyOtp({
      email,
      token,
      type: "signup",
    });

    if (verifyError) {
      setIsSubmitting(false);
      setError(t("auth.invalidCode"));
      return;
    }

    // A technician's skills were chosen on the sign-up form before any
    // session existed (see sign-up.tsx) — now that there is one, save them.
    const pendingSkills: unknown = data.user?.user_metadata?.skills;
    if (data.user && Array.isArray(pendingSkills) && pendingSkills.length > 0) {
      await supabase
        .from("worker_profiles")
        .update({
          skills: pendingSkills.filter(
            (s): s is string => typeof s === "string"
          ),
        })
        .eq("id", data.user.id);
      await refreshProfile();
    }
    setIsSubmitting(false);

    // supabase.auth.verifyOtp establishes a session on success — if we know
    // where the guest was headed, skip the "go sign in" detour and take them
    // straight there instead of dropping them on the generic home tab.
    // Otherwise the root index routes them to the right role's home — no
    // need to make someone who is already signed in type their password again.
    router.replace(redirectTo || "/");
  };

  const sendNewCode = async (sentTitle: string, sentMessage: string) => {
    setIsResending(true);
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { captchaToken: captchaToken ?? undefined },
    });
    setIsResending(false);
    // Turnstile tokens are single-use — remount to fetch a fresh one whether this succeeded or not.
    setCaptchaToken(null);
    setCaptchaKey((k) => k + 1);
    if (resendError) {
      alert(t("auth.couldNotSendCode"), resendError.message);
      return;
    }
    alert(sentTitle, sentMessage);
  };

  const handleResend = () => sendNewCode(t("auth.codeResentTitle"), t("auth.codeResentMessage"));

  // The captcha token used to sign in is already spent, so sign-in can't send
  // the code itself; it's sent from here as soon as this screen has a token.
  useEffect(() => {
    if (!sendCode || !email || captchaBlocking || autoSent.current) return;
    autoSent.current = true;
    // Drop the flag so refreshing the page on web doesn't send another email.
    router.setParams({ sendCode: "" });
    sendNewCode(t("auth.verifyEmailFirst"), t("auth.verifyEmailFirstMessage"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sendCode, email, captchaBlocking]);

  return (
    <View className="flex-1 bg-white">
      <Pressable
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/(auth)/sign-up")
        }
        className="absolute left-4 top-16 -ml-2 flex-row items-center p-2 active:opacity-70"
      >
        <Ionicons name="chevron-back" size={22} color="#374151" />
        <Text className="text-sm text-gray-600">{t("common.back")}</Text>
      </Pressable>

      <View className="w-full max-w-md flex-1 self-center justify-center px-6">
        <Text className="mb-1 text-3xl font-bold text-brand-700">
          {t("auth.verifyNumber")}
        </Text>
        <Text className="mb-8 text-base text-gray-500">
          {t("auth.verifySubtitle", { email: email || "" })}
        </Text>

        <TextInput
          value={token}
          onChangeText={(text) => setToken(text.replace(/\D/g, "").slice(0, 6))}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="123456"
          className="mb-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-center text-2xl tracking-[8px]"
        />
        {error ? (
          <Text className="mb-2 text-xs text-red-500">{error}</Text>
        ) : null}

        <Pressable
          onPress={handleVerify}
          disabled={isSubmitting}
          className="mt-6 rounded-full bg-brand-500 py-3.5 shadow-md shadow-brand-700 active:opacity-80 disabled:opacity-50"
        >
          <Text className="text-center text-base font-semibold text-white">
            {isSubmitting ? t("auth.verifying") : t("auth.verify")}
          </Text>
        </Pressable>

        {TURNSTILE_SITE_KEY ? (
          <View className="mt-6 items-center">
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
          onPress={handleResend}
          disabled={isResending || captchaBlocking}
          className="mt-4 py-2 disabled:opacity-50"
        >
          <Text className="text-center text-sm font-semibold text-brand-600">
            {isResending ? t("auth.resendingCode") : t("auth.resendCode")}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
