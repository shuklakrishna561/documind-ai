import type {
  ChatPayload,
  ChatResponse,
  Conversation,
  Document,
  Health,
  Settings,
  SettingsPatch,
  Source,
  UploadResponse,
} from "./types";

const BASE = import.meta.env.VITE_API_URL || "";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const detail =
      (data && typeof data.detail === "string" && data.detail) ||
      (data &&
      Array.isArray(data.detail) &&
      data.detail[0]?.msg &&
      String(data.detail[0].msg)) ||
      (data && data.error) ||
      text ||
      `Request failed (${response.status})`;
    throw new ApiError(detail, response.status);
  }

  return (data ?? {}) as T;
}

export function uploadDocuments(
  files: File[],
  onProgress: (loaded: number, total: number) => void
): Promise<UploadResponse> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    files.forEach((file) => form.append("files", file));

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BASE}/api/documents/upload`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded, event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as UploadResponse);
        } catch {
          reject(new Error("Unexpected response from server."));
        }
      } else {
        let message = `Upload failed (${xhr.status})`;
        try {
          const data = JSON.parse(xhr.responseText);
          if (typeof data.detail === "string") message = data.detail;
          else if (Array.isArray(data.detail) && data.detail[0]?.msg)
            message = String(data.detail[0].msg);
        } catch {
          // keep default message
        }
        reject(new Error(message));
      }
    };
    xhr.onerror = () => reject(new Error("Network error while uploading."));
    xhr.send(form);
  });
}

export const api = {
  health: () => request<Health>("/api/health"),

  documents: (q = "", status = "all") => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status && status !== "all") params.set("status", status);
    const suffix = params.toString();
    return request<{ documents: Document[] }>(
      `/api/documents${suffix ? `?${suffix}` : ""}`
    );
  },

  document: (id: string) => request<Document>(`/api/documents/${id}`),

  deleteDocument: (id: string) =>
    request<{ ok: true }>(`/api/documents/${id}`, { method: "DELETE" }),

  deleteAllDocuments: () =>
    request<{ ok: true }>("/api/documents", { method: "DELETE" }),

  conversations: () => request<{ conversations: Conversation[] }>("/api/conversations"),

  createConversation: (documentIds?: string[]) =>
    request<{ id: string; title: string; documentIds: string[] }>(
      "/api/conversations",
      {
        method: "POST",
        body: JSON.stringify({ document_ids: documentIds || [] }),
      }
    ),

  getConversation: (id: string) =>
    request<{
      id: string;
      title: string;
      documentIds: string[];
      messages: {
        id: string;
        role: "user" | "assistant";
        content: string;
        sources: Source[];
        mode?: "llm" | "fallback" | "none";
        createdAt: string;
      }[];
    }>(`/api/conversations/${id}`),

  clearConversationMessages: (id: string) =>
    request<{ ok: true }>(`/api/conversations/${id}/messages`, {
      method: "DELETE",
    }),

  deleteConversation: (id: string) =>
    request<{ ok: true }>(`/api/conversations/${id}`, { method: "DELETE" }),

  deleteAllConversations: () =>
    request<{ ok: true }>("/api/conversations", { method: "DELETE" }),

  chat: (payload: ChatPayload): Promise<ChatResponse> =>
    request<ChatResponse>("/api/chat", {
      method: "POST",
      body: JSON.stringify({
        message: payload.message,
        conversation_id: payload.conversationId,
        document_ids: payload.documentIds,
      }),
    }),

  settings: () => request<Settings>("/api/settings"),

  saveSettings: (patch: SettingsPatch) =>
    request<Settings>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(patch),
    }),

  testLlm: () =>
    request<{ ok: boolean; model?: string; error?: string }>("/api/settings/test", {
      method: "POST",
    }),

  pageImage: (documentId: string, page: number, zoom: number) =>
    `${BASE}/api/documents/${documentId}/page/${page}/image?zoom=${zoom}`,

  pageText: (documentId: string, page: number) =>
    request<{ page: number; text: string }>(
      `/api/documents/${documentId}/page/${page}/text`
    ),

  downloadUrl: (documentId: string) => `${BASE}/api/documents/${documentId}/file`,
};
