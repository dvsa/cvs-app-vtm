import { ViewportScroller } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import {
	RequiredStandard,
	RequiredStandardTaxonomySection,
} from '@dvsa/cvs-type-definitions/types/required-standards/defects/get';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { initialAppState } from '@store/index';
import { getRequiredStandardsState } from '@store/required-standards/required-standards.selector';
import { RequiredStandardSelectComponent } from '../required-standard-select.component';

const rs = (refCalculation: string, requiredStandard: string): RequiredStandard => ({
	rsNumber: Number(refCalculation.split('.')[1]),
	requiredStandard,
	refCalculation,
	additionalInfo: true,
	inspectionTypes: ['basic', 'normal'],
});

const noise: RequiredStandardTaxonomySection = {
	sectionNumber: '01',
	sectionDescription: 'Noise',
	requiredStandards: [
		rs('01.1', 'The exhaust must be securely mounted'),
		rs('01.2', 'The exhaust must have all components secure'),
	],
};

const visualEmissions: RequiredStandardTaxonomySection = {
	sectionNumber: '02A',
	sectionDescription: 'Visual emissions',
	requiredStandards: [rs('02A.1', 'The vehicle must not emit visible smoke')],
};

const steering: RequiredStandardTaxonomySection = {
	sectionNumber: '05',
	sectionDescription: 'Steering effort',
	requiredStandards: [rs('05.1', 'The steering must not be excessively heavy')],
};

describe('RequiredStandardSelectComponent', () => {
	let component: RequiredStandardSelectComponent;
	let fixture: ComponentFixture<RequiredStandardSelectComponent>;
	let router: Router;
	let store: MockStore;
	const viewportScroller = { scrollToPosition: vi.fn() };

	const setRequiredStandards = (
		basic: RequiredStandardTaxonomySection[],
		normal: RequiredStandardTaxonomySection[]
	) => {
		store.overrideSelector(getRequiredStandardsState, { basic, normal, euVehicleCategories: [] });
		store.refreshState();
		fixture.detectChanges();
	};

	const query = (selector: string) => fixture.debugElement.query(By.css(selector));
	const queryAll = (selector: string) => fixture.debugElement.queryAll(By.css(selector));

	beforeEach(async () => {
		viewportScroller.scrollToPosition.mockClear();
		await TestBed.configureTestingModule({
			imports: [RequiredStandardSelectComponent],
			providers: [
				provideRouter([]),
				provideMockStore({ initialState: initialAppState }),
				{ provide: ViewportScroller, useValue: viewportScroller },
			],
		}).compileComponents();
	});

	beforeEach(() => {
		store = TestBed.inject(MockStore);
		router = TestBed.inject(Router);
		fixture = TestBed.createComponent(RequiredStandardSelectComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
		vi.clearAllMocks();
	});

	afterEach(() => {
		store.resetSelectors();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('should scroll to the top of the page on initialisation', () => {
		const scroller = TestBed.createComponent(RequiredStandardSelectComponent);
		scroller.detectChanges();

		expect(viewportScroller.scrollToPosition).toHaveBeenCalledWith([0, 0]);
	});

	it('should show the no required standards message when none are available', () => {
		setRequiredStandards([], []);

		expect(component.hasRequiredStandards()).toBe(false);
		expect(query('h1').nativeElement.textContent).toContain('No Required Standards Found');
	});

	describe('page layout', () => {
		beforeEach(() => setRequiredStandards([noise, visualEmissions], [noise, steering]));

		it('should display the heading, search control and filters', () => {
			expect(query('h1').nativeElement.textContent).toContain('Select a required standard');
			expect(query('label[for="rs-search-input"]').nativeElement.textContent).toContain(
				'Search for a required standard'
			);
			expect(query('#rs-search-input')).toBeTruthy();
			expect(query('#rs-search-button')).toBeTruthy();
			expect(query('legend').nativeElement.textContent).toContain('Filter results');
			expect(query('#rs-filter-apply')).toBeTruthy();
		});

		it('should tick the basic and normal filters by default', () => {
			const basic = query('#rs-filter-basic').nativeElement as HTMLInputElement;
			const normal = query('#rs-filter-normal').nativeElement as HTMLInputElement;

			expect(basic.checked).toBe(true);
			expect(normal.checked).toBe(true);
			expect(query('label[for="rs-filter-basic"]').nativeElement.textContent).toContain('Basic required standards');
			expect(query('label[for="rs-filter-normal"]').nativeElement.textContent).toContain('Normal required standards');
		});

		it('should display basic and normal accordions collapsed by default', () => {
			const toggles = queryAll('.rs-tree__node--type > .rs-tree__toggle');

			expect(toggles.map((t) => t.nativeElement.textContent.trim())).toStrictEqual(['Basic', 'Normal']);
			expect(toggles.every((t) => t.attributes['aria-expanded'] === 'false')).toBe(true);
			expect(queryAll('.rs-tree__node--section')).toHaveLength(0);
		});
	});

	describe('availableInspectionTypes', () => {
		it('should only include inspection types with required standards', () => {
			setRequiredStandards([], [noise]);

			expect(component.availableInspectionTypes()).toStrictEqual(['normal']);
			expect(query('#rs-filter-basic')).toBeNull();
			expect(query('#rs-filter-normal')).toBeTruthy();
		});
	});

	describe('filters', () => {
		beforeEach(() => setRequiredStandards([noise, visualEmissions], [noise, steering]));

		it('should not change the results until apply is selected', () => {
			component.toggleFilter('normal');

			expect(component.visibleInspectionTypes()).toStrictEqual(['basic', 'normal']);
		});

		it('should only show the applied inspection type and expand it', () => {
			component.toggleFilter('normal');
			component.applyFilters();
			fixture.detectChanges();

			expect(component.visibleInspectionTypes()).toStrictEqual(['basic']);
			expect(component.isInspectionTypeOpen('basic')).toBe(true);
			expect(
				queryAll('.rs-tree__node--section > .rs-tree__toggle').map((s) => s.attributes['data-testid'])
			).toStrictEqual(['01. Noise', '02A. Visual emissions']);
		});

		it('should not expand anything when both inspection types are applied', () => {
			component.applyFilters();

			expect(component.isInspectionTypeOpen('basic')).toBe(false);
			expect(component.isInspectionTypeOpen('normal')).toBe(false);
		});

		it('should toggle a filter on and off', () => {
			component.toggleFilter('basic');
			expect(component.isFilterSelected('basic')).toBe(false);

			component.toggleFilter('basic');
			expect(component.isFilterSelected('basic')).toBe(true);
		});

		it('should show an inline validation error and clear the results when no filters are ticked', () => {
			component.toggleFilter('basic');
			component.toggleFilter('normal');
			component.applyFilters();
			fixture.detectChanges();

			expect(component.filterError()).toBe(true);
			expect(component.visibleInspectionTypes()).toStrictEqual([]);
			expect(query('.rs-tree')).toBeNull();
			expect(query('.govuk-form-group--error')).toBeTruthy();
			expect(query('#rs-filter-error').nativeElement.textContent).toContain(
				'Select basic or normal required standards'
			);
			expect(query('fieldset').attributes['aria-describedby']).toBe('rs-filter-error');
			expect((query('button#rs-filter-apply').nativeElement as HTMLButtonElement).disabled).toBe(false);
		});

		it('should not show the no search results message alongside the validation error', () => {
			component.onSearchInput('noise');
			component.search();
			component.toggleFilter('basic');
			component.toggleFilter('normal');
			component.applyFilters();
			fixture.detectChanges();

			expect(query('#rs-filter-error')).toBeTruthy();
			expect(query('#no-rs-search-results')).toBeNull();
		});

		it('should clear the validation error once a filter is ticked and applied', () => {
			component.toggleFilter('basic');
			component.toggleFilter('normal');
			component.applyFilters();

			component.toggleFilter('normal');
			component.applyFilters();
			fixture.detectChanges();

			expect(component.filterError()).toBe(false);
			expect(query('#rs-filter-error')).toBeNull();
			expect(component.visibleInspectionTypes()).toStrictEqual(['normal']);
		});
	});

	describe('expanding and collapsing', () => {
		beforeEach(() => setRequiredStandards([noise], [steering]));

		it('should expand and collapse an inspection type', () => {
			component.toggleInspectionType('basic');
			expect(component.isInspectionTypeOpen('basic')).toBe(true);

			component.toggleInspectionType('basic');
			expect(component.isInspectionTypeOpen('basic')).toBe(false);
		});

		it('should expand and collapse a section independently per inspection type', () => {
			component.toggleSection('basic', noise);

			expect(component.isSectionOpen('basic', noise)).toBe(true);
			expect(component.isSectionOpen('normal', noise)).toBe(false);

			component.toggleSection('basic', noise);
			expect(component.isSectionOpen('basic', noise)).toBe(false);
		});

		it('should display the required standards of an expanded section', () => {
			component.toggleInspectionType('basic');
			component.toggleSection('basic', noise);
			fixture.detectChanges();

			const refs = queryAll('.rs-tree__ref').map((a) => a.nativeElement.textContent.trim());
			const descriptions = queryAll('.rs-tree__description').map((d) => d.nativeElement.textContent.trim());

			expect(refs).toStrictEqual(['01.1', '01.2']);
			expect(descriptions).toStrictEqual([
				'The exhaust must be securely mounted',
				'The exhaust must have all components secure',
			]);
		});

		it('should keep the existing element ids used by automation', () => {
			component.toggleInspectionType('normal');
			component.toggleSection('normal', steering);
			fixture.detectChanges();

			expect(query('#normal-or-basic-list-item-0').attributes['data-testid']).toBe('basic');
			expect(query('#normal-or-basic-list-item-1').attributes['data-testid']).toBe('normal');
			expect(query('#section-list-item-0').attributes['data-testid']).toBe('05. Steering effort');
			expect(query('#rs-list-item-0').attributes['data-testid']).toBe(
				'05.1 The steering must not be excessively heavy'
			);
		});
	});

	describe('search', () => {
		beforeEach(() => setRequiredStandards([noise, visualEmissions], [noise, steering]));

		const searchFor = (term: string) => {
			component.onSearchInput(term);
			component.search();
			fixture.detectChanges();
		};

		it('should return all sections when not searching', () => {
			expect(component.filteredSections().basic).toStrictEqual([noise, visualEmissions]);
		});

		it('should only search once the search button is selected', () => {
			component.onSearchInput('noise');

			expect(component.isSearching()).toBe(false);
		});

		it('should match a section description case-insensitively and keep all of its required standards', () => {
			searchFor('NOI');

			expect(component.filteredSections().basic).toStrictEqual([noise]);
		});

		it('should match a section number', () => {
			searchFor('02a');

			expect(component.filteredSections().basic).toStrictEqual([visualEmissions]);
		});

		it('should match a required standard reference and only keep matching required standards', () => {
			searchFor('01.2');

			expect(component.filteredSections().basic).toStrictEqual([
				{ ...noise, requiredStandards: [noise.requiredStandards[1]] },
			]);
		});

		it('should match a required standard description', () => {
			searchFor('visible smoke');

			expect(component.filteredSections().basic).toStrictEqual([visualEmissions]);
			expect(component.filteredSections().normal).toStrictEqual([]);
		});

		it('should hide inspection types without matches and expand those with matches', () => {
			searchFor('steering');

			expect(component.visibleInspectionTypes()).toStrictEqual(['normal']);
			expect(component.isInspectionTypeOpen('normal')).toBe(true);
			expect(component.isSectionOpen('normal', steering)).toBe(true);
		});

		it('should respect the applied filters', () => {
			component.toggleFilter('basic');
			component.applyFilters();
			searchFor('noise');

			expect(component.visibleInspectionTypes()).toStrictEqual(['normal']);
		});

		it('should highlight the search term', () => {
			searchFor('exhaust');

			const marks = queryAll('mark.defect-tree__highlight').map((m) => m.nativeElement.textContent);
			expect(marks.length).toBeGreaterThan(0);
			expect(marks.every((m) => m.toLowerCase() === 'exhaust')).toBe(true);
		});

		it('should show a message when nothing matches', () => {
			searchFor('zzz');

			expect(component.visibleInspectionTypes()).toStrictEqual([]);
			expect(query('#no-rs-search-results').nativeElement.textContent).toContain('zzz');
		});

		it('should restore the full list when the search term is cleared', () => {
			searchFor('noise');
			component.onSearchInput('');

			expect(component.isSearching()).toBe(false);
			expect(component.filteredSections().basic).toStrictEqual([noise, visualEmissions]);
		});

		it('should search from the input when enter is pressed', async () => {
			const input = query('#rs-search-input').nativeElement as HTMLInputElement;
			input.value = 'steering';
			input.dispatchEvent(new Event('input'));
			input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
			fixture.detectChanges();
			await fixture.whenStable();

			expect(component.searchFilter()).toBe('steering');
			expect(component.searchTerm()).toBe('steering');
			expect(
				queryAll('.rs-tree__node--type > .rs-tree__toggle').map((t) => t.nativeElement.textContent.trim())
			).toStrictEqual(['Normal']);
		});
	});

	describe('selectRequiredStandard', () => {
		it('should navigate to the required standard for the selected inspection type', () => {
			const spy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

			component.selectRequiredStandard('basic', noise.requiredStandards[0]);

			expect(spy).toHaveBeenCalledWith(['basic/01.1'], expect.objectContaining({ queryParamsHandling: 'merge' }));
		});
	});
});
