import React, { useState, useEffect } from 'react';
import { View, Text, Image, ScrollView } from 'react-native';
import AnimatedHeaderLayout from '@/components/AnimatedHeaderLayout';
import Colors from '@/constants/Colors';
import { styles } from '@/constants/styles/studentBoard';
import { apiGet, resolveAssetUrl } from '@/utils/apiClient';
import { useAppData } from '@/context/AppDataProvider';

const StudentBoard = () => {
  interface StudentBoardMember {
    name: string;
    title: string;
    photo: string | null;
    bio: string;
  }
  type ApiStaff = { id: string; name: string; title: string | null; photoUrl: string | null; bio: string | null };
  
  const [studentBoardData, setStudentBoardData] = useState<StudentBoardMember[]>([]);
  const { featureFlags } = useAppData();
  const hidden = featureFlags.student_officers?.enabled === false;

  useEffect(() => {
    const fetchStudentBoard = async () => {
      try {
        // Edited on the website under Admin > Mobile App > Student Board
        const { data } = await apiGet<ApiStaff[]>('/staff');
        setStudentBoardData(
          data.map((m) => ({ name: m.name, title: m.title ?? '', photo: resolveAssetUrl(m.photoUrl), bio: m.bio ?? '' }))
        );
      } catch (error) {
        console.error('Error fetching student board data:', error);
      }
    };

    if (!hidden) fetchStudentBoard();
  }, [hidden]);

  return (
    <AnimatedHeaderLayout headerText="" backgroundColor={Colors.background}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Student Officers</Text>
        {hidden && <Text style={styles.bio}>Student officers are not available right now.</Text>}
        {!hidden && studentBoardData.map((member, index) => (
          <View key={index} style={styles.memberRow}>
            <View style={styles.photoContainer}>
              <Text style={styles.position}>{member.title}</Text>
              {member.photo ? <Image source={{ uri: member.photo }} style={styles.photo} /> : <View style={styles.photo} />}
            </View>
            <View style={styles.textContainer}>
              <Text style={styles.name}>{member.name}</Text>
              <Text style={styles.bio}>{member.bio}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </AnimatedHeaderLayout>
  );
};

export default StudentBoard;
