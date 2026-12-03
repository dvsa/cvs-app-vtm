import { TitleCasePipe, ViewportScroller } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonComponent } from '@components/button/button.component';
import {
	DefectGETRequiredStandards,
	RequiredStandard,
	RequiredStandardTaxonomySection,
} from '@dvsa/cvs-type-definitions/types/required-standards/defects/get';
import { InspectionType } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { Store } from '@ngrx/store';
import { HighlightPipe } from '@pipes/highlight/highlight.pipe';
import { RequiredStandardState } from '@store/required-standards/required-standards.reducer';
import { getRequiredStandardsState } from '@store/required-standards/required-standards.selector';
import { Subject, takeUntil } from 'rxjs';

const INSPECTION_TYPES: InspectionType[] = ['basic', 'normal'];

@Component({
	selector: 'app-required-standard-select',
	templateUrl: './required-standard-select.component.html',
	styleUrls: ['./required-standard-select.component.scss'],
	imports: [FormsModule, HighlightPipe, ButtonComponent, TitleCasePipe],
})
export class RequiredStandardSelectComponent implements OnInit, OnDestroy {
	requiredStandardsStore = inject(Store<RequiredStandardState>);
	router = inject(Router);
	route = inject(ActivatedRoute);
	viewportScroller = inject(ViewportScroller);

	readonly requiredStandards = signal<Pick<DefectGETRequiredStandards, InspectionType>>({ basic: [], normal: [] });

	/** Filter checkboxes as currently ticked (not yet applied) */
	selectedFilters = new Set<InspectionType>(INSPECTION_TYPES);
	/** Filters applied via the Apply button */
	appliedFilters = new Set<InspectionType>(INSPECTION_TYPES);
	/** Shown when Apply is selected with no filters ticked */
	filterError = false;

	searchFilter = '';
	searchTerm = '';

	private openInspectionTypes = new Set<InspectionType>();
	private openSections = new Set<string>();

	onDestroy$ = new Subject();

	ngOnInit(): void {
		this.viewportScroller.scrollToPosition([0, 0]);

		this.requiredStandardsStore
			.select(getRequiredStandardsState)
			.pipe(takeUntil(this.onDestroy$))
			.subscribe(({ basic, normal }) => {
				this.requiredStandards.set({ basic: basic ?? [], normal: normal ?? [] });
			});
	}

	ngOnDestroy(): void {
		this.onDestroy$.next(true);
		this.onDestroy$.complete();
	}

	/** Inspection types which have required standards for this vehicle */
	get availableInspectionTypes(): InspectionType[] {
		return INSPECTION_TYPES.filter((type) => this.requiredStandards()[type].length > 0);
	}

	get hasRequiredStandards(): boolean {
		return this.availableInspectionTypes.length > 0;
	}

	get isSearching(): boolean {
		return this.searchTerm.trim().length > 0;
	}

	/** Inspection types to render, respecting the applied filters and any search results */
	get visibleInspectionTypes(): InspectionType[] {
		return this.availableInspectionTypes.filter(
			(type) => this.appliedFilters.has(type) && (!this.isSearching || this.filteredSections(type).length > 0)
		);
	}

	/** Stable index of an inspection type, used to keep the existing element ids (basic = 0, normal = 1) */
	inspectionTypeIndex(type: InspectionType): number {
		return INSPECTION_TYPES.indexOf(type);
	}

	isFilterSelected(type: InspectionType): boolean {
		return this.selectedFilters.has(type);
	}

	toggleFilter(type: InspectionType): void {
		if (this.selectedFilters.has(type)) {
			this.selectedFilters.delete(type);
		} else {
			this.selectedFilters.add(type);
		}
	}

	applyFilters(): void {
		const applied = this.availableInspectionTypes.filter((type) => this.selectedFilters.has(type));

		// at least one filter is required, keep the current results and show an inline error
		this.filterError = applied.length === 0;
		if (this.filterError) {
			return;
		}

		this.appliedFilters = new Set(this.selectedFilters);

		if (applied.length === 1) {
			this.openInspectionTypes.add(applied[0]);
		}
	}

	search(): void {
		this.searchTerm = this.searchFilter;
	}

	onSearchInput(): void {
		if (!this.searchFilter.trim()) {
			this.searchTerm = '';
		}
	}

	/**
	 * Sections for an inspection type filtered by the search term.
	 * A matching section keeps all of its required standards, otherwise only matching required standards are kept.
	 */
	filteredSections(type: InspectionType): RequiredStandardTaxonomySection[] {
		const sections = this.requiredStandards()[type];
		const term = this.searchTerm.trim().toLowerCase();

		if (!term) {
			return sections;
		}

		const result: RequiredStandardTaxonomySection[] = [];

		for (const section of sections) {
			if (
				this.matches(section.sectionNumber, term) ||
				this.matches(section.sectionDescription, term) ||
				this.matches(this.sectionLabel(section), term)
			) {
				result.push(section);
				continue;
			}

			const requiredStandards = (section.requiredStandards ?? []).filter(
				(rs) => this.matches(rs.refCalculation, term) || this.matches(rs.requiredStandard, term)
			);

			if (requiredStandards.length) {
				result.push({ ...section, requiredStandards });
			}
		}

		return result;
	}

	private matches(value: string | null | undefined, term: string): boolean {
		return !!value && value.toLowerCase().includes(term);
	}

	sectionLabel(section: RequiredStandardTaxonomySection): string {
		return `${section.sectionNumber}. ${section.sectionDescription}`;
	}

	sectionKey(type: InspectionType, section: RequiredStandardTaxonomySection): string {
		return `${type}-${section.sectionNumber}`;
	}

	isInspectionTypeOpen(type: InspectionType): boolean {
		return this.isSearching || this.openInspectionTypes.has(type);
	}

	toggleInspectionType(type: InspectionType): void {
		if (this.openInspectionTypes.has(type)) {
			this.openInspectionTypes.delete(type);
		} else {
			this.openInspectionTypes.add(type);
		}
	}

	isSectionOpen(type: InspectionType, section: RequiredStandardTaxonomySection): boolean {
		return this.isSearching || this.openSections.has(this.sectionKey(type, section));
	}

	toggleSection(type: InspectionType, section: RequiredStandardTaxonomySection): void {
		const key = this.sectionKey(type, section);
		if (this.openSections.has(key)) {
			this.openSections.delete(key);
		} else {
			this.openSections.add(key);
		}
	}

	selectRequiredStandard(type: InspectionType, requiredStandard: RequiredStandard): void {
		void this.router.navigate([`${type}/${requiredStandard.refCalculation}`], {
			relativeTo: this.route,
			queryParamsHandling: 'merge',
		});
	}
}
