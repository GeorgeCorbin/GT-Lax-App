import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import AnimatedHeaderLayout from '@/components/AnimatedHeaderLayout';
import Colors from '@/constants/Colors';
import {
  currentNotificationAuthorization,
  DEFAULT_NOTIFICATION_PREFERENCES,
  loadNotificationPreferences,
  NotificationPreferences,
  registerPushDevice,
  updateNotificationPreferences,
} from '@/utils/pushNotifications';

const TOPICS: { key: keyof NotificationPreferences; title: string; description: string }[] = [
  { key: 'articles', title: 'Articles', description: 'New Georgia Tech Lacrosse stories and digests' },
  { key: 'finalScores', title: 'Final scores', description: 'Results when Georgia Tech games become final' },
  { key: 'gameReminders', title: 'Game reminders', description: 'Reminders shortly before games with a confirmed start time' },
  { key: 'announcements', title: 'Announcements', description: 'Important messages sent by the team staff' },
];

const authorizationCopy = (status: string): string => {
  if (status === 'authorized' || status === 'provisional') return 'System notifications are enabled for this app.';
  if (status === 'denied') return 'System notifications are off. Topic choices are saved, but the device will not show notifications until permission is enabled.';
  return 'Notification permission has not been requested on this device yet.';
};

export default function NotificationPreferencesScreen() {
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [authorization, setAuthorization] = useState('undetermined');
  const [loading, setLoading] = useState(true);
  const [requestingPermission, setRequestingPermission] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadNotificationPreferences(), currentNotificationAuthorization()])
      .then(([storedPreferences, status]) => {
        if (cancelled) return;
        setPreferences(storedPreferences);
        setAuthorization(status);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const updateTopic = (key: keyof NotificationPreferences, value: boolean) => {
    setPreferences((current) => ({ ...current, [key]: value }));
    void updateNotificationPreferences({ [key]: value });
  };

  const enableNotifications = async () => {
    setRequestingPermission(true);
    try {
      const permissions = await Notifications.requestPermissionsAsync();
      const granted = permissions.granted || permissions.status === 'granted';
      if (granted) {
        await registerPushDevice().catch(() => null);
        setAuthorization('authorized');
      } else {
        setAuthorization('denied');
        Alert.alert('Notifications disabled', 'You can enable notifications later in your device settings.');
      }
    } finally {
      setRequestingPermission(false);
    }
  };

  return (
    <AnimatedHeaderLayout headerText="" backgroundColor={Colors.background}>
      <View style={styles.container}>
        <Text style={styles.title}>Notifications</Text>
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={Colors.loadingWheel} />
          </View>
        ) : (
          <>
            <View style={styles.permissionBox}>
              <Text style={styles.permissionText}>{authorizationCopy(authorization)}</Text>
              {authorization === 'undetermined' && Platform.OS !== 'web' && (
                <TouchableOpacity style={styles.button} disabled={requestingPermission} onPress={enableNotifications}>
                  <Text style={styles.buttonText}>{requestingPermission ? 'Requesting…' : 'Enable notifications'}</Text>
                </TouchableOpacity>
              )}
              {authorization === 'denied' && Platform.OS !== 'web' && (
                <TouchableOpacity style={styles.button} onPress={() => Linking.openSettings()}>
                  <Text style={styles.buttonText}>Open device settings</Text>
                </TouchableOpacity>
              )}
            </View>

            {TOPICS.map((topic) => (
              <View key={topic.key} style={styles.topicRow}>
                <View style={styles.topicTextBox}>
                  <Text style={styles.topicTitle}>{topic.title}</Text>
                  <Text style={styles.topicDescription}>{topic.description}</Text>
                </View>
                <Switch
                  value={preferences[topic.key]}
                  onValueChange={(value) => updateTopic(topic.key, value)}
                  trackColor={{ false: Colors.piMile, true: Colors.techGold }}
                  thumbColor={Colors.white}
                />
              </View>
            ))}

            <Text style={styles.footer}>
              Automated notifications are limited and grouped by the website so game days do not produce a long chain of alerts.
            </Text>
          </>
        )}
      </View>
    </AnimatedHeaderLayout>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 20,
    backgroundColor: Colors.background,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    fontFamily: 'roboto-regular-bold',
    color: Colors.textPrimary,
    marginBottom: 12,
  },
  loadingBox: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  permissionBox: {
    borderWidth: 1,
    borderColor: Colors.piMile,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    backgroundColor: Colors.diploma,
  },
  permissionText: {
    fontSize: 15,
    lineHeight: 21,
    color: Colors.grayMatter,
    fontFamily: 'roboto-regular',
  },
  button: {
    alignSelf: 'flex-start',
    marginTop: 12,
    backgroundColor: Colors.buttonPrimary.background,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  buttonText: {
    color: Colors.buttonPrimary.text,
    fontWeight: 'bold',
    fontFamily: 'roboto-regular-bold',
  },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.piMile,
  },
  topicTextBox: {
    flex: 1,
    paddingRight: 16,
  },
  topicTitle: {
    fontSize: 19,
    color: Colors.textSecondary,
    fontWeight: 'bold',
    fontFamily: 'roboto-regular-bold',
  },
  topicDescription: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 19,
    color: Colors.grayMatter,
    fontFamily: 'roboto-regular',
  },
  footer: {
    marginTop: 18,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.gray,
    textAlign: 'center',
    fontFamily: 'roboto-regular',
  },
});
