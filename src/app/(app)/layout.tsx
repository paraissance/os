import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { UserAvatar, UserMenu, UserMenuSkeleton } from "@/components/shell/user-menu";
import { Skeleton } from "@/components/ui/primitives";

/**
 * The authenticated shell. The sidebar is static and prerendered; only the
 * user menu reads the session, so it streams in behind its own boundary.
 * Each page checks the session itself (requireUser) before reading data.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell
      userSlot={
        <Suspense fallback={<UserMenuSkeleton />}>
          <UserMenu />
        </Suspense>
      }
      avatarSlot={
        <Suspense fallback={<Skeleton className="size-10 rounded-full" />}>
          <UserAvatar />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
