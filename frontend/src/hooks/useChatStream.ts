import { useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { useChatStore } from '../store/chatStore';

export function useChatStream() {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const messages = useChatStore((s) => s.messages);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const selectedDocId = useChatStore((s) => s.selectedDocId);
  const syncUser = useChatStore((s) => s.syncUser);
  const setSelectedDocId = useChatStore((s) => s.setSelectedDocId);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const stopStreaming = useChatStore((s) => s.stopStreaming);
  const clearMessages = useChatStore((s) => s.clearMessages);

  useEffect(() => {
    syncUser(userId);
  }, [userId, syncUser]);

  return {
    messages,
    isStreaming,
    selectedDocId,
    setSelectedDocId,
    sendMessage,
    stopStreaming,
    clearMessages,
  };
}
