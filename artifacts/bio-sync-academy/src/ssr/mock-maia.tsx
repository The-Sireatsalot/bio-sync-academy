/**
 * mock-maia.tsx — SSR-safe drop-in replacement for MaiaContext.
 * Aliased in vite.ssr.config.ts so no browser APIs run during prerender.
 */
import React, { createContext, useContext } from "react";
import type { MaiaBlock, MaiaSourceRef } from "@workspace/api-zod/maia";

type MaiaMessage = {
  role: "user" | "assistant";
  content: string;
  studyMode?: boolean;
  blocks?: MaiaBlock[];
  citations?: MaiaSourceRef[];
};

type MaiaContextType = {
  messages: MaiaMessage[];
  isStreaming: boolean;
  studyMode: boolean;
  setStudyMode: (v: boolean) => void;
  send: (text: string) => void;
  resetConversation: () => void;
  hasError: boolean;
  clearError: () => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  toggle: () => void;
  pageContext: string | null;
  setPageContext: (ctx: string | null) => void;
  conversations: never[];
  selectedConversationId: string | null;
  conversationsLoading: boolean;
  conversationsError: string | null;
  conversationLoading: boolean;
  refreshConversations: () => Promise<void>;
  selectConversation: (id: string) => Promise<void>;
  newConversation: () => Promise<void>;
  renameConversation: (id: string, title: string) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  closeFloatingSession: () => void;
};

const defaultValue: MaiaContextType = {
  messages: [],
  isStreaming: false,
  studyMode: false,
  setStudyMode: () => {},
  send: () => {},
  resetConversation: () => {},
  hasError: false,
  clearError: () => {},
  open: false,
  setOpen: () => {},
  toggle: () => {},
  pageContext: null,
  setPageContext: () => {},
  conversations: [],
  selectedConversationId: null,
  conversationsLoading: false,
  conversationsError: null,
  conversationLoading: false,
  refreshConversations: async () => {},
  selectConversation: async () => {},
  newConversation: async () => {},
  renameConversation: async () => {},
  deleteConversation: async () => {},
  closeFloatingSession: () => {},
};

const MaiaContext = createContext<MaiaContextType>(defaultValue);

export function MaiaProvider({ children }: { children: React.ReactNode }) {
  return (
    <MaiaContext.Provider value={defaultValue}>
      {children}
    </MaiaContext.Provider>
  );
}

export function useMaia(): MaiaContextType {
  return useContext(MaiaContext);
}

export function useMaiaPageContext(_ctx?: string): void {
  // no-op during SSR
}
