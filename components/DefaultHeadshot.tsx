import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

/**
 * Filler headshot (headshot_default.png, 164x253): a white image with the GT logo in its
 * upper-middle. The logo spans 75% of the image width and is centered 59% across and 43% down.
 * Measured from the hosted file; update these if the file is replaced with a different layout.
 */
const IMAGE_WIDTH = 164;
const IMAGE_HEIGHT = 253;
const LOGO_WIDTH_FRACTION = 0.75;
const LOGO_CENTER_X = 0.591;
const LOGO_CENTER_Y = 0.429;

export const isDefaultHeadshot = (url: string | null | undefined): boolean =>
  !!url && url.includes('headshot_default');

/**
 * Renders the filler headshot with the whole GT logo centered in the parent frame, at `logoWidth`
 * points wide, on white. The parent should clip (overflow: 'hidden') and have a size.
 */
export default function DefaultHeadshot({ uri, logoWidth }: { uri: string; logoWidth: number }) {
  const width = logoWidth / LOGO_WIDTH_FRACTION;
  const height = (width * IMAGE_HEIGHT) / IMAGE_WIDTH;
  return (
    <View style={styles.fill}>
      <Image
        source={{ uri }}
        resizeMode="stretch"
        style={{
          position: 'absolute',
          width,
          height,
          // Put the logo's center on the frame's center
          left: '50%',
          top: '50%',
          marginLeft: -LOGO_CENTER_X * width,
          marginTop: -LOGO_CENTER_Y * height,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#fff',
  },
});
