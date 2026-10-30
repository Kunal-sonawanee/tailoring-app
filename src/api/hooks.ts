import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ulid } from "ulidx";
import { api } from "./client";
import type {
  Customer,
  CustomerInput,
  CustomerProfile,
  GarmentType,
  LoginShop,
  Me,
  Measurement,
} from "../../shared/schemas";

export const keys = {
  me: ["me"] as const,
  loginShop: ["loginShop"] as const,
  garments: ["garments"] as const,
  recent: ["customers", "recent"] as const,
  search: (q: string) => ["customers", "search", q] as const,
  customer: (id: string) => ["customer", id] as const,
  history: (id: string, garmentId: string) => ["history", id, garmentId] as const,
  nextNo: ["customers", "nextNo"] as const,
  areas: ["customers", "areas"] as const,
  phoneCheck: (phone: string, excludeId?: string) => ["phoneCheck", phone, excludeId ?? ""] as const,
};

export const useMe = () => useQuery({ queryKey: keys.me, queryFn: () => api<Me>("/auth/me"), staleTime: 5 * 60_000 });

export const useLoginShop = () => useQuery({ queryKey: keys.loginShop, queryFn: () => api<LoginShop>("/auth/shop") });

export const useGarments = () =>
  useQuery({ queryKey: keys.garments, queryFn: () => api<GarmentType[]>("/garment-types"), staleTime: 60 * 60_000 });

export const useRecent = () => useQuery({ queryKey: keys.recent, queryFn: () => api<Customer[]>("/customers/recent") });

export const useSearch = (q: string) =>
  useQuery({
    queryKey: keys.search(q),
    queryFn: () => api<Customer[]>("/customers/search", { method: "POST", body: { q } }),
    enabled: q.trim().length > 0,
    placeholderData: (prev) => prev,
  });

export const useCustomer = (id: string | undefined) =>
  useQuery({
    queryKey: keys.customer(id ?? ""),
    queryFn: () => api<CustomerProfile>(`/customers/${id}`),
    enabled: !!id,
  });

export const useHistory = (customerId: string, garmentId: string) =>
  useQuery({
    queryKey: keys.history(customerId, garmentId),
    queryFn: () => api<Measurement[]>(`/measurements/customer/${customerId}?garment=${encodeURIComponent(garmentId)}`),
  });

export const useNextNo = (enabled: boolean) =>
  useQuery({ queryKey: keys.nextNo, queryFn: () => api<{ next: number }>("/customers/next-no"), enabled, staleTime: 0 });

export const useAreas = () => useQuery({ queryKey: keys.areas, queryFn: () => api<string[]>("/customers/areas") });

export const usePhoneCheck = (phone: string | null, excludeId?: string) =>
  useQuery({
    queryKey: keys.phoneCheck(phone ?? "", excludeId),
    queryFn: () => api<Customer[]>("/customers/check-phone", { method: "POST", body: { phone, excludeId } }),
    enabled: !!phone,
  });

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { userId: string; pin: string }) => api<{ ok: true }>("/auth/login", { method: "POST", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.me }),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSettled: () => qc.clear(),
  });
}

export function useSaveCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: CustomerInput }) =>
      api<Customer>(`/customers/${id}`, { method: "PUT", body: input }),
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: keys.customer(c.id) });
    },
  });
}

export function useDeleteCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/customers/${id}`, { method: "DELETE" }),
    onSuccess: (_d, id) => {
      qc.removeQueries({ queryKey: keys.customer(id) });
      qc.invalidateQueries({ queryKey: ["customers"] });
    },
  });
}

export function useSaveMeasurement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { customerId: string; garmentTypeId: string; values: Record<string, number>; notes: string }) =>
      api<Measurement>(`/measurements/${ulid()}`, { method: "PUT", body: { ...body, takenAt: Date.now() } }),
    onSuccess: (m) => {
      qc.invalidateQueries({ queryKey: keys.customer(m.customerId) });
      qc.invalidateQueries({ queryKey: ["history", m.customerId] });
      qc.invalidateQueries({ queryKey: keys.recent });
    },
  });
}
