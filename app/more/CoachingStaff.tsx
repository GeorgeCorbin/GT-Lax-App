import React, { useState, useEffect } from 'react';
import { View, Text, Image, ScrollView } from 'react-native';
import AnimatedHeaderLayout from '@/components/AnimatedHeaderLayout';
import Colors from '@/constants/Colors';
import { styles } from '@/constants/styles/coachingStaff';
import { apiGet, resolveAssetUrl } from '@/utils/apiClient';

const CoachingStaff = () => {
  interface CoachingStaffMember {
    name: string;
    title: string;
    photo: string | null;
    bio: string;
  }
  type ApiCoach = { name: string; title: string | null; positionGroup: string | null; photoUrl: string | null; bioShort: string | null };
  
  const [CoachingStaffData, setCoachingStaffData] = useState<CoachingStaffMember[]>([]);

  useEffect(() => {
    const fetchCoachingStaff = async () => {
      try {
        // Coaches are managed on the website (Admin > Coaches), in the order set there
        const { data } = await apiGet<ApiCoach[]>('/coaches');
        setCoachingStaffData(
          data.map((c) => ({
            name: c.name,
            title: [c.title, c.positionGroup].filter(Boolean).join(', '),
            photo: resolveAssetUrl(c.photoUrl),
            bio: c.bioShort ?? '',
          }))
        );
      } catch (error) {
        console.error('Error fetching coaching staff:', error);
      }
    };

    fetchCoachingStaff();
  }, []);

  return (
    <AnimatedHeaderLayout headerText="Coaching Staff" backgroundColor={Colors.background}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Coaching Staff</Text>
        {CoachingStaffData.map((coach, index) => (
          <View key={index} style={styles.memberRow}>
            {/* <Text style={styles.position}>{coach.title}</Text> */}
            <View style={styles.rowContainer}>
              {/* <View style={styles.photoContainer}>
                <Image source={{ uri: coach.photo }} style={styles.photo} />
              </View>
              <View style={styles.textContainer}>
                <Text style={styles.name}>{coach.name}</Text>
                <Text style={styles.bio}>{coach.bio}</Text>
              </View> */}
              <View style={styles.photoContainer}>
                {coach.photo ? <Image source={{ uri: coach.photo }} style={styles.photo} /> : <View style={styles.photo} />}
              </View>
              <View style={styles.textContainer}>
                <Text style={styles.name}>{coach.name}</Text>
                <Text style={styles.position}>{coach.title}</Text>
              </View>
            </View>
            <View style={styles.bioContainer}>
              <Text style={styles.bio}>{coach.bio}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </AnimatedHeaderLayout>
  );
};

export default CoachingStaff;
