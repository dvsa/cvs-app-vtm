import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GlobalErrorService } from '@core/components/global-error/global-error.service';
import { environment } from '@environments/environment';
import { HANDLE_DEFECT_TAXONOMY_ERRORS } from '@interceptors/error-handling/error-handling.interceptor';
import { CacheKeys } from '@models/cache-keys.enum';
import { HttpCacheManager } from '@ngneat/cashew';
import { Store } from '@ngrx/store';
import { HttpService } from '@services/http/http.service';
import { fetchDefectsSuccess } from '@store/defects';
import { Observable, TimeoutError, finalize, switchMap, tap, timeout } from 'rxjs';
import type { CategoryAdditionalInfo } from './defect-category-additional-info/defect-category-additional-info.component';

export interface CategoryPayload {
	imNumber: number;
	imDescription: string;
	imDescriptionWelsh: string | null;
	forVehicleType: string[];
	additionalInfo: Record<string, unknown>;
}

export interface ItemPayload {
	itemNumber: number;
	itemDescription: string;
	itemDescriptionWelsh: string | null;
	forVehicleType: string[];
}

export interface DeficiencyPayload {
	ref: string;
	deficiencyId: string | null;
	deficiencySubId: string | null;
	deficiencyCategory: string;
	deficiencyText: string;
	deficiencyTextWelsh: string | null;
	stdForProhibition: boolean;
	forVehicleType: string[];
}

export function resourceId(value: object | undefined, key: 'categoryId' | 'itemId' | 'deficiencyResourceId') {
	if (!value) return undefined;
	const id = Object.entries(value).find(([name]) => name === key)?.[1];
	return typeof id === 'string' && id.length ? id : undefined;
}

export function taxonomyNumber(value: unknown): number | undefined {
	if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '') return undefined;
	if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(value).trim())) return undefined;
	const number = Number(value);
	return Number.isFinite(number) ? number : undefined;
}

export function categoryPayload(value: {
	imNumber: unknown;
	imDescription: string | null;
	imDescriptionWelsh: string | null;
	forVehicleType: string[];
	additionalInfo: CategoryAdditionalInfo;
}): CategoryPayload | undefined {
	const imNumber = taxonomyNumber(value.imNumber);
	if (imNumber === undefined || !value.imDescription) return undefined;
	return { ...value, imNumber, imDescription: value.imDescription, additionalInfo: value.additionalInfo ?? {} };
}

function objectValue(value: unknown): Record<string, unknown> | undefined {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
		? Object.fromEntries(Object.entries(value))
		: undefined;
}

export function mergeAdditionalInfo(existing: unknown, edited: Record<string, unknown>): Record<string, unknown> {
	const old = objectValue(existing) ?? {};
	const result = Object.fromEntries(Object.entries(old).filter(([key]) => !['psv', 'hgv', 'trl'].includes(key)));
	for (const [key, value] of Object.entries(edited)) {
		const previous = objectValue(old[key]);
		const next = objectValue(value);
		if (!next) {
			result[key] = value;
			continue;
		}
		const oldLocation = objectValue(previous?.['location']);
		const nextLocation = objectValue(next['location']);
		const uneditedLocation = Object.fromEntries(
			Object.entries(oldLocation ?? {}).filter(
				([name]) =>
					!['vertical', 'horizontal', 'lateral', 'longitudinal', 'rowNumber', 'seatNumber', 'axleNumber'].includes(name)
			)
		);
		result[key] = {
			...previous,
			...next,
			location: nextLocation
				? { ...oldLocation, ...nextLocation }
				: Object.keys(uneditedLocation).length
					? uneditedLocation
					: next['location'],
		};
	}
	return result;
}

export function itemPayload(value: {
	itemNumber: unknown;
	itemDescription: string | null;
	itemDescriptionWelsh: string | null;
	forVehicleType: string[];
}): ItemPayload | undefined {
	const itemNumber = taxonomyNumber(value.itemNumber);
	if (itemNumber === undefined || !value.itemDescription) return undefined;
	return { ...value, itemNumber, itemDescription: value.itemDescription };
}

export function deficiencyPayload(value: {
	ref: string | null;
	deficiencyId: string | null;
	deficiencySubId: string | null;
	deficiencyCategory: string | null;
	deficiencyText: string | null;
	deficiencyTextWelsh: string | null;
	stdForProhibition: boolean | null;
	forVehicleType: string[];
}): DeficiencyPayload | undefined {
	if (
		!value.ref ||
		!value.deficiencyCategory ||
		!value.deficiencyText ||
		typeof value.stdForProhibition !== 'boolean'
	) {
		return undefined;
	}
	return {
		...value,
		ref: value.ref,
		deficiencyCategory: value.deficiencyCategory,
		deficiencyText: value.deficiencyText,
		stdForProhibition: value.stdForProhibition,
	};
}

@Injectable()
export class DefectTaxonomySaveService {
	private readonly http = inject(HttpClient);
	private readonly httpService = inject(HttpService);
	private readonly cache = inject(HttpCacheManager);
	private readonly store = inject(Store);
	private readonly errors = inject(GlobalErrorService);
	private readonly destroyRef = inject(DestroyRef);
	readonly saving = signal(false);
	readonly saved = signal(false);
	readonly uncertain = signal(false);
	private readonly base = `${environment.VTM_API_URI}/defects/categories`;

	category(body: CategoryPayload, id?: string) {
		return this.request(id ? 'PATCH' : 'POST', id ? `${this.base}/${encodeURIComponent(id)}` : this.base, body);
	}

	item(categoryId: string, body: ItemPayload, id?: string) {
		const base = `${this.base}/${encodeURIComponent(categoryId)}/items`;
		return this.request(id ? 'PATCH' : 'POST', id ? `${base}/${encodeURIComponent(id)}` : base, body);
	}

	deficiency(categoryId: string, itemId: string, body: DeficiencyPayload, id?: string) {
		const base = `${this.base}/${encodeURIComponent(categoryId)}/items/${encodeURIComponent(itemId)}/deficiencies`;
		return this.request(id ? 'PATCH' : 'POST', id ? `${base}/${encodeURIComponent(id)}` : base, body);
	}

	private request(method: 'POST' | 'PATCH', url: string, body: CategoryPayload | ItemPayload | DeficiencyPayload) {
		return this.http
			.request<unknown>(method, url, {
				body,
				context: new HttpContext().set(HANDLE_DEFECT_TAXONOMY_ERRORS, true),
			})
			.pipe(timeout(30000));
	}

	save(request: Observable<unknown>, onSuccess: () => void) {
		if (this.saving() || this.saved() || this.uncertain()) return;
		this.saving.set(true);
		this.errors.clearErrors();
		this.cache.delete(CacheKeys.DEFECTS);
		request
			.pipe(
				tap(() => {
					this.saved.set(true);
					this.cache.delete(CacheKeys.DEFECTS);
				}),
				switchMap(() => this.httpService.fetchDefects(true).pipe(timeout(30000))),
				finalize(() => this.saving.set(false)),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe({
				next: (defects) => {
					this.store.dispatch(fetchDefectsSuccess({ payload: defects }));
					onSuccess();
				},
				error: (error: unknown) => {
					if (this.saved()) {
						this.errors.setErrors([
							{ error: 'The change was saved, but the defects could not be reloaded. Please reload the page.' },
						]);
						return;
					}
					if (
						error instanceof TimeoutError ||
						(error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500))
					) {
						this.uncertain.set(true);
						this.errors.setErrors([
							{ error: 'The save could not be confirmed. Reload the page to check the data before trying again.' },
						]);
						return;
					}
					if (error instanceof HttpErrorResponse && error.status === 400) {
						const response = objectValue(error.error);
						const details = response?.['errors'];
						if (Array.isArray(details)) {
							const messages = details.filter(
								(detail): detail is string => typeof detail === 'string' && detail.length > 0
							);
							if (messages.length) {
								this.errors.setErrors(messages.map((message) => ({ error: message })));
								return;
							}
						}
						if (typeof response?.['error'] === 'string' && response['error']) {
							this.errors.setErrors([{ error: response['error'] }]);
							return;
						}
					}
					const message =
						error instanceof HttpErrorResponse && error.status === 409
							? 'The change conflicts with the current defect taxonomy. Please reload and try again.'
							: 'The change could not be saved. Please try again.';
					this.errors.setErrors([{ error: message }]);
				},
			});
	}

	missing(message: string) {
		this.errors.setErrors([{ error: message }]);
	}
}
