import { forwardRef, type AnchorHTMLAttributes } from "react";
import { wpHref } from "./hc";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string | { pathname?: string; hash?: string };
  prefetch?: unknown;
  scroll?: unknown;
  replace?: unknown;
  shallow?: unknown;
  locale?: unknown;
};

const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, prefetch: _p, scroll: _s, replace: _r, shallow: _sh, locale: _l, ...rest }, ref) {
  const h = typeof href === "string" ? href : `${href.pathname ?? ""}${href.hash ? `#${href.hash}` : ""}`;
  return <a ref={ref} href={wpHref(h)} {...rest} />;
});
export default Link;
