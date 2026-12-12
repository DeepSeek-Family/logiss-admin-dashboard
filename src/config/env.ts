import { AUTH_TOKEN_KEY } from "@/constants/auth-storage";

/** Production backend. `.env` (VITE_API_BASE_URL) overrides it, e.g. for local dev. */
export const DEFAULT_API_ORIGIN = "https://api.logissllc.com";
export const DEFAULT_API_BASE_URL = `${DEFAULT_API_ORIGIN}/api/v1`;

/** API and media base URLs from `.env`, falling back to the production backend. */
export const env = {
  apiBaseUrl:
    (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || DEFAULT_API_BASE_URL,
  imageBaseUrl: (import.meta.env.VITE_IMAGE_BASE_URL as string | undefined)?.trim() || "",
};

export const getAuthToken = (): string | null => {
  try {
    return (
      window.localStorage.getItem(AUTH_TOKEN_KEY) || window.localStorage.getItem("logiss-token")
    );
  } catch {
    return null;
  }
};
