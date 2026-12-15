import { GeistMono } from "geist/font/mono";
import localFont from "next/font/local";

/** Satoshi, the one text font (as in Lumo). One variable file covers weights 300 to 900. */
export const satoshi = localFont({
  src: "./fonts/Satoshi-Variable.woff2",
  weight: "300 900",
  style: "normal",
  display: "swap",
  variable: "--font-satoshi",
});

/** Numbers, timecodes and code. */
export const mono = GeistMono;

export const fontVariables = `${satoshi.variable} ${mono.variable}`;
