import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { cropImageLayout, type CropSetting } from '@/utils/headshotCrop';

/**
 * A player headshot cropped with the website's Headshot Crop setting. Fills its parent, which
 * should have a size and clip (overflow: 'hidden').
 */
export default function CroppedHeadshot({ uri, crop }: { uri: string; crop: CropSetting }) {
  const { style, contentPosition } = cropImageLayout(crop);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image source={{ uri }} style={style} contentFit="cover" contentPosition={contentPosition} cachePolicy="memory-disk" />
    </View>
  );
}
