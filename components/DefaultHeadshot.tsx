import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

/**
 * Filler headshot for players without a photo, bundled with the app
 * (assets/images/headshot_default.jpg, 164x253): a white image with the GT logo in its
 * upper-middle. The logo spans 75% of the image width and is centered 59% across and 43% down.
 * Update these if the image is replaced with a different layout.
 */
const FILLER_IMAGE = require('@/assets/images/headshot_default.jpg');
const IMAGE_WIDTH = 164;
const IMAGE_HEIGHT = 253;
const LOGO_WIDTH_FRACTION = 0.75;
const LOGO_CENTER_X = 0.591;
const LOGO_CENTER_Y = 0.429;

/** Players without a headshot have an empty imageUrl. */
export const isDefaultHeadshot = (url: string | null | undefined): boolean => !url;

/**
 * Renders the filler headshot with the whole GT logo centered in the parent frame, at `logoWidth`
 * points wide, on white. The parent should clip (overflow: 'hidden') and have a size.
 */
export default function DefaultHeadshot({ logoWidth }: { logoWidth: number }) {
  const width = logoWidth / LOGO_WIDTH_FRACTION;
  const height = (width * IMAGE_HEIGHT) / IMAGE_WIDTH;
  return (
    <View style={styles.fill}>
      <Image
        source={FILLER_IMAGE}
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
    ...StyleSheet.absoluteFill,
    backgroundColor: '#fff',
  },
});
