import { useCallback, useRef, useState } from 'react';
import { streamChatQuery } from '../api/chat';
import type { ChatCitation, ChatMessage } from '../types/chat';

function createMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function useChatStream() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const abortControllerRef = useRef<AbortController | null>(null);

  const stopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  }, []);

  const clearMessages = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setMessages([]);
  }, []);

  const sendMessage = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.trim();
      if (!question || isStreaming) return;

      const userMsgId = createMessageId();
      const assistantMsgId = createMessageId();
      const now = new Date().toISOString();

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsStreaming(true);

      setMessages((prev) => [
        ...prev,
        {
          id: userMsgId,
          role: 'user',
          content: question,
          createdAt: now,
          citations: [],
        },
        {
          id: assistantMsgId,
          role: 'assistant',
          content: '',
          createdAt: now,
          citations: [],
          isStreaming: true,
        },
      ]);

      const updateAssistant = (updater: (msg: ChatMessage) => ChatMessage) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? updater(m) : m)),
        );
      };

      try {
        await streamChatQuery(
          {
            question,
            doc_id: selectedDocId || null,
            top_k: 5,
            temperature: 0.1,
          },
          {
            onToken: (token) => {
              updateAssistant((msg) => ({
                ...msg,
                content: msg.content + token,
              }));
            },
            onCitation: (citation: ChatCitation) => {
              updateAssistant((msg) => {
                const exists = msg.citations.some(
                  (c) =>
                    c.doc_id === citation.doc_id &&
                    c.page === citation.page &&
                    c.section_title === citation.section_title,
                );
                if (exists) return msg;
                return {
                  ...msg,
                  citations: [...msg.citations, citation],
                };
              });
            },
            onDone: (metrics) => {
              updateAssistant((msg) => ({
                ...msg,
                metrics,
                isStreaming: false,
              }));
            },
            onError: (detail) => {
              updateAssistant((msg) => ({
                ...msg,
                error: detail,
                isStreaming: false,
              }));
            },
          },
          controller.signal,
        );
      } catch (err) {
        const isAbort =
          err instanceof DOMException && err.name === 'AbortError';
        if (isAbort) {
          updateAssistant((msg) => ({
            ...msg,
            isStreaming: false,
          }));
        } else {
          updateAssistant((msg) => ({
            ...msg,
            error:
              err instanceof Error
                ? err.message
                : 'Không thể kết nối luồng phản hồi từ máy chủ.',
            isStreaming: false,
          }));
        }
      } finally {
        updateAssistant((msg) =>
          msg.isStreaming ? { ...msg, isStreaming: false } : msg,
        );
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [isStreaming, selectedDocId],
  );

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
