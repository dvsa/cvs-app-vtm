import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '@environments/environment';
import { CacheKeys } from '@models/cache-keys.enum';
import { HttpCacheManager, provideHttpCache, withHttpCacheInterceptor } from '@ngneat/cashew';
import { provideMockStore } from '@ngrx/store/testing';
import { UserService } from '@services/user-service/user-service';
import { of } from 'rxjs';
import { RequiredStandardsManagementComponent } from './required-standards-management.component';
import { ManagedSection, RequiredStandardsManagementService } from './required-standards-management.service';

const api = `${environment.VTM_API_URI}/defects/required-standards/sections`;
const base = '/reference-data/required-standards';
const section: ManagedSection = {
	sectionId: 'section-1',
	sectionNumber: '01',
	sectionDescription: 'Brakes',
	euVehicleCategories: ['m1'],
	requiredStandards: [],
};

describe('Required standards management cache', () => {
	let service: RequiredStandardsManagementService;
	let http: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({
			providers: [
				provideHttpClient(withInterceptors([withHttpCacheInterceptor()])),
				provideHttpClientTesting(),
				provideHttpCache({ mode: 'stateManagement' }),
				provideMockStore(),
				provideRouter([
					{
						path: 'reference-data/required-standards',
						component: RequiredStandardsManagementComponent,
						data: { mode: 'sections' },
					},
					{
						path: 'reference-data/required-standards/create',
						component: RequiredStandardsManagementComponent,
						data: { mode: 'section-create' },
					},
					{
						path: 'reference-data/required-standards/:category/:sectionNumber',
						component: RequiredStandardsManagementComponent,
						data: { mode: 'standards' },
					},
					{
						path: 'reference-data/required-standards/:category/:sectionNumber/amend',
						component: RequiredStandardsManagementComponent,
						data: { mode: 'section-amend' },
					},
					{
						path: 'reference-data/required-standards/:category/:sectionNumber/delete',
						component: RequiredStandardsManagementComponent,
						data: { mode: 'section-delete' },
					},
				]),
				{ provide: UserService, useValue: { roles$: of(['CVSFullAccess']) } },
			],
		});
		service = TestBed.inject(RequiredStandardsManagementService);
		http = TestBed.inject(HttpTestingController);
	});

	afterEach(() => {
		http.verify();
		vi.useRealTimers();
	});

	it('reuses the list when navigating to a subpage', async () => {
		const harness = await RouterTestingHarness.create();
		await harness.navigateByUrl(base, RequiredStandardsManagementComponent);
		http.expectOne(api).flush([section]);
		harness.detectChanges();
		const page = await harness.navigateByUrl(
			`${base}/all/01?sectionId=section-1`,
			RequiredStandardsManagementComponent
		);
		http.expectNone(api);
		expect(page.section()).toEqual(section);
	});

	it('expires the list after one hour', () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
		service.list().subscribe();
		http.expectOne(api).flush([section]);
		vi.setSystemTime(new Date('2026-01-01T10:59:59Z'));
		const cached = vi.fn();
		service.list().subscribe(cached);
		expect(cached).toHaveBeenCalledWith([section]);
		http.expectNone(api);
		vi.setSystemTime(new Date('2026-01-01T11:00:00Z'));
		service.list().subscribe();
		http.expectOne(api).flush([]);
	});

	it('invalidates the management list as well as manual caches', () => {
		service.list().subscribe();
		http.expectOne(api).flush([section]);
		const cache = TestBed.inject(HttpCacheManager);
		cache.set(`${CacheKeys.REQUIRED_STANDARDS}m1`, { old: true });
		service.invalidate();
		expect(cache.has(`${CacheKeys.REQUIRED_STANDARDS}m1`)).toBe(false);
		service.list().subscribe();
		http.expectOne(api).flush([]);
	});

	it('does not repopulate the cache with an old response after invalidation', () => {
		service.list().subscribe();
		const oldRequest = http.expectOne(api);
		service.invalidate();
		service.list().subscribe();
		http.expectOne(api).flush([]);
		oldRequest.flush([section]);
		const cached = vi.fn();
		service.list().subscribe(cached);
		expect(cached).toHaveBeenCalledWith([]);
		http.expectNone(api);
	});

	it.each(['create', 'amend', 'delete'] as const)('refreshes after a successful %s', async (action) => {
		const harness = await RouterTestingHarness.create();
		await harness.navigateByUrl(base, RequiredStandardsManagementComponent);
		http.expectOne(api).flush([section]);
		const route = action === 'create' ? `${base}/create` : `${base}/all/01/${action}?sectionId=section-1`;
		const page = await harness.navigateByUrl(route, RequiredStandardsManagementComponent);
		http.expectNone(api);
		if (action === 'create') {
			page.sectionForm.setValue({ sectionNumber: '02', sectionDescription: 'Lights', euVehicleCategories: ['m1'] });
			page.saveSection();
		} else if (action === 'amend') {
			page.sectionForm.patchValue({ sectionDescription: 'New brakes' });
			page.saveSection();
		} else {
			page.deleteSection();
		}
		const write = http.expectOne(action === 'create' ? api : `${api}/section-1`);
		expect(write.request.method).toBe({ create: 'POST', amend: 'PATCH', delete: 'DELETE' }[action]);
		service.list().subscribe();
		http.expectOne(api).flush([section]);
		write.flush(action === 'delete' ? null : section);
		await vi.waitFor(() => http.expectOne(api).flush([]));
		await harness.fixture.whenStable();
	});

	it('invalidates a list fetched during an uncertain write', async () => {
		const harness = await RouterTestingHarness.create();
		await harness.navigateByUrl(base, RequiredStandardsManagementComponent);
		http.expectOne(api).flush([section]);
		const page = await harness.navigateByUrl(
			`${base}/all/01/delete?sectionId=section-1`,
			RequiredStandardsManagementComponent
		);
		page.deleteSection();
		const write = http.expectOne(`${api}/section-1`);
		service.list().subscribe();
		http.expectOne(api).flush([section]);
		write.flush({}, { status: 500, statusText: 'Error' });
		expect(page.uncertain()).toBe(true);
		service.list().subscribe();
		http.expectOne(api).flush([]);
	});

	it('does not cache failed requests', () => {
		service.list().subscribe({ error: () => {} });
		http.expectOne(api).flush({}, { status: 500, statusText: 'Error' });
		service.list().subscribe();
		http.expectOne(api).flush([section]);
	});
});
