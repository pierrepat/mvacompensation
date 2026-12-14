"use client";

import { useEffect } from "react";
import { captureAttribution } from "@/lib/attribution";

/** Records where this visit came from, on whatever page the visitor lands. */
export function AttributionCapture() {
  useEffect(() => {
    captureAttribution();
  }, []);
  return null;
}
