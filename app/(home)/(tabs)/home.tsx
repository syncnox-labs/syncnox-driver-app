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
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { useAuthStore } from '@/store/auth.store';
import { useRouteStore } from '@/store/route.store';
import { useStartRoute } from '@/hooks/useStartRoute';
import { AssignedRoute } from '@/types/route.types';
import { formatDistance } from '@/utils/distance.utils';
import { formatTime } from '../_components/homeScreen.utils';
import {
  getRouteLegLabel,
  getStopProgress,
  groupRouteStops,
  isStopFinished,
} from '@/utils/shuttleRoute.utils';

// ─── Design Tokens ───────────────────────────────────────────────────────────
const G = '#5EC299';
const CARD = '#131A16';
const LABEL = '#9AA6A0';
const SEP = 'rgba(255,255,255,0.08)';
const AMBER = '#F2B84B';
const BLUE = '#7DB5FF';

type RouteTab = 'active' | 'upcoming' | 'done';

// ─── Status Pill ─────────────────────────────────────────────────────────────
function StatusPill({ status }: { status: string }) {
  if (status === 'in_progress')
    return (
      <View style={{ backgroundColor: 'rgba(94,194,153,0.12)', paddingHorizontal: 9, paddingVertical: 2, borderRadius: 20 }}>
        <Text style={{ fontSize: 13, fontWeight: '600', color: G }}>In Progress</Text>
      </View>
    );
  if (status === 'upcoming' || status === 'acknowledged')
    return (
      <View style={{ backgroundColor: 'rgba(125,181,255,0.12)', paddingHorizontal: 9, paddingVertical: 2, borderRadius: 20 }}>
        <Text style={{ fontSize: 13, fontWeight: '600', color: BLUE }}>Scheduled</Text>
      </View>
    );
  if (status === 'completed')
    return (
      <View style={{ backgroundColor: 'rgba(255,255,255,0.06)', paddingHorizontal: 9, paddingVertical: 2, borderRadius: 20 }}>
        <Text style={{ fontSize: 13, fontWeight: '600', color: LABEL }}>Done</Text>
      </View>
    );
  return (
    <View style={{ backgroundColor: 'rgba(255,255,255,0.06)', paddingHorizontal: 9, paddingVertical: 2, borderRadius: 20 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: LABEL }}>Ready</Text>
    </View>
  );
}

// ─── Chevron Icon ─────────────────────────────────────────────────────────────
function ChevronRight() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path d="M6 4l4 4-4 4" stroke="#2A3530" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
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
      <Rect x="1" y="2" width="9" height="8" rx="1.5" stroke={LABEL} strokeWidth="1.2" />
      <Path d="M1 4.5h9" stroke={LABEL} strokeWidth="1" />
      <Path d="M3.5 1v2M7.5 1v2" stroke={LABEL} strokeWidth="1.2" strokeLinecap="round" />
    </Svg>
  );
}

// ─── Clock Icon ───────────────────────────────────────────────────────────────
function ClockIcon() {
  return (
    <Svg width={11} height={11} viewBox="0 0 11 11" fill="none">
      <Circle cx="5.5" cy="5.5" r="4.2" stroke={LABEL} strokeWidth="1.2" />
      <Path d="M5.5 3.5v2l1.5 1" stroke={LABEL} strokeWidth="1.2" strokeLinecap="round" />
    </Svg>
  );
}

// ─── MapPin Icon ──────────────────────────────────────────────────────────────
function MapPinIcon() {
  return (
    <Svg width={11} height={11} viewBox="0 0 11 11" fill="none">
      <Path d="M5.5 1C3.6 1 2 2.6 2 4.5c0 2.7 3.5 6.5 3.5 6.5S9 7.2 9 4.5C9 2.6 7.4 1 5.5 1z" stroke={LABEL} strokeWidth="1.2" fill="none" />
      <Circle cx="5.5" cy="4.5" r="1" stroke={LABEL} strokeWidth="1" />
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
  if (vehicle.vehicle_summary) return vehicle.vehicle_summary;
  const parts = [vehicle.name];
  if (vehicle.license_plate) parts.push(vehicle.license_plate);
  if (vehicle.capacity) parts.push(`${vehicle.capacity} seats`);
  return parts.filter(Boolean).join(' • ') || null;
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
  const completedActions = (jobStops.length > 0 ? jobStops : allStops).filter(isStopFinished).length;
  const totalStops = visitGroups.length > 0 ? visitGroups.length : allStops.length;
  const pct = totalActions > 0 ? (completedActions / totalActions) * 100 : 0;
  const isActive = tab === 'active';
  const isUpcoming = tab === 'upcoming';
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

  const pillStatus = isInProgress ? 'in_progress' : tab === 'done' ? 'completed' : route.assignment_status === 'acknowledged' && isUpcoming ? 'upcoming' : tab;

  return (
    <View style={{ backgroundColor: CARD, borderRadius: 20, marginBottom: 12, overflow: 'hidden', borderWidth: 1, borderColor: SEP }}>
      <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={{ padding: 16, paddingBottom: 14 }}>
        {/* When, first: the start time is the first thing a driver needs. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
            {legLabel && (
              <View
                style={{
                  backgroundColor: legLabel === 'GO' ? 'rgba(94,194,153,0.14)' : 'rgba(125,181,255,0.16)',
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 8,
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', letterSpacing: 0.4, color: legLabel === 'GO' ? G : BLUE }}>
                  {legLabel === 'GO' ? 'TO WORK' : legLabel === 'RETURN' ? 'RETURN' : legLabel}
                </Text>
              </View>
            )}
            {route.is_team_leader && (
              <View style={{ backgroundColor: 'rgba(242,184,75,0.14)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: AMBER }}>Team Leader</Text>
              </View>
            )}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <StatusPill status={pillStatus} />
            <ChevronRight />
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flexShrink: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: LABEL, letterSpacing: 0.6, marginBottom: 2 }}>
              {isInProgress ? 'PLANNED START' : 'STARTS'}
            </Text>
            <Text style={{ fontSize: 34, lineHeight: 38, fontWeight: '800', color: '#F2F5F3', letterSpacing: -1 }}>
              {startLabel}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: '#F2F5F3' }}>{dateLabel}</Text>
            <Text style={{ fontSize: 15, color: LABEL, marginTop: 2 }}>
              {endLabel ? `until ${endLabel}` : durationLabel !== '—' ? durationLabel : ''}
            </Text>
          </View>
        </View>

        <Text style={{ fontSize: 16, color: '#F2F5F3', marginTop: 14 }} numberOfLines={1}>
          {[
            isShuttle ? `${passengerCount} ${passengerCount === 1 ? 'passenger' : 'passengers'}` : `${totalActions} ${totalActions === 1 ? 'job' : 'jobs'}`,
            `${totalStops} ${totalStops === 1 ? 'stop' : 'stops'}`,
            distanceMi !== '—' ? distanceMi : null,
          ].filter(Boolean).join(' · ')}
        </Text>
        <Text style={{ fontSize: 15, color: LABEL, marginTop: 4, marginBottom: !isUpcoming ? 14 : 0 }} numberOfLines={1}>
          {[vehicleChip, routeName].filter(Boolean).join(' · ')}
        </Text>

        {isInProgress && nextVisitLabel && (
          <View style={{ backgroundColor: '#1B2420', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 14 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: G, letterSpacing: 0.6, marginBottom: 2 }}>NEXT</Text>
            <Text style={{ fontSize: 16, color: '#F2F5F3' }} numberOfLines={1}>{nextVisitLabel}</Text>
          </View>
        )}

        {/* Progress bar — active + done only */}
        {!isUpcoming && (
          <View style={{ height: 3, backgroundColor: '#1B2420', borderRadius: 99, overflow: 'hidden' }}>
            <View
              style={{
                height: '100%',
                width: `${pct}%`,
                backgroundColor: tab === 'done' ? '#2A3530' : G,
                borderRadius: 99,
              }}
            />
          </View>
        )}
      </TouchableOpacity>

      {/* Start / Continue CTA — active routes */}
      {isActive && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
          <TouchableOpacity
            onPress={onStart}
            disabled={startingRouteId !== null}
            activeOpacity={0.85}
            style={{
              height: 54,
              borderRadius: 16,
              backgroundColor: isInProgress ? 'rgba(94,194,153,0.1)' : G,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              borderWidth: isInProgress ? 1.5 : 0,
              borderColor: isInProgress ? 'rgba(94,194,153,0.25)' : 'transparent',
              opacity: isStarting ? 0.6 : 1,
            }}
          >
            {isStarting ? <ActivityIndicator size="small" color="#04120B" /> : <PlayIcon color={isInProgress ? G : '#04120B'} />}
            <Text
              style={{
                fontSize: 17,
                fontWeight: '700',
                color: isInProgress ? G : '#04120B',
              }}
            >
              {isStarting ? 'Starting…' : isInProgress ? 'Continue Route' : 'Start Route'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Upcoming: address strip */}
      {isUpcoming && groups.length > 0 && (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: SEP,
            paddingHorizontal: 16,
            paddingVertical: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <MapPinIcon />
          <Text style={{ fontSize: 14, color: LABEL, flex: 1 }} numberOfLines={1}>
            {(visitGroups[0] ?? groups[0])?.representative?.address_formatted ?? 'Route details pending'}
          </Text>
        </View>
      )}
    </View>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────
function EmptyTab({ tab }: { tab: RouteTab }) {
  const msgs: Record<RouteTab, { title: string; sub: string }> = {
    active: { title: 'No active routes', sub: 'Check Upcoming for scheduled routes.' },
    upcoming: { title: 'No upcoming routes', sub: "Your dispatcher hasn't shared any yet." },
    done: { title: 'No completed routes', sub: 'Completed routes will appear here.' },
  };
  const { title, sub } = msgs[tab];
  return (
    <View style={{ alignItems: 'center', paddingTop: 60 }}>
      <Text style={{ fontSize: 17, color: LABEL, marginBottom: 6 }}>{title}</Text>
      <Text style={{ fontSize: 15, color: '#2A3530', textAlign: 'center' }}>{sub}</Text>
    </View>
  );
}

// ─── Main Routes Screen ───────────────────────────────────────────────────────
export default function RoutesScreen() {
  const { assignedRoute, allRoutes, distanceUnit, isLoading, fetchMyRoutes, selectRoute } = useRouteStore();
  const authTemplate = useAuthStore((s) => s.jobTemplate);
  const [tab, setTab] = useState<RouteTab>('active');
  const { requestStart, startingRouteId } = useStartRoute();

  useEffect(() => {
    fetchMyRoutes();
  }, [fetchMyRoutes]);

  // Current date label
  const today = new Date();
  const todayIso = localIsoDate(today);
  const dateLabel = today.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  const sortChronological = (routes: AssignedRoute[]) =>
    [...routes].sort((a, b) => {
      const ta = firstStopTimestamp(a);
      const tb = firstStopTimestamp(b);
      if (ta !== tb) return ta.localeCompare(tb);
      if (a.leg === 'GO' && b.leg === 'RETURN') return -1;
      if (a.leg === 'RETURN' && b.leg === 'GO') return 1;
      return a.route_id - b.route_id;
    });

  // Split routes from allRoutes into active, upcoming, and done tabs
  const nonCompleted = allRoutes.filter((r) => r.assignment_status !== 'completed');
  const todayOpen = sortChronological(
    nonCompleted.filter(
      (r) =>
        r.assignment_status === 'in_progress' ||
        (r.scheduled_date && r.scheduled_date.slice(0, 10) === todayIso),
    ),
  );

  const currentActive =
    nonCompleted.find((r) => r.assignment_status === 'in_progress') ??
    nonCompleted.find((r) => r.assignment_status === 'acknowledged') ??
    nonCompleted.find((r) => r.assignment_status === 'pending') ??
    null;

  // Show all of today's open legs (e.g. GO + RETURN) under Active; fall back to currentActive if none are dated today
  const activeRoutes = todayOpen.length > 0 ? todayOpen : currentActive ? [currentActive] : [];
  const activeIdSet = new Set(activeRoutes.map((r) => r.route_id));
  const upcomingRoutes = sortChronological(nonCompleted.filter((r) => !activeIdSet.has(r.route_id)));
  const doneRoutes = allRoutes.filter((r) => r.assignment_status === 'completed');

  // Daily summary pills aggregate across all of today's routes (including completed morning legs)
  const todayAllRoutes = allRoutes.filter(
    (r) => r.scheduled_date && r.scheduled_date.slice(0, 10) === todayIso,
  );
  const summaryRoutes =
    todayAllRoutes.length > 0 ? todayAllRoutes : assignedRoute ? [assignedRoute] : [];

  const summaryJobStops = summaryRoutes.flatMap((r) => (r.stops ?? []).filter((s) => !!s.job));
  const summaryVisits = summaryRoutes.flatMap((r) =>
    groupRouteStops(r, r.job_template_type ?? authTemplate).filter(
      (g) => g.kind !== 'start' && g.kind !== 'end',
    ),
  );
  // A shuttle passenger is two stops (pickup and drop-off) of one job. Count people, not stops:
  // someone is done when every one of their stops is.
  const stopsByJob = new Map<number, typeof summaryJobStops>();
  for (const stop of summaryJobStops) {
    const id = stop.job!.id;
    stopsByJob.set(id, [...(stopsByJob.get(id) ?? []), stop]);
  }
  const countPeople = authTemplate === 'worker_shuttle';
  const totalJobCount = countPeople ? stopsByJob.size : summaryJobStops.length;
  const completedJobCount = countPeople
    ? [...stopsByJob.values()].filter((stops) => stops.every((s) => getStopProgress(s) === 'completed')).length
    : summaryJobStops.filter((s) => getStopProgress(s) === 'completed').length;

  const totalStops = summaryVisits.length;
  const completedCount = summaryVisits.filter(
    (g) => g.progress === 'completed' || g.progress === 'skipped',
  ).length;

  const distanceM = summaryRoutes.reduce((acc, r) => acc + (r.total_distance_meters ?? 0), 0);
  const distanceMi = formatDistance(distanceM, distanceUnit);

  const tabRoutes: Record<RouteTab, AssignedRoute[]> = {
    active: activeRoutes,
    upcoming: upcomingRoutes,
    done: doneRoutes,
  };
  const displayed = tabRoutes[tab];

  const openRouteDetail = (route: AssignedRoute) => {
    selectRoute(route.route_id);
    router.push({
      pathname: '/(home)/route-detail' as any,
      params: { routeId: String(route.route_id) },
    });
  };

  const TAB_CFG: { key: RouteTab; label: string }[] = [
    { key: 'active', label: 'Active' },
    { key: 'upcoming', label: 'Upcoming' },
    { key: 'done', label: 'Done' },
  ];

  const tabBg = (key: RouteTab) => {
    if (tab !== key) return 'transparent';
    if (key === 'active') return G;
    if (key === 'upcoming') return 'rgba(125,181,255,0.2)';
    return '#1B2420';
  };

  const tabTextColor = (key: RouteTab) => {
    if (tab !== key) return LABEL;
    if (key === 'active') return '#04120B';
    if (key === 'upcoming') return BLUE;
    return '#F2F5F3';
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#04120B' }}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* ── Header ── */}
        <View style={{ paddingHorizontal: 20, paddingTop: 4 }}>
          <Text style={{ fontSize: 15, color: LABEL, marginBottom: 2 }}>{dateLabel}</Text>
          <Text style={{ fontSize: 34, fontWeight: '700', color: '#F2F5F3', letterSpacing: -1, lineHeight: 40, marginBottom: 16 }}>
            Routes
          </Text>

          {/* ── Summary Pills ── */}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 18 }}>
            {[
              {
                // Progress through the day, not a judgment of the driver: never red.
                label: authTemplate === 'worker_shuttle' ? 'Passengers Done' : 'Jobs Done',
                value: totalJobCount > 0 ? `${completedJobCount}` : '—',
                sub: totalJobCount > 0 ? `/${totalJobCount}` : '',
                color: totalJobCount > 0 ? G : LABEL,
              },
              {
                label: 'Stops Done',
                value: totalStops > 0 ? `${completedCount}` : '—',
                sub: totalStops > 0 ? `/${totalStops}` : '',
                color: totalStops > 0 ? G : LABEL,
              },
              {
                label: 'Distance',
                value: distanceMi !== '—' ? distanceMi.split(' ')[0] : '—',
                sub: distanceMi !== '—' ? ` ${distanceMi.split(' ')[1] ?? 'mi'}` : '',
                color: '#F2F5F3',
              },
            ].map((s) => (
              <View key={s.label} style={{ flex: 1, backgroundColor: CARD, borderRadius: 14, padding: 12 }}>
                <Text style={{ fontSize: 12, color: LABEL, marginBottom: 4 }}>{s.label}</Text>
                <Text style={{ fontSize: 20, fontWeight: '700', color: s.color, letterSpacing: -0.5, lineHeight: 22 }}>
                  {s.value}
                  <Text style={{ fontSize: 14, fontWeight: '500', color: LABEL }}>{s.sub}</Text>
                </Text>
              </View>
            ))}
          </View>

          {/* ── 3-Tab Switcher ── */}
          <View
            style={{
              flexDirection: 'row',
              backgroundColor: '#131A16',
              borderRadius: 12,
              padding: 3,
              marginBottom: 16,
              gap: 2,
            }}
          >
            {TAB_CFG.map(({ key, label }) => (
              <TouchableOpacity
                key={key}
                onPress={() => setTab(key)}
                activeOpacity={0.7}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  paddingHorizontal: 4,
                  borderRadius: 10,
                  backgroundColor: tabBg(key),
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 15, fontWeight: '600', color: tabTextColor(key) }}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* ── Content ── */}
        {isLoading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={G} size="large" />
            <Text style={{ color: LABEL, fontSize: 15, marginTop: 12 }}>Loading routes...</Text>
          </View>
        ) : (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={isLoading} onRefresh={fetchMyRoutes} tintColor={G} colors={[G]} />
            }
          >
            {displayed.length === 0 ? (
              <EmptyTab tab={tab} />
            ) : (
              displayed.map((route) => (
                <RouteCard
                  key={route.route_id}
                  route={route}
                  tab={tab}
                  defaultTemplate={authTemplate}
                  onPress={() => openRouteDetail(route)}
                  onStart={() => {
                    if (route.assignment_status === 'in_progress') {
                      openRouteDetail(route);
                    } else {
                      requestStart(route, () => openRouteDetail(route));
                    }
                  }}
                  startingRouteId={startingRouteId}
                />
              ))
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </View>
  );
}
