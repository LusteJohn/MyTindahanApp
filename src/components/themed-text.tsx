import { Children } from 'react';
import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, StoreColors, ThemeColor } from '@/constants/theme';
import { useAppLanguage, translateText } from '@/components/app-language-provider';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
  translate?: boolean;
};

export function ThemedText({
  style,
  type = 'default',
  themeColor,
  translate = true,
  children,
  accessibilityLabel,
  ...rest
}: ThemedTextProps) {
  const theme = useTheme();
  const { language } = useAppLanguage();
  const translatedChildren = translate
    ? Children.map(children, (child) =>
        typeof child === 'string' ? translateText(child, language) : child,
      )
    : children;

  return (
    <Text
      style={[
        { color: theme[themeColor ?? 'text'] },
        styles[type],
        type === 'linkPrimary' && { color: StoreColors.primary },
        style,
      ]}
      {...rest}
      accessibilityLabel={
        accessibilityLabel
          ? translateText(accessibilityLabel, language)
          : accessibilityLabel
      }>
      {translatedChildren}
    </Text>
  );
}

const styles = StyleSheet.create({
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    fontSize: 48,
    fontWeight: 600,
    lineHeight: 52,
  },
  subtitle: {
    fontSize: 32,
    lineHeight: 44,
    fontWeight: 600,
  },
  link: {
    lineHeight: 30,
    fontSize: 14,
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: 14,
    color: '#3c87f7',
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
