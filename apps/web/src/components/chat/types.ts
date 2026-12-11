import type { SourceDto } from "@rag/shared";

export type ChatMessage =
  | { id: string; role: "user"; content: string; /** Document the question was limited to. */ scope?: string }
  | {
      id: string;
      role: "assistant";
      /** The question this answers, so a clarification choice can re-ask it. */
      question: string;
      content: string;
      sources: SourceDto[];
      cited: number[];
      notFound: boolean;
      unverified: boolean;
      streaming: boolean;
      error?: string;
      clarify?: { documentId: string; documentName: string }[];
    };

export type AssistantMessage = Extract<ChatMessage, { role: "assistant" }>;
