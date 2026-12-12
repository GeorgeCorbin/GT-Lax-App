import React from 'react';
import { Alert, Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Colors from '@/constants/Colors';

// Store pages for this app (App Store id from eas.json, Android package from app.config.js)
const STORE_URL = Platform.select({
  ios: 'https://apps.apple.com/app/id6740790039',
  android: 'https://play.google.com/store/apps/details?id=com.gtlacrosse.app',
  default: 'https://www.gtlacrosse.com/',
});

// Shown instead of the app when the website's minimum supported version is newer than this build
const UpdateRequired = () => (
  <View style={styles.container}>
    <Text style={styles.title}>Update Required</Text>
    <Text style={styles.body}>
      This version of the GT Lacrosse app is no longer supported. Please update to the latest version to keep following the Yellow Jackets.
    </Text>
    <TouchableOpacity
      style={styles.button}
      onPress={() =>
        Linking.openURL(STORE_URL).catch(() =>
          Alert.alert('Could not open the store', 'Search for "GT Lacrosse" in the App Store or Google Play to update.')
        )
      }
    >
      <Text style={styles.buttonText}>Update Now</Text>
    </TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: Colors.background,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 16,
    textAlign: 'center',
  },
  body: {
    fontSize: 18,
    lineHeight: 24,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: 32,
  },
  button: {
    backgroundColor: Colors.darkNavyTint,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 10,
  },
  buttonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
});

export default UpdateRequired;
