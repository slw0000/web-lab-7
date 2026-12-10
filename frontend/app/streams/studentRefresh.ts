import { filter, fromEvent, interval, map, merge } from 'rxjs';
import type { Observable } from 'rxjs';
import { studentChanges$ } from './studentChanges';

export function createStudentRefreshStream(
    refreshMs: number,
    canRefresh: () => boolean,
    socketEvents$: Observable<unknown>,
) {
    const timer$ = interval(refreshMs);
    const visibility$ = fromEvent(document, 'visibilitychange');

    return merge(timer$, studentChanges$, visibility$, socketEvents$).pipe(
        filter(() => !document.hidden && canRefresh()),
        map(() => undefined),
    );
}
