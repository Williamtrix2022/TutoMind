import { useMutation } from "@tanstack/react-query";
import { api } from "../client";
import { toApiError } from "../errors";
import type { components } from "../schema";
import { setToken } from "../token-store";

/** The role comes from the account, so the deprecated `role` field is never sent. */
export type LoginRequest = Omit<components["schemas"]["LoginRequest"], "role">;
export type RegisterRequest = components["schemas"]["RegisterRequest"];

export function useLogin() {
  return useMutation({
    mutationFn: async (body: LoginRequest) => {
      const { data, error, response } = await api.POST("/api/v1/auth/login", { body });
      if (!data) throw toApiError(error, response.status);
      setToken(data.access_token);
      return data;
    },
  });
}

/** Creates the account and returns an open session, exactly like login. */
export function useRegister() {
  return useMutation({
    mutationFn: async (body: RegisterRequest) => {
      const { data, error, response } = await api.POST("/api/v1/auth/register", { body });
      if (!data) throw toApiError(error, response.status);
      setToken(data.access_token);
      return data;
    },
  });
}
