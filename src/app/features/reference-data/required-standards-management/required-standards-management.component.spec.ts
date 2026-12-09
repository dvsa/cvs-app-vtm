import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DefectGETRequiredStandards } from '@dvsa/cvs-type-definitions/types/required-standards/defects/get';
import { EUVehicleCategory } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/euVehicleCategory.enum.js';
import { provideMockStore } from '@ngrx/store/testing';
import { HttpService } from '@services/http/http.service';
import { UserService } from '@services/user-service/user-service';
import { initialAppState } from '@store/index';
import { Subject, of, throwError } from 'rxjs';
import { routes as referenceDataRoutes } from '../reference-data.routes';
import {
	RequiredStandardsManagementComponent,
	mergeRequiredStandardSections,
} from './required-standards-management.component';

const standard = {
	rsNumber: 1,
	requiredStandard: 'Check the brake',
	refCalculation: '01.1',
	additionalInfo: true,
	inspectionTypes: ['basic', 'normal'] as ('basic' | 'normal')[],
};
const fixtureData: DefectGETRequiredStandards = {
	euVehicleCategories: ['m1' as DefectGETRequiredStandards['euVehicleCategories'][number]],
	basic: [{ sectionNumber: '01', sectionDescription: 'Brakes', requiredStandards: [standard] }],
	normal: [
		{
			sectionNumber: '01',
			sectionDescription: 'Brakes',
			requiredStandards: [
				standard,
				{
					...standard,
					rsNumber: 2,
					requiredStandard: 'Check the wheel',
					refCalculation: '01.2',
					inspectionTypes: [],
				},
			],
		},
		{ sectionNumber: '1', sectionDescription: 'Lights', requiredStandards: [] },
	],
};
const base = '/reference-data/required-standards';
const component = RequiredStandardsManagementComponent;
const routes = [
	{ path: 'reference-data/required-standards', component, data: { mode: 'sections' } },
	{ path: 'reference-data/required-standards/create', component, data: { mode: 'section-create' } },
	{ path: 'reference-data/required-standards/deleted-items', component, data: { mode: 'sections-deleted' } },
	{ path: 'reference-data/required-standards/:category/:sectionNumber', component, data: { mode: 'standards' } },
	{
		path: 'reference-data/required-standards/:category/:sectionNumber/create',
		component,
		data: { mode: 'standard-create' },
	},
	{
		path: 'reference-data/required-standards/:category/:sectionNumber/deleted-items',
		component,
		data: { mode: 'standards-deleted' },
	},
	{
		path: 'reference-data/required-standards/:category/:sectionNumber/amend',
		component,
		data: { mode: 'section-amend' },
	},
	{
		path: 'reference-data/required-standards/:category/:sectionNumber/delete',
		component,
		data: { mode: 'section-delete' },
	},
	{
		path: 'reference-data/required-standards/:category/:sectionNumber/:ref/amend',
		component,
		data: { mode: 'standard-amend' },
	},
	{
		path: 'reference-data/required-standards/:category/:sectionNumber/:ref/delete',
		component,
		data: { mode: 'standard-delete' },
	},
];

describe('Required standards management', () => {
	const fetch = vi.fn();

	beforeEach(() => {
		fetch.mockReset().mockReturnValue(of(fixtureData));
		TestBed.configureTestingModule({
			providers: [
				provideRouter(routes),
				provideMockStore({ initialState: initialAppState }),
				{ provide: HttpService, useValue: { fetchRequiredStandards: fetch } },
				{ provide: UserService, useValue: { roles$: of(['CVSFullAccess']) } },
			],
		});
	});

	it('registers both levels of screens before the generic reference-data route', () => {
		const children = referenceDataRoutes[0].children ?? [];
		const managementIndex = children.findIndex((route) => route.path === 'required-standards');
		const genericIndex = children.findIndex((route) => route.path === ':type');
		expect(managementIndex).toBeGreaterThanOrEqual(0);
		expect(managementIndex).toBeLessThan(genericIndex);
		const managementRoutes = children[managementIndex].children ?? [];
		expect(managementRoutes.map((route) => route.data?.['mode'])).toEqual([
			'sections',
			'section-create',
			'sections-deleted',
			'section-amend',
			'section-delete',
			'standards',
			'standard-create',
			'standards-deleted',
			'standard-amend',
			'standard-delete',
		]);
		expect(
			managementRoutes
				.filter((route) => route.data?.['roles'] === 'CVSFullAccess,ReferenceData.Amend')
				.every((route) => route.canActivate?.length)
		).toBe(true);
	});

	it('merges identical basic and normal records without conflating section numbers', () => {
		const result = mergeRequiredStandardSections([fixtureData]);
		expect(result.map((section) => section.sectionNumber)).toEqual(['01', '1']);
		expect(result[0].requiredStandards.map((item) => item.refCalculation)).toEqual(['01.1', '01.2']);
		expect(fixtureData.basic[0].requiredStandards).toHaveLength(1);
	});

	it('sorts section numbers naturally while preserving their original values', async () => {
		const makeSection = (sectionNumber: string) => ({
			sectionNumber,
			sectionDescription: `Section ${sectionNumber}`,
			requiredStandards: [],
		});
		fetch.mockReturnValue(
			of({
				...fixtureData,
				basic: ['10A', '02B', '10', '2'].map(makeSection),
				normal: ['02', 'GC', 'undefined', '02A'].map(makeSection),
			})
		);
		const harness = await RouterTestingHarness.create();
		await harness.navigateByUrl(base, component);
		const page = harness.routeNativeElement as HTMLElement;
		const numbers = Array.from(page.querySelectorAll('tbody tr th')).map((cell) => cell.textContent?.trim());
		expect(numbers).toEqual(['2', '02', '02A', '02B', '10', '10A', 'GC', 'undefined']);
		expect(page.querySelector(`a[href^="${base}/all/02?"]`)).toBeTruthy();
	});

	it('browses and filters all sections and standards without selecting a category', async () => {
		const harness = await RouterTestingHarness.create();
		const page = await harness.navigateByUrl(base, component);
		expect(fetch).toHaveBeenCalledWith('m1');
		expect(harness.routeNativeElement?.textContent).toContain('Brakes');
		expect(
			harness.routeNativeElement?.querySelector('a[href^="/reference-data/required-standards/all/01?"]')
		).toBeTruthy();
		page.search.setValue('lights');
		page.activeSearch.set(page.search.value);
		harness.detectChanges();
		expect(harness.routeNativeElement?.textContent).not.toContain('Brakes');
		expect(harness.routeNativeElement?.textContent).toContain('Lights');
		await harness.navigateByUrl(`${base}/m1/01`, component);
		expect(harness.routeNativeElement?.querySelector('thead th:first-child')?.textContent?.trim()).toBe('Ref.');
		expect(harness.routeNativeElement?.querySelectorAll('thead th')).toHaveLength(5);
		expect(
			Array.from(harness.routeNativeElement?.querySelectorAll('tbody th[scope="row"]') ?? []).map((cell) =>
				cell.textContent?.trim()
			)
		).toEqual(['01.1', '01.2']);
		expect(harness.routeNativeElement?.textContent).toContain('Check the brake');
		expect(harness.routeNativeElement?.textContent).toContain('Check the wheel');
		expect(
			harness.routeNativeElement?.querySelector('a[href^="/reference-data/required-standards/all/01/01.1/amend?"]')
		).toBeTruthy();
	});

	it('shows and searches unspecified inspection types as both basic and normal', async () => {
		const harness = await RouterTestingHarness.create();
		const instance = await harness.navigateByUrl(`${base}/m1/01`, component);
		const page = harness.routeNativeElement as HTMLElement;
		const rows = Array.from(page.querySelectorAll('tbody tr'));
		expect(rows.map((row) => row.children[3].textContent?.trim())).toEqual(['Both', 'Both']);
		for (const inspection of ['basic', 'normal', 'both']) {
			instance.activeSearch.set(inspection);
			harness.detectChanges();
			expect(page.querySelectorAll('tbody th[scope="row"]')).toHaveLength(2);
			expect(page.querySelector('tbody')?.textContent).toContain('Check the wheel');
		}
	});

	it('searches and clears both lists using the icon toolbar', async () => {
		const harness = await RouterTestingHarness.create();
		for (const [url, type, term, matching, excluded, createUrl, deletedUrl] of [
			[base, 'sections', 'lights', 'Lights', 'Brakes', `${base}/create`, `${base}/deleted-items`],
			[
				`${base}/m1/01`,
				'standards',
				'wheel',
				'Check the wheel',
				'Check the brake',
				`${base}/all/01/create?description=Brakes`,
				`${base}/all/01/deleted-items?description=Brakes`,
			],
		]) {
			const componentInstance = await harness.navigateByUrl(url, component);
			const page = harness.routeNativeElement as HTMLElement;
			const searchButton = page.querySelector<HTMLButtonElement>(`#search-${type}`);
			expect(searchButton?.getAttribute('aria-label')).toBeTruthy();
			expect(searchButton?.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
			expect(page.querySelector(`.add-delete-buttons a[href="${createUrl}"]`)).toBeTruthy();
			expect(page.querySelector(`.add-delete-buttons a[href="${deletedUrl}"]`)).toBeTruthy();
			componentInstance.search.setValue(term);
			searchButton?.click();
			harness.detectChanges();
			expect(page.querySelector('tbody')?.textContent).toContain(matching);
			expect(page.querySelector('tbody')?.textContent).not.toContain(excluded);
			page.querySelector<HTMLButtonElement>(`#clear-${type}`)?.click();
			harness.detectChanges();
			expect(componentInstance.search.value).toBe('');
			expect(page.querySelector('tbody')?.textContent).toContain(excluded);
		}
	});

	it('loads all categories by default and has no category selector', async () => {
		const harness = await RouterTestingHarness.create();
		await harness.navigateByUrl(base, component);
		const page = harness.routeNativeElement as HTMLElement;
		expect(fetch.mock.calls.map(([category]) => category)).toEqual(Object.values(EUVehicleCategory));
		expect(page.querySelector('#category')).toBeNull();
		expect(page.querySelector('#show-sections')).toBeNull();
		expect(page.textContent).toContain('Brakes');
		expect(page.querySelector('#section-search')).toBeTruthy();
		expect(page.querySelector(`.add-delete-buttons a[href="${base}/create"]`)).toBeTruthy();
	});

	it('combines shared records across manuals and retains category and inspection variants', async () => {
		const otherManual: DefectGETRequiredStandards = {
			euVehicleCategories: ['n1', 'n2'] as DefectGETRequiredStandards['euVehicleCategories'],
			basic: [
				{
					...fixtureData.basic[0],
					requiredStandards: [
						{ ...standard, inspectionTypes: ['normal', 'basic'] },
						{ ...standard, inspectionTypes: ['basic'] },
						{ ...standard, requiredStandard: 'Different brake requirement' },
					],
				},
			],
			normal: [],
		};
		fetch.mockImplementation((category: string) => of(category === 'm1' ? fixtureData : otherManual));
		const harness = await RouterTestingHarness.create();
		await harness.navigateByUrl(base, component);
		expect(harness.routeNativeElement?.querySelector('tbody')?.textContent).toContain('M1, N1, N2');
		const list = await harness.navigateByUrl(`${base}/all/01?description=Brakes`, component);
		expect(list.section()?.requiredStandards).toHaveLength(4);
		const shared = list.section()?.requiredStandards.find((item) => item.refCalculation === '01.2');
		expect(shared?.euVehicleCategories).toEqual(['m1']);
		const rows = Array.from(harness.routeNativeElement?.querySelectorAll('tbody tr') ?? []);
		expect(rows[0].textContent).toContain('M1, N1, N2');
		expect(rows[0].textContent).toContain('Both');
		expect(rows[2].textContent).toContain('N1, N2');
		expect(rows[2].textContent).not.toContain('Normal');
		const links = rows.map((row) => row.querySelector('a')?.getAttribute('href'));
		for (const index of [0, 2, 3]) {
			const amend = links[index];
			if (!amend) throw new Error('Amend link not found');
			const edit = await harness.navigateByUrl(amend, component);
			expect(edit.standardForm.controls.euVehicleCategories.value).toEqual(
				index === 0 ? ['m1', 'n1', 'n2'] : ['n1', 'n2']
			);
			expect(edit.standardForm.controls.requiredStandard.value).toBe(
				index === 3 ? 'Different brake requirement' : standard.requiredStandard
			);
			expect(edit.standardForm.controls.basicInspection.value).toBe(true);
			expect(edit.standardForm.controls.normalInspection.value).toBe(index !== 2);
			const cancel = harness.routeNativeElement?.querySelector('a.govuk-button--secondary')?.getAttribute('href');
			expect(cancel).toBe(`${base}/all/01?description=Brakes`);
		}
		expect(fixtureData.basic[0].requiredStandards[0]).not.toHaveProperty('euVehicleCategories');
	});

	it('opens sections with the same number but different descriptions independently', async () => {
		fetch.mockReturnValue(
			of({
				...fixtureData,
				normal: [
					...fixtureData.normal,
					{ sectionNumber: '01', sectionDescription: 'Other brakes', requiredStandards: [] },
				],
			})
		);
		const harness = await RouterTestingHarness.create();
		await harness.navigateByUrl(base, component);
		const links = Array.from(
			harness.routeNativeElement?.querySelectorAll<HTMLAnchorElement>(`a[href^="${base}/all/01?"]`) ?? []
		).map((link) => link.getAttribute('href'));
		expect(links).toHaveLength(2);
		for (const [index, url] of links.entries()) {
			if (!url) throw new Error('Section link not found');
			const list = await harness.navigateByUrl(url, component);
			expect(list.section()?.sectionDescription).toBe(index === 0 ? 'Brakes' : 'Other brakes');
			expect(harness.routeNativeElement?.querySelector('[role="alert"]')).toBeNull();
		}
	});

	it('groups small EU category checkboxes by letter on create and amend forms', async () => {
		const harness = await RouterTestingHarness.create();
		for (const url of [`${base}/create`, `${base}/m1/01/create`, `${base}/m1/01/amend`, `${base}/m1/01/01.1/amend`]) {
			const instance = await harness.navigateByUrl(url, component);
			const page = harness.routeNativeElement as HTMLElement;
			const group = page.querySelector('govuk-checkbox-group');
			expect(group?.querySelector('legend')?.textContent).toContain('Applicable EU vehicle categories');
			expect(group?.querySelector('.govuk-hint')?.textContent).toContain('Select all that apply');
			expect(group?.querySelector('fieldset')?.getAttribute('aria-describedby')).toBe('euVehicleCategories-hint');
			const families = Array.from(group?.querySelectorAll('.checkbox-groups > fieldset') ?? []);
			expect(families.map((family) => family.querySelector('legend')?.textContent?.trim())).toEqual([
				'L',
				'M',
				'N',
				'O',
			]);
			expect(families.map((family) => family.querySelectorAll('input').length)).toEqual([8, 3, 3, 4]);
			expect(group?.querySelectorAll('.govuk-checkboxes--small')).toHaveLength(4);
			expect(group?.querySelectorAll('input[type="checkbox"]')).toHaveLength(18);
			const m1 = group?.querySelector<HTMLInputElement>('#euVehicleCategories-m1-checkbox');
			const n1 = group?.querySelector<HTMLInputElement>('#euVehicleCategories-n1-checkbox');
			const amending = instance.mode.endsWith('amend');
			expect(m1?.checked).toBe(amending);
			expect(n1?.checked).toBe(false);
			n1?.click();
			const form = instance.mode.startsWith('section-') ? instance.sectionForm : instance.standardForm;
			expect(form.controls.euVehicleCategories.value).toEqual(amending ? ['m1', 'n1'] : ['n1']);
			m1?.click();
			const selection = amending ? ['n1'] : ['n1', 'm1'];
			group?.querySelector<HTMLInputElement>('#euVehicleCategories-l3e-checkbox')?.click();
			group?.querySelector<HTMLInputElement>('#euVehicleCategories-o2-checkbox')?.click();
			expect(form.controls.euVehicleCategories.value).toEqual([...selection, 'l3e', 'o2']);
			harness.detectChanges();
			expect(group?.querySelector<HTMLInputElement>('#euVehicleCategories-n1-checkbox')?.checked).toBe(true);
			expect(group?.querySelector<HTMLInputElement>('#euVehicleCategories-l3e-checkbox')?.checked).toBe(true);
			expect(group?.querySelector<HTMLInputElement>('#euVehicleCategories-o2-checkbox')?.checked).toBe(true);
		}
	});

	it('rejects an unrecognised category on the section create page', async () => {
		const harness = await RouterTestingHarness.create();
		await harness.navigateByUrl(`${base}/create?category=invalid`, component);
		expect(harness.routeNativeElement?.textContent).toContain('The vehicle category is not recognised.');
		expect(harness.routeNativeElement?.querySelector('form')).toBeNull();
	});

	it('hides amendment and creation actions from view-only users', async () => {
		TestBed.overrideProvider(UserService, { useValue: { roles$: of(['ReferenceData.View']) } });
		const harness = await RouterTestingHarness.create();
		await harness.navigateByUrl(`${base}?category=m1`, component);
		const page = harness.routeNativeElement as HTMLElement;
		expect(page.querySelector(`a[href="${base}/create"]`)).toBeNull();
		expect(page.querySelector(`a[href^="${base}/all/01/amend?"]`)).toBeNull();
		expect(page.querySelector(`a[href^="${base}/all/01?"]`)).not.toBeNull();
	});

	it('preserves section number strings and prepopulates inspection flags on amend', async () => {
		const harness = await RouterTestingHarness.create();
		const sectionPage = await harness.navigateByUrl(`${base}/m1/01/amend`, component);
		expect(sectionPage.sectionForm.getRawValue()).toEqual({
			euVehicleCategories: ['m1'],
			sectionNumber: '01',
			sectionDescription: 'Brakes',
		});
		const standardPage = await harness.navigateByUrl(`${base}/m1/01/01.2/amend`, component);
		expect(harness.routeNativeElement?.querySelector('#inspection-types-hint')?.textContent).toContain(
			'applies to both basic and normal inspections.'
		);
		expect(standardPage.standardForm.getRawValue()).toEqual({
			euVehicleCategories: ['m1'],
			rsNumber: '2',
			requiredStandard: 'Check the wheel',
			refCalculation: '01.2',
			additionalInfo: true,
			basicInspection: false,
			normalInspection: false,
		});
	});

	it('aligns enabled amend and cancel actions and reports that saving is unavailable', async () => {
		const harness = await RouterTestingHarness.create();
		for (const [url, id] of [
			[`${base}/m1/01/amend`, 'submit-section'],
			[`${base}/m1/01/01.2/amend`, 'submit-standard'],
		]) {
			await harness.navigateByUrl(url, component);
			const page = harness.routeNativeElement as HTMLElement;
			const button = page.querySelector<HTMLButtonElement>(`button#${id}`);
			expect(button?.disabled).toBe(false);
			expect(button?.parentElement?.classList.contains('govuk-button-group')).toBe(true);
			expect(button?.parentElement?.querySelector('a.govuk-button--secondary')?.textContent?.trim()).toBe('Cancel');
			button?.click();
			harness.detectChanges();
			expect(page.querySelector('[role="alert"]')?.textContent).toContain('Changes cannot be saved');
		}
	});

	it('shows empty create forms with all category choices and independent inspection checkboxes', async () => {
		const harness = await RouterTestingHarness.create();
		const sectionPage = await harness.navigateByUrl(`${base}/create`, component);
		expect(sectionPage.categories.map(({ value }) => value)).toEqual(
			expect.arrayContaining([
				'l1e',
				'l1e-a',
				'l2e',
				'l3e',
				'l4e',
				'l5e',
				'l6e',
				'l7e',
				'm1',
				'm2',
				'm3',
				'n1',
				'n2',
				'n3',
				'o1',
				'o2',
				'o3',
				'o4',
			])
		);
		expect(sectionPage.categories).toHaveLength(18);
		expect(sectionPage.sectionForm.controls.sectionNumber.value).toBe('');
		const standardPage = await harness.navigateByUrl(`${base}/m1/01/create`, component);
		expect(standardPage.standardForm.getRawValue()).toEqual({
			euVehicleCategories: [],
			rsNumber: '',
			requiredStandard: '',
			refCalculation: '',
			additionalInfo: false,
			basicInspection: false,
			normalInspection: false,
		});
		const page = harness.routeNativeElement as HTMLElement;
		page.querySelector<HTMLInputElement>('#basicInspection-checkbox')?.click();
		page.querySelector<HTMLInputElement>('#normalInspection-checkbox')?.click();
		expect(standardPage.standardForm.controls.basicInspection.value).toBe(true);
		expect(standardPage.standardForm.controls.normalInspection.value).toBe(true);
	});

	it('edits required-standard text in a textarea on create and amend', async () => {
		const harness = await RouterTestingHarness.create();
		for (const [url, initialValue] of [
			[`${base}/m1/01/create`, ''],
			[`${base}/m1/01/01.2/amend`, 'Check the wheel'],
		]) {
			const page = await harness.navigateByUrl(url, component);
			const textarea = harness.routeNativeElement?.querySelector<HTMLTextAreaElement>(
				'govuk-form-group-textarea[formControlName="requiredStandard"] textarea'
			);
			expect(textarea).toBeTruthy();
			if (!textarea) throw new Error('Required standard textarea not found');
			expect(textarea.value).toBe(initialValue);
			textarea.value = 'First line\nSecond line';
			textarea.dispatchEvent(new Event('input'));
			expect(page.standardForm.controls.requiredStandard.value).toBe('First line\nSecond line');
		}
	});

	it.each([
		[`${base}/m1/01/create`, ''],
		[`${base}/m1/01/01.2/amend`, '01.2'],
	])('calculates a hidden reference from the standard number at %s', async (url, initialRef) => {
		const harness = await RouterTestingHarness.create();
		const instance = await harness.navigateByUrl(url, component);
		const page = harness.routeNativeElement as HTMLElement;
		expect(page.querySelector('#refCalculation')).toBeNull();
		expect(page.querySelector('[formControlName="refCalculation"]')).toBeNull();
		expect(instance.standardForm.getRawValue().refCalculation).toBe(initialRef);
		const reference = page.querySelector('govuk-form-group-input[formControlName="rsNumber"]');
		expect(reference?.querySelector('label')?.textContent).toContain('Ref.');
		expect(reference?.querySelector('.govuk-input__prefix')?.textContent?.trim()).toBe('01.');
		expect(reference?.querySelector('label .govuk-visually-hidden')?.textContent).toContain('Section 01.');
		const number = page.querySelector<HTMLInputElement>('input#rsNumber');
		if (!number) throw new Error('Required standard number input not found');
		for (const [value, expected] of [
			['12', '01.12'],
			['', ''],
			['3', '01.3'],
		]) {
			number.value = value;
			number.dispatchEvent(new Event('input'));
			harness.detectChanges();
			expect(instance.standardForm.getRawValue().refCalculation).toBe(expected);
		}
	});

	it('recalculates the reference when navigating to another section while creating', async () => {
		const harness = await RouterTestingHarness.create();
		const instance = await harness.navigateByUrl(`${base}/m1/01/create`, component);
		instance.standardForm.controls.rsNumber.setValue('7');
		const next = await harness.navigateByUrl(`${base}/m1/1/create`, component);
		expect(next.standardForm.getRawValue().refCalculation).toBe('1.7');
		expect(harness.routeNativeElement?.querySelector('.govuk-input__prefix')?.textContent?.trim()).toBe('1.');
	});

	it('shows delete previews and clearly disables unsupported deletion', async () => {
		const harness = await RouterTestingHarness.create();
		await harness.navigateByUrl(`${base}/m1/01/delete`, component);
		expect(harness.routeNativeElement?.textContent).toContain('Check the brake');
		expect(harness.routeNativeElement?.textContent).toContain('Deletion is not yet available');
		expect(harness.routeNativeElement?.querySelector<HTMLButtonElement>('button#confirm-delete')?.disabled).toBe(true);
		await harness.navigateByUrl(`${base}/m1/01/01.1/delete`, component);
		expect(harness.routeNativeElement?.textContent).toContain('Check the brake');
		expect(harness.routeNativeElement?.querySelector<HTMLButtonElement>('button#confirm-delete')?.disabled).toBe(true);
		expect(
			harness.routeNativeElement?.querySelector('a[href^="/reference-data/required-standards/all/01?"]')?.textContent
		).toContain('Cancel');
	});

	it.each([`${base}/deleted-items`, `${base}/m1/01/deleted-items`])(
		'reports unavailable deleted records at %s',
		async (url) => {
			const harness = await RouterTestingHarness.create();
			await harness.navigateByUrl(url, component);
			expect(harness.routeNativeElement?.textContent).toContain('Deleted records are not available');
		}
	);

	it('reports request failures and permits retry', async () => {
		fetch.mockImplementation((category: string) =>
			category === 'n1' ? throwError(() => new Error('unavailable')) : of(fixtureData)
		);
		const harness = await RouterTestingHarness.create();
		const page = await harness.navigateByUrl(`${base}?category=m1`, component);
		expect(harness.routeNativeElement?.textContent).toContain('could not be loaded');
		expect(harness.routeNativeElement?.querySelector('table')).toBeNull();
		fetch.mockReturnValue(of(fixtureData));
		page.load();
		harness.detectChanges();
		expect(harness.routeNativeElement?.textContent).toContain('Brakes');
	});

	it('does not open records whose identity is ambiguous', async () => {
		fetch.mockReturnValue(
			of({
				...fixtureData,
				normal: [
					...fixtureData.normal,
					{ sectionNumber: '01', sectionDescription: 'Other', requiredStandards: [standard] },
				],
			})
		);
		const harness = await RouterTestingHarness.create();
		await harness.navigateByUrl(`${base}/m1/01`, component);
		expect(harness.routeNativeElement?.textContent).toContain('section number is ambiguous');
		expect(harness.routeNativeElement?.textContent).not.toContain('Try again');
	});

	it('ignores stale requests after reloading the combined list', async () => {
		const first = new Subject<DefectGETRequiredStandards>();
		const second = new Subject<DefectGETRequiredStandards>();
		fetch.mockReturnValue(first);
		const harness = await RouterTestingHarness.create();
		const instance = await harness.navigateByUrl(base, component);
		fetch.mockReturnValue(second);
		instance.load();
		second.next(fixtureData);
		second.complete();
		first.next({ ...fixtureData, basic: [], normal: [] });
		first.complete();
		harness.detectChanges();
		expect(harness.routeNativeElement?.textContent).toContain('Brakes');
	});
});
