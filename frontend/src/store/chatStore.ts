import { create } from 'zustand';
import { streamChatQuery } from '../api/chat';
import type { ChatCitation, ChatMessage } from '../types/chat';

const CHAT_STORAGE_PREFIX = 'smartsop_chat_history_';
const MAX_PERSISTED_MESSAGES = 40;

let activeAbortController: AbortController | null = null;

function createMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getStorageKey(userId: string): string {
  return `${CHAT_STORAGE_PREFIX}${userId}`;
}

function readUserMessages(userId: string | null): ChatMessage[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as ChatMessage[]).map((msg) => ({
      ...msg,
      isStreaming: false,
      citations: Array.isArray(msg.citations) ? msg.citations : [],
    }));
  } catch {
    return [];
  }
}

function saveUserMessages(userId: string | null, messages: ChatMessage[]): void {
  if (!userId) return;
  try {
    const trimmed = messages.slice(-MAX_PERSISTED_MESSAGES).map((msg) => ({
      ...msg,
      isStreaming: false,
    }));
    localStorage.setItem(getStorageKey(userId), JSON.stringify(trimmed));
  } catch {
    // Ignore localStorage quota / private browsing errors
  }
}

interface ChatStoreState {
  activeUserId: string | null;
  messages: ChatMessage[];
  isStreaming: boolean;
  selectedDocId: string;
  syncUser: (userId: string | null) => void;
  setSelectedDocId: (docId: string) => void;
  sendMessage: (rawQuestion: string) => Promise<void>;
  stopStreaming: () => void;
  clearMessages: () => void;
}

export const useChatStore = create<ChatStoreState>((set, get) => ({
  activeUserId: null,
  messages: [],
  isStreaming: false,
  selectedDocId: '',

  syncUser: (userId) => {
    if (get().activeUserId === userId) return;
    activeAbortController?.abort();
    activeAbortController = null;
    set({
      activeUserId: userId,
      messages: readUserMessages(userId),
      isStreaming: false,
      selectedDocId: '',
    });
  },

  setSelectedDocId: (docId) => set({ selectedDocId: docId }),

  stopStreaming: () => {
    activeAbortController?.abort();
    activeAbortController = null;
    const { activeUserId, messages } = get();
    const updated = messages.map((m) =>
      m.isStreaming ? { ...m, isStreaming: false } : m,
    );
    saveUserMessages(activeUserId, updated);
    set({ messages: updated, isStreaming: false });
  },

  clearMessages: () => {
    activeAbortController?.abort();
    activeAbortController = null;
    const { activeUserId } = get();
    if (activeUserId) {
      try {
        localStorage.removeItem(getStorageKey(activeUserId));
      } catch {
        // Ignore storage errors
      }
    }
    set({ messages: [], isStreaming: false });
  },

  sendMessage: async (rawQuestion) => {
    const question = rawQuestion.trim();
    const { isStreaming, selectedDocId, activeUserId } = get();
    if (!question || isStreaming) return;

    const ownerUserId = activeUserId;
    const userMsgId = createMessageId();
    const assistantMsgId = createMessageId();
    const now = new Date().toISOString();

    const controller = new AbortController();
    activeAbortController = controller;

    const initialMessages: ChatMessage[] = [
      ...get().messages,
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
    ];

    set({ messages: initialMessages, isStreaming: true });
    saveUserMessages(ownerUserId, initialMessages);

    const updateAssistant = (
      updater: (msg: ChatMessage) => ChatMessage,
      persist = false,
    ) => {
      if (get().activeUserId !== ownerUserId) return;
      const nextMessages = get().messages.map((m) =>
        m.id === assistantMsgId ? updater(m) : m,
      );
      set({ messages: nextMessages });
      if (persist) {
        saveUserMessages(ownerUserId, nextMessages);
      }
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
            }, true);
          },
          onDone: (metrics) => {
            updateAssistant(
              (msg) => ({
                ...msg,
                metrics,
                isStreaming: false,
              }),
              true,
            );
          },
          onError: (detail) => {
            updateAssistant(
              (msg) => ({
                ...msg,
                error: detail,
                isStreaming: false,
              }),
              true,
            );
          },
        },
        controller.signal,
      );
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (isAbort) {
        updateAssistant(
          (msg) => ({
            ...msg,
            isStreaming: false,
          }),
          true,
        );
      } else {
        updateAssistant(
          (msg) => ({
            ...msg,
            error:
              err instanceof Error
                ? err.message
                : 'Không thể kết nối luồng phản hồi từ máy chủ.',
            isStreaming: false,
          }),
          true,
        );
      }
    } finally {
      updateAssistant(
        (msg) => (msg.isStreaming ? { ...msg, isStreaming: false } : msg),
        true,
      );
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
      if (get().activeUserId === ownerUserId) {
        set({ isStreaming: false });
      }
    }
  },
}));
