// react95's original hook calls findDOMNode, which React 19 removed. Only its Slider uses it.
import type { SyntheticEvent } from "react";

export function useIsFocusVisible() {
  return {
    isFocusVisible: (event: SyntheticEvent) => {
      try {
        return (event.target as Element).matches(":focus-visible");
      } catch {
        return false;
      }
    },
    onBlurVisible: () => {},
    ref: () => {},
  };
}
