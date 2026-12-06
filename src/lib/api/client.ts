import axios, { type AxiosError, type AxiosRequestConfig } from "axios";

import {
  markAuthSuccess,
  noteSessionEnd,
  refreshOnceDetailed,
} from "@/lib/auth/refresh";
import { broadcastAuth } from "@/lib/auth/broadcast";
import { shouldPromptSessionEnd } from "@/lib/auth/paths";
import { readAuthState } from "@/lib/auth/session-state";
import {
  ApiError,
  isErrorEnvelope,
  unwrap,
  type ApiResult,
  type SuccessEnvelope,
} from "./common";

declare module "axios" {
  export interface AxiosRequestConfig {
    /** Internal flag used by the refresh interceptor to retry a request once. */
    _retried?: boolean;
  }
}

export const api = axios.create({
  baseURL: "/api/v1",
  timeout: 15000,
  allowAbsoluteUrls: false,
  paramsSerializer: { indexes: null },
});

api.interceptors.request.use((config) => {
  if (typeof document !== "undefined" && !config.headers["Accept-Language"]) {
    const locale = document.cookie
      .split(";")
      .map((item) => item.trim())
      .find((item) => item.startsWith("NEXT_LOCALE="))
      ?.split("=")[1];
    config.headers["Accept-Language"] = locale === "en" ? "en" : "bn";
  }
  return config;
});

const AUTH_URL_PREFIX = "/auth/";

function isAuthUrl(url: string | undefined): boolean {
  return typeof url === "string" && url.startsWith(AUTH_URL_PREFIX);
}

function handleSessionEnd(payload: ReturnType<typeof noteSessionEnd>): void {
  // The provider owns the audience rules: panel/show dialog, customer
  // checkout/show dialog, customer elsewhere/quiet logout or login redirect.
  broadcastAuth("session:expired", payload);
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<unknown>;
    const status = axiosError.response?.status ?? 0;
    const body = axiosError.response?.data;
    if (isErrorEnvelope(body)) {
      return new ApiError(
        body.error.code,
        status || body.statusCode,
        body.error.details,
        body.error.message,
        body.requestId,
      );
    }
    if (axiosError.code === "ECONNABORTED" || axiosError.code === "ETIMEDOUT") {
      return new ApiError("TIMEOUT", status);
    }
    if (!axiosError.response) {
      return new ApiError("NETWORK_ERROR", 0);
    }
    return new ApiError(`HTTP_${status}`, status);
  }
  return new ApiError("UNKNOWN", 0, undefined, error instanceof Error ? error.message : undefined);
}

api.interceptors.response.use(
  (response) => {
    // A successful login/refresh means a real session now exists; restart
    // the 401 → refresh flow (see lib/auth/refresh).
    markAuthSuccess(response?.config?.url);
    return response;
  },
  async (error: unknown) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }

    const apiError = toApiError(error);
    const axiosError = error as AxiosError;
    const config = axiosError.config as AxiosRequestConfig | undefined;

    const method = (config?.method ?? "GET").toUpperCase();
    const authExpired =
      apiError.status === 401 &&
      (apiError.code === "TOKEN_EXPIRED" || apiError.code === "UNAUTHENTICATED");
    // A local BFF without the shared key can hit the backend's origin guard
    // first when the access cookie is gone; retrying after a refresh turns it
    // into a real auth result and lets the session-expired dialog open.
    const originBlocked = apiError.status === 403 && apiError.code === "ORIGIN_NOT_ALLOWED";
    const isMeProbe = config?.url?.startsWith("/auth/me");
    const shouldRefresh =
      (authExpired || (originBlocked && method !== "GET")) &&
      config !== undefined &&
      !config._retried &&
      !isAuthUrl(config.url);

    // /auth/me is the auth probe; never refresh it here (the gateway already
    // tried). Record the end so a later checkout/protected action can prompt.
    if (authExpired && isMeProbe && config && !config._retried) {
      config._retried = true;
      handleSessionEnd(noteSessionEnd());
      return Promise.reject(apiError);
    }

    if (shouldRefresh && config) {
      config._retried = true;
      // Only admin/seller panels and checkout/payment may surface a prompt.
      // A customer elsewhere is redirected quietly to the login notice.
      const role = readAuthState().role;
      const path =
        typeof window === "undefined"
          ? "/"
          : `${window.location.pathname}${window.location.search}`;
      const notify = shouldPromptSessionEnd(path, role);
      const outcome = await refreshOnceDetailed({ notify });
      if (outcome === "refreshed") {
        return api.request(config);
      }
      if (outcome === "no-session" && !notify) {
        handleSessionEnd(noteSessionEnd());
      }
    }

    return Promise.reject(apiError);
  },
);

export async function request<T>(config: AxiosRequestConfig): Promise<ApiResult<T>> {
  const response = await api.request<SuccessEnvelope<T>>(config);
  return unwrap(response.data);
}

export const apiGet = <T>(url: string, config?: AxiosRequestConfig) =>
  request<T>({ ...config, method: "GET", url });

export const apiPost = <T>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
  request<T>({ ...config, method: "POST", url, data });

export const apiPut = <T>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
  request<T>({ ...config, method: "PUT", url, data });

export const apiPatch = <T>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
  request<T>({ ...config, method: "PATCH", url, data });

export const apiDelete = <T>(url: string, config?: AxiosRequestConfig) =>
  request<T>({ ...config, method: "DELETE", url });
