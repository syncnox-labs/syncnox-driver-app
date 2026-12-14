'use no memo';
// ^ Colors here come from the live palette (C), which the React Compiler cannot see.
//   Without this line the screen would keep its old colors after a light or dark change.
import { C, TYPE } from '@/constants/theme';
import { openNavigation } from '@/utils/navigation';
import { Alert } from '@/utils/alert';
import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import GradientBackground from '@/components/ui/GradientBackground';
import NavigateButton from '@/components/ui/NavigateButton';
import { routeRevisionError, useRouteStore } from '@/store/route.store';
import { useStartRoute } from '@/hooks/useStartRoute';
import { AssignedRoute, RouteStop, StopProgress } from '@/types/route.types';
import {
  formatWaiting,
  getDoneLabel,
  getStopProgress,
  getFailLabel,
  getKindLabel,
  getStopKind,
  getStopPassenger,
  StopPassenger,
} from '@/utils/shuttleRoute.utils';
import { formatTime } from './homeScreen.utils';

type Choice = 'completed' | 'failed' | 'pending';


// A function, not a table, so the colors follow the look in use.
const colors = () => ({
  completed: C.green,
  failed: C.red,
  pending: C.amber,
  skipped: C.label,
});

interface Props {
  route: AssignedRoute;
  /** Every raw stop at this physical location (one per passenger). */
  stops: RouteStop[];
}

/**
 * Worker-shuttle stop screen: a manifest of everyone boarding / alighting at this location.
 * Nobody is recorded until the driver says so: one tap on "All boarded" covers the usual case,
 * and each passenger can be set or cleared on their own. A record is never a default.
 * Any passenger's status can be changed again later (undo).
 */
export default function ShuttleStopScreen({ route, stops }: Props) {
  const updateBatchStopStatus = useRouteStore((s) => s.updateBatchStopStatus);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Nothing is recorded on a route that has not been started. Pressing Start is the only signal that the
  // driver is on the road; without it the first sign of life would be the first pickup.
  const { requestStart, startingRouteId } = useStartRoute();
  const notStarted = route.assignment_status === 'pending' || route.assignment_status === 'acknowledged';

  const first = stops[0];
  const kind = getStopKind(first, 'worker_shuttle');
  const isPickup = kind !== 'dropoff';
  const kindLabel = getKindLabel(kind, 'worker_shuttle');
  const doneLabel = getDoneLabel(kind, 'worker_shuttle');
  const failLabel = isPickup ? getFailLabel(kind, 'worker_shuttle') : 'Issue';
  const address = first.address_formatted || first.job?.address_formatted;
  const waiting = formatWaiting(first.waiting_time_to_next_stop_seconds);

  const passengers = useMemo(() => stops.filter((s) => !!s.job).map(getStopPassenger), [stops]);

  const [draft, setDraft] = useState<Record<number, Choice>>(() => {
    const init: Record<number, Choice> = {};
    for (const p of passengers) {
      init[p.stopId] = p.progress === 'skipped' ? 'completed' : p.progress;
    }
    return init;
  });

  const changes = passengers.filter((p) => {
    if (p.progress === 'skipped') return false;
    const choice = draft[p.stopId];
    return choice !== (p.progress as StopProgress) && !(p.progress === 'pending' && choice === 'pending');
  });
  const counts = {
    completed: passengers.filter((p) => p.progress !== 'skipped' && draft[p.stopId] === 'completed').length,
    failed: passengers.filter((p) => p.progress !== 'skipped' && draft[p.stopId] === 'failed').length,
    pending: passengers.filter((p) => p.progress !== 'skipped' && draft[p.stopId] === 'pending').length,
  };

  async function handleConfirm() {
    if (changes.length === 0 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await updateBatchStopStatus(
        route.route_id,
        changes.map((p) => ({ stopId: p.stopId, status: draft[p.stopId], noShowScope: 'this_leg' })),
        route.route_revision,
      );
      router.back();
    } catch (e: any) {
      // The server says why (for example, the route was changed by the dispatcher). Show that, not a guess.
      const reason = routeRevisionError(e) ?? (typeof e?.response?.data?.detail === 'string' ? e.response.data.detail : null);
      const offline = !e?.response;
      Alert.alert(
        'Not saved',
        reason ?? (offline
          ? 'No connection. Nothing was recorded. Try again when you have signal.'
          : 'The server did not accept this. Pull down on Routes to refresh, then try again.'),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  // Nobody can get off who never got on. At a drop-off, find each passenger's pickup on this trip:
  // if it is not recorded as boarded, "Dropped off" is not offered for them.
  const notBoarded = useMemo(() => {
    const ids = new Set<number>();
    if (isPickup) return ids;
    for (const p of passengers) {
      if (p.jobId == null) continue;
      const pickup = (route.stops ?? []).find(
        (s) => s.job?.id === p.jobId && s.id !== p.stopId && getStopKind(s, 'worker_shuttle') === 'pickup',
      );
      if (pickup && getStopProgress(pickup) !== 'completed') ids.add(p.stopId);
    }
    return ids;
  }, [isPickup, passengers, route.stops]);
  const open = passengers.filter((p) => p.progress !== 'skipped' && !notBoarded.has(p.stopId));
  const allDone = open.length > 0 && open.every((p) => draft[p.stopId] === 'completed');
  function markAll() {
    setDraft((d) => {
      const next = { ...d };
      for (const p of open) next[p.stopId] = allDone ? 'pending' : 'completed';
      return next;
    });
  }

  function handleNavigate() {
    void openNavigation({
      lat: first.location?.lat ?? first.job?.location?.lat,
      lng: first.location?.lng ?? first.job?.location?.lng,
      address,
    });
  }

  const choiceLabel = (c: Choice) => (c === 'completed' ? doneLabel : c === 'failed' ? failLabel : 'Pending');

  function PassengerRow({ p, isLast }: { p: StopPassenger; isLast: boolean }) {
    const skipped = p.progress === 'skipped';
    const choice = draft[p.stopId];
    const facts = [
      p.isTeamLeader ? 'Team leader (you)' : null,
      p.candidateId ? `ID ${p.candidateId}` : null,
      // The workplace time is the shift, not this stop: say so, or it reads as a second arrival time.
      p.pickupTime ? `Shift ${formatTime(p.pickupTime)}` : null,
      !sharedWorkplace ? p.workplace : null,
    ].filter(Boolean);
    return (
      <View style={{ paddingVertical: 14, paddingRight: 16, borderBottomWidth: isLast ? 0 : 0.5, borderBottomColor: C.sep }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: C.text, fontSize: 17, lineHeight: 22, letterSpacing: -0.41, fontWeight: '600' }} numberOfLines={1}>
              {p.name}
            </Text>
            {facts.length > 0 && (
              <Text style={{ color: C.label, fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                {facts.join(' · ')}
              </Text>
            )}
          </View>
          {!!p.phone && (
            <TouchableOpacity
              onPress={() => Linking.openURL(`tel:${p.phone}`)}
              accessibilityRole="button"
              accessibilityLabel={`Call ${p.name}`}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}
              activeOpacity={0.7}
            >
              <Ionicons name="call" size={19} color={C.green} />
            </TouchableOpacity>
          )}
        </View>

        {skipped ? (
          <Text style={{ color: C.label, fontSize: 15, lineHeight: 20, marginTop: 8 }}>
            Skipped: passenger did not board
          </Text>
        ) : notBoarded.has(p.stopId) && choice === 'pending' ? (
          <Text style={{ color: colors().pending, fontSize: 15, lineHeight: 20, marginTop: 8 }}>
            Not boarded yet. Record the pickup first.
          </Text>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {(['completed', 'failed'] as Choice[]).map((c) => {
              const active = choice === c;
              // On a chosen answer the ink is fixed to what reads on that color, in both looks.
              const ink = active ? (c === 'completed' ? C.onGreen : '#FFFFFF') : C.text;
              return (
                <TouchableOpacity
                  key={c}
                  onPress={() => setDraft((d) => ({ ...d, [p.stopId]: active ? 'pending' : c }))}
                  disabled={isSubmitting || notStarted}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active, disabled: notStarted }}
                  accessibilityLabel={`${choiceLabel(c)}: ${p.name}`}
                  style={{
                    flexGrow: 1,
                    flexShrink: 1,
                    minWidth: '45%',
                    minHeight: 48,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    flexDirection: 'row',
                    gap: 6,
                    justifyContent: 'center',
                    alignItems: 'center',
                    borderRadius: 12,
                    // A chosen answer is a solid color; an open one is quiet gray.
                    backgroundColor: active ? colors()[c] : C.fill,
                    opacity: notStarted ? 0.4 : 1,
                  }}
                >
                  {active && <Ionicons name={c === 'completed' ? 'checkmark' : 'close'} size={17} color={ink} />}
                  <Text style={{ ...TYPE.action, color: ink, flexShrink: 1, textAlign: 'center', fontWeight: active ? '600' : '400' }}>
                    {choiceLabel(c)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    );
  }

  // One workplace for everyone at this stop is said once, at the top, not on every row.
  const workplaces = Array.from(new Set(passengers.map((p) => p.workplace).filter(Boolean)));
  const sharedWorkplace = workplaces.length === 1 ? workplaces[0] : undefined;

  const summary = [
    counts.completed ? `${counts.completed} ${doneLabel.toLowerCase()}` : null,
    counts.failed ? `${counts.failed} ${failLabel.toLowerCase()}` : null,
    counts.pending ? `${counts.pending} not recorded` : null,
  ].filter(Boolean).join(' · ');

  const confirmLabel =
    changes.length === 0
      ? counts.pending > 0 ? 'Choose for each passenger' : 'No changes'
      // Every change clears a record: say that it is an undo, not a confirmation of nothing.
      : changes.every((p) => draft[p.stopId] === 'pending')
        ? `Undo ${changes.length} ${changes.length === 1 ? 'record' : 'records'}`
      : isPickup
        ? 'Confirm boarding'
        : 'Confirm drop-off';
  const canConfirm = changes.length > 0 && !isSubmitting;

  return (
    <GradientBackground isBlack>
      <StatusBar barStyle={C.statusBar} backgroundColor="transparent" translucent />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View style={{ height: 44, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={{ height: 44, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 4 }}
            activeOpacity={0.6}
          >
            <Ionicons name="chevron-back" size={24} color={C.text} />
            <Text style={{ color: C.text, fontSize: 17, lineHeight: 22, letterSpacing: -0.41 }}>Stops</Text>
          </TouchableOpacity>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          {/* ── What, when, where: in that order ── */}
          <View style={{ paddingHorizontal: 20, paddingTop: 4 }}>
            <Text style={{ color: C.label, fontSize: 13, lineHeight: 18, letterSpacing: 0.4, textTransform: 'uppercase' }}>
              {kindLabel} · {passengers.length} {passengers.length === 1 ? 'passenger' : 'passengers'}
            </Text>
            {!!first.planned_arrival_time && (
              <Text style={{ ...TYPE.largeTitle, color: C.text, fontVariant: ['tabular-nums'] }}>
                {formatTime(first.planned_arrival_time)}
              </Text>
            )}
            {!!address && (
              <Text style={{ ...TYPE.callout, color: C.text, marginTop: 6 }}>{address}</Text>
            )}
            {!!sharedWorkplace && (
              <Text style={{ color: C.label, fontSize: 15, lineHeight: 20, marginTop: 2 }}>Works at {sharedWorkplace}</Text>
            )}
            {!!waiting && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                <Ionicons name="time-outline" size={15} color={C.amber} />
                <Text style={{ color: C.amber, fontSize: 15, lineHeight: 20, flex: 1 }}>
                  Planned wait of {waiting} {first.waiting_position === 'right' ? 'at the next stop' : 'at this stop'}
                </Text>
              </View>
            )}
            <NavigateButton onPress={handleNavigate} style={{ marginTop: 18 }} />
          </View>

          <View style={{ marginHorizontal: 20, marginTop: 28 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 7 }}>
              <Text style={{ color: C.label, fontSize: 13, lineHeight: 18 }}>PASSENGERS</Text>
              {open.length > 1 && (
                <TouchableOpacity
                  onPress={markAll}
                  disabled={isSubmitting || notStarted}
                  hitSlop={14}
                  activeOpacity={0.6}
                  accessibilityRole="button"
                  accessibilityLabel={allDone ? 'Clear all' : `Mark all ${open.length} as ${doneLabel}`}
                >
                  <Text style={{ color: C.text, fontSize: 15, lineHeight: 20, fontWeight: '600' }}>
                    {allDone ? 'Clear all' : `All ${open.length} ${doneLabel.toLowerCase()}`}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
            <View style={{ backgroundColor: C.card, borderRadius: 16, paddingLeft: 16 }}>
              {passengers.map((p, i) => (
                <PassengerRow key={p.stopId} p={p} isLast={i === passengers.length - 1} />
              ))}
            </View>
            {!!summary && (
              <Text style={{ color: C.label, fontSize: 13, lineHeight: 18, paddingHorizontal: 16, marginTop: 7, fontVariant: ['tabular-nums'] }}>
                {summary}
              </Text>
            )}
          </View>

          {passengers.some((p) => !!p.notes) && (
            <View style={{ marginHorizontal: 20, marginTop: 28 }}>
              <Text style={{ color: C.label, fontSize: 13, lineHeight: 18, paddingHorizontal: 16, marginBottom: 7 }}>NOTES</Text>
              <View style={{ backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
                {passengers.filter((p) => !!p.notes).map((p) => (
                  <Text key={p.stopId} style={{ color: C.text, fontSize: 17, lineHeight: 22, letterSpacing: -0.41 }}>
                    <Text style={{ color: C.label }}>{p.name}  </Text>
                    {p.notes}
                  </Text>
                ))}
              </View>
            </View>
          )}
        </ScrollView>

        {/* ── The confirm action stays under the thumb, whatever the list length ── */}
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, borderTopWidth: 0.5, borderTopColor: C.sep, backgroundColor: C.bg }}>
          {notStarted ? (
            <>
              <Text style={{ color: C.label, fontSize: 13, lineHeight: 18, textAlign: 'center', marginBottom: 8 }}>
                Start the route first. Then you can record this stop.
              </Text>
              <TouchableOpacity
                onPress={() => requestStart(route)}
                disabled={startingRouteId !== null}
                activeOpacity={0.85}
                accessibilityRole="button"
                style={{ minHeight: 50, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.text, opacity: startingRouteId !== null ? 0.6 : 1 }}
              >
                {startingRouteId !== null ? (
                  <ActivityIndicator size="small" color={C.onPrimary} />
                ) : (
                  <Text style={{ ...TYPE.action, color: C.onPrimary, textAlign: 'center' }}>Start route</Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <>
          {changes.length > 0 && counts.pending > 0 && (
              <Text style={{ color: C.amber, fontSize: 13, lineHeight: 18, textAlign: 'center', marginBottom: 8 }}>
                {counts.pending} {counts.pending === 1 ? 'passenger is' : 'passengers are'} not recorded yet.
              </Text>
            )}
            <TouchableOpacity
              onPress={handleConfirm}
              disabled={!canConfirm}
              activeOpacity={0.85}
              accessibilityRole="button"
              style={{
                minHeight: 50,
                paddingVertical: 10,
                paddingHorizontal: 12,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: changes.length === 0 ? C.card : C.text,
                opacity: isSubmitting ? 0.6 : 1,
              }}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color={C.onPrimary} />
              ) : (
                <Text style={{ ...TYPE.action, color: changes.length === 0 ? C.muted : C.onPrimary, textAlign: 'center' }}>
                  {confirmLabel}
                </Text>
              )}
            </TouchableOpacity>
            </>
          )}
        </View>
      </SafeAreaView>
    </GradientBackground>
  );
}
