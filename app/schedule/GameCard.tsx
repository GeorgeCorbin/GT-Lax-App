import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Linking, ScrollView, Alert } from 'react-native';
import { Image } from 'expo-image';
import Colors from '@/constants/Colors';
import { getTeamLogoSource, getRankingForTeamOnDate } from '@/utils/gameUtils';
import { Game } from '@/utils/apiMappers';
import { useLocalSearchParams } from 'expo-router';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useAppData } from '@/context/AppDataProvider';
import { trackExternalLink } from '@/utils/analytics';

const NWS_API_URL = 'https://api.weather.gov';

const GameCard = () => {
  const params = useLocalSearchParams<{ game?: string; teamLogos?: string }>();

  if (!params.game || !params.teamLogos) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Error: No game or logo data available</Text>
      </View>
    );
  }
  const game: Game = JSON.parse(params.game);
  const teamLogos = JSON.parse(params.teamLogos);
  
  const { pubDate, awayTeam, homeTeam } = game;
  
  // Display names should not show the conference tag
  const awayDisplayName = awayTeam.startsWith('TBD_') ? 'TBD' : awayTeam;
  const homeDisplayName = homeTeam.startsWith('TBD_') ? 'TBD' : homeTeam;

  const isSELCPlayoff = game.eventType === 'SELC';
  const isMCLAPlayoff = game.eventType === 'MCLA';

  // The opponent's conference/division comes from the API
  const GEORGIA_TECH = { conference: 'SELC', region: 'North' };
  const capitalize = (s?: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : undefined);
  const conferenceFor = (team: string) => {
    if (team === 'Georgia Tech') return GEORGIA_TECH;
    const opp = game.opponentInfo;
    return { conference: opp?.conference?.toUpperCase(), region: capitalize(opp?.division ?? opp?.region) };
  };
  const { conference: homeTeamConference, region: homeTeamRegion } = conferenceFor(homeTeam);
  const { conference: awayTeamConference, region: awayTeamRegion } = conferenceFor(awayTeam);

  const fieldImage = game.venue?.imageUrl;
  const field = game.venue?.name;
  const gameLocation = [game.venue?.city, game.venue?.state].filter(Boolean).join(', ');
  const latitude = game.venue?.latitude;
  const longitude = game.venue?.longitude;
  const coverageText = game.coverageText ?? '';
  const coverageLink = game.coverageLink ?? '';

  const { rankings, loadingRankings, featureFlags, loadingFeatureFlags } = useAppData();
  const [awayRanking, setAwayRanking] = useState<number | null>(null);
  const [homeRanking, setHomeRanking] = useState<number | null>(null);

  interface WeatherPeriod {
    temperature: number;
    temperatureUnit: string;
    shortForecast: string;
    windSpeed: string;
    startTime: string;
    endTime: string;
  }
  
  type WeatherData = WeatherPeriod | string | null; // Can be a period, error string, or null

  // Map NWS shortForecast to icons
  const getWeatherIcon = (shortForecast: string): string => {
    if (/sunny|clear/i.test(shortForecast)) return 'weather-sunny';
    if (/cloudy|overcast/i.test(shortForecast)) return 'weather-cloudy';
    if (/rain|showers/i.test(shortForecast)) return 'weather-rainy';
    if (/storm|thunder/i.test(shortForecast)) return 'weather-lightning-rainy';
    if (/snow|sleet/i.test(shortForecast)) return 'weather-snowy';
    if (/fog|mist/i.test(shortForecast)) return 'weather-fog';
    return 'weather-partly-cloudy'; // Default icon
  };

  const [weather, setWeather] = useState<WeatherData>(null);
  const [weatherOneWeek, setWeatherOneWeek] = useState<WeatherData>(null);

  useEffect(() => {
    const fetchWeather = async () => {
      try {
        // Fetch NWS metadata
        let lat = latitude;
        let long = longitude;

        const pointsResponse = await fetch(`${NWS_API_URL}/points/${lat},${long}`);
        if (!pointsResponse.ok) throw new Error('Failed to fetch NWS metadata.');
        const pointsData = await pointsResponse.json();
  
        // Fetch the hourly forecast first
        let forecastUrl = pointsData.properties.forecastHourly;
        let forecastResponse = await fetch(forecastUrl);
        let forecastData = await forecastResponse.json();
  
        // Find the hourly forecast period matching the game time
        const gameDateTime = new Date(pubDate).toISOString();
        let matchingPeriod = forecastData.properties.periods.find(
          (period: { startTime: string | number | Date; endTime: string | number | Date; }) =>
            new Date(period.startTime).toISOString() <= gameDateTime &&
            new Date(period.endTime).toISOString() >= gameDateTime
        );
  
        // If no hourly forecast is found, fallback to the daily forecast
        if (!matchingPeriod) {
          forecastUrl = pointsData.properties.forecast;
          forecastResponse = await fetch(forecastUrl);
          forecastData = await forecastResponse.json();
  
          // Match daily forecast
          matchingPeriod = forecastData.properties.periods.find((period: { startTime: string | number | Date; }) => {
            const periodDate = new Date(period.startTime).toDateString();
            const gameDate = new Date(pubDate).toDateString();
            return periodDate === gameDate;
          });
        }

        if (!matchingPeriod) {
          // Fetch the weather for one week from today
          const oneWeekFromToday = new Date();
          oneWeekFromToday.setDate(oneWeekFromToday.getDate() + 6);
          const oneWeekDateString = oneWeekFromToday.toISOString();

          const oneWeekPeriod = forecastData.properties.periods.find((period: { startTime: string | number | Date; }) => {
            const periodDate = new Date(period.startTime).toDateString();
            const oneWeekDate = new Date(oneWeekDateString).toDateString();
            return periodDate === oneWeekDate;
          });

          setWeatherOneWeek(oneWeekPeriod || null);
          setWeather(null);
        } else {
          setWeather(matchingPeriod);
        }
      } catch (error) {
        if (error instanceof Error) {
          console.error('Error fetching weather:', error.message);
        } else {
          console.error('Error fetching weather:', error);
        }
        setWeather(null);
      }
    };

    if (latitude && longitude) {
      fetchWeather();
    }    
    if (!loadingRankings) {
      const awayRank = getRankingForTeamOnDate(rankings, awayTeam, pubDate);
      const homeRank = getRankingForTeamOnDate(rankings, homeTeam, pubDate);
      setAwayRanking(awayRank);
      setHomeRanking(homeRank);
    }
  }, [rankings, latitude, longitude, awayTeam, homeTeam, pubDate]);

  if (loadingFeatureFlags) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Loading...</Text>
      </View>
    );
  }

  if (!featureFlags.game_information?.enabled) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Game information is currently unavailable</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>      
      {/* Image of the field */}
      {featureFlags.game_info_image?.enabled && (
        (fieldImage && fieldImage !== "") ? (
          <Image source={{ uri: fieldImage }} style={styles.detailImage} contentFit="cover" />
        ) : (
          <View style={styles.noImageBox}>
            <Text style={styles.noImageText}>Image of This Field is Unavailable</Text>
          </View>
        )
      )}

      {/* Stadium Name*/}
      {featureFlags.game_info_field_name?.enabled && !!field && (
        <Text style={styles.detailPosition}>
          Field: {field}
        </Text>
      )}

      {/* Team Logos Section */}
      <View style={styles.teamRow}>
        <View style={styles.team}>
          <Image source={getTeamLogoSource(teamLogos, awayTeam, game.awayLogoUrl)} style={styles.logo} contentFit="contain" />
          <Text style={styles.teamName}>{awayRanking ? `#${awayRanking} ` : ''}{awayDisplayName}</Text>
            <Text style={styles.conferenceName}>
            {awayTeamConference}
            {awayTeamRegion && `, ${awayTeamRegion}`}
            </Text>
        </View>
        <Text style={styles.vsText}>{isSELCPlayoff || isMCLAPlayoff || game.isNeutral ? 'vs.' : '@'}</Text>
        <View style={styles.team}>
          <Image source={getTeamLogoSource(teamLogos, homeTeam, game.homeLogoUrl)} style={styles.logo} contentFit="contain" />
          <Text style={styles.teamName}>{homeRanking ? `#${homeRanking} ` : ''}{homeDisplayName}</Text>
          <Text style={styles.conferenceName}>
            {homeTeamConference}
            {homeTeamRegion && `, ${homeTeamRegion}`}
          </Text>        
        </View>
      </View>

      {/* Game Details Section */}
      <View style={styles.details}>
        {/* Date */}
        <Text style={styles.date}>
          {game.hasTime
            ? `${new Date(pubDate).toLocaleString('en-US', { hour: 'numeric', minute: '2-digit' })} on `
            : 'Time TBA on '}{new Date(pubDate).toLocaleString('en-US', {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
            })}
        </Text>

        {/* Coverage */}
        {featureFlags.game_info_streaming?.enabled && (new Date(pubDate).getDate() > (new Date().getDate() - 1) && coverageText !== "") && (
          <Text style={styles.detailText}>
            Coverage:{' '}
            {coverageLink.trim() !== "" ? (
              <Text
                style={{ color: Colors.textSecondary, textDecorationLine: 'underline' }}
                onPress={() => {
                  trackExternalLink(coverageLink, 'coverage');
                  Linking.openURL(coverageLink);
                }}
              >
                {coverageText}
              </Text>
            ) : (
              coverageText
            )}
          </Text>
        )}
      </View>

      {/* Weather Information */}
      {(featureFlags.game_info_location?.enabled || featureFlags.game_info_weather?.enabled) && (
        <View style={styles.weatherBox}>
          {/*  location */}
          {featureFlags.game_info_location?.enabled && (
            <Text style={styles.location}>{gameLocation}</Text>
          )}

          {/* Weather */}
          {featureFlags.game_info_weather?.enabled && weather ? (
            typeof weather === 'string' ? (
              <Text style={styles.noWeatherText}>{weather}</Text>
            ) : (
              <View style={{ flex: 2 }}>
                <View style={styles.weatherDetails}>
                  <Text style={styles.weatherTitleText}>Gametime Weather:</Text>
                  <Text style={styles.weatherText}>
                    {weather.temperature}°{weather.temperatureUnit}{ '  ' }
                    <MaterialCommunityIcons
                      name={getWeatherIcon(weather.shortForecast)}
                      size={24}
                      color={Colors.textPrimary}
                    />
                  </Text>
                  {weather.windSpeed && 
                  <Text style={styles.weatherText}>
                    {weather.windSpeed}{ '  ' }
                    <MaterialCommunityIcons
                      name={'weather-windy'}
                      size={24}
                      color={Colors.textPrimary}
                    />
                  </Text>}
                </View>

              </View>
            )
          ) : null}
        </View>
      )}


  </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    padding: 16,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  errorText: {
    color: Colors.errorText,
    fontSize: 16,
    fontFamily: 'roboto-regular',
  },
  header: {
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 10,
    fontFamily: 'roboto-regular-bold',
  },
  date: {
    fontSize: 20,
    color: Colors.textSecondary,
    marginVertical: 4,
    fontFamily: 'roboto-regular',
  },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    marginBottom: 24,
  },
  team: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1, // Allow equal space for each team
  },
  logo: {
    width: 80,
    height: 80,
    marginBottom: 8,
  },
  teamName: {
    fontSize: 19,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    fontFamily: 'roboto-regular-bold',
  },
  conferenceName: {
    fontSize: 16,
    color: Colors.grayMatter,
    fontFamily: 'roboto-regular',
  },
  vsText: {
    fontSize: 25,
    fontWeight: 'bold',
    color: Colors.grayMatter,
    fontFamily: 'roboto-regular-bold',
    marginHorizontal: 8, // Add some spacing around the "vs"
  },
  details: {
    borderTopColor: Colors.grayMatter,
    borderTopWidth: 0.5,
    padding: 16,
    // backgroundColor: Colors.diploma,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  detailText: {
    fontSize: 20,
    color: Colors.textSecondary,
    marginBottom: 8,
    fontFamily: 'roboto-regular',
  },
  location: {
    fontSize: 20,
    color: Colors.textSecondary,
    fontFamily: 'roboto-regular',
    alignSelf: 'flex-start',
    flex: 1,
  },
  detailImage: {
    width: '100%',
    height: 200,
    borderRadius: 15,
    marginBottom: 16,
    borderWidth: 0.5,
    borderColor: Colors.grayMatter,
  },
  noImageBox: {
    width: '100%',
    height: 200,
    borderRadius: 15,
    backgroundColor: Colors.diploma,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 0.5,
    borderColor: Colors.grayMatter,
  },
  noImageText: {
    fontSize: 16,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 20,
    fontFamily: 'roboto-regular',
  },
  detailPosition: {
    fontSize: 15,
    color: Colors.grayMatter,
    marginBottom: 25,
    marginLeft: 16,
    textAlign: 'left',
    fontFamily: 'roboto-regular',
  },
  weatherBox: {
    borderTopColor: Colors.grayMatter,
    borderTopWidth: 0.5,
    flexDirection: 'row',
    padding: 16,
    backgroundColor: Colors.background,
    borderRadius: 10,
    marginBottom: 16,
  },
  weatherText: {
    fontSize: 20,
    color: Colors.textSecondary,
    fontFamily: 'roboto-regular',
    textAlign: 'right',
  },
  weatherTitleText: {
    fontSize: 20,
    color: Colors.textSecondary,
    fontFamily: 'roboto-regular',
    marginBottom: 8,
    textAlign: 'right',
  },
  noWeatherText: {
    fontSize: 20,
    color: Colors.textSecondary,
    fontFamily: 'roboto-regular',
    textAlign: 'right',
    flex: 1,
  },
  weatherDetails: {
    marginLeft: 16,
  },
});

export default GameCard;
