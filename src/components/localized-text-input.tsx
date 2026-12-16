import { TextInput, type TextInputProps } from "react-native";

import {
  translateText,
  useAppLanguage,
} from "@/components/app-language-provider";

export function LocalizedTextInput(props: TextInputProps) {
  const { language } = useAppLanguage();
  return (
    <TextInput
      {...props}
      placeholder={
        props.placeholder
          ? translateText(props.placeholder, language)
          : props.placeholder
      }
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
