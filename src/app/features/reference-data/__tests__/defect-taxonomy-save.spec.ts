import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { GlobalErrorService } from '@core/components/global-error/global-error.service';
import { environment } from '@environments/environment';
import { HANDLE_DEFECT_TAXONOMY_ERRORS } from '@interceptors/error-handling/error-handling.interceptor';
import { CacheKeys } from '@models/cache-keys.enum';
import { HttpCacheManager } from '@ngneat/cashew';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { UserService } from '@services/user-service/user-service';
import {
	fetchDefectsSuccess,
	selectDefectCategoryFromRoute,
	selectDefectDeficiencyFromRoute,
	selectDefectItemFromRoute,
} from '@store/defects';
import { of } from 'rxjs';
import { DefectCategoryAmendComponent } from '../defect-category-amend/defect-category-amend.component';
import { DefectCategoryCreateComponent } from '../defect-category-create/defect-category-create.component';
import { DefectDeficienciesListComponent } from '../defect-deficiencies-list/defect-deficiencies-list.component';
import { DefectDeficiencyAmendComponent } from '../defect-deficiency-amend/defect-deficiency-amend.component';
import { DefectDeficiencyCreateComponent } from '../defect-deficiency-create/defect-deficiency-create.component';
import { DefectItemAmendComponent } from '../defect-item-amend/defect-item-amend.component';
import { DefectItemCreateComponent } from '../defect-item-create/defect-item-create.component';
import { DefectItemsListComponent } from '../defect-items-list/defect-items-list.component';
import { DefectTaxonomySaveService, mergeAdditionalInfo } from '../defect-taxonomy-save.service';

const category = {
	categoryId: 'category 1',
	imNumber: 1,
	imDescription: 'Brakes',
	imDescriptionWelsh: 'Breciau',
	forVehicleType: ['hgv'],
	additionalInfo: { hgv: { notes: true }, car: { custom: true } },
	items: [],
};
const item = {
	itemId: 'item 2',
	itemNumber: 2,
	itemDescription: 'Wheel',
	itemDescriptionWelsh: 'Olwyn',
	forVehicleType: ['hgv'],
	deficiencies: [],
};
const deficiency = {
	deficiencyResourceId: 'def 3',
	ref: '1.2.a',
	deficiencyId: 'a',
	deficiencySubId: null,
	deficiencyCategory: 'major',
	deficiencyText: 'Broken',
	deficiencyTextWelsh: 'Wedi torri',
	stdForProhibition: true,
	forVehicleType: ['hgv'],
};

type FormComponent = { handleSubmit(): void; saveService: DefectTaxonomySaveService };
const base = `${environment.VTM_API_URI}/defects/categories`;

function setup<T extends FormComponent>(component: Type<T>) {
	const cache = { delete: vi.fn() };
	TestBed.configureTestingModule({
		imports: [component],
		providers: [
			provideHttpClient(),
			provideHttpClientTesting(),
			provideRouter([]),
			provideMockStore({
				selectors: [
					{ selector: selectDefectCategoryFromRoute, value: category },
					{ selector: selectDefectItemFromRoute, value: item },
					{ selector: selectDefectDeficiencyFromRoute, value: deficiency },
				],
			}),
			{ provide: HttpCacheManager, useValue: cache },
			{ provide: UserService, useValue: { roles$: of(['CVSFullAccess']) } },
		],
	});
	const fixture = TestBed.createComponent(component);
	fixture.detectChanges();
	const http = TestBed.inject(HttpTestingController);
	const router = TestBed.inject(Router);
	vi.spyOn(router, 'navigate').mockResolvedValue(true);
	return { fixture, http, router, cache };
}

function saves<T extends FormComponent>(
	name: string,
	component: Type<T>,
	fill: (component: T) => void,
	method: string,
	url: string,
	body: object,
	destination: (string | number)[]
) {
	it(name, () => {
		const { fixture, http, router, cache } = setup(component);
		fill(fixture.componentInstance);
		const dispatch = vi.spyOn(TestBed.inject(GlobalErrorService).store, 'dispatch');
		fixture.componentInstance.handleSubmit();
		fixture.componentInstance.handleSubmit();
		const request = http.expectOne(url);
		expect(request.request.method).toBe(method);
		expect(request.request.body).toEqual(body);
		expect(request.request.context.get(HANDLE_DEFECT_TAXONOMY_ERRORS)).toBe(true);
		expect(router.navigate).not.toHaveBeenCalled();
		request.flush({});
		const refresh = http.expectOne(`${environment.VTM_API_URI}/defects`);
		expect(refresh.request.method).toBe('GET');
		expect(refresh.request.context.get(HANDLE_DEFECT_TAXONOMY_ERRORS)).toBe(true);
		expect(router.navigate).not.toHaveBeenCalled();
		refresh.flush([]);
		expect(dispatch).toHaveBeenCalledWith(fetchDefectsSuccess({ payload: [] }));
		expect(cache.delete).toHaveBeenCalledWith(CacheKeys.DEFECTS);
		expect(router.navigate).toHaveBeenCalledOnce();
		expect(vi.mocked(router.navigate).mock.calls[0][0]).toEqual(destination);
		http.verify();
	});
}

describe('Defect taxonomy create and amend', () => {
	saves(
		'creates a category',
		DefectCategoryCreateComponent,
		(c) =>
			c.form.patchValue({
				imNumber: 1,
				imDescription: 'Brakes',
				imDescriptionWelsh: 'Breciau',
			}),
		'POST',
		base,
		{
			imNumber: 1,
			imDescription: 'Brakes',
			imDescriptionWelsh: 'Breciau',
			forVehicleType: [],
			additionalInfo: {},
		},
		['/reference-data/defects']
	);
	saves(
		'amends a category using its resource ID and retains other metadata',
		DefectCategoryAmendComponent,
		() => {},
		'PATCH',
		`${base}/category%201`,
		{
			imNumber: 1,
			imDescription: 'Brakes',
			imDescriptionWelsh: 'Breciau',
			forVehicleType: ['hgv'],
			additionalInfo: { car: { custom: true }, hgv: { notes: true, location: null } },
		},
		['/reference-data/defects']
	);
	saves(
		'creates an item',
		DefectItemCreateComponent,
		(c) =>
			c.form.patchValue({
				itemNumber: '2',
				itemDescription: 'Wheel',
				itemDescriptionWelsh: 'Olwyn',
				forVehicleType: ['hgv'],
			}),
		'POST',
		`${base}/category%201/items`,
		{
			itemNumber: 2,
			itemDescription: 'Wheel',
			itemDescriptionWelsh: 'Olwyn',
			forVehicleType: ['hgv'],
		},
		['/reference-data/defects', 1]
	);
	saves(
		'amends an item using resource IDs',
		DefectItemAmendComponent,
		() => {},
		'PATCH',
		`${base}/category%201/items/item%202`,
		{
			itemNumber: 2,
			itemDescription: 'Wheel',
			itemDescriptionWelsh: 'Olwyn',
			forVehicleType: ['hgv'],
		},
		['/reference-data/defects', 1]
	);
	saves(
		'creates a deficiency',
		DefectDeficiencyCreateComponent,
		(c) => c.form.patchValue(deficiency),
		'POST',
		`${base}/category%201/items/item%202/deficiencies`,
		{
			ref: '1.2.a',
			deficiencyId: 'a',
			deficiencySubId: null,
			deficiencyCategory: 'major',
			deficiencyText: 'Broken',
			deficiencyTextWelsh: 'Wedi torri',
			stdForProhibition: true,
			forVehicleType: ['hgv'],
		},
		['/reference-data/defects', 1, 2]
	);
	saves(
		'amends a deficiency using resource IDs',
		DefectDeficiencyAmendComponent,
		() => {},
		'PATCH',
		`${base}/category%201/items/item%202/deficiencies/def%203`,
		{
			ref: '1.2.a',
			deficiencyId: 'a',
			deficiencySubId: null,
			deficiencyCategory: 'major',
			deficiencyText: 'Broken',
			deficiencyTextWelsh: 'Wedi torri',
			stdForProhibition: true,
			forVehicleType: ['hgv'],
		},
		['/reference-data/defects', 1, 2]
	);

	it('shows conflicts and permits retry without navigating or refreshing', () => {
		const { fixture, http, router } = setup(DefectItemAmendComponent);
		const errors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
		fixture.componentInstance.handleSubmit();
		http.expectOne(`${base}/category%201/items/item%202`).flush({}, { status: 409, statusText: 'Conflict' });
		expect(errors).toHaveBeenCalledWith([
			{ error: 'The change conflicts with the current defect taxonomy. Please reload and try again.' },
		]);
		expect(fixture.componentInstance.saveService.saving()).toBe(false);
		expect(fixture.componentInstance.saveService.saved()).toBe(false);
		expect(router.navigate).not.toHaveBeenCalled();
		fixture.componentInstance.handleSubmit();
		http.expectOne(`${base}/category%201/items/item%202`).flush({}, { status: 400, statusText: 'Bad Request' });
		http.verify();
	});

	it('reports a refresh failure without allowing the successful write to be repeated', () => {
		const { fixture, http, router } = setup(DefectItemAmendComponent);
		const errors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
		fixture.componentInstance.handleSubmit();
		http.expectOne(`${base}/category%201/items/item%202`).flush({});
		http.expectOne(`${environment.VTM_API_URI}/defects`).flush({}, { status: 500, statusText: 'Failure' });
		expect(errors).toHaveBeenCalledWith([
			{ error: 'The change was saved, but the defects could not be reloaded. Please reload the page.' },
		]);
		fixture.componentInstance.handleSubmit();
		expect(router.navigate).not.toHaveBeenCalled();
		http.verify();
	});

	it('requires a reload when the write outcome is uncertain', () => {
		const { fixture, http } = setup(DefectItemAmendComponent);
		const errors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
		fixture.componentInstance.handleSubmit();
		http.expectOne(`${base}/category%201/items/item%202`).flush({}, { status: 500, statusText: 'Failure' });
		expect(errors).toHaveBeenCalledWith([
			{ error: 'The save could not be confirmed. Reload the page to check the data before trying again.' },
		]);
		expect(fixture.componentInstance.saveService.uncertain()).toBe(true);
		fixture.componentInstance.handleSubmit();
		http.verify();
	});

	it('rejects invalid numbers before sending a request', () => {
		const { fixture, http } = setup(DefectItemCreateComponent);
		const errors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
		fixture.componentInstance.form.patchValue({
			itemNumber: 'abc',
			itemDescription: 'Wheel',
			itemDescriptionWelsh: 'Olwyn',
		});
		fixture.componentInstance.handleSubmit();
		expect(errors).toHaveBeenCalledWith([{ error: 'Enter a valid item number and description.' }]);
		http.verify();
	});

	it('rejects amendments when a required resource ID is missing', () => {
		const { fixture, http } = setup(DefectItemAmendComponent);
		const errors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
		const store = TestBed.inject(MockStore);
		store.overrideSelector(selectDefectItemFromRoute, { itemNumber: 2, itemDescription: 'Wheel' });
		store.refreshState();
		fixture.detectChanges();
		fixture.componentInstance.form.patchValue({
			itemNumber: '2',
			itemDescription: 'Wheel',
			itemDescriptionWelsh: 'Olwyn',
		});
		fixture.componentInstance.handleSubmit();
		expect(errors).toHaveBeenCalledWith([
			{ error: 'The defect category or item ID is unavailable. Please reload and try again.' },
		]);
		http.verify();
	});

	it('displays backend validation errors and does not navigate', () => {
		const { fixture, http, router } = setup(DefectItemAmendComponent);
		const errors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
		fixture.componentInstance.handleSubmit();
		http
			.expectOne(`${base}/category%201/items/item%202`)
			.flush({ errors: ['Item number is already in use'] }, { status: 400, statusText: 'Bad Request' });
		expect(errors).toHaveBeenCalledWith([{ error: 'Item number is already in use' }]);
		expect(router.navigate).not.toHaveBeenCalled();
		http.verify();
	});

	it('preserves unedited category metadata', () => {
		expect(
			mergeAdditionalInfo(
				{ car: { custom: true }, hgv: { custom: 1, location: { extra: 'x', vertical: ['upper'] } } },
				{ hgv: { notes: false, location: { vertical: ['lower'] } } }
			)
		).toEqual({
			car: { custom: true },
			hgv: { custom: 1, notes: false, location: { extra: 'x', vertical: ['lower'] } },
		});
		expect(
			mergeAdditionalInfo(
				{ hgv: { location: { extra: 'x', vertical: ['upper'] } } },
				{
					hgv: { notes: false, location: null },
				}
			)
		).toEqual({ hgv: { notes: false, location: { extra: 'x' } } });
	});

	it('passes the item resource ID when opening the amend form', () => {
		TestBed.configureTestingModule({
			imports: [DefectItemsListComponent],
			providers: [
				provideRouter([]),
				provideMockStore({ selectors: [{ selector: selectDefectCategoryFromRoute, value: category }] }),
				{ provide: UserService, useValue: { roles$: of(['CVSFullAccess']) } },
			],
		});
		const fixture = TestBed.createComponent(DefectItemsListComponent);
		const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
		fixture.componentInstance.handleAmendDefectItem(item);
		expect(navigate).toHaveBeenCalledWith(
			[2, 'amend'],
			expect.objectContaining({ queryParams: { itemId: 'item 2', deficiencyResourceId: null } })
		);
	});

	it('passes the deficiency resource ID when opening the amend form', () => {
		TestBed.configureTestingModule({
			imports: [DefectDeficienciesListComponent],
			providers: [
				provideRouter([]),
				provideMockStore(),
				{ provide: UserService, useValue: { roles$: of(['CVSFullAccess']) } },
			],
		});
		const fixture = TestBed.createComponent(DefectDeficienciesListComponent);
		const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
		fixture.componentInstance.handleAmendDeficiency({ ...deficiency, deficiencySubId: '' });
		expect(navigate).toHaveBeenCalledWith(
			['1.2.a', 'amend'],
			expect.objectContaining({ queryParams: { deficiencyResourceId: 'def 3' } })
		);
	});
});
