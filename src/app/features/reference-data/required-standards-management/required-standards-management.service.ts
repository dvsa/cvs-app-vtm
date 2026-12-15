import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EUVehicleCategory } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/euVehicleCategory.enum.js';
import { environment } from '@environments/environment';
import { HANDLE_DEFECT_TAXONOMY_ERRORS } from '@interceptors/error-handling/error-handling.interceptor';
import { CacheKeys } from '@models/cache-keys.enum';
import { HttpCacheManager } from '@ngneat/cashew';
import { Store } from '@ngrx/store';
import { clearRequiredStandards } from '@store/required-standards/required-standards.actions';
import { defer, of, tap, timeout } from 'rxjs';

export interface ManagedStandard {
	standardId: string;
	rsNumber: number;
	refCalculation: string;
	requiredStandard: string;
	additionalInfo: boolean;
	inspectionTypes: ('basic' | 'normal')[];
	euVehicleCategories: string[];
}

export interface ManagedSection {
	sectionId: string;
	sectionNumber: string;
	sectionDescription: string;
	euVehicleCategories: string[];
	requiredStandards: ManagedStandard[];
}

export type SectionPayload = Pick<ManagedSection, 'sectionNumber' | 'sectionDescription' | 'euVehicleCategories'>;
export type StandardPayload = Omit<ManagedStandard, 'standardId'>;

@Injectable({ providedIn: 'root' })
export class RequiredStandardsManagementService {
	private readonly http = inject(HttpClient);
	private readonly cache = inject(HttpCacheManager);
	private readonly store = inject(Store);
	private readonly base = `${environment.VTM_API_URI}/defects/required-standards/sections`;
	private generation = 0;

	private context() {
		return new HttpContext().set(HANDLE_DEFECT_TAXONOMY_ERRORS, true);
	}

	list() {
		return defer(() => {
			const key = CacheKeys.REQUIRED_STANDARDS_MANAGEMENT;
			if (this.cache.validate(key)) {
				const sections = this.cache.get<ManagedSection[]>(key).body;
				if (sections !== null) return of(sections);
				this.cache.delete(key);
			}
			const generation = this.generation;
			return this.http.get<ManagedSection[]>(this.base, { context: this.context() }).pipe(
				timeout(30000),
				tap((sections) => {
					// An invalidated read may finish after a newer list has already been cached.
					if (generation === this.generation) this.cache.set(key, sections);
				})
			);
		});
	}

	createSection(body: SectionPayload) {
		return this.http.post<ManagedSection>(this.base, body, { context: this.context() }).pipe(timeout(30000));
	}

	updateSection(sectionId: string, body: SectionPayload) {
		return this.http
			.patch<ManagedSection>(`${this.base}/${encodeURIComponent(sectionId)}`, body, { context: this.context() })
			.pipe(timeout(30000));
	}

	deleteSection(sectionId: string) {
		return this.http
			.delete<void>(`${this.base}/${encodeURIComponent(sectionId)}`, { context: this.context() })
			.pipe(timeout(30000));
	}

	createStandard(sectionId: string, body: StandardPayload) {
		return this.http
			.post<ManagedStandard>(`${this.base}/${encodeURIComponent(sectionId)}/standards`, body, {
				context: this.context(),
			})
			.pipe(timeout(30000));
	}

	updateStandard(sectionId: string, standardId: string, body: StandardPayload) {
		return this.http
			.patch<ManagedStandard>(
				`${this.base}/${encodeURIComponent(sectionId)}/standards/${encodeURIComponent(standardId)}`,
				body,
				{ context: this.context() }
			)
			.pipe(timeout(30000));
	}

	deleteStandard(sectionId: string, standardId: string) {
		return this.http
			.delete<void>(`${this.base}/${encodeURIComponent(sectionId)}/standards/${encodeURIComponent(standardId)}`, {
				context: this.context(),
			})
			.pipe(timeout(30000));
	}

	invalidate() {
		this.generation++;
		this.cache.delete(CacheKeys.REQUIRED_STANDARDS_MANAGEMENT);
		for (const category of Object.values(EUVehicleCategory)) {
			this.cache.delete(CacheKeys.REQUIRED_STANDARDS + category);
		}
		this.store.dispatch(clearRequiredStandards());
	}
}
