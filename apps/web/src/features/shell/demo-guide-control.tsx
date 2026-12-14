"use client";

import { createContext, useContext } from "react";

/**
 * Opens the demo guide's drawer, which the shell owns: the top bar's Demo
 * guide button and the Events page's demo notice both open the same one.
 * Undefined outside the demo, or outside the shell (a test of one page).
 */
const DemoGuideControl = createContext<(() => void) | undefined>(undefined);

export const DemoGuideControlProvider = DemoGuideControl.Provider;

export function useOpenDemoGuide(): (() => void) | undefined {
  return useContext(DemoGuideControl);
}
