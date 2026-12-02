import { Tabs } from 'expo-router';
import { Platform, View } from 'react-native';
import Svg, { Path, Rect, Circle } from 'react-native-svg';

// The active tab is white, not green: color is kept for meaning.
const INACTIVE = '#8E8E93';

// ── Custom SVG Icons matching Figma ─────────────────────────────────────────

function RoutesIcon({ active }: { active: boolean }) {
  const c = active ? '#FFFFFF' : INACTIVE;
  const sw = active ? 2.2 : 1.8;
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
      <Path d="M4 5h14M4 11h10M4 17h6" stroke={c} strokeWidth={sw} strokeLinecap="round" />
    </Svg>
  );
}

function CalendarIcon({ active }: { active: boolean }) {
  const c = active ? '#FFFFFF' : INACTIVE;
  const sw = active ? 2 : 1.8;
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
      <Rect x="3" y="4" width="16" height="15" rx="3" stroke={c} strokeWidth={sw} fill="none" />
      <Path d="M3 9h16" stroke={c} strokeWidth={active ? 1.8 : 1.5} />
      <Path d="M8 2v4M14 2v4" stroke={c} strokeWidth={active ? 2 : 1.8} strokeLinecap="round" />
      <Circle cx="8" cy="14" r="1.2" fill={c} />
      <Circle cx="14" cy="14" r="1.2" fill={c} />
    </Svg>
  );
}

function MapIcon({ active }: { active: boolean }) {
  const c = active ? '#FFFFFF' : INACTIVE;
  const sw = active ? 2 : 1.8;
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
      <Path d="M11 2C7.7 2 5 4.7 5 8c0 4.4 6 12 6 12s6-7.6 6-12c0-3.3-2.7-6-6-6z" stroke={c} strokeWidth={sw} fill="none" />
      <Circle cx="11" cy="8" r="2" stroke={c} strokeWidth="1.8" />
    </Svg>
  );
}

function DriverIcon({ active }: { active: boolean }) {
  const c = active ? '#FFFFFF' : INACTIVE;
  const sw = active ? 2 : 1.8;
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
      <Circle cx="11" cy="8" r="3.5" stroke={c} strokeWidth={sw} />
      <Path d="M4 19c0-3.3 3.1-6 7-6s7 2.7 7 6" stroke={c} strokeWidth={sw} strokeLinecap="round" />
    </Svg>
  );
}

function TimelineIcon({ active }: { active: boolean }) {
  const c = active ? '#FFFFFF' : INACTIVE;
  const sw = active ? 2 : 1.8;
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
      <Circle cx="11" cy="11" r="8" stroke={c} strokeWidth={sw} />
      <Path d="M11 7v4l3 2" stroke={c} strokeWidth={sw} strokeLinecap="round" />
    </Svg>
  );
}

function SettingsIcon({ active }: { active: boolean }) {
  const c = active ? '#FFFFFF' : INACTIVE;
  const sw = active ? 2 : 1.8;
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
      <Circle cx="11" cy="11" r="3" stroke={c} strokeWidth={sw} fill="none" />
      <Path
        d="M11 2v2M11 18v2M2 11h2M18 11h2M4.6 4.6l1.4 1.4M16 16l1.4 1.4M4.6 17.4l1.4-1.4M16 6l1.4-1.4"
        stroke={c}
        strokeWidth={sw}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#FFFFFF',
        tabBarInactiveTintColor: INACTIVE,
        tabBarStyle: {
          // A translucent bar with a hairline, the way iOS draws its own.
          backgroundColor: 'rgba(22,22,24,0.88)',
          borderTopColor: 'rgba(84,84,88,0.65)',
          borderTopWidth: 0.5,
          height: Platform.OS === 'ios' ? 84 : 76,
          paddingTop: 6,
          paddingBottom: Platform.OS === 'ios' ? 28 : 16,
          ...(Platform.OS === 'web' ? ({ backdropFilter: 'saturate(180%) blur(20px)' } as object) : null),
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
          marginTop: 2,
          letterSpacing: 0.1,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Routes',
          tabBarIcon: ({ focused }) => <RoutesIcon active={focused} />,
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Calendar',
          tabBarIcon: ({ focused }) => <CalendarIcon active={focused} />,
        }}
      />
      <Tabs.Screen
        name="map"
        options={{
          title: 'Map',
          tabBarIcon: ({ focused }) => <MapIcon active={focused} />,
        }}
      />
      <Tabs.Screen
        name="driver"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="timeline"
        options={{
          title: 'Activity',
          tabBarIcon: ({ focused }) => <TimelineIcon active={focused} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ focused }) => <SettingsIcon active={focused} />,
        }}
      />
    </Tabs>
  );
}
