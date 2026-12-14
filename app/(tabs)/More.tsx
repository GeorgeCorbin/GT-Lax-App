import React from 'react';
import { View, Text, TouchableOpacity, Linking, Alert } from 'react-native';
import styles from '../../constants/styles/more';
import AnimatedHeaderLayout from '@/components/AnimatedHeaderLayout';
import Constants from 'expo-constants';
import Icon from 'react-native-vector-icons/Ionicons';
import { Link } from 'expo-router';
import { useAppData } from '@/context/AppDataProvider';
import { trackExternalLink } from '@/utils/analytics';

const version = Constants.expoConfig?.version ?? 'Unknown';

// Social Media and Contact rows; the addresses are edited on the website (Admin > Mobile App)
const SOCIAL_ROWS = [
  { key: 'website', label: 'Visit our Website' },
  { key: 'instagram', label: 'Visit us on Instagram' },
  { key: 'twitter', label: 'Visit us on Twitter' },
  { key: 'youtube', label: 'Visit us on YouTube' },
  { key: 'facebook', label: 'Visit us on Facebook' },
];
const CONTACT_ROWS = [
  { key: 'teamEmail', label: 'Contact Team' },
  { key: 'developerEmail', label: 'Contact the Developer' },
];

const MoreScreen = () => {
  const { links, featureFlags } = useAppData();
  // Hidden only when the website turns it off; shown while settings are still loading
  const showStudentOfficers = featureFlags.student_officers?.enabled !== false;

  const openLink = (key: string, email: boolean) => {
    const url = email ? `mailto:${links[key]}` : links[key];
    trackExternalLink(url, email ? 'email' : key === 'website' ? 'website' : 'social');
    Linking.openURL(url).catch(() =>
      Alert.alert('Could not open link', email ? `Email us at ${links[key]}` : links[key])
    );
  };

  const linkRow = ({ key, label }: { key: string; label: string }, email = false) =>
    links[key] ? (
      <TouchableOpacity
        key={key}
        style={styles.row}
        onPress={() => openLink(key, email)}>
        <Text style={styles.rowText}>{label}</Text>
        <Icon name="chevron-forward" style={styles.arrowIcon} />
      </TouchableOpacity>
    ) : null;

  return (
    <AnimatedHeaderLayout headerText="" backgroundColor={styles.container.backgroundColor}>

      {/* Settings Section */}
      <View style={styles.section}>
        <Text style={styles.sectionHeader}>Settings</Text>
        <View style={styles.row}>
          <Link href="/more/Notifications" style={styles.rowText}>
            Notifications
          </Link>
          <Link href="/more/Notifications" style={styles.rowArrow}>
            <Icon name="chevron-forward" style={styles.arrowIcon} />
          </Link>
        </View>
      </View>

      {/* About Section */}
      <View style={styles.section}>
        <Text style={styles.sectionHeader}>About</Text>
        <View style={styles.row}>
          <Link href="/more/TeamHistory" style={styles.rowText}>
              What is Georgia Tech Lacrosse?
          </Link>
          <Link href="/more/TeamHistory" style={styles.rowArrow}>
            <Icon name="chevron-forward" style={styles.arrowIcon} />
          </Link>
        </View>
        <View style={styles.row}>
          <Link href="/more/LeagueInfo" style={styles.rowText}>
              What are the MCLA & SELC?
          </Link>
          <Link href="/more/LeagueInfo" style={styles.rowArrow}>
            <Icon name="chevron-forward" style={styles.arrowIcon} />
          </Link>
        </View>
        <View style={styles.row}>
          <Link href="/more/TeamSuccess" style={styles.rowText}>
              Team Success
          </Link>
          <Link href="/more/TeamSuccess" style={styles.rowArrow}>
            <Icon name="chevron-forward" style={styles.arrowIcon} />
          </Link>
        </View>
      </View>

      {/* Front Office Section */}
      <View style={styles.section}>
        <Text style={styles.sectionHeader}>Front Office</Text>
        {showStudentOfficers && (
          <View style={styles.row}>
            <Link href="/more/StudentBoard" style={styles.rowText}>
              Student Officers
            </Link>
            <Link href="/more/StudentBoard" style={styles.rowArrow}>
              <Icon name="chevron-forward" style={styles.arrowIcon} />
            </Link>
          </View>
        )}
        <View style={styles.row}>
          <Link href="/more/CoachingStaff" style={styles.rowText}>
            Coaching Staff
          </Link>
          <Link href="/more/CoachingStaff" style={styles.rowArrow}>
            <Icon name="chevron-forward" style={styles.arrowIcon} />
          </Link>
        </View>
      </View>

      {/* Social Media Section */}
      {SOCIAL_ROWS.some((r) => links[r.key]) && (
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>Social Media</Text>
          {SOCIAL_ROWS.map((r) => linkRow(r))}
        </View>
      )}

      {/* Contact Section */}
      {CONTACT_ROWS.some((r) => links[r.key]) && (
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>Contact</Text>
          {CONTACT_ROWS.map((r) => linkRow(r, true))}
        </View>
      )}

      {/* Fine Print */}
      <View style={styles.finePrintContainer}>
        <Text style={styles.finePrint}>Developed by George Corbin #31</Text>
        <Text style={styles.finePrint}>Player from 2022 - 2026</Text>
        <Text style={styles.finePrint}>Version {version}</Text>
      </View>
    </AnimatedHeaderLayout>
  );
};

export default MoreScreen;
