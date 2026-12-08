"use client";

import * as React from "react";

const mobileQuery = "(width < 48rem)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function useIsMobile() {
  return React.useSyncExternalStore<boolean | undefined>(
    subscribe, () => window.matchMedia(mobileQuery).matches, () => undefined,
  );
}
