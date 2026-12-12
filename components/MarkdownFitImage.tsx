import FitImage from 'react-native-fit-image';
import type { ComponentType, ReactElement } from 'react';
import type { ImageStyle, StyleProp } from 'react-native';

type MarkdownFitImageProps = {
  style?: StyleProp<ImageStyle>;
  source: { uri: string };
  accessible?: boolean;
  accessibilityLabel?: string;
  children?: ReactElement;
};

const MarkdownFitImage = FitImage as unknown as ComponentType<MarkdownFitImageProps>;

export default MarkdownFitImage;
