import { Ionicons } from '@expo/vector-icons';
import type { JobMessage } from '@revo-fix/shared';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { CallIconButton } from '../../src/components/JobContact';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocale } from '../../src/hooks/useLocale';
import { isJobChatClosed, useJobChatInfo, useJobMessages, useMarkJobRead, useSendMessage } from '../../src/hooks/useMessages';
import { RoleGate } from '../../src/components/RoleGate';

export default function JobChat() {
  return (
    <RoleGate allow="signedIn">
      <JobChatScreen />
    </RoleGate>
  );
}

function JobChatScreen() {
  const { t } = useLocale();
  const { session } = useAuth();
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const { data: jobInfo } = useJobChatInfo(jobId);
  const { data: messages, isLoading } = useJobMessages(jobId);
  const sendMessage = useSendMessage(jobId);
  const markRead = useMarkJobRead(jobId);
  const [draft, setDraft] = useState('');

  const myId = session?.user.id;
  const unreadFromOtherParty = messages?.some((m: JobMessage) => m.sender_id !== myId && !m.read_at) ?? false;

  // Marks incoming messages read whenever the thread has any unread ones —
  // covers both "opened with unread messages already there" and "new one
  // arrived via realtime while this screen is still open".
  useEffect(() => {
    if (unreadFromOtherParty) markRead.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unreadFromOtherParty]);

  const otherPartyName = jobInfo
    ? myId === jobInfo.customer_id
      ? (jobInfo.worker?.full_name ?? '')
      : (jobInfo.customer?.full_name ?? '')
    : '';
  const isClosed = jobInfo ? isJobChatClosed(jobInfo) : false;

  const handleSend = () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    sendMessage.mutate(body, {
      onError: (error) => {
        setDraft(body);
        alert(t('chat.couldNotSend'), error.message);
      },
    });
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: otherPartyName,
          headerRight: () => (jobInfo ? <CallIconButton job={jobInfo} size={34} /> : null),
        }}
      />
      <KeyboardAvoidingView
        className="flex-1 bg-white"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        {isLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color="#1d5aa8" />
          </View>
        ) : (
          <FlatList
            className="flex-1 px-4"
            inverted
            data={[...(messages ?? [])].reverse()}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingVertical: 12, flexGrow: 1, justifyContent: 'flex-end' }}
            ListEmptyComponent={
              <View className="flex-1 items-center justify-center" style={{ transform: [{ scaleY: -1 }] }}>
                <Text className="text-gray-400">{t('chat.emptyState')}</Text>
              </View>
            }
            renderItem={({ item }) => <MessageBubble message={item} isMe={item.sender_id === myId} />}
          />
        )}

        {isClosed ? (
          <View className="flex-row items-center justify-center gap-2 border-t border-gray-100 px-4 py-4">
            <Ionicons name="lock-closed-outline" size={14} color="#9ca3af" />
            <Text className="text-sm text-gray-400">{t('chat.closed')}</Text>
          </View>
        ) : (
          <View className="flex-row items-end gap-2 border-t border-gray-100 px-4 py-3">
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={t('chat.placeholder')}
              multiline
              className="max-h-28 flex-1 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-base"
            />
            <Pressable
              onPress={handleSend}
              disabled={!draft.trim() || sendMessage.isPending}
              className="h-11 w-11 items-center justify-center rounded-full bg-brand-500 active:opacity-80 disabled:opacity-40"
            >
              <Ionicons name="send" size={18} color="#ffffff" />
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>
    </>
  );
}

function MessageBubble({ message, isMe }: { message: JobMessage; isMe: boolean }) {
  const time = new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return (
    <View className={`mb-2 max-w-[80%] ${isMe ? 'self-end items-end' : 'self-start items-start'}`}>
      <View className={`rounded-2xl px-4 py-2.5 ${isMe ? 'bg-brand-500' : 'bg-gray-100'}`}>
        <Text className={`text-base ${isMe ? 'text-white' : 'text-gray-900'}`}>{message.body}</Text>
      </View>
      <Text className="mt-1 text-xs text-gray-400">{time}</Text>
    </View>
  );
}
