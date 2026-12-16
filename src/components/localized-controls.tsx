import { Image, Pressable } from "react-native";
import type { ComponentProps } from "react";

import {
  translateText,
  useAppLanguage,
} from "@/components/app-language-provider";

export function LocalizedPressable(
  props: ComponentProps<typeof Pressable>,
) {
  const { language } = useAppLanguage();
  return (
    <Pressable
      {...props}
      accessibilityLabel={
        props.accessibilityLabel
          ? translateText(props.accessibilityLabel, language)
          : props.accessibilityLabel
      }
      accessibilityHint={
        props.accessibilityHint
          ? translateText(props.accessibilityHint, language)
          : props.accessibilityHint
      }
    />
  );
}

export function LocalizedImage(props: ComponentProps<typeof Image>) {
  const { language } = useAppLanguage();
  return (
    <Image
      {...props}
      accessibilityLabel={
        props.accessibilityLabel
          ? translateText(props.accessibilityLabel, language)
          : props.accessibilityLabel
      }
    />
  );
}
