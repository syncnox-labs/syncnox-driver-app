'use no memo';
// ^ Colors here come from the live palette (C), which the React Compiler cannot see.
//   Without this line the screen would keep its old colors after a light or dark change.
import { useScheme } from '@/hooks/useScheme';
import { C, TYPE } from '@/constants/theme';
import { openNavigation } from '@/utils/navigation';
import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  ActivityIndicator,
  TextInput,
  Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useRouteStore } from '@/store/route.store';
import { useAuthStore } from '@/store/auth.store';
import { useStartRoute } from '@/hooks/useStartRoute';
import TrackingBanner from '@/components/ui/TrackingBanner';
import NavigateButton, { NavigationIcon } from '@/components/ui/NavigateButton';
import { formatDistance } from '@/utils/distance.utils';
import { filterRouteStopGroups } from '@/utils/routeSearch.utils';
import { JobTemplateType, RouteStop } from '@/types/route.types';
import {
  GroupedRouteStop,
  formatWaiting,
  getDoneLabel,
  getFailLabel,
  getGroupPassengers,
  getStopProgress,
  isRouteMissed,
  getKindLabel,
  groupRouteStops,
  isStopFinished,
} from '@/utils/shuttleRoute.utils';
import { formatTime } from './_components/homeScreen.utils';

// ─── Design Tokens ────────────────────────────────────────────────────────────
const INSET = 56; // separators start where the text starts, as in an iOS list

// ─── Icons ───────────────────────────────────────────────────────────────────
function BackArrow() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path d="M10 3L5 8l5 5" stroke={C.text} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function PhoneIcon({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path d="M12.5 10.5c-.5-.5-1.5-.5-2 0l-1 1c-1-.5-2-1.5-2.5-2.5l1-1c.5-.5.5-1.5 0-2L6.5 4.5c-.5-.5-1.5-.5-2 0L3 6c0 5 8 10 10 8l1.5-1.5c.5-.5.5-1.5 0-2z" stroke={color} strokeWidth="1.5" fill="none" />
    </Svg>
  );
}

function ChatIcon({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path d="M3 2h10a1 1 0 011 1v7a1 1 0 01-1 1H5l-3 3V3a1 1 0 011-1z" stroke={color} strokeWidth="1.5" fill="none" strokeLinejoin="round" />
    </Svg>
  );
}

function ChevronRight() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path d="M6 4l4 4-4 4" stroke={C.muted} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// ─── Stop status config ───────────────────────────────────────────────────────
// Functions, not tables: a table would freeze the colors of whichever look loaded first.
const progressColor = () => ({
  pending: C.label,
  partial: C.amber,
  completed: C.green,
  failed: C.red,
  skipped: C.label,
}) as const;

const progressBg = () => ({
  pending: C.surface,
  partial: C.amberTint,
  completed: C.greenTint,
  failed: C.redTint,
  skipped: C.surface,
}) as const;

// ─── Waiting banner (scheduled wait between two stops) ────────────────────────
function WaitingBanner({ stop }: { stop: RouteStop }) {
  const label = formatWaiting(stop.waiting_time_to_next_stop_seconds);
  if (!label) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10, paddingLeft: INSET, paddingRight: 16, borderBottomWidth: 0.5, borderBottomColor: C.sep }}>
      <Ionicons name="time-outline" size={15} color={C.amber} />
      <Text style={{ fontSize: 13, lineHeight: 18, color: C.amber, fontWeight: '500', flex: 1 }}>
        Wait {label} {stop.waiting_position === 'right' ? 'at the next stop' : 'here before leaving'}
      </Text>
    </View>
  );
}

// ─── Start / End terminal row (not an actionable job) ─────────────────────────
function TerminalRow({
  group,
  isLast,
  onNavigate,
  started,
}: {
  group: GroupedRouteStop;
  isLast: boolean;
  onNavigate: () => void;
  /** True once the driver has pressed Start: the start row then shows as done. */
  started: boolean;
}) {
  const stop = group.representative;
  const address = stop.address_formatted || '';
  const time = stop.planned_arrival_time ? formatTime(stop.planned_arrival_time) : '';
  const canNavigate = !!stop.location || !!address;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'stretch', paddingLeft: 16 }}>
      <View style={{ width: 28, marginRight: 12, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: group.kind === 'start' && started ? C.greenTint : C.surface, alignItems: 'center', justifyContent: 'center' }}>
          {group.kind === 'start' && started ? (
            <Ionicons name="checkmark" size={15} color={C.green} />
          ) : (
            <Ionicons name={group.kind === 'start' ? 'flag' : 'flag-outline'} size={13} color={C.label} />
          )}
        </View>
      </View>
      <View
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingVertical: 12,
          paddingRight: 16,
          borderBottomWidth: isLast ? 0 : 0.5,
          borderBottomColor: C.sep,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.41, color: C.text }}>
            {group.kind === 'start' ? 'Start' : 'End'}
          </Text>
          {!!address && (
            <Text style={{ fontSize: 15, lineHeight: 20, color: C.label }} numberOfLines={1}>
              {address}
            </Text>
          )}
          {group.kind === 'start' && (
            <Text style={{ fontSize: 13, lineHeight: 18, color: started ? C.green : C.label, marginTop: 2 }}>
              {started ? 'Route started' : 'Not started yet'}
            </Text>
          )}
        </View>
        {!!time && (
          <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, fontVariant: ['tabular-nums'] }}>{time}</Text>
        )}
        {canNavigate && (
          <TouchableOpacity onPress={onNavigate} activeOpacity={0.7} hitSlop={12}
            accessibilityRole="button" accessibilityLabel={`Navigate to ${group.kind === 'start' ? 'start' : 'end'} location`}>
            <NavigationIcon color={C.text} size={17} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

// ─── Stop group row (one physical visit; many passengers may share it) ────────
function GroupRow({
  group,
  template,
  isLast,
  onPress,
}: {
  group: GroupedRouteStop;
  template?: JobTemplateType | null;
  isLast: boolean;
  onPress: () => void;
}) {
  const shuttle = template === 'worker_shuttle';
  const rep = group.representative;
  const progress = group.progress;
  const color = progressColor()[progress];
  const address = rep.address_formatted || rep.job?.address_formatted || '';
  const eta = rep.planned_arrival_time ? formatTime(rep.planned_arrival_time) : '';
  const kindLabel = getKindLabel(group.kind, template);
  const doneLabel = getDoneLabel(group.kind, template);
  const failLabel = getFailLabel(group.kind, template);

  const passengers = shuttle ? getGroupPassengers(group) : [];
  const single = [rep.job?.first_name, rep.job?.last_name].filter(Boolean).join(' ') || rep.job?.business_name;
  const title = shuttle
    // One passenger: say who. The name is what the driver looks for at the door.
    ? passengers.length === 1 && passengers[0].name
      ? `${kindLabel} · ${passengers[0].name}`
      : `${kindLabel} · ${passengers.length} ${passengers.length === 1 ? 'passenger' : 'passengers'}`
    : single || `Stop #${group.displayNumber ?? ''}`;
  const preview =
    shuttle && passengers.length > 1
      ? passengers.slice(0, 2).map((p) => p.name).join(', ') +
        (passengers.length > 2 ? ` +${passengers.length - 2} more` : '')
      : address;

  const completedAt = rep.job?.completed_at || rep.actual_departure_time;
  const statusText =
    // A stop that is simply waiting says nothing: only what happened is worth a line.
    progress === 'pending'
      ? ''
      : progress === 'partial'
        ? `${group.finishedCount}/${group.stops.length} done`
        : progress === 'completed'
          ? `${shuttle ? doneLabel : 'Delivered'}${completedAt ? ` at ${formatTime(completedAt)}` : ''}`
          : progress === 'skipped'
            ? 'Skipped'
            : failLabel;

  const finished = progress === 'completed' || progress === 'failed' || progress === 'skipped';
  return (
    <TouchableOpacity activeOpacity={0.6} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'stretch', paddingLeft: 16 }}>
      <View style={{ width: 28, marginRight: 12, alignItems: 'center', paddingTop: 12 }}>
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 14,
            backgroundColor: progressBg()[progress],
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {progress === 'completed' ? (
            <Svg width={13} height={13} viewBox="0 0 14 14" fill="none">
              <Path d="M2.5 7L5.5 10L11.5 4" stroke={C.green} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          ) : progress === 'failed' || progress === 'skipped' ? (
            <Svg width={13} height={13} viewBox="0 0 14 14" fill="none">
              <Path d="M4 4L10 10M10 4L4 10" stroke={progress === 'failed' ? C.red : C.label} strokeWidth="2" strokeLinecap="round" />
            </Svg>
          ) : (
            <Text style={{ fontSize: 13, fontWeight: '600', color: progress === 'partial' ? C.amber : C.text, fontVariant: ['tabular-nums'] }}>
              {group.displayNumber ?? ''}
            </Text>
          )}
        </View>
      </View>

      <View
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingVertical: 12,
          paddingRight: 14,
          borderBottomWidth: isLast ? 0 : 0.5,
          borderBottomColor: C.sep,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text
              style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.41, fontWeight: '600', color: finished ? C.label : C.text, flex: 1 }}
              numberOfLines={1}
            >
              {title}
            </Text>
            {!!eta && (
              <Text style={{ fontSize: 15, lineHeight: 20, color: finished ? C.label : C.text, fontVariant: ['tabular-nums'] }}>{eta}</Text>
            )}
          </View>
          <Text style={{ fontSize: 15, lineHeight: 20, color: C.label }} numberOfLines={1}>{preview}</Text>
          {shuttle && passengers.length > 1 && !!address && (
            <Text style={{ fontSize: 15, lineHeight: 20, color: C.label }} numberOfLines={1}>{address}</Text>
          )}
          {!!statusText && (
            <Text style={{ fontSize: 13, lineHeight: 18, color, marginTop: 2, fontVariant: ['tabular-nums'] }}>{statusText}</Text>
          )}
        </View>
        <ChevronRight />
      </View>
    </TouchableOpacity>
  );
}

// ─── Route Detail Screen ──────────────────────────────────────────────────────
export default function RouteDetailScreen() {
  useScheme();
  const { routeId } = useLocalSearchParams<{ routeId: string }>();
  return <RouteDetailContent key={routeId} routeId={routeId} />;
}

function RouteDetailContent({ routeId }: { routeId?: string }) {
  const { assignedRoute, allRoutes, distanceUnit, selectRoute } = useRouteStore();
  const authTemplate = useAuthStore((s) => s.jobTemplate);
  const { requestStart, startingRouteId } = useStartRoute();
  const isStarting = startingRouteId !== null;
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Find target route matching routeId, fallback to assignedRoute or first available route
  const route =
    allRoutes.find((r) => String(r.route_id) === String(routeId)) ??
    (assignedRoute && String(assignedRoute.route_id) === String(routeId)
      ? assignedRoute
      : assignedRoute ?? allRoutes[0]);

  if (!route) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
        <StatusBar barStyle={C.statusBar} />
        <Text style={{ color: C.label, fontSize: 17 }}>Route not found</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: C.text, fontSize: 17 }}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const template: JobTemplateType | null = route.job_template_type ?? authTemplate;
  const shuttle = template === 'worker_shuttle';
  const allStops = route.stops ?? [];
  const groups = groupRouteStops(route, template);
  const filteredGroups = filterRouteStopGroups(groups, searchQuery);
  const isFiltering = searchQuery.trim().length > 0;
  const matchingStops = filteredGroups.filter((g) => g.kind !== 'start' && g.kind !== 'end').length;
  const visitGroups = groups.filter((g) => g.kind !== 'start' && g.kind !== 'end');
  const jobStops = allStops.filter((s) => !!s.job);
  const totalJobs = jobStops.length > 0 ? jobStops.length : allStops.length;
  const countedStops = jobStops.length > 0 ? jobStops : allStops;
  // Done means it happened. A no-show or a skipped stop is finished, but it is not done, so it is counted apart.
  const completedJobs = countedStops.filter((s) => getStopProgress(s) === 'completed').length;
  const notDoneJobs = countedStops.filter(isStopFinished).length - completedJobs;
  const totalStops = visitGroups.length;
  const pct = totalJobs > 0 ? Math.round((completedJobs / totalJobs) * 100) : 0;
  const notDonePct = totalJobs > 0 ? Math.round((notDoneJobs / totalJobs) * 100) : 0;

  // Next visit to navigate to: the first group with anything still pending
  const nextGroup = visitGroups.find((g) => g.progress === 'pending' || g.progress === 'partial');
  const nextStop = nextGroup?.representative;
  const missed = isRouteMissed(route);
  const canStart = !missed && (route.assignment_status === 'pending' || route.assignment_status === 'acknowledged');

  function openStop(group: GroupedRouteStop) {
    router.push({
      pathname: '/(home)/stop-detail',
      params: {
        stopId: group.representative.id,
        routeId: route!.route_id,
        groupStopIds: group.stops.map((s) => s.id).join(','),
      },
    });
  }

  function openOnMap() {
    selectRoute(route!.route_id);
    router.push('/(home)/(tabs)/map' as any);
  }

  // Distance & time
  const distanceM = route.total_distance_meters ?? 0;
  const distanceLabel = formatDistance(distanceM, distanceUnit).replace(/\.0 /, ' ').replace(' ', '\u00a0');
  const durSec = route.total_duration_seconds ?? 0;
  const durH = Math.floor(durSec / 3600);
  const durMin = Math.floor((durSec % 3600) / 60);
  const durationLabel = durSec > 0 ? `${durH}h\u00a0${durMin}m` : '—';

  function toggleSearch() {
    if (isSearchOpen) {
      setSearchQuery('');
      Keyboard.dismiss();
    }
    setIsSearchOpen(!isSearchOpen);
  }

  function handleNavigateTo(stop: RouteStop) {
    void openNavigation({
      lat: stop.location?.lat ?? stop.job?.location?.lat,
      lng: stop.location?.lng ?? stop.job?.location?.lng,
      address: stop.address_formatted || stop.job?.address_formatted,
    });
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, position: 'relative' }}>
      <StatusBar barStyle={C.statusBar} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>

        {/* ── Navigation bar: back on the left, tools on the right, nothing else ── */}
        <View style={{ height: 44, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <TouchableOpacity
            onPress={() => router.back()}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={{ height: 44, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 4 }}
          >
            <Ionicons name="chevron-back" size={24} color={C.text} />
            <Text style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.41, color: C.text }}>Routes</Text>
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity
              onPress={openOnMap}
              activeOpacity={0.6}
              accessibilityRole="button"
              accessibilityLabel="Show this route on the map"
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="map-outline" size={22} color={C.text} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={toggleSearch}
              accessibilityRole="button"
              accessibilityLabel={isSearchOpen ? 'Close search' : 'Search jobs'}
              accessibilityState={{ expanded: isSearchOpen }}
              activeOpacity={0.6}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name={isSearchOpen ? 'close' : 'search'} size={22} color={C.text} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 4 }}>
          {/* ── Title block ── */}
          <Text style={{ ...TYPE.title1, color: C.text }} numberOfLines={2}>
            {route.name ?? `Route #${route.route_id}`}
          </Text>
          {(route.leg || route.is_team_leader || route.vehicle) && (
            <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, marginTop: 2 }} numberOfLines={1}>
              {[
                route.leg === 'GO' ? 'To work' : route.leg === 'RETURN' ? 'Return home' : null,
                route.is_team_leader ? 'Team leader' : null,
                route.vehicle?.name,
                route.vehicle?.license_plate,
                route.vehicle?.capacity ? `${route.vehicle.capacity} seats` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          )}

          {isSearchOpen && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.fill, borderRadius: 10, paddingLeft: 8, marginTop: 14 }}>
              <Ionicons name="search" size={17} color={C.label} />
              <TextInput
                autoFocus
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Name, phone, address or note"
                placeholderTextColor={C.label}
                accessibilityLabel="Search jobs in this route"
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                onSubmitEditing={() => Keyboard.dismiss()}
                selectionColor={C.text}
                style={{ flex: 1, minWidth: 0, minHeight: 44, paddingVertical: 8, color: C.text, fontSize: 17 }}
              />
              {!!searchQuery && (
                <TouchableOpacity onPress={() => setSearchQuery('')} accessibilityRole="button" accessibilityLabel="Clear search"
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="close-circle" size={18} color={C.label} />
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* ── One line of facts and one thin bar, instead of four boxes ── */}
          <View style={{ marginTop: 16, marginBottom: 18 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, marginBottom: 8 }}>
              <Text style={{ ...TYPE.subhead, color: C.text, fontVariant: ['tabular-nums'] }}>
                {completedJobs} of {totalJobs} done
                {notDoneJobs > 0 ? ` · ${notDoneJobs} not completed` : ''}
              </Text>
              <Text style={{ ...TYPE.subhead, color: C.label, fontVariant: ['tabular-nums'], flexShrink: 0, maxWidth: '100%' }}>
                {[`${totalStops}\u00a0stops`, distanceM > 0 ? distanceLabel : null, durSec > 0 ? durationLabel : null].filter(Boolean).join(' ·\u00a0')}
              </Text>
            </View>
            <View
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: pct }}
              style={{ height: 4, backgroundColor: C.surface, borderRadius: 2, flexDirection: 'row', overflow: 'hidden' }}
            >
              <View style={{ height: '100%', width: `${pct}%`, backgroundColor: C.green }} />
              <View style={{ height: '100%', width: `${notDonePct}%`, backgroundColor: C.red }} />
            </View>
          </View>

          {/* ── The one main action: start the route, then drive to the next stop ── */}
          {missed && (
            <View style={{ flexDirection: 'row', gap: 10, backgroundColor: C.card, borderRadius: 14, padding: 14, marginBottom: 20 }}>
              <Ionicons name="alert-circle" size={20} color={C.red} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, lineHeight: 22, fontWeight: '600', color: C.text }}>This route was missed</Text>
                <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, marginTop: 2 }}>
                  Its day has passed and it was not started, so it cannot be started now. Ask your dispatcher to share it again for the right day.
                </Text>
              </View>
            </View>
          )}
          {canStart ? (
            <TouchableOpacity
              onPress={() => requestStart(route)}
              disabled={isStarting}
              activeOpacity={0.85}
              accessibilityRole="button"
              style={{
                minHeight: 50,
                paddingVertical: 10,
                paddingHorizontal: 12,
                borderRadius: 14,
                backgroundColor: C.text,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 20,
                opacity: isStarting ? 0.6 : 1,
              }}
            >
              {isStarting ? (
                <ActivityIndicator size="small" color={C.onPrimary} />
              ) : (
                <Text style={{ ...TYPE.action, color: C.onPrimary, textAlign: 'center' }}>Start route</Text>
              )}
            </TouchableOpacity>
          ) : nextStop && !missed ? (
            <NavigateButton
              variant="primary"
              onPress={() => handleNavigateTo(nextStop)}
              label={`Navigate to stop ${nextGroup?.displayNumber ?? ''}`.trim()}
              style={{ marginBottom: 20 }}
            />
          ) : null}
        </View>

        {/* ── Dispatcher card ── */}
        {/* <View style={{ marginHorizontal: 20, marginBottom: 12, backgroundColor: C.card, borderRadius: 14, padding: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <Text style={{ fontSize: 13, color: C.label, marginBottom: 2 }}>Dispatcher</Text>
            <Text style={{ fontSize: 15, fontWeight: '600', color: C.text }}>Operations Team</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[
              { color: C.green, icon: <PhoneIcon color={C.green} /> },
              { color: C.blue, icon: <ChatIcon color={C.blue} /> },
            ].map(({ color, icon }, i) => (
              <TouchableOpacity
                key={i}
                activeOpacity={0.7}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: `${color}18`,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {icon}
              </TouchableOpacity>
            ))}
          </View>
        </View> */}

        {/* ── Stop list ── */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {route.assignment_status === 'in_progress' && <TrackingBanner />}
          <Text accessibilityLiveRegion="polite" style={{ fontSize: 13, lineHeight: 18, color: C.label, marginBottom: 7, paddingLeft: 16, fontVariant: ['tabular-nums'] }}>
            {isFiltering ? `${matchingStops} OF ${totalStops} STOPS MATCH` : 'STOPS'}
          </Text>
          <View style={{ backgroundColor: C.card, borderRadius: 16, overflow: 'hidden' }}>
            {filteredGroups.length === 0 && isFiltering && (
              <View style={{ padding: 24, alignItems: 'center', gap: 8 }}>
                <Ionicons name="search-outline" size={28} color={C.label} />
                <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>No matching stops</Text>
                <Text style={{ color: C.label, fontSize: 15, textAlign: 'center' }}>Try a different name, ID, phone number, address, or note.</Text>
                <TouchableOpacity onPress={() => setSearchQuery('')} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 }}>
                  <Text style={{ color: C.text, fontSize: 17 }}>Clear search</Text>
                </TouchableOpacity>
              </View>
            )}
            {filteredGroups.map((group, i) => (
              <View key={group.key}>
                {group.kind === 'start' || group.kind === 'end' ? (
                  <TerminalRow
                    group={group}
                    isLast={i === filteredGroups.length - 1}
                    onNavigate={() => handleNavigateTo(group.representative)}
                    started={route.assignment_status === 'in_progress' || route.assignment_status === 'completed'}
                  />
                ) : (
                  <GroupRow
                    group={group}
                    template={template}
                    isLast={i === filteredGroups.length - 1}
                    onPress={() => openStop(group)}
                  />
                )}
                {!isFiltering && i < filteredGroups.length - 1 && <WaitingBanner stop={group.stops[group.stops.length - 1]} />}
              </View>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
