import { forwardRef, type AnchorHTMLAttributes } from "react";
import { Link } from "@tanstack/react-router";

/**
 * Link for app routes given as plain strings ("/app/cuti/lv-123"), which is
 * how the shared components and the request registry pass them around.
 * Inside a screen you can still use TanStack's typed `<Link to=... params=...>`.
 */
export const AppLink = forwardRef<
  HTMLAnchorElement,
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { to: string; replace?: boolean }
>(function AppLink({ to, replace, ...rest }, ref) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return <Link ref={ref} to={to as any} replace={replace} {...rest} />;
});
