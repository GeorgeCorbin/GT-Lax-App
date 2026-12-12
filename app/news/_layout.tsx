import { Stack } from 'expo-router';
import Colors from '@/constants/Colors';
import { StyleSheet, StatusBar, View } from 'react-native';
import React from 'react';

export default function NewsLayout() {
  return (
      <>
        <StatusBar barStyle="dark-content" />
        {/* Container with top padding for space buffer */}
        <View style={styles.container}>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" options={{ title: 'News' }} />
            <Stack.Screen name="Articles" options={{ title: 'Articles' }} />
          </Stack>
        </View>
      </>
    );
  }

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
