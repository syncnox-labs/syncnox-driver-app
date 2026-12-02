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
import { useRouteStore } from '@/store/route.store';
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

const COLORS = {
  completed: '#5EC299',
  failed: '#F2726E',
  pending: '#F2B84B',
  skipped: '#9AA6A0',
};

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
      );
      router.back();
    } catch {
      Alert.alert('Error', 'Failed to update. Please try again.');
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
    return (
      <View
        style={{
          paddingVertical: 12,
          borderBottomWidth: isLast ? 0 : 1,
          borderBottomColor: 'rgba(255,255,255,0.05)',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#F2F5F3', fontSize: 17, fontWeight: '600' }} numberOfLines={1}>
              {p.name}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
              {p.isTeamLeader && (
                <Text style={{ color: '#5EC299', fontSize: 13, fontWeight: '700' }}>Team Leader (You)</Text>
              )}
              {!!p.candidateId && (
                <Text style={{ color: '#9AA6A0', fontSize: 13 }}>ID {p.candidateId}</Text>
              )}
              {!!p.pickupTime && (
                <Text style={{ color: '#9AA6A0', fontSize: 13 }}>{formatTime(p.pickupTime)}</Text>
              )}
            </View>
          </View>
          {!!p.phone && (
            <TouchableOpacity
              onPress={() => Linking.openURL(`tel:${p.phone}`)}
              accessibilityRole="button"
              accessibilityLabel={`Call ${p.name}`}
              style={{
                width: 48,
                height: 48,
                borderRadius: 24,
                backgroundColor: 'rgba(125,181,255,0.12)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="call" size={20} color="#7DB5FF" />
            </TouchableOpacity>
          )}
        </View>

        {skipped ? (
          <Text style={{ color: COLORS.skipped, fontSize: 14, marginTop: 8 }}>
            Skipped: passenger did not board
          </Text>
        ) : notBoarded.has(p.stopId) && choice === 'pending' ? (
          <Text style={{ color: COLORS.pending, fontSize: 14, marginTop: 8 }}>
            Not boarded yet. Record the pickup first.
          </Text>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {(['completed', 'failed'] as Choice[]).map((c) => {
              const active = choice === c;
              return (
                <TouchableOpacity
                  key={c}
                  onPress={() => setDraft((d) => ({ ...d, [p.stopId]: active ? 'pending' : c }))}
                  disabled={isSubmitting}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${choiceLabel(c)}: ${p.name}`}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    justifyContent: 'center',
                    paddingVertical: 12,
                    borderRadius: 10,
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: active ? COLORS[c] : 'rgba(255,255,255,0.08)',
                    backgroundColor: active ? `${COLORS[c]}22` : 'transparent',
                  }}
                >
                  <Text style={{ color: active ? COLORS[c] : '#C7C7CC', fontSize: 16, fontWeight: '700' }}>
                    {active ? '✓ ' : ''}{choiceLabel(c)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    );
  }

  const confirmLabel =
    changes.length === 0
      ? counts.pending > 0 ? 'Choose for each passenger' : 'No changes'
      // Every change clears a record: say that it is an undo, not a confirmation of nothing.
      : changes.every((p) => draft[p.stopId] === 'pending')
        ? `Undo (${changes.length} set back to not recorded)`
      : isPickup
        ? `Confirm Boarding (${counts.completed} boarded${counts.failed ? `, ${counts.failed} no-show` : ''})`
        : `Confirm Drop-off (${counts.completed} dropped off${counts.failed ? `, ${counts.failed} issue` : ''})`;

  return (
    <GradientBackground isBlack>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 16,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderBottomColor: 'rgba(255,255,255,0.04)',
          }}
        >
          <TouchableOpacity
            onPress={() => router.back()}
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: 'rgba(255,255,255,0.05)',
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: 12,
            }}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={18} color="#5EC299" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#F2F5F3', fontSize: 17, fontWeight: '700' }}>{kindLabel}</Text>
            <Text style={{ color: '#9AA6A0', fontSize: 14 }} numberOfLines={1}>
              {route.leg ? `${route.leg} • ` : ''}
              {route.name ?? `Route #${route.route_id}`}
            </Text>
          </View>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
          <View
            style={{
              margin: 16,
              backgroundColor: '#131A16',
              borderRadius: 16,
              padding: 16,
              borderWidth: 1,
              borderColor: 'rgba(94,194,153,0.1)',
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: '#F2F5F3', fontSize: 18, fontWeight: '800' }}>
                {passengers.length} {passengers.length === 1 ? 'passenger' : 'passengers'}
              </Text>
              {!!first.planned_arrival_time && (
                <Text style={{ color: '#5EC299', fontSize: 14, fontWeight: '700' }}>
                  {formatTime(first.planned_arrival_time)}
                </Text>
              )}
            </View>
            {!!address && (
              <Text style={{ color: '#E5ECE9', fontSize: 14, lineHeight: 20, marginTop: 8 }}>{address}</Text>
            )}
            {!!waiting && (
              <Text style={{ color: '#F2B84B', fontSize: 14, fontWeight: '600', marginTop: 8 }}>
                ⏱ Scheduled wait: {waiting} (
                {first.waiting_position === 'right' ? 'at the next stop' : 'at this stop'})
              </Text>
            )}
            <NavigateButton onPress={handleNavigate} style={{ marginTop: 14 }} />
          </View>

          <View style={{ marginHorizontal: 16 }}>
            <Text
              style={{
                color: 'rgba(229,236,233,0.35)',
                fontSize: 12,
                fontWeight: '700',
                letterSpacing: 1.5,
                marginBottom: 10,
              }}
            >
              PASSENGERS ({counts.completed} {doneLabel.toUpperCase()} · {counts.failed} {failLabel.toUpperCase()} ·{' '}
              {counts.pending} NOT RECORDED)
            </Text>
            {open.length > 1 && (
              <TouchableOpacity
                onPress={markAll}
                disabled={isSubmitting}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={allDone ? 'Clear all' : `Mark all ${open.length} as ${doneLabel}`}
                style={{
                  minHeight: 52,
                  justifyContent: 'center',
                  alignItems: 'center',
                  borderRadius: 12,
                  marginBottom: 10,
                  borderWidth: 1,
                  borderColor: allDone ? 'rgba(255,255,255,0.12)' : '#5EC299',
                  backgroundColor: allDone ? 'transparent' : 'rgba(94,194,153,0.14)',
                }}
              >
                <Text style={{ color: allDone ? '#C7C7CC' : '#5EC299', fontSize: 16, fontWeight: '800' }}>
                  {allDone ? 'Clear all' : `All ${open.length} ${doneLabel.toLowerCase()}`}
                </Text>
              </TouchableOpacity>
            )}
            <View
              style={{
                backgroundColor: '#131A16',
                borderRadius: 16,
                paddingHorizontal: 14,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.08)',
              }}
            >
              {passengers.map((p, i) => (
                <PassengerRow key={p.stopId} p={p} isLast={i === passengers.length - 1} />
              ))}
            </View>
          </View>

          {passengers.some((p) => !!p.notes) && (
            <View style={{ marginHorizontal: 16, marginTop: 16 }}>
              <Text style={{ color: 'rgba(229,236,233,0.35)', fontSize: 12, fontWeight: '700', letterSpacing: 1.5, marginBottom: 10 }}>
                NOTES
              </Text>
              <View style={{ backgroundColor: '#131A16', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}>
                {passengers.filter((p) => !!p.notes).map((p) => (
                  <Text key={p.stopId} style={{ color: 'rgba(229,236,233,0.7)', fontSize: 15, lineHeight: 19, marginBottom: 4 }}>
                    {p.name}: {p.notes}
                  </Text>
                ))}
              </View>
            </View>
          )}

          <TouchableOpacity
            onPress={handleConfirm}
            disabled={isSubmitting || changes.length === 0}
            activeOpacity={0.8}
            style={{
              marginHorizontal: 16,
              marginTop: 24,
              paddingVertical: 15,
              borderRadius: 14,
              alignItems: 'center',
              backgroundColor: changes.length === 0 ? 'rgba(255,255,255,0.06)' : '#5EC299',
              opacity: isSubmitting ? 0.6 : 1,
            }}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#04120B" />
            ) : (
              <Text
                style={{
                  color: changes.length === 0 ? '#9AA6A0' : '#04120B',
                  fontSize: 15,
                  fontWeight: '800',
                }}
              >
                {confirmLabel}
              </Text>
            )}
          </TouchableOpacity>
          {changes.length > 0 && counts.pending > 0 && (
            <Text style={{ color: '#F2B84B', fontSize: 14, textAlign: 'center', marginTop: 10, marginHorizontal: 16 }}>
              {counts.pending} {counts.pending === 1 ? 'passenger is' : 'passengers are'} not recorded yet.
            </Text>
          )}
        </ScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
}

