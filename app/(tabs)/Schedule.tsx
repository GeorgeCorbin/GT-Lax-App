import React, { useState, useEffect } from 'react';
import { View, Text, ActivityIndicator, Pressable, Alert } from 'react-native';
import { Image } from 'expo-image';
import styles from '../../constants/styles/schedule'; // Updated path for styles
import AnimatedHeaderLayout from '@/components/AnimatedHeaderLayout';
import Colors from '@/constants/Colors';
import { SelectList } from 'react-native-dropdown-select-list';
import AntDesign from 'react-native-vector-icons/AntDesign';
import { useAppData } from '@/context/AppDataProvider';
import { useRouter } from 'expo-router';
import { loadTeamLogos, getTeamLogoSource, getRankingForTeamOnDate } from '@/utils/gameUtils';
import { Game } from '@/utils/apiMappers';
import { apiGet } from '@/utils/apiClient';
import { formatSeasonLabel } from '@/utils/seasonUtils';

type ApiSeason = { id: string; label: string; startDate: string; endDate: string };
type SeasonOption = { key: string; value: string; apiLabel: string };

// Pick the season whose date range contains today, otherwise the newest one
const getCurrentSeason = (seasons: ApiSeason[]): ApiSeason | undefined => {
  const today = new Date().toISOString().slice(0, 10);
  return seasons.find((s) => s.startDate <= today && today <= s.endDate) ?? seasons[0];
};

const toSeasonOption = (season: ApiSeason): SeasonOption => ({
  key: season.id,
  value: formatSeasonLabel(season.label),
  apiLabel: season.label,
});

// Preload the team logos
const assetsLink = require.context('../../assets/images/Opponent_Logos', false, /\.(png|jpe?g|svg)$/);
const teamLogos = loadTeamLogos(assetsLink);

const location = (game: Game): string => {
  const base = game.isNeutral
    ? game.venue?.name || 'Neutral Site'
    : game.isHome
      ? game.venue?.name || 'Roe Stamps Field'
      : 'Away';
  if (game.eventType === 'regular') return base;
  return `${base}\n${game.eventType}${game.context ? ` ${game.context}` : ''}`;
};

const timeText = (game: Game): string => {
  if (game.status === 'postponed') return 'Postponed';
  if (!game.hasTime) return 'Time TBA';
  return new Date(game.pubDate).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

const resultText = (game: Game): string => {
  const label = game.result === 'W' ? 'Win' : game.result === 'T' ? 'Tie' : 'Loss';
  return `${label}${game.overtime ? ' - OT' : ''}`;
};

const Schedule = () => {
  const { schedule, loading, fetchScheduleForSeason, rankings, loadingRankings, featureFlags, loadingFeatureFlags } = useAppData();
  const router = useRouter();
  const [record, setRecord] = useState({ wins: 0, losses: 0 });
  const [divisionRecord, setDivisionRecord] = useState({ wins: 0, losses: 0 });
  const [seasons, setSeasons] = useState<SeasonOption[]>([]);
  const [selectedSeasonKey, setSelectedSeasonKey] = useState('');
  const selectedSeason = seasons.find((option) => option.key === selectedSeasonKey);
  const [completedGames, setCompletedGames] = useState<Game[]>([]);
  const [upcomingGames, setUpcomingGames] = useState<Game[]>([]);
  const [cancelledGames, setCancelledGames] = useState<Game[]>([]);
  const [awayRanking, setAwayRanking] = useState<number | null>(null);
  const [homeRanking, setHomeRanking] = useState<number | null>(null);

  useEffect(() => {
    // Season labels come from the API (e.g. "2026-2027", "2025-26"), so they can't be generated locally
    apiGet<ApiSeason[]>('/seasons')
      .then(({ data }) => {
        setSeasons(data.map(toSeasonOption));
        const currentSeason = getCurrentSeason(data);
        if (currentSeason) setSelectedSeasonKey(currentSeason.id);
      })
      .catch((error) => console.error('Error fetching seasons:', error));
  }, []);

  useEffect(() => {
    // Fetch new season each time user picks differently
    if (selectedSeason?.apiLabel) fetchScheduleForSeason(selectedSeason.apiLabel);
  }, [selectedSeason?.apiLabel]);

  useEffect(() => {
    if (!loading) {
      const completed = schedule.filter((game: Game) => game.status === 'final');
      const upcoming = schedule.filter((game: Game) => game.status === 'scheduled' || game.status === 'postponed');
      const cancelled = schedule.filter((game: Game) => game.status === 'cancelled');

      // Calculate the record
      const record = completed.reduce(
        (acc: { wins: number; losses: number }, game: Game) => {
          if (game.result === 'W') acc.wins++;
          else acc.losses++;
          return acc;
        },
        { wins: 0, losses: 0 }
      );
      
      // Region games are flagged by the API; older API versions don't send the flag, so fall back to the team list
      const regionTeams = ['Georgia', 'Alabama', 'South Carolina'];
      const isRegionGame = (game: Game) =>
        game.eventType === 'regular' &&
        (game.isRegion ?? (regionTeams.includes(game.awayTeam) || regionTeams.includes(game.homeTeam)));

      const divisionRecord = completed.reduce(
        (acc: { wins: number; losses: number }, game: Game) => {
          if (isRegionGame(game)) {
            if (game.result === 'W') acc.wins++;
            else acc.losses++;
          }
          return acc;
        },
        { wins: 0, losses: 0 }
      );

      setCompletedGames(completed);
      setUpcomingGames(upcoming);
      setCancelledGames(cancelled);
      setRecord(record);
      setDivisionRecord(divisionRecord);
    }
  }, [loading, schedule]);

  if (loading || !selectedSeason) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.loadingWheel} />
      </View>
    );
  }

  return (
    <AnimatedHeaderLayout
      headerText="Schedule"
      recordText={`${record.wins}-${record.losses} (${divisionRecord.wins}-${divisionRecord.losses})`}
      backgroundColor={styles.container.backgroundColor}
    >
      <View style={styles.header}>
        <Text style={styles.headerText}>Schedule</Text>
        <Text style={styles.recordText}>
          {record.wins}-{record.losses} ({divisionRecord.wins}-{divisionRecord.losses})
        </Text>
      </View>

      {/* UPCOMING */}
      <View style={styles.dropRow}>
        <Text style={styles.sectionTitle}>UPCOMING</Text>
        <SelectList
          setSelected={setSelectedSeasonKey}
          data={seasons}
          save="key"
          dropdownStyles={styles.dropdown}
          dropdownTextStyles={styles.dropdownText}
          boxStyles={styles.dropdownContainer}
          inputStyles={styles.dropdownItemText}
          searchPlaceholder=""
          placeholder={selectedSeason.value}
          search={false}
          fontFamily="Roboto-Regular-bold"
          arrowicon={
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ marginRight: 4 }}></Text>
              <AntDesign name="down" size={12} color={Colors.buttonPrimary.text} />
            </View>
          }
        />
      </View>

      {upcomingGames.map((game, index) => {
        const { awayTeam, homeTeam } = game;

        // Get rankings specific to this game
        const awayRank = getRankingForTeamOnDate(rankings, awayTeam, game.pubDate);
        const homeRank = getRankingForTeamOnDate(rankings, homeTeam, game.pubDate);

        // Display names should not show the conference tag
        const awayDisplayName = awayTeam.startsWith('TBD_') ? 'TBD' : awayTeam;
        const homeDisplayName = homeTeam.startsWith('TBD_') ? 'TBD' : homeTeam;

        const handleGamePress = () => {
          if (!featureFlags.game_information?.enabled) {
            Alert.alert(
              'Maintenance',
              'Game information is currently undergoing maintenance. Please check back later.',
              [{ text: 'OK' }]
            );
            return;
          }
          router.push({
            pathname: '/schedule/GameCard',
            params: { game: JSON.stringify(game), teamLogos: JSON.stringify(teamLogos) },
          });
        };

        return (
          <Pressable
            key={index}
            onPress={handleGamePress}
            style={styles.gameItem}
          >
            <View style={styles.row}>
              <View style={styles.teamColumn}>
                <View style={styles.team}>
                  <Image source={getTeamLogoSource(teamLogos, awayTeam, game.awayLogoUrl)} style={styles.logo} />
                  <Text style={styles.teamName}>{awayRank ? `#${awayRank} ` : ''}{awayDisplayName}</Text>
                </View>
                <View style={styles.team}>
                  <Image source={getTeamLogoSource(teamLogos, homeTeam, game.homeLogoUrl)} style={styles.logo} />
                  <Text style={styles.teamName}>{homeRank ? `#${homeRank} ` : ''}{homeDisplayName}</Text>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.detailsRow}>
                <Text style={styles.date}>
                  {new Date(game.pubDate).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </Text>
                <Text style={styles.time}>
                  {timeText(game)}
                </Text>
                <Text style={styles.location}>
                  {location(game)}
                </Text>
              </View>
            </View>
          </Pressable>
        );
      })}

      {/* COMPLETED */}
      <Text style={styles.sectionTitle}>COMPLETED</Text>
      {completedGames.slice().reverse().map((game, index) => {
        const { awayTeam, homeTeam, awayScore, homeScore } = game;

        // Get rankings specific to this game
        const awayRank = getRankingForTeamOnDate(rankings, awayTeam, game.pubDate);
        const homeRank = getRankingForTeamOnDate(rankings, homeTeam, game.pubDate);

        // Display names should not show the conference tag
        const awayDisplayName = awayTeam.startsWith('TBD_') ? 'TBD' : awayTeam;
        const homeDisplayName = homeTeam.startsWith('TBD_') ? 'TBD' : homeTeam;

        const handleGamePress = () => {
          if (!featureFlags.game_information?.enabled) {
            Alert.alert(
              'Maintenance',
              'Game information is currently undergoing maintenance. Please check back later.',
              [{ text: 'OK' }]
            );
            return;
          }
          router.push({
            pathname: '/schedule/GameCard',
            params: { game: JSON.stringify(game), teamLogos: JSON.stringify(teamLogos) },
          });
        };

        return (
          <Pressable
            key={index}
            onPress={handleGamePress}
            style={styles.gameItem}
          >
            <View style={styles.row}>
              <View style={styles.teamColumn}>
                <View style={styles.team}>
                  <Image source={getTeamLogoSource(teamLogos, awayTeam, game.awayLogoUrl)} style={styles.logo} />
                  <Text style={styles.teamName}>{awayRank ? `#${awayRank} ` : ''}{awayDisplayName}</Text>
                  <Text style={styles.score}>{awayScore ?? 0}</Text>
                </View>
                <View style={styles.team}>
                  <Image source={getTeamLogoSource(teamLogos, homeTeam, game.homeLogoUrl)} style={styles.logo} />
                  <Text style={styles.teamName}>{homeRank ? `#${homeRank} ` : ''}{homeDisplayName}</Text>
                  <Text style={styles.score}>{homeScore ?? 0}</Text>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.detailsRow}>
                <Text style={[styles.result, game.result === 'W' ? styles.win : styles.loss]}>
                  {resultText(game)}
                </Text>
                <Text style={styles.date}>
                  {new Date(game.pubDate).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </Text>
                <Text style={styles.location}>
                  {location(game)}
                </Text>
              </View>
            </View>
          </Pressable>
        );
      })}

      {/* CANCELLED */}
      {cancelledGames.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>CANCELLED</Text>
          {cancelledGames.map((game, index) => {
            const { awayTeam, homeTeam } = game;

            const awayDisplayName = awayTeam.startsWith('TBD_') ? 'TBD' : awayTeam;
            const homeDisplayName = homeTeam.startsWith('TBD_') ? 'TBD' : homeTeam;

            return (
              <View
                key={index}
                style={[styles.gameItem, { opacity: 0.5 }]}
              >
                <View style={styles.row}>
                  <View style={styles.teamColumn}>
                    <View style={styles.team}>
                      <Image source={getTeamLogoSource(teamLogos, awayTeam, game.awayLogoUrl)} style={styles.logo} />
                      <Text style={styles.teamName}>{awayDisplayName}</Text>
                    </View>
                    <View style={styles.team}>
                      <Image source={getTeamLogoSource(teamLogos, homeTeam, game.homeLogoUrl)} style={styles.logo} />
                      <Text style={styles.teamName}>{homeDisplayName}</Text>
                    </View>
                  </View>

                  <View style={styles.divider} />

                  <View style={styles.detailsRow}>
                    <Text style={[styles.result, { color: '#999' }]}>Cancelled</Text>
                    <Text style={styles.date}>
                      {new Date(game.pubDate).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
        </>
      )}
    </AnimatedHeaderLayout>
  );
};

export default Schedule;
