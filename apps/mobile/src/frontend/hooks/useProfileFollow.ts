/** Account/subject-scoped Crew summaries and idempotent follow writes; late sessions never repaint another profile. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { fetchProfileFollow, setProfileFollow, subscribeProfileFollowChanges, notifyProfileFollowChanged, type ProfileFollowSummary } from '@/lib/profileFollow';
import { createOfflineActorClient } from '@/lib/offlineActor';
import { offlineQueue } from '@/services/OfflineQueue';
const EMPTY: ProfileFollowSummary = { status: 'unavailable', followersCount: null, followingCount: null, following: null, followersCapped: false, followingCapped: false };
/** @purpose Render only this current account/profile's confirmed summary; a failed write preserves the last confirmed state. */
export function useProfileFollow(profileId: string) {
    const { user, isGuest, isSessionCurrent } = useAuth();
    const scopeRef = useRef({ userId: user?.id, profileId, guard: isSessionCurrent });
    if (scopeRef.current.userId !== user?.id || scopeRef.current.profileId !== profileId || scopeRef.current.guard !== isSessionCurrent)
        scopeRef.current = { userId: user?.id, profileId, guard: isSessionCurrent };
    const scope = scopeRef.current, mounted = useRef(true), serial = useRef(0);
    const flight = useRef<{
        scope: typeof scope;
        id: number;
    } | null>(null);
    const admitted = Boolean(user?.id && !user.is_anonymous && !isGuest && (isSessionCurrent?.() ?? true));
    const [state, setState] = useState({ scope, summary: EMPTY, loading: true, busy: false, error: null as string | null });
    const shown = admitted && state.scope === scope ? state : { scope, summary: EMPTY, loading: admitted, busy: false, error: null };
    const current = () => mounted.current && scopeRef.current === scope && admitted && (isSessionCurrent?.() ?? true);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    const refresh = useCallback(async () => {
        if (!current() || flight.current?.scope === scope || !user?.id)
            return;
        const id = ++serial.current, actor = offlineQueue.captureActor(user.id);
        setState({ scope, summary: EMPTY, loading: true, busy: false, error: null });
        try {
            if (!actor)
                throw new Error('Account changed');
            const client = await createOfflineActorClient(actor);
            if (!current() || serial.current !== id)
                return;
            if (!actor.isCurrent())
                throw new Error('Account changed');
            const result = await fetchProfileFollow(profileId, client);
            if (!current() || serial.current !== id)
                return;
            if (!actor.isCurrent())
                throw new Error('Account changed');
            setState({ scope, summary: result, loading: false, busy: false, error: null });
        }
        catch {
            if (current() && serial.current === id)
                setState({ scope, summary: EMPTY, loading: false, busy: false, error: 'Could not load Crew. Please retry.' });
        }
    }, [scope, user?.id, isGuest, admitted]);
    useEffect(() => { void refresh(); return subscribeProfileFollowChanges(id => { if (id === user?.id)
        void refresh(); }); }, [refresh, user?.id]);
    const toggle = async () => {
        if (!current() || !user?.id || shown.loading || shown.busy || shown.error || shown.summary.following === null || flight.current?.scope === scope)
            return;
        const actor = offlineQueue.captureActor(user.id);
        if (!actor) {
            setState({ ...shown, scope, busy: false, error: 'Could not update Crew. Retry before trying again.' });
            return;
        }
        const pending = { scope, id: ++serial.current };
        flight.current = pending;
        setState({ ...shown, scope, busy: true, error: null });
        try {
            const client = await createOfflineActorClient(actor);
            if (!current())
                return;
            if (!actor.isCurrent())
                throw new Error('Account changed');
            const result = await setProfileFollow(profileId, !shown.summary.following, client);
            if (!current())
                return;
            if (!actor.isCurrent())
                throw new Error('Account changed');
            setState({ scope, summary: result, loading: false, busy: false, error: null });
            notifyProfileFollowChanged(user.id);
        }
        catch {
            if (current())
                setState({ ...shown, scope, busy: false, error: 'Could not update Crew. Retry before trying again.' });
        }
        finally {
            if (flight.current === pending)
                flight.current = null;
        }
    };
    return { ...shown.summary, loading: shown.loading, busy: shown.busy, error: shown.error, refresh, toggle };
}
