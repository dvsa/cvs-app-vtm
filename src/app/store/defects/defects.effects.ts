import { Injectable, inject } from '@angular/core';
import { CacheKeys } from '@models/cache-keys.enum';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { HttpService } from '@services/http/http.service';
import { HttpCacheManager } from 'ng-http-caching/cashew';
import { catchError, exhaustMap, filter, map, mergeMap, of, tap } from 'rxjs';
import {
	fetchDefect,
	fetchDefectFailed,
	fetchDefectSuccess,
	fetchDefects,
	fetchDefectsComplete,
	fetchDefectsFailed,
	fetchDefectsSuccess,
} from './defects.actions';

@Injectable()
export class DefectsEffects {
	private store = inject(Store);
	private cacheManager = inject(HttpCacheManager);
	private actions$ = inject(Actions);
	private httpService = inject(HttpService);

	fetchDefects$ = createEffect(() =>
		this.actions$.pipe(
			ofType(fetchDefects),
			tap(() => {
				if (this.cacheManager.has(CacheKeys.DEFECTS)) {
					this.store.dispatch(fetchDefectsComplete());
				}
			}),
			filter(() => !this.cacheManager.has(CacheKeys.DEFECTS)),
			exhaustMap(() =>
				this.httpService.fetchDefects().pipe(
					map((defects) => fetchDefectsSuccess({ payload: defects })),
					catchError((e) => of(fetchDefectsFailed({ error: e.message })))
				)
			)
		)
	);

	fetchDefect$ = createEffect(() =>
		this.actions$.pipe(
			ofType(fetchDefect),
			mergeMap(({ id }) =>
				this.httpService.fetchDefect(id).pipe(
					map((defect) => fetchDefectSuccess({ id, payload: defect })),
					catchError((e) => of(fetchDefectFailed({ error: e.message })))
				)
			)
		)
	);
}
