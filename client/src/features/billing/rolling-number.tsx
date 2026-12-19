import { type CSSProperties, type ReactNode } from "react";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * Text whose digits roll up or down to their new value when it changes, like a
 * counter. Columns are keyed from the right, so S$129 rolling to S$119 moves
 * only the middle digit. Screen readers get the plain text.
 */
export function RollingNumber({ value, className }: { value: string; className?: string }): ReactNode {
  const chars = [...value];
  return (
    <span className={className} aria-label={value} role="text">
      {chars.map((char, index) => {
        const key = chars.length - index;
        if (!/\d/.test(char)) {
          return (
            <span key={`c${key}`} aria-hidden>
              {char}
            </span>
          );
        }
        return (
          <span key={`d${key}`} className="bs-roll" aria-hidden>
            <span className="bs-roll-col" style={{ "--roll": Number(char) } as CSSProperties}>
              {DIGITS.map((digit) => (
                <span key={digit}>{digit}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
