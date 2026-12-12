import { hc } from "./hc";

export function usePathname(): string {
  return hc().nextPath;
}
export function useRouter() {
  return { push: (u: string) => (location.href = u), replace: (u: string) => location.replace(u), back: () => history.back(), refresh: () => location.reload(), prefetch: () => {} };
}
export function useSearchParams() {
  return new URLSearchParams(location.search);
}
