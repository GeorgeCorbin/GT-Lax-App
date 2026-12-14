import { Stack } from 'expo-router';
import Colors from '@/constants/Colors';
import { StyleSheet, StatusBar, View } from 'react-native';
import React from 'react';

export default function MoreLayout() {
  return (
      <>
        <StatusBar barStyle="dark-content" />
        {/* Container with top padding for space buffer */}
        <View style={styles.container}>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" options={{ title: 'More' }} />
            <Stack.Screen name="StudentBoard" options={{ title: 'Student Board' }} />
            <Stack.Screen name="CoachingStaff" options={{ title: 'Coaching Staff' }} />
            <Stack.Screen name="Notifications" options={{ title: 'Notifications' }} />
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
