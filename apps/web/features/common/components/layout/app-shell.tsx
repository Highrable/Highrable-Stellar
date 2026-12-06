"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { AppModeProvider, ModeBanner, useAppMode } from "@/features/mode";
import { SidebarInset, SidebarProvider } from "@repo/ui/components/ui/sidebar";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { AppSidebar } from "./app-sidebar";
import { Header } from "./header";

function matchesRouteTree(pathname: string, root: string) {
  return pathname === root || pathname.startsWith(`${root}/`);
}

/**
 * Starts each newly visited page at the top. Next.js only scrolls when the new
 * page is out of view, which misses pages under our sticky header. Back/forward
 * navigation is left alone so the browser can restore the previous position.
 */
function useScrollToTopOnNavigate(pathname: string) {
  const isHistoryNavigation = useRef(false);
  const previousPathname = useRef(pathname);

  useEffect(() => {
    const handlePopState = () => {
      isHistoryNavigation.current = true;
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;

    if (isHistoryNavigation.current) {
      isHistoryNavigation.current = false;
      return;
    }
    if (window.location.hash) return;

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);
}

/** Sends the user to the home page whenever their wallet goes from connected to disconnected. */
function useRedirectHomeOnDisconnect(isConnected: boolean) {
  const router = useRouter();
  const wasConnected = useRef(isConnected);

  useEffect(() => {
    if (wasConnected.current && !isConnected) {
      router.push("/");
    }
    wasConnected.current = isConnected;
  }, [isConnected, router]);
}

function ShellFrame({ children, pathname }: { children: React.ReactNode; pathname: string }) {
  const { isConnected } = useHighrableWalletIdentity();
  useRedirectHomeOnDisconnect(isConnected);
  const { mode } = useAppMode();
  const isAdminRoute = matchesRouteTree(pathname, "/admin");
  const showSidebar =
    isConnected || !(matchesRouteTree(pathname, "/marketplace") || pathname === "/post-job");
  const activeMode = isAdminRoute ? "admin" : mode;
  const productUi =
    matchesRouteTree(pathname, "/messages") || matchesRouteTree(pathname, "/newsfeed")
      ? undefined
      : "refresh";

  // Portals render outside this frame, so mirror the route theme on <html> too.
  useEffect(() => {
    const { dataset } = document.documentElement;
    dataset.mode = activeMode;
    if (productUi) {
      dataset.productUi = productUi;
    } else {
      delete dataset.productUi;
    }
    return () => {
      delete dataset.mode;
      delete dataset.productUi;
    };
  }, [activeMode, productUi]);

  return (
    <div
      data-mode={activeMode}
      data-product-ui={productUi}
      className="min-h-screen bg-(--mode-page) text-foreground"
    >
      <SidebarProvider enableKeyboardShortcut={showSidebar}>
        {showSidebar && <AppSidebar />}
        <SidebarInset className="min-w-0 bg-muted/60">
          <Header showSidebarToggle={showSidebar} />
          {isAdminRoute ? null : <ModeBanner />}
          <div className="hr-app-main mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}

/** Wraps route content with the shared Highrable navigation shell. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isMarketingRoute = pathname === "/" || pathname === "/home";

  useScrollToTopOnNavigate(pathname);

  if (isMarketingRoute) {
    return <>{children}</>;
  }

  return (
    <AppModeProvider>
      <ShellFrame pathname={pathname}>{children}</ShellFrame>
    </AppModeProvider>
  );
}
