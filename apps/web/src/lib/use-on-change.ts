import { useState } from "react";

/** Calls `onChange` during render when `value` changes: React's pattern for resetting state from props without an effect. */
export function useOnChange<T>(value: T, onChange: (value: T) => void) {
  const [previous, setPrevious] = useState(value);
  if (!Object.is(previous, value)) {
    setPrevious(value);
    onChange(value);
  }
}
