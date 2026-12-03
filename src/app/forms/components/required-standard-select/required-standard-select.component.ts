import { TitleCasePipe, ViewportScroller } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonComponent } from '@components/button/button.component';
import {
	RequiredStandard,
	RequiredStandardTaxonomySection,
} from '@dvsa/cvs-type-definitions/types/required-standards/defects/get';
import { InspectionType } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { Store } from '@ngrx/store';
import { HighlightPipe } from '@pipes/highlight/highlight.pipe';
import { RequiredStandardState } from '@store/required-standards/required-standards.reducer';
import { getRequiredStandardsState } from '@store/required-standards/required-standards.selector';

const INSPECTION_TYPES: InspectionType[] = ['basic', 'normal'];

type SectionsByInspectionType = Record<InspectionType, RequiredStandardTaxonomySection[]>;

@Component({
	selector: 'app-required-standard-select',
	templateUrl: './required-standard-select.component.html',
	styleUrls: ['./required-standard-select.component.scss'],
	imports: [FormsModule, HighlightPipe, ButtonComponent, TitleCasePipe],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequiredStandardSelectComponent implements OnInit {
	requiredStandardsStore = inject(Store<RequiredStandardState>);
	router = inject(Router);
	route = inject(ActivatedRoute);
	viewportScroller = inject(ViewportScroller);

	private readonly requiredStandardsState = this.requiredStandardsStore.selectSignal(getRequiredStandardsState);

	/** Value of the search input */
	readonly searchFilter = signal('');
	/** Search term applied via the Search button */
	readonly searchTerm = signal('');
	/** Filter checkboxes as currently ticked (not yet applied) */
	readonly selectedFilters = signal<ReadonlySet<InspectionType>>(new Set(INSPECTION_TYPES));
	/** Filters applied via the Apply button */
	readonly appliedFilters = signal<ReadonlySet<InspectionType>>(new Set(INSPECTION_TYPES));
	/** Shown when Apply is selected with no filters ticked */
	readonly filterError = signal(false);

	private readonly openInspectionTypes = signal<ReadonlySet<InspectionType>>(new Set());
	private readonly openSections = signal<ReadonlySet<string>>(new Set());

	readonly requiredStandards = computed<SectionsByInspectionType>(() => {
		const { basic, normal } = this.requiredStandardsState();
		return { basic: basic ?? [], normal: normal ?? [] };
	});

	/** Inspection types which have required standards for this vehicle */
	readonly availableInspectionTypes = computed(() =>
		INSPECTION_TYPES.filter((type) => this.requiredStandards()[type].length > 0)
	);

	readonly hasRequiredStandards = computed(() => this.availableInspectionTypes().length > 0);

	readonly isSearching = computed(() => this.searchTerm().trim().length > 0);

	/**
	 * Sections for each inspection type filtered by the search term.
	 * A matching section keeps all of its required standards, otherwise only matching required standards are kept.
	 */
	readonly filteredSections = computed<SectionsByInspectionType>(() => {
		const term = this.searchTerm().trim().toLowerCase();
		const requiredStandards = this.requiredStandards();

		return {
			basic: this.filterSections(requiredStandards.basic, term),
			normal: this.filterSections(requiredStandards.normal, term),
		};
	});

	/** Inspection types to render, respecting the applied filters and any search results */
	readonly visibleInspectionTypes = computed(() => {
		const appliedFilters = this.appliedFilters();
		const isSearching = this.isSearching();
		const filteredSections = this.filteredSections();

		return this.availableInspectionTypes().filter(
			(type) => appliedFilters.has(type) && (!isSearching || filteredSections[type].length > 0)
		);
	});

	ngOnInit(): void {
		this.viewportScroller.scrollToPosition([0, 0]);
	}

	/** Stable index of an inspection type, used to keep the existing element ids (basic = 0, normal = 1) */
	inspectionTypeIndex(type: InspectionType): number {
		return INSPECTION_TYPES.indexOf(type);
	}

	isFilterSelected(type: InspectionType): boolean {
		return this.selectedFilters().has(type);
	}

	toggleFilter(type: InspectionType): void {
		this.selectedFilters.update((filters) => this.toggle(filters, type));
	}

	applyFilters(): void {
		const selectedFilters = this.selectedFilters();
		const applied = this.availableInspectionTypes().filter((type) => selectedFilters.has(type));

		// at least one filter is required, keep the current results and show an inline error
		this.filterError.set(applied.length === 0);
		if (this.filterError()) {
			return;
		}

		this.appliedFilters.set(new Set(selectedFilters));

		if (applied.length === 1) {
			this.openInspectionTypes.update((open) => new Set(open).add(applied[0]));
		}
	}

	search(): void {
		this.searchTerm.set(this.searchFilter());
	}

	onSearchInput(value: string): void {
		this.searchFilter.set(value);
		if (!value.trim()) {
			this.searchTerm.set('');
		}
	}

	sectionLabel(section: RequiredStandardTaxonomySection): string {
		return `${section.sectionNumber}. ${section.sectionDescription}`;
	}

	sectionKey(type: InspectionType, section: RequiredStandardTaxonomySection): string {
		return `${type}-${section.sectionNumber}`;
	}

	isInspectionTypeOpen(type: InspectionType): boolean {
		return this.isSearching() || this.openInspectionTypes().has(type);
	}

	toggleInspectionType(type: InspectionType): void {
		this.openInspectionTypes.update((open) => this.toggle(open, type));
	}

	isSectionOpen(type: InspectionType, section: RequiredStandardTaxonomySection): boolean {
		return this.isSearching() || this.openSections().has(this.sectionKey(type, section));
	}

	toggleSection(type: InspectionType, section: RequiredStandardTaxonomySection): void {
		this.openSections.update((open) => this.toggle(open, this.sectionKey(type, section)));
	}

	selectRequiredStandard(type: InspectionType, requiredStandard: RequiredStandard): void {
		void this.router.navigate([`${type}/${requiredStandard.refCalculation}`], {
			relativeTo: this.route,
			queryParamsHandling: 'merge',
		});
	}

	private filterSections(sections: RequiredStandardTaxonomySection[], term: string): RequiredStandardTaxonomySection[] {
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

	/** Returns a new set with the value added or removed, so signal consumers see a new reference */
	private toggle<T>(set: ReadonlySet<T>, value: T): ReadonlySet<T> {
		const next = new Set(set);
		if (next.has(value)) {
			next.delete(value);
		} else {
			next.add(value);
		}
		return next;
	}
}
