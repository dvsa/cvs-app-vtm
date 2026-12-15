import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EUVehicleCategory } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/euVehicleCategory.enum.js';
import { environment } from '@environments/environment';
import { HANDLE_DEFECT_TAXONOMY_ERRORS } from '@interceptors/error-handling/error-handling.interceptor';
import { CacheKeys } from '@models/cache-keys.enum';
import { HttpCacheManager } from '@ngneat/cashew';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { UserService } from '@services/user-service/user-service';
import { clearRequiredStandards } from '@store/required-standards/required-standards.actions';
import { of } from 'rxjs';
import { RequiredStandardsManagementComponent } from './required-standards-management.component';
import { ManagedSection } from './required-standards-management.service';

const base = '/reference-data/required-standards';
const api = `${environment.VTM_API_URI}/defects/required-standards/sections`;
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
const section: ManagedSection = {
	sectionId: 'section 1',
	sectionNumber: '01',
	sectionDescription: 'Brakes',
	euVehicleCategories: ['m1', 'n1'],
	requiredStandards: [
		{
			standardId: 'standard 1',
			rsNumber: 1,
			refCalculation: '01.1',
			requiredStandard: 'Check the brake',
			additionalInfo: true,
			inspectionTypes: [],
			euVehicleCategories: ['m1'],
		},
	],
};

describe('Required standards management', () => {
	let http: HttpTestingController;
	const cache = { delete: vi.fn(), validate: vi.fn().mockReturnValue(false), set: vi.fn() };
	const user = { roles$: of(['CVSFullAccess']) };

	beforeEach(() => {
		cache.delete.mockClear();
		user.roles$ = of(['CVSFullAccess']);
		TestBed.configureTestingModule({
			providers: [
				provideHttpClient(),
				provideHttpClientTesting(),
				provideRouter(routes),
				provideMockStore(),
				{ provide: HttpCacheManager, useValue: cache },
				{ provide: UserService, useValue: user },
			],
		});
		http = TestBed.inject(HttpTestingController);
	});

	afterEach(() => http.verify());

	async function open(url: string, data: ManagedSection[] = [section]) {
		const harness = await RouterTestingHarness.create();
		const page = await harness.navigateByUrl(url, component);
		if (url.split('?')[0] !== `${base}/create`) {
			const request = http.expectOne(api);
			expect(request.request.method).toBe('GET');
			expect(request.request.context.get(HANDLE_DEFECT_TAXONOMY_ERRORS)).toBe(true);
			request.flush(data);
			harness.detectChanges();
			await harness.fixture.whenStable();
			harness.detectChanges();
		}
		return { harness, page };
	}

	it('lists the management taxonomy once, preserves record IDs and searches it', async () => {
		const duplicate = { ...section, sectionId: 'section 2', sectionDescription: 'Other brakes' };
		const { harness, page } = await open(base, [duplicate, section]);
		expect(harness.routeNativeElement?.textContent).toContain('Other brakes');
		const links = Array.from(harness.routeNativeElement?.querySelectorAll<HTMLAnchorElement>('tbody a') ?? []);
		expect(links.some((link) => link.href.includes('sectionId=section%201'))).toBe(true);
		page.search.setValue('other');
		page.activeSearch.set(page.search.value);
		harness.detectChanges();
		expect(harness.routeNativeElement?.querySelectorAll('tbody tr')).toHaveLength(1);
	});

	it('sorts section numbers naturally without changing them', async () => {
		const data = ['10', '02', '2A', '1'].map((number) => ({
			...section,
			sectionId: number,
			sectionNumber: number,
		}));
		const { page } = await open(base, data);
		expect(page.sections().map((entry) => entry.sectionNumber)).toEqual(['1', '02', '2A', '10']);
	});

	it('shows empty inspection types as both and searches them', async () => {
		const { harness, page } = await open(`${base}/all/01?sectionId=section%201`);
		expect(harness.routeNativeElement?.querySelector('tbody')?.textContent).toContain('Both');
		page.activeSearch.set('normal');
		harness.detectChanges();
		expect(harness.routeNativeElement?.querySelector('tbody')?.textContent).toContain('Check the brake');
	});

	it('selects by IDs and refuses ambiguous legacy links', async () => {
		const duplicate = { ...section, sectionId: 'section 2' };
		const { harness, page } = await open(`${base}/all/01?sectionId=section%201`, [duplicate, section]);
		expect(page.section()?.sectionId).toBe('section 1');
		expect(harness.routeNativeElement?.textContent).toContain('Check the brake');
		await harness.navigateByUrl(`${base}/all/01`, component);
		http.expectOne(api).flush([duplicate, section]);
		harness.detectChanges();
		expect(harness.routeNativeElement?.textContent).toContain('section number is ambiguous');
	});

	it('uses the current section number if an ID link contains an old number', async () => {
		const { page } = await open(`${base}/all/old/create?sectionId=section%201`);
		expect(page.sectionNumber).toBe('01');
		page.standardForm.controls.rsNumber.setValue('2');
		expect(page.standardForm.controls.refCalculation.value).toBe('01.2');
		page.standardForm.patchValue({ requiredStandard: 'Check', euVehicleCategories: ['m1'] });
		page.saveStandard();
		const request = http.expectOne(`${api}/section%201/standards`);
		expect(request.request.body.refCalculation).toBe('01.2');
		request.flush({ error: 'Invalid category' }, { status: 400, statusText: 'Bad Request' });
		expect(page.formError()).toBe('Invalid category');
	});

	it('selects duplicate standard references using their IDs and rejects ambiguous legacy references', async () => {
		const duplicate = { ...section.requiredStandards[0], standardId: 'standard 2', requiredStandard: 'Other brake' };
		const data = [{ ...section, requiredStandards: [section.requiredStandards[0], duplicate] }];
		const { harness, page } = await open(
			`${base}/all/01/01.1/amend?sectionId=section%201&standardId=standard%202`,
			data
		);
		expect(page.standard()?.requiredStandard).toBe('Other brake');
		await harness.navigateByUrl(`${base}/all/01/01.1/amend?sectionId=section%201`, component);
		http.expectOne(api).flush(data);
		harness.detectChanges();
		expect(harness.routeNativeElement?.textContent).toContain('reference is ambiguous');
	});

	it('retains the create form category options, inspection controls and calculated reference', async () => {
		const { harness, page } = await open(`${base}/all/01/create?sectionId=section%201`);
		expect(harness.routeNativeElement?.querySelectorAll('govuk-checkbox-group input[type="checkbox"]')).toHaveLength(
			18
		);
		page.standardForm.controls.rsNumber.setValue('7');
		expect(page.standardForm.controls.refCalculation.value).toBe('01.7');
		harness.routeNativeElement?.querySelector<HTMLInputElement>('#basicInspection-checkbox')?.click();
		harness.routeNativeElement?.querySelector<HTMLInputElement>('#normalInspection-checkbox')?.click();
		expect(page.standardForm.controls.basicInspection.value).toBe(true);
		expect(page.standardForm.controls.normalInspection.value).toBe(true);
	});

	it('hides amendment actions from view-only users', async () => {
		user.roles$ = of(['ReferenceData.View']);
		const { harness } = await open(base);
		expect(harness.routeNativeElement?.querySelector(`a[href="${base}/create"]`)).toBeNull();
		expect(harness.routeNativeElement?.querySelector(`a[href*="/amend"]`)).toBeNull();
		expect(harness.routeNativeElement?.querySelector(`a[href^="${base}/all/01?"]`)).not.toBeNull();
	});

	it('creates a section and invalidates every test-data cache and store entry', async () => {
		const { harness, page } = await open(`${base}/create`);
		const store = TestBed.inject(MockStore);
		const dispatch = vi.spyOn(store, 'dispatch');
		page.sectionForm.setValue({
			sectionNumber: '02A',
			sectionDescription: 'Lights',
			euVehicleCategories: ['m1', 'n1'],
		});
		page.saveSection();
		page.saveSection();
		const request = http.expectOne(api);
		expect(request.request.method).toBe('POST');
		expect(request.request.body).toEqual({
			sectionNumber: '02A',
			sectionDescription: 'Lights',
			euVehicleCategories: ['m1', 'n1'],
		});
		expect(dispatch).toHaveBeenCalledWith(clearRequiredStandards());
		for (const category of Object.values(EUVehicleCategory)) {
			expect(cache.delete).toHaveBeenCalledWith(CacheKeys.REQUIRED_STANDARDS + category);
		}
		request.flush(section, { status: 201, statusText: 'Created' });
		await vi.waitFor(() => http.expectOne(api).flush([section]));
		await harness.fixture.whenStable();
		harness.detectChanges();
	});

	it('updates a section using its ID and exact form payload', async () => {
		const { harness, page } = await open(`${base}/all/01/amend?sectionId=section%201`);
		page.sectionForm.patchValue({ sectionDescription: 'New brakes' });
		page.saveSection();
		const req = http.expectOne(`${api}/section%201`);
		expect(req.request.method).toBe('PATCH');
		expect(req.request.body).toEqual({
			sectionNumber: '01',
			sectionDescription: 'New brakes',
			euVehicleCategories: ['m1', 'n1'],
		});
		req.flush({}, { status: 409, statusText: 'Conflict' });
		expect(page.formError()).toContain('conflicts');
		expect(page.saving()).toBe(false);
		page.saveSection();
		http.expectOne(`${api}/section%201`).flush({ ...section, sectionDescription: 'New brakes' });
		await vi.waitFor(() => http.expectOne(api).flush([{ ...section, sectionDescription: 'New brakes' }]));
		await harness.fixture.whenStable();
		harness.detectChanges();
		expect(harness.routeNativeElement?.textContent).toContain('New brakes');
	});

	it('creates a standard with the exact reference, number and inspection applicability', async () => {
		const { harness, page } = await open(`${base}/all/01/create?sectionId=section%201`);
		page.standardForm.patchValue({
			rsNumber: '2',
			requiredStandard: 'Check wheels',
			euVehicleCategories: ['n1'],
			basicInspection: true,
		});
		page.saveStandard();
		const req = http.expectOne(`${api}/section%201/standards`);
		expect(req.request.method).toBe('POST');
		expect(req.request.body).toEqual({
			rsNumber: 2,
			refCalculation: '01.2',
			requiredStandard: 'Check wheels',
			additionalInfo: false,
			inspectionTypes: ['basic'],
			euVehicleCategories: ['n1'],
		});
		req.flush({}, { status: 201, statusText: 'Created' });
		await vi.waitFor(() => http.expectOne(api).flush([section]));
		await harness.fixture.whenStable();
		harness.detectChanges();
		expect(harness.routeNativeElement?.textContent).toContain('Check the brake');
	});

	it('updates a standard by ID and preserves empty inspection types', async () => {
		const { harness, page } = await open(`${base}/all/01/01.1/amend?sectionId=section%201&standardId=standard%201`);
		expect(page.standardForm.getRawValue().refCalculation).toBe('01.1');
		page.standardForm.patchValue({ requiredStandard: 'Updated brake' });
		page.saveStandard();
		const req = http.expectOne(`${api}/section%201/standards/standard%201`);
		expect(req.request.method).toBe('PATCH');
		expect(req.request.body).toEqual({
			rsNumber: 1,
			refCalculation: '01.1',
			requiredStandard: 'Updated brake',
			additionalInfo: true,
			inspectionTypes: [],
			euVehicleCategories: ['m1'],
		});
		req.flush({}, { status: 400, statusText: 'Bad Request' });
		expect(page.formError()).toContain('could not be saved');
		page.saveStandard();
		http.expectOne(`${api}/section%201/standards/standard%201`).flush({});
		await vi.waitFor(() => http.expectOne(api).flush([section]));
		await harness.fixture.whenStable();
		harness.detectChanges();
		expect(harness.routeNativeElement?.textContent).toContain('Check the brake');
	});

	it('blocks deleting a non-empty section and deletes an empty section by ID', async () => {
		const { harness, page } = await open(`${base}/all/01/delete?sectionId=section%201`);
		expect(harness.routeNativeElement?.querySelector<HTMLButtonElement>('button#confirm-delete')?.disabled).toBe(true);
		page.deleteSection();
		http.expectNone(`${api}/section%201`);
		page.section.set({ ...section, requiredStandards: [] });
		page.deleteSection();
		const req = http.expectOne(`${api}/section%201`);
		expect(req.request.method).toBe('DELETE');
		req.flush({}, { status: 409, statusText: 'Conflict' });
		expect(page.formError()).toContain('conflicts');
		page.deleteSection();
		http.expectOne(`${api}/section%201`).flush(null, { status: 204, statusText: 'No Content' });
		await vi.waitFor(() => http.expectOne(api).flush([]));
		await harness.fixture.whenStable();
		harness.detectChanges();
		expect(harness.routeNativeElement?.textContent).toContain('No sections found.');
	});

	it('preserves a non-derived reference when amending without changing its number', async () => {
		const unusual = { ...section.requiredStandards[0], refCalculation: 'custom-ref' };
		const { page } = await open(`${base}/all/01/custom-ref/amend?sectionId=section%201&standardId=standard%201`, [
			{ ...section, requiredStandards: [unusual] },
		]);
		page.saveStandard();
		const req = http.expectOne(`${api}/section%201/standards/standard%201`);
		expect(req.request.body.refCalculation).toBe('custom-ref');
		req.flush({}, { status: 400, statusText: 'Bad Request' });
	});

	it('deletes a standard by both IDs', async () => {
		const { harness, page } = await open(`${base}/all/01/01.1/delete?sectionId=section%201&standardId=standard%201`);
		page.deleteStandard();
		const req = http.expectOne(`${api}/section%201/standards/standard%201`);
		expect(req.request.method).toBe('DELETE');
		req.flush(null, { status: 204, statusText: 'No Content' });
		await vi.waitFor(() => http.expectOne(api).flush([{ ...section, requiredStandards: [] }]));
		await harness.fixture.whenStable();
		harness.detectChanges();
		expect(harness.routeNativeElement?.textContent).toContain('No required standards found');
	});

	it('rejects invalid forms and missing IDs before writing', async () => {
		const { page } = await open(`${base}/all/01/create?sectionId=section%201`);
		page.standardForm.patchValue({ rsNumber: '1.2', requiredStandard: 'Text', euVehicleCategories: ['m1'] });
		page.saveStandard();
		expect(page.formError()).toContain('positive whole');
		page.standardForm.patchValue({ rsNumber: '1', euVehicleCategories: [] });
		page.saveStandard();
		expect(page.formError()).toContain('vehicle category');
		page.section.set({ ...section, sectionId: '' });
		page.saveStandard();
		expect(page.formError()).toContain('ID is unavailable');
	});

	it('does not repeat a write when the outcome is uncertain', async () => {
		const { page } = await open(`${base}/all/01/01.1/delete?sectionId=section%201&standardId=standard%201`);
		page.deleteStandard();
		http.expectOne(`${api}/section%201/standards/standard%201`).flush({}, { status: 500, statusText: 'Error' });
		expect(page.uncertain()).toBe(true);
		expect(page.formError()).toContain('could not be confirmed');
		page.deleteStandard();
		http.expectNone(`${api}/section%201/standards/standard%201`);
	});

	it('reports list failures and allows retry', async () => {
		const harness = await RouterTestingHarness.create();
		const page = await harness.navigateByUrl(base, component);
		http.expectOne(api).flush({}, { status: 500, statusText: 'Error' });
		expect(page.error()).toContain('could not be loaded');
		page.load();
		http.expectOne(api).flush([section]);
		expect(page.sections()).toHaveLength(1);
	});

	it.each([`${base}/deleted-items`, `${base}/all/01/deleted-items`])(
		'reports unavailable deleted records at %s',
		async (url) => {
			const harness = await RouterTestingHarness.create();
			await harness.navigateByUrl(url, component);
			expect(harness.routeNativeElement?.textContent).toContain('Deleted records are not available');
		}
	);
});
