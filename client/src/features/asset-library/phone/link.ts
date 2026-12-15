import { encode } from "uqr";

/** Where a phone records: the secret sits after "#", which browsers never send to a server. */
export function phoneLinkUrl(origin: string, secret: string): string {
  return `${origin.replace(/\/$/u, "")}/record#${secret}`;
}

const SECRET = /^[A-Za-z0-9_-]{43}$/u;

/** The secret from the address bar's "#" part, or null when it is missing or malformed. */
export function secretFromHash(hash: string): string | null {
  const secret = hash.replace(/^#/u, "");
  return SECRET.test(secret) ? secret : null;
}

/** A QR code as one SVG path: a square per dark cell, inside a quiet border. */
export function qrPath(text: string): { readonly size: number; readonly d: string } {
  const { data, size } = encode(text, { ecc: "M", border: 2 });
  const squares: string[] = [];
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) squares.push(`M${x} ${y}h1v1h-1z`);
    }),
  );
  return { size, d: squares.join("") };
}
