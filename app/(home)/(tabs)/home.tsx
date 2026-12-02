'use no memo';
// ^ Colors here come from the live palette (C), which the React Compiler cannot see.
//   Without this line the screen would keep its old colors after a light or dark change.
import { useScheme } from '@/hooks/useScheme';
import { C } from '@/constants/theme';
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { useAuthStore } from '@/store/auth.store';
import { useRouteStore } from '@/store/route.store';
import { useStartRoute } from '@/hooks/useStartRoute';
import { AssignedRoute } from '@/types/route.types';
import { formatDistance } from '@/utils/distance.utils';
import { formatTime } from '../_components/homeScreen.utils';
import {
  getGroupPassengers,
  getKindLabel,
  getRouteLegLabel,
  getStopProgress,
  groupRouteStops,
  isRouteMissed,
} from '@/utils/shuttleRoute.utils';
import NavigateButton from '@/components/ui/NavigateButton';
import { openNavigation } from '@/utils/navigation';

// ─── Design Tokens ───────────────────────────────────────────────────────────

type RouteTab = 'active' | 'upcoming' | 'done' | 'missed';

// ─── Status Pill ─────────────────────────────────────────────────────────────
function StatusPill({ status }: { status: string }) {
  const [color, label] =
    status === 'in_progress' ? [C.green, 'In progress']
    : status === 'missed' ? [C.red, 'Missed']
    : status === 'upcoming' || status === 'acknowledged' ? [C.muted, 'Scheduled']
    : status === 'completed' ? [C.label, 'Done']
    : [C.label, 'Ready'];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: color }} />
      <Text style={{ fontSize: 15, lineHeight: 20, color: C.label }}>{label}</Text>
    </View>
  );
}

// ─── Chevron Icon ─────────────────────────────────────────────────────────────
function ChevronRight() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path d="M6 4l4 4-4 4" stroke={C.muted} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// ─── Play Icon ────────────────────────────────────────────────────────────────
function PlayIcon({ color }: { color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 14 14" fill="none">
      <Path d="M3 2L11 7L3 12V2Z" fill={color} />
    </Svg>
  );
}

// ─── Calendar Icon ────────────────────────────────────────────────────────────
function CalIcon() {
  return (
    <Svg width={11} height={11} viewBox="0 0 11 11" fill="none">
      <Rect x="1" y="2" width="9" height="8" rx="1.5" stroke={C.label} strokeWidth="1.2" />
      <Path d="M1 4.5h9" stroke={C.label} strokeWidth="1" />
      <Path d="M3.5 1v2M7.5 1v2" stroke={C.label} strokeWidth="1.2" strokeLinecap="round" />
    </Svg>
  );
}

// ─── Clock Icon ───────────────────────────────────────────────────────────────
function ClockIcon() {
  return (
    <Svg width={11} height={11} viewBox="0 0 11 11" fill="none">
      <Circle cx="5.5" cy="5.5" r="4.2" stroke={C.label} strokeWidth="1.2" />
      <Path d="M5.5 3.5v2l1.5 1" stroke={C.label} strokeWidth="1.2" strokeLinecap="round" />
    </Svg>
  );
}

// ─── MapPin Icon ──────────────────────────────────────────────────────────────
function MapPinIcon() {
  return (
    <Svg width={11} height={11} viewBox="0 0 11 11" fill="none">
      <Path d="M5.5 1C3.6 1 2 2.6 2 4.5c0 2.7 3.5 6.5 3.5 6.5S9 7.2 9 4.5C9 2.6 7.4 1 5.5 1z" stroke={C.label} strokeWidth="1.2" fill="none" />
      <Circle cx="5.5" cy="4.5" r="1" stroke={C.label} strokeWidth="1" />
    </Svg>
  );
}

function localIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function firstStopTimestamp(route: AssignedRoute): string {
  const first = (route.stops ?? []).find((s) => !!s.planned_arrival_time || !!s.planned_departure_time);
  return first?.planned_arrival_time || first?.planned_departure_time || route.scheduled_date || '';
}

function formatVehicleChip(vehicle?: AssignedRoute['vehicle'] | null): string | null {
  if (!vehicle) return null;
  // The server joins with bullets; the app uses one separator everywhere.
  if (vehicle.vehicle_summary) return vehicle.vehicle_summary.replace(/\s*•\s*/g, ' · ');
  const parts = [vehicle.name];
  if (vehicle.license_plate) parts.push(vehicle.license_plate);
  if (vehicle.capacity) parts.push(`${vehicle.capacity} seats`);
  return parts.filter(Boolean).join(' · ') || null;
}

// ─── Single Route Card ────────────────────────────────────────────────────────
function RouteCard({
  route,
  tab,
  defaultTemplate,
  onPress,
  onStart,
  startingRouteId,
}: {
  route: AssignedRoute;
  tab: RouteTab;
  defaultTemplate?: AssignedRoute['job_template_type'] | null;
  onPress: () => void;
  onStart: () => void;
  startingRouteId: number | null;
}) {
  const tpl = route.job_template_type ?? defaultTemplate ?? 'pickup_delivery_job';
  const isShuttle = tpl === 'worker_shuttle';
  const allStops = route.stops ?? [];
  const jobStops = allStops.filter((s) => !!s.job);
  const groups = groupRouteStops(route, tpl);
  const visitGroups = groups.filter((g) => g.kind !== 'start' && g.kind !== 'end');

  const uniquePassengerIds = new Set(
    jobStops.map((s) => s.job?.id).filter((id): id is number => id != null),
  );
  const passengerCount = uniquePassengerIds.size || jobStops.length;

  const totalActions = jobStops.length > 0 ? jobStops.length : visitGroups.length;
  // The bar fills only for what was actually done: a no-show does not move it.
  const completedActions = (jobStops.length > 0 ? jobStops : allStops).filter((s) => getStopProgress(s) === 'completed').length;
  const totalStops = visitGroups.length > 0 ? visitGroups.length : allStops.length;
  const pct = totalActions > 0 ? (completedActions / totalActions) * 100 : 0;
  const isActive = tab === 'active';
  // A missed route shows like an upcoming one (no bar, no button), with the word Missed.
  const isUpcoming = tab === 'upcoming' || tab === 'missed';
  const isInProgress = route.assignment_status === 'in_progress';
  const isStarting = startingRouteId === route.route_id;

  const distanceUnit = useRouteStore((s) => s.distanceUnit);

  // Format distance
  const distanceM = route.total_distance_meters ?? 0;
  const distanceMi = formatDistance(distanceM, distanceUnit);

  // Format duration
  const durSec = route.total_duration_seconds ?? 0;
  const durH = Math.floor(durSec / 3600);
  const durMin = Math.floor((durSec % 3600) / 60);
  const durationLabel = durSec > 0 ? `${durH}h ${durMin}m` : '—';

  // Date label
  const dateLabel = route.scheduled_date
    ? new Date(route.scheduled_date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    : 'Today';

  const routeName = route.name ?? `Route #${route.route_id}`;
  const legLabel = getRouteLegLabel(route);
  const vehicleChip = formatVehicleChip(route.vehicle);

  // First and last planned times of the trip, and the next stop still to do.
  const plannedTimes = allStops.map((stop) => stop.planned_arrival_time).filter((t): t is string => !!t);
  const startLabel = plannedTimes.length ? formatTime(plannedTimes[0]) : 'Time not set';
  const endLabel = plannedTimes.length > 1 ? formatTime(plannedTimes[plannedTimes.length - 1]) : '';
  const nextVisit = visitGroups.find((g) => g.progress === 'pending' || g.progress === 'partial');
  const nextVisitLabel = nextVisit
    ? [
        nextVisit.stops[0]?.planned_arrival_time ? formatTime(nextVisit.stops[0].planned_arrival_time) : null,
        nextVisit.stops.length > 1
          ? `${nextVisit.stops.length} passengers`
          : [nextVisit.stops[0]?.job?.first_name, nextVisit.stops[0]?.job?.last_name].filter(Boolean).join(' ') || null,
        nextVisit.stops[0]?.address_formatted || nextVisit.stops[0]?.job?.address_formatted,
      ].filter(Boolean).join(' · ')
    : '';

  const pillStatus = isInProgress ? 'in_progress' : tab === 'missed' ? 'missed' : tab === 'done' ? 'completed' : route.assignment_status === 'acknowledged' && isUpcoming ? 'upcoming' : tab;

  return (
    <View style={{ backgroundColor: C.card, borderRadius: 16, marginBottom: 12, overflow: 'hidden' }}>
      <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={{ padding: 20, paddingBottom: 16 }}>
        {/* When, first: the start time is the first thing a driver needs. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
            {legLabel && (
              <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.4, color: C.label }}>
                {legLabel === 'GO' ? 'TO WORK' : legLabel === 'RETURN' ? 'RETURN HOME' : legLabel}
              </Text>
            )}
            {route.is_team_leader && (
              <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.4, color: C.label }}>TEAM LEADER</Text>
            )}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <StatusPill status={pillStatus} />
            <ChevronRight />
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flexShrink: 1 }}>
            <Text style={{ fontSize: 13, lineHeight: 18, color: C.label, marginBottom: 0 }}>
              {isInProgress ? 'Planned start' : 'Starts'}
            </Text>
            <Text style={{ fontSize: 40, lineHeight: 46, fontWeight: '700', color: C.text, letterSpacing: 0.2, fontVariant: ['tabular-nums'] }}>
              {startLabel}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
            <Text style={{ fontSize: 17, lineHeight: 22, fontWeight: '600', color: C.text, letterSpacing: -0.41 }}>{dateLabel}</Text>
            <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, fontVariant: ['tabular-nums'] }}>
              {endLabel ? `until ${endLabel}` : durationLabel !== '—' ? durationLabel : ''}
            </Text>
          </View>
        </View>

        <Text style={{ fontSize: 17, lineHeight: 22, color: C.text, marginTop: 16, letterSpacing: -0.41 }} numberOfLines={1}>
          {[
            isShuttle ? `${passengerCount} ${passengerCount === 1 ? 'passenger' : 'passengers'}` : `${totalActions} ${totalActions === 1 ? 'job' : 'jobs'}`,
            `${totalStops} ${totalStops === 1 ? 'stop' : 'stops'}`,
            distanceMi !== '—' ? distanceMi : null,
          ].filter(Boolean).join(' · ')}
        </Text>
        <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, marginTop: 2, marginBottom: !isUpcoming ? 16 : 0 }} numberOfLines={1}>
          {[vehicleChip, routeName].filter(Boolean).join(' · ')}
        </Text>

        {isInProgress && nextVisitLabel && (
          <View style={{ borderTopWidth: 0.5, borderTopColor: C.sep, paddingTop: 12, marginBottom: 14 }}>
            <Text style={{ fontSize: 13, lineHeight: 18, color: C.label }}>Next stop</Text>
            <Text style={{ fontSize: 17, lineHeight: 22, color: C.text, letterSpacing: -0.41 }} numberOfLines={1}>{nextVisitLabel}</Text>
          </View>
        )}

        {/* Progress bar — active + done only */}
        {!isUpcoming && (
          <View style={{ height: 4, backgroundColor: C.fill, borderRadius: 2, overflow: 'hidden' }}>
            <View
              style={{
                height: '100%',
                width: `${pct}%`,
                backgroundColor: tab === 'done' ? C.surface2 : C.green,
                borderRadius: 99,
              }}
            />
          </View>
        )}
      </TouchableOpacity>

      {/* Start / Continue CTA — active routes */}
      {isActive && (
        <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
          <TouchableOpacity
            onPress={onStart}
            disabled={startingRouteId !== null}
            activeOpacity={0.85}
            style={{
              height: 50,
              borderRadius: 14,
              backgroundColor: C.text,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              opacity: isStarting ? 0.6 : 1,
            }}
          >
            {isStarting && <ActivityIndicator size="small" color={C.onPrimary} />}
            <Text
              style={{
                fontSize: 17,
                lineHeight: 22,
                fontWeight: '600',
                letterSpacing: -0.41,
                color: C.onPrimary,
              }}
            >
              {isStarting ? 'Starting…' : isInProgress ? 'Continue route' : 'Start route'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Upcoming: address strip */}
      {isUpcoming && groups.length > 0 && (
        <View
          style={{
            borderTopWidth: 0.5,
            borderTopColor: C.sep,
            paddingHorizontal: 16,
            paddingVertical: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <MapPinIcon />
          <Text style={{ fontSize: 14, color: C.label, flex: 1 }} numberOfLines={1}>
            {(visitGroups[0] ?? groups[0])?.representative?.address_formatted ?? 'Route details pending'}
          </Text>
        </View>
      )}
    </View>
  );
}

// ─── Now: the running route, reduced to the next stop ─────────────────────────
/**
 * While a route is running, the driver needs one thing: where to go next.
 * This card shows that stop large, with the two actions that go with it (drive there, record it).
 * Everything else about the route is one tap away, not on the screen.
 */
function NowCard({
  route,
  defaultTemplate,
  onOpenRoute,
  onOpenMap,
}: {
  route: AssignedRoute;
  defaultTemplate?: AssignedRoute['job_template_type'] | null;
  onOpenRoute: () => void;
  onOpenMap: () => void;
}) {
  const tpl = route.job_template_type ?? defaultTemplate ?? 'pickup_delivery_job';
  const isShuttle = tpl === 'worker_shuttle';
  const visits = groupRouteStops(route, tpl).filter((g) => g.kind !== 'start' && g.kind !== 'end');
  const next = visits.find((g) => g.progress === 'pending' || g.progress === 'partial');
  const jobStops = (route.stops ?? []).filter((s) => !!s.job);
  const done = jobStops.filter((s) => getStopProgress(s) === 'completed').length;
  const pct = jobStops.length > 0 ? (done / jobStops.length) * 100 : 0;
  const legLabel = getRouteLegLabel(route);
  const legText = legLabel === 'GO' ? 'To work' : legLabel === 'RETURN' ? 'Return home' : null;

  const rep = next?.representative;
  const passengers = next && isShuttle ? getGroupPassengers(next) : [];
  const kindLabel = next ? getKindLabel(next.kind, tpl) : '';
  const single = rep ? [rep.job?.first_name, rep.job?.last_name].filter(Boolean).join(' ') || rep.job?.business_name : '';
  const who = isShuttle
    ? passengers.length === 1
      ? passengers[0].name
      : `${passengers.length} passengers`
    : single || '';
  const address = rep?.address_formatted || rep?.job?.address_formatted || '';
  const workplaces = Array.from(new Set(passengers.map((p) => p.workplace).filter(Boolean)));
  const names = passengers.length > 1 ? passengers.map((p) => p.name).join(', ') : '';

  const openStop = () => {
    if (!next || !rep) return;
    router.push({
      pathname: '/(home)/stop-detail',
      params: {
        stopId: rep.id,
        routeId: route.route_id,
        groupStopIds: next.stops.map((s) => s.id).join(','),
      },
    });
  };

  const footer = (
    <View style={{ flexDirection: 'row', borderTopWidth: 0.5, borderTopColor: C.sep }}>
      <TouchableOpacity onPress={onOpenRoute} activeOpacity={0.6} accessibilityRole="button"
        style={{ flex: 1, height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <Ionicons name="list" size={18} color={C.text} />
        <Text style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.41, color: C.text }}>All {visits.length} stops</Text>
      </TouchableOpacity>
      <View style={{ width: 0.5, backgroundColor: C.sep }} />
      <TouchableOpacity onPress={onOpenMap} activeOpacity={0.6} accessibilityRole="button"
        style={{ flex: 1, height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <Ionicons name="map-outline" size={18} color={C.text} />
        <Text style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.41, color: C.text }}>Map</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={{ backgroundColor: C.card, borderRadius: 20, marginBottom: 12, overflow: 'hidden' }}>
      <View style={{ padding: 20 }}>
        {next && rep ? (
          <>
            <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.4, color: C.label, textTransform: 'uppercase' }}>
              Next stop · {next.displayNumber ?? ''} of {visits.length}
            </Text>
            <Text style={{ fontSize: 48, lineHeight: 54, fontWeight: '700', color: C.text, letterSpacing: 0.2, fontVariant: ['tabular-nums'], marginTop: 2 }}>
              {rep.planned_arrival_time ? formatTime(rep.planned_arrival_time) : 'Time not set'}
            </Text>
            <Text style={{ fontSize: 22, lineHeight: 28, fontWeight: '700', color: C.text, letterSpacing: 0.35, marginTop: 10 }} numberOfLines={2}>
              {[kindLabel, who].filter(Boolean).join(' · ')}
            </Text>
            {!!names && (
              <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, marginTop: 2 }} numberOfLines={2}>{names}</Text>
            )}
            {!!address && (
              <Text style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.41, color: C.text, marginTop: 6 }} numberOfLines={2}>{address}</Text>
            )}
            {workplaces.length === 1 && (
              <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, marginTop: 2 }} numberOfLines={1}>Works at {workplaces[0]}</Text>
            )}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 18 }}>
              <NavigateButton
                variant="primary"
                style={{ flex: 1 }}
                onPress={() => {
                  void openNavigation({
                    lat: rep.location?.lat ?? rep.job?.location?.lat,
                    lng: rep.location?.lng ?? rep.job?.location?.lng,
                    address,
                  });
                }}
              />
              <TouchableOpacity onPress={openStop} activeOpacity={0.7} accessibilityRole="button"
                style={{ flex: 1, height: 50, borderRadius: 14, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.41, fontWeight: '600', color: C.text }}>
                  {isShuttle ? (next.kind === 'dropoff' ? 'Record drop-off' : 'Record pickup') : 'Open stop'}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <>
            <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.4, color: C.label, textTransform: 'uppercase' }}>
              Route in progress
            </Text>
            <Text style={{ fontSize: 28, lineHeight: 34, fontWeight: '700', color: C.text, letterSpacing: 0.36, marginTop: 2 }}>
              Every stop is recorded
            </Text>
            <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, marginTop: 4 }}>
              Open the stops to check them. The route closes when your dispatcher or the last stop completes it.
            </Text>
          </>
        )}

        <View style={{ marginTop: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8, gap: 12 }}>
            <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, flex: 1 }} numberOfLines={1}>
              {[legText, route.name ?? `Route #${route.route_id}`].filter(Boolean).join(' · ')}
            </Text>
            <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, fontVariant: ['tabular-nums'] }}>
              {done} of {jobStops.length} done
            </Text>
          </View>
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
            style={{ height: 4, backgroundColor: C.fill, borderRadius: 2, overflow: 'hidden' }}>
            <View style={{ height: '100%', width: `${pct}%`, backgroundColor: C.green }} />
          </View>
        </View>
      </View>
      {footer}
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" style={{ fontSize: 22, lineHeight: 28, fontWeight: '700', color: C.text, letterSpacing: 0.35, marginTop: 16, marginBottom: 10 }}>
      {children}
    </Text>
  );
}

// ─── Today ────────────────────────────────────────────────────────────────────
export default function TodayScreen() {
  useScheme();
  const { allRoutes, isLoading, fetchMyRoutes, selectRoute } = useRouteStore();
  const authTemplate = useAuthStore((s) => s.jobTemplate);
  const { requestStart, startingRouteId } = useStartRoute();

  useEffect(() => {
    fetchMyRoutes();
  }, [fetchMyRoutes]);

  const today = new Date();
  const todayIso = localIsoDate(today);
  const dateLabel = today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  const sortChronological = (routes: AssignedRoute[]) =>
    [...routes].sort((a, b) => {
      const ta = firstStopTimestamp(a);
      const tb = firstStopTimestamp(b);
      if (ta !== tb) return ta.localeCompare(tb);
      if (a.leg === 'GO' && b.leg === 'RETURN') return -1;
      if (a.leg === 'RETURN' && b.leg === 'GO') return 1;
      return a.route_id - b.route_id;
    });

  // Four groups, each route in exactly one:
  //   running  - started and not finished: shown as the next stop
  //   ready    - for today (or with no date) and not started: can be started
  //   upcoming - for a later day
  //   missed   - its day passed and it was never started: shown, but cannot be started
  const open = allRoutes.filter((r) => r.assignment_status !== 'completed');
  const running = sortChronological(open.filter((r) => r.assignment_status === 'in_progress'));
  const notStarted = open.filter((r) => r.assignment_status !== 'in_progress');
  const missed = sortChronological(notStarted.filter((r) => isRouteMissed(r, today))).reverse();
  const missedIds = new Set(missed.map((r) => r.route_id));
  const dayOf = (r: AssignedRoute) => r.scheduled_date?.slice(0, 10) ?? '';
  const ready = sortChronological(notStarted.filter((r) => !missedIds.has(r.route_id) && dayOf(r) <= todayIso));
  const upcoming = sortChronological(notStarted.filter((r) => !missedIds.has(r.route_id) && dayOf(r) > todayIso));
  const nothing = running.length + ready.length + upcoming.length + missed.length === 0;

  const openRouteDetail = (route: AssignedRoute) => {
    selectRoute(route.route_id);
    router.push({
      pathname: '/(home)/route-detail' as any,
      params: { routeId: String(route.route_id) },
    });
  };
  const openMap = (route: AssignedRoute) => {
    selectRoute(route.route_id);
    router.push('/(home)/(tabs)/map' as any);
  };

  const card = (route: AssignedRoute, tab: RouteTab) => (
    <RouteCard
      key={route.route_id}
      route={route}
      tab={tab}
      defaultTemplate={authTemplate}
      onPress={() => openRouteDetail(route)}
      onStart={() => requestStart(route, () => openRouteDetail(route))}
      startingRouteId={startingRouteId}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={C.statusBar} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {isLoading && allRoutes.length === 0 ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={C.label} size="large" />
            <Text style={{ color: C.label, fontSize: 15, marginTop: 12 }}>Loading your routes</Text>
          </View>
        ) : (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={isLoading} onRefresh={fetchMyRoutes} tintColor={C.label} colors={[C.label]} />
            }
          >
            <View style={{ paddingTop: 12, marginBottom: 16 }}>
              <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', color: C.label, letterSpacing: 0.4, textTransform: 'uppercase' }}>
                {dateLabel}
              </Text>
              <Text accessibilityRole="header" style={{ fontSize: 34, lineHeight: 41, fontWeight: '700', color: C.text, letterSpacing: 0.37 }}>
                Today
              </Text>
            </View>

            {running.map((route) => (
              <NowCard
                key={route.route_id}
                route={route}
                defaultTemplate={authTemplate}
                onOpenRoute={() => openRouteDetail(route)}
                onOpenMap={() => openMap(route)}
              />
            ))}

            {ready.length > 0 && (
              <>
                {running.length > 0 && <SectionTitle>Up next</SectionTitle>}
                {ready.map((r) => card(r, 'active'))}
              </>
            )}

            {nothing && (
              <View style={{ alignItems: 'center', paddingTop: 80, paddingHorizontal: 24 }}>
                <Text style={{ fontSize: 22, lineHeight: 28, fontWeight: '700', color: C.text, marginBottom: 6 }}>No routes yet</Text>
                <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, textAlign: 'center' }}>
                  When your dispatcher shares a route with you, it shows up here. Pull down to check again.
                </Text>
              </View>
            )}
            {!nothing && running.length + ready.length === 0 && (
              <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 20, marginBottom: 12 }}>
                <Text style={{ fontSize: 17, lineHeight: 22, fontWeight: '600', color: C.text }}>Nothing to drive today</Text>
                <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, marginTop: 2 }}>
                  Your next route is listed below. Finished routes are under Schedule.
                </Text>
              </View>
            )}

            {upcoming.length > 0 && (
              <>
                <SectionTitle>Upcoming</SectionTitle>
                {upcoming.slice(0, 3).map((r) => card(r, 'upcoming'))}
                {upcoming.length > 3 && (
                  <TouchableOpacity onPress={() => router.push('/(home)/(tabs)/calendar' as any)} activeOpacity={0.6} accessibilityRole="button"
                    style={{ height: 44, justifyContent: 'center', alignItems: 'center' }}>
                    <Text style={{ fontSize: 17, lineHeight: 22, color: C.text }}>See all {upcoming.length} in Schedule</Text>
                  </TouchableOpacity>
                )}
              </>
            )}

            {missed.length > 0 && (
              <>
                <SectionTitle>Missed</SectionTitle>
                <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, marginTop: -6, marginBottom: 12 }}>
                  The day for these has passed and they were not started. Ask your dispatcher to share them again if they still need driving.
                </Text>
                {missed.slice(0, 5).map((r) => card(r, 'missed'))}
              </>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </View>
  );
}
