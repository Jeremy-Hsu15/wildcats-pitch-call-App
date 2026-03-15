/*
 * Logo animation merged from wildcats-pitch-caller reference app
 */

import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Platform,
  Dimensions,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { AppColors } from '@/constants/colors';

const { width: W, height: H } = Dimensions.get('window');

export default function SplashScreen() {
  const router = useRouter();

  // Logo animation values
  const logoScale   = useRef(new Animated.Value(0.65)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;

  // Shake: translated via X/Y
  const shakeX = useRef(new Animated.Value(0)).current;
  const shakeY = useRef(new Animated.Value(0)).current;

  // Red glow behind logo
  const glowOpacity = useRef(new Animated.Value(0)).current;

  // Text elements
  const subtitleOpacity = useRef(new Animated.Value(0)).current;
  const dividerWidth    = useRef(new Animated.Value(0)).current;
  const teamNameOpacity = useRef(new Animated.Value(0)).current;

  // Whole-screen fade-out
  const screenOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // ── Phase 1: fade logo in 
    Animated.timing(logoOpacity, {
      toValue: 1,
      duration: 350,
      useNativeDriver: true,
    }).start();

    // ── Phase 2: compress pull-back (ref app: splash-logo-compress)
    const compressTimer = setTimeout(() => {
      Animated.timing(logoScale, {
        toValue: 0.9,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }, 400);

    // ── Phase 3: STOMP 
    const stompTimer = setTimeout(() => {
      // Spring stomp up
      Animated.spring(logoScale, {
        toValue: 1.1,
        speed: 40,
        bounciness: 6,
        useNativeDriver: true,
      }).start();

      // Screen shake sequence
      Animated.sequence([
        Animated.timing(shakeX, { toValue: -4, duration: 45, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue:  4, duration: 45, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: -3, duration: 45, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue:  3, duration: 45, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue:  0, duration: 45, useNativeDriver: true }),
      ]).start();

      Animated.sequence([
        Animated.timing(shakeY, { toValue: -2, duration: 45, useNativeDriver: true }),
        Animated.timing(shakeY, { toValue:  2, duration: 45, useNativeDriver: true }),
        Animated.timing(shakeY, { toValue:  1, duration: 45, useNativeDriver: true }),
        Animated.timing(shakeY, { toValue: -1, duration: 45, useNativeDriver: true }),
        Animated.timing(shakeY, { toValue:  0, duration: 45, useNativeDriver: true }),
      ]).start();

      // Glow flash
      Animated.sequence([
        Animated.timing(glowOpacity, { toValue: 0.7, duration: 80,  useNativeDriver: true }),
        Animated.timing(glowOpacity, { toValue: 0,   duration: 500, useNativeDriver: true }),
      ]).start();

      // Haptic on impact
      try {
        if (Platform.OS !== 'web') {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        }
      } catch {}
    }, 600);

    // ── Phase 4: settle
    const settleTimer = setTimeout(() => {
      Animated.spring(logoScale, {
        toValue: 1.0,
        speed: 18,
        bounciness: 5,
        useNativeDriver: true,
      }).start();
    }, 900);

    // ── Phase 5: reveal text elements
    const textTimer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(teamNameOpacity, {
          toValue: 1,
          duration: 350,
          useNativeDriver: true,
        }),
        Animated.timing(subtitleOpacity, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(dividerWidth, {
          toValue: 1,
          duration: 600,
          useNativeDriver: false,
        }),
      ]).start();
    }, 1500);

    // ── Phase 6: hold 2.5 s then fade out and navigate
    const navTimer = setTimeout(() => {
      Animated.timing(screenOpacity, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }).start(() => {
        router.replace('/coach');
      });
    }, 3800);

    return () => {
      clearTimeout(compressTimer);
      clearTimeout(stompTimer);
      clearTimeout(settleTimer);
      clearTimeout(textTimer);
      clearTimeout(navTimer);
    };
  }, []);

  const dividerW = dividerWidth.interpolate({
    inputRange:  [0, 1],
    outputRange: [0, 120],
  });

  return (
    <Animated.View style={[styles.container, { opacity: screenOpacity }]}>
      {/* Subtle background lines */}
      <View style={styles.bgLines}>
        {Array.from({ length: 8 }).map((_, i) => (
          <View key={i} style={[styles.bgLine, { top: (H / 8) * i }]} />
        ))}
      </View>

      {/* Whole-screen shake wrapper */}
      <Animated.View
        style={[
          styles.inner,
          { transform: [{ translateX: shakeX }, { translateY: shakeY }] },
        ]}
      >
        {/* Logo block */}
        <Animated.View
          style={[
            styles.logoContainer,
            { transform: [{ scale: logoScale }], opacity: logoOpacity },
          ]}
        >
          {/* Red glow halo */}
          <Animated.View style={[styles.glow, { opacity: glowOpacity }]} />

          {/* Westview logo image */}
          <Image
            source={require('@/assets/images/Westview.png')}
            style={styles.logoImage}
            resizeMode="contain"
          />
        </Animated.View>

        {/* Text block: ref app: splash-text-block */}
        <Animated.Text style={[styles.teamName, { opacity: teamNameOpacity }]}>
          WILDCATS
        </Animated.Text>

        <Animated.Text style={[styles.subtitle, { opacity: subtitleOpacity }]}>
          WESTVIEW BASEBALL
        </Animated.Text>

        {/* Animated divider with diamond */}
        <View style={styles.dividerRow}>
          <Animated.View style={[styles.dividerLine, { width: dividerW }]} />
          <View style={styles.diamond} />
          <Animated.View style={[styles.dividerLine, { width: dividerW }]} />
        </View>

        <Animated.Text style={[styles.season, { opacity: subtitleOpacity }]}>
          COMMUNICATION SYSTEM
        </Animated.Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AppColors.navy,
  },
  bgLines: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  bgLine: {
    position: 'absolute',
    left: 0, right: 0,
    height: 1,
    backgroundColor: AppColors.divider,
  },
  inner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 8,
  },
  glow: {
    position: 'absolute',
    // width: 220,
    // height: 220,
    // borderRadius: 110,
    // backgroundColor: AppColors.red,
    // alignSelf: 'center',
    // top: -10,
  },
  logoImage: {
    width: 190,
    height: 190,

    // shadowColor: AppColors.red,
    // shadowOffset: { width: 5, height: 5 },
    // shadowOpacity: 0.4,
    // shadowRadius: 32,
  },
  teamName: {
    fontSize: 42,
    fontWeight: '900',
    color: AppColors.white,
    letterSpacing: 10,
    textTransform: 'uppercase',
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '600',
    color: AppColors.grayLight,
    letterSpacing: 8,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 4,
  },
  dividerLine: {
    height: 1,
    backgroundColor: AppColors.grayDark,
  },
  diamond: {
    width: 7, height: 7,
    backgroundColor: AppColors.red,
    transform: [{ rotate: '45deg' }],
  },
  season: {
    fontSize: 11,
    fontWeight: '700',
    color: AppColors.grayMid,
    letterSpacing: 5,
    marginTop: 2,
  },
});