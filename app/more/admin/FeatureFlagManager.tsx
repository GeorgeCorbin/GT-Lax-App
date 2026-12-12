import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import Colors from '@/constants/Colors';
import { useAppData } from '@/context/AppDataProvider';

// Read-only: the app's settings are managed on the website (Admin > Mobile App, ROOT only).
// This screen shows what this device received from GET /api/v1/config.
const FeatureFlagManager = () => {
  const { featureFlags, links, refreshFeatureFlags } = useAppData();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshFeatureFlags();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <ScrollView style={styles.container} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <Text style={styles.header}>App Settings</Text>
      <Text style={styles.note}>
        These settings are changed on the website under Admin {'>'} Mobile App. Pull down to fetch the latest values.
      </Text>

      <Text style={styles.sectionTitle}>Features</Text>
      {Object.entries(featureFlags).map(([key, flag]) => (
        <View key={key} style={styles.row}>
          <Text style={styles.label}>{key}</Text>
          <Text style={[styles.value, { color: flag.enabled ? 'green' : 'red' }]}>{flag.enabled ? 'On' : 'Off'}</Text>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Links</Text>
      {Object.entries(links).map(([key, value]) => (
        <View key={key} style={styles.row}>
          <Text style={styles.label}>{key}</Text>
          <Text style={styles.value} numberOfLines={1}>{value || 'Hidden'}</Text>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: Colors.background },
  header: { fontSize: 24, fontWeight: 'bold', color: Colors.textPrimary, marginBottom: 8 },
  note: { fontSize: 14, color: Colors.textSecondary, marginBottom: 20 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: Colors.textSecondary, marginTop: 12, marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#ccc', gap: 12 },
  label: { fontSize: 15, color: Colors.textSecondary },
  value: { fontSize: 15, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
});

export default FeatureFlagManager;
